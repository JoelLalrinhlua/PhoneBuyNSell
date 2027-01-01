import React, { useMemo } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  Ban,
  ClipboardList,
  LayoutDashboard,
  LogOut,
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
];

const AccountShell: React.FC = () => {
  const { user, isBlocked, signOut } = useAuth();
  const navigate = useNavigate();

  const fullName = user?.fullName ?? '';
  const initials = useMemo(() => {
    if (!fullName) return '';
    return fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }, [fullName]);

  if (!user) return null;

  const handleSignOut = () => {
    signOut();
    navigate('/');
  };

  return (
    <main
      id="main-content"
      className="route-enter min-h-[calc(100svh-3.5rem)] bg-[#F4F8FB] pb-12 sm:min-h-[calc(100svh-4rem)]"
    >
      <div className="mx-auto max-w-[1280px] px-4 pt-5 sm:px-8 sm:pt-7 lg:px-10">
        {/* Mobile Compact Profile Strip */}
        <div className="no-print mb-3.5 flex items-center justify-between gap-3 rounded-2xl border border-[#DCE7EE] bg-white px-3.5 py-2.5 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EFF8FD] font-['Plus_Jakarta_Sans'] text-xs font-extrabold text-[#0F5C88]">
              {initials || <User className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#0D1E2C]">{user.fullName}</p>
              <p className="font-mono text-[11px] font-medium text-[#567185]" dir="ltr">
                {formatUaeMobile(user.phoneE164)}
              </p>
            </div>
          </div>

          {isBlocked ? (
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[10.5px] font-semibold text-[#DC2626]">
              <Ban className="h-3 w-3 shrink-0" />
              Restricted
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#EFF8FD] px-2 py-0.5 text-[10.5px] font-semibold text-[#0F5C88]">
              <BadgeCheck className="h-3 w-3 shrink-0" />
              Verified
            </span>
          )}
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

        {/* Desktop Traditional Profile Sidebar + Outlet */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <aside className="no-print hidden lg:sticky lg:top-22 lg:col-span-3 lg:block">
            <div className="shadow-ds-card overflow-hidden rounded-2xl border border-[#DCE7EE] bg-white">
              {/* Compact Identity Header */}
              <div className="border-b border-[#EDF3F7] p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EFF8FD] font-['Plus_Jakarta_Sans'] text-xs font-extrabold text-[#0F5C88]">
                    {initials || <User className="h-4.5 w-4.5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[#0D1E2C]">{user.fullName}</p>
                    <p className="mt-0.5 font-mono text-[11px] font-medium text-[#567185]" dir="ltr">
                      {formatUaeMobile(user.phoneE164)}
                    </p>
                  </div>
                </div>
                <div className="mt-2.5">
                  {isBlocked ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[10.5px] font-semibold text-[#DC2626]">
                      <Ban className="h-3 w-3 shrink-0" />
                      Restricted
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#EFF8FD] px-2 py-0.5 text-[10.5px] font-semibold text-[#0F5C88]">
                      <BadgeCheck className="h-3 w-3 shrink-0" />
                      Verified
                    </span>
                  )}
                </div>
              </div>

              {/* Navigation Links */}
              <nav aria-label="Account navigation" className="space-y-0.5 p-2">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors ${
                          isActive
                            ? 'bg-[#EFF8FD] text-[#0F5C88]'
                            : 'text-[#3D586D] hover:bg-[#F4F8FB] hover:text-[#0D1E2C]'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </nav>

              {/* Sign out footer */}
              <div className="border-t border-[#EDF3F7] p-2">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#567185] transition-colors hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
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
