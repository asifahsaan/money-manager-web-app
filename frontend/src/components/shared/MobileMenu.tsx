import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useLocation } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth.store';
import { useAccountStore } from '@/stores/account.store';
import { PRIMARY_NAV, SETTINGS_NAV, ADMIN_NAV, type NavItem } from './navigation';

/**
 * Phones only: the tab bar holds five screens, this holds the rest
 * (Calendar, Statements, Tax Report, Activity Log, Settings) and Log out.
 */
export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const user = useAuthStore((s) => s.user);
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const resetAccounts = useAccountStore((s) => s.reset);
  const isAdmin = user && (user.role === 'ADMIN' || user.role === 'SUPERADMIN');

  // Any navigation closes the menu
  useEffect(() => setOpen(false), [pathname]);

  const items: NavItem[] = [...PRIMARY_NAV.filter((n) => n.mobile === false), ...(isAdmin ? [ADMIN_NAV] : []), SETTINGS_NAV];

  const logout = () => {
    clearAuth();
    resetAccounts();
    window.location.href = '/login';
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="More screens"
        title="More"
        className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-gray-100 hover:text-ink lg:hidden"
      >
        <Menu size={18} />
      </button>

      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-end lg:hidden">
            <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="More screens"
              className="relative w-full rounded-t-2xl bg-surface-raised px-3 pt-3 shadow-2xl"
              style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
            >
              <div className="flex items-center justify-between px-2 pb-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{user?.name}</p>
                  <p className="truncate text-xs text-ink-muted">{user?.email}</p>
                </div>
                <button onClick={() => setOpen(false)} aria-label="Close" className="rounded-full p-1.5 hover:bg-gray-100">
                  <X size={18} className="text-ink-muted" />
                </button>
              </div>
              <nav aria-label="More" className="space-y-0.5">
                {items.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    className={({ isActive }) =>
                      cn('flex h-12 items-center gap-3 rounded-lg px-3 text-sm', isActive ? 'nav-item-active' : 'nav-item-inactive')
                    }
                  >
                    <Icon size={18} /> {label}
                  </NavLink>
                ))}
                <button onClick={logout} className="flex h-12 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-expense hover:bg-expense-light">
                  <LogOut size={18} /> Log out
                </button>
              </nav>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
