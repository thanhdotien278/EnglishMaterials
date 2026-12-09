import { notFound, redirect } from 'next/navigation';
import { WritingGuideLockedView } from '@/components/writing/writing-guide-locked-view';
import {
  WritingGuideReaderClient,
  type GuideNavLink,
} from '@/components/writing/writing-guide-reader-client';
import { getAdminPreviewRole, getPreviewSession } from '@/lib/admin-preview';
import { getServerSession } from '@/lib/auth';
import { buildLoginRedirectUrl } from '@/lib/rbac-policy';
import {
  evaluateWritingGuideAccess,
  getViewerGuideScope,
  projectGuidesForHub,
} from '@/lib/writing/guides-access';
import {
  getWritingGuideBySlug,
  WRITING_GUIDES,
} from '@/lib/writing/guides-catalog';

export const dynamic = 'force-dynamic';

export default async function WritingGuideDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getWritingGuideBySlug(slug);

  if (!guide) {
    notFound();
  }

  const session = await getServerSession();
  const previewRole = await getAdminPreviewRole(session);
  const effectiveSession = getPreviewSession(session, previewRole);
  const viewerScope = await getViewerGuideScope(effectiveSession);
  const decision = evaluateWritingGuideAccess(viewerScope, guide);

  if (!decision.allowed) {
    if (decision.reason === 'unauthenticated' && previewRole === null) {
      redirect(buildLoginRedirectUrl(`/writing/guides/${guide.slug}`));
    }
    return (
      <WritingGuideLockedView
        title={guide.title}
        viewerRole={viewerScope.role}
        requiredCourseSlugs={guide.requiredCourseSlugs ?? []}
        requiredClassCodes={guide.requiredClassCodes ?? []}
      />
    );
  }

  const accessibleGuides = projectGuidesForHub(WRITING_GUIDES, viewerScope)
    .filter((summary) => !summary.locked)
    .map<GuideNavLink>((summary) => ({
      slug: summary.slug,
      title: summary.title,
    }));

  const currentIndex = accessibleGuides.findIndex(
    (entry) => entry.slug === guide.slug,
  );
  const prevGuide =
    currentIndex > 0 ? (accessibleGuides[currentIndex - 1] ?? null) : null;
  const nextGuide =
    currentIndex >= 0 && currentIndex < accessibleGuides.length - 1
      ? (accessibleGuides[currentIndex + 1] ?? null)
      : null;

  return (
    <WritingGuideReaderClient
      key={guide.slug}
      guide={guide}
      prevGuide={prevGuide}
      nextGuide={nextGuide}
    />
  );
}
