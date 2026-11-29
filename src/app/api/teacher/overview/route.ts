import { NextResponse } from 'next/server';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  toAuthErrorResponse,
} from '@/lib/rbac';

export async function GET() {
  try {
    const session = await requireRole(['teacher', 'admin']);
    return NextResponse.json(
      {
        ok: true,
        role: session.user.role,
        scope:
          session.user.role === 'admin' ? 'all_classes' : 'assigned_classes',
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    throw error;
  }
}
