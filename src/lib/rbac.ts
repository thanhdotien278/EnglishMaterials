import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import {
  getServerSession,
  type AppSession,
  type AppSessionUser,
} from '@/lib/auth';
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

export interface ClassAccessOptions {
  mode?: 'read' | 'manage';
  assignedClassIds?: Iterable<string>;
  enrolledClassIds?: Iterable<string>;
  isTeacherAssigned?: (
    userId: string,
    classId: string,
  ) => Promise<boolean> | boolean;
  isStudentEnrolled?: (
    userId: string,
    classId: string,
  ) => Promise<boolean> | boolean;
}

export type PageAccessResult =
  | { ok: true; session: AppSession }
  | { ok: false; reason: 'forbidden'; session: AppSession };

export const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' } as const;

const AUTHENTICATED_ROLES: readonly AuthenticatedRole[] = [
  'student',
  'teacher',
  'admin',
];
const TEACHER_ROLES: readonly AuthenticatedRole[] = ['teacher', 'admin'];
const ADMIN_ROLES: readonly AuthenticatedRole[] = ['admin'];

const PUBLIC_API_PREFIXES = ['/api/auth', '/api/health'] as const;
const TEACHER_API_PREFIXES = ['/api/teacher', '/api/grading', '/api/reports'] as const;
const ADMIN_API_PREFIXES = ['/api/admin'] as const;
const AUTHENTICATED_PAGE_PREFIXES = [
  '/profile',
  '/my-results',
  '/writing/practice',
] as const;

export class AuthError extends Error {
  readonly status: 401 | 403;
  readonly code: 'UNAUTHORIZED' | 'FORBIDDEN';

  constructor(status: 401 | 403, code: 'UNAUTHORIZED' | 'FORBIDDEN', message: string) {
    super(message);
    this.name = new.target.name;
    this.status = status;
    this.code = code;
  }
}

export class UnauthorizedError extends AuthError {
  constructor(message = 'Authentication required') {
    super(401, 'UNAUTHORIZED', message);
  }
}

export class ForbiddenError extends AuthError {
  constructor(message = 'Insufficient permissions') {
    super(403, 'FORBIDDEN', message);
  }
}

export function isAuthError(error: unknown): error is AuthError {
  return error instanceof AuthError;
}

export function toAuthErrorResponse(error: AuthError): NextResponse {
  return NextResponse.json(
    { error: error.code },
    { status: error.status, headers: NO_STORE_HEADERS },
  );
}

/**
 * Resolves the server-side access policy for any page or API pathname.
 * API routes fail closed (require authentication unless explicitly public).
 */
export function getRoutePolicy(pathname: string): RoutePolicy {
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    if (PUBLIC_API_PREFIXES.some((prefix) => matchesRoutePrefix(pathname, prefix))) {
      return { kind: 'api', access: 'public', allowedRoles: null };
    }
    if (ADMIN_API_PREFIXES.some((prefix) => matchesRoutePrefix(pathname, prefix))) {
      return { kind: 'api', access: 'admin', allowedRoles: ADMIN_ROLES };
    }
    if (TEACHER_API_PREFIXES.some((prefix) => matchesRoutePrefix(pathname, prefix))) {
      return { kind: 'api', access: 'teacher', allowedRoles: TEACHER_ROLES };
    }
    return {
      kind: 'api',
      access: 'authenticated',
      allowedRoles: AUTHENTICATED_ROLES,
    };
  }

  if (matchesRoutePrefix(pathname, '/admin')) {
    return { kind: 'page', access: 'admin', allowedRoles: ADMIN_ROLES };
  }
  if (matchesRoutePrefix(pathname, '/teacher')) {
    return { kind: 'page', access: 'teacher', allowedRoles: TEACHER_ROLES };
  }
  if (
    AUTHENTICATED_PAGE_PREFIXES.some((prefix) =>
      matchesRoutePrefix(pathname, prefix),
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

/**
 * Requires an active verified server session or throws UnauthorizedError (401).
 */
export async function requireSession(): Promise<AppSession> {
  const session = await getServerSession();
  if (!session) {
    throw new UnauthorizedError();
  }
  return session;
}

/**
 * Requires an active session matching one of `allowedRoles` or throws 401/403.
 */
export async function requireRole(
  allowedRoles: readonly AuthenticatedRole[],
): Promise<AppSession> {
  const session = await requireSession();
  if (!hasRequiredRole(session.user.role, allowedRoles)) {
    throw new ForbiddenError();
  }
  return session;
}

function hasId(ids: Iterable<string> | undefined, targetId: string): boolean {
  if (!ids) {
    return false;
  }
  for (const id of ids) {
    if (id === targetId) {
      return true;
    }
  }
  return false;
}

/**
 * Evaluates whether a user may access a class.
 * - admin: allowed for all non-empty class IDs
 * - teacher: allowed only when assigned via assignedClassIds or isTeacherAssigned (fails closed otherwise)
 * - student: read-only when enrolled via enrolledClassIds or isStudentEnrolled (fails closed otherwise)
 */
export async function canAccessClass(
  user: Pick<AppSessionUser, 'id' | 'role'> | null | undefined,
  classId: string,
  options: ClassAccessOptions = {},
): Promise<boolean> {
  const trimmedClassId = classId.trim();
  if (!user || !trimmedClassId) {
    return false;
  }

  const role = normalizeRole(user.role);
  if (role === 'guest') {
    return false;
  }
  if (role === 'admin') {
    return true;
  }

  const mode = options.mode ?? 'read';

  if (role === 'teacher') {
    if (hasId(options.assignedClassIds, trimmedClassId)) {
      return true;
    }
    if (options.isTeacherAssigned) {
      return Boolean(await options.isTeacherAssigned(user.id, trimmedClassId));
    }
    return false;
  }

  if (mode === 'manage') {
    return false;
  }
  if (hasId(options.enrolledClassIds, trimmedClassId)) {
    return true;
  }
  if (options.isStudentEnrolled) {
    return Boolean(await options.isStudentEnrolled(user.id, trimmedClassId));
  }
  return false;
}

/**
 * Requires a valid session with access to `classId`, throwing 401 or 403 otherwise.
 */
export async function requireClassAccess(
  classId: string,
  options: ClassAccessOptions = {},
): Promise<AppSession> {
  const session = await requireSession();
  const allowed = await canAccessClass(session.user, classId, options);
  if (!allowed) {
    throw new ForbiddenError();
  }
  return session;
}

/**
 * Requires `teacher` (assigned to `classId`) or `admin` with manage rights.
 */
export async function requireTeacherForClass(
  classId: string,
  options: Omit<ClassAccessOptions, 'mode'> = {},
): Promise<AppSession> {
  const session = await requireRole(TEACHER_ROLES);
  const allowed = await canAccessClass(session.user, classId, {
    ...options,
    mode: 'manage',
  });
  if (!allowed) {
    throw new ForbiddenError();
  }
  return session;
}

async function readProxyPathnameHeader(): Promise<string | null> {
  try {
    const requestHeaders = await headers();
    return requestHeaders.get('x-pathname');
  } catch {
    return null;
  }
}

/**
 * Enforces authentication and optional role restriction in Server Component pages/layouts.
 * Redirects unauthenticated users to `/login?callbackUrl=...`.
 */
export async function requirePageAccess(options: {
  callbackUrl: string;
  allowedRoles?: readonly AuthenticatedRole[];
}): Promise<PageAccessResult> {
  const headerPath = await readProxyPathnameHeader();
  const targetCallback = sanitizeCallbackUrl(headerPath || options.callbackUrl);
  const session = await getServerSession();

  if (!session) {
    redirect(buildLoginRedirectUrl(targetCallback));
  }

  if (
    options.allowedRoles &&
    !hasRequiredRole(session.user.role, options.allowedRoles)
  ) {
    return { ok: false, reason: 'forbidden', session };
  }

  return { ok: true, session };
}
