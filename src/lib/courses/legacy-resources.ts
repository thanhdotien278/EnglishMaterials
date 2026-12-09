import { projectClientLessonUrl } from '@/lib/lessons/validation';
import { normalizeRole, type UserRole } from '@/lib/navigation';
import {
  getUnlockedCourseSlugs,
  type CourseHubResource,
  type CourseResourceLockReason,
  type CourseSlug,
  type ResourceType,
} from './catalog';

export { getUnlockedCourseSlugs };

export const INTERNAL_RESOURCE_URL_BY_ID: Readonly<Record<string, string>> = {
  'vstep-writing': '/writing/guides/vstep-writing',
  'academic-writing-handbook': '/writing/guides/academic-writing-handbook',
  'academic-writing-step-by-step': '/writing/guides/sentences-and-paragraphs',
  'academic-writing-paragraph-types': '/writing/guides/nine-paragraph-types',
  'academic-writing-essay-step-by-step': '/writing/guides/essays-step-by-step',
  'writing-practice-vstep-t1': '/writing/practice/practice-vstep-task1',
  'writing-practice-sentence': '/writing/practice/practice-sentence',
  'writing-practice-paragraph': '/writing/practice/practice-paragraph',
  'writing-practice-essay': '/writing/practice/practice-essay',
  'writing-practice-life-dh': '/writing/practice/practice-life-pre-hp',
};

export interface CourseResourceDefinition {
  id: string;
  courseSlug: CourseSlug;
  type: ResourceType;
  legacySlug: string;
  title: string;
  description: string;
  unit?: string;
  isPublic: boolean;
  allowedCourseSlugs?: readonly CourseSlug[];
}

export const DEFAULT_LEGACY_BASE_URL = 'https://resources.example.com';

export function getLegacyBaseUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  return (
    env.NEXT_PUBLIC_LEGACY_BASE_URL?.trim() || DEFAULT_LEGACY_BASE_URL
  ).replace(/\/+$/, '');
}

export const LEGACY_BASE_URL = getLegacyBaseUrl();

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
  {
    id: 'ck1-u4-review',
    courseSlug: 'ck1',
    type: 'review-test',
    legacySlug: 'B1-Unit-4-lets-go-out-check-the-previous-lesson-1',
    title: "Let's Go Out B1 · Check the previous lesson · Unit 4",
    description:
      'Diagnostic review quiz covering Unit 4 leisure vocabulary, invitations, and grammar.',
    unit: "Unit 4 · Let's Go Out",
    isPublic: false,
  },
  {
    id: 'ck1-u5-lesson',
    courseSlug: 'ck1',
    type: 'lesson',
    legacySlug: 'B1-Unit-5-wheels-and-wings-en',
    title: 'Unit 5 · Wheels and Wings',
    description:
      'Transport and travel lexis, comparatives, and integrated VSTEP B1 skill practice.',
    unit: 'Unit 5 · Wheels and Wings',
    isPublic: false,
  },
  {
    id: 'ck1-u6-lesson',
    courseSlug: 'ck1',
    type: 'lesson',
    legacySlug: 'B1-Unit-6-what-did-you-do-at-school-today-en',
    title: 'Unit 6 · What Did You Do at School Today?',
    description:
      'Education vocabulary, past tenses, reading comprehension, and guided speaking/writing tasks.',
    unit: 'Unit 6 · School Days',
    isPublic: false,
  },
  {
    id: 'ck1-u7-lesson',
    courseSlug: 'ck1',
    type: 'lesson',
    legacySlug: 'B1-Unit-7-around-town-en',
    title: 'Unit 7 · Around Town',
    description:
      'Places in town, directions, prepositions, and interactive B1 classroom drills.',
    unit: 'Unit 7 · Around Town',
    isPublic: false,
  },
  {
    id: 'ck1-midterm-mock',
    courseSlug: 'ck1',
    type: 'mock-test',
    legacySlug: 'level-B1-Midterm-Test',
    title: 'B1 Midterm Mock Test',
    description:
      'Full 4-skill VSTEP B1 midterm mock examination consolidating Units 1–4.',
    unit: 'Midterm Test · B1',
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
    id: 'ch-u2-review',
    courseSlug: 'ch',
    type: 'review-test',
    legacySlug: 'B2-Unit-2-the-virtual-world-check-the-previous-lesson-1',
    title: 'The Virtual World B2 · Check the previous lesson · Unit 2',
    description:
      'Timed review check covering Unit 2 technology vocabulary, modal verbs, and reading.',
    unit: 'Unit 2 · The Virtual World',
    isPublic: false,
  },
  {
    id: 'ch-u2-mock',
    courseSlug: 'ch',
    type: 'mock-test',
    legacySlug: 'B2-Unit-2-the-virtual-world-mock-test',
    title: 'Unit 2 Mock Test · The Virtual World',
    description: 'Full VSTEP B2 4-skill mock paper for The Virtual World unit.',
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
  {
    id: 'ch-u4-lesson',
    courseSlug: 'ch',
    type: 'lesson',
    legacySlug: 'B2-Unit-4-endangered-en',
    title: 'Endangered B2',
    description:
      'Objective First Unit 4: environment and wildlife lexis, relative clauses, and B2 writing tasks.',
    unit: 'Unit 4 · Endangered',
    isPublic: false,
  },
  {
    id: 'ch-u5-lesson',
    courseSlug: 'ch',
    type: 'lesson',
    legacySlug: 'B2-Unit-5-mixed-emotions-en',
    title: 'Mixed Emotions B2',
    description:
      'Objective First Unit 5: feelings vocabulary, conditionals, and structured speaking/writing practice.',
    unit: 'Unit 5 · Mixed Emotions',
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
    id: 'life-u1cd-lesson',
    courseSlug: 'life-pre',
    type: 'lesson',
    legacySlug: 'life-pre-u1cd-nature-health-en',
    title: 'Unit 1c–1d · Nature is good for you & At the doctor’s',
    description:
      'Nature and health vocabulary, medical dialogues, and guided listening/speaking drills.',
    unit: 'Unit 1 · Health',
    isPublic: false,
  },
  {
    id: 'life-u2ab-lesson',
    courseSlug: 'life-pre',
    type: 'lesson',
    legacySlug: 'life-pre-u2ab-crazy-competitions-winning-losing-en',
    title: 'Unit 2a–2b · Crazy competitions! & Winning and losing',
    description:
      'Sport and competition lexis, verb patterns, and interactive reading practice.',
    unit: 'Unit 2 · Competitions',
    isPublic: false,
  },
  {
    id: 'life-u2cd-lesson',
    courseSlug: 'life-pre',
    type: 'lesson',
    legacySlug: 'life-pre-u2cd-bolivian-wrestlers-joining-a-group-en',
    title: 'Unit 2c–2d · Bolivian wrestlers & Joining a group',
    description:
      'Reading comprehension on Bolivian wrestlers and functional language for joining clubs.',
    unit: 'Unit 2 · Competitions',
    isPublic: false,
  },
  {
    id: 'life-u2ef-lesson',
    courseSlug: 'life-pre',
    type: 'lesson',
    legacySlug: 'life-pre-u2ef-advertising-members-mongolian-horse-racing-en',
    title: 'Unit 2e–2f · Advertising for members & Mongolian horse racing',
    description:
      'Writing club adverts, video comprehension, and Unit 2 consolidation tasks.',
    unit: 'Unit 2 · Competitions',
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
    id: 'life-u10cd-lesson',
    courseSlug: 'life-pre',
    type: 'lesson',
    legacySlug: 'life-pre-u10cd-stuff-websites-en',
    title: 'Unit 10c–10d · Stuff & Website design',
    description:
      'Consumer products vocabulary, passive review, and website usability discussion tasks.',
    unit: 'Unit 10 · Design',
    isPublic: false,
  },
  {
    id: 'life-u11ab-lesson',
    courseSlug: 'life-pre',
    type: 'lesson',
    legacySlug: 'life-pre-u11ab-gaming-messages-en',
    title: 'Unit 11a–11b · History & Gaming messages',
    description:
      'Historical discovery vocabulary, used to / past simple, and classroom practice.',
    unit: 'Unit 11 · History',
    isPublic: false,
  },
  {
    id: 'life-u11ab-review',
    courseSlug: 'life-pre',
    type: 'review-test',
    legacySlug: 'life-pre-u11ab-checking-the-previous-lesson',
    title: 'Unit 11a–11b · Check the previous lesson',
    description:
      'Review quiz checking vocabulary and grammar from Units 11a–11b.',
    unit: 'Unit 11 · History',
    isPublic: false,
  },
  {
    id: 'life-u11cd-lesson',
    courseSlug: 'life-pre',
    type: 'lesson',
    legacySlug: 'life-pre-u11cd-stealing-history-machu-picchu-en',
    title: 'Unit 11c–11d · Stealing history & A journey to Machu Picchu',
    description:
      'Reported speech, heritage reading comprehension, and interactive speaking drills.',
    unit: 'Unit 11 · History',
    isPublic: false,
  },
  {
    id: 'life-u11cd-review',
    courseSlug: 'life-pre',
    type: 'review-test',
    legacySlug: 'life-pre-u11cd-checking-the-previous-lesson',
    title: 'Unit 11c–11d · Check the previous lesson',
    description:
      'Diagnostic check covering Units 11c–11d reading, vocabulary, and grammar.',
    unit: 'Unit 11 · History',
    isPublic: false,
  },
  {
    id: 'life-u11ef-lesson',
    courseSlug: 'life-pre',
    type: 'lesson',
    legacySlug: 'life-pre-u11ef-greatest-mountaineer-golden-record-en',
    title: 'Unit 11e–11f · The greatest mountaineer & The Golden Record',
    description:
      'Biography writing, listening/video tasks, and Unit 11 review.',
    unit: 'Unit 11 · History',
    isPublic: false,
  },
  {
    id: 'life-u12ab-lesson',
    courseSlug: 'life-pre',
    type: 'lesson',
    legacySlug: 'life-pre-u12ab-what-if-nature-cubic-foot-en',
    title: 'Unit 12a–12b · What if…? & Nature in one cubic foot',
    description:
      'Extreme weather vocabulary, second conditional, and ecology reading practice.',
    unit: 'Unit 12 · Nature',
    isPublic: false,
  },
  {
    id: 'life-u12cd-lesson',
    courseSlug: 'life-pre',
    type: 'lesson',
    legacySlug: 'life-pre-u12cd-living-with-chimpanzees-discussing-issues-en',
    title: 'Unit 12c–12d · Living with chimpanzees & Discussing issues',
    description:
      'Wildlife conservation reading and structured functional language for finding solutions.',
    unit: 'Unit 12 · Nature',
    isPublic: false,
  },
  {
    id: 'life-u12ef-lesson',
    courseSlug: 'life-pre',
    type: 'lesson',
    legacySlug: 'life-pre-u12ef-eden-project-cambodia-animal-rescue-en',
    title: 'Unit 12e–12f · The Eden Project & Cambodia animal rescue',
    description:
      'Press release writing, video analysis, and Unit 12 consolidation.',
    unit: 'Unit 12 · Nature',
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
  {
    id: 'life-hp4-listening',
    courseSlug: 'life-pre',
    type: 'mock-test',
    legacySlug: 'life-pre-HP4-endterm-listening-1',
    title: 'HP4 End-of-term Listening Test 1 · Units 10–12',
    description:
      'Timed listening assessment aligned with Term 4 (Units 10–12) syllabus.',
    unit: 'HP4 · Units 10–12',
    isPublic: false,
  },
  {
    id: 'life-hp4-mock-2',
    courseSlug: 'life-pre',
    type: 'mock-test',
    legacySlug: 'life-preinter-practice-test-2-HP4',
    title: 'HP4 Practice Test 2 · 4 skills · Units 7–12',
    description:
      'Second integrated 4-skill Term 4 mock examination covering Units 7–12.',
    unit: 'HP4 · Units 7–12',
    isPublic: false,
  },
  {
    id: 'life-hp4-mock-3',
    courseSlug: 'life-pre',
    type: 'mock-test',
    legacySlug: 'life-preinter-practice-test-3-HP4',
    title: 'HP4 Practice Test 3 · 4 skills · Units 7–12',
    description:
      'Third integrated 4-skill Term 4 mock examination covering Units 7–12.',
    unit: 'HP4 · Units 7–12',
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

  // Writing Studio timed practice portals (class-gated, shared across related courses)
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
    allowedCourseSlugs: ['writing', 'ck1', 'ch'],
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
    allowedCourseSlugs: ['writing', 'ck1', 'ch', 'life-pre', 'ielts'],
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
    allowedCourseSlugs: ['writing', 'ck1', 'ch', 'life-pre', 'ielts'],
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
    allowedCourseSlugs: ['writing', 'ck1', 'ch', 'ielts'],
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
    allowedCourseSlugs: ['writing', 'life-pre'],
  },

  // Speaking Bank (class-gated, shared across related courses)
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
    allowedCourseSlugs: ['speaking', 'ck1', 'ch'],
  },
  {
    id: 'speaking-ck1-b1-bank',
    courseSlug: 'speaking',
    type: 'speaking',
    legacySlug: 'CK1-speaking-practice-bank-level-B1',
    title: 'CK1 Speaking Practice Bank · Level B1',
    description:
      'VSTEP B1 speaking bank tailored for CK1 cohorts with topic frames and follow-up questions.',
    unit: 'CK1 (Level B1)',
    isPublic: false,
    allowedCourseSlugs: ['speaking', 'ck1'],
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
    allowedCourseSlugs: ['speaking', 'life-pre'],
  },
];

export interface CourseHubViewerScope {
  role: UserRole;
  accessibleCourseSlugs?: Iterable<string>;
}

export function buildLegacyResourceUrl(
  legacySlug: string,
  baseUrl: string = getLegacyBaseUrl(),
): string {
  const clean = legacySlug.trim().replace(/^\/+|\/+$/g, '');
  const normalizedBase = baseUrl.trim().replace(/\/+$/, '');
  return `${normalizedBase}/${clean}/`;
}

function toNormalizedCourseSet(
  values: Iterable<string> | undefined,
): Set<string> {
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

/**
 * Strips private external URLs when viewer lacks authentication or enrolled/assigned class access.
 * Shared cross-course resources (`allowedCourseSlugs`) unlock when any matching course is accessible.
 */
export function projectResourcesForViewer(
  resources: readonly CourseResourceDefinition[],
  viewer: boolean | CourseHubViewerScope,
): CourseHubResource[] {
  const scope: CourseHubViewerScope =
    typeof viewer === 'boolean' ? { role: viewer ? 'admin' : 'guest' } : viewer;
  const role = normalizeRole(scope.role);
  const accessible = toNormalizedCourseSet(scope.accessibleCourseSlugs);

  return resources.map((resource) => {
    let canOpen = false;
    let lockReason: CourseResourceLockReason | null = null;

    if (resource.isPublic || role === 'admin') {
      canOpen = true;
    } else if (role === 'guest') {
      canOpen = false;
      lockReason = 'unauthenticated';
    } else {
      const targets = resource.allowedCourseSlugs ?? [resource.courseSlug];
      canOpen = targets.some((slug) => accessible.has(slug.toLowerCase()));
      lockReason = canOpen ? null : 'class_required';
    }

    return {
      id: resource.id,
      courseSlug: resource.courseSlug,
      type: resource.type,
      title: resource.title,
      description: resource.description,
      unit: resource.unit ?? null,
      isPublic: resource.isPublic,
      locked: !canOpen,
      lockReason,
      externalUrl: canOpen
        ? projectClientLessonUrl(
            resource.id,
            buildLegacyResourceUrl(resource.legacySlug),
          )
        : null,
    };
  });
}

export function findLegacyResourceById(
  id: string,
): CourseResourceDefinition | null {
  return LEGACY_RESOURCES.find((resource) => resource.id === id) ?? null;
}
