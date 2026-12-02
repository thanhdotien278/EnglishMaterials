import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { TeacherGradingClient } from '@/components/teacher/teacher-grading-client';
import { TeacherGradingError } from '@/components/teacher/teacher-grading-error';
import {
  isQueueSubmissionStatus,
  type QueueSubmissionStatus,
} from '@/lib/grading/queue';
import { listTeacherGradingWorkspace } from '@/lib/grading/queue-queries';
import { normalizeRole } from '@/lib/navigation';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

type RawSearchParams = Record<string, string | string[] | undefined>;

function pickSingleParam(
  params: RawSearchParams,
  key: string,
): string | undefined {
  const raw = params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

export default async function TeacherGradingPage(props?: {
  searchParams?: Promise<RawSearchParams>;
}) {
  const access = await requirePageAccess({
    callbackUrl: '/teacher/grading',
    allowedRoles: ['teacher', 'admin'],
  });
  if (!access.ok) {
    return <ForbiddenView />;
  }

  const resolvedParams = props?.searchParams ? await props.searchParams : {};
  const requestedClassId = pickSingleParam(resolvedParams, 'classId');
  const requestedAssignmentId = pickSingleParam(
    resolvedParams,
    'assignmentId',
  );
  const rawStatus = pickSingleParam(resolvedParams, 'status');
  const requestedStatus: 'all' | QueueSubmissionStatus =
    rawStatus && isQueueSubmissionStatus(rawStatus) ? rawStatus : 'all';
  const rawFlagged = pickSingleParam(resolvedParams, 'flagged');
  const requestedFlagged = rawFlagged === 'true' || rawFlagged === '1';

  const role =
    normalizeRole(access.session.user.role) === 'admin' ? 'admin' : 'teacher';

  const workspace = await listTeacherGradingWorkspace({
    id: access.session.user.id,
    role,
  });

  if (workspace.status === 'forbidden') {
    return <ForbiddenView />;
  }

  if (workspace.status === 'db_error') {
    return <TeacherGradingError />;
  }

  if (
    requestedClassId &&
    requestedClassId !== 'all' &&
    role === 'teacher' &&
    !workspace.classes.some((item) => item.id === requestedClassId)
  ) {
    return <ForbiddenView />;
  }

  return (
    <TeacherGradingClient
      initialClasses={workspace.classes}
      rubrics={workspace.rubrics}
      initialAssignments={workspace.assignments}
      initialSubmissions={workspace.submissions}
      initialFilters={{
        classId: requestedClassId ?? 'all',
        assignmentId: requestedAssignmentId ?? 'all',
        status: requestedStatus,
        flaggedOnly: requestedFlagged,
      }}
    />
  );
}
