import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { WritingPracticeErrorFeedback } from '@/components/writing/writing-practice-error-feedback';
import { WritingPracticeHubClient } from '@/components/writing/writing-practice-hub-client';
import { normalizeRole } from '@/lib/navigation';
import { requirePageAccess } from '@/lib/rbac';
import type { AuthenticatedRole } from '@/lib/rbac-policy';
import { listWritingPracticeHubData } from '@/lib/writing/practice-service';

export const dynamic = 'force-dynamic';

export default async function WritingPracticePage() {
  const access = await requirePageAccess({ callbackUrl: '/writing/practice' });
  const role = normalizeRole(access.session.user.role);
  if (role === 'guest') {
    return <ForbiddenView />;
  }

  const result = await listWritingPracticeHubData({
    id: access.session.user.id,
    role: role as AuthenticatedRole,
  });

  if (result.status !== 'ok') {
    return <WritingPracticeErrorFeedback />;
  }

  return <WritingPracticeHubClient data={result.data} viewerRole={role} />;
}
