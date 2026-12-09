import { NextResponse } from 'next/server';
import { getAdminPreviewRole, getPreviewSession } from '@/lib/admin-preview';
import { getServerSession } from '@/lib/auth';
import {
  buildLegacyResourceUrl,
  findLegacyResourceById,
} from '@/lib/courses/legacy-resources';
import { getCourseHubViewerScope } from '@/lib/courses/queries';
import {
  evaluateLessonAccess,
  getLessonForOpenById,
  type LessonRecord,
} from '@/lib/lessons/queries';
import { isInternalLessonUrl, isSafeLessonUrl } from '@/lib/lessons/validation';
import { NO_STORE_HEADERS } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

const MAX_LESSON_ID_LENGTH = 200;

const REDIRECT_SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
} as const;

interface OpenLessonRouteContext {
  params: Promise<{ lessonId: string }>;
}

export async function GET(request: Request, context: OpenLessonRouteContext) {
  const { lessonId } = await context.params;
  const trimmedId = lessonId?.trim() ?? '';
  if (!trimmedId || trimmedId.length > MAX_LESSON_ID_LENGTH) {
    return NextResponse.json(
      { error: 'LESSON_NOT_FOUND' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  const session = await getServerSession();
  if (session && session.user.isActive === false) {
    return NextResponse.json(
      { error: 'ACCOUNT_INACTIVE' },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const previewRole = await getAdminPreviewRole(session);
  const effectiveSession = getPreviewSession(session, previewRole);

  const lookup = await getLessonForOpenById(trimmedId);
  let targetUrl: string;
  let accessTarget: Pick<
    LessonRecord,
    | 'accessScope'
    | 'courseSlug'
    | 'allowedCourseSlugs'
    | 'allowedClassIds'
    | 'allowedUserIds'
  >;

  if (lookup.status === 'ok') {
    accessTarget = lookup.lesson;
    targetUrl = lookup.lesson.url;
  } else if (lookup.status === 'not_found') {
    return NextResponse.json(
      { error: 'LESSON_NOT_FOUND' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  } else {
    const legacy = findLegacyResourceById(trimmedId);
    if (!legacy) {
      return NextResponse.json(
        {
          error:
            lookup.status === 'error'
              ? 'DATABASE_UNAVAILABLE'
              : 'LESSON_NOT_FOUND',
        },
        {
          status: lookup.status === 'error' ? 503 : 404,
          headers: NO_STORE_HEADERS,
        },
      );
    }

    accessTarget = {
      accessScope: legacy.isPublic ? 'public' : 'course',
      courseSlug: legacy.courseSlug,
      allowedCourseSlugs: legacy.allowedCourseSlugs
        ? [...legacy.allowedCourseSlugs]
        : [],
      allowedClassIds: [],
      allowedUserIds: [],
    };
    targetUrl = buildLegacyResourceUrl(legacy.legacySlug);
  }

  const viewerScope = await getCourseHubViewerScope(effectiveSession);
  const { canOpen, lockReason } = evaluateLessonAccess(
    accessTarget,
    viewerScope,
  );

  if (!canOpen) {
    if (lockReason === 'unauthenticated') {
      return NextResponse.json(
        { error: 'UNAUTHORIZED' },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }
    return NextResponse.json(
      { error: 'FORBIDDEN' },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const normalizedUrl = targetUrl.trim();
  if (!isSafeLessonUrl(normalizedUrl)) {
    return NextResponse.json(
      { error: 'INVALID_URL' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const destination = isInternalLessonUrl(normalizedUrl)
    ? new URL(normalizedUrl, request.url)
    : normalizedUrl;

  return NextResponse.redirect(destination, {
    status: 302,
    headers: REDIRECT_SECURITY_HEADERS,
  });
}
