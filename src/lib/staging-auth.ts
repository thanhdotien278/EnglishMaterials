import { NextResponse, type NextRequest } from 'next/server';

export const STAGING_AUTH_REALM = 'Staging Preview';
export const STAGING_ROBOTS_HEADER = 'noindex, nofollow';

export interface StagingBasicAuthConfig {
  enabled: boolean;
  misconfigured: boolean;
  username: string;
  password: string;
}

export function getStagingBasicAuthConfig(
  env: NodeJS.ProcessEnv = process.env,
): StagingBasicAuthConfig {
  const username = env.STAGING_BASIC_AUTH_USER?.trim() ?? '';
  const password = env.STAGING_BASIC_AUTH_PASSWORD?.trim() ?? '';

  if (!username && !password) {
    return {
      enabled: false,
      misconfigured: false,
      username: '',
      password: '',
    };
  }

  if (!username || !password) {
    return {
      enabled: true,
      misconfigured: true,
      username: '',
      password: '',
    };
  }

  return {
    enabled: true,
    misconfigured: false,
    username,
    password,
  };
}

const textEncoder = new TextEncoder();

export function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = textEncoder.encode(a);
  const bBytes = textEncoder.encode(b);
  const maxLength = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;

  for (let i = 0; i < maxLength; i += 1) {
    const aByte = i < aBytes.length ? aBytes[i]! : 0;
    const bByte = i < bBytes.length ? bBytes[i]! : 0;
    diff |= aByte ^ bByte;
  }

  return diff === 0;
}

function decodeBase64Utf8(encoded: string): string | null {
  if (!encoded || encoded.length % 4 !== 0) {
    return null;
  }

  try {
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(encoded, 'base64').toString('utf8');
    }

    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

export function parseBasicAuthHeader(
  headerValue: string | null,
): { username: string; password: string } | null {
  if (!headerValue) {
    return null;
  }

  const match = /^Basic\s+([A-Za-z0-9+/]+=*)$/i.exec(headerValue.trim());
  if (!match) {
    return null;
  }

  const decoded = decodeBase64Utf8(match[1]!);
  if (decoded === null) {
    return null;
  }

  const separatorIndex = decoded.indexOf(':');
  if (separatorIndex === -1) {
    return null;
  }

  return {
    username: decoded.slice(0, separatorIndex),
    password: decoded.slice(separatorIndex + 1),
  };
}

export function isStagingAuthExemptPath(
  normalizedPathname: string | null,
): boolean {
  return normalizedPathname === '/api/health';
}

export function createStagingAuthChallengeResponse(
  kind: 'page' | 'api',
): NextResponse {
  const baseHeaders = {
    'WWW-Authenticate': `Basic realm="${STAGING_AUTH_REALM}", charset="UTF-8"`,
    'Cache-Control': 'no-store',
    'X-Robots-Tag': STAGING_ROBOTS_HEADER,
  };

  if (kind === 'api') {
    return NextResponse.json(
      { error: 'STAGING_AUTH_REQUIRED' },
      { status: 401, headers: baseHeaders },
    );
  }

  return new NextResponse('Authentication required', {
    status: 401,
    headers: {
      ...baseHeaders,
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
}

export function evaluateStagingBasicAuth(
  request: NextRequest,
  normalizedPathname: string | null,
  kind: 'page' | 'api',
  env: NodeJS.ProcessEnv = process.env,
): { enabled: boolean; response: NextResponse | null } {
  const config = getStagingBasicAuthConfig(env);
  if (!config.enabled) {
    return { enabled: false, response: null };
  }

  if (isStagingAuthExemptPath(normalizedPathname)) {
    return { enabled: true, response: null };
  }

  if (config.misconfigured) {
    return {
      enabled: true,
      response: createStagingAuthChallengeResponse(kind),
    };
  }

  const parsed = parseBasicAuthHeader(request.headers.get('authorization'));
  if (!parsed) {
    return {
      enabled: true,
      response: createStagingAuthChallengeResponse(kind),
    };
  }

  const userMatches = constantTimeEqual(parsed.username, config.username);
  const passMatches = constantTimeEqual(parsed.password, config.password);
  if (!userMatches || !passMatches) {
    return {
      enabled: true,
      response: createStagingAuthChallengeResponse(kind),
    };
  }

  return { enabled: true, response: null };
}
