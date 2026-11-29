'use client';

import {
  BarChart3,
  BookOpen,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  GraduationCap,
  Home,
  PenTool,
  Shield,
  User,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/components/providers/language-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  clipboard: ClipboardList,
  pen: PenTool,
  users: Users,
  checkSquare: CheckSquare,
  barChart: BarChart3,
  shield: Shield,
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

  const renderNavLinks = (isCompact: boolean, onNavigate?: () => void) => (
    <nav aria-label="Primary navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {groups.map((group) => (
        <div key={group.id} className="space-y-1">
          {!isCompact && (
            <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t(group.labelKey)}
            </p>
          )}
          <ul className="space-y-1">
            {group.items.map((item) => {
              const Icon = ICONS[item.icon];
              const isActive = matchesRoutePrefix(pathname, item.href);

              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    title={isCompact ? t(item.labelKey) : undefined}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-foreground hover:bg-surface-subtle',
                      isCompact && 'justify-center px-2',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!isCompact && <span className="truncate">{t(item.labelKey)}</span>}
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
          'hidden lg:flex lg:flex-col lg:shrink-0 border-r border-border bg-surface transition-[width] duration-200',
          collapsed ? 'lg:w-16' : 'lg:w-64',
        )}
      >
        <div
          className={cn(
            'flex h-16 items-center border-b border-border px-3',
            collapsed ? 'justify-center' : 'justify-between',
          )}
        >
          <Link
            href="/"
            className="flex items-center gap-2.5 min-w-0"
            aria-label={t('brand.name')}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-xs font-bold tracking-tight text-foreground">
                  {t('brand.name')}
                </p>
                <Badge variant="gold" className="mt-0.5 text-[10px] px-1.5 py-0">
                  {t('brand.badge')}
                </Badge>
              </div>
            )}
          </Link>
          {!collapsed && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onToggleCollapse}
              aria-label={t('shell.collapseSidebar')}
              aria-expanded={!collapsed}
              data-testid="sidebar-collapse-button"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        </div>

        {renderNavLinks(collapsed)}

        {collapsed && (
          <div className="border-t border-border p-2 flex justify-center">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onToggleCollapse}
              aria-label={t('shell.expandSidebar')}
              aria-expanded={!collapsed}
              data-testid="sidebar-collapse-button"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        )}
      </aside>

      {/* Mobile Drawer + Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t('brand.name')}
          data-testid="mobile-drawer"
        >
          <div
            data-testid="mobile-drawer-backdrop"
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-border bg-surface shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <Link
                href="/"
                onClick={onCloseMobile}
                className="flex items-center gap-2.5 min-w-0"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <GraduationCap className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold tracking-tight text-foreground">
                    {t('brand.name')}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {t('brand.subtitle')}
                  </p>
                </div>
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onCloseMobile}
                aria-label={t('shell.closeMenu')}
                data-testid="mobile-drawer-close"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            {renderNavLinks(false, onCloseMobile)}
          </aside>
        </div>
      )}
    </>
  );
}
