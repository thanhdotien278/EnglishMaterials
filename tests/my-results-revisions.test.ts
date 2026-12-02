import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppSession } from '@/lib/auth';
import {
  getStudentSubmissionDetail,
  listStudentResults,
} from '@/lib/results/queries';
import { createSubmissionRevision } from '@/lib/results/revision-service';
import {
  computeAttemptProgression,
  countWords,
  createRevisionSchema,
  formatScoreDelta,
  mapRevisionApiErrorToMessageKey,
  MAX_REVISION_TEXT_LENGTH,
} from '@/lib/results/revisions';

const mockGetDb = vi.fn();
const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
}));

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
}));

const pgDialect = new PgDialect();

function compileSql(expr: unknown): { sql: string; params: unknown[] } {
  return pgDialect.sqlToQuery(expr as SQL);
}

function makeStudentSession(id = 'student-1'): AppSession {
  return {
    user: {
      id,
      name: 'Nguyễn Minh Anh',
      email: 'anh@example.com',
      username: 'ck1_51_hv07',
      displayUsername: 'ck1_51_hv07',
      role: 'student',
      studentCode: 'HV07',
      preferredLang: 'vi',
      mustChangePassword: false,
    },
  };
}

interface MockTxOptions {
  sourceRows: unknown[];
  siblingRows?: unknown[];
  insertError?: unknown;
}

function createMockTransactionDb(options: MockTxOptions) {
  let selectIndex = 0;
  const insertedValues: unknown[] = [];

  const tx = {
    select: vi.fn(() => {
      const currentCall = selectIndex;
      selectIndex += 1;
      const chain: Record<string, unknown> = {};
      chain.from = vi.fn(() => chain);
      chain.innerJoin = vi.fn(() => chain);
      chain.leftJoin = vi.fn(() => chain);
      chain.where = vi.fn(() => chain);
      chain.limit = vi.fn(() =>
        Promise.resolve(currentCall === 0 ? options.sourceRows : []),
      );
      chain.orderBy = vi.fn(() =>
        Promise.resolve(currentCall === 1 ? (options.siblingRows ?? []) : []),
      );
      return chain;
    }),
    insert: vi.fn(() => ({
      values: vi.fn((vals: unknown) => {
        insertedValues.push(vals);
        if (options.insertError) {
          return Promise.reject(options.insertError);
        }
        return Promise.resolve(undefined);
      }),
    })),
  };

  const db = {
    transaction: vi.fn(async (callback: (t: typeof tx) => Promise<unknown>) =>
      callback(tx),
    ),
  };

  return { db, tx, insertedValues };
}

function createSequentialSelectDb(rowBatches: unknown[][]) {
  let selectIndex = 0;
  const whereArgs: unknown[] = [];
  const leftJoinArgs: Array<{ table: unknown; on: unknown }> = [];

  const db = {
    select: vi.fn(() => {
      const currentCall = selectIndex;
      selectIndex += 1;
      const rows = rowBatches[currentCall] ?? [];
      const chain: Record<string, unknown> = {};
      chain.from = vi.fn(() => chain);
      chain.innerJoin = vi.fn(() => chain);
      chain.leftJoin = vi.fn((table: unknown, on: unknown) => {
        leftJoinArgs.push({ table, on });
        return chain;
      });
      chain.where = vi.fn((cond: unknown) => {
        whereArgs.push(cond);
        return chain;
      });
      chain.limit = vi.fn(() => Promise.resolve(rows));
      chain.orderBy = vi.fn(() => Promise.resolve(rows));
      return chain;
    }),
  };

  return { db, whereArgs, leftJoinArgs };
}

describe('Pure revision & score progression helpers (src/lib/results/revisions.ts)', () => {
  it('computes total and per-criterion deltas safely without IEEE 754 drift and formats explicit signs', () => {
    expect(formatScoreDelta(0)).toBe('0.0');
    expect(formatScoreDelta(-0.001)).toBe('0.0');
    expect(formatScoreDelta(1)).toBe('+1.0');
    expect(formatScoreDelta(-2)).toBe('-2.0');
    expect(formatScoreDelta(0.5)).toBe('+0.5');
    expect(formatScoreDelta(8.5 - 7.8)).toBe('+0.7');
    expect(formatScoreDelta(-0.25)).toBe('-0.25');

    const progression = computeAttemptProgression(
      {
        totalScore: 8.5,
        maxScore: 10,
        criteriaScores: [
          { key: 'task_response', label: 'Task Response', score: 2.25, max: 2.5 },
          { key: 'grammar', label: 'Grammar', score: 2.0, max: 2.5 },
          { key: 'cohesion', label: 'Cohesion', score: 2.0, max: 2.5 },
          { key: 'lexical', label: 'Lexical Resource', score: 2.25, max: 2.5 },
        ],
      },
      {
        totalScore: 7.8,
        maxScore: 10,
        criteriaScores: [
          { key: 'task_response', label: 'Task Response', score: 1.75, max: 2.5 },
          { key: 'grammar', label: 'Grammar', score: 2.25, max: 2.5 },
          { key: 'cohesion', label: 'Cohesion', score: 2.0, max: 2.5 },
          { key: 'lexical', label: 'Lexical Resource', score: 1.25, max: 2.5 },
        ],
      },
    );

    expect(progression).not.toBeNull();
    expect(progression?.totalDelta).toBe(0.7);
    expect(progression?.formattedTotalDelta).toBe('+0.7');
    expect(progression?.direction).toBe('up');
    expect(progression?.criteria.task_response.delta).toBe(0.5);
    expect(progression?.criteria.task_response.formattedDelta).toBe('+0.5');
    expect(progression?.criteria.grammar.delta).toBe(-0.25);
    expect(progression?.criteria.grammar.formattedDelta).toBe('-0.25');
    expect(progression?.criteria.cohesion.delta).toBe(0);
    expect(progression?.criteria.cohesion.formattedDelta).toBe('0.0');
    expect(progression?.criteria.lexical.delta).toBe(1);
    expect(progression?.criteria.lexical.formattedDelta).toBe('+1.0');

    expect(computeAttemptProgression(null, null)).toBeNull();
    expect(
      computeAttemptProgression(
        { totalScore: 8, maxScore: 10, criteriaScores: [] },
        null,
      ),
    ).toBeNull();
  });

  it('counts words accurately, validates revision schema bounds, and maps API error codes', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   \n\t  ')).toBe(0);
    expect(countWords('Reading books improves critical thinking.')).toBe(5);
    expect(countWords('Line one\n\nLine   two\tthree')).toBe(5);

    expect(
      createRevisionSchema.safeParse({
        text: '  Revised academic paragraph.  ',
        title: '  Updated Title  ',
      }),
    ).toMatchObject({
      success: true,
      data: {
        text: 'Revised academic paragraph.',
        title: 'Updated Title',
      },
    });

    expect(createRevisionSchema.safeParse({ text: '   ' }).success).toBe(false);
    expect(
      createRevisionSchema.safeParse({
        text: 'a'.repeat(MAX_REVISION_TEXT_LENGTH + 1),
      }).success,
    ).toBe(false);
    expect(
      createRevisionSchema.safeParse({
        text: 'Valid body',
        title: 't'.repeat(201),
      }).success,
    ).toBe(false);

    expect(mapRevisionApiErrorToMessageKey('MAX_ATTEMPTS_REACHED')).toBe(
      'results.revisionErrorMaxAttempts',
    );
    expect(mapRevisionApiErrorToMessageKey('REVISION_CONFLICT')).toBe(
      'results.revisionErrorConflict',
    );
    expect(mapRevisionApiErrorToMessageKey('UNKNOWN_CODE')).toBe(
      'results.revisionErrorGeneric',
    );
  });
});

describe('createSubmissionRevision service (transaction, anti-IDOR, policy & 23505 handling)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const validSourceRow = {
    submissionId: 'sub-1',
    studentId: 'student-1',
    assignmentId: 'asg-1',
    submissionClassId: 'cls-ck1',
    assignmentClassId: 'cls-ck1',
    attemptNo: 1,
    submissionStatus: 'released' as const,
    allowRevision: true,
    maxAttempts: 3,
    assignmentStatus: 'open' as const,
    gradeId: 'grade-1',
    gradeIsReleased: true,
  };

  it('creates Attempt N+1 inside db.transaction with server-computed wordCount and preserved classId', async () => {
    const { db, insertedValues } = createMockTransactionDb({
      sourceRows: [validSourceRow],
      siblingRows: [
        {
          submissionId: 'sub-1',
          attemptNo: 1,
          submissionStatus: 'released',
          gradeId: 'grade-1',
          gradeIsReleased: true,
        },
      ],
    });
    mockGetDb.mockReturnValue(db);

    const result = await createSubmissionRevision('sub-1', 'student-1', {
      text: 'Reading books has many benefits for university students.',
      title: 'Benefits of Reading',
    });

    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error('Expected ok');
    }

    expect(result.data.attemptNo).toBe(2);
    expect(result.data.classId).toBe('cls-ck1');
    expect(result.data.wordCount).toBe(8);
    expect(result.data.status).toBe('submitted');

    expect(insertedValues).toHaveLength(1);
    const inserted = insertedValues[0] as Record<string, unknown>;
    expect(inserted.studentId).toBe('student-1');
    expect(inserted.classId).toBe('cls-ck1');
    expect(inserted.attemptNo).toBe(2);
    expect(inserted.wordCount).toBe(8);
    expect(inserted.status).toBe('submitted');
    expect(inserted.submittedAt).toBeInstanceOf(Date);
    expect(inserted.content).toEqual({
      text: 'Reading books has many benefits for university students.',
      title: 'Benefits of Reading',
    });
  });

  it('enforces anti-IDOR, missing/draft checks, and all revision policy rules', async () => {
    // Missing submission -> 404
    mockGetDb.mockReturnValue(createMockTransactionDb({ sourceRows: [] }).db);
    await expect(
      createSubmissionRevision('missing', 'student-1', { text: 'Updated essay' }),
    ).resolves.toEqual({ ok: false, status: 404, code: 'SUBMISSION_NOT_FOUND' });

    // Other student (IDOR) -> 403
    mockGetDb.mockReturnValue(
      createMockTransactionDb({ sourceRows: [validSourceRow] }).db,
    );
    await expect(
      createSubmissionRevision('sub-1', 'student-attacker', { text: 'Updated essay' }),
    ).resolves.toEqual({ ok: false, status: 403, code: 'FORBIDDEN' });

    // Draft source submission -> 404
    mockGetDb.mockReturnValue(
      createMockTransactionDb({
        sourceRows: [{ ...validSourceRow, submissionStatus: 'draft' }],
      }).db,
    );
    await expect(
      createSubmissionRevision('sub-1', 'student-1', { text: 'Updated essay' }),
    ).resolves.toEqual({ ok: false, status: 404, code: 'SUBMISSION_NOT_FOUND' });

    // Assignment status = draft -> 403 ASSIGNMENT_NOT_AVAILABLE
    mockGetDb.mockReturnValue(
      createMockTransactionDb({
        sourceRows: [{ ...validSourceRow, assignmentStatus: 'draft' }],
      }).db,
    );
    await expect(
      createSubmissionRevision('sub-1', 'student-1', { text: 'Updated essay' }),
    ).resolves.toEqual({
      ok: false,
      status: 403,
      code: 'ASSIGNMENT_NOT_AVAILABLE',
    });

    // allowRevision = false -> 403 REVISION_NOT_ALLOWED
    mockGetDb.mockReturnValue(
      createMockTransactionDb({
        sourceRows: [{ ...validSourceRow, allowRevision: false }],
      }).db,
    );
    await expect(
      createSubmissionRevision('sub-1', 'student-1', { text: 'Updated essay' }),
    ).resolves.toEqual({ ok: false, status: 403, code: 'REVISION_NOT_ALLOWED' });

    // Unreleased source submission -> 409 SUBMISSION_NOT_RELEASED
    mockGetDb.mockReturnValue(
      createMockTransactionDb({
        sourceRows: [{ ...validSourceRow, gradeIsReleased: false }],
      }).db,
    );
    await expect(
      createSubmissionRevision('sub-1', 'student-1', { text: 'Updated essay' }),
    ).resolves.toEqual({ ok: false, status: 409, code: 'SUBMISSION_NOT_RELEASED' });

    // Max attempts reached -> 403 MAX_ATTEMPTS_REACHED
    mockGetDb.mockReturnValue(
      createMockTransactionDb({
        sourceRows: [{ ...validSourceRow, maxAttempts: 2 }],
        siblingRows: [
          {
            submissionId: 'sub-2',
            attemptNo: 2,
            submissionStatus: 'released',
            gradeId: 'grade-2',
            gradeIsReleased: true,
          },
          {
            submissionId: 'sub-1',
            attemptNo: 1,
            submissionStatus: 'released',
            gradeId: 'grade-1',
            gradeIsReleased: true,
          },
        ],
      }).db,
    );
    await expect(
      createSubmissionRevision('sub-1', 'student-1', { text: 'Updated essay' }),
    ).resolves.toEqual({ ok: false, status: 403, code: 'MAX_ATTEMPTS_REACHED' });

    // Pending sibling attempt exists -> 409 PENDING_REVISION_EXISTS
    mockGetDb.mockReturnValue(
      createMockTransactionDb({
        sourceRows: [validSourceRow],
        siblingRows: [
          {
            submissionId: 'sub-2',
            attemptNo: 2,
            submissionStatus: 'submitted',
            gradeId: null,
            gradeIsReleased: null,
          },
          {
            submissionId: 'sub-1',
            attemptNo: 1,
            submissionStatus: 'released',
            gradeId: 'grade-1',
            gradeIsReleased: true,
          },
        ],
      }).db,
    );
    await expect(
      createSubmissionRevision('sub-1', 'student-1', { text: 'Updated essay' }),
    ).resolves.toEqual({ ok: false, status: 409, code: 'PENDING_REVISION_EXISTS' });
  });

  it('maps PostgreSQL unique violation 23505 to 409 REVISION_CONFLICT and handles DB unavailable', async () => {
    const pgUniqueErr = Object.assign(new Error('duplicate key'), {
      code: '23505',
      constraint: 'submissions_assignment_student_attempt_uidx',
    });
    const { db } = createMockTransactionDb({
      sourceRows: [validSourceRow],
      siblingRows: [
        {
          submissionId: 'sub-1',
          attemptNo: 1,
          submissionStatus: 'released',
          gradeId: 'grade-1',
          gradeIsReleased: true,
        },
      ],
      insertError: pgUniqueErr,
    });
    mockGetDb.mockReturnValue(db);

    await expect(
      createSubmissionRevision('sub-1', 'student-1', { text: 'Concurrent essay' }),
    ).resolves.toEqual({ ok: false, status: 409, code: 'REVISION_CONFLICT' });

    mockGetDb.mockReturnValue(null);
    await expect(
      createSubmissionRevision('sub-1', 'student-1', { text: 'Essay' }),
    ).resolves.toEqual({ ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' });
  });
});

describe('POST /api/my-results/[submissionId]/revisions route security & responses', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enforces Origin CSRF check (403), requireSession (401), JSON & Zod validation (400), and Cache-Control: no-store', async () => {
    const { POST } = await import(
      '@/app/api/my-results/[submissionId]/revisions/route'
    );

    // Cross-origin CSRF rejected before session/DB
    const badOriginReq = new Request(
      'http://localhost:3000/api/my-results/sub-1/revisions',
      {
        method: 'POST',
        headers: {
          origin: 'https://evil.example.com',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ text: 'Hello world' }),
      },
    );
    const badOriginRes = await POST(badOriginReq, {
      params: Promise.resolve({ submissionId: 'sub-1' }),
    });
    expect(badOriginRes.status).toBe(403);
    expect(badOriginRes.headers.get('cache-control')).toBe('no-store');
    expect(await badOriginRes.json()).toEqual({ error: 'FORBIDDEN_ORIGIN' });
    expect(mockGetDb).not.toHaveBeenCalled();

    // Unauthenticated -> 401
    mockGetServerSession.mockResolvedValueOnce(null);
    const unauthReq = new Request(
      'http://localhost:3000/api/my-results/sub-1/revisions',
      {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3000',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ text: 'Hello world' }),
      },
    );
    const unauthRes = await POST(unauthReq, {
      params: Promise.resolve({ submissionId: 'sub-1' }),
    });
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.headers.get('cache-control')).toBe('no-store');

    // Invalid JSON -> 400 INVALID_JSON
    mockGetServerSession.mockResolvedValueOnce(makeStudentSession('student-1'));
    const invalidJsonReq = new Request(
      'http://localhost:3000/api/my-results/sub-1/revisions',
      {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3000',
          'content-type': 'application/json',
        },
        body: '{not-valid-json',
      },
    );
    const invalidJsonRes = await POST(invalidJsonReq, {
      params: Promise.resolve({ submissionId: 'sub-1' }),
    });
    expect(invalidJsonRes.status).toBe(400);
    expect(invalidJsonRes.headers.get('cache-control')).toBe('no-store');
    expect(await invalidJsonRes.json()).toEqual({ error: 'INVALID_JSON' });

    // Empty text -> 400 VALIDATION_ERROR
    mockGetServerSession.mockResolvedValueOnce(makeStudentSession('student-1'));
    const emptyTextReq = new Request(
      'http://localhost:3000/api/my-results/sub-1/revisions',
      {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3000',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ text: '   ' }),
      },
    );
    const emptyTextRes = await POST(emptyTextReq, {
      params: Promise.resolve({ submissionId: 'sub-1' }),
    });
    expect(emptyTextRes.status).toBe(400);
    expect(emptyTextRes.headers.get('cache-control')).toBe('no-store');
    const emptyPayload = await emptyTextRes.json();
    expect(emptyPayload.error).toBe('VALIDATION_ERROR');
    expect(emptyPayload.code).toBe('REVISION_TEXT_REQUIRED');
  });

  it('returns 201 with server-derived fields and ignores spoofed client attemptNo/wordCount/studentId/classId', async () => {
    const { POST } = await import(
      '@/app/api/my-results/[submissionId]/revisions/route'
    );
    mockGetServerSession.mockResolvedValueOnce(makeStudentSession('student-1'));

    const { db, insertedValues } = createMockTransactionDb({
      sourceRows: [
        {
          submissionId: 'sub-1',
          studentId: 'student-1',
          assignmentId: 'asg-1',
          submissionClassId: 'cls-real',
          assignmentClassId: 'cls-real',
          attemptNo: 1,
          submissionStatus: 'released',
          allowRevision: true,
          maxAttempts: 3,
          assignmentStatus: 'open',
          gradeId: 'grade-1',
          gradeIsReleased: true,
        },
      ],
      siblingRows: [
        {
          submissionId: 'sub-1',
          attemptNo: 1,
          submissionStatus: 'released',
          gradeId: 'grade-1',
          gradeIsReleased: true,
        },
      ],
    });
    mockGetDb.mockReturnValue(db);

    const req = new Request(
      'http://localhost:3000/api/my-results/sub-1/revisions',
      {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3000',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          text: 'One two three four.',
          attemptNo: 99,
          wordCount: 9999,
          studentId: 'evil-student',
          classId: 'evil-class',
        }),
      },
    );

    const res = await POST(req, {
      params: Promise.resolve({ submissionId: 'sub-1' }),
    });
    expect(res.status).toBe(201);
    expect(res.headers.get('cache-control')).toBe('no-store');

    const body = await res.json();
    expect(body.submissionId).toBe(body.submission.submissionId);
    expect(body.attemptNo).toBe(2);
    expect(body.submission.attemptNo).toBe(2);
    expect(body.submission.wordCount).toBe(4);
    expect(body.submission.classId).toBe('cls-real');
    expect(body.submission.status).toBe('submitted');

    const inserted = insertedValues[0] as Record<string, unknown>;
    expect(inserted.studentId).toBe('student-1');
    expect(inserted.classId).toBe('cls-real');
    expect(inserted.attemptNo).toBe(2);
    expect(inserted.wordCount).toBe(4);
  });
});

describe('Extended results queries: in-memory list scoreDelta & detail sibling attempts progression', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('computes scoreDelta and previousAttemptNo in-memory for released multi-attempt items in listStudentResults', async () => {
    const baseRow = {
      assignmentId: 'asg-1',
      assignmentTitle: 'CK1 Paragraph 1',
      moduleType: 'paragraph',
      wordCount: 150,
      classId: 'cls-1',
      classCode: 'CK1-51',
      className: 'CK1-51',
      courseId: 'c-1',
      courseSlug: 'ck1',
      courseTitleVi: 'CK1',
      courseTitleEn: 'CK1',
      rubricTitle: 'Academic Paragraph Rubric',
      rubricMaxScore: 10,
      gradeGraderType: 'teacher' as const,
      gradeMaxScore: 10,
      gradeInlineAnnotations: [],
    };

    const { db } = createSequentialSelectDb([
      [
        // Attempt 3 pending (unreleased) -> scoreDelta MUST stay null
        {
          ...baseRow,
          submissionId: 'sub-3',
          attemptNo: 3,
          submissionStatus: 'submitted',
          submittedAt: new Date('2026-12-02T10:00:00.000Z'),
          gradeId: 'g-unreleased',
          gradeIsReleased: false,
          gradeTotalScore: 9.5,
          gradeReleasedAt: null,
        },
        // Attempt 2 released (8.5 vs Attempt 1 7.8 => +0.7)
        {
          ...baseRow,
          submissionId: 'sub-2',
          attemptNo: 2,
          submissionStatus: 'released',
          submittedAt: new Date('2026-12-01T10:00:00.000Z'),
          gradeId: 'g-2',
          gradeIsReleased: true,
          gradeTotalScore: 8.5,
          gradeReleasedAt: new Date('2026-12-01T14:00:00.000Z'),
        },
        // Attempt 1 released -> first released attempt has null delta
        {
          ...baseRow,
          submissionId: 'sub-1',
          attemptNo: 1,
          submissionStatus: 'released',
          submittedAt: new Date('2026-11-28T10:00:00.000Z'),
          gradeId: 'g-1',
          gradeIsReleased: true,
          gradeTotalScore: 7.8,
          gradeReleasedAt: new Date('2026-11-29T10:00:00.000Z'),
        },
      ],
    ]);
    mockGetDb.mockReturnValue(db);

    const res = await listStudentResults('student-1');
    expect(db.select).toHaveBeenCalledTimes(1); // 0 extra SQL queries
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') {
      throw new Error('Expected ok');
    }

    const byId = new Map(res.items.map((item) => [item.submissionId, item]));
    expect(byId.get('sub-1')?.scoreDelta).toBeNull();
    expect(byId.get('sub-1')?.previousAttemptNo).toBeNull();
    expect(byId.get('sub-2')?.scoreDelta).toBe(0.7);
    expect(byId.get('sub-2')?.previousAttemptNo).toBe(1);
    expect(byId.get('sub-3')?.grade).toBeNull();
    expect(byId.get('sub-3')?.scoreDelta).toBeNull();
  });

  it('loads sibling attempts securely with status <> draft & is_released = true and computes progression + canSubmitRevision', async () => {
    const { db, whereArgs, leftJoinArgs } = createSequentialSelectDb([
      [
        {
          submissionId: 'sub-2',
          studentId: 'student-1',
          assignmentId: 'asg-1',
          assignmentTitle: 'CK1 Paragraph 1',
          assignmentStatus: 'open',
          moduleType: 'paragraph',
          allowRevision: true,
          maxAttempts: 3,
          attemptNo: 2,
          wordCount: 160,
          durationSec: 1200,
          submissionStatus: 'released',
          submittedAt: new Date('2026-12-01T08:00:00.000Z'),
          content: { text: 'Revised essay text.' },
          promptConfig: {},
          classId: 'cls-1',
          classCode: 'CK1-51',
          className: 'CK1-51',
          studentCodeInClass: 'HV07',
          courseId: 'c-1',
          courseSlug: 'ck1',
          courseTitleVi: 'CK1',
          courseTitleEn: 'CK1',
          rubricId: 'rubric-paragraph',
          rubricCode: 'paragraph',
          rubricTitle: 'Academic Paragraph Rubric',
          rubricMaxScore: 10,
          rubricCriteria: [],
          rubricErrorCodes: [],
          gradeId: 'grade-2',
          gradeIsReleased: true,
          gradeGraderType: 'teacher',
          gradeTotalScore: 8.5,
          gradeMaxScore: 10,
          gradeCriteriaScores: [
            { key: 'task_response', label: 'Task Response', score: 2.25, max: 2.5 },
            { key: 'grammar', label: 'Grammar', score: 2.0, max: 2.5 },
          ],
          gradeInlineAnnotations: [],
          gradeModelRewrite: 'Model rewrite v2',
          gradeOverallFeedback: 'Great improvement!',
          gradeReleasedAt: new Date('2026-12-01T12:00:00.000Z'),
        },
      ],
      [
        {
          submissionId: 'sub-1',
          attemptNo: 1,
          submissionStatus: 'released',
          submittedAt: new Date('2026-11-28T08:00:00.000Z'),
          gradeId: 'grade-1',
          gradeIsReleased: true,
          gradeTotalScore: 7.8,
          gradeMaxScore: 10,
          gradeCriteriaScores: [
            { key: 'task_response', label: 'Task Response', score: 1.75, max: 2.5 },
            { key: 'grammar', label: 'Grammar', score: 2.25, max: 2.5 },
          ],
          gradeReleasedAt: new Date('2026-11-29T12:00:00.000Z'),
        },
        {
          submissionId: 'sub-2',
          attemptNo: 2,
          submissionStatus: 'released',
          submittedAt: new Date('2026-12-01T08:00:00.000Z'),
          gradeId: 'grade-2',
          gradeIsReleased: true,
          gradeTotalScore: 8.5,
          gradeMaxScore: 10,
          gradeCriteriaScores: [
            { key: 'task_response', label: 'Task Response', score: 2.25, max: 2.5 },
            { key: 'grammar', label: 'Grammar', score: 2.0, max: 2.5 },
          ],
          gradeReleasedAt: new Date('2026-12-01T12:00:00.000Z'),
        },
      ],
    ]);
    mockGetDb.mockReturnValue(db);

    const res = await getStudentSubmissionDetail('sub-2', 'student-1');
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') {
      throw new Error('Expected ok');
    }

    // Verify sibling SQL predicates enforce status <> 'draft' and grades.is_released = true
    const siblingWhere = compileSql(whereArgs[1]);
    expect(siblingWhere.sql).toContain('"submissions"."assignment_id" = $1');
    expect(siblingWhere.sql).toContain('"submissions"."student_id" = $2');
    expect(siblingWhere.sql).toContain('"submissions"."status" <> $3');
    expect(siblingWhere.params).toEqual(['asg-1', 'student-1', 'draft']);

    const siblingJoin = compileSql(leftJoinArgs[3].on);
    expect(siblingJoin.sql).toContain('"grades"."is_released" = $1');
    expect(siblingJoin.params).toEqual([true]);

    expect(res.detail.attempts).toHaveLength(2);
    expect(res.detail.latestAttemptNo).toBe(2);
    expect(res.detail.hasPendingAttempt).toBe(false);
    expect(res.detail.canSubmitRevision).toBe(true);
    expect(res.detail.previousReleasedAttempt?.attemptNo).toBe(1);
    expect(res.detail.progression?.totalDelta).toBe(0.7);
    expect(res.detail.progression?.criteria.task_response.formattedDelta).toBe('+0.5');
    expect(res.detail.progression?.criteria.grammar.formattedDelta).toBe('-0.25');
  });
});
