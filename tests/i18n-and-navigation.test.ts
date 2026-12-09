import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  getMessage,
  LOCALE_STORAGE_KEY,
  messages,
  normalizeLocale,
  type MessageKey,
} from '@/lib/i18n/messages';
import {
  getBreadcrumbKey,
  getNavGroupsForRole,
  matchesRoutePrefix,
  normalizeRole,
} from '@/lib/navigation';

describe('i18n dictionary and locale helpers', () => {
  it('keeps identical non-empty message keys across vi and en', () => {
    const viKeys = Object.keys(messages.vi).sort();
    const enKeys = Object.keys(messages.en).sort();

    expect(viKeys).toEqual(enKeys);
    for (const key of viKeys as MessageKey[]) {
      expect(messages.vi[key].trim().length).toBeGreaterThan(0);
      expect(messages.en[key].trim().length).toBeGreaterThan(0);
    }
  });

  it('defaults to vi and falls back to vi on invalid or missing locales', () => {
    expect(DEFAULT_LOCALE).toBe('vi');
    expect(normalizeLocale('vi')).toBe('vi');
    expect(normalizeLocale('en')).toBe('en');
    expect(normalizeLocale('fr')).toBe('vi');
    expect(normalizeLocale('')).toBe('vi');
    expect(normalizeLocale(null)).toBe('vi');
    expect(normalizeLocale(undefined)).toBe('vi');
    expect(getMessage('en', 'nav.home')).toBe('Home');
    expect(getMessage('vi', 'nav.home')).toBe('Trang chủ');
  });

  it('uses neutral EnglishMaterials branding and storage key across locales', () => {
    expect(LOCALE_STORAGE_KEY).toBe('em_locale');
    expect(messages.vi['brand.name']).toBe('EnglishMaterials');
    expect(messages.en['brand.name']).toBe('EnglishMaterials');
    expect(messages.vi['home.eyebrow']).toContain('EnglishMaterials');
    expect(messages.en['home.eyebrow']).toContain('EnglishMaterials');
  });
});

describe('role-aware navigation and breadcrumbs', () => {
  it('returns expected navigation groups for guest, student, teacher, and admin', () => {
    const guestGroups = getNavGroupsForRole('guest');
    expect(guestGroups.map((g) => g.id)).toEqual(['public']);
    expect(guestGroups[0].items.map((i) => i.href)).toEqual([
      '/',
      '/courses',
      '/writing/guides',
    ]);

    const studentGroups = getNavGroupsForRole('student');
    expect(studentGroups.map((g) => g.id)).toEqual([
      'public',
      'student',
      'account',
    ]);
    expect(studentGroups[1].items.map((i) => i.href)).toContain('/my-results');

    const teacherGroups = getNavGroupsForRole('teacher');
    expect(teacherGroups.map((g) => g.id)).toEqual([
      'public',
      'teacher',
      'account',
    ]);
    expect(teacherGroups[1].items.map((i) => i.href)).toEqual([
      '/teacher/classes',
      '/teacher/grading',
      '/teacher/reports',
    ]);

    const adminGroups = getNavGroupsForRole('admin');
    expect(adminGroups.map((g) => g.id)).toEqual([
      'public',
      'teacher',
      'admin',
      'account',
    ]);
    const adminGroup = adminGroups.find((g) => g.id === 'admin');
    expect(adminGroup?.items.map((item) => item.href)).toContain(
      '/admin/settings',
    );
  });

  it('falls back unknown roles to guest', () => {
    expect(normalizeRole('super-hacker')).toBe('guest');
    expect(normalizeRole(null)).toBe('guest');
    expect(normalizeRole(undefined)).toBe('guest');
    expect(getNavGroupsForRole('unknown-role')).toEqual(
      getNavGroupsForRole('guest'),
    );
  });

  it('resolves breadcrumbs and route prefixes with segment boundaries', () => {
    expect(getBreadcrumbKey('/')).toBe('nav.home');
    expect(getBreadcrumbKey('/courses')).toBe('nav.courses');
    expect(getBreadcrumbKey('/courses/ielts')).toBe('nav.courses');
    expect(getBreadcrumbKey('/writing/guides')).toBe('nav.writingGuides');
    expect(getBreadcrumbKey('/writing/guides/vstep-writing')).toBe(
      'nav.writingGuides',
    );
    expect(getBreadcrumbKey('/teacher/grading/123')).toBe('nav.teacherGrading');
    expect(getBreadcrumbKey('/admin/accounts')).toBe('nav.adminAccounts');
    expect(getBreadcrumbKey('/admin/settings')).toBe('nav.adminSettings');
    expect(getBreadcrumbKey('/courses-faq')).toBe('nav.home');
    expect(getBreadcrumbKey('/admin-settings')).toBe('nav.home');
    expect(getBreadcrumbKey('/unknown-path')).toBe('nav.home');

    expect(matchesRoutePrefix('/courses', '/courses')).toBe(true);
    expect(matchesRoutePrefix('/courses/ielts', '/courses')).toBe(true);
    expect(matchesRoutePrefix('/courses-faq', '/courses')).toBe(false);
    expect(matchesRoutePrefix('/admin-settings', '/admin')).toBe(false);
    expect(matchesRoutePrefix('/admin/users', '/admin')).toBe(true);
  });
});
