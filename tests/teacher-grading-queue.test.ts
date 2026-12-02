import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppSession } from '@/lib/auth';
import * as classQueries from '@/lib/classes/queries';
import {
  createAssignmentSchema,
  filterGradingQueue,
  findNextUngradedSubmission,
  mapAssignmentApiErrorToMessageKey,
  mergeAssignmentPromptConfig,
  sanitizeTelemetrySummary,
  sortGradingQueue,
  summarizeGradingQueue,
  updateAssignmentSchema,
  type GradingQueueItem,
  type TeacherAssignmentItem,
} from '@/lib/grading/queue';
import * as queueQueries from '@/lib/grading/queue-queries';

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

function makeSampleClass(
  overrides: Partial<classQueries.ClassItem> = {},
): classQueries.ClassItem {
  return {
    id: 'class-ck1-51',
    courseId: 'course-ck1',
    courseSlug: 'ck1',
    courseTitleVi: 'Tiếng Anh Cơ bản 1 (CK1)',
    courseTitleEn: 'General English 1 (CK1)',
    code: 'CK1-51',
    name: 'Tiếng Anh Cơ bản 1 - K51',
    joinCode: 'CK51-ABCD',
    term: 'HK1 2026-2027',
    aiDailyQuota: 5,
    isActive: true,
    createdAt: '2026-11-30T08:00:00.000Z',
    updatedAt: '2026-11-30T08:00:00.000Z',
    teachers: [],
    ...overrides,
  };
}

function makeQueueItem(
  overrides: Partial<GradingQueueItem> = {},
): GradingQueueItem {
  return {
    submissionId: 'sub-1',
    assignmentId: 'assign-1',
    assignmentTitle: 'Academic Paragraph - Week 3',
    moduleType: 'paragraph',
    classId: 'class-ck1-51',
    classCode: 'CK1-51',
    className: 'Tiếng Anh Cơ bản 1 - K51',
    studentId: 'stu-1',
    studentName: 'Nguyễn Minh An',
    studentUsername: 'ck1_51_hv01',
    studentCode: 'HV01',
    attemptNo: 1,
    wordCount: 145,
    status: 'submitted',
    isFlagged: false,
    telemetry: { tabSwitches: 0, pasteCount: 0, blockedPasteCount: 0 },
    submittedAt: '2026-12-01T08:00:00.000Z',
    totalScore: null,
    maxScore: null,
    graderType: null,
    ...overrides,
  };
}

function makeAssignmentItem(
  overrides: Partial<TeacherAssignmentItem> = {},
): TeacherAssignmentItem {
  return {
    id: 'assign-1',
    courseId: 'course-ck1',
    classId: 'class-ck1-51',
    classCode: 'CK1-51',
    className: 'Tiếng Anh Cơ bản 1 - K51',
    rubricId: 'rubric-paragraph',
    rubricCode: 'paragraph',
    rubricTitle: 'Academic Paragraph Rubric',
    rubricMaxScore: 10,
    moduleType: 'paragraph',
    title: 'Academic Paragraph - Week 3',
    promptConfig: { prompt: 'Write a paragraph about urban transport.' },
    timeLimitSec: 1800,
    allowRevision: true,
    maxAttempts: 2,
    strictMode: false,
    blockPaste: false,
    status: 'open',
    submissionCount: 4,
    pendingCount: 2,
    flaggedCount: 1,
    createdAt: '2026-11-30T08:00:00.000Z',
    updatedAt: '2026-11-30T08:00:00.000Z',
    ...overrides,
  };
}

describe('Assignment validation schemas, promptConfig merge, and queue domain helpers', () => {
  it('validates createAssignmentSchema, updateAssignmentSchema (including null word bounds), and mergeAssignmentPromptConfig', () => {
    const basic = createAssignmentSchema.parse({
      classId: ' class-ck1-51 ',
      rubricId: ' rubric-paragraph ',
      title: '  Week 4 Paragraph  ',
      promptConfig: {
        prompt: '  Discuss remote learning.  ',
        minWords: 120,
        maxWords: 200,
      },
      allowRevision: false,
      strictMode: false,
      blockPaste: false,
    });

    expect(basic).toEqual({
      classId: 'class-ck1-51',
      rubricId: 'rubric-paragraph',
      title: 'Week 4 Paragraph',
      moduleType: undefined,
      promptConfig: {
        prompt: 'Discuss remote learning.',
        minWords: 120,
        maxWords: 200,
      },
      timeLimitSec: null,
      allowRevision: false,
      maxAttempts: 1,
      strictMode: false,
      blockPaste: false,
      status: 'open',
    });

    const clearedBoundsCreate = createAssignmentSchema.parse({
      classId: 'class-ck1-51',
      rubricId: 'rubric-essay',
      title: 'Essay Draft',
      promptConfig: {
        prompt: 'Prompt text',
        minWords: null,
        maxWords: null,
      },
      allowRevision: true,
      strictMode: true,
      blockPaste: true,
      timeLimitSec: 3600,
      status: 'draft',
    });
    expect(clearedBoundsCreate.promptConfig).toEqual({ prompt: 'Prompt text' });
    expect(clearedBoundsCreate.maxAttempts).toBe(2);

    // Partial PATCH preserves omitted fields and clears explicit null/empty fields
    const patchParsed = updateAssignmentSchema.parse({
      promptConfig: {
        prompt: '  Updated prompt  ',
        instructions: '',
        minWords: null,
      },
    });
    expect(patchParsed.promptConfig).toEqual({
      prompt: 'Updated prompt',
      instructions: null,
      minWords: null,
    });

    const merged = mergeAssignmentPromptConfig(
      {
        prompt: 'Old prompt',
        instructions: 'Old instructions',
        instructionsVi: 'Hướng dẫn cũ',
        minWords: 120,
        maxWords: 250,
        metadata: { mode: 'paragraph', slots: 8 },
      },
      patchParsed.promptConfig!,
    );
    expect(merged).toEqual({
      ok: true,
      data: {
        prompt: 'Updated prompt',
        instructionsVi: 'Hướng dẫn cũ',
        maxWords: 250,
        metadata: { mode: 'paragraph', slots: 8 },
      },
    });

    // Rejects cross-field minWords > maxWords after merge with existing
    const invalidMerged = mergeAssignmentPromptConfig(
      { minWords: 100, maxWords: 150 },
      { minWords: 200 },
    );
    expect(invalidMerged).toEqual({ ok: false, code: 'INVALID_WORD_RANGE' });

    expect(
      createAssignmentSchema.safeParse({
        classId: 'class-ck1-51',
        rubricId: 'rubric-essay',
        title: 'Bad strict config',
        strictMode: false,
        blockPaste: true,
      }).success,
    ).toBe(false);

    expect(
      createAssignmentSchema.safeParse({
        classId: 'class-ck1-51',
        rubricId: 'rubric-essay',
        title: 'Bad attempts when revision off',
        allowRevision: false,
        maxAttempts: 3,
      }).success,
    ).toBe(false);

    expect(
      createAssignmentSchema.safeParse({
        classId: 'class-ck1-51',
        rubricId: 'rubric-essay',
        title: 'Bad word range',
        promptConfig: { minWords: 250, maxWords: 100 },
      }).success,
    ).toBe(false);

    expect(updateAssignmentSchema.safeParse({}).success).toBe(false);
    expect(
      updateAssignmentSchema.safeParse({
        strictMode: false,
        blockPaste: true,
      }).success,
    ).toBe(false);
  });

  it('sanitizes telemetry, sorts pending FIFO (null last) and completed newest-first, filters by class/assignment/status/flag', () => {
    expect(sanitizeTelemetrySummary(null)).toEqual({
      tabSwitches: 0,
      pasteCount: 0,
      blockedPasteCount: 0,
    });

    expect(
      sanitizeTelemetrySummary({
        tabSwitches: 3,
        pasteEvents: [
          { at: '2026-12-01T08:01:00Z', chars: 50, blocked: false },
          { at: '2026-12-01T08:02:00Z', chars: 120, blocked: true },
        ],
      }),
    ).toEqual({
      tabSwitches: 3,
      pasteCount: 2,
      blockedPasteCount: 1,
    });

    const items: GradingQueueItem[] = [
      makeQueueItem({
        submissionId: 'sub-released-old',
        status: 'released',
        submittedAt: '2026-12-01T08:00:00.000Z',
        totalScore: 8.0,
        maxScore: 10,
      }),
      makeQueueItem({
        submissionId: 'sub-released-new',
        status: 'released',
        submittedAt: '2026-12-01T10:00:00.000Z',
        totalScore: 9.0,
        maxScore: 10,
      }),
      makeQueueItem({
        submissionId: 'sub-ai',
        status: 'ai_graded',
        submittedAt: '2026-12-01T07:00:00.000Z',
        isFlagged: true,
        telemetry: { tabSwitches: 4, pasteCount: 1, blockedPasteCount: 0 },
      }),
      makeQueueItem({
        submissionId: 'sub-submitted-null-time',
        status: 'submitted',
        submittedAt: null,
      }),
      makeQueueItem({
        submissionId: 'sub-submitted-later',
        status: 'submitted',
        submittedAt: '2026-12-01T08:30:00.000Z',
      }),
      makeQueueItem({
        submissionId: 'sub-submitted-first',
        status: 'submitted',
        submittedAt: '2026-12-01T06:30:00.000Z',
        classId: 'class-ch-35',
        classCode: 'CH-35',
        assignmentId: 'assign-2',
      }),
      makeQueueItem({
        submissionId: 'sub-reviewed',
        status: 'teacher_reviewed',
        submittedAt: '2026-12-01T09:30:00.000Z',
      }),
    ];

    const sorted = sortGradingQueue(items);
    expect(sorted.map((item) => item.submissionId)).toEqual([
      'sub-submitted-first',
      'sub-submitted-later',
      'sub-submitted-null-time',
      'sub-ai',
      'sub-reviewed',
      'sub-released-new',
      'sub-released-old',
    ]);

    expect(findNextUngradedSubmission(items)?.submissionId).toBe(
      'sub-submitted-first',
    );

    const byClass = filterGradingQueue(sorted, {
      classId: 'class-ch-35',
      assignmentId: 'all',
      status: 'all',
      flaggedOnly: false,
    });
    expect(byClass.map((item) => item.submissionId)).toEqual([
      'sub-submitted-first',
    ]);

    const byAssignment = filterGradingQueue(sorted, {
      classId: 'all',
      assignmentId: 'assign-2',
      status: 'all',
      flaggedOnly: false,
    });
    expect(byAssignment.map((item) => item.submissionId)).toEqual([
      'sub-submitted-first',
    ]);

    const flaggedFiltered = filterGradingQueue(sorted, {
      classId: 'all',
      assignmentId: 'all',
      status: 'all',
      flaggedOnly: true,
    });
    expect(flaggedFiltered.map((item) => item.submissionId)).toEqual(['sub-ai']);

    const releasedOnly = filterGradingQueue(sorted, {
      classId: 'all',
      assignmentId: 'all',
      status: 'released',
      flaggedOnly: false,
    });
    expect(releasedOnly.map((item) => item.submissionId)).toEqual([
      'sub-released-new',
      'sub-released-old',
    ]);
    expect(findNextUngradedSubmission(releasedOnly)).toBeNull();

    expect(summarizeGradingQueue(items)).toEqual({
      total: 7,
      submitted: 3,
      aiGraded: 1,
      teacherReviewed: 1,
      released: 2,
      pendingReview: 4,
      flagged: 1,
    });

    expect(
      mapAssignmentApiErrorToMessageKey('BLOCK_PASTE_REQUIRES_STRICT_MODE'),
    ).toBe('grading.error.blockPasteRequiresStrict');
    expect(mapAssignmentApiErrorToMessageKey('INVALID_PROMPT')).toBe(
      'grading.error.validation',
    );
    expect(mapAssignmentApiErrorToMessageKey('INVALID_INSTRUCTIONS')).toBe(
      'grading.error.validation',
    );
    expect(mapAssignmentApiErrorToMessageKey('INVALID_MODULE_TYPE')).toBe(
      'grading.error.validation',
    );
    expect(mapAssignmentApiErrorToMessageKey('UNKNOWN')).toBe(
      'grading.error.generic',
    );
  });
});

describe('Teacher grading queue and assignment API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetDb.mockReturnValue(null);
    mockIsTeacherAssigned.mockResolvedValue(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('GET /api/teacher/grading enforces RBAC, distinguishes 503 vs 403, supports admin, and forwards preloadedClasses', async () => {
    const { GET } = await import('@/app/api/teacher/grading/route');

    mockGetServerSession.mockResolvedValueOnce(null);
    const unauth = await GET(
      new Request('http://localhost:3500/api/teacher/grading'),
    );
    expect(unauth.status).toBe(401);
    expect(unauth.headers.get('cache-control')).toBe('no-store');

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentRes = await GET(
      new Request('http://localhost:3500/api/teacher/grading'),
    );
    expect(studentRes.status).toBe(403);

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    const badStatusRes = await GET(
      new Request('http://localhost:3500/api/teacher/grading?status=draft'),
    );
    expect(badStatusRes.status).toBe(400);

    // DB outage on classId lookup returns 503 instead of 403
    vi.spyOn(classQueries, 'listClassesForUser').mockResolvedValueOnce({
      status: 'error',
    });
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    const dbDownRes = await GET(
      new Request(
        'http://localhost:3500/api/teacher/grading?classId=class-ck1-51',
      ),
    );
    expect(dbDownRes.status).toBe(503);

    // Teacher requesting an unassigned classId is rejected with 403
    const assignedClass = makeSampleClass({ id: 'class-ck1-51' });
    vi.spyOn(classQueries, 'listClassesForUser').mockResolvedValueOnce({
      status: 'ok',
      classes: [assignedClass],
    });
    mockGetServerSession.mockResolvedValue(makeSession('teacher', 't-1'));
    const forbiddenClassRes = await GET(
      new Request(
        'http://localhost:3500/api/teacher/grading?classId=class-other',
      ),
    );
    expect(forbiddenClassRes.status).toBe(403);

    // Workspace db_error and forbidden propagation
    vi.spyOn(classQueries, 'listClassesForUser').mockResolvedValueOnce({
      status: 'ok',
      classes: [assignedClass],
    });
    vi.spyOn(queueQueries, 'listTeacherGradingWorkspace').mockResolvedValueOnce(
      { status: 'db_error' },
    );
    mockGetServerSession.mockResolvedValue(makeSession('teacher', 't-1'));
    const workspaceDbErr = await GET(
      new Request('http://localhost:3500/api/teacher/grading'),
    );
    expect(workspaceDbErr.status).toBe(503);

    vi.spyOn(classQueries, 'listClassesForUser').mockResolvedValueOnce({
      status: 'ok',
      classes: [assignedClass],
    });
    vi.spyOn(queueQueries, 'listTeacherGradingWorkspace').mockResolvedValueOnce(
      { status: 'forbidden' },
    );
    mockGetServerSession.mockResolvedValue(makeSession('teacher', 't-1'));
    const workspaceForbidden = await GET(
      new Request('http://localhost:3500/api/teacher/grading'),
    );
    expect(workspaceForbidden.status).toBe(403);

    // Assigned teacher succeeds with preloadedClasses
    vi.spyOn(classQueries, 'listClassesForUser').mockResolvedValueOnce({
      status: 'ok',
      classes: [assignedClass],
    });
    const listSpy = vi
      .spyOn(queueQueries, 'listTeacherGradingWorkspace')
      .mockResolvedValueOnce({
        status: 'ok',
        classes: [assignedClass],
        rubrics: [
          {
            id: 'rubric-paragraph',
            code: 'paragraph',
            title: 'Academic Paragraph Rubric',
            maxScore: 10,
          },
        ],
        assignments: [makeAssignmentItem()],
        submissions: [makeQueueItem()],
        summary: summarizeGradingQueue([makeQueueItem()]),
      });

    mockGetServerSession.mockResolvedValue(makeSession('teacher', 't-1'));
    const okRes = await GET(
      new Request(
        'http://localhost:3500/api/teacher/grading?classId=class-ck1-51&status=submitted&flagged=true',
      ),
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('cache-control')).toBe('no-store');
    expect(listSpy).toHaveBeenCalledWith(
      { id: 't-1', role: 'teacher' },
      {
        classId: 'class-ck1-51',
        assignmentId: undefined,
        status: 'submitted',
        flaggedOnly: true,
        preloadedClasses: [assignedClass],
      },
    );

    // Admin forwards role 'admin'
    vi.spyOn(classQueries, 'listClassesForUser').mockResolvedValueOnce({
      status: 'ok',
      classes: [assignedClass],
    });
    const adminListSpy = vi
      .spyOn(queueQueries, 'listTeacherGradingWorkspace')
      .mockResolvedValueOnce({
        status: 'ok',
        classes: [assignedClass],
        rubrics: [],
        assignments: [],
        submissions: [],
        summary: summarizeGradingQueue([]),
      });
    mockGetServerSession.mockResolvedValue(makeSession('admin', 'admin-1'));
    const adminRes = await GET(
      new Request('http://localhost:3500/api/teacher/grading'),
    );
    expect(adminRes.status).toBe(200);
    expect(adminListSpy).toHaveBeenCalledWith(
      { id: 'admin-1', role: 'admin' },
      expect.objectContaining({ preloadedClasses: [assignedClass] }),
    );
  });

  it('POST /api/teacher/assignments checks origin, role, class assignment, validation, and propagates mutation errors', async () => {
    const { POST } = await import('@/app/api/teacher/assignments/route');

    const badOrigin = await POST(
      new Request('http://localhost:3500/api/teacher/assignments', {
        method: 'POST',
        headers: {
          origin: 'https://evil.example',
          host: 'localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({}),
      }),
    );
    expect(badOrigin.status).toBe(403);

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentRes = await POST(
      new Request('http://localhost:3500/api/teacher/assignments', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({}),
      }),
    );
    expect(studentRes.status).toBe(403);

    // Teacher cannot create an assignment for an unassigned class
    mockGetServerSession.mockResolvedValue(makeSession('teacher', 't-1'));
    mockIsTeacherAssigned.mockResolvedValueOnce(false);
    const crossClassRes = await POST(
      new Request('http://localhost:3500/api/teacher/assignments', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          classId: 'class-other',
          rubricId: 'rubric-paragraph',
          title: 'Unauthorized Task',
        }),
      }),
    );
    expect(crossClassRes.status).toBe(403);

    // Validation error
    mockGetServerSession.mockResolvedValue(makeSession('admin'));
    const invalidRes = await POST(
      new Request('http://localhost:3500/api/teacher/assignments', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          classId: 'class-ck1-51',
          rubricId: 'rubric-paragraph',
          title: 'X',
        }),
      }),
    );
    expect(invalidRes.status).toBe(400);

    // Mutation error propagation (400 RUBRIC_NOT_FOUND)
    vi.spyOn(queueQueries, 'createAssignmentRecord').mockResolvedValueOnce({
      ok: false,
      status: 400,
      code: 'RUBRIC_NOT_FOUND',
    });
    const missingRubricRes = await POST(
      new Request('http://localhost:3500/api/teacher/assignments', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          classId: 'class-ck1-51',
          rubricId: 'bad-rubric',
          title: 'Valid Title',
        }),
      }),
    );
    expect(missingRubricRes.status).toBe(400);
    expect((await missingRubricRes.json()) as { error: string }).toEqual({
      error: 'RUBRIC_NOT_FOUND',
    });

    // Valid creation by assigned teacher
    const created = makeAssignmentItem({ id: 'assign-new', title: 'New Task' });
    const createSpy = vi
      .spyOn(queueQueries, 'createAssignmentRecord')
      .mockResolvedValueOnce({ ok: true, data: created });

    mockGetServerSession.mockResolvedValue(makeSession('teacher', 't-1'));
    mockIsTeacherAssigned.mockResolvedValueOnce(true);
    const okRes = await POST(
      new Request('http://localhost:3500/api/teacher/assignments', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          classId: 'class-ck1-51',
          rubricId: 'rubric-paragraph',
          title: 'New Task',
          allowRevision: true,
          maxAttempts: 3,
          strictMode: true,
          blockPaste: true,
          status: 'open',
        }),
      }),
    );
    expect(okRes.status).toBe(201);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        classId: 'class-ck1-51',
        rubricId: 'rubric-paragraph',
        title: 'New Task',
        allowRevision: true,
        maxAttempts: 3,
        strictMode: true,
        blockPaste: true,
        status: 'open',
      }),
    );
  });

  it('PATCH /api/teacher/assignments/[assignmentId] checks CSRF, role, authz before body validation, classless guard, and error propagation', async () => {
    const { PATCH } = await import(
      '@/app/api/teacher/assignments/[assignmentId]/route'
    );

    const badOrigin = await PATCH(
      new Request('http://localhost:3500/api/teacher/assignments/assign-1', {
        method: 'PATCH',
        headers: {
          origin: 'https://evil.example',
          host: 'localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ status: 'closed' }),
      }),
      { params: Promise.resolve({ assignmentId: 'assign-1' }) },
    );
    expect(badOrigin.status).toBe(403);

    mockGetServerSession.mockResolvedValueOnce(null);
    const unauth = await PATCH(
      new Request('http://localhost:3500/api/teacher/assignments/assign-1', {
        method: 'PATCH',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ status: 'closed' }),
      }),
      { params: Promise.resolve({ assignmentId: 'assign-1' }) },
    );
    expect(unauth.status).toBe(401);

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentRes = await PATCH(
      new Request('http://localhost:3500/api/teacher/assignments/assign-1', {
        method: 'PATCH',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ status: 'closed' }),
      }),
      { params: Promise.resolve({ assignmentId: 'assign-1' }) },
    );
    expect(studentRes.status).toBe(403);

    // Scope DB unavailable -> 503
    mockGetServerSession.mockResolvedValue(makeSession('teacher', 't-1'));
    vi.spyOn(queueQueries, 'getAssignmentScopeById').mockResolvedValueOnce({
      status: 'db_error',
    });
    const scopeDbErr = await PATCH(
      new Request('http://localhost:3500/api/teacher/assignments/assign-1', {
        method: 'PATCH',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ status: 'closed' }),
      }),
      { params: Promise.resolve({ assignmentId: 'assign-1' }) },
    );
    expect(scopeDbErr.status).toBe(503);

    // Not found -> 404
    vi.spyOn(queueQueries, 'getAssignmentScopeById').mockResolvedValueOnce({
      status: 'ok',
      assignment: null,
    });
    const notFoundRes = await PATCH(
      new Request('http://localhost:3500/api/teacher/assignments/missing', {
        method: 'PATCH',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ status: 'closed' }),
      }),
      { params: Promise.resolve({ assignmentId: 'missing' }) },
    );
    expect(notFoundRes.status).toBe(404);

    // Authz runs BEFORE body validation: unassigned teacher gets 403 even on malformed JSON
    vi.spyOn(queueQueries, 'getAssignmentScopeById').mockResolvedValueOnce({
      status: 'ok',
      assignment: {
        id: 'assign-other',
        classId: 'class-other',
        courseId: 'course-ch',
      },
    });
    mockIsTeacherAssigned.mockResolvedValueOnce(false);
    const forbiddenMalformed = await PATCH(
      new Request(
        'http://localhost:3500/api/teacher/assignments/assign-other',
        {
          method: 'PATCH',
          headers: {
            origin: 'http://localhost:3500',
            host: 'localhost:3500',
            'content-type': 'application/json',
          },
          body: '{invalid-json',
        },
      ),
      { params: Promise.resolve({ assignmentId: 'assign-other' }) },
    );
    expect(forbiddenMalformed.status).toBe(403);

    // Classless assignment (classId === null): teacher -> 403, admin -> 404 without mutating
    vi.spyOn(queueQueries, 'getAssignmentScopeById').mockResolvedValueOnce({
      status: 'ok',
      assignment: {
        id: 'assign-global',
        classId: null,
        courseId: 'course-ck1',
      },
    });
    const classlessTeacherRes = await PATCH(
      new Request(
        'http://localhost:3500/api/teacher/assignments/assign-global',
        {
          method: 'PATCH',
          headers: {
            origin: 'http://localhost:3500',
            host: 'localhost:3500',
            'content-type': 'application/json',
          },
          body: JSON.stringify({ status: 'closed' }),
        },
      ),
      { params: Promise.resolve({ assignmentId: 'assign-global' }) },
    );
    expect(classlessTeacherRes.status).toBe(403);

    mockGetServerSession.mockResolvedValue(makeSession('admin', 'admin-1'));
    vi.spyOn(queueQueries, 'getAssignmentScopeById').mockResolvedValueOnce({
      status: 'ok',
      assignment: {
        id: 'assign-global',
        classId: null,
        courseId: 'course-ck1',
      },
    });
    const classlessAdminRes = await PATCH(
      new Request(
        'http://localhost:3500/api/teacher/assignments/assign-global',
        {
          method: 'PATCH',
          headers: {
            origin: 'http://localhost:3500',
            host: 'localhost:3500',
            'content-type': 'application/json',
          },
          body: JSON.stringify({ status: 'closed' }),
        },
      ),
      { params: Promise.resolve({ assignmentId: 'assign-global' }) },
    );
    expect(classlessAdminRes.status).toBe(404);

    // Authorized teacher sends invalid payload -> 400
    mockGetServerSession.mockResolvedValue(makeSession('teacher', 't-1'));
    vi.spyOn(queueQueries, 'getAssignmentScopeById').mockResolvedValueOnce({
      status: 'ok',
      assignment: {
        id: 'assign-1',
        classId: 'class-ck1-51',
        courseId: 'course-ck1',
      },
    });
    mockIsTeacherAssigned.mockResolvedValueOnce(true);
    const badBodyRes = await PATCH(
      new Request('http://localhost:3500/api/teacher/assignments/assign-1', {
        method: 'PATCH',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ assignmentId: 'assign-1' }) },
    );
    expect(badBodyRes.status).toBe(400);

    // Propagates !result.ok from updateAssignmentRecord
    vi.spyOn(queueQueries, 'getAssignmentScopeById').mockResolvedValueOnce({
      status: 'ok',
      assignment: {
        id: 'assign-1',
        classId: 'class-ck1-51',
        courseId: 'course-ck1',
      },
    });
    mockIsTeacherAssigned.mockResolvedValueOnce(true);
    vi.spyOn(queueQueries, 'updateAssignmentRecord').mockResolvedValueOnce({
      ok: false,
      status: 400,
      code: 'BLOCK_PASTE_REQUIRES_STRICT_MODE',
    });
    const conflictRuleRes = await PATCH(
      new Request('http://localhost:3500/api/teacher/assignments/assign-1', {
        method: 'PATCH',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ blockPaste: true }),
      }),
      { params: Promise.resolve({ assignmentId: 'assign-1' }) },
    );
    expect(conflictRuleRes.status).toBe(400);
    expect((await conflictRuleRes.json()) as { error: string }).toEqual({
      error: 'BLOCK_PASTE_REQUIRES_STRICT_MODE',
    });

    // Assigned teacher closes assignment cleanly
    const updatedItem = makeAssignmentItem({
      id: 'assign-1',
      status: 'closed',
      allowRevision: false,
      maxAttempts: 1,
    });
    vi.spyOn(queueQueries, 'getAssignmentScopeById').mockResolvedValueOnce({
      status: 'ok',
      assignment: {
        id: 'assign-1',
        classId: 'class-ck1-51',
        courseId: 'course-ck1',
      },
    });
    mockIsTeacherAssigned.mockResolvedValueOnce(true);
    const updateSpy = vi
      .spyOn(queueQueries, 'updateAssignmentRecord')
      .mockResolvedValueOnce({ ok: true, data: updatedItem });

    const okRes = await PATCH(
      new Request('http://localhost:3500/api/teacher/assignments/assign-1', {
        method: 'PATCH',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ status: 'closed', allowRevision: false }),
      }),
      { params: Promise.resolve({ assignmentId: 'assign-1' }) },
    );
    expect(okRes.status).toBe(200);
    expect(updateSpy).toHaveBeenCalledWith('assign-1', {
      status: 'closed',
      allowRevision: false,
    });
  });
});

describe('Grading queue DB queries and mutations (direct execution with mockGetDb)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function createSelectChain(step: () => Promise<unknown>) {
    const chain = {
      from: () => chain,
      innerJoin: () => chain,
      leftJoin: () => chain,
      where: () => chain,
      orderBy: () => chain,
      limit: () => chain,
      for: () => chain,
      then: (
        onFulfilled?: (value: unknown) => unknown,
        onRejected?: (reason: unknown) => unknown,
      ) => step().then(onFulfilled, onRejected),
    };
    return chain;
  }

  function createDbMock(options: {
    selectSteps?: Array<() => Promise<unknown>>;
    txSelectSteps?: Array<() => Promise<unknown>>;
    onInsertValues?: (payload: unknown) => void;
    onTxUpdate?: (values: unknown) => unknown[];
  }) {
    const selectQueue = [...(options.selectSteps ?? [])];
    const txSelectQueue = [...(options.txSelectSteps ?? [])];
    const txUpdatePayloads: unknown[] = [];
    const insertedPayloads: unknown[] = [];

    const dbMock = {
      select: () =>
        createSelectChain(selectQueue.shift() ?? (async () => [])),
      insert: () => ({
        values: async (payload: unknown) => {
          insertedPayloads.push(payload);
          options.onInsertValues?.(payload);
        },
      }),
      transaction: async <T,>(
        fn: (tx: {
          select: () => ReturnType<typeof createSelectChain>;
          update: () => {
            set: (values: unknown) => {
              where: () => {
                returning: () => Promise<unknown[]>;
              };
            };
          };
        }) => Promise<T>,
      ) => {
        const tx = {
          select: () =>
            createSelectChain(txSelectQueue.shift() ?? (async () => [])),
          update: () => ({
            set: (values: unknown) => ({
              where: () => ({
                returning: async () => {
                  txUpdatePayloads.push(values);
                  return options.onTxUpdate ? options.onTxUpdate(values) : [{ id: 'assign-1' }];
                },
              }),
            }),
          }),
        };
        return fn(tx);
      },
    };

    return { dbMock, insertedPayloads, txUpdatePayloads };
  }

  it('executes listTeacherGradingWorkspace with rubric sorting, grade precedence, studentCode fallback, and unfiltered assignment stats', async () => {
    mockGetDb.mockReturnValueOnce(null);
    await expect(
      queueQueries.listTeacherGradingWorkspace({ id: 't-1', role: 'teacher' }),
    ).resolves.toEqual({ status: 'db_error' });

    const assignedClass = makeSampleClass({ id: 'class-ck1-51' });

    // Teacher requesting unassigned classId -> forbidden
    const forbiddenSetup = createDbMock({
      selectSteps: [
        // listClassesForUser -> classes
        async () => [assignedClass],
        // listClassesForUser -> classTeachers
        async () => [],
      ],
    });
    mockGetDb.mockReturnValue(forbiddenSetup.dbMock);
    await expect(
      queueQueries.listTeacherGradingWorkspace(
        { id: 't-1', role: 'teacher' },
        { classId: 'class-other' },
      ),
    ).resolves.toEqual({ status: 'forbidden' });

    // Workspace load with active filter (status: 'released') keeps full assignment stats
    const workspaceSetup = createDbMock({
      selectSteps: [
        // 1. rubrics
        async () => [
          {
            id: 'rubric-essay',
            code: 'essay',
            title: 'Academic Essay Rubric',
            maxScore: 10,
          },
          {
            id: 'rubric-sentence',
            code: 'sentence',
            title: 'Sentence Upgrade Rubric',
            maxScore: 10,
          },
        ],
        // 2. assignments
        async () => [
          {
            id: 'assign-1',
            courseId: 'course-ck1',
            classId: 'class-ck1-51',
            classCode: 'CK1-51',
            className: 'Tiếng Anh Cơ bản 1 - K51',
            rubricId: 'rubric-sentence',
            rubricCode: 'sentence',
            rubricTitle: 'Sentence Upgrade Rubric',
            rubricMaxScore: 10,
            moduleType: 'sentence',
            title: 'Sentence Upgrade W1',
            promptConfig: { prompt: 'Upgrade 5 sentences.' },
            timeLimitSec: null,
            allowRevision: false,
            maxAttempts: 1,
            strictMode: false,
            blockPaste: false,
            status: 'open',
            createdAt: new Date('2026-12-01T00:00:00Z'),
            updatedAt: new Date('2026-12-01T00:00:00Z'),
          },
        ],
        // 3. filtered submissionRows (released only)
        async () => [
          {
            submissionId: 'sub-rel',
            assignmentId: 'assign-1',
            assignmentTitle: 'Sentence Upgrade W1',
            moduleType: 'sentence',
            classId: 'class-ck1-51',
            classCode: 'CK1-51',
            className: 'Tiếng Anh Cơ bản 1 - K51',
            studentId: 'stu-1',
            studentName: 'Lê Minh',
            studentUsername: 'ck1_51_hv05',
            userStudentCode: 'USER_HV05',
            studentCodeInClass: null,
            attemptNo: 1,
            wordCount: 95,
            status: 'released',
            isFlagged: false,
            telemetry: { tabSwitches: 0, pasteEvents: [] },
            submittedAt: new Date('2026-12-01T09:00:00Z'),
          },
        ],
        // 4. grades for sub-rel (released AI vs unreleased teacher -> released wins)
        async () => [
          {
            submissionId: 'sub-rel',
            graderType: 'teacher',
            totalScore: 6.5,
            maxScore: 10,
            isReleased: false,
          },
          {
            submissionId: 'sub-rel',
            graderType: 'ai',
            totalScore: 8.5,
            maxScore: 10,
            isReleased: true,
          },
        ],
        // 5. unfilteredStatsRows (includes 1 submitted flagged + 1 released)
        async () => [
          { assignmentId: 'assign-1', status: 'submitted', isFlagged: true },
          { assignmentId: 'assign-1', status: 'released', isFlagged: false },
        ],
      ],
    });
    mockGetDb.mockReturnValue(workspaceSetup.dbMock);

    const workspace = await queueQueries.listTeacherGradingWorkspace(
      { id: 't-1', role: 'teacher' },
      {
        status: 'released',
        preloadedClasses: [assignedClass],
      },
    );

    expect(workspace.status).toBe('ok');
    if (workspace.status === 'ok') {
      // Canonical rubric order: sentence before essay
      expect(workspace.rubrics.map((r) => r.code)).toEqual([
        'sentence',
        'essay',
      ]);
      // Student code falls back to userStudentCode when enrollment code is null
      expect(workspace.submissions[0].studentCode).toBe('USER_HV05');
      // Released grade (8.5) wins over unreleased teacher draft (6.5)
      expect(workspace.submissions[0].totalScore).toBe(8.5);
      // Assignment stats still count all non-draft submissions despite status='released' filter
      expect(workspace.assignments[0].submissionCount).toBe(2);
      expect(workspace.assignments[0].pendingCount).toBe(1);
      expect(workspace.assignments[0].flaggedCount).toBe(1);
    }
  });

  it('executes getAssignmentScopeById, createAssignmentRecord, and updateAssignmentRecord safely inside transaction', async () => {
    // getAssignmentScopeById blank id and lookup
    await expect(queueQueries.getAssignmentScopeById('   ')).resolves.toEqual({
      status: 'ok',
      assignment: null,
    });
    mockGetDb.mockReturnValueOnce(null);
    await expect(
      queueQueries.getAssignmentScopeById('assign-1'),
    ).resolves.toEqual({ status: 'db_error' });

    const scopeDb = createDbMock({
      selectSteps: [
        async () => [
          { id: 'assign-1', classId: 'class-ck1-51', courseId: 'course-ck1' },
        ],
      ],
    });
    mockGetDb.mockReturnValueOnce(scopeDb.dbMock);
    await expect(
      queueQueries.getAssignmentScopeById('assign-1'),
    ).resolves.toEqual({
      status: 'ok',
      assignment: {
        id: 'assign-1',
        classId: 'class-ck1-51',
        courseId: 'course-ck1',
      },
    });

    // createAssignmentRecord derives courseId and moduleType from class & rubric
    const createDb = createDbMock({
      selectSteps: [
        async () => [{ id: 'class-ck1-51', courseId: 'course-ck1' }],
        async () => [{ id: 'rubric-essay', code: 'essay' }],
        async () => [
          {
            id: 'assign-new',
            courseId: 'course-ck1',
            classId: 'class-ck1-51',
            classCode: 'CK1-51',
            className: 'Tiếng Anh Cơ bản 1 - K51',
            rubricId: 'rubric-essay',
            rubricCode: 'essay',
            rubricTitle: 'Academic Essay Rubric',
            rubricMaxScore: 10,
            moduleType: 'essay',
            title: 'Essay Task 1',
            promptConfig: {},
            timeLimitSec: null,
            allowRevision: false,
            maxAttempts: 1,
            strictMode: false,
            blockPaste: false,
            status: 'open',
            createdAt: new Date('2026-12-02T00:00:00Z'),
            updatedAt: new Date('2026-12-02T00:00:00Z'),
          },
        ],
        async () => [],
      ],
    });
    mockGetDb.mockReturnValue(createDb.dbMock);
    const createdRes = await queueQueries.createAssignmentRecord({
      classId: 'class-ck1-51',
      rubricId: 'rubric-essay',
      title: 'Essay Task 1',
      moduleType: undefined,
      promptConfig: {},
      timeLimitSec: null,
      allowRevision: false,
      maxAttempts: 1,
      strictMode: false,
      blockPaste: false,
      status: 'open',
    });
    expect(createdRes.ok).toBe(true);
    expect(createDb.insertedPayloads[0]).toEqual(
      expect.objectContaining({
        courseId: 'course-ck1',
        classId: 'class-ck1-51',
        rubricId: 'rubric-essay',
        moduleType: 'essay',
      }),
    );

    // updateAssignmentRecord refuses classless (classId === null) BEFORE mutating DB
    const classlessUpdateDb = createDbMock({
      txSelectSteps: [
        async () => [
          {
            id: 'assign-global',
            classId: null,
            rubricId: 'rubric-essay',
            moduleType: 'essay',
            promptConfig: {},
            allowRevision: false,
            maxAttempts: 1,
            strictMode: false,
            blockPaste: false,
          },
        ],
      ],
    });
    mockGetDb.mockReturnValue(classlessUpdateDb.dbMock);
    const classlessUpdateRes = await queueQueries.updateAssignmentRecord(
      'assign-global',
      { status: 'closed' },
    );
    expect(classlessUpdateRes).toEqual({
      ok: false,
      status: 404,
      code: 'ASSIGNMENT_NOT_FOUND',
    });
    expect(classlessUpdateDb.txUpdatePayloads).toHaveLength(0);

    // updateAssignmentRecord enforces persisted strictMode invariant
    const strictViolationDb = createDbMock({
      txSelectSteps: [
        async () => [
          {
            id: 'assign-1',
            classId: 'class-ck1-51',
            rubricId: 'rubric-essay',
            moduleType: 'essay',
            promptConfig: {},
            allowRevision: false,
            maxAttempts: 1,
            strictMode: false,
            blockPaste: false,
          },
        ],
      ],
    });
    mockGetDb.mockReturnValue(strictViolationDb.dbMock);
    const strictViolationRes = await queueQueries.updateAssignmentRecord(
      'assign-1',
      { blockPaste: true },
    );
    expect(strictViolationRes).toEqual({
      ok: false,
      status: 400,
      code: 'BLOCK_PASTE_REQUIRES_STRICT_MODE',
    });
    expect(strictViolationDb.txUpdatePayloads).toHaveLength(0);

    // updateAssignmentRecord merges promptConfig preserving metadata, syncs moduleType on rubric switch, and clears blockPaste when strictMode disabled
    const fullUpdateDb = createDbMock({
      txSelectSteps: [
        async () => [
          {
            id: 'assign-1',
            classId: 'class-ck1-51',
            rubricId: 'rubric-paragraph',
            moduleType: 'paragraph',
            promptConfig: {
              prompt: 'Old prompt',
              instructionsVi: 'Giữ nguyên hướng dẫn',
              metadata: { legacy: true },
            },
            allowRevision: false,
            maxAttempts: 1,
            strictMode: true,
            blockPaste: true,
          },
        ],
        // new rubric lookup
        async () => [{ id: 'rubric-essay', code: 'essay' }],
        // old rubric lookup
        async () => [{ code: 'paragraph' }],
      ],
      selectSteps: [
        // getAssignmentItemById -> row
        async () => [
          {
            id: 'assign-1',
            courseId: 'course-ck1',
            classId: 'class-ck1-51',
            classCode: 'CK1-51',
            className: 'Tiếng Anh Cơ bản 1 - K51',
            rubricId: 'rubric-essay',
            rubricCode: 'essay',
            rubricTitle: 'Academic Essay Rubric',
            rubricMaxScore: 10,
            moduleType: 'essay',
            title: 'Paragraph Week 4',
            promptConfig: {
              prompt: 'New prompt',
              instructionsVi: 'Giữ nguyên hướng dẫn',
              metadata: { legacy: true },
            },
            timeLimitSec: null,
            allowRevision: true,
            maxAttempts: 2,
            strictMode: false,
            blockPaste: false,
            status: 'open',
            createdAt: new Date('2026-12-01T00:00:00Z'),
            updatedAt: new Date('2026-12-02T00:00:00Z'),
          },
        ],
        // getAssignmentItemById -> submission stats
        async () => [],
      ],
    });
    mockGetDb.mockReturnValue(fullUpdateDb.dbMock);

    const updatedRes = await queueQueries.updateAssignmentRecord('assign-1', {
      rubricId: 'rubric-essay',
      allowRevision: true,
      strictMode: false,
      promptConfig: { prompt: 'New prompt' },
    });
    expect(updatedRes.ok).toBe(true);
    expect(fullUpdateDb.txUpdatePayloads[0]).toEqual(
      expect.objectContaining({
        rubricId: 'rubric-essay',
        moduleType: 'essay',
        allowRevision: true,
        maxAttempts: 2,
        strictMode: false,
        blockPaste: false,
        promptConfig: {
          prompt: 'New prompt',
          instructionsVi: 'Giữ nguyên hướng dẫn',
          metadata: { legacy: true },
        },
      }),
    );
  });
});
