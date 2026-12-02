import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  assignments,
  classEnrollments,
  grades,
  rubrics,
  submissions,
  user,
  type AssignmentStatus,
  type CriterionScore,
  type GraderType,
  type InlineAnnotation,
  type RubricCriterion,
  type RubricErrorCode,
  type SubmissionStatus,
} from '@/db/schema';
import { listClassesForUser, type ClassItem } from '@/lib/classes/queries';
import {
  buildClassAssignmentReport,
  type ReportAssignmentOption,
  type ReportClassOption,
  type ReportEnrollmentInput,
  type ReportGradeInput,
  type ReportRubricDetail,
  type ReportSubmissionInput,
  type TeacherReportsPayload,
} from '@/lib/grading/analytics';

export type TeacherReportsResult =
  | { status: 'ok'; data: TeacherReportsPayload }
  | { status: 'forbidden' }
  | { status: 'not_found'; code: 'CLASS_NOT_FOUND' | 'ASSIGNMENT_NOT_FOUND' }
  | { status: 'bad_request'; code: 'ASSIGNMENT_CLASS_MISMATCH' }
  | { status: 'db_error' };

function toIsoString(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : String(value);
}

function toRequiredIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapClassOption(item: ClassItem): ReportClassOption {
  return {
    id: item.id,
    code: item.code,
    name: item.name,
    term: item.term,
    courseTitleVi: item.courseTitleVi,
    courseTitleEn: item.courseTitleEn,
    isActive: item.isActive,
  };
}

function normalizeObjectArray<T extends object>(value: unknown): T[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    (item): item is T =>
      Boolean(item) && typeof item === 'object' && !Array.isArray(item),
  );
}

/**
 * Loads class/assignment options and computed analytics report for a teacher or admin.
 */
export async function getTeacherReportsData(
  viewer: { id: string; role: 'teacher' | 'admin' },
  options: {
    classId?: string;
    assignmentId?: string;
    preloadedClasses?: ClassItem[];
  } = {},
): Promise<TeacherReportsResult> {
  const db = getDb();
  if (!db) {
    return { status: 'db_error' };
  }

  try {
    let accessibleClasses = options.preloadedClasses;
    if (!accessibleClasses) {
      const classResult = await listClassesForUser(viewer);
      if (classResult.status === 'error') {
        return { status: 'db_error' };
      }
      accessibleClasses = classResult.classes;
    }

    const classOptions = accessibleClasses.map(mapClassOption);
    const accessibleClassIds = new Set(classOptions.map((item) => item.id));

    const requestedClassId = options.classId?.trim() || undefined;
    const requestedAssignmentId = options.assignmentId?.trim() || undefined;

    if (requestedClassId && !accessibleClassIds.has(requestedClassId)) {
      return viewer.role === 'teacher'
        ? { status: 'forbidden' }
        : { status: 'not_found', code: 'CLASS_NOT_FOUND' };
    }

    let selectedClassId: string | null = requestedClassId ?? null;

    if (requestedAssignmentId) {
      const targetRows = await db
        .select({
          id: assignments.id,
          classId: assignments.classId,
        })
        .from(assignments)
        .where(eq(assignments.id, requestedAssignmentId))
        .limit(1);

      const targetAssignment = targetRows[0];
      if (!targetAssignment || !targetAssignment.classId) {
        return { status: 'not_found', code: 'ASSIGNMENT_NOT_FOUND' };
      }

      if (
        viewer.role === 'teacher' &&
        !accessibleClassIds.has(targetAssignment.classId)
      ) {
        return { status: 'forbidden' };
      }

      if (requestedClassId && targetAssignment.classId !== requestedClassId) {
        return { status: 'bad_request', code: 'ASSIGNMENT_CLASS_MISMATCH' };
      }

      if (!accessibleClassIds.has(targetAssignment.classId)) {
        return { status: 'not_found', code: 'CLASS_NOT_FOUND' };
      }

      selectedClassId = targetAssignment.classId;
    }

    if (!selectedClassId) {
      selectedClassId = classOptions[0]?.id ?? null;
    }

    if (!selectedClassId) {
      return {
        status: 'ok',
        data: {
          classes: classOptions,
          selectedClassId: null,
          assignments: [],
          selectedAssignmentId: null,
          report: null,
        },
      };
    }

    const selectedClass = classOptions.find(
      (item) => item.id === selectedClassId,
    );
    if (!selectedClass) {
      return { status: 'not_found', code: 'CLASS_NOT_FOUND' };
    }

    const assignmentRows = await db
      .select({
        id: assignments.id,
        classId: assignments.classId,
        title: assignments.title,
        moduleType: assignments.moduleType,
        status: assignments.status,
        allowRevision: assignments.allowRevision,
        maxAttempts: assignments.maxAttempts,
        rubricId: assignments.rubricId,
        rubricCode: rubrics.code,
        rubricTitle: rubrics.title,
        rubricMaxScore: rubrics.maxScore,
        rubricCriteria: rubrics.criteria,
        rubricErrorCodes: rubrics.errorCodes,
        updatedAt: assignments.updatedAt,
        createdAt: assignments.createdAt,
      })
      .from(assignments)
      .innerJoin(rubrics, eq(assignments.rubricId, rubrics.id))
      .where(eq(assignments.classId, selectedClassId))
      .orderBy(desc(assignments.updatedAt), desc(assignments.createdAt));

    const assignmentOptions: ReportAssignmentOption[] = assignmentRows
      .filter((row): row is typeof row & { classId: string } =>
        Boolean(row.classId),
      )
      .map((row) => ({
        id: row.id,
        classId: row.classId,
        title: row.title,
        moduleType: row.moduleType,
        status: row.status as AssignmentStatus,
        allowRevision: Boolean(row.allowRevision),
        maxAttempts: row.maxAttempts,
        rubricId: row.rubricId,
        rubricCode: row.rubricCode,
        rubricTitle: row.rubricTitle,
        rubricMaxScore: Number(row.rubricMaxScore),
        updatedAt: toRequiredIsoString(row.updatedAt),
      }));

    if (assignmentOptions.length === 0) {
      if (requestedAssignmentId) {
        return { status: 'not_found', code: 'ASSIGNMENT_NOT_FOUND' };
      }
      return {
        status: 'ok',
        data: {
          classes: classOptions,
          selectedClassId,
          assignments: [],
          selectedAssignmentId: null,
          report: null,
        },
      };
    }

    const selectedAssignmentRow = requestedAssignmentId
      ? assignmentRows.find((row) => row.id === requestedAssignmentId)
      : assignmentRows[0];

    const selectedAssignmentOption = requestedAssignmentId
      ? assignmentOptions.find((item) => item.id === requestedAssignmentId)
      : assignmentOptions[0];

    if (!selectedAssignmentRow || !selectedAssignmentOption) {
      return { status: 'not_found', code: 'ASSIGNMENT_NOT_FOUND' };
    }

    const rubricDetail: ReportRubricDetail = {
      id: selectedAssignmentRow.rubricId,
      code: selectedAssignmentRow.rubricCode,
      title: selectedAssignmentRow.rubricTitle,
      maxScore: Number(selectedAssignmentRow.rubricMaxScore),
      criteria: normalizeObjectArray<RubricCriterion>(
        selectedAssignmentRow.rubricCriteria,
      ),
      errorCodes: normalizeObjectArray<RubricErrorCode>(
        selectedAssignmentRow.rubricErrorCodes,
      ),
    };

    const enrollmentRows = await db
      .select({
        studentId: classEnrollments.userId,
        studentName: user.name,
        studentUsername: user.username,
        studentCodeInClass: classEnrollments.studentCodeInClass,
        userStudentCode: user.studentCode,
      })
      .from(classEnrollments)
      .innerJoin(user, eq(classEnrollments.userId, user.id))
      .where(
        and(
          eq(classEnrollments.classId, selectedClassId),
          eq(classEnrollments.status, 'active'),
        ),
      )
      .orderBy(asc(classEnrollments.studentCodeInClass), asc(user.name));

    const enrollments: ReportEnrollmentInput[] = enrollmentRows.map((row) => ({
      studentId: row.studentId,
      studentName: row.studentName,
      studentUsername: row.studentUsername ?? null,
      studentCode:
        row.studentCodeInClass?.trim() || row.userStudentCode?.trim() || null,
    }));

    const submissionRows = await db
      .select({
        submissionId: submissions.id,
        assignmentId: submissions.assignmentId,
        studentId: submissions.studentId,
        studentName: user.name,
        studentUsername: user.username,
        studentCodeInClass: classEnrollments.studentCodeInClass,
        userStudentCode: user.studentCode,
        attemptNo: submissions.attemptNo,
        status: submissions.status,
        wordCount: submissions.wordCount,
        isFlagged: submissions.isFlagged,
        submittedAt: submissions.submittedAt,
      })
      .from(submissions)
      .innerJoin(user, eq(submissions.studentId, user.id))
      .leftJoin(
        classEnrollments,
        and(
          eq(classEnrollments.classId, selectedClassId),
          eq(classEnrollments.userId, submissions.studentId),
        ),
      )
      .where(
        and(
          eq(submissions.assignmentId, selectedAssignmentOption.id),
          ne(submissions.status, 'draft'),
        ),
      )
      .orderBy(asc(submissions.attemptNo), asc(submissions.submittedAt));

    const mappedSubmissions: ReportSubmissionInput[] = submissionRows.map(
      (row) => ({
        submissionId: row.submissionId,
        assignmentId: row.assignmentId,
        studentId: row.studentId,
        studentName: row.studentName,
        studentUsername: row.studentUsername ?? null,
        studentCode:
          row.studentCodeInClass?.trim() || row.userStudentCode?.trim() || null,
        attemptNo: row.attemptNo,
        status: row.status as SubmissionStatus,
        wordCount: row.wordCount,
        isFlagged: Boolean(row.isFlagged),
        submittedAt: toIsoString(row.submittedAt),
      }),
    );

    const submissionIds = mappedSubmissions.map((item) => item.submissionId);
    const gradeRows =
      submissionIds.length > 0
        ? await db
            .select({
              submissionId: grades.submissionId,
              graderType: grades.graderType,
              totalScore: grades.totalScore,
              maxScore: grades.maxScore,
              criteriaScores: grades.criteriaScores,
              inlineAnnotations: grades.inlineAnnotations,
              isReleased: grades.isReleased,
              releasedAt: grades.releasedAt,
            })
            .from(grades)
            .where(inArray(grades.submissionId, submissionIds))
        : [];

    const mappedGrades: ReportGradeInput[] = gradeRows.flatMap((row) => {
      const totalScore = Number(row.totalScore);
      const maxScore = Number(row.maxScore);
      if (!Number.isFinite(totalScore) || !Number.isFinite(maxScore) || maxScore <= 0) {
        return [];
      }
      return [
        {
          submissionId: row.submissionId,
          graderType: row.graderType as GraderType,
          totalScore,
          maxScore,
          criteriaScores: normalizeObjectArray<CriterionScore>(
            row.criteriaScores,
          ),
          inlineAnnotations: normalizeObjectArray<InlineAnnotation>(
            row.inlineAnnotations,
          ),
          isReleased: Boolean(row.isReleased),
          releasedAt: toIsoString(row.releasedAt),
        },
      ];
    });

    const report = buildClassAssignmentReport({
      classInfo: selectedClass,
      assignment: selectedAssignmentOption,
      rubric: rubricDetail,
      enrollments,
      submissions: mappedSubmissions,
      grades: mappedGrades,
    });

    return {
      status: 'ok',
      data: {
        classes: classOptions,
        selectedClassId,
        assignments: assignmentOptions,
        selectedAssignmentId: selectedAssignmentOption.id,
        report,
      },
    };
  } catch (error) {
    console.error('[teacher-reports] Failed to load reports:', error);
    return { status: 'db_error' };
  }
}
