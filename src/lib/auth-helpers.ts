import { z } from 'zod';
import type { MessageKey } from '@/lib/i18n/messages';

export const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,30}$/;
export const MIN_PASSWORD_LENGTH = 8;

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
  return trimmed;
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
    password: z.string().min(MIN_PASSWORD_LENGTH),
    confirmPassword: z.string().min(1),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'PASSWORD_MISMATCH',
  });

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  studentCode: z
    .string()
    .trim()
    .max(32)
    .nullable()
    .optional()
    .transform((val) => {
      if (val === undefined || val === null || val === '') {
        return null;
      }
      return val;
    }),
  preferredLang: z.enum(['vi', 'en']),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(MIN_PASSWORD_LENGTH),
    confirmPassword: z.string().min(1),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'PASSWORD_MISMATCH',
  });

export function mapAuthErrorToMessageKey(
  error: { code?: string; message?: string } | null | undefined,
  context: 'login' | 'register' | 'password',
): MessageKey {
  if (context === 'login') {
    return 'auth.error.invalidCredentials';
  }

  const code = error?.code?.toUpperCase() ?? '';
  const message = error?.message?.toLowerCase() ?? '';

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
  return 'auth.error.generic';
}
