import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppSession } from '@/lib/auth';
import * as classQueries from '@/lib/classes/queries';
import {
  createAssignmentSchema,
  filterGradingQueue,
  findNextUngradedSubmission,
  mapAssignmentApiErrorToMessageKey,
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

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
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

describe('Assignment validation schemas and queue domain helpers', () => {
  it('validates and normalizes createAssignmentSchema rules for revision and strict mode', () => {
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

    const withRevisionDefault = createAssignmentSchema.parse({
      classId: 'class-ck1-51',
      rubricId: 'rubric-essay',
      title: 'Essay Draft',
      allowRevision: true,
      strictMode: true,
      blockPaste: true,
      timeLimitSec: 3600,
      status: 'draft',
    });
    expect(withRevisionDefault.maxAttempts).toBe(2);
    expect(withRevisionDefault.strictMode).toBe(true);
    expect(withRevisionDefault.blockPaste).toBe(true);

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

    expect(
      updateAssignmentSchema.safeParse({}).success,
    ).toBe(false);

    expect(
      updateAssignmentSchema.safeParse({
        strictMode: false,
        blockPaste: true,
      }).success,
    ).toBe(false);
  });

  it('sanitizes telemetry, sorts queue FIFO for pending items, filters, and picks next ungraded', () => {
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
        submissionId: 'sub-released',
        status: 'released',
        submittedAt: '2026-12-01T09:00:00.000Z',
        totalScore: 8.5,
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
      'sub-ai',
      'sub-reviewed',
      'sub-released',
    ]);

    expect(findNextUngradedSubmission(items)?.submissionId).toBe(
      'sub-submitted-first',
    );

    const flaggedFiltered = filterGradingQueue(sorted, {
      classId: 'all',
      assignmentId: 'all',
      status: 'all',
      flaggedOnly: true,
    });
    expect(flaggedFiltered.map((item) => item.submissionId)).toEqual(['sub-ai']);
    expect(findNextUngradedSubmission(flaggedFiltered)?.submissionId).toBe(
      'sub-ai',
    );

    const releasedOnly = filterGradingQueue(sorted, {
      classId: 'all',
      assignmentId: 'all',
      status: 'released',
      flaggedOnly: false,
    });
    expect(findNextUngradedSubmission(releasedOnly)).toBeNull();

    expect(summarizeGradingQueue(items)).toEqual({
      total: 5,
      submitted: 2,
      aiGraded: 1,
      teacherReviewed: 1,
      released: 1,
      pendingReview: 3,
      flagged: 1,
    });

    expect(mapAssignmentApiErrorToMessageKey('BLOCK_PASTE_REQUIRES_STRICT_MODE')).toBe(
      'grading.error.blockPasteRequiresStrict',
    );
    expect(mapAssignmentApiErrorToMessageKey('UNKNOWN')).toBe(
      'grading.error.generic',
    );
  });
});

describe('Teacher grading queue and assignment API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsTeacherAssigned.mockResolvedValue(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('GET /api/teacher/grading enforces RBAC, class scope, status validation, and returns queue', async () => {
    const { GET } = await import('@/app/api/teacher/grading/route');

    mockGetServerSession.mockResolvedValueOnce(null);
    const unauth = await GET(new Request('http://localhost:3500/api/teacher/grading'));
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

    // Teacher requesting an unassigned classId is rejected with 403
    mockGetServerSession.mockResolvedValue(makeSession('teacher', 't-1'));
    mockIsTeacherAssigned.mockResolvedValueOnce(false);
    const forbiddenClassRes = await GET(
      new Request(
        'http://localhost:3500/api/teacher/grading?classId=class-other',
      ),
    );
    expect(forbiddenClassRes.status).toBe(403);
    expect(mockIsTeacherAssigned).toHaveBeenCalledWith('t-1', 'class-other');

    // Assigned teacher succeeds
    const listSpy = vi
      .spyOn(queueQueries, 'listTeacherGradingWorkspace')
      .mockResolvedValueOnce({
        status: 'ok',
        classes: [],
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
    mockIsTeacherAssigned.mockResolvedValueOnce(true);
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
      },
    );
    const body = (await okRes.json()) as {
      assignments: TeacherAssignmentItem[];
      submissions: GradingQueueItem[];
    };
    expect(body.assignments).toHaveLength(1);
    expect(body.submissions).toHaveLength(1);
  });

  it('POST /api/teacher/assignments checks origin, role, class assignment, and validation', async () => {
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
    const body = (await okRes.json()) as { assignment: TeacherAssignmentItem };
    expect(body.assignment.id).toBe('assign-new');
  });

  it('PATCH /api/teacher/assignments/[assignmentId] enforces class ownership and updates status/settings', async () => {
    const { PATCH } = await import(
      '@/app/api/teacher/assignments/[assignmentId]/route'
    );

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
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

    // Teacher blocked when assignment belongs to another class
    mockGetServerSession.mockResolvedValue(makeSession('teacher', 't-1'));
    vi.spyOn(queueQueries, 'getAssignmentScopeById').mockResolvedValueOnce({
      status: 'ok',
      assignment: {
        id: 'assign-other',
        classId: 'class-other',
        courseId: 'course-ch',
      },
    });
    mockIsTeacherAssigned.mockResolvedValueOnce(false);
    const forbiddenRes = await PATCH(
      new Request(
        'http://localhost:3500/api/teacher/assignments/assign-other',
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
      { params: Promise.resolve({ assignmentId: 'assign-other' }) },
    );
    expect(forbiddenRes.status).toBe(403);

    // Assigned teacher closes assignment cleanly
    const updatedItem = makeAssignmentItem({
      id: 'assign-1',
      status: 'closed',
      allowRevision: false,
      maxAttempts: 1,
    });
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
    const body = (await okRes.json()) as { assignment: TeacherAssignmentItem };
    expect(body.assignment.status).toBe('closed');
  });
});

// Keep imported classQueries type dependency referenced cleanly for strict checks
void classQueries;
