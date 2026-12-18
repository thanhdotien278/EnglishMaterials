import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetServerSession = vi.fn();
const mockGetCurrentUserProfileResult = vi.fn();
const mockGetAuth = vi.fn();
const mockGetDb = vi.fn();
const mockCheckRateLimit = vi.fn();

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
  getCurrentUserProfileResult: () => mockGetCurrentUserProfileResult(),
  getAuth: () => mockGetAuth(),
}));

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
}));

vi.mock('@/lib/rate-limit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/rate-limit')>();
  return {
    ...actual,
    checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
  };
});

describe('/api/profile and /api/profile/password routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckRateLimit.mockResolvedValue({
      ok: true,
      count: 1,
      remaining: 4,
      resetAtMs: Date.now() + 60_000,
    });
  });

  it('GET /api/profile handles unauthenticated (401), DB error (503), and ok (200) with Cache-Control: no-store', async () => {
    const { GET } = await import('@/app/api/profile/route');

    mockGetCurrentUserProfileResult.mockResolvedValueOnce({
      status: 'unauthenticated',
    });
    const res401 = await GET();
    expect(res401.status).toBe(401);
    expect(res401.headers.get('cache-control')).toBe('no-store');

    mockGetCurrentUserProfileResult.mockResolvedValueOnce({ status: 'error' });
    const res503 = await GET();
    expect(res503.status).toBe(503);
    expect(res503.headers.get('cache-control')).toBe('no-store');

    const profile = {
      id: 'user-1',
      name: 'Teacher Demo',
      email: 'teacher@example.com',
      username: 'teacher_01',
      displayUsername: 'teacher_01',
      role: 'teacher',
      studentCode: null,
      preferredLang: 'vi',
      mustChangePassword: false,
      hasCredentialPassword: true,
    };
    mockGetCurrentUserProfileResult.mockResolvedValueOnce({
      status: 'ok',
      profile,
    });
    const res200 = await GET();
    expect(res200.status).toBe(200);
    expect(res200.headers.get('cache-control')).toBe('no-store');
    expect(await res200.json()).toEqual({ user: profile });
  });

  it('returns 401 and 403 origin checks on PATCH /api/profile and POST /api/profile/password', async () => {
    mockGetServerSession.mockResolvedValue(null);

    const { PATCH } = await import('@/app/api/profile/route');
    const { POST } = await import('@/app/api/profile/password/route');

    const forbiddenPatch = await PATCH(
      new Request('http://localhost:3500/api/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          origin: 'https://evil.example',
        },
        body: JSON.stringify({ name: 'Test User', preferredLang: 'vi' }),
      }),
    );
    expect(forbiddenPatch.status).toBe(403);

    const patchRes = await PATCH(
      new Request('http://localhost:3500/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'Test User', preferredLang: 'vi' }),
      }),
    );
    expect(patchRes.status).toBe(401);

    const forbiddenPw = await POST(
      new Request('http://localhost:3500/api/profile/password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          origin: 'https://evil.example',
        },
        body: JSON.stringify({}),
      }),
    );
    expect(forbiddenPw.status).toBe(403);

    const pwRes = await POST(
      new Request('http://localhost:3500/api/profile/password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: 'old',
          newPassword: 'newPassword123',
          confirmPassword: 'newPassword123',
        }),
      }),
    );
    expect(pwRes.status).toBe(401);
  });

  it('PATCH /api/profile validates JSON/fields, preserves omitted studentCode, handles DB error/404, and normalizes response', async () => {
    mockGetServerSession.mockResolvedValue({
      user: { id: 'user-1', role: 'student' },
    });

    const mockSet = vi.fn();
    const mockWhere = vi.fn();
    const mockReturning = vi.fn();

    mockSet.mockReturnValue({ where: mockWhere });
    mockWhere.mockReturnValue({ returning: mockReturning });
    mockGetDb.mockReturnValue({
      update: () => ({ set: mockSet }),
    });

    const { PATCH } = await import('@/app/api/profile/route');

    // Invalid JSON -> 400
    const badJson = await PATCH(
      new Request('http://localhost:3500/api/profile', {
        method: 'PATCH',
        body: '{invalid',
      }),
    );
    expect(badJson.status).toBe(400);

    // Validation error -> 400
    const invalidRes = await PATCH(
      new Request('http://localhost:3500/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'A', preferredLang: 'fr' }),
      }),
    );
    expect(invalidRes.status).toBe(400);

    // Partial update omitting studentCode does not overwrite studentCode
    mockReturning.mockResolvedValueOnce([
      {
        id: 'user-1',
        name: 'Tran Thi B',
        email: 'b@example.com',
        username: 'ck1_51_hv07',
        displayUsername: 'ck1_51_hv07',
        role: 'guest',
        studentCode: 'HV07',
        preferredLang: 'en',
        mustChangePassword: true,
      },
    ]);

    const partialRes = await PATCH(
      new Request('http://localhost:3500/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: 'Tran Thi B',
          preferredLang: 'en',
          role: 'admin',
          mustChangePassword: false,
        }),
      }),
    );

    expect(partialRes.status).toBe(200);
    expect(partialRes.headers.get('cache-control')).toBe('no-store');
    expect(mockWhere).toHaveBeenCalledTimes(1);

    const setPayload = mockSet.mock.calls[0][0] as Record<string, unknown>;
    expect(setPayload).toMatchObject({
      name: 'Tran Thi B',
      preferredLang: 'en',
    });
    expect(setPayload).not.toHaveProperty('studentCode');
    expect(setPayload).not.toHaveProperty('role');
    expect(setPayload).not.toHaveProperty('mustChangePassword');

    expect(await partialRes.json()).toEqual({
      user: {
        id: 'user-1',
        name: 'Tran Thi B',
        email: 'b@example.com',
        username: 'ck1_51_hv07',
        displayUsername: 'ck1_51_hv07',
        role: 'student',
        studentCode: 'HV07',
        preferredLang: 'en',
        mustChangePassword: true,
      },
    });

    // Empty returning -> 404
    mockReturning.mockResolvedValueOnce([]);
    const notFoundRes = await PATCH(
      new Request('http://localhost:3500/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'Tran Thi B', preferredLang: 'vi' }),
      }),
    );
    expect(notFoundRes.status).toBe(404);

    // DB update throws -> 503 no-store
    mockReturning.mockRejectedValueOnce(new Error('pg timeout'));
    const dbErrRes = await PATCH(
      new Request('http://localhost:3500/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'Tran Thi B', preferredLang: 'vi' }),
      }),
    );
    expect(dbErrRes.status).toBe(503);
    expect(dbErrRes.headers.get('cache-control')).toBe('no-store');

    // getDb() null -> 503
    mockGetDb.mockReturnValueOnce(null);
    const noDbRes = await PATCH(
      new Request('http://localhost:3500/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'Tran Thi B', preferredLang: 'vi' }),
      }),
    );
    expect(noDbRes.status).toBe(503);
  });

  it('POST /api/profile/password validates, forwards headers/revokeOtherSessions, handles errors, and clears mustChangePassword', async () => {
    mockGetServerSession.mockResolvedValue({
      user: { id: 'user-1', role: 'student' },
    });

    const mockUpdateWhere = vi.fn().mockResolvedValue(undefined);
    const mockUpdateSet = vi.fn().mockReturnValue({ where: mockUpdateWhere });
    mockGetDb.mockReturnValue({
      update: () => ({ set: mockUpdateSet }),
    });

    const mockChangePassword = vi.fn();
    mockGetAuth.mockReturnValue({
      api: { changePassword: mockChangePassword },
    });

    const { POST } = await import('@/app/api/profile/password/route');

    // Invalid JSON -> 400
    const badJson = await POST(
      new Request('http://localhost:3500/api/profile/password', {
        method: 'POST',
        body: 'not-json',
      }),
    );
    expect(badJson.status).toBe(400);

    // Same password -> 400 validation error
    const samePw = await POST(
      new Request('http://localhost:3500/api/profile/password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: 'SamePassword123',
          newPassword: 'SamePassword123',
          confirmPassword: 'SamePassword123',
        }),
      }),
    );
    expect(samePw.status).toBe(400);
    expect(mockChangePassword).not.toHaveBeenCalled();

    // Wrong current password -> 400 with INVALID_PASSWORD code and no DB update
    mockChangePassword.mockRejectedValueOnce({
      body: { code: 'INVALID_PASSWORD' },
    });
    const failRes = await POST(
      new Request('http://localhost:3500/api/profile/password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: 'wrong-password',
          newPassword: 'NewPassword123',
          confirmPassword: 'NewPassword123',
        }),
      }),
    );
    expect(failRes.status).toBe(400);
    expect(failRes.headers.get('cache-control')).toBe('no-store');
    expect(await failRes.json()).toEqual({
      error: 'PASSWORD_CHANGE_FAILED',
      code: 'INVALID_PASSWORD',
    });
    expect(mockUpdateSet).not.toHaveBeenCalled();

    // Success -> calls changePassword with revokeOtherSessions: true & clears mustChangePassword with .where(...)
    mockChangePassword.mockResolvedValueOnce({ user: { id: 'user-1' } });
    const req = new Request('http://localhost:3500/api/profile/password', {
      method: 'POST',
      headers: { cookie: 'better-auth.session_token=abc' },
      body: JSON.stringify({
        currentPassword: 'temp-password',
        newPassword: 'NewPassword123',
        confirmPassword: 'NewPassword123',
      }),
    });
    const okRes = await POST(req);

    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('cache-control')).toBe('no-store');
    expect(await okRes.json()).toEqual({
      ok: true,
      mustChangePassword: false,
    });
    expect(mockChangePassword).toHaveBeenCalledWith({
      body: {
        currentPassword: 'temp-password',
        newPassword: 'NewPassword123',
        revokeOtherSessions: true,
      },
      headers: req.headers,
    });
    expect(mockUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({ mustChangePassword: false }),
    );
    expect(mockUpdateWhere).toHaveBeenCalledTimes(1);

    // DB update failure after password change -> 503 no-store
    mockChangePassword.mockResolvedValueOnce({ user: { id: 'user-1' } });
    mockUpdateWhere.mockRejectedValueOnce(new Error('pg error'));
    const dbErrRes = await POST(
      new Request('http://localhost:3500/api/profile/password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: 'temp-password',
          newPassword: 'NewPassword123',
          confirmPassword: 'NewPassword123',
        }),
      }),
    );
    expect(dbErrRes.status).toBe(503);
    expect(dbErrRes.headers.get('cache-control')).toBe('no-store');

    // Service unavailable -> 503
    mockGetAuth.mockReturnValueOnce(null);
    const res503 = await POST(
      new Request('http://localhost:3500/api/profile/password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: 'temp-password',
          newPassword: 'NewPassword123',
          confirmPassword: 'NewPassword123',
        }),
      }),
    );
    expect(res503.status).toBe(503);
  });

  it('POST /api/profile/password returns 429 with Retry-After and no-store when rate limited', async () => {
    mockGetServerSession.mockResolvedValueOnce({
      user: { id: 'user-1', role: 'student' },
    });
    mockCheckRateLimit.mockResolvedValueOnce({
      ok: false,
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfterSec: 30,
    });

    const { POST } = await import('@/app/api/profile/password/route');
    const res = await POST(
      new Request('http://localhost:3500/api/profile/password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: 'old',
          newPassword: 'NewPassword123',
          confirmPassword: 'NewPassword123',
        }),
      }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('30');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({
      error: 'RATE_LIMIT_EXCEEDED',
      retryAfterSec: 30,
    });
    expect(mockCheckRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'password-change-user' }),
      'user:user-1',
    );
  });
});
