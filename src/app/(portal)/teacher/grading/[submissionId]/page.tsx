import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { WorkspacePlaceholder } from '@/components/rbac/workspace-placeholder';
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

  return (
    <WorkspacePlaceholder
      titleKey="nav.teacherGrading"
      descKey="workspace.teacherGradingDesc"
    />
  );
}
