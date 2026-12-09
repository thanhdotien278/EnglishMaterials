import { normalizeRole, type UserRole } from '@/lib/navigation';

export type CourseSlug =
  | 'ck1'
  | 'ch'
  | 'life-pre'
  | 'ielts'
  | 'writing'
  | 'speaking';

export type ResourceType =
  | 'handbook'
  | 'lesson'
  | 'review-test'
  | 'mock-test'
  | 'guide'
  | 'practice'
  | 'speaking'
  | 'library';

export interface CourseRecord {
  id: string;
  slug: CourseSlug;
  titleVi: string;
  titleEn: string;
  level: string;
  isPublic: boolean;
  sortOrder: number;
}

export type CourseResourceLockReason = 'unauthenticated' | 'class_required';

export interface CourseHubResource {
  id: string;
  courseSlug: CourseSlug;
  type: ResourceType;
  title: string;
  description: string;
  unit: string | null;
  isPublic: boolean;
  locked: boolean;
  lockReason?: CourseResourceLockReason | null;
  externalUrl: string | null;
}

export interface CourseResourceFilter {
  courseSlug?: CourseSlug | 'all';
  type?: ResourceType | 'all';
  query?: string;
  publicOnly?: boolean;
}

export const COURSE_SLUGS: readonly CourseSlug[] = [
  'ck1',
  'ch',
  'life-pre',
  'ielts',
  'writing',
  'speaking',
];

export const RESOURCE_TYPES: readonly ResourceType[] = [
  'handbook',
  'lesson',
  'review-test',
  'mock-test',
  'guide',
  'practice',
  'speaking',
  'library',
];

export const CANONICAL_COURSES: readonly CourseRecord[] = [
  {
    id: 'course-ck1',
    slug: 'ck1',
    titleVi: 'CK1 · Tiếng Anh B1 (Sau đại học)',
    titleEn: 'CK1 · English B1 (Postgraduate)',
    level: 'B1',
    isPublic: false,
    sortOrder: 1,
  },
  {
    id: 'course-ch',
    slug: 'ch',
    titleVi: 'CH / CK2 · Tiếng Anh B2 (Cao học)',
    titleEn: "CH / CK2 · English B2 (Master's)",
    level: 'B2',
    isPublic: false,
    sortOrder: 2,
  },
  {
    id: 'course-life-pre',
    slug: 'life-pre',
    titleVi: 'Life Pre-Intermediate (K84 / ĐH / Dược)',
    titleEn: 'Life Pre-Intermediate (Undergraduate)',
    level: 'A2–B1',
    isPublic: false,
    sortOrder: 3,
  },
  {
    id: 'course-ielts',
    slug: 'ielts',
    titleVi: 'IELTS & Kho tài liệu nâng cao',
    titleEn: 'IELTS & Advanced Resource Library',
    level: 'B2–C2',
    isPublic: true,
    sortOrder: 4,
  },
  {
    id: 'course-writing',
    slug: 'writing',
    titleVi: 'Writing Studio & Hướng dẫn viết',
    titleEn: 'Writing Studio & Academic Guides',
    level: 'B1–C1',
    isPublic: true,
    sortOrder: 5,
  },
  {
    id: 'course-speaking',
    slug: 'speaking',
    titleVi: 'Speaking Bank & Thi Nói',
    titleEn: 'Speaking Bank & Oral Tests',
    level: 'A2–B2',
    isPublic: false,
    sortOrder: 6,
  },
];

export const COURSE_DESCRIPTIONS: Record<
  CourseSlug,
  { vi: string; en: string }
> = {
  ck1: {
    vi: 'Chương trình B1 Objective PET định hướng VSTEP: sổ tay mở và bài giảng, kiểm tra, thi thử theo lớp.',
    en: 'B1 Objective PET programme oriented toward VSTEP: open handbook plus class-gated units and tests.',
  },
  ch: {
    vi: 'Chương trình B2 Objective First cho Cao học: sổ tay mở cùng học liệu Unit, Review Test và Mock Test.',
    en: "B2 Objective First Master's track: open handbook with class-gated units, review tests, and mock exams.",
  },
  'life-pre': {
    vi: 'Giáo trình Life Pre-Intermediate cho K84 / Đại học / Dược: bài học theo đơn vị, ôn tập và thi thử HP1–HP4.',
    en: 'Life Pre-Intermediate track for undergraduate cohorts: interactive unit lessons, checks, and term practice.',
  },
  ielts: {
    vi: 'Kho tài liệu IELTS mở công khai (Reading, Listening, Writing, Speaking) và bài giảng Keynote C1.',
    en: 'Open IELTS resource library across 4 skills alongside Keynote C1 academic lessons.',
  },
  writing: {
    vi: 'Bộ cẩm nang lý thuyết viết học thuật & VSTEP mở công khai cùng 5 phòng luyện viết bấm giờ theo lớp.',
    en: 'Open academic and VSTEP writing guides paired with 5 class-gated timed writing practice modules.',
  },
  speaking: {
    vi: 'Ngân hàng luyện nói SDH (Part 1–3) và bộ đề thi nói 4 học phần Life Pre-Intermediate theo lớp.',
    en: 'Class-gated SDH Speaking Practice Bank (Parts 1–3) and 4-term Life Pre-Intermediate oral exams.',
  },
};

const COURSE_SLUG_SET = new Set<string>(COURSE_SLUGS);
const RESOURCE_TYPE_SET = new Set<string>(RESOURCE_TYPES);

export function isValidCourseSlug(value: unknown): value is CourseSlug {
  return typeof value === 'string' && COURSE_SLUG_SET.has(value);
}

export function isValidResourceType(value: unknown): value is ResourceType {
  return typeof value === 'string' && RESOURCE_TYPE_SET.has(value);
}

export function filterCourseResources(
  resources: readonly CourseHubResource[],
  filters: CourseResourceFilter,
  courses: readonly CourseRecord[] = CANONICAL_COURSES,
): CourseHubResource[] {
  const courseSlug =
    filters.courseSlug && filters.courseSlug !== 'all'
      ? filters.courseSlug
      : null;
  const type = filters.type && filters.type !== 'all' ? filters.type : null;
  const publicOnly = Boolean(filters.publicOnly);
  const normalizedQuery = (filters.query ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
  const tokens = normalizedQuery ? normalizedQuery.split(' ') : [];

  const courseMap = new Map<CourseSlug, CourseRecord>();
  for (const course of courses) {
    courseMap.set(course.slug, course);
  }

  return resources.filter((resource) => {
    if (courseSlug && resource.courseSlug !== courseSlug) {
      return false;
    }
    if (type && resource.type !== type) {
      return false;
    }
    if (publicOnly && !resource.isPublic) {
      return false;
    }
    if (tokens.length === 0) {
      return true;
    }

    const course = courseMap.get(resource.courseSlug);
    const haystack = [
      resource.title,
      resource.description,
      resource.unit,
      resource.courseSlug,
      resource.type,
      course?.level,
      course?.titleVi,
      course?.titleEn,
    ]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .toLowerCase();

    return tokens.every((token) => haystack.includes(token));
  });
}

const RELATED_COURSE_SLUGS: Readonly<
  Record<CourseSlug, readonly CourseSlug[]>
> = {
  ck1: ['ck1', 'writing', 'speaking'],
  ch: ['ch', 'writing', 'speaking'],
  'life-pre': ['life-pre', 'writing', 'speaking'],
  ielts: ['ielts', 'writing'],
  writing: ['writing'],
  speaking: ['speaking'],
};

/**
 * Returns the distinct course slugs whose private resources are unlocked for the viewer.
 */
export function getUnlockedCourseSlugs(
  resources: readonly CourseHubResource[],
  viewerRole: UserRole,
): CourseSlug[] {
  if (normalizeRole(viewerRole) === 'admin') {
    return [...new Set(resources.map((item) => item.courseSlug))];
  }

  return [
    ...new Set(
      resources
        .filter((item) => !item.isPublic && !item.locked)
        .map((item) => item.courseSlug),
    ),
  ];
}

/**
 * Derives unlocked course slugs purely from enrolled course slugs without
 * importing legacy resource catalogs or URLs into client components.
 */
export function deriveUnlockedCourseSlugsFromEnrolled(
  enrolledCourseSlugs: Iterable<string>,
): CourseSlug[] {
  const unlocked = new Set<CourseSlug>();
  for (const raw of enrolledCourseSlugs) {
    const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    if (isValidCourseSlug(normalized)) {
      for (const slug of RELATED_COURSE_SLUGS[normalized]) {
        unlocked.add(slug);
      }
    }
  }
  return [...unlocked];
}
