import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/ai/grade/route';
import { aiUsageLogs, type SubmissionStatus } from '@/db/schema';
import { gradeSubmissionWithAi } from '@/lib/ai/grading-service';
import { AiProviderError } from '@/lib/ai/provider';
import type { AppSession } from '@/lib/auth';
import { getCanonicalRubricByCode } from '@/lib/grading/rubrics-catalog';

const pgDialect = new PgDialect();

function compileSql(expr: unknown): { sql: string; params: unknown[] } {
  return pgDialect.sqlToQuery(expr as SQL);
}

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockGetDb = vi.fn();
const mockIsStudentEnrolled =
  vi.fn<(userId: string, classId: string) => Promise<boolean>>();
const mockIsTeacherAssigned =
  vi.fn<(userId: string, classId: string) => Promise<boolean>>();
const mockRevalidatePath = vi.fn();
const mockEnforceRateLimits = vi.fn();

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
}));

vi.mock('@/lib/rate-limit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/rate-limit')>();
  return {
    ...actual,
    enforceRateLimits: (...args: unknown[]) => mockEnforceRateLimits(...args),
  };
});

vi.mock('@/lib/classes/enrollments', () => ({
  isStudentEnrolledInClassInDb: (userId: string, classId: string) =>
    mockIsStudentEnrolled(userId, classId),
}));

vi.mock('@/lib/classes/queries', () => ({
  isTeacherAssignedToClassInDb: (userId: string, classId: string) =>
    mockIsTeacherAssigned(userId, classId),
}));

vi.mock('next/cache', () => ({
  revalidatePath: (path: string) => mockRevalidatePath(path),
}));

const PARAGRAPH_RUBRIC = getCanonicalRubricByCode('paragraph')!;
const ESSAY_TEXT =
  'Students have many benefit from lifelong learning in modern society.';

function makeSession(
  role: 'student' | 'teacher' | 'admin',
  id = `${role}-1`,
): AppSession {
  return {
    user: {
      id,
      name: `${role} User`,
      email: `${role}@example.com`,
      username: `${role}_user`,
      displayUsername: `${role}_user`,
      role,
      studentCode: role === 'student' ? 'HV01' : null,
      preferredLang: 'vi',
      mustChangePassword: false,
    },
  };
}

function makeValidAiResponseJson(): string {
  const quote = 'have many benefit';
  const start = ESSAY_TEXT.indexOf(quote);
  const end = start + quote.length;

  return JSON.stringify({
    criteria_scores: PARAGRAPH_RUBRIC.criteria.map((c) => ({
      key: c.key,
      label: c.label,
      score: 2,
      max: c.max,
      comment: 'Well done.',
    })),
    inline_annotations: [
      {
        id: 'ann-1',
        start,
        end,
        quote,
        errorCode: 'GR',
        comment: 'Use plural noun "benefits".',
        suggestion: 'have many benefits',
      },
    ],
    model_rewrite:
      'Students gain many benefits from lifelong learning in modern society.',
    overall_feedback: 'Good structure; watch plural nouns.',
  });
}

function makeQueryChain<T>(rows: T[], onWhere?: (expr: unknown) => void) {
  const chain = {
    from: () => chain,
    innerJoin: () => chain,
    leftJoin: () => chain,
    where: (expr: unknown) => {
      onWhere?.(expr);
      return chain;
    },
    orderBy: () => chain,
    limit: async () => rows,
    then: (onFulfilled?: (val: T[]) => unknown) =>
      Promise.resolve(rows).then(onFulfilled),
  };
  return chain;
}

interface MockDbOptions {
  submissionStatus?: SubmissionStatus;
  studentId?: string;
  classId?: string | null;
  essayText?: string;
  aiInstantRelease?: boolean;
  classAiDailyQuota?: number;
  teacherGrades?: Array<{ id: string; isReleased: boolean }>;
  preCount?: number;
  txCount?: number;
  txRubricId?: string;
}

function makeMockDb(opts: MockDbOptions = {}) {
  const submissionStatus = opts.submissionStatus ?? 'submitted';
  const studentId = opts.studentId ?? 'student-1';
  const classId = opts.classId === undefined ? 'class-1' : opts.classId;
  const essayText = opts.essayText ?? ESSAY_TEXT;
  const aiInstantRelease = opts.aiInstantRelease ?? false;
  const classAiDailyQuota = opts.classAiDailyQuota ?? 5;
  const teacherGrades = opts.teacherGrades ?? [];
  const preCount = opts.preCount ?? 0;
  const txCount = opts.txCount ?? preCount;
  const txRubricId = opts.txRubricId ?? PARAGRAPH_RUBRIC.id;

  const insertedLogs: Array<Record<string, unknown>> = [];
  const updatedLogs: Array<{ set: unknown; where: unknown }> = [];
  const deletedLogWheres: unknown[] = [];
  const upsertedGrades: unknown[] = [];
  const updatedSubmissions: unknown[] = [];
  const executedLocks: unknown[] = [];
  const outerWheres: unknown[] = [];
  const txWheres: unknown[] = [];
  const events: string[] = [];

  const targetRow = {
    submissionId: 'sub-1',
    assignmentId: 'assign-1',
    studentId,
    submissionClassId: classId,
    submissionStatus,
    content: essayText ? { text: essayText } : {},
    assignmentTitle: 'Academic Paragraph',
    assignmentClassId: classId,
    moduleType: 'paragraph',
    promptConfig: { aiInstantRelease },
    rubricId: PARAGRAPH_RUBRIC.id,
    rubricCode: PARAGRAPH_RUBRIC.code,
    rubricTitle: PARAGRAPH_RUBRIC.title,
    rubricMaxScore: PARAGRAPH_RUBRIC.maxScore,
    rubricCriteria: PARAGRAPH_RUBRIC.criteria,
    rubricErrorCodes: PARAGRAPH_RUBRIC.errorCodes,
    rubricAiSystemPrompt: PARAGRAPH_RUBRIC.aiSystemPrompt,
    classAiDailyQuota,
  };

  let outerSelectIndex = 0;
  let txSelectIndex = 0;

  const mockUpdate = vi.fn((table: unknown) => ({
    set: (val: unknown) => ({
      where: async (expr: unknown) => {
        if (table === aiUsageLogs) {
          updatedLogs.push({ set: val, where: expr });
          events.push('log_update');
        } else {
          updatedSubmissions.push(val);
        }
        return [];
      },
    }),
  }));

  const db = {
    select: vi.fn(() => {
      outerSelectIndex += 1;
      const idx = outerSelectIndex;
      const onWhere = (expr: unknown) => {
        outerWheres.push({ idx, expr });
      };
      if (idx === 1) {
        return makeQueryChain([targetRow], onWhere);
      }
      if (idx === 2) {
        return makeQueryChain(teacherGrades, onWhere);
      }
      return makeQueryChain([{ total: preCount }], onWhere);
    }),
    update: mockUpdate,
    delete: vi.fn((table: unknown) => ({
      where: async (expr: unknown) => {
        if (table === aiUsageLogs) {
          deletedLogWheres.push(expr);
          events.push('log_delete');
        }
        return [];
      },
    })),
    transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => {
      txSelectIndex = 0;
      const tx = {
        select: vi.fn(() => {
          txSelectIndex += 1;
          const idx = txSelectIndex;
          const onWhere = (expr: unknown) => {
            txWheres.push({ idx, expr });
          };
          if (idx === 1) {
            return makeQueryChain(
              [
                {
                  submissionId: 'sub-1',
                  submissionStatus,
                  submissionClassId: classId,
                  assignmentClassId: classId,
                  rubricId: txRubricId,
                  promptConfig: { aiInstantRelease },
                  classAiDailyQuota,
                },
              ],
              onWhere,
            );
          }
          if (idx === 2) {
            return makeQueryChain(teacherGrades, onWhere);
          }
          return makeQueryChain([{ total: txCount }], onWhere);
        }),
        execute: vi.fn(async (query: unknown) => {
          executedLocks.push(query);
          return { rows: [] };
        }),
        insert: vi.fn(() => ({
          values: (val: unknown) => {
            if (val && typeof val === 'object' && 'provider' in val) {
              insertedLogs.push(val as Record<string, unknown>);
              events.push('log_insert');
              return Promise.resolve();
            }
            upsertedGrades.push(val);
            return {
              onConflictDoUpdate: () => ({
                returning: async () => [
                  {
                    ...(val as Record<string, unknown>),
                    updatedAt: new Date('2026-12-03T10:00:00.000Z'),
                  },
                ],
              }),
            };
          },
        })),
        update: mockUpdate,
      };
      return cb(tx);
    }),
  };

  return {
    db,
    insertedLogs,
    updatedLogs,
    deletedLogWheres,
    upsertedGrades,
    updatedSubmissions,
    executedLocks,
    outerWheres,
    txWheres,
    events,
  };
}

describe('Story 5.3: POST /api/ai/grade & gradeSubmissionWithAi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsStudentEnrolled.mockResolvedValue(true);
    mockIsTeacherAssigned.mockResolvedValue(true);
    mockEnforceRateLimits.mockResolvedValue({
      ok: true,
      count: 1,
      remaining: 5,
      resetAtMs: Date.now() + 60_000,
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('rejects unauthenticated requests, foreign origins, invalid JSON, and unauthorized actors fail-closed', async () => {
    const badOriginReq = new Request('http://localhost:3500/api/ai/grade', {
      method: 'POST',
      headers: {
        origin: 'https://evil.example',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ submissionId: 'sub-1' }),
    });
    const badOriginRes = await POST(badOriginReq);
    expect(badOriginRes.status).toBe(403);
    expect(badOriginRes.headers.get('cache-control')).toContain('no-store');
    await expect(badOriginRes.json()).resolves.toMatchObject({
      error: 'FORBIDDEN_ORIGIN',
      message: { vi: expect.any(String), en: expect.any(String) },
    });

    mockGetServerSession.mockResolvedValueOnce(null);
    const unauthRes = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ submissionId: 'sub-1' }),
      }),
    );
    expect(unauthRes.status).toBe(401);
    await expect(unauthRes.json()).resolves.toMatchObject({
      error: 'UNAUTHORIZED',
      message: { vi: expect.any(String), en: expect.any(String) },
    });

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const badJsonRes = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{invalid',
      }),
    );
    expect(badJsonRes.status).toBe(400);
    await expect(badJsonRes.json()).resolves.toMatchObject({
      error: 'INVALID_JSON',
      message: { vi: expect.any(String), en: expect.any(String) },
    });

    // Foreign student, unenrolled student, unassigned teacher, teacher on classId: null
    const mockOtherStudent = makeMockDb({ studentId: 'student-2' });
    mockGetDb.mockReturnValueOnce(mockOtherStudent.db);
    expect(
      await gradeSubmissionWithAi(
        { id: 'student-1', role: 'student' },
        { submissionId: 'sub-1' },
      ),
    ).toMatchObject({ ok: false, status: 403, code: 'FORBIDDEN' });

    const mockUnenrolledStudent = makeMockDb({ classId: 'class-1' });
    mockGetDb.mockReturnValueOnce(mockUnenrolledStudent.db);
    mockIsStudentEnrolled.mockResolvedValueOnce(false);
    expect(
      await gradeSubmissionWithAi(
        { id: 'student-1', role: 'student' },
        { submissionId: 'sub-1' },
      ),
    ).toMatchObject({ ok: false, status: 403, code: 'FORBIDDEN' });

    const mockUnassignedTeacher = makeMockDb();
    mockGetDb.mockReturnValueOnce(mockUnassignedTeacher.db);
    mockIsTeacherAssigned.mockResolvedValueOnce(false);
    expect(
      await gradeSubmissionWithAi(
        { id: 'teacher-1', role: 'teacher' },
        { submissionId: 'sub-1' },
      ),
    ).toMatchObject({ ok: false, status: 403, code: 'FORBIDDEN' });

    const mockNullClassTeacher = makeMockDb({ classId: null });
    mockGetDb.mockReturnValueOnce(mockNullClassTeacher.db);
    expect(
      await gradeSubmissionWithAi(
        { id: 'teacher-1', role: 'teacher' },
        { submissionId: 'sub-1' },
      ),
    ).toMatchObject({ ok: false, status: 403, code: 'FORBIDDEN' });
  });

  it('blocks draft/empty submissions and student re-grading when teacher grade already exists (409)', async () => {
    mockGetDb.mockReturnValueOnce(makeMockDb({ submissionStatus: 'draft' }).db);
    expect(
      await gradeSubmissionWithAi(
        { id: 'student-1', role: 'student' },
        { submissionId: 'sub-1' },
      ),
    ).toMatchObject({ ok: false, status: 400, code: 'SUBMISSION_DRAFT' });

    mockGetDb.mockReturnValueOnce(makeMockDb({ essayText: '   ' }).db);
    expect(
      await gradeSubmissionWithAi(
        { id: 'student-1', role: 'student' },
        { submissionId: 'sub-1' },
      ),
    ).toMatchObject({ ok: false, status: 400, code: 'SUBMISSION_EMPTY' });

    mockGetDb.mockReturnValueOnce(
      makeMockDb({
        submissionStatus: 'teacher_reviewed',
        teacherGrades: [{ id: 'g-teacher', isReleased: false }],
      }).db,
    );
    expect(
      await gradeSubmissionWithAi(
        { id: 'student-1', role: 'student' },
        { submissionId: 'sub-1' },
      ),
    ).toMatchObject({
      ok: false,
      status: 409,
      code: 'ALREADY_GRADED_BY_TEACHER',
    });
  });

  it('enforces daily UTC+7 class quota (including 0 and concurrent lock race) with 429 & Retry-After without calling AI', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('AI_PROVIDER', 'gemini');
    vi.stubEnv('GEMINI_API_KEY', 'secret-key');

    // Pre-check blocks when used == quota
    mockGetDb.mockReturnValueOnce(
      makeMockDb({ classAiDailyQuota: 5, preCount: 5 }).db,
    );
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));

    const res429 = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ submissionId: 'sub-1' }),
      }),
    );
    expect(res429.status).toBe(429);
    expect(Number(res429.headers.get('Retry-After'))).toBeGreaterThan(0);
    const body429 = await res429.json();
    expect(body429.error).toBe('AI_QUOTA_EXCEEDED');
    expect(body429.quota).toBe(5);
    expect(body429.message.vi).toBeTruthy();
    expect(body429.message.en).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();

    // Quota = 0 disables AI for student
    mockGetDb.mockReturnValueOnce(
      makeMockDb({ classAiDailyQuota: 0, preCount: 0 }).db,
    );
    const disabledRes = await gradeSubmissionWithAi(
      { id: 'student-1', role: 'student' },
      { submissionId: 'sub-1' },
    );
    expect(disabledRes).toMatchObject({
      ok: false,
      status: 429,
      code: 'AI_QUOTA_EXCEEDED',
      quota: 0,
    });
    expect(fetchMock).not.toHaveBeenCalled();

    // Concurrent race: preCount=4 (passes pre-check), txCount=5 after pg_advisory_xact_lock blocks BEFORE AI call
    const raceMock = makeMockDb({
      classAiDailyQuota: 5,
      preCount: 4,
      txCount: 5,
    });
    const raceGenerateSpy = vi.fn(async () => ({
      provider: 'gemini' as const,
      model: 'gemini-2.5-flash',
      rawText: makeValidAiResponseJson(),
      promptTokens: 50,
      completionTokens: 20,
      tokensUsed: 70,
    }));
    mockGetDb.mockReturnValueOnce(raceMock.db);
    const raceRes = await gradeSubmissionWithAi(
      { id: 'student-1', role: 'student' },
      { submissionId: 'sub-1' },
      {
        now: () => new Date('2026-12-03T18:00:00.000Z'), // 2026-12-04T01:00:00+07:00
        provider: {
          name: 'gemini',
          model: 'gemini-2.5-flash',
          generateGrade: raceGenerateSpy,
        },
      },
    );
    expect(raceRes).toMatchObject({
      ok: false,
      status: 429,
      code: 'AI_QUOTA_EXCEEDED',
    });
    expect(raceGenerateSpy).not.toHaveBeenCalled();
    expect(raceMock.executedLocks).toHaveLength(2);
    const forUpdateCompiled = compileSql(raceMock.executedLocks[0]);
    expect(forUpdateCompiled.sql).toContain('FOR UPDATE');
    expect(forUpdateCompiled.params).toEqual(['sub-1']);

    const advisoryCompiled = compileSql(raceMock.executedLocks[1]);
    expect(advisoryCompiled.sql).toContain('pg_advisory_xact_lock');
    expect(advisoryCompiled.params).toEqual(['ai_quota:student-1', 'class-1']);

    const preQuotaWhere = raceMock.outerWheres.find(
      (entry) => (entry as { idx: number }).idx === 3,
    ) as { expr: unknown } | undefined;
    expect(preQuotaWhere).toBeDefined();
    const compiledCountWhere = compileSql(preQuotaWhere!.expr);
    expect(compiledCountWhere.sql).toContain('"ai_usage_logs"."user_id"');
    expect(compiledCountWhere.sql).toContain('"ai_usage_logs"."class_id"');
    expect(compiledCountWhere.sql).toContain('"ai_usage_logs"."created_at" >=');
    expect(compiledCountWhere.sql).toContain('"ai_usage_logs"."created_at" <');
    expect(compiledCountWhere.params).toEqual([
      'student-1',
      'class-1',
      '2026-12-03T17:00:00.000Z',
      '2026-12-04T17:00:00.000Z',
    ]);

    const txQuotaWhere = raceMock.txWheres.find(
      (entry) => (entry as { idx: number }).idx === 3,
    ) as { expr: unknown } | undefined;
    expect(txQuotaWhere).toBeDefined();
    expect(compileSql(txQuotaWhere!.expr).params).toEqual([
      'student-1',
      'class-1',
      '2026-12-03T17:00:00.000Z',
      '2026-12-04T17:00:00.000Z',
    ]);

    expect(raceMock.insertedLogs).toHaveLength(0);
    expect(raceMock.upsertedGrades).toHaveLength(0);
  });

  it('saves unreleased AI grade & sets ai_graded in teacher-review mode, and instant-releases in self-practice mode', async () => {
    vi.stubEnv('AI_PROVIDER', 'gemini');
    vi.stubEnv('GEMINI_API_KEY', 'secret-gemini');
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            candidates: [
              { content: { parts: [{ text: makeValidAiResponseJson() }] } },
            ],
            usageMetadata: {
              promptTokenCount: 200,
              candidatesTokenCount: 80,
              totalTokenCount: 310,
            },
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal('fetch', fetchMock);

    // 1. Teacher-review mode (aiInstantRelease = false)
    const teacherModeMock = makeMockDb({
      submissionStatus: 'submitted',
      aiInstantRelease: false,
    });
    mockGetDb.mockReturnValueOnce(teacherModeMock.db);
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));

    const resTeacher = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ submissionId: 'sub-1' }),
      }),
    );
    expect(resTeacher.status).toBe(200);
    const dataTeacher = await resTeacher.json();
    expect(dataTeacher.submissionStatus).toBe('ai_graded');
    expect(dataTeacher.grade.isReleased).toBe(false);
    expect(dataTeacher.grade.releasedAt).toBeNull();
    expect(dataTeacher.grade.totalScore).toBe(8);
    expect(dataTeacher.quota.unlimited).toBe(true);
    expect(teacherModeMock.insertedLogs).toHaveLength(1);
    expect(teacherModeMock.upsertedGrades[0]).toMatchObject({
      graderType: 'ai',
      graderId: null,
      isReleased: false,
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith('/teacher/grading');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/my-results');

    // 2. Self-practice instant release (aiInstantRelease = true, no teacher grade, student quota & usage log check)
    const instantMock = makeMockDb({
      submissionStatus: 'submitted',
      aiInstantRelease: true,
      classId: null,
      preCount: 1,
      txCount: 1,
      classAiDailyQuota: 5,
    });
    mockGetDb.mockReturnValueOnce(instantMock.db);
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));

    const resInstant = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ submissionId: 'sub-1' }),
      }),
    );
    expect(resInstant.status).toBe(200);
    const dataInstant = await resInstant.json();
    expect(dataInstant.submissionStatus).toBe('released');
    expect(dataInstant.grade.isReleased).toBe(true);
    expect(dataInstant.grade.releasedAt).toBeTruthy();
    expect(dataInstant.quota).toEqual({
      unlimited: false,
      used: 2,
      quota: 5,
      remaining: 3,
    });
    expect(instantMock.insertedLogs).toHaveLength(1);
    expect(instantMock.insertedLogs[0]).toMatchObject({
      userId: 'student-1',
      classId: null,
      submissionId: 'sub-1',
      provider: 'gemini',
      tokensUsed: 0,
      promptTokens: null,
      completionTokens: null,
    });
    expect(instantMock.updatedLogs).toHaveLength(1);
    expect(instantMock.updatedLogs[0]?.set).toMatchObject({
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      tokensUsed: 310,
      promptTokens: 200,
      completionTokens: 80,
    });
    expect(compileSql(instantMock.updatedLogs[0]?.where).params).toEqual([
      instantMock.insertedLogs[0]?.id,
    ]);
    expect(instantMock.upsertedGrades[0]).toMatchObject({
      graderType: 'ai',
      graderId: null,
      isReleased: true,
    });

    // Verify class_id IS NULL predicate compiled for classless self-practice
    const nullClassWhere = instantMock.outerWheres.find(
      (entry) => (entry as { idx: number }).idx === 3,
    ) as { expr: unknown } | undefined;
    expect(compileSql(nullClassWhere!.expr).sql).toContain(
      '"ai_usage_logs"."class_id" is null',
    );
  });

  it('never downgrades teacher_reviewed/released status, supports admin, keeps AI-released invariant, and detects stale rubric', async () => {
    const reviewedMock = makeMockDb({
      submissionStatus: 'released',
      aiInstantRelease: true,
      teacherGrades: [{ id: 'g-teacher', isReleased: true }],
    });
    mockGetDb.mockReturnValueOnce(reviewedMock.db);

    const res = await gradeSubmissionWithAi(
      { id: 'teacher-1', role: 'teacher' },
      { submissionId: 'sub-1' },
      {
        provider: {
          name: 'openai',
          model: 'gpt-4o-mini',
          generateGrade: async () => ({
            provider: 'openai',
            model: 'gpt-4o-mini',
            rawText: makeValidAiResponseJson(),
            promptTokens: 100,
            completionTokens: 40,
            tokensUsed: 140,
          }),
        },
      },
    );

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.submissionStatus).toBe('released');
      expect(res.data.grade.isReleased).toBe(false);
    }
    expect(reviewedMock.updatedSubmissions[0]).toMatchObject({
      status: 'released',
    });

    // teacher_reviewed with aiInstantRelease: true keeps teacher_reviewed and isReleased: false
    const teacherDraftMock = makeMockDb({
      submissionStatus: 'teacher_reviewed',
      aiInstantRelease: true,
      teacherGrades: [{ id: 'g-teacher', isReleased: false }],
    });
    mockGetDb.mockReturnValueOnce(teacherDraftMock.db);
    const teacherDraftRes = await gradeSubmissionWithAi(
      { id: 'admin-1', role: 'admin' },
      { submissionId: 'sub-1' },
      {
        provider: {
          name: 'gemini',
          model: 'gemini-2.5-flash',
          generateGrade: async () => ({
            provider: 'gemini',
            model: 'gemini-2.5-flash',
            rawText: makeValidAiResponseJson(),
            promptTokens: 80,
            completionTokens: 30,
            tokensUsed: 110,
          }),
        },
      },
    );
    expect(teacherDraftRes.ok).toBe(true);
    if (teacherDraftRes.ok) {
      expect(teacherDraftRes.data.submissionStatus).toBe('teacher_reviewed');
      expect(teacherDraftRes.data.grade.isReleased).toBe(false);
      expect(teacherDraftRes.data.quota.unlimited).toBe(true);
    }
    expect(teacherDraftMock.insertedLogs).toHaveLength(1);

    // Re-running AI on an AI-released submission (no teacher grade) after aiInstantRelease turns false keeps isReleased: true & releasedAt non-null
    const aiReleasedRegradeMock = makeMockDb({
      submissionStatus: 'released',
      aiInstantRelease: false,
      teacherGrades: [],
    });
    mockGetDb.mockReturnValueOnce(aiReleasedRegradeMock.db);
    const regradeRes = await gradeSubmissionWithAi(
      { id: 'student-1', role: 'student' },
      { submissionId: 'sub-1' },
      {
        provider: {
          name: 'gemini',
          model: 'gemini-2.5-flash',
          generateGrade: async () => ({
            provider: 'gemini',
            model: 'gemini-2.5-flash',
            rawText: makeValidAiResponseJson(),
            promptTokens: 60,
            completionTokens: 25,
            tokensUsed: 85,
          }),
        },
      },
    );
    expect(regradeRes.ok).toBe(true);
    if (regradeRes.ok) {
      expect(regradeRes.data.submissionStatus).toBe('released');
      expect(regradeRes.data.grade.isReleased).toBe(true);
      expect(regradeRes.data.grade.releasedAt).toBeTruthy();
    }

    // Stale rubric changed during AI call returns 409 STALE_SUBMISSION_STATE
    const staleMock = makeMockDb({ txRubricId: 'rubric-other' });
    mockGetDb.mockReturnValueOnce(staleMock.db);
    const staleRes = await gradeSubmissionWithAi(
      { id: 'teacher-1', role: 'teacher' },
      { submissionId: 'sub-1' },
      {
        provider: {
          name: 'gemini',
          model: 'gemini-2.5-flash',
          generateGrade: async () => ({
            provider: 'gemini',
            model: 'gemini-2.5-flash',
            rawText: makeValidAiResponseJson(),
            promptTokens: 60,
            completionTokens: 25,
            tokensUsed: 85,
          }),
        },
      },
    );
    expect(staleRes).toMatchObject({
      ok: false,
      status: 409,
      code: 'STALE_SUBMISSION_STATE',
    });
    expect(staleMock.insertedLogs).toHaveLength(0);
    expect(staleMock.upsertedGrades).toHaveLength(0);
  });

  it('reserves student quota before provider calls, keeps & finalizes log on AI_INVALID_OUTPUT, and refunds on provider failures', async () => {
    vi.stubEnv('AI_PROVIDER', 'anthropic');
    vi.stubEnv('ANTHROPIC_API_KEY', 'secret-anthropic');

    // (a) Invalid JSON output keeps the reserved row and updates actual token counts
    const invalidMock = makeMockDb();
    mockGetDb.mockReturnValueOnce(invalidMock.db);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        invalidMock.events.push('provider_called');
        return new Response(
          JSON.stringify({
            content: [{ type: 'text', text: '{"criteria_scores":[]}' }],
            usage: { input_tokens: 150, output_tokens: 40 },
          }),
          { status: 200 },
        );
      }),
    );
    const invalidRes = await gradeSubmissionWithAi(
      { id: 'student-1', role: 'student' },
      { submissionId: 'sub-1' },
    );
    expect(invalidRes).toMatchObject({
      ok: false,
      status: 502,
      code: 'AI_INVALID_OUTPUT',
    });
    expect(invalidMock.db.transaction).toHaveBeenCalledTimes(1);
    expect(invalidMock.events).toEqual([
      'log_insert',
      'provider_called',
      'log_update',
    ]);
    expect(invalidMock.insertedLogs).toHaveLength(1);
    expect(invalidMock.insertedLogs[0]).toMatchObject({
      userId: 'student-1',
      classId: 'class-1',
      submissionId: 'sub-1',
      tokensUsed: 0,
      promptTokens: null,
      completionTokens: null,
    });
    expect(invalidMock.deletedLogWheres).toHaveLength(0);
    expect(invalidMock.updatedLogs).toHaveLength(1);
    expect(invalidMock.updatedLogs[0]?.set).toMatchObject({
      provider: 'anthropic',
      tokensUsed: 190,
      promptTokens: 150,
      completionTokens: 40,
    });
    expect(compileSql(invalidMock.updatedLogs[0]?.where).params).toEqual([
      invalidMock.insertedLogs[0]?.id,
    ]);
    expect(invalidMock.upsertedGrades).toHaveLength(0);
    expect(invalidMock.updatedSubmissions).toHaveLength(0);

    // (b) Upstream HTTP 500 error refunds the reserved row
    const errMock = makeMockDb();
    mockGetDb.mockReturnValueOnce(errMock.db);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        errMock.events.push('provider_called');
        return new Response('upstream failure', { status: 500 });
      }),
    );
    const errRes = await gradeSubmissionWithAi(
      { id: 'student-1', role: 'student' },
      { submissionId: 'sub-1' },
    );
    expect(errRes).toMatchObject({
      ok: false,
      status: 502,
      code: 'AI_PROVIDER_ERROR',
    });
    expect(errMock.db.transaction).toHaveBeenCalledTimes(1);
    expect(errMock.events).toEqual([
      'log_insert',
      'provider_called',
      'log_delete',
    ]);
    expect(errMock.insertedLogs).toHaveLength(1);
    expect(errMock.deletedLogWheres).toHaveLength(1);
    expect(compileSql(errMock.deletedLogWheres[0]).params).toEqual([
      errMock.insertedLogs[0]?.id,
    ]);
    expect(errMock.upsertedGrades).toHaveLength(0);

    // (b) Provider timeout and call-time unconfigured error refund the reserved row
    const timeoutMock = makeMockDb();
    mockGetDb.mockReturnValueOnce(timeoutMock.db);
    const timeoutRes = await gradeSubmissionWithAi(
      { id: 'student-1', role: 'student' },
      { submissionId: 'sub-1' },
      {
        provider: {
          name: 'anthropic',
          model: 'claude-sonnet-4-6',
          generateGrade: async () => {
            timeoutMock.events.push('provider_called');
            throw new AiProviderError(
              'AI_PROVIDER_TIMEOUT',
              504,
              'Timed out',
              'anthropic',
            );
          },
        },
      },
    );
    expect(timeoutRes).toMatchObject({
      ok: false,
      status: 504,
      code: 'AI_PROVIDER_TIMEOUT',
    });
    expect(timeoutMock.events).toEqual([
      'log_insert',
      'provider_called',
      'log_delete',
    ]);
    expect(compileSql(timeoutMock.deletedLogWheres[0]).params).toEqual([
      timeoutMock.insertedLogs[0]?.id,
    ]);

    const uncfgCallMock = makeMockDb();
    mockGetDb.mockReturnValueOnce(uncfgCallMock.db);
    const uncfgCallRes = await gradeSubmissionWithAi(
      { id: 'student-1', role: 'student' },
      { submissionId: 'sub-1' },
      {
        provider: {
          name: 'anthropic',
          model: 'claude-sonnet-4-6',
          generateGrade: async () => {
            uncfgCallMock.events.push('provider_called');
            throw new AiProviderError(
              'AI_PROVIDER_UNCONFIGURED',
              503,
              'Missing key',
              'anthropic',
            );
          },
        },
      },
    );
    expect(uncfgCallRes).toMatchObject({
      ok: false,
      status: 503,
      code: 'AI_PROVIDER_UNCONFIGURED',
    });
    expect(uncfgCallMock.events).toEqual([
      'log_insert',
      'provider_called',
      'log_delete',
    ]);
    expect(compileSql(uncfgCallMock.deletedLogWheres[0]).params).toEqual([
      uncfgCallMock.insertedLogs[0]?.id,
    ]);

    // (c) Successful student call reserves quota before invoking provider and updates the same row once
    const orderedMock = makeMockDb({ preCount: 2, txCount: 2 });
    mockGetDb.mockReturnValueOnce(orderedMock.db);
    const orderedRes = await gradeSubmissionWithAi(
      { id: 'student-1', role: 'student' },
      { submissionId: 'sub-1' },
      {
        provider: {
          name: 'anthropic',
          model: 'claude-sonnet-4-6',
          generateGrade: async () => {
            orderedMock.events.push('provider_called');
            return {
              provider: 'anthropic',
              model: 'claude-sonnet-4-6',
              rawText: makeValidAiResponseJson(),
              promptTokens: 100,
              completionTokens: 50,
              tokensUsed: 150,
            };
          },
        },
      },
    );
    expect(orderedRes.ok).toBe(true);
    expect(orderedMock.events).toEqual([
      'log_insert',
      'provider_called',
      'log_update',
    ]);
    expect(orderedMock.insertedLogs).toHaveLength(1);
    expect(orderedMock.updatedLogs).toHaveLength(1);
    expect(compileSql(orderedMock.updatedLogs[0]?.where).params).toEqual([
      orderedMock.insertedLogs[0]?.id,
    ]);
  });

  it('returns structured HTTP 404, 503, and 504 errors via POST /api/ai/grade', async () => {
    // 404 SUBMISSION_NOT_FOUND
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    mockGetDb.mockReturnValueOnce({
      select: vi.fn(() => makeQueryChain([])),
    });
    const res404 = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ submissionId: 'sub-missing' }),
      }),
    );
    expect(res404.status).toBe(404);
    expect(res404.headers.get('cache-control')).toContain('no-store');
    await expect(res404.json()).resolves.toMatchObject({
      error: 'SUBMISSION_NOT_FOUND',
      message: { vi: expect.any(String), en: expect.any(String) },
    });

    // 503 DATABASE_UNAVAILABLE
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    mockGetDb.mockReturnValueOnce(null);
    const res503Db = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ submissionId: 'sub-1' }),
      }),
    );
    expect(res503Db.status).toBe(503);
    expect(res503Db.headers.get('cache-control')).toContain('no-store');
    await expect(res503Db.json()).resolves.toMatchObject({
      error: 'DATABASE_UNAVAILABLE',
      message: { vi: expect.any(String), en: expect.any(String) },
    });

    // 503 AI_PROVIDER_UNCONFIGURED
    vi.stubEnv('AI_PROVIDER', 'gemini');
    vi.stubEnv('GEMINI_API_KEY', '');
    const unconfiguredMock = makeMockDb();
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    mockGetDb.mockReturnValueOnce(unconfiguredMock.db);
    const res503Provider = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ submissionId: 'sub-1' }),
      }),
    );
    expect(res503Provider.status).toBe(503);
    expect(unconfiguredMock.db.transaction).not.toHaveBeenCalled();
    await expect(res503Provider.json()).resolves.toMatchObject({
      error: 'AI_PROVIDER_UNCONFIGURED',
      message: { vi: expect.any(String), en: expect.any(String) },
    });

    // 504 AI_PROVIDER_TIMEOUT
    vi.stubEnv('GEMINI_API_KEY', 'secret-gemini');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const err = new Error('Timed out');
        err.name = 'TimeoutError';
        throw err;
      }),
    );
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    mockGetDb.mockReturnValueOnce(makeMockDb().db);
    const res504 = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ submissionId: 'sub-1' }),
      }),
    );
    expect(res504.status).toBe(504);
    expect(res504.headers.get('cache-control')).toContain('no-store');
    await expect(res504.json()).resolves.toMatchObject({
      error: 'AI_PROVIDER_TIMEOUT',
      message: { vi: expect.any(String), en: expect.any(String) },
    });
  });

  it('allows admin provider/model override with safe validation while rejecting non-admin overrides', async () => {
    vi.stubEnv('AI_PROVIDER', 'gemini');
    vi.stubEnv('GEMINI_API_KEY', 'secret-gemini');
    vi.stubEnv('OPENAI_API_KEY', 'secret-openai');

    const openaiFetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: makeValidAiResponseJson() } }],
            usage: {
              prompt_tokens: 120,
              completion_tokens: 60,
              total_tokens: 180,
            },
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal('fetch', openaiFetch);

    // 1. Admin overrides provider & model
    const adminMock = makeMockDb();
    mockGetDb.mockReturnValueOnce(adminMock.db);
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));

    const adminRes = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          submissionId: 'sub-1',
          provider: 'openai',
          model: 'gpt-4o-mini',
        }),
      }),
    );
    expect(adminRes.status).toBe(200);
    const adminBody = await adminRes.json();
    expect(adminBody.provider).toBe('openai');
    expect(adminBody.model).toBe('gpt-4o-mini');
    expect(adminMock.insertedLogs[0]).toMatchObject({
      provider: 'openai',
      model: 'gpt-4o-mini',
      tokensUsed: 180,
    });
    const [reqUrl, reqInit] = openaiFetch.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(reqUrl).toBe('https://api.openai.com/v1/chat/completions');
    expect(JSON.parse(reqInit.body as string)).toMatchObject({
      model: 'gpt-4o-mini',
    });

    // 2. Unsafe model format rejected with 400 VALIDATION_ERROR without calling fetch
    openaiFetch.mockClear();
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const badModelRes = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          submissionId: 'sub-1',
          provider: 'gemini',
          model: '../secret/model',
        }),
      }),
    );
    expect(badModelRes.status).toBe(400);
    await expect(badModelRes.json()).resolves.toMatchObject({
      error: 'VALIDATION_ERROR',
    });
    expect(openaiFetch).not.toHaveBeenCalled();

    // 3. Student is always rejected with 403 FORBIDDEN when sending provider/model
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentOverrideRes = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          submissionId: 'sub-1',
          provider: 'openai',
          model: 'gpt-4o',
        }),
      }),
    );
    expect(studentOverrideRes.status).toBe(403);
    await expect(studentOverrideRes.json()).resolves.toMatchObject({
      error: 'FORBIDDEN',
      message: { vi: expect.any(String), en: expect.any(String) },
    });

    // 4. Teacher can choose a provider with configured API key & recommended model
    openaiFetch.mockClear();
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    const teacherMock = makeMockDb();
    mockGetDb.mockReturnValueOnce(teacherMock.db);
    mockIsTeacherAssigned.mockResolvedValueOnce(true);
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const teacherOkRes = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          submissionId: 'sub-1',
          provider: 'openai',
          model: 'gpt-4o-mini',
        }),
      }),
    );
    expect(teacherOkRes.status).toBe(200);
    await expect(teacherOkRes.json()).resolves.toMatchObject({
      provider: 'openai',
      model: 'gpt-4o-mini',
    });
    expect(openaiFetch).toHaveBeenCalledTimes(1);

    // 5. Teacher cannot choose a provider without a configured API key or an unlisted model
    openaiFetch.mockClear();
    mockGetDb.mockReturnValueOnce(makeMockDb().db);
    mockIsTeacherAssigned.mockResolvedValueOnce(true);
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const teacherUnconfiguredProviderRes = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          submissionId: 'sub-1',
          provider: 'anthropic',
        }),
      }),
    );
    expect(teacherUnconfiguredProviderRes.status).toBe(403);
    await expect(teacherUnconfiguredProviderRes.json()).resolves.toMatchObject({
      error: 'FORBIDDEN',
      message: { vi: expect.any(String), en: expect.any(String) },
    });

    mockGetDb.mockReturnValueOnce(makeMockDb().db);
    mockIsTeacherAssigned.mockResolvedValueOnce(true);
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const teacherUnlistedModelRes = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          submissionId: 'sub-1',
          provider: 'openai',
          model: 'custom-unlisted-model',
        }),
      }),
    );
    expect(teacherUnlistedModelRes.status).toBe(403);
    await expect(teacherUnlistedModelRes.json()).resolves.toMatchObject({
      error: 'FORBIDDEN',
      message: { vi: expect.any(String), en: expect.any(String) },
    });

    // Sending model without provider when activeProvider is gemini -> 403 FORBIDDEN
    mockGetDb.mockReturnValueOnce(makeMockDb().db);
    mockIsTeacherAssigned.mockResolvedValueOnce(true);
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const teacherMismatchedActiveModelRes = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          submissionId: 'sub-1',
          model: 'gpt-4o-mini',
        }),
      }),
    );
    expect(teacherMismatchedActiveModelRes.status).toBe(403);
    await expect(teacherMismatchedActiveModelRes.json()).resolves.toMatchObject(
      {
        error: 'FORBIDDEN',
        message: { vi: expect.any(String), en: expect.any(String) },
      },
    );
    expect(openaiFetch).not.toHaveBeenCalled();

    // 6. Teacher can choose a custom model configured by admin in DB for that provider
    const { resolveAiRuntimeConfigFromRows: resolveCustomRuntime } =
      await import('@/lib/ai/runtime-config');
    const { encryptSecret: encryptCustomKey } =
      await import('@/lib/settings/secret-crypto');
    const customRuntimeCfg = resolveCustomRuntime([
      { key: 'ai.active_provider', value: { v: 'gemini' } },
      { key: 'ai.openai_model', value: { v: 'gpt-4.1-custom-admin' } },
      {
        key: 'ai.openai_api_key',
        value: { v: encryptCustomKey('sk-openai-custom-12345') },
      },
    ]);
    mockGetDb.mockReturnValueOnce(makeMockDb().db);
    mockIsTeacherAssigned.mockResolvedValueOnce(true);
    const teacherCustomModelRes = await gradeSubmissionWithAi(
      { id: 'teacher-1', role: 'teacher' },
      {
        submissionId: 'sub-1',
        provider: 'openai',
        model: 'gpt-4.1-custom-admin',
      },
      { getAiConfig: async () => customRuntimeCfg },
    );
    expect(teacherCustomModelRes.ok).toBe(true);
    if (teacherCustomModelRes.ok) {
      expect(teacherCustomModelRes.data.provider).toBe('openai');
      expect(teacherCustomModelRes.data.model).toBe('gpt-4.1-custom-admin');
    }
    expect(openaiFetch).toHaveBeenCalledTimes(1);
  });

  it('uses runtime AI config from system_settings when no explicit provider/model override is passed', async () => {
    const dbMock = makeMockDb();
    mockGetDb.mockReturnValueOnce(dbMock.db);
    mockIsTeacherAssigned.mockResolvedValueOnce(true);

    const anthropicFetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            content: [{ type: 'text', text: makeValidAiResponseJson() }],
            usage: { input_tokens: 90, output_tokens: 30 },
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal('fetch', anthropicFetch);

    const { resolveAiRuntimeConfigFromRows } =
      await import('@/lib/ai/runtime-config');
    const { encryptSecret } = await import('@/lib/settings/secret-crypto');

    const runtimeCfg = resolveAiRuntimeConfigFromRows([
      { key: 'ai.active_provider', value: { v: 'anthropic' } },
      { key: 'ai.anthropic_model', value: { v: 'claude-haiku-4-5' } },
      {
        key: 'ai.anthropic_api_key',
        value: { v: encryptSecret('sk-ant-from-db-12345') },
      },
    ]);

    const res = await gradeSubmissionWithAi(
      { id: 'teacher-1', role: 'teacher' },
      { submissionId: 'sub-1' },
      { getAiConfig: async () => runtimeCfg },
    );

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.provider).toBe('anthropic');
      expect(res.data.model).toBe('claude-haiku-4-5');
    }
    const [reqUrl, reqInit] = anthropicFetch.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(reqUrl).toBe('https://api.anthropic.com/v1/messages');
    expect(reqInit.headers).toMatchObject({
      'x-api-key': 'sk-ant-from-db-12345',
    });
    expect(JSON.parse(reqInit.body as string)).toMatchObject({
      model: 'claude-haiku-4-5',
    });

    // Also verify end-to-end DB query path in getRuntimeAiConfig() (without deps.getAiConfig)
    const { encryptSecret: encryptForDb } =
      await import('@/lib/settings/secret-crypto');
    const realDbMock = makeMockDb();
    let selectCall = 0;
    const origSelect = realDbMock.db.select;
    realDbMock.db.select = vi.fn(() => {
      selectCall += 1;
      if (selectCall <= 2) {
        return origSelect();
      }
      return makeQueryChain([
        { key: 'ai.active_provider', value: { v: 'openai' } },
        { key: 'ai.openai_model', value: { v: 'gpt-4o-mini' } },
        {
          key: 'ai.openai_api_key',
          value: { v: encryptForDb('sk-openai-db-integration') },
        },
      ] as unknown as Array<{ total: number }>);
    });
    mockGetDb.mockReturnValue(realDbMock.db);
    mockIsTeacherAssigned.mockResolvedValueOnce(true);

    const openaiIntegrationFetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: makeValidAiResponseJson() } }],
            usage: {
              prompt_tokens: 40,
              completion_tokens: 20,
              total_tokens: 60,
            },
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal('fetch', openaiIntegrationFetch);

    const dbRes = await gradeSubmissionWithAi(
      { id: 'teacher-1', role: 'teacher' },
      { submissionId: 'sub-1' },
    );
    expect(dbRes.ok).toBe(true);
    if (dbRes.ok) {
      expect(dbRes.data.provider).toBe('openai');
      expect(dbRes.data.model).toBe('gpt-4o-mini');
    }
    const [, integrationInit] = openaiIntegrationFetch.mock
      .calls[0] as unknown as [string, RequestInit];
    expect(integrationInit.headers).toMatchObject({
      Authorization: 'Bearer sk-openai-db-integration',
    });
  });

  it('rate limits POST /api/ai/grade for staff roles too and returns 429 with Retry-After and bilingual message', async () => {
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    mockEnforceRateLimits.mockResolvedValueOnce({
      ok: false,
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfterSec: 9,
    });

    const res = await POST(
      new Request('http://localhost:3500/api/ai/grade', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ submissionId: 'sub-1' }),
      }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('9');
    expect(res.headers.get('cache-control')).toBe('no-store');
    await expect(res.json()).resolves.toMatchObject({
      error: 'RATE_LIMIT_EXCEEDED',
      retryAfterSec: 9,
      message: { vi: expect.any(String), en: expect.any(String) },
    });
    expect(mockEnforceRateLimits).toHaveBeenCalledWith([
      expect.objectContaining({
        rule: expect.objectContaining({ name: 'ai-grade-burst-staff' }),
        identifier: 'user:t-1',
      }),
      expect.objectContaining({
        rule: expect.objectContaining({ name: 'ai-grade-minute-staff' }),
        identifier: 'user:t-1',
      }),
    ]);
  });
});
