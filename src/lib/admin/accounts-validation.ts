import { z } from 'zod';
import { USERNAME_REGEX } from '@/lib/auth-helpers';

export const ACCOUNT_ROLES = ['student', 'teacher', 'admin'] as const;
export type AccountRole = (typeof ACCOUNT_ROLES)[number];

export const ACCOUNT_ROLE_FILTERS = ['all', ...ACCOUNT_ROLES] as const;
export type AccountRoleFilter = (typeof ACCOUNT_ROLE_FILTERS)[number];

export const ACCOUNT_STATUS_FILTERS = ['all', 'active', 'inactive'] as const;
export type AccountStatusFilter = (typeof ACCOUNT_STATUS_FILTERS)[number];

export interface AdminAccountListQuery {
  search: string;
  role: AccountRoleFilter;
  status: AccountStatusFilter;
  page: number;
  pageSize: number;
}

export interface AdminAccountRecord {
  id: string;
  name: string;
  email: string;
  username: string | null;
  role: AccountRole;
  studentCode: string | null;
  preferredLang: 'vi' | 'en';
  isActive: boolean;
  mustChangePassword: boolean;
  enrolledClassCount: number;
  teachingClassCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAccountsSummary {
  total: number;
  active: number;
  inactive: number;
  adminCount: number;
  teacherCount: number;
  studentCount: number;
}

export interface AdminAccountListResponse {
  items: AdminAccountRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  summary: AdminAccountsSummary;
}

export const DEFAULT_ACCOUNTS_PAGE_SIZE = 20;
export const MAX_ACCOUNTS_PAGE_SIZE = 100;

export function parseAdminAccountsQuery(
  params: URLSearchParams | Record<string, string | string[] | undefined>,
): AdminAccountListQuery {
  const read = (key: string): string => {
    if (params instanceof URLSearchParams) {
      return params.get(key) ?? '';
    }
    const val = params[key];
    return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
  };

  const search = read('search').trim().slice(0, 120);
  const rawRole = read('role').trim();
  const role: AccountRoleFilter = (
    ACCOUNT_ROLE_FILTERS as readonly string[]
  ).includes(rawRole)
    ? (rawRole as AccountRoleFilter)
    : 'all';

  const rawStatus = read('status').trim();
  const status: AccountStatusFilter = (
    ACCOUNT_STATUS_FILTERS as readonly string[]
  ).includes(rawStatus)
    ? (rawStatus as AccountStatusFilter)
    : 'all';

  const parsedPage = Number.parseInt(read('page'), 10);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const parsedPageSize = Number.parseInt(read('pageSize'), 10);
  const pageSize =
    Number.isFinite(parsedPageSize) && parsedPageSize >= 1
      ? Math.min(MAX_ACCOUNTS_PAGE_SIZE, parsedPageSize)
      : DEFAULT_ACCOUNTS_PAGE_SIZE;

  return { search, role, status, page, pageSize };
}

export const createAdminAccountSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  username: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined))
    .refine((val) => val === undefined || USERNAME_REGEX.test(val), {
      message: 'INVALID_USERNAME',
    }),
  role: z.enum(ACCOUNT_ROLES),
  studentCode: z
    .union([z.string().trim().max(32), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined || val === null || val === '') {
        return null;
      }
      return val;
    }),
});

export type CreateAdminAccountInput = z.infer<typeof createAdminAccountSchema>;

export const updateAdminAccountSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    role: z.enum(ACCOUNT_ROLES).optional(),
    isActive: z.boolean().optional(),
    studentCode: z
      .union([z.string().trim().max(32), z.null()])
      .optional()
      .transform((val) => {
        if (val === undefined) {
          return undefined;
        }
        if (val === null || val === '') {
          return null;
        }
        return val;
      }),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.role !== undefined ||
      data.isActive !== undefined ||
      data.studentCode !== undefined,
    { message: 'EMPTY_UPDATE_PAYLOAD' },
  );

export interface UpdateAdminAccountInput {
  name?: string;
  role?: AccountRole;
  isActive?: boolean;
  studentCode?: string | null;
}
