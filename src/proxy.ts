import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';
import { isPublicRegistrationEnabled } from '@/lib/auth-helpers';
import {
  buildLoginRedirectUrl,
  getRoutePolicy,
  normalizePolicyPathname,
  NO_STORE_HEADERS,
} from '@/lib/rbac-policy';
import {
  evaluateStagingBasicAuth,
  STAGING_ROBOTS_HEADER,
} from '@/lib/staging-auth';

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const fullPath = `${pathname}${request.nextUrl.search}`;
  const normalizedPathname = normalizePolicyPathname(pathname);
  const policy = getRoutePolicy(pathname);

  const stagingAuth = evaluateStagingBasicAuth(
    request,
    normalizedPathname,
    policy.kind,
  );
  if (stagingAuth.response) {
    return stagingAuth.response;
  }

  const finalizeResponse = (response: NextResponse): NextResponse => {
    if (stagingAuth.enabled) {
      response.headers.set('X-Robots-Tag', STAGING_ROBOTS_HEADER);
    }
    return response;
  };

  if (
    !isPublicRegistrationEnabled() &&
    normalizedPathname &&
    (normalizedPathname === '/api/auth/sign-up' ||
      normalizedPathname.startsWith('/api/auth/sign-up/'))
  ) {
    return finalizeResponse(
      NextResponse.json(
        { error: 'REGISTRATION_DISABLED' },
        { status: 403, headers: NO_STORE_HEADERS },
      ),
    );
  }

  // Always overwrite x-pathname so Server Component pages/layouts read a trusted callbackUrl
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-pathname', fullPath);

  if (policy.access === 'public') {
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    if (pathname === '/account-inactive') {
      response.headers.set('Cache-Control', NO_STORE_HEADERS['Cache-Control']);
    }
    return finalizeResponse(response);
  }

  const sessionCookie = getSessionCookie(request);
  if (!sessionCookie) {
    if (policy.kind === 'api') {
      return finalizeResponse(
        NextResponse.json(
          { error: 'UNAUTHORIZED' },
          { status: 401, headers: NO_STORE_HEADERS },
        ),
      );
    }

    return finalizeResponse(
      NextResponse.redirect(
        new URL(buildLoginRedirectUrl(fullPath), request.url),
        { headers: NO_STORE_HEADERS },
      ),
    );
  }

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set('Cache-Control', NO_STORE_HEADERS['Cache-Control']);
  return finalizeResponse(response);
}

export const config = {
  matcher: [
    '/api/:path*',
    '/teacher/:path*',
    '/admin/:path*',
    '/my-results/:path*',
    '/profile/:path*',
    '/writing/practice/:path*',
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
