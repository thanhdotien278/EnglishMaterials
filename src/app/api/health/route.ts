import { NextResponse } from 'next/server';
import { checkDatabaseConnection } from '@/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const connected = await checkDatabaseConnection();

  if (!connected) {
    return NextResponse.json(
      { status: 'error', database: 'disconnected' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(
    { status: 'ok', database: 'connected' },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
