import { describe, expect, it, vi } from 'vitest';
import {
  changePasswordSchema,
  detectLoginMethod,
  isAllowedRequestOrigin,
  mapAuthErrorToMessageKey,
  profileUpdateSchema,
  registerSchema,
  sanitizeCallbackUrl,
} from '@/lib/auth-helpers';

describe('auth helpers and validation schemas', () => {
  it('detects email vs username login identifiers', () => {
    expect(detectLoginMethod('student@example.com')).toBe('email');
    expect(detectLoginMethod('  hv07@example.com  ')).toBe('email');
    expect(detectLoginMethod('ck1_51_hv07')).toBe('username');
    expect(detectLoginMethod('  hv.07-a  ')).toBe('username');
  });

  it('sanitizes callbackUrl to internal non-auth paths only', () => {
    expect(sanitizeCallbackUrl('/profile')).toBe('/profile');
    expect(sanitizeCallbackUrl(' /courses?track=ielts ')).toBe(
      '/courses?track=ielts',
    );
    expect(sanitizeCallbackUrl('https://evil.example/phish')).toBe('/');
    expect(sanitizeCallbackUrl('//evil.example/phish')).toBe('/');
    expect(sanitizeCallbackUrl('/foo/..//evil.com')).toBe('/');
    expect(sanitizeCallbackUrl('/.///evil.com')).toBe('/');
    expect(sanitizeCallbackUrl('/\\evil.example')).toBe('/');
    expect(sanitizeCallbackUrl('/profile\nX-Injected: 1')).toBe('/');
    expect(sanitizeCallbackUrl('/login')).toBe('/');
    expect(sanitizeCallbackUrl('/Login')).toBe('/');
    expect(sanitizeCallbackUrl('/login?callbackUrl=%2Flogin')).toBe('/');
    expect(sanitizeCallbackUrl('/register')).toBe('/');
    expect(sanitizeCallbackUrl('/Register/step2')).toBe('/');
    expect(sanitizeCallbackUrl('/api/auth/sign-out')).toBe('/');
    expect(sanitizeCallbackUrl('/API/profile')).toBe('/');
    expect(sanitizeCallbackUrl('')).toBe('/');
    expect(sanitizeCallbackUrl(undefined)).toBe('/');
  });

  it('validates same-origin or configured BETTER_AUTH_URL origin', () => {
    vi.stubEnv('BETTER_AUTH_URL', 'https://app.example.com');

    expect(
      isAllowedRequestOrigin(new Request('http://localhost:3500/api/profile')),
    ).toBe(true);
    expect(
      isAllowedRequestOrigin(
        new Request('http://localhost:3500/api/profile', {
          headers: { origin: 'http://localhost:3500' },
        }),
      ),
    ).toBe(true);
    expect(
      isAllowedRequestOrigin(
        new Request('http://localhost:3500/api/profile', {
          headers: { origin: 'https://app.example.com' },
        }),
      ),
    ).toBe(true);
    expect(
      isAllowedRequestOrigin(
        new Request('http://localhost:3500/api/profile', {
          headers: { origin: 'https://evil.example' },
        }),
      ),
    ).toBe(false);
  });

  it('validates registration payload with optional username, max password length, and password confirmation', () => {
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

    const tooLongPassword = registerSchema.safeParse({
      name: 'Nguyen Van C',
      email: 'c@example.com',
      password: 'x'.repeat(129),
      confirmPassword: 'x'.repeat(129),
    });
    expect(tooLongPassword.success).toBe(false);

    const mismatch = registerSchema.safeParse({
      name: 'Nguyen Van D',
      email: 'd@example.com',
      password: 'Password123',
      confirmPassword: 'Password999',
    });
    expect(mismatch.success).toBe(false);
  });

  it('strips privileged fields in profileUpdateSchema and distinguishes omitted vs blank studentCode', () => {
    const withBlank = profileUpdateSchema.safeParse({
      name: '  Le Minh  ',
      studentCode: '   ',
      preferredLang: 'en',
      role: 'admin',
      mustChangePassword: false,
    });
    expect(withBlank.success).toBe(true);
    if (withBlank.success) {
      expect(withBlank.data).toEqual({
        name: 'Le Minh',
        studentCode: null,
        preferredLang: 'en',
      });
    }

    const omittedCode = profileUpdateSchema.safeParse({
      name: 'Le Minh',
      preferredLang: 'vi',
    });
    expect(omittedCode.success).toBe(true);
    if (omittedCode.success) {
      expect(omittedCode.data.studentCode).toBeUndefined();
    }
  });

  it('validates changePasswordSchema including unchanged and max length constraints', () => {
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

    const unchanged = changePasswordSchema.safeParse({
      currentPassword: 'SamePassword123',
      newPassword: 'SamePassword123',
      confirmPassword: 'SamePassword123',
    });
    expect(unchanged.success).toBe(false);
    if (!unchanged.success) {
      expect(unchanged.error.issues[0]?.message).toBe('PASSWORD_UNCHANGED');
    }

    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'oldPassword',
        newPassword: 'a'.repeat(129),
        confirmPassword: 'a'.repeat(129),
      }).success,
    ).toBe(false);
  });

  it('maps login errors cleanly between invalid credentials and service outages', () => {
    expect(
      mapAuthErrorToMessageKey({ code: 'USER_NOT_FOUND' }, 'login'),
    ).toBe('auth.error.invalidCredentials');
    expect(
      mapAuthErrorToMessageKey({ code: 'INVALID_PASSWORD' }, 'login'),
    ).toBe('auth.error.invalidCredentials');
    expect(
      mapAuthErrorToMessageKey({ status: 503 }, 'login'),
    ).toBe('auth.error.generic');
    expect(
      mapAuthErrorToMessageKey({ code: 'TOO_MANY_REQUESTS', status: 429 }, 'login'),
    ).toBe('auth.error.generic');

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
