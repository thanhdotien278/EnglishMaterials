import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockHeaders = vi.fn();
const mockGetDb = vi.fn();
const mockBetterAuth = vi.fn();
const mockDrizzleAdapter = vi.fn();
const mockUsernamePlugin = vi.fn();
const mockNextCookies = vi.fn();
const mockCreateAuthMiddleware = vi.fn();

vi.mock('next/headers', () => ({
  headers: () => mockHeaders(),
}));

vi.mock('@/db', () => ({
  getDb: () => mockGetDb(),
}));

vi.mock('better-auth', () => ({
  betterAuth: (opts: unknown) => mockBetterAuth(opts),
}));

vi.mock('better-auth/adapters/drizzle', () => ({
  drizzleAdapter: (db: unknown, cfg: unknown) => {
    mockDrizzleAdapter(db, cfg);
    return { adapter: 'drizzle' };
  },
}));

vi.mock('better-auth/api', () => ({
  createAuthMiddleware: (fn: unknown) => {
    mockCreateAuthMiddleware(fn);
    return fn;
  },
}));

vi.mock('better-auth/next-js', () => ({
  nextCookies: () => {
    mockNextCookies();
    return { id: 'next-cookies' };
  },
}));

vi.mock('better-auth/plugins', () => ({
  username: (opts: unknown) => {
    mockUsernamePlugin(opts);
    return { id: 'username' };
  },
}));

describe('@/lib/auth server configuration and session helpers', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    delete (globalThis as Record<string, unknown>).__appAuth;
    delete (globalThis as Record<string, unknown>).__appAuthKey;
    vi.stubEnv('DATABASE_URL', 'postgresql://postgres:postgres@127.0.0.1:5433/test');
    vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3500');
    vi.stubEnv('BETTER_AUTH_SECRET', 'test-secret-32-chars-minimum-value');
    vi.stubEnv('GOOGLE_CLIENT_ID', '');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '');
    mockHeaders.mockResolvedValue(new Headers());
  });

  it('isGoogleOAuthConfigured requires both trimmed client id and secret', async () => {
    const { isGoogleOAuthConfigured } = await import('@/lib/auth');
    expect(isGoogleOAuthConfigured()).toBe(false);

    vi.stubEnv('GOOGLE_CLIENT_ID', 'client-id');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '   ');
    expect(isGoogleOAuthConfigured()).toBe(false);

    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'client-secret');
    expect(isGoogleOAuthConfigured()).toBe(true);
  });

  it('getAuth configures privileged additionalFields as input:false, disables username enumeration, and invalidates cache on GOOGLE_CLIENT_SECRET or DB changes', async () => {
    const fakeDb = { select: vi.fn(), update: vi.fn() };
    mockGetDb.mockReturnValue(fakeDb);
    mockBetterAuth.mockImplementation((opts) => ({
      opts,
      api: { getSession: vi.fn() },
    }));

    const { getAuth } = await import('@/lib/auth');

    vi.stubEnv('GOOGLE_CLIENT_ID', 'cid-1');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'sec-1');
    const first = getAuth();
    expect(first).not.toBeNull();
    expect(getAuth()).toBe(first);
    expect(mockBetterAuth).toHaveBeenCalledTimes(1);

    const passedOpts = mockBetterAuth.mock.calls[0][0] as {
      disabledPaths?: string[];
      socialProviders?: { google?: { clientId: string; clientSecret: string } };
      user?: { additionalFields?: Record<string, { input?: boolean }> };
    };
    expect(passedOpts.disabledPaths).toEqual(['/is-username-available']);
    expect(passedOpts.socialProviders?.google).toEqual({
      clientId: 'cid-1',
      clientSecret: 'sec-1',
    });
    expect(passedOpts.user?.additionalFields?.role?.input).toBe(false);
    expect(passedOpts.user?.additionalFields?.studentCode?.input).toBe(false);
    expect(passedOpts.user?.additionalFields?.preferredLang?.input).toBe(false);
    expect(passedOpts.user?.additionalFields?.mustChangePassword?.input).toBe(false);

    // Changing only GOOGLE_CLIENT_SECRET must produce a new singleton instance
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'sec-2');
    const second = getAuth();
    expect(second).not.toBe(first);
    expect(mockBetterAuth).toHaveBeenCalledTimes(2);

    // When DATABASE_URL becomes unavailable, getAuth clears cache and returns null
    mockGetDb.mockReturnValue(null);
    expect(getAuth()).toBeNull();
    expect((globalThis as Record<string, unknown>).__appAuth).toBeUndefined();
  });

  it('getServerSession awaits headers() first, normalizes guest/unknown roles to student, and returns null on errors', async () => {
    mockGetDb.mockReturnValue(null);
    const { getServerSession } = await import('@/lib/auth');

    expect(await getServerSession()).toBeNull();
    expect(mockHeaders).toHaveBeenCalledTimes(1);

    const mockGetSession = vi.fn();
    mockGetDb.mockReturnValue({ select: vi.fn() });
    mockBetterAuth.mockReturnValue({ api: { getSession: mockGetSession } });

    mockGetSession.mockResolvedValueOnce({
      user: {
        id: 'u-1',
        name: 'Student One',
        email: 's1@example.com',
        role: 'guest',
        preferredLang: 'fr',
        mustChangePassword: 1,
      },
    });
    const session = await getServerSession();
    expect(session?.user).toMatchObject({
      id: 'u-1',
      role: 'student',
      preferredLang: 'vi',
      mustChangePassword: true,
    });

    mockGetSession.mockRejectedValueOnce(new Error('DB connection lost'));
    expect(await getServerSession()).toBeNull();
  });

  it('getCurrentUserProfileResult distinguishes unauthenticated, error, and credential password presence', async () => {
    const selectChain = (rows: unknown[]) => ({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue(rows),
        }),
      }),
    });

    const mockSelect = vi.fn();
    mockGetDb.mockReturnValue({ select: mockSelect });
    mockBetterAuth.mockReturnValue({ api: { getSession: vi.fn() } });

    const { getCurrentUserProfileResult } = await import('@/lib/auth');

    expect(await getCurrentUserProfileResult(null)).toEqual({
      status: 'unauthenticated',
    });

    const activeSession = {
      user: {
        id: 'u-oauth',
        name: 'OAuth User',
        email: 'oauth@example.com',
        username: null,
        displayUsername: null,
        role: 'student' as const,
        studentCode: null,
        preferredLang: 'en' as const,
        mustChangePassword: false,
      },
    };

    // OAuth-only or empty password row -> hasCredentialPassword: false
    mockSelect
      .mockReturnValueOnce(
        selectChain([
          {
            id: 'u-oauth',
            name: 'OAuth User',
            email: 'oauth@example.com',
            username: null,
            displayUsername: null,
            role: 'student',
            studentCode: null,
            preferredLang: 'en',
            mustChangePassword: false,
          },
        ]),
      )
      .mockReturnValueOnce(selectChain([{ password: '' }]));

    const oauthProfile = await getCurrentUserProfileResult(activeSession);
    expect(oauthProfile).toEqual({
      status: 'ok',
      profile: expect.objectContaining({
        id: 'u-oauth',
        hasCredentialPassword: false,
        preferredLang: 'en',
      }),
    });

    // DB failure -> status: 'error'
    mockSelect.mockImplementationOnce(() => {
      throw new Error('pg timeout');
    });
    expect(await getCurrentUserProfileResult(activeSession)).toEqual({
      status: 'error',
    });
  });
});
