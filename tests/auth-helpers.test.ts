import { describe, expect, it } from 'vitest';
import {
  changePasswordSchema,
  detectLoginMethod,
  mapAuthErrorToMessageKey,
  profileUpdateSchema,
  registerSchema,
  sanitizeCallbackUrl,
} from '@/lib/auth-helpers';

describe('auth helpers and validation schemas', () => {
  it('detects email vs username login identifiers', () => {
    expect(detectLoginMethod('student@example.com')).toBe('email');
    expect(detectLoginMethod('  hv07@levienlanhuong.com  ')).toBe('email');
    expect(detectLoginMethod('ck1_51_hv07')).toBe('username');
    expect(detectLoginMethod('  hv.07-a  ')).toBe('username');
  });

  it('sanitizes callbackUrl to internal relative paths only', () => {
    expect(sanitizeCallbackUrl('/profile')).toBe('/profile');
    expect(sanitizeCallbackUrl(' /courses?track=ielts ')).toBe(
      '/courses?track=ielts',
    );
    expect(sanitizeCallbackUrl('https://evil.example/phish')).toBe('/');
    expect(sanitizeCallbackUrl('//evil.example/phish')).toBe('/');
    expect(sanitizeCallbackUrl('/\\evil.example')).toBe('/');
    expect(sanitizeCallbackUrl('/profile\nX-Injected: 1')).toBe('/');
    expect(sanitizeCallbackUrl('')).toBe('/');
    expect(sanitizeCallbackUrl(undefined)).toBe('/');
  });

  it('validates registration payload with optional username and password confirmation', () => {
    const validWithUsername = registerSchema.safeParse({
      name: 'Nguyen Van A',
      email: 'Student@Example.COM',
      username: 'ck1_51_hv07',
      password: 'Password123',
      confirmPassword: 'Password123',
    });
    expect(validWithUsername.success).toBe(true);
    if (validWithUsername.success) {
      expect(validWithUsername.data.email).toBe('student@example.com');
      expect(validWithUsername.data.username).toBe('ck1_51_hv07');
    }

    const validWithoutUsername = registerSchema.safeParse({
      name: 'Nguyen Van B',
      email: 'b@example.com',
      username: '   ',
      password: 'Password123',
      confirmPassword: 'Password123',
    });
    expect(validWithoutUsername.success).toBe(true);
    if (validWithoutUsername.success) {
      expect(validWithoutUsername.data.username).toBeUndefined();
    }

    const badUsername = registerSchema.safeParse({
      name: 'Nguyen Van C',
      email: 'c@example.com',
      username: 'bad user!',
      password: 'Password123',
      confirmPassword: 'Password123',
    });
    expect(badUsername.success).toBe(false);

    const mismatch = registerSchema.safeParse({
      name: 'Nguyen Van D',
      email: 'd@example.com',
      password: 'Password123',
      confirmPassword: 'Password999',
    });
    expect(mismatch.success).toBe(false);
  });

  it('strips privileged fields in profileUpdateSchema and normalizes blank studentCode', () => {
    const parsed = profileUpdateSchema.safeParse({
      name: '  Le Minh  ',
      studentCode: '   ',
      preferredLang: 'en',
      role: 'admin',
      mustChangePassword: false,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({
        name: 'Le Minh',
        studentCode: null,
        preferredLang: 'en',
      });
    }
  });

  it('validates changePasswordSchema', () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'oldPassword',
        newPassword: 'newPassword123',
        confirmPassword: 'newPassword123',
      }).success,
    ).toBe(true);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'oldPassword',
        newPassword: 'short',
        confirmPassword: 'short',
      }).success,
    ).toBe(false);
  });

  it('maps login errors to generic credentials message and context-specific register/password errors', () => {
    expect(
      mapAuthErrorToMessageKey({ code: 'USER_NOT_FOUND' }, 'login'),
    ).toBe('auth.error.invalidCredentials');
    expect(
      mapAuthErrorToMessageKey({ code: 'INVALID_PASSWORD' }, 'login'),
    ).toBe('auth.error.invalidCredentials');

    expect(
      mapAuthErrorToMessageKey(
        { code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' },
        'register',
      ),
    ).toBe('auth.error.emailTaken');
    expect(
      mapAuthErrorToMessageKey({ code: 'USERNAME_IS_ALREADY_TAKEN' }, 'register'),
    ).toBe('auth.error.usernameTaken');

    expect(
      mapAuthErrorToMessageKey({ code: 'INVALID_PASSWORD' }, 'password'),
    ).toBe('auth.error.invalidCurrentPassword');
  });
});
