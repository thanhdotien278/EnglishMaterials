import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';
import {
  buildLoginRedirectUrl,
  getRoutePolicy,
  NO_STORE_HEADERS,
} from '@/lib/rbac-policy';

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const fullPath = `${pathname}${request.nextUrl.search}`;
  const policy = getRoutePolicy(pathname);

  // Always overwrite x-pathname so Server Component pages/layouts read a trusted callbackUrl
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-pathname', fullPath);

  if (policy.access === 'public') {
    return NextResponse.next({
      request: { headers: requestHeaders },
    });
  }

  const sessionCookie = getSessionCookie(request);
  if (!sessionCookie) {
    if (policy.kind === 'api') {
      return NextResponse.json(
        { error: 'UNAUTHORIZED' },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.redirect(
      new URL(buildLoginRedirectUrl(fullPath), request.url),
      { headers: NO_STORE_HEADERS },
    );
  }

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set('Cache-Control', NO_STORE_HEADERS['Cache-Control']);
  return response;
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
