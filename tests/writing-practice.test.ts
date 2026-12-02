import { beforeEach, describe, expect, it, vi } from 'vitest';
import { assignments } from '@/db/schema';
import type { AppSession } from '@/lib/auth';
import {
  buildEffectiveSteps,
  CANONICAL_PRACTICE_ASSIGNMENTS,
  computeRemainingSeconds,
  formatCountdown,
  formatSavedTimeHHMM,
  getPracticeModeConfig,
  resolvePracticeModeId,
  WRITING_PRACTICE_MODE_IDS,
  WRITING_PRACTICE_MODES,
} from '@/lib/writing/practice-modes';
import {
  getWritingPracticeWorkspace,
  saveWritingPracticeDraft,
  seedPracticeAssignments,
  submitWritingPractice,
} from '@/lib/writing/practice-service';
import {
  assembleSubmissionText,
  evaluateStrictModeFlag,
  mergeStepElapsedMonotonic,
  mergeTelemetryMonotonic,
  practiceDraftPayloadSchema,
  practiceSubmitPayloadSchema,
} from '@/lib/writing/practice-telemetry';

const mockGetDb = vi.fn();
const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockIsStudentEnrolled = vi.fn<
  (userId: string, classId: string) => Promise<boolean>
>();
const mockIsTeacherAssigned = vi.fn<
  (userId: string, classId: string) => Promise<boolean>
>();

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
}));

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock('@/lib/classes/enrollments', () => ({
  isStudentEnrolledInClassInDb: (userId: string, classId: string) =>
    mockIsStudentEnrolled(userId, classId),
  listEnrollmentsForUser: vi.fn(async () => []),
}));

vi.mock('@/lib/classes/queries', () => ({
  isTeacherAssignedToClassInDb: (userId: string, classId: string) =>
    mockIsTeacherAssigned(userId, classId),
  listClassesForUser: vi.fn(async () => ({ status: 'ok', classes: [] })),
}));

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

describe('5-mode JSON practice engine configuration & helpers', () => {
  it('defines all 5 canonical modes with exact step counts and default timed durations', () => {
    expect(WRITING_PRACTICE_MODE_IDS).toEqual([
      'sentence',
      'vstep_task1',
      'paragraph',
      'essay',
      'life_pre_hp',
    ]);
    expect(CANONICAL_PRACTICE_ASSIGNMENTS).toHaveLength(5);

    expect(WRITING_PRACTICE_MODES.sentence.steps).toHaveLength(4);
    expect(WRITING_PRACTICE_MODES.sentence.defaultTimeLimitSec).toBe(900);

    expect(WRITING_PRACTICE_MODES.vstep_task1.steps).toHaveLength(7);
    expect(WRITING_PRACTICE_MODES.vstep_task1.defaultTimeLimitSec).toBe(1200);

    expect(WRITING_PRACTICE_MODES.paragraph.steps).toHaveLength(4);
    expect(WRITING_PRACTICE_MODES.paragraph.defaultTimeLimitSec).toBe(3300);

    expect(WRITING_PRACTICE_MODES.essay.steps).toHaveLength(4);
    expect(WRITING_PRACTICE_MODES.essay.defaultTimeLimitSec).toBe(5100);

    expect(WRITING_PRACTICE_MODES.life_pre_hp.steps).toHaveLength(4);
    expect(WRITING_PRACTICE_MODES.life_pre_hp.defaultTimeLimitSec).toBe(1800);

    for (const modeId of WRITING_PRACTICE_MODE_IDS) {
      const mode = WRITING_PRACTICE_MODES[modeId];
      const stepSum = mode.steps.reduce((acc, s) => acc + s.durationSec, 0);
      expect(stepSum).toBe(mode.defaultTimeLimitSec);
    }
  });

  it('resolves mode IDs from metadata and moduleType aliases, and scales custom time limits accurately', () => {
    expect(
      resolvePracticeModeId('paragraph', {
        metadata: { practiceMode: 'life_pre_hp' },
      }),
    ).toBe('life_pre_hp');
    expect(resolvePracticeModeId('sentence_upgrade')).toBe('sentence');
    expect(resolvePracticeModeId('vstep-task1')).toBe('vstep_task1');
    expect(resolvePracticeModeId('life-pre-dh')).toBe('life_pre_hp');
    expect(resolvePracticeModeId('essay')).toBe('essay');
    expect(resolvePracticeModeId('unknown_type')).toBe('paragraph');

    const vstepMode = getPracticeModeConfig('vstep_task1');
    const scaled = buildEffectiveSteps(vstepMode, 700);
    expect(scaled).toHaveLength(7);
    expect(scaled.every((s) => s.durationSec >= 1)).toBe(true);
    expect(scaled.reduce((sum, s) => sum + s.durationSec, 0)).toBe(700);

    expect(computeRemainingSeconds(1200, 300)).toBe(900);
    expect(computeRemainingSeconds(1200, 1500)).toBe(0);
    expect(formatCountdown(95)).toBe('01:35');
    expect(formatCountdown(5100)).toBe('1:25:00');
    expect(formatSavedTimeHHMM('2026-12-03T08:05:00.000Z')).toMatch(
      /^\d{2}:\d{2}$/,
    );
  });
});

describe('strict_mode telemetry validation, merging & flagging', () => {
  it('flags strict_mode submissions when thresholds or blocked/large pastes occur and never flags non-strict', () => {
    expect(
      evaluateStrictModeFlag(false, {
        tabSwitches: 10,
        pasteEvents: [{ at: '2026-12-03T08:00:00Z', chars: 300, blocked: true }],
      }),
    ).toBe(false);

    expect(
      evaluateStrictModeFlag(true, {
        tabSwitches: 2,
        pasteEvents: [{ at: '2026-12-03T08:00:00Z', chars: 20, blocked: false }],
      }),
    ).toBe(false);

    expect(
      evaluateStrictModeFlag(true, {
        tabSwitches: 3,
        pasteEvents: [],
      }),
    ).toBe(true);

    expect(
      evaluateStrictModeFlag(true, {
        tabSwitches: 0,
        pasteEvents: [
          { at: '2026-12-03T08:00:00Z', chars: 10, blocked: false },
          { at: '2026-12-03T08:01:00Z', chars: 12, blocked: false },
        ],
      }),
    ).toBe(true);

    expect(
      evaluateStrictModeFlag(true, {
        tabSwitches: 0,
        pasteEvents: [{ at: '2026-12-03T08:00:00Z', chars: 50, blocked: false }],
      }),
    ).toBe(true);

    expect(
      evaluateStrictModeFlag(true, {
        tabSwitches: 0,
        pasteEvents: [{ at: '2026-12-03T08:00:00Z', chars: 5, blocked: true }],
      }),
    ).toBe(true);
  });

  it('merges telemetry and stepElapsedSec monotonically without duplicating paste events', () => {
    const merged = mergeTelemetryMonotonic(
      {
        tabSwitches: 2,
        pasteEvents: [{ at: '2026-12-03T08:00:00Z', chars: 40, blocked: false }],
      },
      {
        tabSwitches: 1,
        pasteEvents: [
          { at: '2026-12-03T08:00:00Z', chars: 40, blocked: false },
          { at: '2026-12-03T08:01:00Z', chars: 15, blocked: true },
        ],
      },
    );

    expect(merged.tabSwitches).toBe(2);
    expect(merged.pasteEvents).toHaveLength(2);

    expect(
      mergeStepElapsedMonotonic(
        { 'step-1': 120, 'step-2': 30 },
        { 'step-1': 90, 'step-2': 85, __proto__: 999 } as unknown as Record<
          string,
          number
        >,
      ),
    ).toEqual({ 'step-1': 120, 'step-2': 85 });
  });

  it('validates draft/submit payloads and assembles fallback text from step sections', () => {
    const parsedDraft = practiceDraftPayloadSchema.safeParse({
      text: 'Draft text',
      sections: { 'step-1': 'Idea A' },
      activeStepIndex: 2,
      durationSec: 180,
      telemetry: {
        tabSwitches: 1,
        pasteEvents: [{ at: '2026-12-03T08:00:00Z', chars: 25, blocked: false }],
      },
    });
    expect(parsedDraft.success).toBe(true);

    const parsedSubmit = practiceSubmitPayloadSchema.safeParse({
      text: '',
      autoSubmit: true,
    });
    expect(parsedSubmit.success).toBe(true);

    expect(assembleSubmissionText('   ', { s1: 'First part', s2: 'Second part' })).toBe(
      'First part\n\nSecond part',
    );
  });
});

interface MockServiceDbOptions {
  assignmentRow: Record<string, unknown> | null;
  siblingRows?: Array<Record<string, unknown>>;
  releasedGradeIds?: string[];
}

function createMockServiceDb(options: MockServiceDbOptions) {
  const insertedValues: unknown[] = [];
  const updatedCalls: Array<{ values: unknown }> = [];
  let txSelectIdx = 0;

  const makeQueryChain = (selectIndex: number) => {
    const chain: Record<string, unknown> = {};
    chain.from = vi.fn(() => chain);
    chain.innerJoin = vi.fn(() => chain);
    chain.leftJoin = vi.fn(() => chain);
    chain.where = vi.fn(() => chain);
    chain.for = vi.fn(() =>
      Promise.resolve(selectIndex === 1 ? (options.siblingRows ?? []) : []),
    );
    chain.orderBy = vi.fn(() => {
      if (selectIndex === 1) {
        return chain;
      }
      return Promise.resolve(options.siblingRows ?? []);
    });
    chain.limit = vi.fn(() => {
      if (selectIndex === 0) {
        return Promise.resolve(
          options.assignmentRow ? [options.assignmentRow] : [],
        );
      }
      return Promise.resolve([]);
    });
    chain.then = (resolve: (val: unknown) => void) => {
      if (selectIndex === 2) {
        resolve((options.releasedGradeIds ?? []).map((id) => ({ submissionId: id })));
        return;
      }
      resolve([]);
    };
    return chain;
  };

  let rootSelectIdx = 0;
  const tx = {
    select: vi.fn(() => {
      const idx = txSelectIdx;
      txSelectIdx += 1;
      return makeQueryChain(idx);
    }),
    insert: vi.fn(() => ({
      values: vi.fn((vals: unknown) => {
        insertedValues.push(vals);
        return Promise.resolve(undefined);
      }),
    })),
    update: vi.fn(() => ({
      set: vi.fn((vals: unknown) => ({
        where: vi.fn(() => ({
          returning: vi.fn(() => {
            updatedCalls.push({ values: vals });
            return Promise.resolve([{ id: 'sub-draft-1' }]);
          }),
        })),
      })),
    })),
  };

  const db = {
    select: vi.fn(() => {
      const idx = rootSelectIdx;
      rootSelectIdx += 1;
      return makeQueryChain(idx);
    }),
    insert: vi.fn(() => ({
      values: vi.fn(() => ({
        onConflictDoNothing: vi.fn(async () => undefined),
      })),
    })),
    transaction: vi.fn(async (cb: (txArg: typeof tx) => Promise<unknown>) =>
      cb(tx),
    ),
  };

  return { db, insertedValues, updatedCalls };
}

describe('writing practice service & API route handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsStudentEnrolled.mockResolvedValue(true);
    mockIsTeacherAssigned.mockResolvedValue(true);
  });

  it('seedPracticeAssignments upserts all 5 canonical self-practice modes idempotently', async () => {
    const insertedTables: unknown[] = [];
    const upsertedIds: string[] = [];

    const tx = {
      select: vi.fn(() => ({
        from: vi.fn(async (table: unknown) => {
          if (String(table).includes('courses') || insertedTables.length === 0) {
            return [
              { id: 'course-writing', slug: 'writing' },
              { id: 'course-life-pre', slug: 'life-pre' },
            ];
          }
          return [
            { id: 'rubric-sentence', code: 'sentence' },
            { id: 'rubric-vstep-task1', code: 'vstep_task1' },
            { id: 'rubric-paragraph', code: 'paragraph' },
            { id: 'rubric-essay', code: 'essay' },
          ];
        }),
      })),
      insert: vi.fn((table: unknown) => {
        insertedTables.push(table);
        return {
          values: (vals: { id: string }) => {
            upsertedIds.push(vals.id);
            return {
              onConflictDoUpdate: async () => undefined,
            };
          },
        };
      }),
    };

    let selectCount = 0;
    tx.select = vi.fn(() => ({
      from: vi.fn(async () => {
        selectCount += 1;
        if (selectCount === 1) {
          return [
            { id: 'course-writing', slug: 'writing' },
            { id: 'course-life-pre', slug: 'life-pre' },
          ];
        }
        return [
          { id: 'rubric-sentence', code: 'sentence' },
          { id: 'rubric-vstep-task1', code: 'vstep_task1' },
          { id: 'rubric-paragraph', code: 'paragraph' },
          { id: 'rubric-essay', code: 'essay' },
        ];
      }),
    }));

    const mockDb = {
      select: vi.fn(),
      insert: vi.fn(),
      update: vi.fn(),
      transaction: async (cb: (txArg: typeof tx) => Promise<void>) => cb(tx),
    };

    const count = await seedPracticeAssignments(
      mockDb as unknown as Parameters<typeof seedPracticeAssignments>[0],
    );
    expect(count).toBe(5);
    expect(insertedTables.every((t) => t === assignments)).toBe(true);
    expect(upsertedIds).toEqual([
      'practice-sentence',
      'practice-vstep-task1',
      'practice-paragraph',
      'practice-essay',
      'practice-life-pre-hp',
    ]);
  });

  it('enforces class RBAC, draft restoration, monotonic telemetry, and auto-submit promotion', async () => {
    // 1. Unenrolled student blocked from class assignment workspace
    mockIsStudentEnrolled.mockResolvedValueOnce(false);
    const forbiddenDb = createMockServiceDb({
      assignmentRow: {
        id: 'assign-class-1',
        title: 'Midterm Paragraph',
        courseId: 'course-writing',
        courseSlug: 'writing',
        classId: 'class-1',
        classCode: 'CK1-51',
        className: 'CK1 Cohort 51',
        rubricId: 'rubric-paragraph',
        rubricCode: 'paragraph',
        rubricTitle: 'Academic Paragraph Rubric',
        moduleType: 'paragraph',
        promptConfig: { prompt: 'Write about teamwork.' },
        timeLimitSec: 3300,
        allowRevision: false,
        maxAttempts: 1,
        strictMode: true,
        blockPaste: true,
        status: 'open',
      },
    });
    mockGetDb.mockReturnValueOnce(forbiddenDb.db);

    const workspaceForbidden = await getWritingPracticeWorkspace(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
    );
    expect(workspaceForbidden).toEqual({ status: 'forbidden' });

    // 2. saveWritingPracticeDraft merges monotonic duration + telemetry and flags strict_mode
    const draftDb = createMockServiceDb({
      assignmentRow: {
        id: 'assign-class-1',
        classId: 'class-1',
        moduleType: 'paragraph',
        promptConfig: {},
        timeLimitSec: 1200,
        allowRevision: false,
        maxAttempts: 1,
        strictMode: true,
        status: 'open',
      },
      siblingRows: [
        {
          id: 'sub-draft-1',
          attemptNo: 1,
          status: 'draft',
          durationSec: 250,
          telemetry: {
            tabSwitches: 2,
            pasteEvents: [],
          },
          content: {
            text: 'Old text',
            practiceState: {
              activeStepIndex: 1,
              stepElapsedSec: { 'paragraph-step-1': 120 },
            },
          },
        },
      ],
    });
    mockGetDb.mockReturnValueOnce(draftDb.db);

    const draftResult = await saveWritingPracticeDraft(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
      {
        text: 'Updated collaborative learning paragraph draft.',
        sections: {},
        activeStepIndex: 2,
        stepElapsedSec: { 'paragraph-step-1': 90, 'paragraph-step-2': 140 },
        durationSec: 180,
        telemetry: {
          tabSwitches: 1,
          pasteEvents: [{ at: '2026-12-03T08:05:00Z', chars: 80, blocked: true }],
        },
      },
    );

    expect(draftResult.ok).toBe(true);
    if (draftResult.ok) {
      expect(draftResult.data.durationSec).toBe(250);
      expect(draftResult.data.telemetry.tabSwitches).toBe(2);
      expect(draftResult.data.isFlagged).toBe(true);
      expect(draftResult.data.wordCount).toBe(5);
    }

    // 3. submitWritingPractice allows empty autoSubmit and rejects empty manual submit
    const emptyManual = await submitWritingPractice(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
      {
        text: '   ',
        sections: {},
        activeStepIndex: 0,
        stepElapsedSec: {},
        durationSec: 100,
        autoSubmit: false,
      },
    );
    expect(emptyManual).toEqual({
      ok: false,
      status: 400,
      code: 'PRACTICE_TEXT_REQUIRED',
    });

    const submitDb = createMockServiceDb({
      assignmentRow: {
        id: 'assign-class-1',
        classId: 'class-1',
        moduleType: 'paragraph',
        promptConfig: {},
        timeLimitSec: 1200,
        allowRevision: false,
        maxAttempts: 1,
        strictMode: true,
        status: 'open',
      },
      siblingRows: [
        {
          id: 'sub-draft-1',
          attemptNo: 1,
          status: 'draft',
          durationSec: 1180,
          telemetry: { tabSwitches: 3, pasteEvents: [] },
          content: {
            text: 'Draft before timeout',
            practiceState: { activeStepIndex: 3, stepElapsedSec: {} },
          },
        },
      ],
    });
    mockGetDb.mockReturnValueOnce(submitDb.db);

    const autoSubmitRes = await submitWritingPractice(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
      {
        text: '',
        sections: {},
        activeStepIndex: 3,
        stepElapsedSec: {},
        durationSec: 1200,
        autoSubmit: true,
      },
    );
    expect(autoSubmitRes.ok).toBe(true);
    if (autoSubmitRes.ok) {
      expect(autoSubmitRes.data.status).toBe('submitted');
      expect(autoSubmitRes.data.autoSubmitted).toBe(true);
      expect(autoSubmitRes.data.durationSec).toBe(1200);
      expect(autoSubmitRes.data.isFlagged).toBe(true);
    }
  });

  it('protects PUT /draft and POST /submit routes against unauthenticated and invalid-origin requests', async () => {
    const { PUT } = await import(
      '@/app/api/writing/practice/[assignmentId]/draft/route'
    );
    const { POST } = await import(
      '@/app/api/writing/practice/[assignmentId]/submit/route'
    );

    const badOriginReq = new Request(
      'http://localhost:3500/api/writing/practice/practice-essay/draft',
      {
        method: 'PUT',
        headers: {
          origin: 'https://evil.example.com',
          host: 'localhost:3500',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: 'Hello' }),
      },
    );
    const originRes = await PUT(badOriginReq, {
      params: Promise.resolve({ assignmentId: 'practice-essay' }),
    });
    expect(originRes.status).toBe(403);

    mockGetServerSession.mockResolvedValueOnce(null);
    const unauthReq = new Request(
      'http://localhost:3500/api/writing/practice/practice-essay/submit',
      {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: 'Essay content' }),
      },
    );
    const unauthRes = await POST(unauthReq, {
      params: Promise.resolve({ assignmentId: 'practice-essay' }),
    });
    expect(unauthRes.status).toBe(401);

    mockGetServerSession.mockResolvedValueOnce(makeStudentSession());
    const badJsonReq = new Request(
      'http://localhost:3500/api/writing/practice/practice-essay/draft',
      {
        method: 'PUT',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'Content-Type': 'application/json',
        },
        body: '{not-json',
      },
    );
    const badJsonRes = await PUT(badJsonReq, {
      params: Promise.resolve({ assignmentId: 'practice-essay' }),
    });
    expect(badJsonRes.status).toBe(400);
  });
});
