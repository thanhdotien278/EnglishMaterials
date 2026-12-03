import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assignments,
  classEnrollments,
  classes,
  classTeachers,
  courses,
  grades,
  rubrics,
  submissions,
} from '@/db/schema';
import type { AppSession } from '@/lib/auth';
import { NO_STORE_HEADERS } from '@/lib/rbac';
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
  listWritingPracticeHubData,
  saveWritingPracticeDraft,
  seedPracticeAssignments,
  submitWritingPractice,
} from '@/lib/writing/practice-service';
import {
  assembleSubmissionText,
  evaluateStrictModeFlag,
  MAX_PRACTICE_TEXT_LENGTH,
  MAX_TELEMETRY_PASTE_EVENTS,
  MAX_TELEMETRY_TAB_SWITCHES,
  mergeStepElapsedMonotonic,
  mergeTelemetryMonotonic,
  practiceDraftPayloadSchema,
  practiceSubmitPayloadSchema,
  sanitizeTelemetry,
} from '@/lib/writing/practice-telemetry';

const mockGetDb = vi.fn();
const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
}));

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
}));

function makeSession(
  role: 'student' | 'teacher' | 'admin' = 'student',
  id = `${role}-1`,
): AppSession {
  return {
    user: {
      id,
      name: 'Nguyễn Minh Anh',
      email: `${id}@example.com`,
      username: 'ck1_51_hv07',
      displayUsername: 'ck1_51_hv07',
      role,
      studentCode: role === 'student' ? 'HV07' : null,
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

describe('strict_mode telemetry validation, clamping, merging & flagging', () => {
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

  it('clamps >50k chars, >10k tabSwitches, >200 paste events, future timestamps, and preserves violations', () => {
    const nowBefore = Date.now();
    const benignFlood = Array.from({ length: 240 }, (_, index) => ({
      at: '2099-01-01T00:00:00+07:00',
      chars: (index % 10) + 1,
      blocked: false,
    }));
    const violationEvent = {
      at: '2026-12-03T01:00:00+07:00',
      chars: 85_000,
      blocked: true,
    };

    const parsed = practiceDraftPayloadSchema.safeParse({
      text: 'Essay draft',
      telemetry: {
        tabSwitches: 25_000,
        pasteEvents: [violationEvent, ...benignFlood],
      },
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      const t = parsed.data.telemetry!;
      expect(t.tabSwitches).toBe(MAX_TELEMETRY_TAB_SWITCHES);
      expect(t.pasteEvents).toHaveLength(MAX_TELEMETRY_PASTE_EVENTS);
      const preservedViolation = t.pasteEvents.find((e) => e.blocked);
      expect(preservedViolation).toBeDefined();
      expect(preservedViolation?.chars).toBe(MAX_PRACTICE_TEXT_LENGTH);
      expect(preservedViolation?.at).toBe('2026-12-02T18:00:00.000Z');

      const maxAllowedMs = Date.now() + 65_000;
      for (const evt of t.pasteEvents) {
        expect(evt.at.endsWith('Z')).toBe(true);
        expect(Date.parse(evt.at)).toBeLessThanOrEqual(maxAllowedMs);
        expect(Date.parse(evt.at)).toBeGreaterThanOrEqual(
          Date.parse('2026-12-02T18:00:00.000Z'),
        );
      }
      expect(nowBefore).toBeGreaterThan(0);
    }

    const sanitized = sanitizeTelemetry({
      tabSwitches: 99_999,
      pasteEvents: [violationEvent, ...benignFlood],
    });
    expect(sanitized.tabSwitches).toBe(MAX_TELEMETRY_TAB_SWITCHES);
    expect(sanitized.pasteEvents).toHaveLength(MAX_TELEMETRY_PASTE_EVENTS);
    expect(sanitized.pasteEvents.some((e) => e.blocked)).toBe(true);
  });

  it('rejects oversized section/step keys and assembles fallback text from step sections', () => {
    const oversizedKey = 'k'.repeat(101);
    const invalidSectionKey = practiceDraftPayloadSchema.safeParse({
      text: 'Draft',
      sections: { [oversizedKey]: 'notes' },
    });
    expect(invalidSectionKey.success).toBe(false);

    const invalidStepKey = practiceDraftPayloadSchema.safeParse({
      text: 'Draft',
      stepElapsedSec: { [oversizedKey]: 10 },
    });
    expect(invalidStepKey.success).toBe(false);

    const parsedSubmit = practiceSubmitPayloadSchema.safeParse({
      text: '',
      autoSubmit: true,
    });
    expect(parsedSubmit.success).toBe(true);

    expect(
      assembleSubmissionText('   ', { s1: 'First part', s2: 'Second part' }),
    ).toBe('First part\n\nSecond part');
  });
});

interface MockServiceDbOptions {
  assignmentRow?: Record<string, unknown> | null;
  siblingRows?: Array<Record<string, unknown>>;
  releasedGradeIds?: string[];
  enrolled?: boolean;
  teacherAssigned?: boolean;
  enrollmentError?: Error;
  insertError?: unknown;
  hubClassIds?: string[];
  hubAssignmentRows?: Array<Record<string, unknown>>;
  hubSubmissionRows?: Array<Record<string, unknown>>;
}

function createMockServiceDb(options: MockServiceDbOptions) {
  const insertedValues: unknown[] = [];
  const updatedCalls: Array<{ values: unknown }> = [];
  const executedCalls: unknown[] = [];
  const selectOrder: unknown[] = [];

  const makeQueryChain = (targetTable: unknown) => {
    selectOrder.push(targetTable);

    const resolveRows = () => {
      if (targetTable === assignments) {
        if (options.hubAssignmentRows) {
          return options.hubAssignmentRows;
        }
        return options.assignmentRow ? [options.assignmentRow] : [];
      }
      if (targetTable === classEnrollments) {
        if (options.enrollmentError) {
          throw options.enrollmentError;
        }
        if (options.hubClassIds) {
          return options.hubClassIds.map((classId) => ({ classId }));
        }
        return options.enrolled === false ? [] : [{ id: 'enr-1' }];
      }
      if (targetTable === classTeachers) {
        if (options.hubClassIds) {
          return options.hubClassIds.map((classId) => ({ classId }));
        }
        return options.teacherAssigned === false ? [] : [{ classId: 'class-1' }];
      }
      if (targetTable === classes) {
        return (options.hubClassIds ?? ['class-1']).map((id) => ({ id }));
      }
      if (targetTable === submissions) {
        if (options.hubSubmissionRows) {
          return options.hubSubmissionRows;
        }
        return options.siblingRows ?? [];
      }
      if (targetTable === grades) {
        return (options.releasedGradeIds ?? []).map((id) => ({
          submissionId: id,
        }));
      }
      return [];
    };

    const chain: Record<string, unknown> = {};
    chain.from = vi.fn((table: unknown) => makeQueryChain(table));
    chain.innerJoin = vi.fn(() => chain);
    chain.leftJoin = vi.fn(() => chain);
    chain.where = vi.fn(() => chain);
    chain.for = vi.fn(() => Promise.resolve(resolveRows()));
    chain.orderBy = vi.fn(() => chain);
    chain.limit = vi.fn(() => Promise.resolve(resolveRows()));
    chain.then = (
      resolve: (val: unknown) => void,
      reject?: (err: unknown) => void,
    ) => {
      try {
        resolve(resolveRows());
      } catch (error) {
        if (reject) {
          reject(error);
        } else {
          throw error;
        }
      }
    };
    return chain;
  };

  const tx = {
    execute: vi.fn(async (query: unknown) => {
      executedCalls.push(query);
      return undefined;
    }),
    select: vi.fn(() => makeQueryChain(null)),
    insert: vi.fn(() => ({
      values: vi.fn(async (vals: unknown) => {
        if (options.insertError) {
          throw options.insertError;
        }
        insertedValues.push(vals);
        return undefined;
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
    select: vi.fn(() => makeQueryChain(null)),
    insert: vi.fn(() => ({
      values: vi.fn(() => ({
        onConflictDoNothing: vi.fn(async () => undefined),
      })),
    })),
    transaction: vi.fn(async (cb: (txArg: typeof tx) => Promise<unknown>) =>
      cb(tx),
    ),
  };

  return { db, tx, insertedValues, updatedCalls, executedCalls, selectOrder };
}

describe('writing practice service & API route handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('seedPracticeAssignments upserts all 5 canonical self-practice modes idempotently', async () => {
    const insertedTables: unknown[] = [];
    const upsertedIds: string[] = [];

    let selectCount = 0;
    const tx = {
      select: vi.fn(() => ({
        from: vi.fn(async (table: unknown) => {
          selectCount += 1;
          if (table === courses || selectCount === 1) {
            return [
              { id: 'course-writing', slug: 'writing' },
              { id: 'course-life-pre', slug: 'life-pre' },
            ];
          }
          if (table === rubrics || selectCount === 2) {
            return [
              { id: 'rubric-sentence', code: 'sentence' },
              { id: 'rubric-vstep-task1', code: 'vstep_task1' },
              { id: 'rubric-paragraph', code: 'paragraph' },
              { id: 'rubric-essay', code: 'essay' },
            ];
          }
          return [];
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

  it('enforces tx-scoped class RBAC, advisory lock, monotonic telemetry, and auto-submit draft preservation', async () => {
    const baseAssignment = {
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
      timeLimitSec: 1200,
      allowRevision: false,
      maxAttempts: 1,
      strictMode: true,
      blockPaste: true,
      status: 'open',
    };

    // 1. Unenrolled student blocked from class assignment workspace & mutations
    const forbiddenDb = createMockServiceDb({
      assignmentRow: baseAssignment,
      enrolled: false,
    });
    mockGetDb.mockReturnValueOnce(forbiddenDb.db);

    const workspaceForbidden = await getWritingPracticeWorkspace(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
    );
    expect(workspaceForbidden).toEqual({ status: 'forbidden' });

    mockGetDb.mockReturnValueOnce(forbiddenDb.db);
    const draftForbidden = await saveWritingPracticeDraft(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
      { text: 'Trying to write', durationSec: 10 },
    );
    expect(draftForbidden).toEqual({ ok: false, status: 403, code: 'FORBIDDEN' });

    // 2. DB error inside tx-scoped enrollment check surfaces as 503 (never swallowed as 403)
    const dbErrMock = createMockServiceDb({
      assignmentRow: baseAssignment,
      enrollmentError: new Error('connection reset'),
    });
    mockGetDb.mockReturnValueOnce(dbErrMock.db);
    const draftDbErr = await saveWritingPracticeDraft(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
      { text: 'Draft text', durationSec: 10 },
    );
    expect(draftDbErr).toEqual({
      ok: false,
      status: 503,
      code: 'DATABASE_UNAVAILABLE',
    });

    mockGetDb.mockReturnValueOnce(dbErrMock.db);
    const workspaceDbErr = await getWritingPracticeWorkspace(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
    );
    expect(workspaceDbErr).toEqual({ status: 'db_error' });

    // 3. saveWritingPracticeDraft acquires pg_advisory_xact_lock, merges monotonic duration + telemetry, keeps sticky isFlagged
    const draftDb = createMockServiceDb({
      assignmentRow: baseAssignment,
      siblingRows: [
        {
          id: 'sub-draft-1',
          attemptNo: 1,
          status: 'draft',
          durationSec: 250,
          isFlagged: true,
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

    expect(draftDb.executedCalls).toHaveLength(1);
    expect(draftResult.ok).toBe(true);
    if (draftResult.ok) {
      expect(draftResult.data.durationSec).toBe(250);
      expect(draftResult.data.telemetry.tabSwitches).toBe(2);
      expect(draftResult.data.isFlagged).toBe(true);
      expect(draftResult.data.wordCount).toBe(5);
    }

    // 4. Sticky isFlagged remains true even when subsequent telemetry snapshot appears clean
    const stickyDb = createMockServiceDb({
      assignmentRow: baseAssignment,
      siblingRows: [
        {
          id: 'sub-draft-1',
          attemptNo: 1,
          status: 'draft',
          durationSec: 300,
          isFlagged: true,
          telemetry: { tabSwitches: 0, pasteEvents: [] },
          content: { text: 'Old text', practiceState: { activeStepIndex: 0, stepElapsedSec: {} } },
        },
      ],
    });
    mockGetDb.mockReturnValueOnce(stickyDb.db);
    const stickyRes = await saveWritingPracticeDraft(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
      {
        text: 'Clean follow-up edit.',
        durationSec: 320,
        telemetry: { tabSwitches: 0, pasteEvents: [] },
      },
    );
    expect(stickyRes.ok).toBe(true);
    if (stickyRes.ok) {
      expect(stickyRes.data.isFlagged).toBe(true);
    }

    // 5. submitWritingPractice rejects empty manual submit and preserves draft content + wordCount on autoSubmit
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
      assignmentRow: baseAssignment,
      siblingRows: [
        {
          id: 'sub-draft-1',
          attemptNo: 1,
          status: 'draft',
          durationSec: 1180,
          isFlagged: false,
          telemetry: { tabSwitches: 3, pasteEvents: [] },
          content: {
            text: 'Draft before timeout',
            title: 'Saved Title',
            sections: { 'paragraph-step-1': 'Outline note' },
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
    expect(submitDb.executedCalls).toHaveLength(1);
    expect(autoSubmitRes.ok).toBe(true);
    if (autoSubmitRes.ok) {
      expect(autoSubmitRes.data.status).toBe('submitted');
      expect(autoSubmitRes.data.autoSubmitted).toBe(true);
      expect(autoSubmitRes.data.durationSec).toBe(1200);
      expect(autoSubmitRes.data.wordCount).toBe(3);
      expect(autoSubmitRes.data.isFlagged).toBe(true);
    }
    expect(submitDb.updatedCalls).toHaveLength(1);
    const updatedPayload = submitDb.updatedCalls[0]?.values as {
      content: { text: string; title?: string; sections?: Record<string, string> };
      wordCount: number;
      status: string;
    };
    expect(updatedPayload.status).toBe('submitted');
    expect(updatedPayload.wordCount).toBe(3);
    expect(updatedPayload.content.text).toBe('Draft before timeout');
    expect(updatedPayload.content.title).toBe('Saved Title');
    expect(updatedPayload.content.sections).toEqual({
      'paragraph-step-1': 'Outline note',
    });
  });

  it('prevents premature autoSubmit duration spoofing and empty bypass before timeout', async () => {
    const classAssignment = {
      id: 'assign-class-1',
      classId: 'class-1',
      moduleType: 'paragraph',
      promptConfig: {},
      timeLimitSec: 1200,
      allowRevision: false,
      maxAttempts: 1,
      strictMode: false,
      status: 'open',
    };

    // Empty autoSubmit with durationSec=10 (< 1200 - 5) must be rejected
    const earlyEmptyDb = createMockServiceDb({
      assignmentRow: classAssignment,
      siblingRows: [],
    });
    mockGetDb.mockReturnValueOnce(earlyEmptyDb.db);
    const earlyEmptyRes = await submitWritingPractice(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
      {
        text: '',
        sections: {},
        durationSec: 10,
        autoSubmit: true,
      },
    );
    expect(earlyEmptyRes).toEqual({
      ok: false,
      status: 400,
      code: 'PRACTICE_TEXT_REQUIRED',
    });

    // Non-empty autoSubmit at durationSec=120 must NOT inflate durationSec to 1200
    const earlyTextDb = createMockServiceDb({
      assignmentRow: classAssignment,
      siblingRows: [],
    });
    mockGetDb.mockReturnValueOnce(earlyTextDb.db);
    const earlyTextRes = await submitWritingPractice(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
      {
        text: 'Early manual submission disguised as autoSubmit.',
        durationSec: 120,
        autoSubmit: true,
      },
    );
    expect(earlyTextRes.ok).toBe(true);
    if (earlyTextRes.ok) {
      expect(earlyTextRes.data.durationSec).toBe(120);
      expect(earlyTextRes.data.autoSubmitted).toBe(false);
    }
  });

  it('blocks teacher/admin from mutating class assignments while allowing readOnlyPreview and self-practice', async () => {
    const classAssignment = {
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
      promptConfig: {},
      timeLimitSec: 1200,
      allowRevision: false,
      maxAttempts: 1,
      strictMode: false,
      blockPaste: false,
      status: 'open',
    };

    for (const staffRole of ['teacher', 'admin'] as const) {
      const previewDb = createMockServiceDb({
        assignmentRow: classAssignment,
        teacherAssigned: true,
      });
      mockGetDb.mockReturnValueOnce(previewDb.db);
      const previewWorkspace = await getWritingPracticeWorkspace(
        { id: `${staffRole}-1`, role: staffRole },
        'assign-class-1',
      );
      expect(previewWorkspace.status).toBe('ok');
      if (previewWorkspace.status === 'ok') {
        expect(previewWorkspace.workspace.readOnlyPreview).toBe(true);
        expect(previewWorkspace.workspace.draft).toBeNull();
        expect(previewWorkspace.workspace.latestSubmitted).toBeNull();
      }

      mockGetDb.mockReturnValueOnce(previewDb.db);
      const draftBlocked = await saveWritingPracticeDraft(
        { id: `${staffRole}-1`, role: staffRole },
        'assign-class-1',
        { text: 'Staff test draft', durationSec: 10 },
      );
      expect(draftBlocked).toEqual({ ok: false, status: 403, code: 'FORBIDDEN' });

      mockGetDb.mockReturnValueOnce(previewDb.db);
      const submitBlocked = await submitWritingPractice(
        { id: `${staffRole}-1`, role: staffRole },
        'assign-class-1',
        { text: 'Staff test submission', durationSec: 10 },
      );
      expect(submitBlocked).toEqual({
        ok: false,
        status: 403,
        code: 'FORBIDDEN',
      });
    }

    // Self-practice (classId = null) remains writable by teacher
    const selfPracticeDb = createMockServiceDb({
      assignmentRow: {
        id: 'practice-essay',
        classId: null,
        moduleType: 'essay',
        promptConfig: {},
        timeLimitSec: 5100,
        allowRevision: true,
        maxAttempts: 10,
        strictMode: false,
        status: 'open',
      },
      siblingRows: [],
    });
    mockGetDb.mockReturnValueOnce(selfPracticeDb.db);
    const teacherSelfDraft = await saveWritingPracticeDraft(
      { id: 'teacher-1', role: 'teacher' },
      'practice-essay',
      { text: 'Teacher self-practice essay', durationSec: 30 },
    );
    expect(teacherSelfDraft.ok).toBe(true);
  });

  it('computes listWritingPracticeHubData consistently with grades.isReleased and surfaces db_error', async () => {
    const hubDb = createMockServiceDb({
      hubClassIds: ['class-1'],
      hubAssignmentRows: [
        {
          id: 'assign-released',
          classId: 'class-1',
          classCode: 'CK1-51',
          className: 'CK1 Cohort 51',
          courseSlug: 'writing',
          rubricTitle: 'Paragraph Rubric',
          moduleType: 'paragraph',
          title: 'Released Revision Assignment',
          promptConfig: {},
          timeLimitSec: 1800,
          allowRevision: true,
          maxAttempts: 3,
          strictMode: false,
          blockPaste: false,
        },
        {
          id: 'assign-pending',
          classId: 'class-1',
          classCode: 'CK1-51',
          className: 'CK1 Cohort 51',
          courseSlug: 'writing',
          rubricTitle: 'Essay Rubric',
          moduleType: 'essay',
          title: 'Pending Review Assignment',
          promptConfig: {},
          timeLimitSec: 2400,
          allowRevision: true,
          maxAttempts: 3,
          strictMode: false,
          blockPaste: false,
        },
      ],
      hubSubmissionRows: [
        {
          id: 'sub-rel-1',
          assignmentId: 'assign-released',
          attemptNo: 1,
          status: 'teacher_reviewed',
          updatedAt: '2026-12-03T07:00:00.000Z',
        },
        {
          id: 'sub-pen-1',
          assignmentId: 'assign-pending',
          attemptNo: 1,
          status: 'submitted',
          updatedAt: '2026-12-03T07:10:00.000Z',
        },
      ],
      releasedGradeIds: ['sub-rel-1'],
    });

    mockGetDb.mockReturnValueOnce(hubDb.db);
    const hubRes = await listWritingPracticeHubData({
      id: 'student-1',
      role: 'student',
    });
    expect(hubRes.status).toBe('ok');
    if (hubRes.status === 'ok') {
      const releasedItem = hubRes.data.classAssignments.find(
        (item) => item.assignmentId === 'assign-released',
      );
      const pendingItem = hubRes.data.classAssignments.find(
        (item) => item.assignmentId === 'assign-pending',
      );
      expect(releasedItem?.latestIsReleased).toBe(true);
      expect(releasedItem?.canStartNewAttempt).toBe(true);
      expect(pendingItem?.latestIsReleased).toBe(false);
      expect(pendingItem?.canStartNewAttempt).toBe(false);
      expect(hubRes.data.selfPracticeModes).toHaveLength(5);
      expect(hubRes.data.selfPracticeModes[0]?.maxAttempts).toBe(10);
      expect(hubRes.data.selfPracticeModes[0]?.canStartNewAttempt).toBe(true);
    }

    const errHubDb = createMockServiceDb({
      enrollmentError: new Error('pg timeout'),
    });
    mockGetDb.mockReturnValueOnce(errHubDb.db);
    const errRes = await listWritingPracticeHubData({
      id: 'student-1',
      role: 'student',
    });
    expect(errRes).toEqual({ status: 'db_error' });
  });

  it('rejects stale drafts when maxAttempts or allowRevision tightens and maps 23505 conflicts', async () => {
    const staleMaxAssignment = {
      id: 'assign-class-1',
      title: 'Tightened Assignment',
      courseId: 'course-writing',
      courseSlug: 'writing',
      classId: 'class-1',
      classCode: 'CK1-51',
      className: 'CK1 Cohort 51',
      rubricId: 'rubric-paragraph',
      rubricCode: 'paragraph',
      rubricTitle: 'Paragraph Rubric',
      moduleType: 'paragraph',
      promptConfig: {},
      timeLimitSec: 1200,
      allowRevision: true,
      maxAttempts: 1,
      strictMode: false,
      blockPaste: false,
      status: 'open',
    };

    const staleSiblings = [
      {
        id: 'sub-draft-2',
        attemptNo: 2,
        status: 'draft',
        durationSec: 50,
        isFlagged: false,
        telemetry: { tabSwitches: 0, pasteEvents: [] },
        content: { text: 'Stale draft attempt 2', practiceState: { activeStepIndex: 0, stepElapsedSec: {} } },
      },
      {
        id: 'sub-1',
        attemptNo: 1,
        status: 'released',
        wordCount: 100,
        durationSec: 800,
        isFlagged: false,
        telemetry: { tabSwitches: 0, pasteEvents: [] },
        content: { text: 'Attempt 1' },
        submittedAt: '2026-12-03T06:00:00.000Z',
        updatedAt: '2026-12-03T06:00:00.000Z',
      },
    ];

    const staleDb = createMockServiceDb({
      assignmentRow: staleMaxAssignment,
      siblingRows: staleSiblings,
      releasedGradeIds: ['sub-1'],
    });
    mockGetDb.mockReturnValueOnce(staleDb.db);
    const workspaceLocked = await getWritingPracticeWorkspace(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
    );
    expect(workspaceLocked.status).toBe('ok');
    if (workspaceLocked.status === 'ok') {
      expect(workspaceLocked.workspace.state).toBe('submitted_locked');
      expect(workspaceLocked.workspace.draft).toBeNull();
    }

    mockGetDb.mockReturnValueOnce(staleDb.db);
    const draftBlocked = await saveWritingPracticeDraft(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
      { text: 'Should fail', durationSec: 60 },
    );
    expect(draftBlocked).toEqual({
      ok: false,
      status: 403,
      code: 'MAX_ATTEMPTS_REACHED',
    });

    // Stale draft when allowRevision is toggled off
    const noRevDb = createMockServiceDb({
      assignmentRow: {
        ...staleMaxAssignment,
        maxAttempts: 3,
        allowRevision: false,
      },
      siblingRows: staleSiblings,
      releasedGradeIds: ['sub-1'],
    });
    mockGetDb.mockReturnValueOnce(noRevDb.db);
    const submitNoRev = await submitWritingPractice(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
      { text: 'Should fail allowRevision', durationSec: 60 },
    );
    expect(submitNoRev).toEqual({
      ok: false,
      status: 409,
      code: 'ALREADY_SUBMITTED',
    });

    // Stale draft when prior attempt is pending review (no released grade)
    const pendingRevDb = createMockServiceDb({
      assignmentRow: {
        ...staleMaxAssignment,
        maxAttempts: 3,
        allowRevision: true,
      },
      siblingRows: staleSiblings,
      releasedGradeIds: [],
    });
    mockGetDb.mockReturnValueOnce(pendingRevDb.db);
    const draftPendingRev = await saveWritingPracticeDraft(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
      { text: 'Should fail pending review', durationSec: 60 },
    );
    expect(draftPendingRev).toEqual({
      ok: false,
      status: 409,
      code: 'PENDING_REVISION_EXISTS',
    });

    // Unique 23505 conflict mapping on draft and submit
    const conflictDb = createMockServiceDb({
      assignmentRow: { ...staleMaxAssignment, maxAttempts: 2 },
      siblingRows: [],
      insertError: { code: '23505' },
    });
    mockGetDb.mockReturnValueOnce(conflictDb.db);
    const draftConflict = await saveWritingPracticeDraft(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
      { text: 'Race draft', durationSec: 10 },
    );
    expect(draftConflict).toEqual({
      ok: false,
      status: 409,
      code: 'DRAFT_CONFLICT',
    });

    mockGetDb.mockReturnValueOnce(conflictDb.db);
    const submitConflict = await submitWritingPractice(
      { id: 'student-1', role: 'student' },
      'assign-class-1',
      { text: 'Race submit', durationSec: 10 },
    );
    expect(submitConflict).toEqual({
      ok: false,
      status: 409,
      code: 'SUBMISSION_CONFLICT',
    });
  });

  it('protects PUT /draft and POST /submit routes and returns NO_STORE_HEADERS', async () => {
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
    expect(originRes.headers.get('Cache-Control')).toBe(
      NO_STORE_HEADERS['Cache-Control'],
    );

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
    expect(unauthRes.headers.get('Cache-Control')).toBe(
      NO_STORE_HEADERS['Cache-Control'],
    );

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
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
    expect(badJsonRes.headers.get('Cache-Control')).toBe(
      NO_STORE_HEADERS['Cache-Control'],
    );

    // Valid PUT /draft and POST /submit return NO_STORE_HEADERS on 200 / 201
    const okDb = createMockServiceDb({
      assignmentRow: {
        id: 'practice-essay',
        classId: null,
        moduleType: 'essay',
        promptConfig: {},
        timeLimitSec: 5100,
        allowRevision: true,
        maxAttempts: 10,
        strictMode: false,
        status: 'open',
      },
      siblingRows: [],
    });
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    mockGetDb.mockReturnValueOnce(okDb.db);
    const okDraftReq = new Request(
      'http://localhost:3500/api/writing/practice/practice-essay/draft',
      {
        method: 'PUT',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: 'Draft essay words', durationSec: 25 }),
      },
    );
    const okDraftRes = await PUT(okDraftReq, {
      params: Promise.resolve({ assignmentId: 'practice-essay' }),
    });
    expect(okDraftRes.status).toBe(200);
    expect(okDraftRes.headers.get('Cache-Control')).toBe(
      NO_STORE_HEADERS['Cache-Control'],
    );

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    mockGetDb.mockReturnValueOnce(okDb.db);
    const okSubmitReq = new Request(
      'http://localhost:3500/api/writing/practice/practice-essay/submit',
      {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3500',
          host: 'localhost:3500',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: 'Final essay submission', durationSec: 45 }),
      },
    );
    const okSubmitRes = await POST(okSubmitReq, {
      params: Promise.resolve({ assignmentId: 'practice-essay' }),
    });
    expect(okSubmitRes.status).toBe(201);
    expect(okSubmitRes.headers.get('Cache-Control')).toBe(
      NO_STORE_HEADERS['Cache-Control'],
    );
  });
});
