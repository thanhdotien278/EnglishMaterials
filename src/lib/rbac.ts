import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import {
  getServerSession,
  type AppSession,
  type AppSessionUser,
} from '@/lib/auth';
import { sanitizeCallbackUrl } from '@/lib/auth-helpers';
import { isStudentEnrolledInClassInDb } from '@/lib/classes/enrollments';
import { isTeacherAssignedToClassInDb } from '@/lib/classes/queries';
import { normalizeRole } from '@/lib/navigation';
import {
  buildLoginRedirectUrl,
  hasRequiredRole,
  NO_STORE_HEADERS,
  TEACHER_ROLES,
  type AuthenticatedRole,
} from '@/lib/rbac-policy';

export {
  buildLoginRedirectUrl,
  canRoleAccessPath,
  getRoutePolicy,
  hasRequiredRole,
  NO_STORE_HEADERS,
  normalizePolicyPathname,
  type AuthenticatedRole,
  type RouteAccessLevel,
  type RoutePolicy,
} from '@/lib/rbac-policy';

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

export class AuthError extends Error {
  readonly status: 401 | 403;
  readonly code: 'UNAUTHORIZED' | 'FORBIDDEN';

  constructor(
    status: 401 | 403,
    code: 'UNAUTHORIZED' | 'FORBIDDEN',
    message: string,
  ) {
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
 * Requires an active verified server session or throws UnauthorizedError (401).
 */
export async function requireSession(): Promise<AppSession> {
  const session = await getServerSession();
  if (!session) {
    throw new UnauthorizedError();
  }
  if (session.user.isActive === false) {
    throw new ForbiddenError('ACCOUNT_INACTIVE');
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
  if (
    !user ||
    typeof user.id !== 'string' ||
    !user.id.trim() ||
    typeof classId !== 'string'
  ) {
    return false;
  }

  const trimmedUserId = user.id.trim();
  const trimmedClassId = classId.trim();
  if (!trimmedClassId) {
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
      return Boolean(
        await options.isTeacherAssigned(trimmedUserId, trimmedClassId),
      );
    }
    return false;
  }

  if (role === 'student') {
    if (mode === 'manage') {
      return false;
    }
    if (hasId(options.enrolledClassIds, trimmedClassId)) {
      return true;
    }
    if (options.isStudentEnrolled) {
      return Boolean(
        await options.isStudentEnrolled(trimmedUserId, trimmedClassId),
      );
    }
    return false;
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
  const role = normalizeRole(session.user.role);
  const resolvedOptions: ClassAccessOptions = { ...options };

  if (
    role === 'student' &&
    !options.enrolledClassIds &&
    !options.isStudentEnrolled
  ) {
    resolvedOptions.isStudentEnrolled = isStudentEnrolledInClassInDb;
  }

  if (
    role === 'teacher' &&
    !options.assignedClassIds &&
    !options.isTeacherAssigned
  ) {
    resolvedOptions.isTeacherAssigned = isTeacherAssignedToClassInDb;
  }

  const allowed = await canAccessClass(session.user, classId, resolvedOptions);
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
  const resolvedOptions: ClassAccessOptions = {
    ...options,
    mode: 'manage',
  };

  if (
    normalizeRole(session.user.role) === 'teacher' &&
    !options.assignedClassIds &&
    !options.isTeacherAssigned
  ) {
    resolvedOptions.isTeacherAssigned = isTeacherAssignedToClassInDb;
  }

  const allowed = await canAccessClass(session.user, classId, resolvedOptions);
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
  const sanitizedHeader = headerPath ? sanitizeCallbackUrl(headerPath) : '/';
  const targetCallback =
    sanitizedHeader !== '/'
      ? sanitizedHeader
      : sanitizeCallbackUrl(options.callbackUrl);

  const session = await getServerSession();

  if (!session) {
    redirect(buildLoginRedirectUrl(targetCallback));
  }

  if (session.user.isActive === false) {
    redirect('/account-inactive');
  }

  if (
    options.allowedRoles &&
    !hasRequiredRole(session.user.role, options.allowedRoles)
  ) {
    return { ok: false, reason: 'forbidden', session };
  }

  return { ok: true, session };
}
