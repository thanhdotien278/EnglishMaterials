import type { CourseSlug } from '@/lib/courses/catalog';

export type ClauseRole =
  | 'topic_sentence'
  | 'supporting_idea'
  | 'example'
  | 'complex_clause'
  | 'linking_device';

export type WritingGuideCategory = 'vstep' | 'academic' | 'paragraph' | 'essay';

export interface ClauseSegment {
  id: string;
  text: string;
  role?: ClauseRole;
  noteVi?: string;
  noteEn?: string;
}

export interface GuideFrameItem {
  badge: string;
  label: string;
  labelVi?: string;
  formula: string;
  explanationVi: string;
  explanationEn: string;
  exampleEn: string;
}

export interface GuideStructureFrame {
  id: string;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
  items: readonly GuideFrameItem[];
}

export interface GuideAnnotatedModel {
  id: string;
  title: string;
  subtitleVi: string;
  subtitleEn: string;
  promptEn: string;
  wordCount: number;
  segments: readonly ClauseSegment[];
}

export interface GuideStep {
  id: string;
  order: number;
  titleVi: string;
  titleEn: string;
  summaryVi: string;
  summaryEn: string;
  keyPointsVi: readonly string[];
  keyPointsEn: readonly string[];
  frames?: readonly GuideStructureFrame[];
  models?: readonly GuideAnnotatedModel[];
}

export interface WritingGuideDefinition {
  slug: string;
  title: string;
  subtitleVi: string;
  subtitleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  level: string;
  category: WritingGuideCategory;
  estimatedMinutes: number;
  isPublic: boolean;
  requiredCourseSlugs?: readonly CourseSlug[];
  requiredClassCodes?: readonly string[];
  highlightsVi: readonly string[];
  highlightsEn: readonly string[];
  steps: readonly GuideStep[];
}

export type WritingGuideLockReason = 'unauthenticated' | 'class_required' | null;

export interface WritingGuideSummary {
  slug: string;
  title: string;
  subtitleVi: string;
  subtitleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  level: string;
  category: WritingGuideCategory;
  estimatedMinutes: number;
  isPublic: boolean;
  requiredCourseSlugs: readonly CourseSlug[];
  requiredClassCodes: readonly string[];
  highlightsVi: readonly string[];
  highlightsEn: readonly string[];
  stepCount: number;
  modelCount: number;
  locked: boolean;
  lockReason: WritingGuideLockReason;
}

export interface WritingGuideFilter {
  category?: WritingGuideCategory | 'all';
  publicOnly?: boolean;
  query?: string;
}

export const WRITING_GUIDE_CATEGORIES: readonly WritingGuideCategory[] = [
  'vstep',
  'academic',
  'paragraph',
  'essay',
];

export function countWordsFromSegments(
  segments: readonly ClauseSegment[],
): number {
  const joined = segments.map((segment) => segment.text).join('');
  const trimmed = joined.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function filterWritingGuides<
  T extends Pick<
    WritingGuideDefinition,
    | 'slug'
    | 'title'
    | 'subtitleVi'
    | 'subtitleEn'
    | 'descriptionVi'
    | 'descriptionEn'
    | 'level'
    | 'category'
    | 'isPublic'
    | 'highlightsVi'
    | 'highlightsEn'
  >,
>(guides: readonly T[], filters: WritingGuideFilter): T[] {
  const category =
    filters.category && filters.category !== 'all' ? filters.category : null;
  const publicOnly = Boolean(filters.publicOnly);
  const normalizedQuery = (filters.query ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
  const tokens = normalizedQuery ? normalizedQuery.split(' ') : [];

  return guides.filter((guide) => {
    if (category && guide.category !== category) {
      return false;
    }
    if (publicOnly && !guide.isPublic) {
      return false;
    }
    if (tokens.length === 0) {
      return true;
    }

    const haystack = [
      guide.slug,
      guide.title,
      guide.subtitleVi,
      guide.subtitleEn,
      guide.descriptionVi,
      guide.descriptionEn,
      guide.level,
      guide.category,
      ...guide.highlightsVi,
      ...guide.highlightsEn,
    ]
      .join(' ')
      .replace(/\s+/g, ' ')
      .toLowerCase();

    return tokens.every((token) => haystack.includes(token));
  });
}
