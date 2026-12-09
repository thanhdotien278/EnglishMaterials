import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  constantTimeEqual,
  getStagingBasicAuthConfig,
  parseBasicAuthHeader,
} from '@/lib/staging-auth';
import { proxy } from '@/proxy';

const ORIGINAL_USER = process.env.STAGING_BASIC_AUTH_USER;
const ORIGINAL_PASSWORD = process.env.STAGING_BASIC_AUTH_PASSWORD;

function encodeBasic(username: string, password: string): string {
  return `Basic ${Buffer.from(`${username}:${password}`, 'utf8').toString('base64')}`;
}

describe('Staging Basic Auth Guard', () => {
  afterEach(() => {
    if (ORIGINAL_USER === undefined) {
      delete process.env.STAGING_BASIC_AUTH_USER;
    } else {
      process.env.STAGING_BASIC_AUTH_USER = ORIGINAL_USER;
    }

    if (ORIGINAL_PASSWORD === undefined) {
      delete process.env.STAGING_BASIC_AUTH_PASSWORD;
    } else {
      process.env.STAGING_BASIC_AUTH_PASSWORD = ORIGINAL_PASSWORD;
    }
  });

  it('disables staging guard when both env vars are unset or blank', () => {
    delete process.env.STAGING_BASIC_AUTH_USER;
    delete process.env.STAGING_BASIC_AUTH_PASSWORD;

    expect(getStagingBasicAuthConfig()).toEqual({
      enabled: false,
      misconfigured: false,
      username: '',
      password: '',
    });

    const response = proxy(new NextRequest('http://localhost:3500/'));
    expect(response.status).toBe(200);
    expect(response.headers.get('www-authenticate')).toBeNull();
    expect(response.headers.get('x-robots-tag')).toBeNull();
  });

  it('fails closed when only one of STAGING_BASIC_AUTH_USER or PASSWORD is set', () => {
    process.env.STAGING_BASIC_AUTH_USER = 'staging-user';
    delete process.env.STAGING_BASIC_AUTH_PASSWORD;

    expect(getStagingBasicAuthConfig()).toMatchObject({
      enabled: true,
      misconfigured: true,
    });

    const res = proxy(
      new NextRequest('http://localhost:3500/', {
        headers: {
          authorization: encodeBasic('staging-user', ''),
        },
      }),
    );
    expect(res.status).toBe(401);
    expect(res.headers.get('www-authenticate')).toContain('Basic realm=');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
  });

  it('challenges missing or invalid credentials on pages and APIs when configured', async () => {
    process.env.STAGING_BASIC_AUTH_USER = 'preview';
    process.env.STAGING_BASIC_AUTH_PASSWORD = 'sec:ret:pass';

    const pageRes = proxy(new NextRequest('http://localhost:3500/courses'));
    expect(pageRes.status).toBe(401);
    expect(pageRes.headers.get('www-authenticate')).toBe(
      'Basic realm="Staging Preview", charset="UTF-8"',
    );
    expect(pageRes.headers.get('cache-control')).toBe('no-store');
    expect(pageRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');

    const apiRes = proxy(
      new NextRequest('http://localhost:3500/api/teacher/overview', {
        headers: {
          authorization: encodeBasic('preview', 'wrong-password'),
        },
      }),
    );
    expect(apiRes.status).toBe(401);
    expect(apiRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    await expect(apiRes.json()).resolves.toEqual({
      error: 'STAGING_AUTH_REQUIRED',
    });
  });

  it('allows valid Basic Auth credentials (including colons in password) and preserves downstream RBAC', () => {
    process.env.STAGING_BASIC_AUTH_USER = 'preview';
    process.env.STAGING_BASIC_AUTH_PASSWORD = 'sec:ret:pass';

    const validAuth = encodeBasic('preview', 'sec:ret:pass');

    const publicPageRes = proxy(
      new NextRequest('http://localhost:3500/courses', {
        headers: { authorization: validAuth },
      }),
    );
    expect(publicPageRes.status).toBe(200);
    expect(publicPageRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');

    // Protected route still enforces session cookie after passing Basic Auth
    const protectedRedirectRes = proxy(
      new NextRequest('http://localhost:3500/admin', {
        headers: { authorization: validAuth },
      }),
    );
    expect(protectedRedirectRes.status).toBe(307);
    expect(protectedRedirectRes.headers.get('x-robots-tag')).toBe(
      'noindex, nofollow',
    );
  });

  it('exempts /api/health for container healthchecks while blocking dot-segment bypasses', () => {
    process.env.STAGING_BASIC_AUTH_USER = 'preview';
    process.env.STAGING_BASIC_AUTH_PASSWORD = 'secret';

    const healthRes = proxy(
      new NextRequest('http://localhost:3500/api/health'),
    );
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');

    const bypassRes = proxy(
      new NextRequest('http://localhost:3500/api/health/..%2Fprofile'),
    );
    expect(bypassRes.status).toBe(401);
  });

  it('parses Basic Auth headers and compares secrets in constant time', () => {
    expect(parseBasicAuthHeader(encodeBasic('alice', 'p@ss:123'))).toEqual({
      username: 'alice',
      password: 'p@ss:123',
    });
    expect(parseBasicAuthHeader('Bearer token')).toBeNull();
    expect(parseBasicAuthHeader('Basic invalid-base64!')).toBeNull();
    expect(constantTimeEqual('abc', 'abc')).toBe(true);
    expect(constantTimeEqual('abc', 'abd')).toBe(false);
    expect(constantTimeEqual('abc', 'abcd')).toBe(false);
  });
});
