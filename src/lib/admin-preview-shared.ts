import type { AppSession } from '@/lib/auth';
import { normalizeRole, type UserRole } from '@/lib/navigation';

export const ADMIN_PREVIEW_COOKIE_NAME = 'em_admin_preview_role';
export const ADMIN_PREVIEW_MAX_AGE_SECONDS = 60 * 60 * 4;
export const ADMIN_PREVIEW_ROLES = ['guest', 'student', 'teacher'] as const;

export type AdminPreviewRole = (typeof ADMIN_PREVIEW_ROLES)[number];

export function parseAdminPreviewRole(value: unknown): AdminPreviewRole | null {
  if (value === 'guest' || value === 'student' || value === 'teacher') {
    return value;
  }
  return null;
}

export function resolveEffectiveRole(
  realRole: unknown,
  previewRole: AdminPreviewRole | null,
): UserRole {
  const normalizedReal = normalizeRole(realRole);
  if (normalizedReal === 'admin' && previewRole !== null) {
    return previewRole;
  }
  return normalizedReal;
}

export function getPreviewSession(
  session: AppSession | null,
  previewRole: AdminPreviewRole | null,
): AppSession | null {
  if (
    !session ||
    normalizeRole(session.user.role) !== 'admin' ||
    !previewRole
  ) {
    return session;
  }

  if (previewRole === 'guest') {
    return null;
  }

  return {
    ...session,
    user: {
      ...session.user,
      role: previewRole,
    },
  };
}
