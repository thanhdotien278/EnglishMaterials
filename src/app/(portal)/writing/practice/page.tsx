import { WorkspacePlaceholder } from '@/components/rbac/workspace-placeholder';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export default async function WritingPracticePage() {
  await requirePageAccess({ callbackUrl: '/writing/practice' });

  return (
    <WorkspacePlaceholder
      titleKey="nav.writingPractice"
      descKey="workspace.writingPracticeDesc"
    />
  );
}
