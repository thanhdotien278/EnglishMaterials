import { WritingGuidesHubClient } from '@/components/writing/writing-guides-hub-client';
import { getAdminPreviewRole, getPreviewSession } from '@/lib/admin-preview';
import { getServerSession } from '@/lib/auth';
import {
  getViewerGuideScope,
  projectGuidesForHub,
} from '@/lib/writing/guides-access';
import { WRITING_GUIDES } from '@/lib/writing/guides-catalog';

export const dynamic = 'force-dynamic';

export default async function WritingGuidesPage() {
  const session = await getServerSession();
  const previewRole = await getAdminPreviewRole(session);
  const effectiveSession = getPreviewSession(session, previewRole);
  const viewerScope = await getViewerGuideScope(effectiveSession);
  const guides = projectGuidesForHub(WRITING_GUIDES, viewerScope);

  return (
    <WritingGuidesHubClient
      guides={guides}
      isAuthenticated={Boolean(effectiveSession)}
      viewerRole={viewerScope.role}
    />
  );
}
