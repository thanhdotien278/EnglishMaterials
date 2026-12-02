import { notFound } from 'next/navigation';
import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { StateFeedback } from '@/components/ui/state-feedback';
import { WritingPracticeWorkspaceClient } from '@/components/writing/writing-practice-workspace-client';
import { getMessage } from '@/lib/i18n/messages';
import { normalizeRole } from '@/lib/navigation';
import { requirePageAccess } from '@/lib/rbac';
import type { AuthenticatedRole } from '@/lib/rbac-policy';
import { getWritingPracticeWorkspace } from '@/lib/writing/practice-service';

export const dynamic = 'force-dynamic';

export default async function WritingPracticeAssignmentPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const { assignmentId } = await params;
  const access = await requirePageAccess({
    callbackUrl: `/writing/practice/${encodeURIComponent(assignmentId)}`,
  });

  const role = normalizeRole(access.session.user.role);
  if (role === 'guest') {
    return <ForbiddenView />;
  }

  const result = await getWritingPracticeWorkspace(
    {
      id: access.session.user.id,
      role: role as AuthenticatedRole,
    },
    assignmentId,
  );

  if (result.status === 'not_found') {
    notFound();
  }

  if (result.status === 'forbidden') {
    return <ForbiddenView />;
  }

  if (result.status === 'db_error') {
    return (
      <StateFeedback
        kind="error"
        title={getMessage('vi', 'writing.practice.loadErrorTitle')}
        description={getMessage('vi', 'writing.practice.loadErrorDesc')}
      />
    );
  }

  return (
    <WritingPracticeWorkspaceClient
      key={`${result.workspace.assignment.id}:${result.workspace.attemptNo}`}
      workspace={result.workspace}
    />
  );
}
