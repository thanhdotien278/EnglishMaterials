import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppSession } from '@/lib/auth';
import * as classQueries from '@/lib/classes/queries';
import {
  aggregateCommonMistakes,
  buildClassAssignmentReport,
  buildCriterionAverages,
  buildFirstAttemptLeaderboard,
  buildReportCsvFilename,
  buildScoreDistribution,
  escapeCsvCell,
  generateReportCsv,
  selectEffectiveReportGrade,
  type ReportAssignmentOption,
  type ReportClassOption,
  type ReportEnrollmentInput,
  type ReportGradeInput,
  type ReportRubricDetail,
  type ReportSubmissionInput,
} from '@/lib/grading/analytics';
import { getTeacherReportsData } from '@/lib/grading/reports-service';
import { getCanonicalRubricByCode } from '@/lib/grading/rubrics-catalog';

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockIsTeacherAssigned = vi.fn<
  (teacherId: string, classId: string) => Promise<boolean>
>();
const mockGetDb = vi.fn();

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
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

const PARAGRAPH_RUBRIC = getCanonicalRubricByCode('paragraph')!;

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

function makeSampleClass(
  overrides: Partial<classQueries.ClassItem> = {},
): classQueries.ClassItem {
  return {
    id: 'class-ck1-51',
    courseId: 'course-ck1',
    courseSlug: 'ck1',
    courseTitleVi: 'Tiếng Anh Cơ bản 1 (CK1)',
    courseTitleEn: 'General English 1 (CK1)',
    code: 'CK1-51',
    name: 'Tiếng Anh Cơ bản 1 - K51',
    joinCode: 'CK51-ABCD',
    term: 'HK1 2026-2027',
    aiDailyQuota: 5,
    isActive: true,
    createdAt: '2026-11-30T08:00:00.000Z',
    updatedAt: '2026-11-30T08:00:00.000Z',
    teachers: [],
    ...overrides,
  };
}

function makeReportClass(
  overrides: Partial<ReportClassOption> = {},
): ReportClassOption {
  return {
    id: 'class-ck1-51',
    code: 'CK1-51',
    name: 'Tiếng Anh Cơ bản 1 - K51',
    term: 'HK1 2026-2027',
    courseTitleVi: 'Tiếng Anh Cơ bản 1 (CK1)',
    courseTitleEn: 'General English 1 (CK1)',
    isActive: true,
    ...overrides,
  };
}

function makeReportAssignment(
  overrides: Partial<ReportAssignmentOption> = {},
): ReportAssignmentOption {
  return {
    id: 'assign-1',
    classId: 'class-ck1-51',
    title: 'Đoạn văn Tuần 4: Học tập suốt đời',
    moduleType: 'paragraph',
    status: 'open',
    allowRevision: true,
    maxAttempts: 2,
    rubricId: PARAGRAPH_RUBRIC.id,
    rubricCode: PARAGRAPH_RUBRIC.code,
    rubricTitle: PARAGRAPH_RUBRIC.title,
    rubricMaxScore: PARAGRAPH_RUBRIC.maxScore,
    updatedAt: '2026-12-01T09:00:00.000Z',
    ...overrides,
  };
}

function makeRubricDetail(): ReportRubricDetail {
  return {
    id: PARAGRAPH_RUBRIC.id,
    code: PARAGRAPH_RUBRIC.code,
    title: PARAGRAPH_RUBRIC.title,
    maxScore: PARAGRAPH_RUBRIC.maxScore,
    criteria: [...PARAGRAPH_RUBRIC.criteria],
    errorCodes: [...PARAGRAPH_RUBRIC.errorCodes],
  };
}

/**
 * Helper building a sequential Drizzle-compatible mock DB for getTeacherReportsData().
 */
function createSequentialSelectDb(selectResults: unknown[]) {
  let callIndex = 0;

  const makeBuilder = (result: unknown) => {
    const builder = {
      from: () => builder,
      innerJoin: () => builder,
      leftJoin: () => builder,
      where: () => builder,
      orderBy: () => builder,
      limit: () => Promise.resolve(result),
      then: (
        onFulfilled?: (value: unknown) => unknown,
        onRejected?: (reason: unknown) => unknown,
      ) => Promise.resolve(result).then(onFulfilled, onRejected),
    };
    return builder;
  };

  return {
    select: () => {
      const result =
        callIndex < selectResults.length ? selectResults[callIndex] : [];
      callIndex += 1;
      return makeBuilder(result);
    },
  };
}

describe('Analytics pure computations (Story 4.3)', () => {
  it('computes 5-band score distribution on 10-point and custom scales accurately', () => {
    const dist10 = buildScoreDistribution(
      [0, 4.99, 5.0, 6.45, 6.5, 7.95, 8.0, 8.95, 9.0, 10.0],
      10,
    );

    expect(dist10).toEqual([
      { key: 'below_50', label: '< 5', minScore: 0, maxScore: 5, count: 2, percentage: 20 },
      { key: '50_65', label: '5 – 6.49', minScore: 5, maxScore: 6.5, count: 2, percentage: 20 },
      { key: '65_80', label: '6.5 – 7.99', minScore: 6.5, maxScore: 8, count: 2, percentage: 20 },
      { key: '80_90', label: '8 – 8.99', minScore: 8, maxScore: 9, count: 2, percentage: 20 },
      { key: '90_100', label: '9 – 10', minScore: 9, maxScore: 10, count: 2, percentage: 20 },
    ]);

    const dist20 = buildScoreDistribution([8, 12, 19.5], 20);
    expect(dist20.map((b) => [b.label, b.count])).toEqual([
      ['< 10', 1],
      ['10 – <13', 1],
      ['13 – <16', 0],
      ['16 – <18', 0],
      ['18 – 20', 1],
    ]);

    const emptyDist = buildScoreDistribution([], 10);
    expect(emptyDist.every((b) => b.count === 0 && b.percentage === 0)).toBe(true);
  });

  it('selects authoritative grades (released > teacher > ai) and ranks first-attempt leaderboard strictly on attempt_no = 1 with competition ties', () => {
    const grades: ReportGradeInput[] = [
      {
        submissionId: 'sub-a-1',
        graderType: 'ai',
        totalScore: 5.5,
        maxScore: 10,
        criteriaScores: [],
        inlineAnnotations: [],
        isReleased: false,
        releasedAt: null,
      },
      {
        submissionId: 'sub-a-1',
        graderType: 'teacher',
        totalScore: 7.5,
        maxScore: 10,
        criteriaScores: [],
        inlineAnnotations: [],
        isReleased: false,
        releasedAt: null,
      },
      {
        submissionId: 'sub-a-2',
        graderType: 'teacher',
        totalScore: 9.5,
        maxScore: 10,
        criteriaScores: [],
        inlineAnnotations: [],
        isReleased: true,
        releasedAt: '2026-12-02T08:00:00.000Z',
      },
      {
        submissionId: 'sub-b-1',
        graderType: 'teacher',
        totalScore: 9.0,
        maxScore: 10,
        criteriaScores: [],
        inlineAnnotations: [],
        isReleased: true,
        releasedAt: '2026-12-02T07:00:00.000Z',
      },
      {
        submissionId: 'sub-c-1',
        graderType: 'teacher',
        totalScore: 7.5,
        maxScore: 10,
        criteriaScores: [],
        inlineAnnotations: [],
        isReleased: true,
        releasedAt: '2026-12-02T07:30:00.000Z',
      },
    ];

    const effective = selectEffectiveReportGrade(grades);
    expect(effective.get('sub-a-1')?.totalScore).toBe(7.5);

    const submissions: ReportSubmissionInput[] = [
      {
        submissionId: 'sub-a-1',
        assignmentId: 'assign-1',
        studentId: 'stu-a',
        studentName: 'Nguyễn Văn A',
        studentUsername: 'hv01',
        studentCode: 'HV01',
        attemptNo: 1,
        status: 'released',
        wordCount: 140,
        isFlagged: false,
        submittedAt: '2026-12-01T08:10:00.000Z',
      },
      {
        submissionId: 'sub-a-2',
        assignmentId: 'assign-1',
        studentId: 'stu-a',
        studentName: 'Nguyễn Văn A',
        studentUsername: 'hv01',
        studentCode: 'HV01',
        attemptNo: 2,
        status: 'released',
        wordCount: 155,
        isFlagged: false,
        submittedAt: '2026-12-01T10:00:00.000Z',
      },
      {
        submissionId: 'sub-b-1',
        assignmentId: 'assign-1',
        studentId: 'stu-b',
        studentName: 'Trần Thị B',
        studentUsername: 'hv02',
        studentCode: 'HV02',
        attemptNo: 1,
        status: 'released',
        wordCount: 160,
        isFlagged: false,
        submittedAt: '2026-12-01T08:00:00.000Z',
      },
      {
        submissionId: 'sub-c-1',
        assignmentId: 'assign-1',
        studentId: 'stu-c',
        studentName: 'Lê Hoàng C',
        studentUsername: 'hv03',
        studentCode: 'HV03',
        attemptNo: 1,
        status: 'released',
        wordCount: 135,
        isFlagged: false,
        submittedAt: '2026-12-01T08:05:00.000Z',
      },
      {
        submissionId: 'sub-d-1',
        assignmentId: 'assign-1',
        studentId: 'stu-d',
        studentName: 'Phạm D (chưa chấm)',
        studentUsername: 'hv04',
        studentCode: 'HV04',
        attemptNo: 1,
        status: 'submitted',
        wordCount: 130,
        isFlagged: false,
        submittedAt: '2026-12-01T08:15:00.000Z',
      },
    ];

    const leaderboard = buildFirstAttemptLeaderboard(submissions, effective);
    expect(leaderboard).toHaveLength(3);
    // stu-b (9.0) is #1; stu-c and stu-a tie at 7.5 (#2, #2) ordered by earlier submittedAt; Attempt 2 = 9.5 does NOT change stu-a's Attempt 1 rank
    expect(leaderboard.map((r) => [r.rank, r.studentCode, r.totalScore, r.attemptCount, r.latestScore])).toEqual([
      [1, 'HV02', 9, 1, 9],
      [2, 'HV03', 7.5, 1, 7.5],
      [2, 'HV01', 7.5, 2, 9.5],
    ]);

    // Handles null timestamps without NaN tie-break bug and assigns rank #4 after two #2 ties
    const nullTimeSubs: ReportSubmissionInput[] = [
      {
        submissionId: 's-1',
        assignmentId: 'a-1',
        studentId: 'u-1',
        studentName: 'B',
        studentUsername: 'hv10',
        studentCode: 'HV10',
        attemptNo: 1,
        status: 'released',
        wordCount: 100,
        isFlagged: false,
        submittedAt: null,
      },
      {
        submissionId: 's-2',
        assignmentId: 'a-1',
        studentId: 'u-2',
        studentName: 'A',
        studentUsername: 'hv02',
        studentCode: 'HV02',
        attemptNo: 1,
        status: 'released',
        wordCount: 100,
        isFlagged: false,
        submittedAt: null,
      },
      {
        submissionId: 's-3',
        assignmentId: 'a-1',
        studentId: 'u-3',
        studentName: 'C',
        studentUsername: 'hv03',
        studentCode: 'HV03',
        attemptNo: 1,
        status: 'released',
        wordCount: 100,
        isFlagged: false,
        submittedAt: '2026-12-01T08:00:00.000Z',
      },
      {
        submissionId: 's-4',
        assignmentId: 'a-1',
        studentId: 'u-4',
        studentName: 'D',
        studentUsername: 'hv04',
        studentCode: 'HV04',
        attemptNo: 1,
        status: 'released',
        wordCount: 100,
        isFlagged: false,
        submittedAt: '2026-12-01T08:05:00.000Z',
      },
    ];
    const nullTimeGrades = new Map<string, ReportGradeInput>([
      ['s-1', { submissionId: 's-1', graderType: 'teacher', totalScore: 8, maxScore: 10, criteriaScores: [], inlineAnnotations: [], isReleased: true, releasedAt: null }],
      ['s-2', { submissionId: 's-2', graderType: 'teacher', totalScore: 8, maxScore: 10, criteriaScores: [], inlineAnnotations: [], isReleased: true, releasedAt: null }],
      ['s-3', { submissionId: 's-3', graderType: 'teacher', totalScore: 9, maxScore: 10, criteriaScores: [], inlineAnnotations: [], isReleased: true, releasedAt: null }],
      ['s-4', { submissionId: 's-4', graderType: 'teacher', totalScore: 7, maxScore: 10, criteriaScores: [], inlineAnnotations: [], isReleased: true, releasedAt: null }],
    ]);
    const nullTimeBoard = buildFirstAttemptLeaderboard(nullTimeSubs, nullTimeGrades);
    expect(nullTimeBoard.map((r) => [r.rank, r.studentCode])).toEqual([
      [1, 'HV03'],
      [2, 'HV02'],
      [2, 'HV10'],
      [4, 'HV04'],
    ]);
  });

  it('aggregates Common Mistakes by normalized errorCode, diversifies examples across students, and truncates long snippets', () => {
    const longQuote = 'a'.repeat(160);
    const submissions: ReportSubmissionInput[] = [
      {
        submissionId: 'sub-1',
        assignmentId: 'assign-1',
        studentId: 'stu-1',
        studentName: 'An',
        studentUsername: 'hv01',
        studentCode: 'HV01',
        attemptNo: 1,
        status: 'released',
        wordCount: 120,
        isFlagged: false,
        submittedAt: '2026-12-01T08:00:00.000Z',
      },
      {
        submissionId: 'sub-2',
        assignmentId: 'assign-1',
        studentId: 'stu-2',
        studentName: 'Bình',
        studentUsername: 'hv02',
        studentCode: 'HV02',
        attemptNo: 1,
        status: 'released',
        wordCount: 120,
        isFlagged: false,
        submittedAt: '2026-12-01T08:05:00.000Z',
      },
      {
        submissionId: 'sub-3',
        assignmentId: 'assign-1',
        studentId: 'stu-3',
        studentName: 'Châu',
        studentUsername: 'hv03',
        studentCode: 'HV03',
        attemptNo: 1,
        status: 'released',
        wordCount: 120,
        isFlagged: false,
        submittedAt: '2026-12-01T08:10:00.000Z',
      },
    ];

    const grades = new Map<string, ReportGradeInput>([
      [
        'sub-1',
        {
          submissionId: 'sub-1',
          graderType: 'teacher',
          totalScore: 7,
          maxScore: 10,
          criteriaScores: [],
          inlineAnnotations: [
            {
              id: 'a1',
              start: 0,
              end: 5,
              quote: 'he go',
              errorCode: 'gr',
              comment: 'Sai chia động từ ngôi thứ 3',
              suggestion: 'he goes',
            },
            {
              id: 'a2',
              start: 10,
              end: 15,
              quote: 'he go',
              errorCode: 'GR',
              comment: 'Lặp ví dụ giống trên',
              suggestion: 'he goes',
            },
            {
              id: 'a2b',
              start: 16,
              end: 25,
              quote: 'she do',
              errorCode: 'GR',
              comment: 'Sai trợ động từ',
              suggestion: 'she does',
            },
            {
              id: 'a2c',
              start: 26,
              end: 35,
              quote: 'they goes',
              errorCode: 'GR',
              comment: 'Sai hòa hợp chủ-vị',
              suggestion: 'they go',
            },
            {
              id: 'a3',
              start: 40,
              end: 51,
              quote: 'big problem',
              errorCode: 'VOC',
              comment: 'Dùng từ chưa trang trọng',
              suggestion: 'major challenge',
            },
          ],
          isReleased: true,
          releasedAt: '2026-12-02T08:00:00.000Z',
        },
      ],
      [
        'sub-2',
        {
          submissionId: 'sub-2',
          graderType: 'teacher',
          totalScore: 8,
          maxScore: 10,
          criteriaScores: [],
          inlineAnnotations: [
            {
              id: 'b1',
              start: 0,
              end: 8,
              quote: 'was went',
              errorCode: 'GR',
              comment: 'Thừa trợ động từ bị động',
              suggestion: 'went',
            },
            {
              id: 'b3',
              start: 26,
              end: 36,
              quote: 'custom tag',
              errorCode: 'STYLE',
              comment: 'Custom code fallback',
              suggestion: 'formal phrase',
            },
          ],
          isReleased: true,
          releasedAt: '2026-12-02T08:05:00.000Z',
        },
      ],
      [
        'sub-3',
        {
          submissionId: 'sub-3',
          graderType: 'teacher',
          totalScore: 8,
          maxScore: 10,
          criteriaScores: [],
          inlineAnnotations: [
            {
              id: 'c1',
              start: 0,
              end: 160,
              quote: longQuote,
              errorCode: 'GR',
              comment: 'Quá dài',
              suggestion: 'shortened',
            },
          ],
          isReleased: true,
          releasedAt: '2026-12-02T08:10:00.000Z',
        },
      ],
    ]);

    const mistakes = aggregateCommonMistakes(
      submissions,
      grades,
      PARAGRAPH_RUBRIC.errorCodes,
    );

    expect(mistakes.map((m) => [m.errorCode, m.count, m.affectedStudentCount])).toEqual([
      ['GR', 6, 3],
      ['STYLE', 1, 1],
      ['VOC', 1, 1],
    ]);
    // Total annotations = 8 => GR share = 6/8 = 75%
    expect(mistakes[0].sharePercent).toBe(75);
    expect(mistakes[0].examples).toHaveLength(3);
    // Pass 1 picks one example per distinct student (HV01, HV02, HV03) instead of 3 from HV01
    expect(mistakes[0].examples.map((ex) => ex.studentCode)).toEqual([
      'HV01',
      'HV02',
      'HV03',
    ]);
    expect(mistakes[0].examples[2].quote.length).toBeLessThanOrEqual(140);
    expect(mistakes[0].examples[2].quote.endsWith('…')).toBe(true);
    expect(mistakes[1].labelVi).toBe('STYLE');
    expect(mistakes[1].color).toBe('violet');
  });

  it('builds full ClassAssignmentReport without double-counting multi-attempt students in completionRate and computes criterion averages', () => {
    const rubric = makeRubricDetail();
    const enrollments: ReportEnrollmentInput[] = [
      { studentId: 'stu-1', studentName: 'Nguyễn Minh An', studentUsername: 'hv01', studentCode: 'HV01' },
      { studentId: 'stu-2', studentName: 'Trần Thị Bình', studentUsername: 'hv02', studentCode: 'HV02' },
      { studentId: 'stu-3', studentName: 'Lê Hoàng Châu', studentUsername: 'hv03', studentCode: 'HV03' },
    ];
    const submissions: ReportSubmissionInput[] = [
      {
        submissionId: 'sub-1-1',
        assignmentId: 'assign-1',
        studentId: 'stu-1',
        studentName: 'Nguyễn Minh An',
        studentUsername: 'hv01',
        studentCode: 'HV01',
        attemptNo: 1,
        status: 'released',
        wordCount: 120,
        isFlagged: false,
        submittedAt: '2026-12-01T08:00:00.000Z',
      },
      {
        submissionId: 'sub-1-2',
        assignmentId: 'assign-1',
        studentId: 'stu-1',
        studentName: 'Nguyễn Minh An',
        studentUsername: 'hv01',
        studentCode: 'HV01',
        attemptNo: 2,
        status: 'submitted',
        wordCount: 150,
        isFlagged: false,
        submittedAt: '2026-12-01T09:00:00.000Z',
      },
      {
        submissionId: 'sub-2-1',
        assignmentId: 'assign-1',
        studentId: 'stu-2',
        studentName: 'Trần Thị Bình',
        studentUsername: 'hv02',
        studentCode: 'HV02',
        attemptNo: 1,
        status: 'teacher_reviewed',
        wordCount: 145,
        isFlagged: false,
        submittedAt: '2026-12-01T08:15:00.000Z',
      },
    ];
    const grades: ReportGradeInput[] = [
      {
        submissionId: 'sub-1-1',
        graderType: 'teacher',
        totalScore: 8,
        maxScore: 10,
        criteriaScores: rubric.criteria.map((c) => ({
          key: c.key,
          label: c.label,
          score: 2,
          max: c.max,
        })),
        inlineAnnotations: [],
        isReleased: true,
        releasedAt: '2026-12-02T07:00:00.000Z',
      },
      {
        submissionId: 'sub-2-1',
        graderType: 'teacher',
        totalScore: 6,
        maxScore: 10,
        criteriaScores: rubric.criteria.map((c) => ({
          key: c.key,
          label: c.label,
          score: 1.5,
          max: c.max,
        })),
        inlineAnnotations: [],
        isReleased: false,
        releasedAt: null,
      },
    ];

    const report = buildClassAssignmentReport({
      classInfo: makeReportClass(),
      assignment: makeReportAssignment(),
      rubric,
      enrollments,
      submissions,
      grades,
    });

    // 2 of 3 enrolled students submitted => 66.7% (stu-1 having 2 attempts does not inflate completion)
    expect(report.summary.enrolledCount).toBe(3);
    expect(report.summary.enrolledSubmittedCount).toBe(2);
    expect(report.summary.completionRate).toBe(66.7);
    expect(report.summary.totalSubmissions).toBe(3);
    // stu-1 has ungraded attempt 2, so report falls back to graded attempt 1 (8.0) for distribution & average
    expect(report.summary.gradedStudentCount).toBe(2);
    expect(report.summary.averageScore).toBe(7);
    expect(report.summary.highestScore).toBe(8);
    expect(report.summary.lowestScore).toBe(6);
    expect(report.summary.releasedStudentCount).toBe(1);
    expect(report.gradeSheet).toHaveLength(3);
    expect(report.gradeSheet[2].latestStatus).toBe('not_submitted');
    expect(report.criterionAverages.every((item) => item.averageScore === 1.75 && item.averagePercent === 70)).toBe(true);

    const averagesOnly = buildCriterionAverages(grades, rubric.criteria);
    expect(averagesOnly[0].averageScore).toBe(1.75);
  });

  it('escapes CSV cells safely (Vietnamese accents, commas, quotes, newlines, leading-space formulas), marks unreleased Attempt 2 correctly, and exports UTF-8 BOM CSV', () => {
    expect(escapeCsvCell('Nguyễn, "Văn" An')).toBe('"Nguyễn, ""Văn"" An"');
    expect(escapeCsvCell('line1\nline2')).toBe('"line1\nline2"');
    expect(escapeCsvCell('=CMD()')).toBe("'=CMD()");
    expect(escapeCsvCell(' =HYPERLINK("http://evil")')).toBe('"\' =HYPERLINK(""http://evil"")"');
    expect(escapeCsvCell('\n=CMD()')).toBe('"\'\n=CMD()"');
    expect(escapeCsvCell('+1+1')).toBe("'+1+1");
    expect(escapeCsvCell(-2.5)).toBe('-2.5');
    expect(escapeCsvCell(8.25)).toBe('8.25');

    const rubric = makeRubricDetail();
    const report = buildClassAssignmentReport({
      classInfo: makeReportClass(),
      assignment: makeReportAssignment(),
      rubric,
      enrollments: [
        {
          studentId: 'stu-1',
          studentName: 'Nguyễn, Thị "Lan"',
          studentUsername: 'hv01',
          studentCode: 'HV01',
        },
        {
          studentId: 'stu-2',
          studentName: '=EVIL()',
          studentUsername: 'hv02',
          studentCode: 'HV02',
        },
      ],
      submissions: [
        {
          submissionId: 'sub-1-1',
          assignmentId: 'assign-1',
          studentId: 'stu-1',
          studentName: 'Nguyễn, Thị "Lan"',
          studentUsername: 'hv01',
          studentCode: 'HV01',
          attemptNo: 1,
          status: 'released',
          wordCount: 150,
          isFlagged: false,
          submittedAt: '2026-12-01T08:00:00.000Z',
        },
        {
          submissionId: 'sub-1-2',
          assignmentId: 'assign-1',
          studentId: 'stu-1',
          studentName: 'Nguyễn, Thị "Lan"',
          studentUsername: 'hv01',
          studentCode: 'HV01',
          attemptNo: 2,
          status: 'teacher_reviewed',
          wordCount: 165,
          isFlagged: false,
          submittedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
      grades: [
        {
          submissionId: 'sub-1-1',
          graderType: 'teacher',
          totalScore: 6.5,
          maxScore: 10,
          criteriaScores: [
            { key: 'task_response', label: 'Task', score: 1.5, max: 2.5 },
            { key: 'coherence_cohesion', label: 'Coherence', score: 1.5, max: 2.5 },
            { key: 'lexical_resource', label: 'Lexical', score: 1.75, max: 2.5 },
            { key: 'grammar_accuracy', label: 'Grammar', score: 1.75, max: 2.5 },
          ],
          inlineAnnotations: [],
          isReleased: true,
          releasedAt: '2026-12-02T07:00:00.000Z',
        },
        {
          submissionId: 'sub-1-2',
          graderType: 'teacher',
          totalScore: 8.5,
          maxScore: 10,
          criteriaScores: [
            { key: 'task_response', label: 'Task', score: 2.25, max: 2.5 },
            { key: 'coherence_cohesion', label: 'Coherence', score: 2, max: 2.5 },
            { key: 'lexical_resource', label: 'Lexical', score: 2.25, max: 2.5 },
            { key: 'grammar_accuracy', label: 'Grammar', score: 2, max: 2.5 },
          ],
          inlineAnnotations: [],
          isReleased: false,
          releasedAt: null,
        },
      ],
    });

    // Latest graded score is Attempt 2 (unreleased), so gradeSheet/CSV must NOT mark it as Released
    expect(report.gradeSheet[0].totalScore).toBe(8.5);
    expect(report.gradeSheet[0].isReleased).toBe(false);

    const csvVi = generateReportCsv(report, 'vi');
    expect(csvVi.startsWith('\uFEFF')).toBe(true);
    const linesVi = csvVi.slice(1).split('\r\n');
    expect(linesVi[0]).toContain('Mã HV,Họ tên,Lớp,');
    expect(linesVi[0]).toContain('Tổng điểm (/10),Số lần nộp,Trạng thái công bố');
    expect(linesVi[1]).toBe('HV01,"Nguyễn, Thị ""Lan""",CK1-51,2.25,2,2.25,2,8.5,2,Chưa công bố');
    expect(linesVi[2]).toBe("HV02,'=EVIL(),CK1-51,,,,,,0,Chưa nộp");

    const csvEn = generateReportCsv(report, 'en');
    expect(csvEn).toContain('Student Code,Full Name,Class,');
    expect(csvEn).toContain('Not Released');
    expect(csvEn).toContain('Not Submitted');

    const filename = buildReportCsvFilename(
      'CK1-51',
      'Đoạn văn Tuần 4: Học tập suốt đời',
      new Date('2026-12-02T10:00:00.000Z'),
    );
    expect(filename).toBe(
      'bao-cao-ck1-51-doan-van-tuan-4-hoc-tap-suot-doi-2026-12-02.csv',
    );
    expect(buildReportCsvFilename('CK1-51', 'Week 4', new Date('invalid'))).toMatch(
      /^bao-cao-ck1-51-week-4-\d{4}-\d{2}-\d{2}\.csv$/,
    );
  });
});

describe('Reports service and GET /api/teacher/reports (Story 4.3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces class scope and loads complete analytics payload via getTeacherReportsData', async () => {
    mockGetDb.mockReturnValueOnce(null);
    const noDb = await getTeacherReportsData({ id: 't-1', role: 'teacher' });
    expect(noDb).toEqual({ status: 'db_error' });

    const assignedClass = makeSampleClass({ id: 'class-ck1-51', code: 'CK1-51' });
    vi.spyOn(classQueries, 'listClassesForUser').mockResolvedValue({
      status: 'ok',
      classes: [assignedClass],
    });

    // Unassigned class for teacher => forbidden
    mockGetDb.mockReturnValue(createSequentialSelectDb([]));
    const forbiddenRes = await getTeacherReportsData(
      { id: 't-1', role: 'teacher' },
      { classId: 'class-other' },
    );
    expect(forbiddenRes).toEqual({ status: 'forbidden' });

    // Assignment belonging to unassigned class => forbidden
    mockGetDb.mockReturnValueOnce(
      createSequentialSelectDb([[{ id: 'assign-other', classId: 'class-other' }]]),
    );
    const forbiddenAssignRes = await getTeacherReportsData(
      { id: 't-1', role: 'teacher' },
      { assignmentId: 'assign-other' },
    );
    expect(forbiddenAssignRes).toEqual({ status: 'forbidden' });

    // Assignment-class mismatch => bad_request
    mockGetDb.mockReturnValueOnce(
      createSequentialSelectDb([[{ id: 'assign-2', classId: 'class-other' }]]),
    );
    const mismatchRes = await getTeacherReportsData(
      { id: 'admin-1', role: 'admin' },
      { classId: 'class-ck1-51', assignmentId: 'assign-2' },
    );
    expect(mismatchRes).toEqual({
      status: 'bad_request',
      code: 'ASSIGNMENT_CLASS_MISMATCH',
    });

    // Full happy path
    mockGetDb.mockReturnValueOnce(
      createSequentialSelectDb([
        [
          {
            id: 'assign-1',
            classId: 'class-ck1-51',
            title: 'Academic Paragraph - Week 4',
            moduleType: 'paragraph',
            status: 'open',
            allowRevision: true,
            maxAttempts: 2,
            rubricId: PARAGRAPH_RUBRIC.id,
            rubricCode: PARAGRAPH_RUBRIC.code,
            rubricTitle: PARAGRAPH_RUBRIC.title,
            rubricMaxScore: PARAGRAPH_RUBRIC.maxScore,
            rubricCriteria: PARAGRAPH_RUBRIC.criteria,
            rubricErrorCodes: PARAGRAPH_RUBRIC.errorCodes,
            updatedAt: new Date('2026-12-01T09:00:00.000Z'),
            createdAt: new Date('2026-11-30T09:00:00.000Z'),
          },
        ],
        [
          {
            studentId: 'stu-1',
            studentName: 'Nguyễn Minh An',
            studentUsername: 'hv01',
            studentCodeInClass: 'HV01',
            userStudentCode: 'HV01',
          },
          {
            studentId: 'stu-2',
            studentName: 'Trần Thị Bình',
            studentUsername: 'hv02',
            studentCodeInClass: 'HV02',
            userStudentCode: 'HV02',
          },
        ],
        [
          {
            submissionId: 'sub-1',
            assignmentId: 'assign-1',
            studentId: 'stu-1',
            studentName: 'Nguyễn Minh An',
            studentUsername: 'hv01',
            studentCodeInClass: 'HV01',
            userStudentCode: 'HV01',
            attemptNo: 1,
            status: 'released',
            wordCount: 150,
            isFlagged: false,
            submittedAt: new Date('2026-12-01T08:00:00.000Z'),
          },
        ],
        [
          {
            submissionId: 'sub-1',
            graderType: 'teacher',
            totalScore: '8.50',
            maxScore: '10.00',
            criteriaScores: PARAGRAPH_RUBRIC.criteria.map((c, idx) => ({
              key: c.key,
              label: c.label,
              score: idx === 0 ? 2.5 : 2,
              max: c.max,
            })),
            inlineAnnotations: [
              {
                id: 'ann-1',
                start: 0,
                end: 5,
                quote: 'tehre',
                errorCode: 'SP',
                comment: 'Chính tả',
                suggestion: 'there',
              },
            ],
            isReleased: true,
            releasedAt: new Date('2026-12-02T08:00:00.000Z'),
          },
        ],
      ]),
    );

    const okRes = await getTeacherReportsData({ id: 't-1', role: 'teacher' });
    expect(okRes.status).toBe('ok');
    if (okRes.status === 'ok') {
      expect(okRes.data.selectedClassId).toBe('class-ck1-51');
      expect(okRes.data.selectedAssignmentId).toBe('assign-1');
      expect(okRes.data.report?.summary.completionRate).toBe(50);
      expect(okRes.data.report?.summary.averageScore).toBe(8.5);
      expect(okRes.data.report?.firstAttemptLeaderboard[0].studentCode).toBe('HV01');
      expect(okRes.data.report?.commonMistakes[0].errorCode).toBe('SP');
    }

    // Selecting a non-first assignment by assignmentId only resolves class and loads that assignment
    mockGetDb.mockReturnValueOnce(
      createSequentialSelectDb([
        [{ id: 'assign-2', classId: 'class-ck1-51' }],
        [
          {
            id: 'assign-1',
            classId: 'class-ck1-51',
            title: 'Assignment 1',
            moduleType: 'paragraph',
            status: 'open',
            allowRevision: false,
            maxAttempts: 1,
            rubricId: PARAGRAPH_RUBRIC.id,
            rubricCode: PARAGRAPH_RUBRIC.code,
            rubricTitle: PARAGRAPH_RUBRIC.title,
            rubricMaxScore: PARAGRAPH_RUBRIC.maxScore,
            rubricCriteria: PARAGRAPH_RUBRIC.criteria,
            rubricErrorCodes: PARAGRAPH_RUBRIC.errorCodes,
            updatedAt: new Date('2026-12-02T09:00:00.000Z'),
            createdAt: new Date('2026-11-30T09:00:00.000Z'),
          },
          {
            id: 'assign-2',
            classId: 'class-ck1-51',
            title: 'Assignment 2 (Selected)',
            moduleType: 'paragraph',
            status: 'open',
            allowRevision: false,
            maxAttempts: 1,
            rubricId: PARAGRAPH_RUBRIC.id,
            rubricCode: PARAGRAPH_RUBRIC.code,
            rubricTitle: PARAGRAPH_RUBRIC.title,
            rubricMaxScore: PARAGRAPH_RUBRIC.maxScore,
            rubricCriteria: PARAGRAPH_RUBRIC.criteria,
            rubricErrorCodes: PARAGRAPH_RUBRIC.errorCodes,
            updatedAt: new Date('2026-12-01T09:00:00.000Z'),
            createdAt: new Date('2026-11-29T09:00:00.000Z'),
          },
        ],
        [],
        [],
      ]),
    );
    const secondAssignRes = await getTeacherReportsData(
      { id: 't-1', role: 'teacher' },
      { assignmentId: 'assign-2' },
    );
    expect(secondAssignRes.status).toBe('ok');
    if (secondAssignRes.status === 'ok') {
      expect(secondAssignRes.data.selectedClassId).toBe('class-ck1-51');
      expect(secondAssignRes.data.selectedAssignmentId).toBe('assign-2');
      expect(secondAssignRes.data.report?.assignment.title).toBe(
        'Assignment 2 (Selected)',
      );
    }

    // Requested assignmentId when assignmentOptions turns empty returns not_found
    mockGetDb.mockReturnValueOnce(
      createSequentialSelectDb([
        [{ id: 'assign-gone', classId: 'class-ck1-51' }],
        [],
      ]),
    );
    const missingAfterLookup = await getTeacherReportsData(
      { id: 't-1', role: 'teacher' },
      { assignmentId: 'assign-gone' },
    );
    expect(missingAfterLookup).toEqual({
      status: 'not_found',
      code: 'ASSIGNMENT_NOT_FOUND',
    });
  });

  it('GET /api/teacher/reports enforces RBAC, forwards params, maps all error statuses, strips gradeSheet from JSON, and streams UTF-8 BOM CSV', async () => {
    const { GET } = await import('@/app/api/teacher/reports/route');

    mockGetServerSession.mockResolvedValueOnce(null);
    const unauth = await GET(new Request('http://localhost:3500/api/teacher/reports'));
    expect(unauth.status).toBe(401);
    expect(unauth.headers.get('cache-control')).toBe('no-store');

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    const studentRes = await GET(new Request('http://localhost:3500/api/teacher/reports'));
    expect(studentRes.status).toBe(403);

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    const badFormat = await GET(
      new Request('http://localhost:3500/api/teacher/reports?format=xlsx'),
    );
    expect(badFormat.status).toBe(400);
    expect((await badFormat.json()) as { error: string }).toEqual({
      error: 'INVALID_FORMAT',
    });

    // listClassesForUser error -> 503
    vi.spyOn(classQueries, 'listClassesForUser').mockResolvedValueOnce({
      status: 'error',
    });
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    const listErrRes = await GET(
      new Request('http://localhost:3500/api/teacher/reports'),
    );
    expect(listErrRes.status).toBe(503);
    expect(listErrRes.headers.get('cache-control')).toBe('no-store');

    const assignedClass = makeSampleClass({ id: 'class-ck1-51', code: 'CK1-51' });
    vi.spyOn(classQueries, 'listClassesForUser').mockResolvedValue({
      status: 'ok',
      classes: [assignedClass],
    });

    // Teacher requesting unassigned classId -> 403 (with single getServerSession call)
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    const forbiddenClassRes = await GET(
      new Request('http://localhost:3500/api/teacher/reports?classId=class-other'),
    );
    expect(forbiddenClassRes.status).toBe(403);

    const reportsService = await import('@/lib/grading/reports-service');

    // Assignment-only unassigned request -> 403 from getTeacherReportsData
    vi.spyOn(reportsService, 'getTeacherReportsData').mockResolvedValueOnce({
      status: 'forbidden',
    });
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    const forbiddenAssignRes = await GET(
      new Request('http://localhost:3500/api/teacher/reports?assignmentId=assign-other'),
    );
    expect(forbiddenAssignRes.status).toBe(403);
    expect(forbiddenAssignRes.headers.get('cache-control')).toBe('no-store');

    // 404, 400, and 503 mappings
    vi.spyOn(reportsService, 'getTeacherReportsData').mockResolvedValueOnce({
      status: 'not_found',
      code: 'CLASS_NOT_FOUND',
    });
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const notFoundRes = await GET(
      new Request('http://localhost:3500/api/teacher/reports?classId=missing'),
    );
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.headers.get('cache-control')).toBe('no-store');

    vi.spyOn(reportsService, 'getTeacherReportsData').mockResolvedValueOnce({
      status: 'bad_request',
      code: 'ASSIGNMENT_CLASS_MISMATCH',
    });
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const badReqRes = await GET(
      new Request(
        'http://localhost:3500/api/teacher/reports?classId=class-ck1-51&assignmentId=assign-other',
      ),
    );
    expect(badReqRes.status).toBe(400);
    expect(badReqRes.headers.get('cache-control')).toBe('no-store');

    vi.spyOn(reportsService, 'getTeacherReportsData').mockResolvedValueOnce({
      status: 'db_error',
    });
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const dbErrRes = await GET(
      new Request('http://localhost:3500/api/teacher/reports'),
    );
    expect(dbErrRes.status).toBe(503);
    expect(dbErrRes.headers.get('cache-control')).toBe('no-store');

    // JSON happy path: forwards classId & assignmentId and strips gradeSheet
    const reportData = buildClassAssignmentReport({
      classInfo: makeReportClass(),
      assignment: makeReportAssignment(),
      rubric: makeRubricDetail(),
      enrollments: [
        {
          studentId: 'stu-1',
          studentName: 'Nguyễn Minh An',
          studentUsername: 'hv01',
          studentCode: 'HV01',
        },
      ],
      submissions: [
        {
          submissionId: 'sub-1',
          assignmentId: 'assign-1',
          studentId: 'stu-1',
          studentName: 'Nguyễn Minh An',
          studentUsername: 'hv01',
          studentCode: 'HV01',
          attemptNo: 1,
          status: 'released',
          wordCount: 140,
          isFlagged: false,
          submittedAt: '2026-12-01T08:00:00.000Z',
        },
      ],
      grades: [
        {
          submissionId: 'sub-1',
          graderType: 'teacher',
          totalScore: 8,
          maxScore: 10,
          criteriaScores: PARAGRAPH_RUBRIC.criteria.map((c) => ({
            key: c.key,
            label: c.label,
            score: 2,
            max: c.max,
          })),
          inlineAnnotations: [],
          isReleased: true,
          releasedAt: '2026-12-02T08:00:00.000Z',
        },
      ],
    });

    const reportsSpy = vi
      .spyOn(reportsService, 'getTeacherReportsData')
      .mockResolvedValueOnce({
        status: 'ok',
        data: {
          classes: [makeReportClass()],
          selectedClassId: 'class-ck1-51',
          assignments: [makeReportAssignment()],
          selectedAssignmentId: 'assign-1',
          report: reportData,
        },
      });

    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher', 't-1'));
    const jsonRes = await GET(
      new Request(
        'http://localhost:3500/api/teacher/reports?classId=class-ck1-51&assignmentId=assign-1',
      ),
    );
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.headers.get('cache-control')).toBe('no-store');
    expect(reportsSpy).toHaveBeenCalledWith(
      { id: 't-1', role: 'teacher' },
      expect.objectContaining({
        classId: 'class-ck1-51',
        assignmentId: 'assign-1',
      }),
    );
    const jsonBody = (await jsonRes.json()) as {
      selectedClassId: string;
      report: { summary: { averageScore: number }; gradeSheet?: unknown };
    };
    expect(jsonBody.selectedClassId).toBe('class-ck1-51');
    expect(jsonBody.report.summary.averageScore).toBe(8);
    expect(jsonBody.report.gradeSheet).toBeUndefined();

    // CSV export happy path (vi)
    vi.spyOn(reportsService, 'getTeacherReportsData').mockResolvedValueOnce({
      status: 'ok',
      data: {
        classes: [makeReportClass()],
        selectedClassId: 'class-ck1-51',
        assignments: [makeReportAssignment()],
        selectedAssignmentId: 'assign-1',
        report: reportData,
      },
    });
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const csvRes = await GET(
      new Request(
        'http://localhost:3500/api/teacher/reports?classId=class-ck1-51&assignmentId=assign-1&format=csv&locale=vi',
      ),
    );
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get('content-type')).toContain('text/csv');
    expect(csvRes.headers.get('content-disposition')).toContain('.csv"');
    expect(csvRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(csvRes.headers.get('cache-control')).toBe('no-store');
    const csvBytes = new Uint8Array(await csvRes.arrayBuffer());
    expect(Array.from(csvBytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    const csvText = new TextDecoder('utf-8', { ignoreBOM: true }).decode(csvBytes);
    expect(csvText.startsWith('\uFEFF')).toBe(true);
    expect(csvText).toContain('HV01,Nguyễn Minh An,CK1-51,2,2,2,2,8,1,Đã công bố');

    // CSV export forwards uppercase locale=EN accurately
    vi.spyOn(reportsService, 'getTeacherReportsData').mockResolvedValueOnce({
      status: 'ok',
      data: {
        classes: [makeReportClass()],
        selectedClassId: 'class-ck1-51',
        assignments: [makeReportAssignment()],
        selectedAssignmentId: 'assign-1',
        report: reportData,
      },
    });
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const csvEnRes = await GET(
      new Request(
        'http://localhost:3500/api/teacher/reports?classId=class-ck1-51&assignmentId=assign-1&format=csv&locale=EN',
      ),
    );
    expect(csvEnRes.status).toBe(200);
    const csvEnText = new TextDecoder('utf-8').decode(await csvEnRes.arrayBuffer());
    expect(csvEnText).toContain('Student Code,Full Name,Class,');
    expect(csvEnText).toContain('HV01,Nguyễn Minh An,CK1-51,2,2,2,2,8,1,Released');

    // CSV export when no report exists -> 400 NO_REPORT_DATA
    vi.spyOn(reportsService, 'getTeacherReportsData').mockResolvedValueOnce({
      status: 'ok',
      data: {
        classes: [makeReportClass()],
        selectedClassId: 'class-ck1-51',
        assignments: [],
        selectedAssignmentId: null,
        report: null,
      },
    });
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const noReportCsvRes = await GET(
      new Request('http://localhost:3500/api/teacher/reports?format=csv'),
    );
    expect(noReportCsvRes.status).toBe(400);
    expect((await noReportCsvRes.json()) as { error: string }).toEqual({
      error: 'NO_REPORT_DATA',
    });
  });
});
