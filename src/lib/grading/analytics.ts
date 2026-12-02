import {
  RUBRIC_ERROR_COLORS,
  type AssignmentStatus,
  type GraderType,
  type SubmissionStatus,
} from '@/db/schema/lms';
import {
  roundScore,
  type CriterionScore,
  type InlineAnnotation,
  type RubricCriterion,
  type RubricErrorCode,
  type RubricErrorColor,
} from '@/lib/grading/rubric';
import { STANDARD_ERROR_CODES } from '@/lib/grading/rubrics-catalog';
import type { Locale } from '@/lib/i18n/messages';

export interface ReportClassOption {
  id: string;
  code: string;
  name: string;
  term: string;
  courseTitleVi: string;
  courseTitleEn: string;
  isActive: boolean;
}

export interface ReportAssignmentOption {
  id: string;
  classId: string;
  title: string;
  moduleType: string;
  status: AssignmentStatus;
  allowRevision: boolean;
  maxAttempts: number;
  rubricId: string;
  rubricCode: string;
  rubricTitle: string;
  rubricMaxScore: number;
  updatedAt: string;
}

export interface ReportRubricDetail {
  id: string;
  code: string;
  title: string;
  maxScore: number;
  criteria: RubricCriterion[];
  errorCodes: RubricErrorCode[];
}

export interface ReportEnrollmentInput {
  studentId: string;
  studentName: string;
  studentUsername: string | null;
  studentCode: string | null;
}

export interface ReportSubmissionInput {
  submissionId: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  studentUsername: string | null;
  studentCode: string | null;
  attemptNo: number;
  status: SubmissionStatus;
  wordCount: number;
  isFlagged: boolean;
  submittedAt: string | null;
}

export interface ReportGradeInput {
  submissionId: string;
  graderType: GraderType;
  totalScore: number;
  maxScore: number;
  criteriaScores: CriterionScore[];
  inlineAnnotations: InlineAnnotation[];
  isReleased: boolean;
  releasedAt: string | null;
}

export interface ScoreDistributionBucket {
  key: string;
  label: string;
  minScore: number;
  maxScore: number;
  count: number;
  percentage: number;
}

export interface CriterionAverageItem {
  key: string;
  label: string;
  labelVi: string;
  max: number;
  averageScore: number;
  averagePercent: number;
  gradedCount: number;
}

export interface FirstAttemptLeaderboardItem {
  rank: number;
  submissionId: string;
  studentId: string;
  studentCode: string | null;
  studentName: string;
  totalScore: number;
  maxScore: number;
  isReleased: boolean;
  graderType: GraderType;
  submittedAt: string | null;
  attemptCount: number;
  latestScore: number | null;
}

export interface CommonMistakeExample {
  quote: string;
  comment: string;
  suggestion: string;
  submissionId: string;
  studentCode: string | null;
}

export interface CommonMistakeItem {
  errorCode: string;
  label: string;
  labelVi: string;
  description: string;
  descriptionVi: string;
  color: RubricErrorColor;
  count: number;
  affectedStudentCount: number;
  sharePercent: number;
  examples: CommonMistakeExample[];
}

export interface GradeSheetRow {
  studentId: string;
  studentCode: string | null;
  studentName: string;
  classCode: string;
  assignmentTitle: string;
  criteriaScores: CriterionScore[];
  totalScore: number | null;
  maxScore: number;
  attemptCount: number;
  latestStatus: SubmissionStatus | 'not_submitted';
  isReleased: boolean;
  latestSubmissionId: string | null;
}

export interface ReportSummaryMetrics {
  enrolledCount: number;
  enrolledSubmittedCount: number;
  totalSubmittedStudents: number;
  nonEnrolledSubmitterCount: number;
  completionRate: number;
  totalSubmissions: number;
  gradedStudentCount: number;
  releasedStudentCount: number;
  gradedSubmissionCount: number;
  averageScore: number | null;
  highestScore: number | null;
  lowestScore: number | null;
  maxScore: number;
  totalAnnotations: number;
  firstAttemptGradedCount: number;
  firstAttemptPendingCount: number;
}

export interface ClassAssignmentReport {
  classInfo: ReportClassOption;
  assignment: ReportAssignmentOption;
  rubric: ReportRubricDetail;
  summary: ReportSummaryMetrics;
  scoreDistribution: ScoreDistributionBucket[];
  criterionAverages: CriterionAverageItem[];
  firstAttemptLeaderboard: FirstAttemptLeaderboardItem[];
  commonMistakes: CommonMistakeItem[];
  gradeSheet: GradeSheetRow[];
}

export interface TeacherReportsPayload {
  classes: ReportClassOption[];
  selectedClassId: string | null;
  assignments: ReportAssignmentOption[];
  selectedAssignmentId: string | null;
  report: ClassAssignmentReport | null;
}

export type ClientClassAssignmentReport = Omit<
  ClassAssignmentReport,
  'gradeSheet'
>;

export interface ClientTeacherReportsPayload {
  classes: ReportClassOption[];
  selectedClassId: string | null;
  assignments: ReportAssignmentOption[];
  selectedAssignmentId: string | null;
  report: ClientClassAssignmentReport | null;
}

/**
 * Strips server-only gradeSheet rows before sending report JSON to the browser.
 */
export function toClientTeacherReportsPayload(
  payload: TeacherReportsPayload,
): ClientTeacherReportsPayload {
  if (!payload.report) {
    return {
      classes: payload.classes,
      selectedClassId: payload.selectedClassId,
      assignments: payload.assignments,
      selectedAssignmentId: payload.selectedAssignmentId,
      report: null,
    };
  }

  const { gradeSheet: _gradeSheet, ...clientReport } = payload.report;
  return {
    classes: payload.classes,
    selectedClassId: payload.selectedClassId,
    assignments: payload.assignments,
    selectedAssignmentId: payload.selectedAssignmentId,
    report: clientReport,
  };
}

const DISTRIBUTION_BANDS: ReadonlyArray<{
  key: string;
  minRatio: number;
  maxRatio: number;
  tenScaleLabel: string;
}> = [
  { key: 'below_50', minRatio: 0, maxRatio: 0.5, tenScaleLabel: '< 5' },
  { key: '50_65', minRatio: 0.5, maxRatio: 0.65, tenScaleLabel: '5 – 6.49' },
  { key: '65_80', minRatio: 0.65, maxRatio: 0.8, tenScaleLabel: '6.5 – 7.99' },
  { key: '80_90', minRatio: 0.8, maxRatio: 0.9, tenScaleLabel: '8 – 8.99' },
  { key: '90_100', minRatio: 0.9, maxRatio: 1, tenScaleLabel: '9 – 10' },
];

const FALLBACK_ERROR_COLOR: RubricErrorColor = 'violet';
const VALID_ERROR_COLORS = new Set<string>(RUBRIC_ERROR_COLORS);

const MAX_QUOTE_CHARS = 140;
const MAX_COMMENT_CHARS = 220;
const MAX_SUGGESTION_CHARS = 160;

function truncateSnippet(value: string, maxChars: number): string {
  if (value.length <= maxChars) {
    return value;
  }
  return `${value.slice(0, maxChars - 1).trimEnd()}…`;
}

function normalizeErrorColor(color: unknown): RubricErrorColor {
  return typeof color === 'string' && VALID_ERROR_COLORS.has(color)
    ? (color as RubricErrorColor)
    : FALLBACK_ERROR_COLOR;
}

function compareNaturalNullable(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  const cleanA = a?.trim() || null;
  const cleanB = b?.trim() || null;
  if (cleanA && cleanB) {
    return cleanA.localeCompare(cleanB, 'vi', {
      numeric: true,
      sensitivity: 'base',
    });
  }
  if (cleanA) {
    return -1;
  }
  if (cleanB) {
    return 1;
  }
  return 0;
}

function toTimestampMs(iso: string | null | undefined): number {
  if (!iso) {
    return Number.POSITIVE_INFINITY;
  }
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
}

/**
 * Selects the single authoritative grade record per submission.
 * Priority matches queue-queries: released grade first, then teacher grade over AI grade.
 */
export function selectEffectiveReportGrade(
  rows: readonly ReportGradeInput[],
): Map<string, ReportGradeInput> {
  const map = new Map<string, ReportGradeInput>();

  for (const row of rows) {
    if (
      !Number.isFinite(row.totalScore) ||
      !Number.isFinite(row.maxScore) ||
      row.maxScore <= 0
    ) {
      continue;
    }

    const existing = map.get(row.submissionId);
    if (!existing) {
      map.set(row.submissionId, row);
      continue;
    }

    const rowPriority =
      (row.isReleased ? 4 : 0) + (row.graderType === 'teacher' ? 2 : 1);
    const existingPriority =
      (existing.isReleased ? 4 : 0) +
      (existing.graderType === 'teacher' ? 2 : 1);

    if (rowPriority > existingPriority) {
      map.set(row.submissionId, row);
    }
  }

  return map;
}

/**
 * Groups scores into 5 rubric-scaled distribution buckets.
 */
export function buildScoreDistribution(
  scores: readonly number[],
  maxScore: number,
): ScoreDistributionBucket[] {
  const safeMax = Number.isFinite(maxScore) && maxScore > 0 ? maxScore : 10;
  const isTenScale = Math.abs(safeMax - 10) < 0.001;

  const buckets: ScoreDistributionBucket[] = DISTRIBUTION_BANDS.map(
    (band, index) => {
      const minScore = roundScore(band.minRatio * safeMax, 2);
      const maxBandScore = roundScore(band.maxRatio * safeMax, 2);
      const isFirst = index === 0;
      const isLast = index === DISTRIBUTION_BANDS.length - 1;
      const label = isTenScale
        ? band.tenScaleLabel
        : isFirst
          ? `< ${maxBandScore}`
          : isLast
            ? `${minScore} – ${maxBandScore}`
            : `${minScore} – <${maxBandScore}`;

      return {
        key: band.key,
        label,
        minScore,
        maxScore: maxBandScore,
        count: 0,
        percentage: 0,
      };
    },
  );

  const validScores = scores.filter((score) => Number.isFinite(score));
  const total = validScores.length;

  for (const rawScore of validScores) {
    const clamped = Math.min(Math.max(rawScore, 0), safeMax);
    let matchedIndex = buckets.length - 1;

    for (let index = 0; index < DISTRIBUTION_BANDS.length; index += 1) {
      const band = DISTRIBUTION_BANDS[index];
      const upperBound = roundScore(band.maxRatio * safeMax, 2);
      const isLast = index === DISTRIBUTION_BANDS.length - 1;
      if (isLast || clamped < upperBound) {
        matchedIndex = index;
        break;
      }
    }

    buckets[matchedIndex].count += 1;
  }

  if (total > 0) {
    for (const bucket of buckets) {
      bucket.percentage = roundScore((bucket.count / total) * 100, 1);
    }
  }

  return buckets;
}

/**
 * Computes per-criterion average score and percentage across graded submissions.
 */
export function buildCriterionAverages(
  gradeList: readonly ReportGradeInput[],
  criteria: readonly RubricCriterion[],
): CriterionAverageItem[] {
  return criteria.map((criterion) => {
    let sum = 0;
    let gradedCount = 0;

    for (const grade of gradeList) {
      const matched = grade.criteriaScores.find(
        (item) => item.key === criterion.key,
      );
      if (matched && Number.isFinite(matched.score)) {
        sum += matched.score;
        gradedCount += 1;
      }
    }

    const averageScore =
      gradedCount > 0 ? roundScore(sum / gradedCount, 2) : 0;
    const averagePercent =
      gradedCount > 0 && criterion.max > 0
        ? roundScore((averageScore / criterion.max) * 100, 1)
        : 0;

    return {
      key: criterion.key,
      label: criterion.label,
      labelVi: criterion.labelVi,
      max: criterion.max,
      averageScore,
      averagePercent,
      gradedCount,
    };
  });
}

/**
 * Ranks students strictly by their graded first attempt (attempt_no = 1) using standard competition ranking (1, 2, 2, 4).
 */
export function buildFirstAttemptLeaderboard(
  submissions: readonly ReportSubmissionInput[],
  effectiveGradesBySubmission: ReadonlyMap<string, ReportGradeInput>,
): FirstAttemptLeaderboardItem[] {
  const nonDraftSubmissions = submissions.filter(
    (sub) => sub.status !== 'draft',
  );

  const attemptCountByStudent = new Map<string, number>();
  const latestGradedByStudent = new Map<
    string,
    { attemptNo: number; score: number }
  >();

  for (const sub of nonDraftSubmissions) {
    attemptCountByStudent.set(
      sub.studentId,
      (attemptCountByStudent.get(sub.studentId) ?? 0) + 1,
    );

    const grade = effectiveGradesBySubmission.get(sub.submissionId);
    if (!grade) {
      continue;
    }

    const currentLatest = latestGradedByStudent.get(sub.studentId);
    if (!currentLatest || sub.attemptNo > currentLatest.attemptNo) {
      latestGradedByStudent.set(sub.studentId, {
        attemptNo: sub.attemptNo,
        score: roundScore(grade.totalScore, 2),
      });
    }
  }

  const firstAttemptEntries = nonDraftSubmissions
    .filter((sub) => sub.attemptNo === 1)
    .flatMap((sub) => {
      const grade = effectiveGradesBySubmission.get(sub.submissionId);
      if (!grade) {
        return [];
      }

      const roundedScore = roundScore(grade.totalScore, 2);
      return [
        {
          submissionId: sub.submissionId,
          studentId: sub.studentId,
          studentCode: sub.studentCode,
          studentName: sub.studentName,
          totalScore: roundedScore,
          maxScore: roundScore(grade.maxScore, 2),
          isReleased: grade.isReleased,
          graderType: grade.graderType,
          submittedAt: sub.submittedAt,
          attemptCount: attemptCountByStudent.get(sub.studentId) ?? 1,
          latestScore:
            latestGradedByStudent.get(sub.studentId)?.score ?? roundedScore,
        },
      ];
    });

  firstAttemptEntries.sort((a, b) => {
    if (b.totalScore !== a.totalScore) {
      return b.totalScore - a.totalScore;
    }

    const timeA = toTimestampMs(a.submittedAt);
    const timeB = toTimestampMs(b.submittedAt);
    if (timeA !== timeB) {
      return timeA < timeB ? -1 : 1;
    }

    const codeDiff = compareNaturalNullable(a.studentCode, b.studentCode);
    if (codeDiff !== 0) {
      return codeDiff;
    }

    return a.studentName.localeCompare(b.studentName, 'vi', {
      sensitivity: 'base',
    });
  });

  let previousScore: number | null = null;
  let currentRank = 0;

  return firstAttemptEntries.map((entry, index) => {
    if (previousScore === null || entry.totalScore < previousScore) {
      currentRank = index + 1;
      previousScore = entry.totalScore;
    }

    return {
      rank: currentRank,
      ...entry,
    };
  });
}

/**
 * Aggregates inline annotation error codes across graded submissions into ranked Common Mistakes with deduplicated examples.
 */
export function aggregateCommonMistakes(
  submissions: readonly ReportSubmissionInput[],
  effectiveGradesBySubmission: ReadonlyMap<string, ReportGradeInput>,
  rubricErrorCodes: readonly RubricErrorCode[],
  maxExamples = 3,
): CommonMistakeItem[] {
  const errorCatalog = new Map<string, RubricErrorCode>();
  for (const item of STANDARD_ERROR_CODES) {
    errorCatalog.set(item.code.toUpperCase(), item);
  }
  for (const item of rubricErrorCodes) {
    if (typeof item?.code === 'string' && item.code.trim()) {
      errorCatalog.set(item.code.trim().toUpperCase(), {
        ...item,
        color: normalizeErrorColor(item.color),
      });
    }
  }

  interface MistakeExampleCandidate extends CommonMistakeExample {
    studentId: string;
  }

  interface MistakeBucket {
    errorCode: string;
    count: number;
    studentIds: Set<string>;
    exampleKeys: Set<string>;
    candidates: MistakeExampleCandidate[];
  }

  const buckets = new Map<string, MistakeBucket>();
  let totalAnnotations = 0;

  const orderedSubmissions = [...submissions]
    .filter((sub) => sub.status !== 'draft')
    .sort((a, b) => {
      const codeDiff = compareNaturalNullable(a.studentCode, b.studentCode);
      if (codeDiff !== 0) {
        return codeDiff;
      }
      return a.attemptNo - b.attemptNo;
    });

  for (const sub of orderedSubmissions) {
    const grade = effectiveGradesBySubmission.get(sub.submissionId);
    if (!grade || grade.inlineAnnotations.length === 0) {
      continue;
    }

    for (const annotation of grade.inlineAnnotations) {
      const normalizedCode =
        typeof annotation?.errorCode === 'string'
          ? annotation.errorCode.trim().toUpperCase()
          : '';
      if (!normalizedCode) {
        continue;
      }

      totalAnnotations += 1;

      let bucket = buckets.get(normalizedCode);
      if (!bucket) {
        bucket = {
          errorCode: normalizedCode,
          count: 0,
          studentIds: new Set<string>(),
          exampleKeys: new Set<string>(),
          candidates: [],
        };
        buckets.set(normalizedCode, bucket);
      }

      bucket.count += 1;
      bucket.studentIds.add(sub.studentId);

      const rawQuote =
        typeof annotation.quote === 'string' ? annotation.quote.trim() : '';
      const rawComment =
        typeof annotation.comment === 'string' ? annotation.comment.trim() : '';
      const rawSuggestion =
        typeof annotation.suggestion === 'string'
          ? annotation.suggestion.trim()
          : '';
      if (rawQuote) {
        const dedupeKey = `${rawQuote.toLowerCase()}::${rawSuggestion.toLowerCase()}`;
        if (!bucket.exampleKeys.has(dedupeKey)) {
          bucket.exampleKeys.add(dedupeKey);
          bucket.candidates.push({
            studentId: sub.studentId,
            quote: truncateSnippet(rawQuote, MAX_QUOTE_CHARS),
            comment: truncateSnippet(rawComment, MAX_COMMENT_CHARS),
            suggestion: truncateSnippet(rawSuggestion, MAX_SUGGESTION_CHARS),
            submissionId: sub.submissionId,
            studentCode: sub.studentCode,
          });
        }
      }
    }
  }

  const items: CommonMistakeItem[] = [];
  for (const bucket of buckets.values()) {
    const meta = errorCatalog.get(bucket.errorCode);
    const selectedExamples: CommonMistakeExample[] = [];
    const seenExampleStudents = new Set<string>();
    const usedCandidateIndices = new Set<number>();

    // Pass 1: diversify across distinct students before allowing repeats from one student.
    bucket.candidates.forEach((candidate, index) => {
      if (
        selectedExamples.length < maxExamples &&
        !seenExampleStudents.has(candidate.studentId)
      ) {
        seenExampleStudents.add(candidate.studentId);
        usedCandidateIndices.add(index);
        const { studentId: _studentId, ...example } = candidate;
        selectedExamples.push(example);
      }
    });

    // Pass 2: fill remaining slots if fewer than maxExamples distinct students exist.
    if (selectedExamples.length < maxExamples) {
      bucket.candidates.forEach((candidate, index) => {
        if (
          selectedExamples.length < maxExamples &&
          !usedCandidateIndices.has(index)
        ) {
          const { studentId: _studentId, ...example } = candidate;
          selectedExamples.push(example);
        }
      });
    }

    items.push({
      errorCode: bucket.errorCode,
      label: meta?.label ?? bucket.errorCode,
      labelVi: meta?.labelVi ?? bucket.errorCode,
      description: meta?.description ?? '',
      descriptionVi: meta?.descriptionVi ?? '',
      color: normalizeErrorColor(meta?.color),
      count: bucket.count,
      affectedStudentCount: bucket.studentIds.size,
      sharePercent:
        totalAnnotations > 0
          ? roundScore((bucket.count / totalAnnotations) * 100, 1)
          : 0,
      examples: selectedExamples,
    });
  }

  items.sort((a, b) => {
    if (b.count !== a.count) {
      return b.count - a.count;
    }
    if (b.affectedStudentCount !== a.affectedStudentCount) {
      return b.affectedStudentCount - a.affectedStudentCount;
    }
    return a.errorCode.localeCompare(b.errorCode);
  });

  return items;
}

/**
 * Builds the complete analytics report and student grade sheet for a class assignment.
 */
export function buildClassAssignmentReport(params: {
  classInfo: ReportClassOption;
  assignment: ReportAssignmentOption;
  rubric: ReportRubricDetail;
  enrollments: readonly ReportEnrollmentInput[];
  submissions: readonly ReportSubmissionInput[];
  grades: readonly ReportGradeInput[];
}): ClassAssignmentReport {
  const { classInfo, assignment, rubric, enrollments, submissions, grades } =
    params;

  const nonDraftSubmissions = submissions.filter(
    (sub) => sub.status !== 'draft',
  );
  const effectiveGradesBySubmission = selectEffectiveReportGrade(grades);

  const enrolledIds = new Set(enrollments.map((item) => item.studentId));
  const studentDirectory = new Map<
    string,
    { studentId: string; studentName: string; studentCode: string | null }
  >();

  for (const enrollment of enrollments) {
    studentDirectory.set(enrollment.studentId, {
      studentId: enrollment.studentId,
      studentName: enrollment.studentName,
      studentCode: enrollment.studentCode,
    });
  }

  const submissionsByStudent = new Map<string, ReportSubmissionInput[]>();
  const submittedStudentIds = new Set<string>();

  for (const sub of nonDraftSubmissions) {
    submittedStudentIds.add(sub.studentId);

    const existingDirectoryEntry = studentDirectory.get(sub.studentId);
    if (!existingDirectoryEntry) {
      studentDirectory.set(sub.studentId, {
        studentId: sub.studentId,
        studentName: sub.studentName,
        studentCode: sub.studentCode,
      });
    } else if (!existingDirectoryEntry.studentCode && sub.studentCode) {
      existingDirectoryEntry.studentCode = sub.studentCode;
    }

    const list = submissionsByStudent.get(sub.studentId) ?? [];
    list.push(sub);
    submissionsByStudent.set(sub.studentId, list);
  }

  const enrolledSubmittedCount = [...enrolledIds].filter((studentId) =>
    submittedStudentIds.has(studentId),
  ).length;
  const totalSubmittedStudents = submittedStudentIds.size;
  const nonEnrolledSubmitterCount =
    totalSubmittedStudents - enrolledSubmittedCount;
  const enrolledCount = enrolledIds.size;
  const completionRate =
    enrolledCount > 0
      ? Math.min(
          100,
          roundScore((enrolledSubmittedCount / enrolledCount) * 100, 1),
        )
      : 0;

  const latestGradedByStudent: ReportGradeInput[] = [];
  const allGradedSubmissions: ReportGradeInput[] = [];

  for (const sub of nonDraftSubmissions) {
    const grade = effectiveGradesBySubmission.get(sub.submissionId);
    if (grade) {
      allGradedSubmissions.push(grade);
    }
  }

  const gradeSheet: GradeSheetRow[] = [];
  let releasedStudentCount = 0;

  for (const student of studentDirectory.values()) {
    const studentSubs = [...(submissionsByStudent.get(student.studentId) ?? [])]
      .sort((a, b) => a.attemptNo - b.attemptNo);

    const latestSub = studentSubs[studentSubs.length - 1] ?? null;

    let latestGradedSub: ReportSubmissionInput | null = null;
    let latestGrade: ReportGradeInput | null = null;

    for (let i = studentSubs.length - 1; i >= 0; i -= 1) {
      const candidate = studentSubs[i];
      const candidateGrade = effectiveGradesBySubmission.get(
        candidate.submissionId,
      );
      if (candidateGrade) {
        latestGradedSub = candidate;
        latestGrade = candidateGrade;
        break;
      }
    }

    if (latestGrade) {
      latestGradedByStudent.push(latestGrade);
    }

    const isReleased = Boolean(latestGrade?.isReleased);
    if (isReleased) {
      releasedStudentCount += 1;
    }

    gradeSheet.push({
      studentId: student.studentId,
      studentCode: student.studentCode,
      studentName: student.studentName,
      classCode: classInfo.code,
      assignmentTitle: assignment.title,
      criteriaScores: latestGrade ? latestGrade.criteriaScores : [],
      totalScore: latestGrade ? roundScore(latestGrade.totalScore, 2) : null,
      maxScore: latestGrade ? roundScore(latestGrade.maxScore, 2) : rubric.maxScore,
      attemptCount: studentSubs.length,
      latestStatus: latestSub ? latestSub.status : 'not_submitted',
      isReleased,
      latestSubmissionId: latestGradedSub?.submissionId ?? latestSub?.submissionId ?? null,
    });
  }

  gradeSheet.sort((a, b) => {
    const codeDiff = compareNaturalNullable(a.studentCode, b.studentCode);
    if (codeDiff !== 0) {
      return codeDiff;
    }
    return a.studentName.localeCompare(b.studentName, 'vi', {
      sensitivity: 'base',
    });
  });

  const latestScores = latestGradedByStudent.map((g) =>
    roundScore(g.totalScore, 2),
  );
  const gradedStudentCount = latestScores.length;
  const averageScore =
    gradedStudentCount > 0
      ? roundScore(
          latestScores.reduce((sum, score) => sum + score, 0) /
            gradedStudentCount,
          2,
        )
      : null;
  const highestScore =
    gradedStudentCount > 0 ? Math.max(...latestScores) : null;
  const lowestScore =
    gradedStudentCount > 0 ? Math.min(...latestScores) : null;

  const firstAttemptSubs = nonDraftSubmissions.filter(
    (sub) => sub.attemptNo === 1,
  );
  const firstAttemptGradedCount = firstAttemptSubs.filter((sub) =>
    effectiveGradesBySubmission.has(sub.submissionId),
  ).length;
  const firstAttemptPendingCount =
    firstAttemptSubs.length - firstAttemptGradedCount;

  const commonMistakes = aggregateCommonMistakes(
    nonDraftSubmissions,
    effectiveGradesBySubmission,
    rubric.errorCodes,
  );
  const totalAnnotations = commonMistakes.reduce(
    (sum, item) => sum + item.count,
    0,
  );

  return {
    classInfo,
    assignment,
    rubric,
    summary: {
      enrolledCount,
      enrolledSubmittedCount,
      totalSubmittedStudents,
      nonEnrolledSubmitterCount,
      completionRate,
      totalSubmissions: nonDraftSubmissions.length,
      gradedStudentCount,
      releasedStudentCount,
      gradedSubmissionCount: allGradedSubmissions.length,
      averageScore,
      highestScore,
      lowestScore,
      maxScore: rubric.maxScore,
      totalAnnotations,
      firstAttemptGradedCount,
      firstAttemptPendingCount,
    },
    scoreDistribution: buildScoreDistribution(latestScores, rubric.maxScore),
    criterionAverages: buildCriterionAverages(
      latestGradedByStudent,
      rubric.criteria,
    ),
    firstAttemptLeaderboard: buildFirstAttemptLeaderboard(
      nonDraftSubmissions,
      effectiveGradesBySubmission,
    ),
    commonMistakes,
    gradeSheet,
  };
}

/**
 * Escapes a single CSV cell per RFC 4180 while neutralizing spreadsheet formula prefixes on strings.
 */
export function escapeCsvCell(
  value: string | number | null | undefined,
): string {
  if (value === null || value === undefined) {
    return '';
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return '';
    }
    return String(roundScore(value, 2));
  }

  const raw = String(value);
  const neutralized = /^(?:[=+\-@\t\r\n]| +[=+\-@])/.test(raw)
    ? `'${raw}`
    : raw;

  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }

  return neutralized;
}

function getCsvReleaseStatusLabel(
  row: GradeSheetRow,
  locale: Locale,
): string {
  if (row.attemptCount === 0 || row.latestStatus === 'not_submitted') {
    return locale === 'en' ? 'Not Submitted' : 'Chưa nộp';
  }
  if (row.isReleased) {
    return locale === 'en' ? 'Released' : 'Đã công bố';
  }
  return locale === 'en' ? 'Not Released' : 'Chưa công bố';
}

/**
 * Generates a UTF-8 BOM CSV spreadsheet for a class assignment report.
 */
export function generateReportCsv(
  report: ClassAssignmentReport,
  locale: Locale = 'vi',
): string {
  const criteriaHeaders = report.rubric.criteria.map((criterion) =>
    locale === 'en'
      ? `${criterion.label} (/${criterion.max})`
      : `${criterion.labelVi} (/${criterion.max})`,
  );

  const headers =
    locale === 'en'
      ? [
          'Student Code',
          'Full Name',
          'Class',
          ...criteriaHeaders,
          `Total Score (/${report.rubric.maxScore})`,
          'Attempts',
          'Release Status',
        ]
      : [
          'Mã HV',
          'Họ tên',
          'Lớp',
          ...criteriaHeaders,
          `Tổng điểm (/${report.rubric.maxScore})`,
          'Số lần nộp',
          'Trạng thái công bố',
        ];

  const lines: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const row of report.gradeSheet) {
    const scoreByKey = new Map(
      row.criteriaScores.map((item) => [item.key, item.score]),
    );
    const criterionCells = report.rubric.criteria.map((criterion) => {
      const value = scoreByKey.get(criterion.key);
      return value !== undefined ? value : '';
    });

    const cells: Array<string | number | null> = [
      row.studentCode ?? '',
      row.studentName,
      row.classCode,
      ...criterionCells,
      row.totalScore !== null ? row.totalScore : '',
      row.attemptCount,
      getCsvReleaseStatusLabel(row, locale),
    ];

    lines.push(cells.map(escapeCsvCell).join(','));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

function slugifyAsciiFilenamePart(value: string, fallback: string): string {
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized.slice(0, 48) || fallback;
}

/**
 * Builds an ASCII-safe Content-Disposition CSV filename.
 */
export function buildReportCsvFilename(
  classCode: string,
  assignmentTitle: string,
  now: Date = new Date(),
): string {
  const classSlug = slugifyAsciiFilenamePart(classCode, 'class');
  const assignmentSlug = slugifyAsciiFilenamePart(
    assignmentTitle,
    'assignment',
  );
  const safeNow = Number.isNaN(now.getTime()) ? new Date() : now;
  const datePart = safeNow.toISOString().slice(0, 10);
  return `bao-cao-${classSlug}-${assignmentSlug}-${datePart}.csv`;
}
