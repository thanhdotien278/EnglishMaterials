import { NextResponse } from 'next/server';
import { listClassesForUser } from '@/lib/classes/queries';
import {
  isQueueSubmissionStatus,
  type QueueSubmissionStatus,
} from '@/lib/grading/queue';
import { listTeacherGradingWorkspace } from '@/lib/grading/queue-queries';
import { normalizeRole } from '@/lib/navigation';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  requireTeacherForClass,
  toAuthErrorResponse,
} from '@/lib/rbac';

export async function GET(request: Request) {
  try {
    const session = await requireRole(['teacher', 'admin']);
    const role =
      normalizeRole(session.user.role) === 'admin' ? 'admin' : 'teacher';

    const { searchParams } = new URL(request.url);
    const rawClassId = searchParams.get('classId')?.trim();
    const classId =
      rawClassId && rawClassId !== 'all' ? rawClassId : undefined;
    const rawAssignmentId = searchParams.get('assignmentId')?.trim();
    const assignmentId =
      rawAssignmentId && rawAssignmentId !== 'all'
        ? rawAssignmentId
        : undefined;
    const rawStatus = searchParams.get('status')?.trim();
    const rawFlagged = searchParams.get('flagged')?.trim();

    let statusFilter: QueueSubmissionStatus | undefined;
    if (rawStatus && rawStatus !== 'all') {
      if (!isQueueSubmissionStatus(rawStatus)) {
        return NextResponse.json(
          { error: 'VALIDATION_ERROR' },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
      statusFilter = rawStatus;
    }

    const classResult = await listClassesForUser({
      id: session.user.id,
      role,
    });
    if (classResult.status === 'error') {
      return NextResponse.json(
        { error: 'DATABASE_UNAVAILABLE' },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    if (classId) {
      await requireTeacherForClass(classId, {
        assignedClassIds: classResult.classes.map((item) => item.id),
      });
    }

    const flaggedOnly = rawFlagged === 'true' || rawFlagged === '1';

    const result = await listTeacherGradingWorkspace(
      { id: session.user.id, role },
      {
        classId,
        assignmentId,
        status: statusFilter,
        flaggedOnly,
        preloadedClasses: classResult.classes,
      },
    );

    if (result.status === 'forbidden') {
      return NextResponse.json(
        { error: 'FORBIDDEN' },
        { status: 403, headers: NO_STORE_HEADERS },
      );
    }

    if (result.status === 'db_error') {
      return NextResponse.json(
        { error: 'DATABASE_UNAVAILABLE' },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      {
        classes: result.classes,
        rubrics: result.rubrics,
        assignments: result.assignments,
        submissions: result.submissions,
        summary: result.summary,
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    throw error;
  }
}
