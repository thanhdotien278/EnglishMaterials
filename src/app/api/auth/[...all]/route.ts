import { toNextJsHandler } from 'better-auth/next-js';
import { NextResponse } from 'next/server';
import { getAuth } from '@/lib/auth';

function serviceUnavailableResponse() {
  return NextResponse.json(
    { error: 'Authentication service unavailable' },
    {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}

function resolveAuthSafely() {
  try {
    return getAuth();
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const auth = resolveAuthSafely();
  if (!auth) {
    return serviceUnavailableResponse();
  }
  return toNextJsHandler(auth).GET(request);
}

export async function POST(request: Request) {
  const auth = resolveAuthSafely();
  if (!auth) {
    return serviceUnavailableResponse();
  }
  return toNextJsHandler(auth).POST(request);
}
