import { sanitizeCallbackUrl } from '@/lib/auth-helpers';
import {
  matchesRoutePrefix,
  normalizeRole,
  type UserRole,
} from '@/lib/navigation';

export type AuthenticatedRole = Exclude<UserRole, 'guest'>;
export type RouteAccessLevel = 'public' | 'authenticated' | 'teacher' | 'admin';

export interface RoutePolicy {
  kind: 'page' | 'api';
  access: RouteAccessLevel;
  allowedRoles: readonly AuthenticatedRole[] | null;
}

export const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' } as const;

export const AUTHENTICATED_ROLES: readonly AuthenticatedRole[] = [
  'student',
  'teacher',
  'admin',
];
export const TEACHER_ROLES: readonly AuthenticatedRole[] = ['teacher', 'admin'];
export const ADMIN_ROLES: readonly AuthenticatedRole[] = ['admin'];

const PUBLIC_API_PREFIXES = ['/api/auth', '/api/health'] as const;
const TEACHER_API_PREFIXES = ['/api/teacher', '/api/grading', '/api/reports'] as const;
const ADMIN_API_PREFIXES = ['/api/admin'] as const;
const AUTHENTICATED_PAGE_PREFIXES = [
  '/profile',
  '/my-results',
  '/writing/practice',
] as const;

/**
 * Normalizes a URL pathname for RBAC matching:
 * iteratively decodes percent-encoding (fail-closed on malformed encoding),
 * rejects backslashes/control chars, collapses slashes, resolves dot-segments, and lowercases.
 */
export function normalizePolicyPathname(rawPathname: string): string | null {
  if (!rawPathname || /[\x00-\x1f\x7f]/.test(rawPathname)) {
    return null;
  }

  let decoded = rawPathname;
  for (let pass = 0; pass < 3; pass++) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) {
        break;
      }
      decoded = next;
    } catch {
      return null;
    }
  }

  if (decoded.includes('\\') || /[\x00-\x1f\x7f]/.test(decoded)) {
    return null;
  }

  const collapsed = decoded.replace(/\/{2,}/g, '/');
  const prefixed = collapsed.startsWith('/') ? collapsed : `/${collapsed}`;

  try {
    const resolved = new URL(prefixed, 'http://localhost').pathname;
    return resolved.replace(/\/{2,}/g, '/').toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Resolves the server-side access policy for any page or API pathname.
 * API routes and malformed paths fail closed.
 */
export function getRoutePolicy(pathname: string): RoutePolicy {
  const normalized = normalizePolicyPathname(pathname);
  if (normalized === null) {
    return {
      kind: pathname.toLowerCase().includes('/api') ? 'api' : 'page',
      access: 'authenticated',
      allowedRoles: AUTHENTICATED_ROLES,
    };
  }

  if (normalized === '/api' || normalized.startsWith('/api/')) {
    if (
      PUBLIC_API_PREFIXES.some((prefix) =>
        matchesRoutePrefix(normalized, prefix),
      )
    ) {
      return { kind: 'api', access: 'public', allowedRoles: null };
    }
    if (
      ADMIN_API_PREFIXES.some((prefix) =>
        matchesRoutePrefix(normalized, prefix),
      )
    ) {
      return { kind: 'api', access: 'admin', allowedRoles: ADMIN_ROLES };
    }
    if (
      TEACHER_API_PREFIXES.some((prefix) =>
        matchesRoutePrefix(normalized, prefix),
      )
    ) {
      return { kind: 'api', access: 'teacher', allowedRoles: TEACHER_ROLES };
    }
    return {
      kind: 'api',
      access: 'authenticated',
      allowedRoles: AUTHENTICATED_ROLES,
    };
  }

  if (matchesRoutePrefix(normalized, '/admin')) {
    return { kind: 'page', access: 'admin', allowedRoles: ADMIN_ROLES };
  }
  if (matchesRoutePrefix(normalized, '/teacher')) {
    return { kind: 'page', access: 'teacher', allowedRoles: TEACHER_ROLES };
  }
  if (
    AUTHENTICATED_PAGE_PREFIXES.some((prefix) =>
      matchesRoutePrefix(normalized, prefix),
    )
  ) {
    return {
      kind: 'page',
      access: 'authenticated',
      allowedRoles: AUTHENTICATED_ROLES,
    };
  }

  return { kind: 'page', access: 'public', allowedRoles: null };
}

export function hasRequiredRole(
  role: unknown,
  allowedRoles: readonly AuthenticatedRole[],
): boolean {
  const normalized = normalizeRole(role);
  if (normalized === 'guest') {
    return false;
  }
  return allowedRoles.includes(normalized);
}

export function canRoleAccessPath(
  role: unknown,
  pathname: string,
): 'allow' | 'unauthenticated' | 'forbidden' {
  const policy = getRoutePolicy(pathname);
  if (policy.access === 'public' || !policy.allowedRoles) {
    return 'allow';
  }

  const normalized = normalizeRole(role);
  if (normalized === 'guest') {
    return 'unauthenticated';
  }

  return policy.allowedRoles.includes(normalized) ? 'allow' : 'forbidden';
}

export function buildLoginRedirectUrl(callbackPath: string): string {
  const safe = sanitizeCallbackUrl(callbackPath);
  if (safe === '/') {
    return '/login';
  }
  return `/login?callbackUrl=${encodeURIComponent(safe)}`;
}
