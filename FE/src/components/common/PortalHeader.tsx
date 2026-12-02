import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router';
import { Menu, X, type LucideIcon } from 'lucide-react';

export interface PortalNavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  description?: string;
}

interface PortalHeaderProps {
  portalTitle: string;
  roleBadge: string;
  subtitle?: string;
  brandIcon: ReactNode;
  accent: 'indigo' | 'blue';
  navItems: PortalNavItem[];
  rightContent: ReactNode;
  mobileHeaderExtra?: ReactNode;
  mobileFooterExtra?: ReactNode;
  mobileMenuLabel?: string;
}

const accentStyles = {
  indigo: {
    brandBg: 'bg-indigo-600',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-100',
    navActive: 'bg-indigo-50 text-indigo-700 font-semibold',
    navIconActive: 'text-indigo-600',
    navBar: 'bg-indigo-600',
  },
  blue: {
    brandBg: 'bg-blue-600',
    badge: 'bg-blue-50 text-blue-700 border-blue-100',
    navActive: 'bg-blue-50 text-blue-700 font-semibold',
    navIconActive: 'text-blue-600',
    navBar: 'bg-blue-600',
  },
};

export function PortalHeader({
  portalTitle,
  roleBadge,
  subtitle,
  brandIcon,
  accent,
  navItems,
  rightContent,
  mobileHeaderExtra,
  mobileFooterExtra,
  mobileMenuLabel,
}: PortalHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const styles = accentStyles[accent];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200 bg-white shadow-xs">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className={`flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-xs ${styles.brandBg}`}>
            {brandIcon}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-slate-900">{portalTitle}</span>
              <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold border ${styles.badge}`}>
                {roleBadge}
              </span>
            </div>
            {subtitle && (
              <span className="hidden text-xs text-slate-500 sm:block">{subtitle}</span>
            )}
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-1 lg:gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `group relative flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                    isActive ? styles.navActive : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-colors ${
                        isActive ? styles.navIconActive : 'text-slate-400 group-hover:text-slate-600'
                      }`}
                    />
                    <span>{item.label}</span>
                    {isActive && (
                      <span className={`absolute inset-x-3 -bottom-[17px] h-0.5 rounded-full ${styles.navBar}`} />
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          {rightContent}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuLabel}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:hidden transition"
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden space-y-1">
          {mobileHeaderExtra}

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                      isActive ? styles.navActive : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 shrink-0 text-slate-400" />
                  <div>
                    <div>{item.label}</div>
                    {item.description && (
                      <div className="text-[11px] text-slate-400 font-normal">{item.description}</div>
                    )}
                  </div>
                </NavLink>
              );
            })}
          </nav>

          {mobileFooterExtra && (
            <div onClick={() => setMobileMenuOpen(false)}>{mobileFooterExtra}</div>
          )}
        </div>
      )}
    </header>
  );
}
