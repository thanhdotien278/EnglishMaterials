import { ForbiddenView } from '@/components/rbac/forbidden-view';
import {
  TeacherReportsClient,
  TeacherReportsError,
} from '@/components/teacher/teacher-reports-client';
import { toClientTeacherReportsPayload } from '@/lib/grading/analytics';
import { getTeacherReportsData } from '@/lib/grading/reports-service';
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

export default async function TeacherReportsPage(props?: {
  searchParams?: Promise<RawSearchParams>;
}) {
  const access = await requirePageAccess({
    callbackUrl: '/teacher/reports',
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

  const role =
    normalizeRole(access.session.user.role) === 'admin' ? 'admin' : 'teacher';
  const viewer = { id: access.session.user.id, role } as const;

  let result = await getTeacherReportsData(viewer, {
    classId: requestedClassId,
    assignmentId: requestedAssignmentId,
  });

  if (result.status === 'forbidden') {
    return <ForbiddenView />;
  }

  if (
    (result.status === 'not_found' || result.status === 'bad_request') &&
    requestedClassId &&
    requestedAssignmentId
  ) {
    result = await getTeacherReportsData(viewer, { classId: requestedClassId });
  }

  if (
    (result.status === 'not_found' || result.status === 'bad_request') &&
    (requestedClassId || requestedAssignmentId)
  ) {
    result = await getTeacherReportsData(viewer);
  }

  if (result.status === 'forbidden') {
    return <ForbiddenView />;
  }

  if (result.status !== 'ok') {
    return <TeacherReportsError />;
  }

  return (
    <TeacherReportsClient
      initialData={toClientTeacherReportsPayload(result.data)}
    />
  );
}
