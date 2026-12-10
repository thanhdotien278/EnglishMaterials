import { ForbiddenView } from '@/components/rbac/forbidden-view';
import {
  TeacherGradingError,
  TeacherGradingNotFound,
} from '@/components/teacher/teacher-grading-error';
import { TeacherGradingWorkspaceClient } from '@/components/teacher/teacher-grading-workspace-client';
import { getPublicAiGradingOptions } from '@/lib/ai/runtime-config';
import { getTeacherSubmissionDetail } from '@/lib/grading/workspace-service';
import { normalizeRole } from '@/lib/navigation';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export default async function TeacherGradingDetailPage({
  params,
}: {
  params: Promise<{ submissionId: string }>;
}) {
  const { submissionId } = await params;
  const access = await requirePageAccess({
    callbackUrl: `/teacher/grading/${submissionId}`,
    allowedRoles: ['teacher', 'admin'],
  });
  if (!access.ok) {
    return <ForbiddenView />;
  }

  const role =
    normalizeRole(access.session.user.role) === 'admin' ? 'admin' : 'teacher';

  const [result, aiOptions] = await Promise.all([
    getTeacherSubmissionDetail(
      { id: access.session.user.id, role },
      submissionId,
    ),
    getPublicAiGradingOptions(),
  ]);

  if (result.status === 'forbidden') {
    return <ForbiddenView />;
  }

  if (result.status === 'db_error') {
    return <TeacherGradingError />;
  }

  if (result.status === 'not_found') {
    return <TeacherGradingNotFound />;
  }

  return (
    <TeacherGradingWorkspaceClient
      key={result.detail.submissionId}
      detail={result.detail}
      aiOptions={aiOptions}
      actorRole={role}
    />
  );
}
