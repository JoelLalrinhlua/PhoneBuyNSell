import React, { useMemo } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  BadgeCheck,
  Ban,
  ClipboardList,
  LayoutDashboard,
  Plus,
  Shield,
  Tag,
  User,
} from 'lucide-react';
import { RequireAuth } from '../../components/auth/RequireAuth';
import { useAuth } from '../../context/AuthContext';
import { formatUaeMobile } from '../../lib/phone';

const NAV_ITEMS = [
  { to: '/account', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/account/orders', label: 'Orders', icon: ClipboardList, end: false },
  { to: '/account/quotes', label: 'Saved Quotes', icon: Tag, end: false },
  { to: '/account/profile', label: 'Profile', icon: User, end: false },
  { to: '/account/security', label: 'Security', icon: Shield, end: false },
];

const AccountShell: React.FC = () => {
  const { user, isBlocked } = useAuth();

  const initials = useMemo(() => {
    if (!user?.fullName) return '';
    return user.fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }, [user?.fullName]);

  if (!user) return null;

  return (
    <main
      id="main-content"
      className="route-enter min-h-[calc(100svh-3.5rem)] bg-[#F4F8FB] pb-12 sm:min-h-[calc(100svh-4rem)]"
    >
      <div className="mx-auto max-w-[1280px] px-4 pt-5 sm:px-8 sm:pt-8 lg:px-10">
        {/* Account Header */}
        <div className="no-print shadow-ds-dark-panel mb-5 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#08141E] p-5 text-white sm:p-6">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#2095D3] font-['Plus_Jakarta_Sans'] text-base font-extrabold text-white sm:h-14 sm:w-14 sm:text-lg">
              {initials || <User className="h-6 w-6" />}
            </div>
            <div className="min-w-0">
              <h1 className="truncate font-['Plus_Jakarta_Sans'] text-lg font-extrabold tracking-[-0.02em] sm:text-xl">
                {user.fullName}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-slate-300">
                  {formatUaeMobile(user.phoneE164)}
                </span>
                {isBlocked ? (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#EF4444]/22 px-2.5 py-0.5 text-xs font-semibold text-[#FECACA]">
                    <Ban className="h-3 w-3 shrink-0" />
                    Action needed: Restricted
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#2095D3]/22 px-2.5 py-0.5 text-xs font-semibold text-[#8AD3F6]">
                    <BadgeCheck className="h-3 w-3 shrink-0" />
                    Verified
                  </span>
                )}
              </div>
            </div>
          </div>

          <Link
            to="/sell"
            onClick={() => {
              try {
                sessionStorage.removeItem('arsouq_resume_draft');
                sessionStorage.removeItem('arsouq_sell_draft_v4');
              } catch {
                // Ignore
              }
            }}
            className="btn-press shadow-ds-on-dark inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#2095D3] px-5 text-xs font-bold text-white hover:bg-[#187BB2]"
          >
            <Plus className="h-4 w-4" />
            <span>Sell a phone</span>
          </Link>
        </div>

        {/* Mobile Pill Tab Bar */}
        <nav
          aria-label="Account sections"
          className="no-print mb-5 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'border-[#2095D3] bg-[#2095D3] text-white'
                      : 'border-[#DCE7EE] bg-white text-[#3D586D] hover:border-[#2095D3]'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Desktop Rail + Outlet */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <aside className="no-print hidden lg:sticky lg:top-22 lg:col-span-3 lg:block">
            <nav
              aria-label="Account navigation"
              className="shadow-ds-card rounded-3xl border border-[#DCE7EE] bg-white p-2.5"
            >
              <div className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 whitespace-nowrap rounded-2xl py-2.5 text-sm font-semibold transition-colors ${
                          isActive
                            ? '-mx-1 bg-[#DCEFFA] px-4.5 text-[#0F5C88]'
                            : 'px-3.5 text-[#3D586D] hover:bg-[#F4F8FB] hover:text-[#0D1E2C]'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </nav>
          </aside>

          <div className="min-w-0 lg:col-span-9">
            <Outlet />
          </div>
        </div>
      </div>
    </main>
  );
};

export const AccountLayout: React.FC = () => (
  <RequireAuth>
    <AccountShell />
  </RequireAuth>
);

export default AccountLayout;
