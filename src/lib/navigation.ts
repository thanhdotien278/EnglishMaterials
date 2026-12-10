import type { MessageKey } from '@/lib/i18n/messages';

export type UserRole = 'guest' | 'student' | 'teacher' | 'admin';

export type NavIconName =
  | 'home'
  | 'book'
  | 'bookMarked'
  | 'clipboard'
  | 'pen'
  | 'users'
  | 'checkSquare'
  | 'barChart'
  | 'shield'
  | 'settings'
  | 'user';

export interface NavItem {
  id: string;
  href: string;
  labelKey: MessageKey;
  icon: NavIconName;
}

export interface NavGroup {
  id: string;
  labelKey: MessageKey;
  items: NavItem[];
}

const VALID_ROLES = new Set<UserRole>(['guest', 'student', 'teacher', 'admin']);

const PUBLIC_GROUP: NavGroup = {
  id: 'public',
  labelKey: 'nav.group.public',
  items: [
    { id: 'home', href: '/', labelKey: 'nav.home', icon: 'home' },
    { id: 'courses', href: '/courses', labelKey: 'nav.courses', icon: 'book' },
    {
      id: 'writing-guides',
      href: '/writing/guides',
      labelKey: 'nav.writingGuides',
      icon: 'bookMarked',
    },
  ],
};

const STUDENT_GROUP: NavGroup = {
  id: 'student',
  labelKey: 'nav.group.student',
  items: [
    {
      id: 'my-results',
      href: '/my-results',
      labelKey: 'nav.myResults',
      icon: 'clipboard',
    },
    {
      id: 'writing-practice',
      href: '/writing/practice',
      labelKey: 'nav.writingPractice',
      icon: 'pen',
    },
  ],
};

const TEACHER_GROUP: NavGroup = {
  id: 'teacher',
  labelKey: 'nav.group.teacher',
  items: [
    {
      id: 'teacher-classes',
      href: '/teacher/classes',
      labelKey: 'nav.teacherClasses',
      icon: 'users',
    },
    {
      id: 'teacher-grading',
      href: '/teacher/grading',
      labelKey: 'nav.teacherGrading',
      icon: 'checkSquare',
    },
    {
      id: 'teacher-reports',
      href: '/teacher/reports',
      labelKey: 'nav.teacherReports',
      icon: 'barChart',
    },
  ],
};

const ADMIN_GROUP: NavGroup = {
  id: 'admin',
  labelKey: 'nav.group.admin',
  items: [
    {
      id: 'admin-overview',
      href: '/admin',
      labelKey: 'nav.adminOverview',
      icon: 'shield',
    },
    {
      id: 'admin-accounts',
      href: '/admin/accounts',
      labelKey: 'nav.adminAccounts',
      icon: 'users',
    },
    {
      id: 'admin-lessons',
      href: '/admin/lessons',
      labelKey: 'nav.adminLessons',
      icon: 'bookMarked',
    },
    {
      id: 'admin-settings',
      href: '/admin/settings',
      labelKey: 'nav.adminSettings',
      icon: 'settings',
    },
  ],
};

const ACCOUNT_GROUP: NavGroup = {
  id: 'account',
  labelKey: 'nav.group.account',
  items: [
    {
      id: 'profile',
      href: '/profile',
      labelKey: 'nav.profile',
      icon: 'user',
    },
  ],
};

export function normalizeRole(role: unknown): UserRole {
  if (typeof role === 'string' && VALID_ROLES.has(role as UserRole)) {
    return role as UserRole;
  }
  return 'guest';
}

export function getNavGroupsForRole(role: unknown): NavGroup[] {
  const normalized = normalizeRole(role);

  switch (normalized) {
    case 'student':
      return [PUBLIC_GROUP, STUDENT_GROUP, ACCOUNT_GROUP];
    case 'teacher':
      return [PUBLIC_GROUP, TEACHER_GROUP, ACCOUNT_GROUP];
    case 'admin':
      return [PUBLIC_GROUP, TEACHER_GROUP, ADMIN_GROUP, ACCOUNT_GROUP];
    case 'guest':
    default:
      return [PUBLIC_GROUP];
  }
}

const ROUTE_BREADCRUMBS: Array<{ prefix: string; labelKey: MessageKey }> = [
  { prefix: '/courses', labelKey: 'nav.courses' },
  { prefix: '/writing/guides', labelKey: 'nav.writingGuides' },
  { prefix: '/my-results', labelKey: 'nav.myResults' },
  { prefix: '/writing/practice', labelKey: 'nav.writingPractice' },
  { prefix: '/teacher/classes', labelKey: 'nav.teacherClasses' },
  { prefix: '/teacher/grading', labelKey: 'nav.teacherGrading' },
  { prefix: '/teacher/reports', labelKey: 'nav.teacherReports' },
  { prefix: '/admin/accounts', labelKey: 'nav.adminAccounts' },
  { prefix: '/admin/lessons', labelKey: 'nav.adminLessons' },
  { prefix: '/admin/settings', labelKey: 'nav.adminSettings' },
  { prefix: '/admin', labelKey: 'nav.adminOverview' },
  { prefix: '/profile', labelKey: 'nav.profile' },
];

export function matchesRoutePrefix(pathname: string, prefix: string): boolean {
  if (prefix === '/') {
    return pathname === '/';
  }
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export const ROLE_LABEL_KEYS: Record<UserRole, MessageKey> = {
  guest: 'shell.guestBadge',
  student: 'nav.group.student',
  teacher: 'nav.group.teacher',
  admin: 'nav.group.admin',
};

export function getBreadcrumbKey(
  pathname: string | null | undefined,
): MessageKey {
  if (!pathname || pathname === '/') {
    return 'nav.home';
  }
  const match = ROUTE_BREADCRUMBS.find((entry) =>
    matchesRoutePrefix(pathname, entry.prefix),
  );
  return match ? match.labelKey : 'nav.home';
}
