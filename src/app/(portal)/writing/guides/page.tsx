import { WritingGuidesHubClient } from '@/components/writing/writing-guides-hub-client';
import { getServerSession } from '@/lib/auth';
import {
  getViewerGuideScope,
  projectGuidesForHub,
} from '@/lib/writing/guides-access';
import { WRITING_GUIDES } from '@/lib/writing/guides-catalog';

export const dynamic = 'force-dynamic';

export default async function WritingGuidesPage() {
  const session = await getServerSession();
  const viewerScope = await getViewerGuideScope(session);
  const guides = projectGuidesForHub(WRITING_GUIDES, viewerScope);

  return (
    <WritingGuidesHubClient
      guides={guides}
      isAuthenticated={Boolean(session)}
      viewerRole={viewerScope.role}
    />
  );
}
