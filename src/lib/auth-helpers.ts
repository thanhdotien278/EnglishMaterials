import { z } from 'zod';
import type { MessageKey } from '@/lib/i18n/messages';

export const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,30}$/;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

const DISALLOWED_CALLBACK_PREFIXES = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/account-inactive',
  '/api',
];

export function detectLoginMethod(identifier: string): 'email' | 'username' {
  return identifier.trim().includes('@') ? 'email' : 'username';
}

export function sanitizeCallbackUrl(raw: string | null | undefined): string {
  if (typeof raw !== 'string') {
    return '/';
  }
  const trimmed = raw.trim();
  if (
    !trimmed ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\x00-\x1f\x7f]/.test(trimmed)
  ) {
    return '/';
  }

  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') {
      return '/';
    }
    const pathname = parsed.pathname;
    if (!pathname.startsWith('/') || pathname.startsWith('//')) {
      return '/';
    }
    const normalizedPathname = pathname.toLowerCase();
    if (
      DISALLOWED_CALLBACK_PREFIXES.some(
        (prefix) =>
          normalizedPathname === prefix ||
          normalizedPathname.startsWith(`${prefix}/`),
      )
    ) {
      return '/';
    }
    return `${pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/';
  }
}

const DISALLOWED_SIGNUP_VALUES = new Set(['false', '0', 'off', 'no']);

export function isPublicRegistrationEnabled(): boolean {
  const raw = process.env.ALLOW_PUBLIC_REGISTRATION?.trim().toLowerCase();
  if (!raw) {
    return process.env.NODE_ENV !== 'production';
  }
  return !DISALLOWED_SIGNUP_VALUES.has(raw);
}

export function isAllowedRequestOrigin(request: Request): boolean {
  const originHeader = request.headers.get('origin');
  if (!originHeader) {
    return true;
  }

  try {
    const requestOrigin = new URL(request.url).origin;
    if (originHeader === requestOrigin) {
      return true;
    }

    const configuredUrl = process.env.BETTER_AUTH_URL?.trim();
    if (configuredUrl) {
      const configuredOrigin = new URL(configuredUrl).origin;
      if (originHeader === configuredOrigin) {
        return true;
      }
    }
  } catch {
    return false;
  }

  return false;
}

export const loginSchema = z.object({
  identifier: z.string().trim().min(1),
  password: z.string().min(1),
});

export const registerSchema = z
  .object({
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
    password: z
      .string()
      .min(MIN_PASSWORD_LENGTH)
      .max(MAX_PASSWORD_LENGTH, 'PASSWORD_TOO_LONG'),
    confirmPassword: z.string().min(1),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'PASSWORD_MISMATCH',
  });

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  studentCode: z
    .union([z.string().trim().max(32, 'STUDENT_CODE_TOO_LONG'), z.null()])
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
  preferredLang: z.enum(['vi', 'en']),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z
      .string()
      .min(MIN_PASSWORD_LENGTH)
      .max(MAX_PASSWORD_LENGTH, 'PASSWORD_TOO_LONG'),
    confirmPassword: z.string().min(1),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'PASSWORD_MISMATCH',
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    path: ['newPassword'],
    message: 'PASSWORD_UNCHANGED',
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(1),
    newPassword: z
      .string()
      .min(MIN_PASSWORD_LENGTH)
      .max(MAX_PASSWORD_LENGTH, 'PASSWORD_TOO_LONG'),
    confirmPassword: z.string().min(1),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'PASSWORD_MISMATCH',
  });

const INFRASTRUCTURE_LOGIN_CODES = new Set([
  'SERVICE_UNAVAILABLE',
  'INTERNAL_SERVER_ERROR',
  'TOO_MANY_REQUESTS',
  'RATE_LIMIT_EXCEEDED',
]);

export function mapAuthErrorToMessageKey(
  error:
    { code?: string; message?: string; status?: number } | null | undefined,
  context: 'login' | 'register' | 'password' | 'reset',
): MessageKey {
  const code = error?.code?.toUpperCase() ?? '';
  const message = error?.message?.toLowerCase() ?? '';
  const status = error?.status;

  if (context === 'login') {
    if (
      code === 'ACCOUNT_INACTIVE' ||
      message.includes('account_inactive') ||
      status === 403
    ) {
      return 'auth.error.accountInactive';
    }
    if (
      (typeof status === 'number' && (status === 429 || status >= 500)) ||
      INFRASTRUCTURE_LOGIN_CODES.has(code)
    ) {
      return 'auth.error.generic';
    }
    return 'auth.error.invalidCredentials';
  }

  if (context === 'register') {
    if (
      code === 'USER_ALREADY_EXISTS' ||
      code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' ||
      message.includes('user already exists')
    ) {
      return 'auth.error.emailTaken';
    }
    if (
      code === 'USERNAME_IS_ALREADY_TAKEN' ||
      code === 'USERNAME_ALREADY_EXISTS' ||
      message.includes('username is already taken')
    ) {
      return 'auth.error.usernameTaken';
    }
    if (
      code === 'INVALID_USERNAME' ||
      code === 'USERNAME_TOO_SHORT' ||
      code === 'USERNAME_TOO_LONG'
    ) {
      return 'auth.error.invalidUsername';
    }
    if (code === 'PASSWORD_TOO_SHORT') {
      return 'auth.error.passwordTooShort';
    }
    if (code === 'PASSWORD_TOO_LONG') {
      return 'auth.error.passwordTooLong';
    }
    return 'auth.error.generic';
  }

  if (context === 'reset') {
    if (
      code === 'INVALID_TOKEN' ||
      code === 'TOKEN_EXPIRED' ||
      message.includes('invalid token') ||
      message.includes('expired')
    ) {
      return 'auth.reset.invalidToken';
    }
    if (code === 'PASSWORD_TOO_SHORT') {
      return 'auth.error.passwordTooShort';
    }
    if (code === 'PASSWORD_TOO_LONG') {
      return 'auth.error.passwordTooLong';
    }
    return 'auth.error.generic';
  }

  if (
    code === 'INVALID_PASSWORD' ||
    message.includes('invalid password') ||
    message.includes('incorrect password')
  ) {
    return 'auth.error.invalidCurrentPassword';
  }
  if (code === 'PASSWORD_TOO_SHORT') {
    return 'auth.error.passwordTooShort';
  }
  if (code === 'PASSWORD_TOO_LONG') {
    return 'auth.error.passwordTooLong';
  }
  if (code === 'PASSWORD_UNCHANGED') {
    return 'auth.error.passwordUnchanged';
  }
  return 'auth.error.generic';
}
