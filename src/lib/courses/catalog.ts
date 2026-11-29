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

export interface CourseResourceDefinition {
  id: string;
  courseSlug: CourseSlug;
  type: ResourceType;
  legacySlug: string;
  title: string;
  description: string;
  unit?: string;
  isPublic: boolean;
}

export interface CourseHubResource {
  id: string;
  courseSlug: CourseSlug;
  type: ResourceType;
  title: string;
  description: string;
  unit: string | null;
  isPublic: boolean;
  locked: boolean;
  externalUrl: string | null;
}

export interface CourseResourceFilter {
  courseSlug?: CourseSlug | 'all';
  type?: ResourceType | 'all';
  query?: string;
  publicOnly?: boolean;
}

export const LEGACY_BASE_URL = (
  process.env.NEXT_PUBLIC_LEGACY_BASE_URL?.trim() ||
  'https://resources.example.com'
).replace(/\/+$/, '');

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

export const LEGACY_RESOURCES: readonly CourseResourceDefinition[] = [
  // Public handbooks, library, and writing guides
  {
    id: 'ck1-handbook',
    courseSlug: 'ck1',
    type: 'handbook',
    legacySlug: 'ck1-english-handbook',
    title: 'CK1 English Handbook',
    description:
      'Programme plan, coursebook overview, VSTEP B1 exam format, exit requirements, and grading guide.',
    unit: 'Handbook',
    isPublic: true,
  },
  {
    id: 'ch-handbook',
    courseSlug: 'ch',
    type: 'handbook',
    legacySlug: 'ch-english-handbook',
    title: 'CH English Handbook',
    description:
      'Programme plan, Objective First B2 syllabus, exam format, and postgraduate exit standards.',
    unit: 'Handbook',
    isPublic: true,
  },
  {
    id: 'ielts-library',
    courseSlug: 'ielts',
    type: 'library',
    legacySlug: 'kho-tai-lieu-ielts',
    title: 'IELTS Resource Library',
    description:
      'Curated repository of IELTS academic books, skill drills, mock papers, and reference folders.',
    unit: 'Resource Library',
    isPublic: true,
  },
  {
    id: 'vstep-writing',
    courseSlug: 'writing',
    type: 'guide',
    legacySlug: 'vstep-writing-en',
    title: 'VSTEP Writing B1–B2',
    description:
      'Complete guide to VSTEP Writing Task 1 (letters/emails) and Task 2 (essays) with Band descriptors.',
    unit: 'Writing Guide',
    isPublic: true,
  },
  {
    id: 'academic-writing-handbook',
    courseSlug: 'writing',
    type: 'guide',
    legacySlug: 'academic-writing-handbook',
    title: 'Academic Writing Handbook',
    description:
      'Core academic register, coherence devices, clause structures, and citation conventions.',
    unit: 'Writing Guide',
    isPublic: true,
  },
  {
    id: 'academic-writing-step-by-step',
    courseSlug: 'writing',
    type: 'guide',
    legacySlug: 'academic-writing-step-by-step-vi',
    title: 'Academic Writing · Sentences & Paragraphs',
    description:
      'Step-by-step guide from compound/complex sentences to unified 8-slot academic paragraphs.',
    unit: 'Writing Guide',
    isPublic: true,
  },
  {
    id: 'academic-writing-paragraph-types',
    courseSlug: 'writing',
    type: 'guide',
    legacySlug: 'academic-writing-paragraph-types',
    title: 'Paragraph Types · 9 Academic Paragraphs',
    description:
      'Structures, linking frames, and annotated models across 9 academic paragraph genres.',
    unit: 'Writing Guide',
    isPublic: true,
  },
  {
    id: 'academic-writing-essay-step-by-step',
    courseSlug: 'writing',
    type: 'guide',
    legacySlug: 'academic-writing-essay-step-by-step',
    title: 'Academic Writing · Essays Step by Step',
    description:
      'Guided essay construction across opinion, discussion, advantage-disadvantage, and problem-solution types.',
    unit: 'Writing Guide',
    isPublic: true,
  },

  // CK1 class-gated materials
  {
    id: 'ck1-u1-lesson',
    courseSlug: 'ck1',
    type: 'lesson',
    legacySlug: 'B1-Unit-1-sport-fitness-en',
    title: 'Sport & Fitness B2',
    description:
      '10 vocabulary groups, collocations, Speaking Parts 1–3, Writing Tasks 1–2, and interactive drills.',
    unit: 'Unit 1 · Sport & Fitness',
    isPublic: false,
  },
  {
    id: 'ck1-u1-review',
    courseSlug: 'ck1',
    type: 'review-test',
    legacySlug: 'sport-fitness-b2-test-1',
    title: 'Sport & Fitness B2 · Check the previous lesson · Unit 1',
    description:
      '46 multiple-choice questions in 20 minutes with instant scoring and class report.',
    unit: 'Unit 1 · Sport & Fitness',
    isPublic: false,
  },
  {
    id: 'ck1-u1-mock',
    courseSlug: 'ck1',
    type: 'mock-test',
    legacySlug: 'B1-Unit-1-sport-fitness-mock-test',
    title: 'Unit 1 Mock Test · Sport & Fitness',
    description:
      'VSTEP B1-format mock test covering Reading, Listening, Writing, and Speaking.',
    unit: 'Unit 1 · Sport & Fitness',
    isPublic: false,
  },
  {
    id: 'ck1-u2-lesson',
    courseSlug: 'ck1',
    type: 'lesson',
    legacySlug: 'B1-Unit-2-people-personality-en',
    title: 'Unit 2 · People & Personality',
    description:
      'Appearance and personality lexis, invitations, VSTEP reading/listening, and 17 practice tasks.',
    unit: 'Unit 2 · People & Personality',
    isPublic: false,
  },
  {
    id: 'ck1-u2-review',
    courseSlug: 'ck1',
    type: 'review-test',
    legacySlug: 'B1-Unit-2-people-personality-check-the-previous-lesson-1',
    title: 'People & Personality B1 · Check the previous lesson · Unit 2',
    description:
      '40 questions across 7 task types including gap-fill, notices, dialogue, and error spotting.',
    unit: 'Unit 2 · People & Personality',
    isPublic: false,
  },
  {
    id: 'ck1-u2-mock',
    courseSlug: 'ck1',
    type: 'mock-test',
    legacySlug: 'B1-Unit-2-people-personality-mock-test',
    title: 'Unit 2 Mock Test · People & Personality',
    description:
      'Full 4-skill VSTEP B1 mock exam aligned with Unit 2 topics and grammar.',
    unit: 'Unit 2 · People & Personality',
    isPublic: false,
  },
  {
    id: 'ck1-u3-lesson',
    courseSlug: 'ck1',
    type: 'lesson',
    legacySlug: 'B1-Unit-3-whats-your-job-en',
    title: "Unit 3 · What's Your Job?",
    description:
      'Career vocabulary, workplace communication, and integrated B1 listening and writing tasks.',
    unit: "Unit 3 · What's Your Job?",
    isPublic: false,
  },
  {
    id: 'ck1-u3-mock',
    courseSlug: 'ck1',
    type: 'mock-test',
    legacySlug: 'B1-Unit-3-whats-your-job-mock-test',
    title: "Unit 3 Mock Test · What's Your Job?",
    description:
      'Timed 4-skill VSTEP B1 practice test on jobs, professions, and work routines.',
    unit: "Unit 3 · What's Your Job?",
    isPublic: false,
  },
  {
    id: 'ck1-u4-lesson',
    courseSlug: 'ck1',
    type: 'lesson',
    legacySlug: 'B1-Unit-4-lets-go-out-en',
    title: "Unit 4 · Let's Go Out",
    description:
      'Leisure, entertainment, making arrangements, and structured speaking/writing practice.',
    unit: "Unit 4 · Let's Go Out",
    isPublic: false,
  },
  {
    id: 'ck1-u4-mock',
    courseSlug: 'ck1',
    type: 'mock-test',
    legacySlug: 'B1-Unit-4-lets-go-out-mock-test',
    title: "Unit 4 Mock Test · Let's Go Out",
    description:
      '4-skill VSTEP B1 mock examination covering Unit 4 vocabulary and functional language.',
    unit: "Unit 4 · Let's Go Out",
    isPublic: false,
  },

  // CH class-gated materials
  {
    id: 'ch-u1-lesson',
    courseSlug: 'ch',
    type: 'lesson',
    legacySlug: 'B2-Unit-1-fashion-matters-en',
    title: 'Fashion Matters B2',
    description:
      'Objective First Unit 1: topic vocabulary, collocations, reading strategies, and B2 writing frames.',
    unit: 'Unit 1 · Fashion Matters',
    isPublic: false,
  },
  {
    id: 'ch-u1-review',
    courseSlug: 'ch',
    type: 'review-test',
    legacySlug: 'B2-Unit-1-fashion-matters-check-the-previous-lesson-1',
    title: 'Fashion Matters B2 · Check the previous lesson · Unit 1',
    description:
      'Timed diagnostic review quiz checking Unit 1 vocabulary, grammar transformations, and reading.',
    unit: 'Unit 1 · Fashion Matters',
    isPublic: false,
  },
  {
    id: 'ch-u1-mock',
    courseSlug: 'ch',
    type: 'mock-test',
    legacySlug: 'B2-Unit-1-fashion-matters-mock-test',
    title: 'Unit 1 Mock Test · Fashion Matters',
    description:
      'VSTEP B2 4-skill mock test aligned with Objective First Unit 1.',
    unit: 'Unit 1 · Fashion Matters',
    isPublic: false,
  },
  {
    id: 'ch-u2-lesson',
    courseSlug: 'ch',
    type: 'lesson',
    legacySlug: 'B2-Unit-2-the-virtual-world-en',
    title: 'The Virtual World B2',
    description:
      'Technology, digital media, modal deductions, and B2 argumentative writing prompts.',
    unit: 'Unit 2 · The Virtual World',
    isPublic: false,
  },
  {
    id: 'ch-u2-mock',
    courseSlug: 'ch',
    type: 'mock-test',
    legacySlug: 'B2-Unit-2-the-virtual-world-mock-test',
    title: 'Unit 2 Mock Test · The Virtual World',
    description:
      'Full VSTEP B2 4-skill mock paper for The Virtual World unit.',
    unit: 'Unit 2 · The Virtual World',
    isPublic: false,
  },
  {
    id: 'ch-u3-lesson',
    courseSlug: 'ch',
    type: 'lesson',
    legacySlug: 'B2-Unit-3-going-places-en',
    title: 'Going Places B2',
    description:
      'Travel, transport, narrative tenses, and B2 speaking/writing consolidation.',
    unit: 'Unit 3 · Going Places',
    isPublic: false,
  },

  // Life Pre-Intermediate class-gated materials
  {
    id: 'life-u1ab-lesson',
    courseSlug: 'life-pre',
    type: 'lesson',
    legacySlug: 'life-pre-u1ab-sleep-long-life-en',
    title: 'Unit 1a–1b · How well do you sleep? & The secrets of long life',
    description:
      'Health habits, frequency expressions, reading comprehension, and guided classroom activities.',
    unit: 'Unit 1 · Health',
    isPublic: false,
  },
  {
    id: 'life-u2abcd-review',
    courseSlug: 'life-pre',
    type: 'review-test',
    legacySlug: 'life-pre-u2abcd-checking-the-previous-lesson',
    title: 'Unit 2a–2d · Check the previous lesson',
    description:
      'Review check covering competitions, verb forms, and vocabulary from Units 2a–2d.',
    unit: 'Unit 2 · Competitions',
    isPublic: false,
  },
  {
    id: 'life-u10ab-lesson',
    courseSlug: 'life-pre',
    type: 'lesson',
    legacySlug: 'life-pre-u10ab-logos-design-en',
    title: 'Unit 10a–10b · Logos & Product design',
    description:
      'Passive structures, design vocabulary, listening drills, and contextual speaking practice.',
    unit: 'Unit 10 · Design',
    isPublic: false,
  },
  {
    id: 'life-hp4-review',
    courseSlug: 'life-pre',
    type: 'review-test',
    legacySlug: 'life-pre-HP4-practice-test-1',
    title: 'HP4 Practice Test 1 · Units 10–12',
    description:
      'Term 4 grammar and vocabulary practice assessment covering Units 10–12.',
    unit: 'HP4 · Units 10–12',
    isPublic: false,
  },
  {
    id: 'life-hp4-mock',
    courseSlug: 'life-pre',
    type: 'mock-test',
    legacySlug: 'life-preinter-practice-test-1-HP4',
    title: 'HP4 Practice Test 1 · 4 skills · Units 10–12',
    description:
      'Integrated 4-skill Term 4 mock examination for Life Pre-Intermediate cohorts.',
    unit: 'HP4 · Units 10–12',
    isPublic: false,
  },

  // IELTS class-gated lesson
  {
    id: 'ielts-keynote-u1',
    courseSlug: 'ielts',
    type: 'lesson',
    legacySlug: 'keynote6_Unit_All_in_a_days_work_C1',
    title: "Keynote 6 · Unit 1: All in a Day's Work (C1)",
    description:
      'C1–C2 academic vocabulary, TED Talk listening analysis, and advanced discussion prompts.',
    unit: 'Keynote 6 · C1',
    isPublic: false,
  },

  // Writing Studio timed practice portals (class-gated)
  {
    id: 'writing-practice-vstep-t1',
    courseSlug: 'writing',
    type: 'practice',
    legacySlug: 'vstep-writing-task1-practice',
    title: 'VSTEP Writing Task 1 · Step-by-step practice',
    description:
      '7-step timed letter/email practice with automated pre-check and teacher review queue.',
    unit: 'Timed Practice',
    isPublic: false,
  },
  {
    id: 'writing-practice-sentence',
    courseSlug: 'writing',
    type: 'practice',
    legacySlug: 'writing-practice-sentence-upgrade',
    title: 'Writing Practice · Upgrade a Sentence in 4 Stages',
    description:
      'Guided 4-stage sentence expansion focusing on academic subordination and precision.',
    unit: 'Timed Practice',
    isPublic: false,
  },
  {
    id: 'writing-practice-paragraph',
    courseSlug: 'writing',
    type: 'practice',
    legacySlug: 'writing-practice-paragraph',
    title: 'Writing Practice · Paragraphs in 4 Timed Steps',
    description:
      '55-minute structured paragraph workshop with rubric scoring and rewrite feedback.',
    unit: 'Timed Practice',
    isPublic: false,
  },
  {
    id: 'writing-practice-essay',
    courseSlug: 'writing',
    type: 'practice',
    legacySlug: 'writing-practice-essay',
    title: 'Writing Practice · Essays in 4 Timed Steps',
    description:
      '85-minute full academic essay workflow covering planning, drafting, and revision.',
    unit: 'Timed Practice',
    isPublic: false,
  },
  {
    id: 'writing-practice-life-dh',
    courseSlug: 'writing',
    type: 'practice',
    legacySlug: 'writing-practice-paragraph-life-pre-DH',
    title: 'Writing Practice · Paragraphs from Speaking Topics',
    description:
      'Life Pre-Intermediate HP1–HP4 paragraph writing practice linked to oral exam prompts.',
    unit: 'Timed Practice',
    isPublic: false,
  },

  // Speaking Bank (class-gated)
  {
    id: 'speaking-sdh-bank',
    courseSlug: 'speaking',
    type: 'speaking',
    legacySlug: 'SDH-speaking-practice-bank',
    title: 'Speaking Practice Bank · Part 1 · 2 · 3',
    description:
      'Postgraduate VSTEP Speaking question bank with cue cards, sample frames, and follow-ups.',
    unit: 'Postgraduate (CK1 / CH)',
    isPublic: false,
  },
  {
    id: 'speaking-life-oral',
    courseSlug: 'speaking',
    type: 'speaking',
    legacySlug: 'life-preinter-oral-exam-4-terms',
    title: 'Oral Test · Part 1 + Terms 1–4 (HP1 – HP4)',
    description:
      'Complete oral examination cards and scoring prompts across all four undergraduate terms.',
    unit: 'Life Pre-Int (HP1–HP4)',
    isPublic: false,
  },
];

const COURSE_SLUG_SET = new Set<string>(COURSE_SLUGS);
const RESOURCE_TYPE_SET = new Set<string>(RESOURCE_TYPES);

export function isValidCourseSlug(value: unknown): value is CourseSlug {
  return typeof value === 'string' && COURSE_SLUG_SET.has(value);
}

export function isValidResourceType(value: unknown): value is ResourceType {
  return typeof value === 'string' && RESOURCE_TYPE_SET.has(value);
}

export function buildLegacyResourceUrl(legacySlug: string): string {
  const clean = legacySlug.trim().replace(/^\/+|\/+$/g, '');
  return `${LEGACY_BASE_URL}/${clean}/`;
}

/**
 * Strips private external URLs when viewer is unauthenticated so guests cannot read class-gated links.
 */
export function projectResourcesForViewer(
  resources: readonly CourseResourceDefinition[],
  isAuthenticated: boolean,
): CourseHubResource[] {
  return resources.map((resource) => {
    const canOpen = resource.isPublic || isAuthenticated;
    return {
      id: resource.id,
      courseSlug: resource.courseSlug,
      type: resource.type,
      title: resource.title,
      description: resource.description,
      unit: resource.unit ?? null,
      isPublic: resource.isPublic,
      locked: !canOpen,
      externalUrl: canOpen ? buildLegacyResourceUrl(resource.legacySlug) : null,
    };
  });
}

export function filterCourseResources(
  resources: readonly CourseHubResource[],
  filters: CourseResourceFilter,
): CourseHubResource[] {
  const courseSlug =
    filters.courseSlug && filters.courseSlug !== 'all'
      ? filters.courseSlug
      : null;
  const type = filters.type && filters.type !== 'all' ? filters.type : null;
  const publicOnly = Boolean(filters.publicOnly);
  const query = (filters.query ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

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
    if (!query) {
      return true;
    }
    const haystack = [
      resource.title,
      resource.description,
      resource.unit ?? '',
      resource.courseSlug,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });
}
