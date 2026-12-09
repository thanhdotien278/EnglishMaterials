import { cookies } from 'next/headers';
import {
  ADMIN_PREVIEW_COOKIE_NAME,
  parseAdminPreviewRole,
  type AdminPreviewRole,
} from '@/lib/admin-preview-shared';
import type { AppSession } from '@/lib/auth';
import { normalizeRole } from '@/lib/navigation';

export {
  ADMIN_PREVIEW_COOKIE_NAME,
  ADMIN_PREVIEW_MAX_AGE_SECONDS,
  ADMIN_PREVIEW_ROLES,
  getPreviewSession,
  parseAdminPreviewRole,
  resolveEffectiveRole,
  type AdminPreviewRole,
} from '@/lib/admin-preview-shared';

export async function getAdminPreviewRole(
  session: AppSession | null,
): Promise<AdminPreviewRole | null> {
  if (!session || normalizeRole(session.user.role) !== 'admin') {
    return null;
  }

  try {
    const cookieStore = await cookies();
    return parseAdminPreviewRole(
      cookieStore.get(ADMIN_PREVIEW_COOKIE_NAME)?.value,
    );
  } catch {
    return null;
  }
}
