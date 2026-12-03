import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppSession } from '@/lib/auth';
import * as classQueries from '@/lib/classes/queries';
import { getCanonicalRubricByCode, STANDARD_ERROR_CODES } from '@/lib/grading/rubrics-catalog';
import {
  batchReleaseSchema,
  buildInitialCriteriaScores,
  createAnnotationId,
  extractSubmissionEssayText,
  mapGradingWorkspaceErrorToMessageKey,
  resolveSelectionRangeInText,
  saveTeacherGradeSchema,
} from '@/lib/grading/workspace';
import * as workspaceService from '@/lib/grading/workspace-service';

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockIsTeacherAssigned = vi.fn<
  (teacherId: string, classId: string) => Promise<boolean>
>();
const mockGetDb = vi.fn();

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
}));

vi.mock('@/lib/classes/queries', async () => {
  const actual = await vi.importActual<typeof import('@/lib/classes/queries')>(
    '@/lib/classes/queries',
  );
  return {
    ...actual,
    isTeacherAssignedToClassInDb: (teacherId: string, classId: string) =>
      mockIsTeacherAssigned(teacherId, classId),
  };
});

const PARAGRAPH_RUBRIC = getCanonicalRubricByCode('paragraph')!;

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
      studentCode: role === 'student' ? 'HV07' : null,
      preferredLang: 'vi',
      mustChangePassword: false,
    },
  };
}

function makeQueryChain<T>(rows: T[]) {
  const chain = {
    from: () => chain,
    innerJoin: () => chain,
    leftJoin: () => chain,
    where: () => chain,
    orderBy: () => chain,
    limit: async () => rows,
    then: (onFulfilled?: (val: T[]) => unknown) =>
      Promise.resolve(rows).then(onFulfilled),
  };
  return chain;
}

describe('Story 4.2: Grading workspace pure helpers & schemas', () => {
  it('resolves UTF-16 selection ranges without splitting surrogate pairs and trims spaces', () => {
    const text = 'Students 😀 have many benefit in life.';
    // Select " have many benefit " including surrounding spaces
    const rawStart = text.indexOf(' have');
    const rawEnd = text.indexOf(' in life');
    const resolved = resolveSelectionRangeInText(text, rawStart, rawEnd);
    expect(resolved).toEqual({
      start: text.indexOf('have'),
      end: text.indexOf(' in life'),
      quote: 'have many benefit',
    });

    // Reverse selection order & splitting surrogate pair at index 10 (inside 😀 at 9..11)
    const emojiResolved = resolveSelectionRangeInText(text, 10, 10 + 6);
    expect(emojiResolved).not.toBeNull();
    expect(emojiResolved!.quote.startsWith('😀')).toBe(true);
    expect(text.slice(emojiResolved!.start, emojiResolved!.end)).toBe(
      emojiResolved!.quote,
    );

    // Collapsed range inside surrogate pair (offset 10..10 inside 😀) returns null
    expect(resolveSelectionRangeInText(text, 5, 5)).toBeNull();
    expect(resolveSelectionRangeInText(text, 10, 10)).toBeNull();
    expect(resolveSelectionRangeInText(text, 8, 9)).toBeNull();
  });

  it('builds ordered criteria scores and generates collision-free annotation IDs', () => {
    const scores = buildInitialCriteriaScores(PARAGRAPH_RUBRIC.criteria, [
      { key: 'grammar_accuracy', label: 'Grammatical Range & Accuracy', score: 99, max: 2.5, comment: 'Good' },
    ]);
    expect(scores).toHaveLength(PARAGRAPH_RUBRIC.criteria.length);
    const grammar = scores.find((c) => c.key === 'grammar_accuracy')!;
    expect(grammar.score).toBe(grammar.max);
    expect(grammar.comment).toBe('Good');
    expect(scores.find((c) => c.key === 'task_response')!.score).toBe(0);

    expect(createAnnotationId(['ann-1', 'ann-2'])).toBe('ann-3');
    expect(extractSubmissionEssayText({ text: 'Hello world', title: 'My Essay' })).toEqual({
      essayText: 'Hello world',
      essayTitle: 'My Essay',
    });
    expect(
      extractSubmissionEssayText({ sections: { intro: 'Part 1', body: 'Part 2' } }),
    ).toEqual({
      essayText: 'Part 1\n\nPart 2',
      essayTitle: null,
    });
  });

  it('validates saveTeacherGradeSchema & batchReleaseSchema', () => {
    expect(
      saveTeacherGradeSchema.safeParse({
        action: 'draft',
        criteriaScores: [],
      }).success,
    ).toBe(true);

    expect(
      saveTeacherGradeSchema.safeParse({
        action: 'publish',
        criteriaScores: [],
      }).success,
    ).toBe(false);

    expect(batchReleaseSchema.safeParse({ classId: 'all' }).success).toBe(false);
    expect(
      batchReleaseSchema.safeParse({ classId: 'class-1' }).success,
    ).toBe(true);
    expect(
      batchReleaseSchema.safeParse({ assignmentId: 'assign-1' }).success,
    ).toBe(true);

    expect(mapGradingWorkspaceErrorToMessageKey('SCOPE_REQUIRED')).toBe(
      'grading.batchReleaseErrorScope',
    );
    expect(mapGradingWorkspaceErrorToMessageKey('FORBIDDEN_ORIGIN')).toBe(
      'grading.error.forbidden',
    );
  });
});

describe('Story 4.2: Workspace service & API routes', () => {
  beforeEach(() => {
    mockGetServerSession.mockReset();
    mockIsTeacherAssigned.mockReset();
    mockGetDb.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('getTeacherSubmissionDetail returns forbidden when teacher is not in class_teachers, and ok when assigned', async () => {
    const baseRow = {
      submissionId: 'sub-1',
      assignmentId: 'assign-1',
      assignmentTitle: 'Academic Paragraph 1',
      assignmentStatus: 'open',
      moduleType: 'paragraph',
      allowRevision: true,
      maxAttempts: 3,
      promptConfig: { prompt: 'Write about lifelong learning.' },
      submissionClassId: 'class-1',
      assignmentClassId: 'class-1',
      classId: 'class-1',
      classCode: 'CK1-51',
      className: 'CK1 - K51',
      courseId: 'course-ck1',
      courseTitleVi: 'CK1',
      courseTitleEn: 'CK1',
      studentId: 'stu-1',
      studentName: 'Nguyen Van A',
      studentUsername: 'ck1_hv01',
      userStudentCode: 'HV01',
      studentCodeInClass: 'HV01',
      attemptNo: 2,
      wordCount: 8,
      durationSec: 320,
      status: 'submitted',
      isFlagged: true,
      telemetry: {
        tabSwitches: 3,
        pasteEvents: [{ at: '2026-12-01T08:00:00Z', chars: 90, blocked: false }],
      },
      content: { text: 'Students have many benefit in modern society.' },
      submittedAt: new Date('2026-12-01T08:05:00Z'),
      rubricId: 'rubric-paragraph',
      rubricCode: 'paragraph',
      rubricTitle: PARAGRAPH_RUBRIC.title,
      rubricMaxScore: PARAGRAPH_RUBRIC.maxScore,
      rubricCriteria: PARAGRAPH_RUBRIC.criteria,
      rubricErrorCodes: STANDARD_ERROR_CODES,
    };

    mockGetDb.mockReturnValue({
      select: vi
        .fn()
        .mockReturnValueOnce(makeQueryChain([baseRow]))
        .mockReturnValueOnce(
          makeQueryChain([
            {
              submissionId: 'sub-0',
              attemptNo: 1,
              status: 'released',
              submittedAt: new Date('2026-11-30T08:00:00Z'),
            },
            {
              submissionId: 'sub-1',
              attemptNo: 2,
              status: 'submitted',
              submittedAt: new Date('2026-12-01T08:05:00Z'),
            },
          ]),
        )
        .mockReturnValueOnce(
          makeQueryChain([
            {
              id: 'grade-0',
              submissionId: 'sub-0',
              graderType: 'teacher',
              totalScore: 6.5,
              maxScore: 10,
              criteriaScores: buildInitialCriteriaScores(PARAGRAPH_RUBRIC.criteria, [
                { key: 'task_response', label: 'Task Response & Idea Development', score: 1.5, max: 2.5 },
              ]),
              inlineAnnotations: [],
              modelRewrite: '',
              overallFeedback: 'Needs clearer topic sentence.',
              isReleased: true,
              releasedAt: new Date('2026-11-30T10:00:00Z'),
              updatedAt: new Date('2026-11-30T10:00:00Z'),
            },
          ]),
        )
        .mockReturnValueOnce(makeQueryChain([{ submissionId: 'sub-next', assignmentId: 'assign-1', status: 'submitted', submittedAt: new Date('2026-12-01T09:00:00Z') }])),
    });

    mockIsTeacherAssigned.mockResolvedValueOnce(false);
    const forbidden = await workspaceService.getTeacherSubmissionDetail(
      { id: 'teacher-2', role: 'teacher' },
      'sub-1',
    );
    expect(forbidden).toEqual({ status: 'forbidden' });

    mockGetDb.mockReturnValue({
      select: vi
        .fn()
        .mockReturnValueOnce(makeQueryChain([baseRow]))
        .mockReturnValueOnce(
          makeQueryChain([
            {
              submissionId: 'sub-0',
              attemptNo: 1,
              status: 'released',
              submittedAt: new Date('2026-11-30T08:00:00Z'),
            },
            {
              submissionId: 'sub-1',
              attemptNo: 2,
              status: 'submitted',
              submittedAt: new Date('2026-12-01T08:05:00Z'),
            },
          ]),
        )
        .mockReturnValueOnce(
          makeQueryChain([
            {
              id: 'grade-0',
              submissionId: 'sub-0',
              graderType: 'teacher',
              totalScore: 6.5,
              maxScore: 10,
              criteriaScores: [],
              inlineAnnotations: [],
              modelRewrite: '',
              overallFeedback: '',
              isReleased: true,
              releasedAt: new Date('2026-11-30T10:00:00Z'),
              updatedAt: new Date('2026-11-30T10:00:00Z'),
            },
          ]),
        )
        .mockReturnValueOnce(
          makeQueryChain([
            {
              submissionId: 'sub-next',
              assignmentId: 'assign-1',
              status: 'submitted',
              submittedAt: new Date('2026-12-01T09:00:00Z'),
            },
          ]),
        ),
    });

    mockIsTeacherAssigned.mockResolvedValueOnce(true);
    const allowed = await workspaceService.getTeacherSubmissionDetail(
      { id: 'teacher-1', role: 'teacher' },
      'sub-1',
    );
    expect(allowed.status).toBe('ok');
    if (allowed.status === 'ok') {
      expect(allowed.detail.isFlagged).toBe(true);
      expect(allowed.detail.telemetry.tabSwitches).toBe(3);
      expect(allowed.detail.telemetry.pasteCount).toBe(1);
      expect(allowed.detail.attempts).toHaveLength(2);
      expect(allowed.detail.nextUngradedSubmissionId).toBe('sub-next');
      expect(allowed.detail.previousGradedAttempt?.attemptNo).toBe(1);
    }

    // Draft submission is excluded with not_found
    mockGetDb.mockReturnValue({
      select: vi
        .fn()
        .mockReturnValueOnce(makeQueryChain([{ ...baseRow, status: 'draft' }])),
    });
    expect(
      await workspaceService.getTeacherSubmissionDetail(
        { id: 'admin-1', role: 'admin' },
        'sub-draft',
      ),
    ).toEqual({ status: 'not_found' });

    // Populates current teacherGrade, aiGrade, and progression when present
    const prevScores = buildInitialCriteriaScores(PARAGRAPH_RUBRIC.criteria, [
      { key: 'task_response', label: 'Task Response & Idea Development', score: 1.5, max: 2.5 },
    ]);
    const curScores = buildInitialCriteriaScores(PARAGRAPH_RUBRIC.criteria, [
      { key: 'task_response', label: 'Task Response & Idea Development', score: 2.0, max: 2.5 },
    ]);
    mockGetDb.mockReturnValue({
      select: vi
        .fn()
        .mockReturnValueOnce(makeQueryChain([{ ...baseRow, status: 'teacher_reviewed' }]))
        .mockReturnValueOnce(
          makeQueryChain([
            {
              submissionId: 'sub-0',
              attemptNo: 1,
              status: 'released',
              submittedAt: new Date('2026-11-30T08:00:00Z'),
            },
            {
              submissionId: 'sub-1',
              attemptNo: 2,
              status: 'teacher_reviewed',
              submittedAt: new Date('2026-12-01T08:05:00Z'),
            },
          ]),
        )
        .mockReturnValueOnce(
          makeQueryChain([
            {
              id: 'grade-0',
              submissionId: 'sub-0',
              graderType: 'teacher',
              totalScore: 1.5,
              maxScore: 10,
              criteriaScores: prevScores,
              inlineAnnotations: [],
              modelRewrite: '',
              overallFeedback: '',
              isReleased: true,
              releasedAt: new Date('2026-11-30T10:00:00Z'),
              updatedAt: new Date('2026-11-30T10:00:00Z'),
            },
            {
              id: 'grade-1-ai',
              submissionId: 'sub-1',
              graderType: 'ai',
              totalScore: 1.75,
              maxScore: 10,
              criteriaScores: prevScores,
              inlineAnnotations: [],
              modelRewrite: 'AI rewrite',
              overallFeedback: 'AI note',
              isReleased: false,
              releasedAt: null,
              updatedAt: new Date('2026-12-01T09:00:00Z'),
            },
            {
              id: 'grade-1-teacher',
              submissionId: 'sub-1',
              graderType: 'teacher',
              totalScore: 2.0,
              maxScore: 10,
              criteriaScores: curScores,
              inlineAnnotations: [],
              modelRewrite: 'Teacher rewrite',
              overallFeedback: 'Teacher note',
              isReleased: false,
              releasedAt: null,
              updatedAt: new Date('2026-12-01T10:00:00Z'),
            },
          ]),
        )
        .mockReturnValueOnce(makeQueryChain([])),
    });

    const withGrades = await workspaceService.getTeacherSubmissionDetail(
      { id: 'admin-1', role: 'admin' },
      'sub-1',
    );
    expect(withGrades.status).toBe('ok');
    if (withGrades.status === 'ok') {
      expect(withGrades.detail.aiGrade?.id).toBe('grade-1-ai');
      expect(withGrades.detail.teacherGrade?.id).toBe('grade-1-teacher');
      expect(withGrades.detail.progression?.totalDelta).toBe(0.5);
      expect(withGrades.detail.progression?.formattedTotalDelta).toBe('+0.5');
    }
  });

  it('saveTeacherGrade enforces class_teachers, validates annotations/rubric, saves draft vs releases cleanly', async () => {
    const essayText = 'Students have many benefit in life.';
    const targetRow = {
      submissionId: 'sub-1',
      submissionStatus: 'ai_graded',
      submissionClassId: 'class-1',
      assignmentClassId: 'class-1',
      content: { text: essayText },
      rubricMaxScore: PARAGRAPH_RUBRIC.maxScore,
      rubricCriteria: PARAGRAPH_RUBRIC.criteria,
      rubricErrorCodes: STANDARD_ERROR_CODES,
    };

    const criteriaPayload = PARAGRAPH_RUBRIC.criteria.map((c) => ({
      key: c.key,
      label: c.label,
      score: Math.min(1.5, c.max),
      max: c.max,
      comment: 'Solid work',
    }));

    const validAnnotation = {
      id: 'ann-1',
      start: 9,
      end: 26,
      quote: 'have many benefit',
      errorCode: 'GR',
      comment: 'Plural noun required.',
      suggestion: 'have many benefits',
    };

    // 1. Forbidden teacher outside class_teachers
    mockGetDb.mockReturnValue({
      transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          execute: vi.fn(async () => ({ rows: [] })),
          select: vi
            .fn()
            .mockReturnValueOnce(makeQueryChain([targetRow]))
            .mockReturnValueOnce(makeQueryChain([])),
        }),
    });

    const forbidden = await workspaceService.saveTeacherGrade(
      { id: 'teacher-other', role: 'teacher' },
      'sub-1',
      {
        action: 'draft',
        criteriaScores: criteriaPayload,
        inlineAnnotations: [validAnnotation],
      },
    );
    expect(forbidden).toEqual({ ok: false, status: 403, code: 'FORBIDDEN' });

    // 2. Reject invalid annotation quote/offset mismatch
    mockGetDb.mockReturnValue({
      transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          execute: vi.fn(async () => ({ rows: [] })),
          select: vi
            .fn()
            .mockReturnValueOnce(makeQueryChain([targetRow]))
            .mockReturnValueOnce(makeQueryChain([{ classId: 'class-1' }])),
        }),
    });

    const badOffset = await workspaceService.saveTeacherGrade(
      { id: 'teacher-1', role: 'teacher' },
      'sub-1',
      {
        action: 'draft',
        criteriaScores: criteriaPayload,
        inlineAnnotations: [{ ...validAnnotation, quote: 'wrong quote' }],
      },
    );
    expect(badOffset.ok).toBe(false);
    if (!badOffset.ok) {
      expect(badOffset.status).toBe(400);
      expect(badOffset.code).toBe('VALIDATION_ERROR');
    }

    // 3. Valid release: locks submission row FOR UPDATE first, clears AI released flag, upserts teacher grade, updates submission status
    const updateCalls: Array<{ setArg: Record<string, unknown> }> = [];
    const executedQueries: unknown[] = [];
    const txSequence: string[] = [];
    let insertedValues: Record<string, unknown> | null = null;
    const savedAt = new Date('2026-12-02T08:00:00Z');

    mockGetDb.mockReturnValue({
      transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          execute: vi.fn(async (query: unknown) => {
            txSequence.push('execute');
            executedQueries.push(query);
            return { rows: [] };
          }),
          select: vi.fn().mockImplementation(() => {
            txSequence.push('select');
            const selectCall = txSequence.filter((op) => op === 'select').length;
            return selectCall === 1
              ? makeQueryChain([targetRow])
              : makeQueryChain([{ classId: 'class-1' }]);
          }),
          update: vi.fn().mockImplementation(() => ({
            set: (setArg: Record<string, unknown>) => {
              txSequence.push('update');
              updateCalls.push({ setArg });
              return { where: async () => [] };
            },
          })),
          insert: vi.fn().mockImplementation(() => ({
            values: (vals: Record<string, unknown>) => {
              txSequence.push('insert');
              insertedValues = vals;
              return {
                onConflictDoUpdate: () => ({
                  returning: async () => [
                    {
                      id: 'grade-teacher-1',
                      submissionId: 'sub-1',
                      graderType: 'teacher',
                      totalScore: vals.totalScore,
                      maxScore: vals.maxScore,
                      criteriaScores: vals.criteriaScores,
                      inlineAnnotations: vals.inlineAnnotations,
                      modelRewrite: vals.modelRewrite,
                      overallFeedback: vals.overallFeedback,
                      isReleased: vals.isReleased,
                      releasedAt: vals.releasedAt,
                      updatedAt: savedAt,
                    },
                  ],
                }),
              };
            },
          })),
        }),
    });

    const released = await workspaceService.saveTeacherGrade(
      { id: 'teacher-1', role: 'teacher' },
      'sub-1',
      {
        action: 'release',
        criteriaScores: criteriaPayload,
        inlineAnnotations: [validAnnotation],
        modelRewrite: 'Students gain many benefits in life.',
        overallFeedback: 'Great improvement.',
      },
    );

    expect(released.ok).toBe(true);
    if (released.ok) {
      expect(released.data.submissionStatus).toBe('released');
      expect(released.data.grade.isReleased).toBe(true);
      expect(released.data.grade.releasedAt).not.toBeNull();
      expect(released.data.grade.totalScore).toBe(6);
    }
    expect(txSequence[0]).toBe('execute');
    expect(executedQueries).toHaveLength(1);
    const compiledForUpdate = new PgDialect().sqlToQuery(executedQueries[0] as SQL);
    expect(compiledForUpdate.sql).toContain('FOR UPDATE');
    expect(compiledForUpdate.params).toEqual(['sub-1']);
    expect(insertedValues).not.toBeNull();
    expect(insertedValues!.isReleased).toBe(true);
    // First update clears AI grade released flag; last update sets submission status = 'released'
    expect(updateCalls[0]?.setArg).toMatchObject({
      isReleased: false,
      releasedAt: null,
    });
    expect(updateCalls[updateCalls.length - 1]?.setArg).toMatchObject({
      status: 'released',
    });

    // 4. Valid draft save: normalizes lowercase errorCode, keeps isReleased=false, releasedAt=null, status='teacher_reviewed'
    let draftInsertedValues: Record<string, unknown> | null = null;
    const draftUpdateCalls: Array<Record<string, unknown>> = [];
    mockGetDb.mockReturnValue({
      transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          execute: vi.fn(async () => ({ rows: [] })),
          select: vi
            .fn()
            .mockReturnValueOnce(makeQueryChain([targetRow]))
            .mockReturnValueOnce(makeQueryChain([{ classId: 'class-1' }])),
          update: vi.fn().mockImplementation(() => ({
            set: (setArg: Record<string, unknown>) => {
              draftUpdateCalls.push(setArg);
              return { where: async () => [] };
            },
          })),
          insert: vi.fn().mockImplementation(() => ({
            values: (vals: Record<string, unknown>) => {
              draftInsertedValues = vals;
              return {
                onConflictDoUpdate: () => ({
                  returning: async () => [
                    {
                      id: 'grade-teacher-draft',
                      submissionId: 'sub-1',
                      graderType: 'teacher',
                      totalScore: vals.totalScore,
                      maxScore: vals.maxScore,
                      criteriaScores: vals.criteriaScores,
                      inlineAnnotations: vals.inlineAnnotations,
                      modelRewrite: vals.modelRewrite,
                      overallFeedback: vals.overallFeedback,
                      isReleased: vals.isReleased,
                      releasedAt: vals.releasedAt,
                      updatedAt: savedAt,
                    },
                  ],
                }),
              };
            },
          })),
        }),
    });

    const draftSaved = await workspaceService.saveTeacherGrade(
      { id: 'teacher-1', role: 'teacher' },
      'sub-1',
      {
        action: 'draft',
        criteriaScores: criteriaPayload,
        inlineAnnotations: [{ ...validAnnotation, errorCode: ' gr ' }],
        modelRewrite: 'Draft rewrite',
        overallFeedback: 'Draft feedback',
      },
    );
    expect(draftSaved.ok).toBe(true);
    if (draftSaved.ok) {
      expect(draftSaved.data.submissionStatus).toBe('teacher_reviewed');
      expect(draftSaved.data.grade.isReleased).toBe(false);
      expect(draftSaved.data.grade.releasedAt).toBeNull();
      expect(draftSaved.data.grade.inlineAnnotations[0]?.errorCode).toBe('GR');
    }
    expect(draftInsertedValues!.isReleased).toBe(false);
    expect(draftInsertedValues!.releasedAt).toBeNull();
    expect(draftUpdateCalls[draftUpdateCalls.length - 1]).toMatchObject({
      status: 'teacher_reviewed',
    });
  });

  it('batchReleaseTeacherGrades releases only teacher_reviewed rows in a single transaction', async () => {
    // 1. Missing scope -> 400 SCOPE_REQUIRED
    const missingScope = await workspaceService.batchReleaseTeacherGrades(
      { id: 'admin-1', role: 'admin' },
      { classId: 'all' },
    );
    expect(missingScope).toEqual({
      ok: false,
      status: 400,
      code: 'SCOPE_REQUIRED',
    });

    // 2. Non-existent classId -> 404 CLASS_NOT_FOUND
    mockGetDb.mockReturnValue({
      transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          select: vi.fn().mockReturnValueOnce(makeQueryChain([])),
        }),
    });
    const missingClass = await workspaceService.batchReleaseTeacherGrades(
      { id: 'admin-1', role: 'admin' },
      { classId: 'class-missing' },
    );
    expect(missingClass).toEqual({
      ok: false,
      status: 404,
      code: 'CLASS_NOT_FOUND',
    });

    // 3. Assignment belongs to another class -> 400 ASSIGNMENT_CLASS_MISMATCH
    mockGetDb.mockReturnValue({
      transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          select: vi
            .fn()
            .mockReturnValueOnce(makeQueryChain([{ id: 'class-1' }]))
            .mockReturnValueOnce(
              makeQueryChain([{ id: 'assign-1', classId: 'class-2' }]),
            ),
        }),
    });
    const mismatch = await workspaceService.batchReleaseTeacherGrades(
      { id: 'admin-1', role: 'admin' },
      { classId: 'class-1', assignmentId: 'assign-1' },
    );
    expect(mismatch).toEqual({
      ok: false,
      status: 400,
      code: 'ASSIGNMENT_CLASS_MISMATCH',
    });

    // 4. Assignment-only scope for unassigned teacher -> 403 FORBIDDEN
    mockGetDb.mockReturnValue({
      transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          select: vi
            .fn()
            .mockReturnValueOnce(
              makeQueryChain([{ id: 'assign-1', classId: 'class-2' }]),
            )
            .mockReturnValueOnce(makeQueryChain([])),
        }),
    });
    const unassignedBatch = await workspaceService.batchReleaseTeacherGrades(
      { id: 'teacher-1', role: 'teacher' },
      { assignmentId: 'assign-1' },
    );
    expect(unassignedBatch).toEqual({
      ok: false,
      status: 403,
      code: 'FORBIDDEN',
    });

    // 5. Assignment-only scope with zero candidates -> 200 releasedCount: 0
    mockGetDb.mockReturnValue({
      transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          select: vi
            .fn()
            .mockReturnValueOnce(
              makeQueryChain([{ id: 'assign-1', classId: 'class-1' }]),
            )
            .mockReturnValueOnce(makeQueryChain([{ classId: 'class-1' }]))
            .mockReturnValueOnce(makeQueryChain([])),
        }),
    });
    const zeroBatch = await workspaceService.batchReleaseTeacherGrades(
      { id: 'teacher-1', role: 'teacher' },
      { assignmentId: 'assign-1' },
    );
    expect(zeroBatch).toEqual({
      ok: true,
      data: {
        releasedCount: 0,
        releasedSubmissionIds: [],
        releasedAt: null,
      },
    });

    // 6. Valid batch release locks submissions first and releases 2 teacher_reviewed rows
    const updateOps: Array<Record<string, unknown>> = [];
    mockGetDb.mockReturnValue({
      transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          select: vi
            .fn()
            .mockReturnValueOnce(makeQueryChain([{ id: 'class-1' }]))
            .mockReturnValueOnce(makeQueryChain([{ classId: 'class-1' }]))
            .mockReturnValueOnce(
              makeQueryChain([{ submissionId: 'sub-a' }, { submissionId: 'sub-b' }]),
            ),
          update: vi.fn().mockImplementation(() => ({
            set: (setArg: Record<string, unknown>) => {
              updateOps.push(setArg);
              return {
                where: () => {
                  const res = [{ id: 'sub-a' }, { id: 'sub-b' }];
                  return Object.assign(Promise.resolve(res), {
                    returning: async () => res,
                  });
                },
              };
            },
          })),
        }),
    });

    const batchRes = await workspaceService.batchReleaseTeacherGrades(
      { id: 'teacher-1', role: 'teacher' },
      { classId: 'class-1' },
    );
    expect(batchRes.ok).toBe(true);
    if (batchRes.ok) {
      expect(batchRes.data.releasedCount).toBe(2);
      expect(batchRes.data.releasedSubmissionIds).toEqual(['sub-a', 'sub-b']);
      expect(batchRes.data.releasedAt).not.toBeNull();
    }
    expect(updateOps).toHaveLength(3);
    expect(updateOps[0]).toMatchObject({ status: 'released' });
    expect(updateOps[1]).toMatchObject({ isReleased: false, releasedAt: null });
    expect(updateOps[2]).toMatchObject({ isReleased: true });
  });

  it('API routes enforce 401, 403 role/origin, GET 200/403/404/503, INVALID_JSON, and error forwarding', async () => {
    const submissionRoute = await import(
      '@/app/api/teacher/grading/[submissionId]/route'
    );
    const batchRoute = await import(
      '@/app/api/teacher/grading/batch-release/route'
    );

    // Unauthenticated GET -> 401
    mockGetServerSession.mockResolvedValueOnce(null);
    const unauthGet = await submissionRoute.GET(
      new Request('http://localhost/api/teacher/grading/sub-1'),
      { params: Promise.resolve({ submissionId: 'sub-1' }) },
    );
    expect(unauthGet.status).toBe(401);
    expect(unauthGet.headers.get('cache-control')).toBe('no-store');

    // Student role -> 403
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentGet = await submissionRoute.GET(
      new Request('http://localhost/api/teacher/grading/sub-1'),
      { params: Promise.resolve({ submissionId: 'sub-1' }) },
    );
    expect(studentGet.status).toBe(403);

    // Authenticated GET -> 403 / 404 / 503 / 200
    const detailSpy = vi.spyOn(workspaceService, 'getTeacherSubmissionDetail');
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    detailSpy.mockResolvedValueOnce({ status: 'forbidden' });
    const get403 = await submissionRoute.GET(
      new Request('http://localhost/api/teacher/grading/sub-1'),
      { params: Promise.resolve({ submissionId: 'sub-1' }) },
    );
    expect(get403.status).toBe(403);
    expect(get403.headers.get('cache-control')).toBe('no-store');

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    detailSpy.mockResolvedValueOnce({ status: 'not_found' });
    const get404 = await submissionRoute.GET(
      new Request('http://localhost/api/teacher/grading/sub-1'),
      { params: Promise.resolve({ submissionId: 'sub-1' }) },
    );
    expect(get404.status).toBe(404);

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    detailSpy.mockResolvedValueOnce({ status: 'db_error' });
    const get503 = await submissionRoute.GET(
      new Request('http://localhost/api/teacher/grading/sub-1'),
      { params: Promise.resolve({ submissionId: 'sub-1' }) },
    );
    expect(get503.status).toBe(503);

    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    detailSpy.mockResolvedValueOnce({
      status: 'ok',
      detail: { submissionId: 'sub-1' } as never,
    });
    const get200 = await submissionRoute.GET(
      new Request('http://localhost/api/teacher/grading/sub-1'),
      { params: Promise.resolve({ submissionId: 'sub-1' }) },
    );
    expect(get200.status).toBe(200);
    expect(get200.headers.get('cache-control')).toBe('no-store');
    expect(await get200.json()).toEqual({ detail: { submissionId: 'sub-1' } });

    // Cross-origin & RBAC & INVALID_JSON on PUT
    const badOriginPut = await submissionRoute.PUT(
      new Request('http://localhost/api/teacher/grading/sub-1', {
        method: 'PUT',
        headers: {
          origin: 'https://evil.example',
          host: 'localhost',
        },
        body: JSON.stringify({ action: 'draft' }),
      }),
      { params: Promise.resolve({ submissionId: 'sub-1' }) },
    );
    expect(badOriginPut.status).toBe(403);
    expect(await badOriginPut.json()).toEqual({ error: 'FORBIDDEN_ORIGIN' });
    expect(badOriginPut.headers.get('cache-control')).toBe('no-store');

    mockGetServerSession.mockResolvedValueOnce(null);
    const unauthPut = await submissionRoute.PUT(
      new Request('http://localhost/api/teacher/grading/sub-1', {
        method: 'PUT',
        headers: { origin: 'http://localhost', host: 'localhost' },
        body: '{}',
      }),
      { params: Promise.resolve({ submissionId: 'sub-1' }) },
    );
    expect(unauthPut.status).toBe(401);

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentPut = await submissionRoute.PUT(
      new Request('http://localhost/api/teacher/grading/sub-1', {
        method: 'PUT',
        headers: { origin: 'http://localhost', host: 'localhost' },
        body: '{}',
      }),
      { params: Promise.resolve({ submissionId: 'sub-1' }) },
    );
    expect(studentPut.status).toBe(403);

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const invalidJsonPut = await submissionRoute.PUT(
      new Request('http://localhost/api/teacher/grading/sub-1', {
        method: 'PUT',
        headers: { origin: 'http://localhost', host: 'localhost' },
        body: '{invalid-json',
      }),
      { params: Promise.resolve({ submissionId: 'sub-1' }) },
    );
    expect(invalidJsonPut.status).toBe(400);
    expect(await invalidJsonPut.json()).toEqual({ error: 'INVALID_JSON' });

    // PUT error forwarding with issues
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const saveSpy = vi
      .spyOn(workspaceService, 'saveTeacherGrade')
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        code: 'VALIDATION_ERROR',
        issues: [
          { code: 'SCORE_OUT_OF_RANGE', path: 'criteriaScores.0.score', message: 'Too high' },
        ],
      });
    const errPut = await submissionRoute.PUT(
      new Request('http://localhost/api/teacher/grading/sub-1', {
        method: 'PUT',
        headers: { origin: 'http://localhost', host: 'localhost' },
        body: JSON.stringify({ action: 'draft', criteriaScores: [] }),
      }),
      { params: Promise.resolve({ submissionId: 'sub-1' }) },
    );
    expect(errPut.status).toBe(400);
    expect(await errPut.json()).toEqual({
      error: 'VALIDATION_ERROR',
      issues: [
        { code: 'SCORE_OUT_OF_RANGE', path: 'criteriaScores.0.score', message: 'Too high' },
      ],
    });

    // Cross-origin, RBAC, INVALID_JSON & error forwarding on batch-release POST
    const badOriginBatch = await batchRoute.POST(
      new Request('http://localhost/api/teacher/grading/batch-release', {
        method: 'POST',
        headers: {
          origin: 'https://evil.example',
          host: 'localhost',
        },
        body: JSON.stringify({ classId: 'class-1' }),
      }),
    );
    expect(badOriginBatch.status).toBe(403);
    expect(await badOriginBatch.json()).toEqual({ error: 'FORBIDDEN_ORIGIN' });
    expect(badOriginBatch.headers.get('cache-control')).toBe('no-store');

    mockGetServerSession.mockResolvedValueOnce(null);
    const unauthBatch = await batchRoute.POST(
      new Request('http://localhost/api/teacher/grading/batch-release', {
        method: 'POST',
        headers: { origin: 'http://localhost', host: 'localhost' },
        body: '{}',
      }),
    );
    expect(unauthBatch.status).toBe(401);

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentBatch = await batchRoute.POST(
      new Request('http://localhost/api/teacher/grading/batch-release', {
        method: 'POST',
        headers: { origin: 'http://localhost', host: 'localhost' },
        body: '{}',
      }),
    );
    expect(studentBatch.status).toBe(403);

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const invalidJsonBatch = await batchRoute.POST(
      new Request('http://localhost/api/teacher/grading/batch-release', {
        method: 'POST',
        headers: { origin: 'http://localhost', host: 'localhost' },
        body: '{oops',
      }),
    );
    expect(invalidJsonBatch.status).toBe(400);
    expect(await invalidJsonBatch.json()).toEqual({ error: 'INVALID_JSON' });

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    const batchSpy = vi.spyOn(workspaceService, 'batchReleaseTeacherGrades');
    batchSpy.mockResolvedValueOnce({
      ok: false,
      status: 403,
      code: 'FORBIDDEN',
    });
    const errBatch = await batchRoute.POST(
      new Request('http://localhost/api/teacher/grading/batch-release', {
        method: 'POST',
        headers: { origin: 'http://localhost', host: 'localhost' },
        body: JSON.stringify({ classId: 'class-other' }),
      }),
    );
    expect(errBatch.status).toBe(403);
    expect(await errBatch.json()).toEqual({ error: 'FORBIDDEN' });

    // Valid PUT -> 200 with Cache-Control: no-store
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    saveSpy.mockResolvedValueOnce({
      ok: true,
      data: {
        submissionId: 'sub-1',
        submissionStatus: 'teacher_reviewed',
        grade: {
          id: 'g-1',
          graderType: 'teacher',
          totalScore: 8,
          maxScore: 10,
          criteriaScores: [],
          inlineAnnotations: [],
          modelRewrite: '',
          overallFeedback: '',
          isReleased: false,
          releasedAt: null,
          updatedAt: '2026-12-02T08:00:00.000Z',
        },
      },
    });

    const okPut = await submissionRoute.PUT(
      new Request('http://localhost/api/teacher/grading/sub-1', {
        method: 'PUT',
        headers: {
          origin: 'http://localhost',
          host: 'localhost',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          action: 'draft',
          criteriaScores: [],
        }),
      }),
      { params: Promise.resolve({ submissionId: 'sub-1' }) },
    );
    expect(okPut.status).toBe(200);
    expect(okPut.headers.get('cache-control')).toBe('no-store');
    expect(saveSpy).toHaveBeenCalledTimes(2);

    // Valid batch POST -> 200
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    batchSpy.mockResolvedValueOnce({
      ok: true,
      data: {
        releasedCount: 3,
        releasedSubmissionIds: ['sub-1', 'sub-2', 'sub-3'],
        releasedAt: '2026-12-02T08:05:00.000Z',
      },
    });

    const okBatch = await batchRoute.POST(
      new Request('http://localhost/api/teacher/grading/batch-release', {
        method: 'POST',
        headers: {
          origin: 'http://localhost',
          host: 'localhost',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ classId: 'class-1' }),
      }),
    );
    expect(okBatch.status).toBe(200);
    expect(okBatch.headers.get('cache-control')).toBe('no-store');
    expect(await okBatch.json()).toEqual({
      releasedCount: 3,
      releasedSubmissionIds: ['sub-1', 'sub-2', 'sub-3'],
      releasedAt: '2026-12-02T08:05:00.000Z',
    });
    expect(batchSpy).toHaveBeenCalledTimes(2);
  });
});
