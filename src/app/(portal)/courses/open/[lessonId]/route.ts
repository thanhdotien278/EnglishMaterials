import { NextResponse } from 'next/server';
import { getAdminPreviewRole, getPreviewSession } from '@/lib/admin-preview';
import { getServerSession } from '@/lib/auth';
import {
  buildLegacyResourceUrl,
  findLegacyResourceById,
  INTERNAL_RESOURCE_URL_BY_ID,
} from '@/lib/courses/legacy-resources';
import { getCourseHubViewerScope } from '@/lib/courses/queries';
import {
  evaluateLessonAccess,
  getLessonForOpenById,
  type LessonRecord,
} from '@/lib/lessons/queries';
import {
  buildLessonOpenPath,
  isAllowedLessonTargetUrl,
  isInternalLessonUrl,
  isLessonOpenPathname,
} from '@/lib/lessons/validation';
import { buildLoginRedirectUrl } from '@/lib/rbac';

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

function prefersHtmlNavigation(request: Request): boolean {
  const dest = request.headers.get('sec-fetch-dest')?.toLowerCase() ?? '';
  if (dest) {
    return dest === 'document';
  }
  const accept = request.headers.get('accept')?.toLowerCase() ?? '';
  return accept.includes('text/html');
}

export async function GET(request: Request, context: OpenLessonRouteContext) {
  const { lessonId } = await context.params;
  const trimmedId = lessonId?.trim() ?? '';
  if (!trimmedId || trimmedId.length > MAX_LESSON_ID_LENGTH) {
    return NextResponse.json(
      { error: 'LESSON_NOT_FOUND' },
      { status: 404, headers: REDIRECT_SECURITY_HEADERS },
    );
  }

  const session = await getServerSession();
  if (session && session.user.isActive === false) {
    if (prefersHtmlNavigation(request)) {
      return NextResponse.redirect(new URL('/account-inactive', request.url), {
        status: 302,
        headers: REDIRECT_SECURITY_HEADERS,
      });
    }
    return NextResponse.json(
      { error: 'ACCOUNT_INACTIVE' },
      { status: 403, headers: REDIRECT_SECURITY_HEADERS },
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
      { status: 404, headers: REDIRECT_SECURITY_HEADERS },
    );
  } else if (lookup.status === 'error') {
    return NextResponse.json(
      { error: 'DATABASE_UNAVAILABLE' },
      { status: 503, headers: REDIRECT_SECURITY_HEADERS },
    );
  } else {
    const legacy = findLegacyResourceById(trimmedId);
    if (!legacy) {
      return NextResponse.json(
        { error: 'LESSON_NOT_FOUND' },
        { status: 404, headers: REDIRECT_SECURITY_HEADERS },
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
    targetUrl =
      INTERNAL_RESOURCE_URL_BY_ID[legacy.id] ??
      buildLegacyResourceUrl(legacy.legacySlug);
  }

  const { canOpen, lockReason } =
    accessTarget.accessScope === 'public'
      ? { canOpen: true, lockReason: null }
      : evaluateLessonAccess(
          accessTarget,
          await getCourseHubViewerScope(effectiveSession),
        );

  if (!canOpen) {
    if (lockReason === 'unauthenticated') {
      if (prefersHtmlNavigation(request) && !session) {
        return NextResponse.redirect(
          new URL(
            buildLoginRedirectUrl(buildLessonOpenPath(trimmedId)),
            request.url,
          ),
          { status: 302, headers: REDIRECT_SECURITY_HEADERS },
        );
      }
      return NextResponse.json(
        { error: 'UNAUTHORIZED' },
        { status: 401, headers: REDIRECT_SECURITY_HEADERS },
      );
    }
    return NextResponse.json(
      { error: 'FORBIDDEN' },
      { status: 403, headers: REDIRECT_SECURITY_HEADERS },
    );
  }

  const normalizedUrl = targetUrl.trim();
  if (!isAllowedLessonTargetUrl(normalizedUrl)) {
    return NextResponse.json(
      { error: 'INVALID_URL' },
      { status: 400, headers: REDIRECT_SECURITY_HEADERS },
    );
  }

  let destination: URL | string;
  if (isInternalLessonUrl(normalizedUrl)) {
    destination = new URL(normalizedUrl, request.url);
  } else {
    const parsed = new URL(normalizedUrl);
    const requestOrigin = new URL(request.url).origin;
    let authOrigin: string | null = null;
    if (process.env.BETTER_AUTH_URL) {
      try {
        authOrigin = new URL(process.env.BETTER_AUTH_URL).origin;
      } catch {
        authOrigin = null;
      }
    }
    if (
      (parsed.origin === requestOrigin ||
        (authOrigin !== null && parsed.origin === authOrigin)) &&
      isLessonOpenPathname(parsed.pathname)
    ) {
      return NextResponse.json(
        { error: 'INVALID_URL' },
        { status: 400, headers: REDIRECT_SECURITY_HEADERS },
      );
    }
    destination = normalizedUrl;
  }

  return NextResponse.redirect(destination, {
    status: 302,
    headers: REDIRECT_SECURITY_HEADERS,
  });
}
