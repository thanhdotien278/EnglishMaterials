import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetServerSession = vi.fn();
const mockGetCurrentUserProfile = vi.fn();
const mockGetAuth = vi.fn();
const mockGetDb = vi.fn();

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
  getCurrentUserProfile: () => mockGetCurrentUserProfile(),
  getAuth: () => mockGetAuth(),
}));

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
}));

describe('/api/profile and /api/profile/password routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 with Cache-Control: no-store when unauthenticated', async () => {
    mockGetServerSession.mockResolvedValue(null);

    const { GET, PATCH } = await import('@/app/api/profile/route');
    const { POST } = await import('@/app/api/profile/password/route');

    const getRes = await GET();
    expect(getRes.status).toBe(401);
    expect(getRes.headers.get('cache-control')).toBe('no-store');

    const patchRes = await PATCH(
      new Request('http://localhost:3500/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'Test User', preferredLang: 'vi' }),
      }),
    );
    expect(patchRes.status).toBe(401);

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

  it('PATCH /api/profile validates input and ignores privileged role/mustChangePassword fields', async () => {
    mockGetServerSession.mockResolvedValue({
      user: { id: 'user-1', role: 'student' },
    });

    const mockSet = vi.fn();
    const mockWhere = vi.fn();
    const mockReturning = vi.fn().mockResolvedValue([
      {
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
    ]);

    mockSet.mockReturnValue({ where: mockWhere });
    mockWhere.mockReturnValue({ returning: mockReturning });
    mockGetDb.mockReturnValue({
      update: () => ({ set: mockSet }),
    });

    const { PATCH } = await import('@/app/api/profile/route');

    const invalidRes = await PATCH(
      new Request('http://localhost:3500/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'A', preferredLang: 'fr' }),
      }),
    );
    expect(invalidRes.status).toBe(400);

    const validRes = await PATCH(
      new Request('http://localhost:3500/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: 'Tran Thi B',
          studentCode: 'HV07',
          preferredLang: 'en',
          role: 'admin',
          mustChangePassword: false,
        }),
      }),
    );

    expect(validRes.status).toBe(200);
    expect(validRes.headers.get('cache-control')).toBe('no-store');

    const setPayload = mockSet.mock.calls[0][0] as Record<string, unknown>;
    expect(setPayload).toMatchObject({
      name: 'Tran Thi B',
      studentCode: 'HV07',
      preferredLang: 'en',
    });
    expect(setPayload).not.toHaveProperty('role');
    expect(setPayload).not.toHaveProperty('mustChangePassword');
  });

  it('POST /api/profile/password keeps mustChangePassword when changePassword fails and clears it on success', async () => {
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

    // Failure case: wrong current password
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
    expect(mockUpdateSet).not.toHaveBeenCalled();

    // Success case
    mockChangePassword.mockResolvedValueOnce({ user: { id: 'user-1' } });
    const okRes = await POST(
      new Request('http://localhost:3500/api/profile/password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: 'temp-password',
          newPassword: 'NewPassword123',
          confirmPassword: 'NewPassword123',
        }),
      }),
    );

    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('cache-control')).toBe('no-store');
    expect(await okRes.json()).toEqual({
      ok: true,
      mustChangePassword: false,
    });
    expect(mockUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({ mustChangePassword: false }),
    );
  });
});
