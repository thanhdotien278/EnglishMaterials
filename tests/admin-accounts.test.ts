import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAdminAccountSchema,
  parseAdminAccountsQuery,
  updateAdminAccountSchema,
} from '@/lib/admin/accounts-validation';
import { ForbiddenError, UnauthorizedError } from '@/lib/rbac';

const mockRequireRole = vi.fn();
const mockIsAllowedRequestOrigin = vi.fn((_req?: Request) => true);
const mockListAdminAccounts = vi.fn();
const mockCreateAdminAccount = vi.fn();
const mockUpdateAdminAccount = vi.fn();
const mockResetAdminAccountPassword = vi.fn();

vi.mock('@/lib/rbac', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/rbac')>('@/lib/rbac');
  return {
    ...actual,
    requireRole: (...args: unknown[]) => mockRequireRole(...args),
  };
});

vi.mock('@/lib/auth-helpers', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/auth-helpers')>(
      '@/lib/auth-helpers',
    );
  return {
    ...actual,
    isAllowedRequestOrigin: (req: Request) => mockIsAllowedRequestOrigin(req),
  };
});

vi.mock('@/lib/admin/accounts-service', async () => {
  const actual = await vi.importActual<
    typeof import('@/lib/admin/accounts-service')
  >('@/lib/admin/accounts-service');
  return {
    ...actual,
    listAdminAccounts: (...args: unknown[]) => mockListAdminAccounts(...args),
    createAdminAccount: (...args: unknown[]) => mockCreateAdminAccount(...args),
    updateAdminAccount: (...args: unknown[]) => mockUpdateAdminAccount(...args),
    resetAdminAccountPassword: (...args: unknown[]) =>
      mockResetAdminAccountPassword(...args),
  };
});

describe('Story 6.4: admin accounts validation, API routes, and service guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAllowedRequestOrigin.mockReturnValue(true);
    mockRequireRole.mockResolvedValue({
      user: { id: 'admin-1', role: 'admin', isActive: true },
    });
  });

  it('parses list query and validates create/update payloads', () => {
    expect(
      parseAdminAccountsQuery(
        new URLSearchParams(
          'search=  lan  &role=teacher&status=inactive&page=2&pageSize=500',
        ),
      ),
    ).toEqual({
      search: 'lan',
      role: 'teacher',
      status: 'inactive',
      page: 2,
      pageSize: 100,
    });

    expect(
      createAdminAccountSchema.safeParse({
        name: 'Nguyen Van A',
        email: 'NVA@Example.com',
        username: 'hv_01',
        role: 'student',
        studentCode: 'HV01',
      }).success,
    ).toBe(true);

    expect(
      createAdminAccountSchema.safeParse({
        name: 'A',
        email: 'bad-email',
        role: 'student',
      }).success,
    ).toBe(false);

    expect(updateAdminAccountSchema.safeParse({}).success).toBe(false);
    expect(
      updateAdminAccountSchema.safeParse({ isActive: false }).success,
    ).toBe(true);
  });

  it('GET / POST /api/admin/accounts enforce RBAC, origin, and no-store headers', async () => {
    const { GET, POST } = await import('@/app/api/admin/accounts/route');

    mockRequireRole.mockRejectedValueOnce(new UnauthorizedError());
    const unauthRes = await GET(
      new Request('http://localhost:3500/api/admin/accounts'),
    );
    expect(unauthRes.status).toBe(401);

    mockRequireRole.mockRejectedValueOnce(new ForbiddenError());
    const forbRes = await GET(
      new Request('http://localhost:3500/api/admin/accounts'),
    );
    expect(forbRes.status).toBe(403);

    mockListAdminAccounts.mockResolvedValueOnce({
      ok: true,
      data: {
        items: [],
        total: 0,
        page: 1,
        pageSize: 20,
        totalPages: 1,
        summary: {
          total: 0,
          active: 0,
          inactive: 0,
          adminCount: 0,
          teacherCount: 0,
          studentCount: 0,
        },
      },
    });
    const okRes = await GET(
      new Request('http://localhost:3500/api/admin/accounts?role=teacher'),
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('cache-control')).toBe('no-store');

    mockIsAllowedRequestOrigin.mockReturnValueOnce(false);
    const badOriginRes = await POST(
      new Request('http://localhost:3500/api/admin/accounts', {
        method: 'POST',
      }),
    );
    expect(badOriginRes.status).toBe(403);

    mockCreateAdminAccount.mockResolvedValueOnce({
      ok: true,
      data: {
        account: {
          id: 'u-new',
          name: 'Hoc Vien',
          email: 'hv@example.com',
          username: 'hv01',
          role: 'student',
          studentCode: 'HV01',
          preferredLang: 'vi',
          isActive: true,
          mustChangePassword: true,
          enrolledClassCount: 0,
          teachingClassCount: 0,
          createdAt: '2026-12-08T00:00:00.000Z',
          updatedAt: '2026-12-08T00:00:00.000Z',
        },
        temporaryPassword: 'TempPass1234',
      },
    });
    const createdRes = await POST(
      new Request('http://localhost:3500/api/admin/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Hoc Vien',
          email: 'hv@example.com',
          username: 'hv01',
          role: 'student',
          studentCode: 'HV01',
        }),
      }),
    );
    expect(createdRes.status).toBe(201);
    expect(createdRes.headers.get('cache-control')).toBe('no-store');
  });

  it('PATCH /api/admin/accounts/[userId] and POST reset-password route work and map conflicts', async () => {
    const { PATCH } = await import('@/app/api/admin/accounts/[userId]/route');
    const { POST: resetPost } =
      await import('@/app/api/admin/accounts/[userId]/reset-password/route');

    mockUpdateAdminAccount.mockResolvedValueOnce({
      ok: false,
      status: 409,
      code: 'SELF_DEACTIVATE_FORBIDDEN',
    });
    const selfRes = await PATCH(
      new Request('http://localhost:3500/api/admin/accounts/admin-1', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: false }),
      }),
      { params: Promise.resolve({ userId: 'admin-1' }) },
    );
    expect(selfRes.status).toBe(409);
    expect(await selfRes.json()).toEqual({
      error: 'SELF_DEACTIVATE_FORBIDDEN',
    });

    mockResetAdminAccountPassword.mockResolvedValueOnce({
      ok: true,
      data: {
        userId: 'u-2',
        name: 'Student Two',
        email: 's2@example.com',
        username: null,
        temporaryPassword: 'ResetPass123',
      },
    });
    const resetRes = await resetPost(
      new Request(
        'http://localhost:3500/api/admin/accounts/u-2/reset-password',
        { method: 'POST' },
      ),
      { params: Promise.resolve({ userId: 'u-2' }) },
    );
    expect(resetRes.status).toBe(200);
    expect(await resetRes.json()).toMatchObject({
      userId: 'u-2',
      temporaryPassword: 'ResetPass123',
    });
  });

  it('updateAdminAccount and resetAdminAccountPassword enforce self/last-admin guards and revoke sessions in DB tx', async () => {
    const actualService = await vi.importActual<
      typeof import('@/lib/admin/accounts-service')
    >('@/lib/admin/accounts-service');

    const adminRow = {
      id: 'admin-1',
      name: 'Main Admin',
      email: 'admin@example.com',
      username: 'admin1',
      role: 'admin',
      studentCode: null,
      preferredLang: 'vi',
      isActive: true,
      mustChangePassword: false,
      createdAt: new Date('2026-12-01T00:00:00Z'),
      updatedAt: new Date('2026-12-01T00:00:00Z'),
    };

    const makeTx = (selectQueues: unknown[][]) => {
      let selectIdx = 0;
      const deletedWhere = vi.fn().mockResolvedValue(undefined);
      const updatedReturning = vi
        .fn()
        .mockResolvedValue([{ ...adminRow, isActive: false }]);
      const updatedWhere = vi.fn(() => ({ returning: updatedReturning }));
      const updatedSet = vi.fn(() => ({ where: updatedWhere }));
      return {
        tx: {
          select: vi.fn(() => ({
            from: () => ({
              where: () => {
                const nextRows = selectQueues[selectIdx++] ?? [];
                const promise = Promise.resolve(nextRows);
                return Object.assign(promise, {
                  limit: () => Promise.resolve(nextRows),
                });
              },
            }),
          })),
          update: vi.fn(() => ({ set: updatedSet })),
          insert: vi.fn(() => ({
            values: vi.fn().mockResolvedValue(undefined),
          })),
          delete: vi.fn(() => ({ where: deletedWhere })),
        },
        deletedWhere,
        updatedSet,
      };
    };

    const selfLockDb = {
      select: vi.fn(),
      transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
        fn(makeTx([[adminRow]]).tx),
    };
    const selfRes = await actualService.updateAdminAccount(
      'admin-1',
      { isActive: false },
      'admin-1',
      selfLockDb as never,
    );
    expect(selfRes).toEqual({
      ok: false,
      status: 409,
      code: 'SELF_DEACTIVATE_FORBIDDEN',
    });

    const lastAdminDb = {
      select: vi.fn(),
      transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
        fn(makeTx([[adminRow], [{ total: 0 }]]).tx),
    };
    const lastRes = await actualService.updateAdminAccount(
      'admin-1',
      { isActive: false },
      'admin-2',
      lastAdminDb as never,
    );
    expect(lastRes).toEqual({
      ok: false,
      status: 409,
      code: 'LAST_ADMIN_PROTECTED',
    });

    const studentRow = { ...adminRow, id: 'u-stu', role: 'student' };
    const lockOkState = makeTx([[studentRow], [{ total: 1 }], [{ total: 0 }]]);
    const lockOkDb = {
      select: vi.fn(),
      transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
        fn(lockOkState.tx),
    };
    const lockOkRes = await actualService.updateAdminAccount(
      'u-stu',
      { isActive: false },
      'admin-1',
      lockOkDb as never,
    );
    expect(lockOkRes.ok).toBe(true);
    expect(lockOkState.deletedWhere).toHaveBeenCalledTimes(1);

    const resetState = makeTx([[studentRow], [{ id: 'cred-1' }]]);
    const resetDb = {
      select: vi.fn(),
      transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
        fn(resetState.tx),
    };
    const resetRes = await actualService.resetAdminAccountPassword(
      'u-stu',
      resetDb as never,
    );
    expect(resetRes.ok).toBe(true);
    if (resetRes.ok) {
      expect(resetRes.data.temporaryPassword.length).toBeGreaterThanOrEqual(12);
    }
    expect(resetState.deletedWhere).toHaveBeenCalledTimes(1);
  });
});
