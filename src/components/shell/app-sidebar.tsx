'use client';

import {
  BarChart3,
  BookMarked,
  BookOpen,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Home,
  PenTool,
  Settings,
  Shield,
  User,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BrandLockup } from '@/components/brand/brand-lockup';
import { useLanguage } from '@/components/providers/language-provider';
import {
  getNavGroupsForRole,
  matchesRoutePrefix,
  type NavIconName,
  type UserRole,
} from '@/lib/navigation';
import { cn } from '@/lib/utils';

const ICONS: Record<NavIconName, LucideIcon> = {
  home: Home,
  book: BookOpen,
  bookMarked: BookMarked,
  clipboard: ClipboardList,
  pen: PenTool,
  users: Users,
  checkSquare: CheckSquare,
  barChart: BarChart3,
  shield: Shield,
  settings: Settings,
  user: User,
};

interface AppSidebarProps {
  role: UserRole;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function AppSidebar({
  role,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: AppSidebarProps) {
  const pathname = usePathname() ?? '/';
  const { t } = useLanguage();
  const groups = getNavGroupsForRole(role);

  const activeItemHref = groups
    .flatMap((group) => group.items)
    .filter((item) => matchesRoutePrefix(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const renderNavLinks = (isCompact: boolean, onNavigate?: () => void) => (
    <nav
      aria-label="Primary navigation"
      className="v3-nav flex-1 space-y-4 overflow-y-auto px-3 py-3"
    >
      {groups.map((group) => (
        <div key={group.id} className="space-y-1.5">
          {!isCompact && (
            <p className="v3-nav-group-label">{t(group.labelKey)}</p>
          )}
          <ul className="space-y-1.5">
            {group.items.map((item) => {
              const Icon = ICONS[item.icon];
              const isActive = item.href === activeItemHref;

              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    title={isCompact ? t(item.labelKey) : undefined}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'v3-nav-item',
                      isCompact && 'v3-nav-item--compact',
                    )}
                  >
                    <span className="v3-nav-idx" aria-hidden="true">
                      <Icon className="h-4 w-4 shrink-0" />
                    </span>
                    {!isCompact && (
                      <span className="truncate">{t(item.labelKey)}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        data-testid="desktop-sidebar"
        data-collapsed={collapsed ? 'true' : 'false'}
        className={cn(
          'hidden print:hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:shrink-0 v3-sidebar border-r transition-[width] duration-200',
          collapsed ? 'lg:w-16' : 'lg:w-[264px]',
        )}
      >
        <div
          className={cn(
            'relative shrink-0',
            collapsed
              ? 'flex flex-col items-center gap-2 border-b border-white/10 py-3'
              : '',
          )}
        >
          {collapsed ? (
            <>
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label={t('shell.expandSidebar')}
                aria-expanded={false}
                data-testid="sidebar-collapse-button"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#f8ecdb] transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[color:var(--a-gold)]"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <Link
                href="/"
                className="inline-flex items-center justify-center rounded-lg p-1 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[color:var(--a-gold)] focus-visible:outline-offset-2"
                aria-label={t('brand.name')}
              >
                <BrandLockup
                  variant="inline"
                  decorative
                  imgClassName="h-7 w-auto"
                />
              </Link>
            </>
          ) : (
            <>
              <Link href="/" className="v3-brand" aria-label={t('brand.name')}>
                <BrandLockup markWidth={142} priority />
              </Link>
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label={t('shell.collapseSidebar')}
                aria-expanded={true}
                data-testid="sidebar-collapse-button"
                className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[rgba(37,10,61,0.35)] text-[#f8ecdb] transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[color:var(--a-gold)]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>

        {renderNavLinks(collapsed)}
      </aside>

      {/* Mobile Drawer + Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t('brand.name')}
          data-testid="mobile-drawer"
        >
          <div
            data-testid="mobile-drawer-backdrop"
            className="fixed inset-0 bg-black/55 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="v3-drawer relative z-10 flex w-[290px] max-w-[85vw] flex-col overflow-x-hidden overflow-y-auto border-r p-4 shadow-xl">
            <div className="relative">
              <Link
                href="/"
                onClick={onCloseMobile}
                aria-label={t('brand.name')}
                className="v3-brand v3-brand--drawer"
              >
                <BrandLockup markWidth={132} />
              </Link>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label={t('shell.closeMenu')}
                data-testid="mobile-drawer-close"
                className="absolute right-0 top-0 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[rgba(37,10,61,0.45)] text-[#f8ecdb] transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[color:var(--a-gold)] focus-visible:outline-offset-2"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {renderNavLinks(false, onCloseMobile)}
            <hr className="v3-gold-rule" />
          </aside>
        </div>
      )}
    </>
  );
}
