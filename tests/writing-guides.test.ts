import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppSession } from '@/lib/auth';
import {
  evaluateWritingGuideAccess,
  getViewerGuideScope,
  projectGuidesForHub,
} from '@/lib/writing/guides-access';
import {
  countWordsFromSegments,
  filterWritingGuides,
  getWritingGuideBySlug,
  WRITING_GUIDES,
} from '@/lib/writing/guides-catalog';

const mockListEnrollmentsForUser = vi.fn();
const mockListClassesForUser = vi.fn();

vi.mock('@/lib/classes/enrollments', () => ({
  listEnrollmentsForUser: (userId: string) =>
    mockListEnrollmentsForUser(userId),
}));

vi.mock('@/lib/classes/queries', () => ({
  listClassesForUser: (viewer: { id: string; role: 'teacher' | 'admin' }) =>
    mockListClassesForUser(viewer),
}));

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

describe('Writing Guides catalog & structural frames', () => {
  it('contains all 5 public handbooks plus 1 class-gated guide with unique slugs', () => {
    const publicSlugs = WRITING_GUIDES.filter((g) => g.isPublic).map(
      (g) => g.slug,
    );
    expect(publicSlugs).toEqual([
      'vstep-writing',
      'academic-writing-handbook',
      'sentences-and-paragraphs',
      'nine-paragraph-types',
      'essays-step-by-step',
    ]);

    const classSlugs = WRITING_GUIDES.filter((g) => !g.isPublic).map(
      (g) => g.slug,
    );
    expect(classSlugs).toEqual(['ck1-ch-exam-writing-clinic']);

    const allSlugs = WRITING_GUIDES.map((g) => g.slug);
    expect(new Set(allSlugs).size).toBe(WRITING_GUIDES.length);
  });

  it('includes the 8-slot paragraph frame, 9 paragraph types, 6 essay types, VSTEP email frame, and clause-annotated models', () => {
    const paragraphGuide = getWritingGuideBySlug('sentences-and-paragraphs');
    const eightSlotFrame = paragraphGuide?.steps
      .flatMap((s) => s.frames ?? [])
      .find((f) => f.id === 'eight-slot-paragraph-grid');
    expect(eightSlotFrame?.items).toHaveLength(8);

    const nineTypesGuide = getWritingGuideBySlug('nine-paragraph-types');
    const nineTypesFrame = nineTypesGuide?.steps
      .flatMap((s) => s.frames ?? [])
      .find((f) => f.id === 'nine-paragraph-types-grid');
    expect(nineTypesFrame?.items).toHaveLength(9);

    const essayGuide = getWritingGuideBySlug('essays-step-by-step');
    const sixEssaysFrame = essayGuide?.steps
      .flatMap((s) => s.frames ?? [])
      .find((f) => f.id === 'six-essay-types-grid');
    expect(sixEssaysFrame?.items).toHaveLength(6);

    const vstepGuide = getWritingGuideBySlug('vstep-writing');
    const vstepEmailStep = vstepGuide?.steps.find(
      (s) => s.id === 'vstep-task1-email-frame',
    );
    const vstepEmailFrame = vstepEmailStep?.frames?.find(
      (f) => f.id === 'vstep-task1-email-structure',
    );
    expect(vstepEmailFrame?.items.length).toBeGreaterThanOrEqual(5);

    const vstepEmailModel = vstepEmailStep?.models?.find(
      (m) => m.id === 'vstep-task1-model-email',
    );
    expect(vstepEmailModel).toBeDefined();
    expect(vstepEmailModel!.wordCount).toBeGreaterThanOrEqual(120);

    const vstepTask2Step = vstepGuide?.steps.find(
      (s) => s.id === 'vstep-task2-strategy',
    );
    expect(vstepTask2Step?.models?.some((m) => m.id === 'vstep-task2-model-body')).toBe(true);

    const eightSlotModel = paragraphGuide?.steps
      .flatMap((s) => s.models ?? [])
      .find((m) => m.id === 'eight-slot-model-paragraph');
    expect(eightSlotModel).toBeDefined();
    expect(eightSlotModel!.wordCount).toBeGreaterThanOrEqual(130);
    const slotNotes = eightSlotModel!.segments
      .map((seg) => seg.noteEn ?? '')
      .join(' ');
    for (const slot of ['Slot 1', 'Slot 2', 'Slot 3', 'Slot 4', 'Slot 5', 'Slot 6', 'Slot 7', 'Slot 8']) {
      expect(slotNotes).toContain(slot);
    }

    for (const guide of WRITING_GUIDES) {
      const models = guide.steps.flatMap((s) => s.models ?? []);
      expect(models.length).toBeGreaterThan(0);
      for (const model of models) {
        expect(model.wordCount).toBe(countWordsFromSegments(model.segments));
        const roles = new Set(
          model.segments.map((seg) => seg.role).filter(Boolean),
        );
        expect(roles.has('topic_sentence')).toBe(true);
        expect(roles.has('supporting_idea')).toBe(true);
        expect(roles.has('example')).toBe(true);
        expect(roles.has('complex_clause')).toBe(true);
        expect(roles.has('linking_device')).toBe(true);
      }
    }
  });

  it('resolves slugs case-insensitively and filters guides by category, publicOnly, and bilingual query', () => {
    expect(getWritingGuideBySlug('  VSTEP-WRITING ')?.slug).toBe(
      'vstep-writing',
    );
    expect(getWritingGuideBySlug('missing-slug')).toBeNull();

    const essayOnly = filterWritingGuides(WRITING_GUIDES, {
      category: 'essay',
    });
    expect(essayOnly.map((g) => g.slug)).toEqual(['essays-step-by-step']);

    const publicVstep = filterWritingGuides(WRITING_GUIDES, {
      category: 'vstep',
      publicOnly: true,
    });
    expect(publicVstep.map((g) => g.slug)).toEqual(['vstep-writing']);

    const searchEightSlot = filterWritingGuides(WRITING_GUIDES, {
      query: '8-slot',
    });
    expect(searchEightSlot.map((g) => g.slug)).toEqual([
      'sentences-and-paragraphs',
    ]);
  });
});

describe('Writing Guides server-side access control & projection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enforces guest, student, teacher, and admin access rules for public vs class-gated guides', () => {
    const publicGuide = getWritingGuideBySlug('vstep-writing')!;
    const classGuide = getWritingGuideBySlug('ck1-ch-exam-writing-clinic')!;

    // Guest can read public guides, blocked from class-gated guides as unauthenticated
    expect(evaluateWritingGuideAccess({ role: 'guest' }, publicGuide)).toEqual({
      allowed: true,
    });
    expect(evaluateWritingGuideAccess({ role: 'guest' }, classGuide)).toEqual({
      allowed: false,
      reason: 'unauthenticated',
    });

    // Student without matching enrollment is blocked with class_required
    expect(
      evaluateWritingGuideAccess(
        { role: 'student', enrolledCourseSlugs: ['life-pre'] },
        classGuide,
      ),
    ).toEqual({ allowed: false, reason: 'class_required' });

    // Student enrolled in ck1 or ch is allowed
    expect(
      evaluateWritingGuideAccess(
        { role: 'student', enrolledCourseSlugs: ['CK1'] },
        classGuide,
      ),
    ).toEqual({ allowed: true });

    // Teacher assigned to a non-matching course is blocked; matching course is allowed
    expect(
      evaluateWritingGuideAccess(
        { role: 'teacher', assignedCourseSlugs: ['ielts'] },
        classGuide,
      ),
    ).toEqual({ allowed: false, reason: 'class_required' });
    expect(
      evaluateWritingGuideAccess(
        { role: 'teacher', assignedCourseSlugs: ['ch'] },
        classGuide,
      ),
    ).toEqual({ allowed: true });

    // Student matching by requiredClassCodes (including archived class read continuity)
    expect(
      evaluateWritingGuideAccess(
        { role: 'student', enrolledClassCodes: ['CK1-51'] },
        { isPublic: false, requiredClassCodes: ['ck1-51'] },
      ),
    ).toEqual({ allowed: true });

    // Admin bypasses class gating; misconfigured private guide without requirements fails closed for non-admin
    expect(evaluateWritingGuideAccess({ role: 'admin' }, classGuide)).toEqual({
      allowed: true,
    });
    expect(
      evaluateWritingGuideAccess(
        { role: 'student', enrolledCourseSlugs: ['ck1'] },
        { isPublic: false },
      ),
    ).toEqual({ allowed: false, reason: 'class_required' });
  });

  it('derives viewer scope from active enrollments or teacher assignments and strips steps from hub summaries', async () => {
    expect(await getViewerGuideScope(null)).toEqual({ role: 'guest' });
    expect(await getViewerGuideScope(makeSession('admin'))).toEqual({
      role: 'admin',
    });

    mockListEnrollmentsForUser.mockResolvedValueOnce([
      {
        courseSlug: 'ck1',
        classCode: 'CK1-51',
        classIsActive: false,
        status: 'active',
      },
      {
        courseSlug: 'ielts',
        classCode: 'IELTS-01',
        classIsActive: true,
        status: 'dropped',
      },
    ]);
    const studentScope = await getViewerGuideScope(makeSession('student'));
    expect(studentScope).toEqual({
      role: 'student',
      enrolledCourseSlugs: ['ck1'],
      enrolledClassCodes: ['CK1-51'],
    });

    mockListClassesForUser.mockResolvedValueOnce({ status: 'error' });
    const failingTeacherScope = await getViewerGuideScope(makeSession('teacher'));
    expect(failingTeacherScope).toEqual({
      role: 'teacher',
      assignedCourseSlugs: [],
      assignedClassCodes: [],
    });

    const guestHub = projectGuidesForHub(WRITING_GUIDES, { role: 'guest' });
    const guestPrivate = guestHub.find(
      (item) => item.slug === 'ck1-ch-exam-writing-clinic',
    );
    expect(guestPrivate?.locked).toBe(true);
    expect(guestPrivate?.lockReason).toBe('unauthenticated');
    expect('steps' in (guestPrivate as unknown as Record<string, unknown>)).toBe(
      false,
    );

    const enrolledHub = projectGuidesForHub(WRITING_GUIDES, studentScope);
    const unlockedPrivate = enrolledHub.find(
      (item) => item.slug === 'ck1-ch-exam-writing-clinic',
    );
    expect(unlockedPrivate?.locked).toBe(false);
    expect(unlockedPrivate?.lockReason).toBeNull();
  });
});
