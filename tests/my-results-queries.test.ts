import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeStudentResultsSummary,
  getStudentSubmissionDetail,
  listStudentResults,
  type StudentResultListItem,
} from '@/lib/results/queries';

const mockGetDb = vi.fn();

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
}));

const pgDialect = new PgDialect();

function compileSql(expr: unknown): { sql: string; params: unknown[] } {
  return pgDialect.sqlToQuery(expr as SQL);
}

interface MockDbOptions {
  rows?: unknown[];
  error?: Error;
}

function createMockSelectDb(options: MockDbOptions = {}) {
  const calls = {
    innerJoin: 0,
    leftJoin: 0,
    where: 0,
    orderBy: 0,
    limit: 0,
    leftJoinArgs: [] as Array<{ table: unknown; on: unknown }>,
    whereArgs: [] as unknown[],
  };

  const chain: Record<string, unknown> = {};
  chain.from = vi.fn(() => chain);
  chain.innerJoin = vi.fn(() => {
    calls.innerJoin += 1;
    return chain;
  });
  chain.leftJoin = vi.fn((table: unknown, on: unknown) => {
    calls.leftJoin += 1;
    calls.leftJoinArgs.push({ table, on });
    return chain;
  });
  chain.where = vi.fn((condition: unknown) => {
    calls.where += 1;
    calls.whereArgs.push(condition);
    return chain;
  });
  chain.orderBy = vi.fn(() => {
    calls.orderBy += 1;
    if (options.error) {
      return Promise.reject(options.error);
    }
    return Promise.resolve(options.rows ?? []);
  });
  chain.limit = vi.fn(() => {
    calls.limit += 1;
    if (options.error) {
      return Promise.reject(options.error);
    }
    return Promise.resolve(options.rows ?? []);
  });

  const db = {
    select: vi.fn(() => chain),
  };

  return { db, chain, calls };
}

describe('Student results server queries & anti-IDOR / is_released security', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists student results with verified SQL predicates, summary metrics & filters, and masks any grade with is_released = false', async () => {
    const now = new Date('2026-12-02T10:00:00.000Z');
    const mockRows = [
      {
        submissionId: 'sub-1',
        assignmentId: 'asg-1',
        assignmentTitle: 'CK1 Paragraph 1 — Hometown',
        moduleType: 'paragraph',
        attemptNo: 1,
        wordCount: 145,
        submissionStatus: 'released',
        submittedAt: new Date('2026-11-28T08:00:00.000Z'),
        classId: 'cls-ck1',
        classCode: 'CK1-51',
        className: 'General English 1 - K51',
        courseId: 'course-ck1',
        courseSlug: 'ck1',
        courseTitleVi: 'Tiếng Anh Cơ bản 1 (CK1)',
        courseTitleEn: 'General English 1 (CK1)',
        rubricTitle: 'Academic Paragraph Rubric',
        rubricMaxScore: 10,
        gradeId: 'grade-1',
        gradeIsReleased: true,
        gradeGraderType: 'teacher',
        gradeTotalScore: 8.5,
        gradeMaxScore: 10,
        gradeReleasedAt: new Date('2026-12-01T09:00:00.000Z'),
        gradeInlineAnnotations: [
          {
            id: 'ann-1',
            start: 0,
            end: 5,
            quote: 'There',
            errorCode: 'GR',
            comment: 'Agreement issue',
            suggestion: 'There are',
          },
          // Invalid negative/inverted offset should be ignored from annotationCount
          {
            id: 'ann-invalid',
            start: 10,
            end: 4,
            quote: 'bad',
            errorCode: 'GR',
            comment: 'Invalid span',
            suggestion: '',
          },
        ],
      },
      {
        submissionId: 'sub-2',
        assignmentId: 'asg-2',
        assignmentTitle: 'CH35 VSTEP Letter — Workshop Inquiry',
        moduleType: 'vstep_task1',
        attemptNo: 1,
        wordCount: 162,
        submissionStatus: 'released',
        submittedAt: new Date('2026-11-10T08:00:00.000Z'),
        classId: 'cls-ch35',
        classCode: 'CH-35',
        className: 'English CH35',
        courseId: 'course-ch',
        courseSlug: 'ch',
        courseTitleVi: 'Tiếng Anh Chuyên ngành (CH)',
        courseTitleEn: 'Graduate English (CH)',
        rubricTitle: 'VSTEP Writing Task 1 Rubric (Letter / Email)',
        rubricMaxScore: 10,
        gradeId: 'grade-2',
        gradeIsReleased: true,
        gradeGraderType: 'teacher',
        gradeTotalScore: 7.5,
        gradeMaxScore: 10,
        gradeReleasedAt: new Date('2026-11-15T09:00:00.000Z'),
        gradeInlineAnnotations: [],
      },
      {
        // Defensive test: even if a row somehow carries an unreleased AI/teacher draft grade,
        // listStudentResults MUST strip it and mark the item pending!
        submissionId: 'sub-3',
        assignmentId: 'asg-3',
        assignmentTitle: 'Sentence Upgrade Batch 2',
        moduleType: 'sentence',
        attemptNo: 1,
        wordCount: 88,
        submissionStatus: 'ai_graded',
        submittedAt: new Date('2026-12-02T07:00:00.000Z'),
        classId: 'cls-ck1',
        classCode: 'CK1-51',
        className: 'General English 1 - K51',
        courseId: 'course-ck1',
        courseSlug: 'ck1',
        courseTitleVi: 'Tiếng Anh Cơ bản 1 (CK1)',
        courseTitleEn: 'General English 1 (CK1)',
        rubricTitle: 'Sentence Upgrade Rubric',
        rubricMaxScore: 10,
        gradeId: 'grade-draft-secret',
        gradeIsReleased: false,
        gradeGraderType: 'ai',
        gradeTotalScore: 4.0,
        gradeMaxScore: 10,
        gradeReleasedAt: null,
        gradeInlineAnnotations: [
          {
            id: 'secret-ann',
            start: 0,
            end: 4,
            quote: 'Test',
            errorCode: 'GR',
            comment: 'Should never leak',
            suggestion: 'Fixed',
          },
        ],
      },
    ];

    const { db, calls } = createMockSelectDb({ rows: mockRows });
    mockGetDb.mockReturnValue(db);

    const result = await listStudentResults('student-1', { now });

    expect(calls.innerJoin).toBe(3);
    expect(calls.leftJoin).toBe(2);
    expect(calls.where).toBe(1);

    // Assert actual Drizzle SQL predicates & bound parameters (security gate)
    const whereCompiled = compileSql(calls.whereArgs[0]);
    expect(whereCompiled.sql).toContain('"submissions"."student_id" = $1');
    expect(whereCompiled.sql).toContain('"submissions"."status" <> $2');
    expect(whereCompiled.params).toEqual(['student-1', 'draft']);

    const gradesJoinCompiled = compileSql(calls.leftJoinArgs[1].on);
    expect(gradesJoinCompiled.sql).toContain('"grades"."submission_id" = "submissions"."id"');
    expect(gradesJoinCompiled.sql).toContain('"grades"."is_released" = $1');
    expect(gradesJoinCompiled.params).toEqual([true]);

    expect(result.status).toBe('ok');
    if (result.status !== 'ok') {
      throw new Error('Expected ok status');
    }

    expect(result.items).toHaveLength(3);
    expect(result.items[0].resultStatus).toBe('released');
    expect(result.items[0].grade?.totalScore).toBe(8.5);
    expect(result.items[0].grade?.annotationCount).toBe(1);

    // Unreleased grade MUST be stripped completely
    expect(result.items[2].submissionId).toBe('sub-3');
    expect(result.items[2].resultStatus).toBe('pending');
    expect(result.items[2].grade).toBeNull();

    // Summary metrics count ONLY released items
    expect(result.summary.totalSubmissions).toBe(3);
    expect(result.summary.completedCount).toBe(2);
    expect(result.summary.pendingCount).toBe(1);
    expect(result.summary.averageScore).toBe(8);
    expect(result.summary.averageMaxScore).toBe(10);
    expect(result.summary.recentlyReleasedCount).toBe(1);
    expect(result.summary.latestReleased?.submissionId).toBe('sub-1');

    // Filter options are deduplicated and sorted canonically
    expect(result.filters.classes).toEqual([
      { id: 'cls-ch35', code: 'CH-35', name: 'English CH35' },
      { id: 'cls-ck1', code: 'CK1-51', name: 'General English 1 - K51' },
    ]);
    expect(result.filters.moduleTypes).toEqual([
      'sentence',
      'paragraph',
      'vstep_task1',
    ]);
  });

  it('returns empty ok payload for blank studentId and db_error when DB is unavailable or fails', async () => {
    const blankRes = await listStudentResults('   ');
    expect(blankRes.status).toBe('ok');
    if (blankRes.status === 'ok') {
      expect(blankRes.items).toEqual([]);
      expect(blankRes.summary.completedCount).toBe(0);
      expect(blankRes.summary.averageScore).toBeNull();
    }

    mockGetDb.mockReturnValue(null);
    await expect(listStudentResults('student-1')).resolves.toEqual({
      status: 'db_error',
    });

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { db } = createMockSelectDb({ error: new Error('connection reset') });
    mockGetDb.mockReturnValue(db);
    await expect(listStudentResults('student-1')).resolves.toEqual({
      status: 'db_error',
    });
    consoleSpy.mockRestore();
  });

  it('blocks IDOR access when submission belongs to another student', async () => {
    const { db } = createMockSelectDb({
      rows: [
        {
          submissionId: 'sub-other',
          studentId: 'student-owner',
          assignmentId: 'asg-1',
          assignmentTitle: 'Private Essay',
          moduleType: 'essay',
          allowRevision: false,
          maxAttempts: 1,
          attemptNo: 1,
          wordCount: 250,
          durationSec: 1800,
          submissionStatus: 'released',
          submittedAt: new Date('2026-12-01T08:00:00.000Z'),
          content: { text: 'Confidential student essay' },
          promptConfig: {},
          classId: 'cls-1',
          classCode: 'CK1-51',
          className: 'CK1-51',
          studentCodeInClass: 'HV01',
          courseId: 'c-1',
          courseSlug: 'ck1',
          courseTitleVi: 'CK1',
          courseTitleEn: 'CK1',
          rubricId: 'rubric-essay',
          rubricCode: 'essay',
          rubricTitle: 'Academic Essay Rubric',
          rubricMaxScore: 10,
          rubricCriteria: [],
          rubricErrorCodes: [],
          gradeId: 'grade-1',
          gradeIsReleased: true,
          gradeGraderType: 'teacher',
          gradeTotalScore: 9,
          gradeMaxScore: 10,
          gradeCriteriaScores: [],
          gradeInlineAnnotations: [],
          gradeModelRewrite: 'Private model rewrite',
          gradeOverallFeedback: 'Private feedback',
          gradeReleasedAt: new Date('2026-12-01T09:00:00.000Z'),
        },
      ],
    });
    mockGetDb.mockReturnValue(db);

    const res = await getStudentSubmissionDetail('sub-other', 'student-attacker');
    expect(res).toEqual({ status: 'forbidden' });
  });

  it('returns not_found for missing submission, blank id, or unsubmitted draft', async () => {
    expect(await getStudentSubmissionDetail('   ', 'student-1')).toEqual({
      status: 'not_found',
    });

    const emptyMock = createMockSelectDb({ rows: [] });
    mockGetDb.mockReturnValue(emptyMock.db);
    expect(await getStudentSubmissionDetail('missing-id', 'student-1')).toEqual({
      status: 'not_found',
    });

    const draftMock = createMockSelectDb({
      rows: [
        {
          submissionId: 'sub-draft',
          studentId: 'student-1',
          submissionStatus: 'draft',
        },
      ],
    });
    mockGetDb.mockReturnValue(draftMock.db);
    expect(await getStudentSubmissionDetail('sub-draft', 'student-1')).toEqual({
      status: 'not_found',
    });
  });

  it('returns grade: null when grade is_released = false and falls back to sections when text is whitespace-only', async () => {
    const { db } = createMockSelectDb({
      rows: [
        {
          submissionId: 'sub-pending',
          studentId: 'student-1',
          assignmentId: 'asg-1',
          assignmentTitle: 'Draft Graded Paragraph',
          moduleType: 'paragraph',
          allowRevision: true,
          maxAttempts: 2,
          attemptNo: 1,
          wordCount: 120,
          durationSec: 900,
          submissionStatus: 'teacher_reviewed',
          submittedAt: new Date('2026-12-01T08:00:00.000Z'),
          content: {
            text: '   \n\t  ',
            sections: {
              topic: 'My city is lively.',
              body: 'It has many parks.',
            },
          },
          promptConfig: {
            prompt: 'Describe your city.',
            metadata: { secretAnswerKey: 'DO_NOT_LEAK' },
          },
          classId: 'cls-1',
          classCode: 'CK1-51',
          className: 'CK1-51',
          studentCodeInClass: 'HV07',
          courseId: 'c-1',
          courseSlug: 'ck1',
          courseTitleVi: 'CK1',
          courseTitleEn: 'CK1',
          rubricId: 'rubric-paragraph',
          rubricCode: 'paragraph',
          rubricTitle: 'Academic Paragraph Rubric',
          rubricMaxScore: 10,
          rubricCriteria: [],
          rubricErrorCodes: [],
          gradeId: 'grade-unreleased',
          gradeIsReleased: false,
          gradeGraderType: 'teacher',
          gradeTotalScore: 6.5,
          gradeMaxScore: 10,
          gradeCriteriaScores: [
            { key: 'task_response', label: 'Task Response', score: 1.5, max: 2.5, comment: 'Draft note' },
          ],
          gradeInlineAnnotations: [
            {
              id: 'ann-secret',
              start: 0,
              end: 7,
              quote: 'My city',
              errorCode: 'GR',
              comment: 'Secret draft',
              suggestion: 'My hometown',
            },
          ],
          gradeModelRewrite: 'Secret unreleased rewrite',
          gradeOverallFeedback: 'Secret unreleased teacher feedback',
          gradeReleasedAt: null,
        },
      ],
    });
    mockGetDb.mockReturnValue(db);

    const res = await getStudentSubmissionDetail('sub-pending', 'student-1');
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') {
      throw new Error('Expected ok');
    }

    expect(res.detail.resultStatus).toBe('pending');
    expect(res.detail.grade).toBeNull();
    expect(res.detail.essayText).toBe('My city is lively.\n\nIt has many parks.');
    expect(res.detail.promptConfig).toEqual({ prompt: 'Describe your city.' });
    expect('metadata' in res.detail.promptConfig).toBe(false);
    expect(res.detail.studentCodeInClass).toBe('HV07');
    expect(res.detail.allowRevision).toBe(true);
    expect(res.detail.maxAttempts).toBe(2);
  });

  it('returns complete released submission detail, verifies SQL predicates, sanitizes malformed JSONB, and handles db_error', async () => {
    const { db, calls } = createMockSelectDb({
      rows: [
        {
          submissionId: 'sub-rel',
          studentId: 'student-1',
          assignmentId: 'asg-1',
          assignmentTitle: 'CK1 Paragraph Final',
          moduleType: 'paragraph',
          allowRevision: true,
          maxAttempts: 3,
          attemptNo: 1,
          wordCount: 150,
          durationSec: 1200,
          submissionStatus: 'released',
          submittedAt: new Date('2026-12-01T08:00:00.000Z'),
          content: {
            title: 'Benefits of Reading',
            text: 'Reading books have many benefit for students.',
          },
          promptConfig: {
            instructionsVi: 'Viết đoạn văn 120-150 từ.',
            prompt: 'Discuss the benefits of reading.',
            metadata: { internalRubricHint: 'secret' },
          },
          classId: 'cls-1',
          classCode: 'CK1-51',
          className: 'CK1-51',
          studentCodeInClass: 'HV09',
          courseId: 'c-1',
          courseSlug: 'ck1',
          courseTitleVi: 'Tiếng Anh Cơ bản 1',
          courseTitleEn: 'General English 1',
          rubricId: 'rubric-paragraph',
          rubricCode: 'paragraph',
          rubricTitle: 'Academic Paragraph Rubric',
          rubricMaxScore: 10,
          rubricCriteria: [],
          rubricErrorCodes: [],
          gradeId: 'grade-rel',
          gradeIsReleased: true,
          gradeGraderType: 'teacher',
          gradeTotalScore: '8.25',
          gradeMaxScore: '10.00',
          gradeCriteriaScores: [
            {
              key: 'task_response',
              label: 'Task Response & Idea Development',
              score: 2.25,
              max: 2.5,
              comment: 'Clear topic sentence.',
            },
            // Duplicate key and extreme out-of-range values should be safely sanitized
            {
              key: 'task_response',
              label: 'Duplicate',
              score: 1,
              max: 2.5,
            },
            {
              key: 'grammar',
              label: 'Grammar',
              score: 99,
              max: 2.5,
            },
          ],
          gradeInlineAnnotations: [
            {
              id: 'ann-1',
              start: 14,
              end: 31,
              quote: 'have many benefit',
              errorCode: 'GR',
              comment: 'Subject-verb agreement and plural noun needed.',
              suggestion: 'has many benefits',
            },
            // Duplicate id should be deduplicated
            {
              id: 'ann-1',
              start: 0,
              end: 7,
              quote: 'Reading',
              errorCode: 'VOC',
              comment: 'Duplicate id test',
              suggestion: 'Regular reading',
            },
          ],
          gradeModelRewrite: 'Reading books offers numerous benefits for university students.',
          gradeOverallFeedback: 'Bài viết mạch lạc, cần chú ý chia động từ.',
          gradeReleasedAt: new Date('2026-12-01T12:00:00.000Z'),
        },
      ],
    });
    mockGetDb.mockReturnValue(db);

    const res = await getStudentSubmissionDetail('sub-rel', 'student-1');

    // Assert detail SQL predicates
    const detailWhereCompiled = compileSql(calls.whereArgs[0]);
    expect(detailWhereCompiled.sql).toContain('"submissions"."id" = $1');
    expect(detailWhereCompiled.params).toEqual(['sub-rel']);

    const detailGradesJoinCompiled = compileSql(calls.leftJoinArgs[2].on);
    expect(detailGradesJoinCompiled.sql).toContain('"grades"."submission_id" = "submissions"."id"');
    expect(detailGradesJoinCompiled.sql).toContain('"grades"."is_released" = $1');
    expect(detailGradesJoinCompiled.params).toEqual([true]);

    expect(res.status).toBe('ok');
    if (res.status !== 'ok') {
      throw new Error('Expected ok');
    }

    expect(res.detail.resultStatus).toBe('released');
    expect(res.detail.essayTitle).toBe('Benefits of Reading');
    expect(res.detail.studentCodeInClass).toBe('HV09');
    expect(res.detail.promptConfig).toEqual({
      instructionsVi: 'Viết đoạn văn 120-150 từ.',
      prompt: 'Discuss the benefits of reading.',
    });
    expect(res.detail.grade?.totalScore).toBe(8.25);
    expect(res.detail.grade?.maxScore).toBe(10);
    // Criteria deduplicated & clamped safely
    expect(res.detail.grade?.criteriaScores).toHaveLength(2);
    expect(res.detail.grade?.criteriaScores[1].score).toBe(2.5);
    // Annotation IDs deduplicated
    expect(res.detail.grade?.inlineAnnotations.map((a) => a.id)).toEqual([
      'ann-1',
      'ann-1-2',
    ]);
    expect(res.detail.grade?.modelRewrite).toContain('numerous benefits');
    expect(res.detail.grade?.overallFeedback).toContain('mạch lạc');

    // DB unavailable -> db_error
    mockGetDb.mockReturnValue(null);
    await expect(
      getStudentSubmissionDetail('sub-rel', 'student-1'),
    ).resolves.toEqual({ status: 'db_error' });
  });

  it('normalizes mixed rubric maxScores fairly and handles all-pending / non-finite edge cases in summary', () => {
    const base: Omit<StudentResultListItem, 'submissionId' | 'resultStatus' | 'grade'> = {
      assignmentId: 'asg-1',
      assignmentTitle: 'Task',
      moduleType: 'paragraph',
      attemptNo: 1,
      wordCount: 100,
      submissionStatus: 'released',
      submittedAt: '2026-12-01T08:00:00.000Z',
      classId: null,
      classCode: null,
      className: null,
      courseId: 'c-1',
      courseSlug: 'ck1',
      courseTitleVi: 'CK1',
      courseTitleEn: 'CK1',
      rubricTitle: 'Academic Paragraph Rubric',
      rubricMaxScore: 10,
      scoreDelta: null,
      previousAttemptNo: null,
    };

    const pendingSummary = computeStudentResultsSummary([
      { ...base, submissionId: 'sub-p1', resultStatus: 'pending', grade: null },
    ]);
    expect(pendingSummary.completedCount).toBe(0);
    expect(pendingSummary.averageScore).toBeNull();
    expect(pendingSummary.latestReleased).toBeNull();

    // Mixed scale: 8/10 (80%) and 60/100 (60%) => average 70% => 7 / 10
    const mixedSummary = computeStudentResultsSummary(
      [
        {
          ...base,
          submissionId: 'sub-10',
          resultStatus: 'released',
          grade: {
            id: 'g-1',
            graderType: 'teacher',
            totalScore: 8,
            maxScore: 10,
            releasedAt: '2026-12-01T08:00:00.000Z',
            annotationCount: 0,
          },
        },
        {
          ...base,
          submissionId: 'sub-100',
          resultStatus: 'released',
          grade: {
            id: 'g-2',
            graderType: 'teacher',
            totalScore: 60,
            maxScore: 100,
            releasedAt: '2026-12-01T09:00:00.000Z',
            annotationCount: 0,
          },
        },
      ],
      new Date('2026-12-02T10:00:00.000Z'),
    );
    expect(mixedSummary.averageScore).toBe(7);
    expect(mixedSummary.averageMaxScore).toBe(10);
    expect(mixedSummary.recentlyReleasedCount).toBe(2);
  });
});
