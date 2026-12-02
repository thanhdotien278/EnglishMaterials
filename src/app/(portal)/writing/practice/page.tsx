import { WritingPracticeHubClient } from '@/components/writing/writing-practice-hub-client';
import { StateFeedback } from '@/components/ui/state-feedback';
import { getMessage } from '@/lib/i18n/messages';
import { normalizeRole } from '@/lib/navigation';
import { requirePageAccess } from '@/lib/rbac';
import type { AuthenticatedRole } from '@/lib/rbac-policy';
import { listWritingPracticeHubData } from '@/lib/writing/practice-service';

export const dynamic = 'force-dynamic';

export default async function WritingPracticePage() {
  const access = await requirePageAccess({ callbackUrl: '/writing/practice' });
  const role = normalizeRole(access.session.user.role);
  if (role === 'guest') {
    return null;
  }

  const result = await listWritingPracticeHubData({
    id: access.session.user.id,
    role: role as AuthenticatedRole,
  });

  if (result.status !== 'ok') {
    return (
      <StateFeedback
        kind="error"
        title={getMessage('vi', 'writing.practice.loadErrorTitle')}
        description={getMessage('vi', 'writing.practice.loadErrorDesc')}
      />
    );
  }

  return <WritingPracticeHubClient data={result.data} viewerRole={role} />;
}
