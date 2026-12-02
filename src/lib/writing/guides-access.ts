import type { AppSession } from '@/lib/auth';
import { listEnrollmentsForUser } from '@/lib/classes/enrollments';
import { listClassesForUser } from '@/lib/classes/queries';
import { normalizeRole, type UserRole } from '@/lib/navigation';
import type {
  WritingGuideDefinition,
  WritingGuideSummary,
} from './guides-types';

export interface WritingGuideViewerScope {
  role: UserRole;
  enrolledCourseSlugs?: Iterable<string>;
  enrolledClassCodes?: Iterable<string>;
  assignedCourseSlugs?: Iterable<string>;
  assignedClassCodes?: Iterable<string>;
}

export type GuideAccessDecision =
  | { allowed: true }
  | { allowed: false; reason: 'unauthenticated' | 'class_required' };

function toNormalizedSet(values: Iterable<string> | undefined): Set<string> {
  const set = new Set<string>();
  if (!values) {
    return set;
  }
  for (const value of values) {
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized) {
        set.add(normalized);
      }
    }
  }
  return set;
}

function hasIntersection(
  targets: readonly string[] | undefined,
  owned: Set<string>,
): boolean {
  if (!targets || targets.length === 0 || owned.size === 0) {
    return false;
  }
  return targets.some((target) => {
    const normalized = target.trim().toLowerCase();
    return Boolean(normalized) && owned.has(normalized);
  });
}

/**
 * Evaluates whether a viewer can open a writing guide.
 * - `isPublic = true`: allowed for everyone (including guests).
 * - `isPublic = false`: requires an authenticated session matching required courses/classes (or `admin`).
 *   Always fails closed when requirements are omitted or viewer scope is empty.
 */
export function evaluateWritingGuideAccess(
  viewer: WritingGuideViewerScope,
  guide: Pick<
    WritingGuideDefinition,
    'isPublic' | 'requiredCourseSlugs' | 'requiredClassCodes'
  >,
): GuideAccessDecision {
  if (guide.isPublic) {
    return { allowed: true };
  }

  const role = normalizeRole(viewer.role);
  if (role === 'guest') {
    return { allowed: false, reason: 'unauthenticated' };
  }

  if (role === 'admin') {
    return { allowed: true };
  }

  if (role === 'teacher') {
    const assignedCourses = toNormalizedSet(viewer.assignedCourseSlugs);
    const assignedClasses = toNormalizedSet(viewer.assignedClassCodes);
    const allowed =
      hasIntersection(guide.requiredCourseSlugs, assignedCourses) ||
      hasIntersection(guide.requiredClassCodes, assignedClasses);
    return allowed
      ? { allowed: true }
      : { allowed: false, reason: 'class_required' };
  }

  const enrolledCourses = toNormalizedSet(viewer.enrolledCourseSlugs);
  const enrolledClasses = toNormalizedSet(viewer.enrolledClassCodes);
  const allowed =
    hasIntersection(guide.requiredCourseSlugs, enrolledCourses) ||
    hasIntersection(guide.requiredClassCodes, enrolledClasses);

  return allowed
    ? { allowed: true }
    : { allowed: false, reason: 'class_required' };
}

/**
 * Resolves the server-side class/course scope for the current session.
 * Never trusts client inputs; fails closed on DB errors.
 * Archived classes (`isActive = false`) remain readable for active enrollments and assigned teachers,
 * matching `isStudentEnrolledInClassInDb` and `listClassesForUser` across the portal.
 */
export async function getViewerGuideScope(
  session: AppSession | null,
): Promise<WritingGuideViewerScope> {
  if (!session) {
    return { role: 'guest' };
  }

  const role = normalizeRole(session.user.role);
  if (role === 'guest') {
    return { role: 'guest' };
  }
  if (role === 'admin') {
    return { role: 'admin' };
  }

  if (role === 'teacher') {
    const result = await listClassesForUser({
      id: session.user.id,
      role: 'teacher',
    });
    if (result.status !== 'ok') {
      return {
        role: 'teacher',
        assignedCourseSlugs: [],
        assignedClassCodes: [],
      };
    }

    return {
      role: 'teacher',
      assignedCourseSlugs: result.classes.map((item) => item.courseSlug),
      assignedClassCodes: result.classes.map((item) => item.code),
    };
  }

  const enrollments = await listEnrollmentsForUser(session.user.id);
  const active = enrollments.filter((item) => item.status === 'active');

  return {
    role: 'student',
    enrolledCourseSlugs: active.map((item) => item.courseSlug),
    enrolledClassCodes: active.map((item) => item.classCode),
  };
}

/**
 * Projects guide summaries for `/writing/guides` without leaking `steps` or `models`
 * of class-gated guides to unauthorized clients.
 */
export function projectGuidesForHub(
  guides: readonly WritingGuideDefinition[],
  viewerScope: WritingGuideViewerScope,
): WritingGuideSummary[] {
  return guides.map((guide) => {
    const decision = evaluateWritingGuideAccess(viewerScope, guide);
    const modelCount = guide.steps.reduce(
      (sum, step) => sum + (step.models?.length ?? 0),
      0,
    );

    return {
      slug: guide.slug,
      title: guide.title,
      subtitleVi: guide.subtitleVi,
      subtitleEn: guide.subtitleEn,
      descriptionVi: guide.descriptionVi,
      descriptionEn: guide.descriptionEn,
      level: guide.level,
      category: guide.category,
      estimatedMinutes: guide.estimatedMinutes,
      isPublic: guide.isPublic,
      requiredCourseSlugs: guide.requiredCourseSlugs ?? [],
      requiredClassCodes: guide.requiredClassCodes ?? [],
      highlightsVi: guide.highlightsVi,
      highlightsEn: guide.highlightsEn,
      stepCount: guide.steps.length,
      modelCount,
      locked: !decision.allowed,
      lockReason: decision.allowed ? null : decision.reason,
    };
  });
}
