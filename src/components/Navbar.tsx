import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Shield,
  Tag,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n, type TranslationKey } from '../context/I18nContext';
import { formatUaeMobile } from '../lib/phone';

export const Navbar: React.FC = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isVerified, openSignIn, signOut } = useAuth();
  const { lang, toggleLang, t } = useI18n();

  const isSellPage = location.pathname.startsWith('/sell');
  const isAccountPage = location.pathname.startsWith('/account');
  const isHomePage = location.pathname === '/';

  const initials = useMemo(() => {
    if (!user?.fullName) return '';
    return user.fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }, [user?.fullName]);

  const firstName = useMemo(() => {
    if (!user?.fullName) return '';
    return user.fullName.trim().split(/\s+/)[0] ?? '';
  }, [user?.fullName]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [accountMenuOpen]);

  const clearEvaluationDraft = () => {
    try {
      sessionStorage.removeItem('arsouq_resume_draft');
      sessionStorage.removeItem('arsouq_sell_draft_v4');
      sessionStorage.removeItem('arsouq_sell_draft_v5');
      sessionStorage.removeItem('arsouq_sell_draft_v6');
    } catch {
      // Ignore
    }
  };

  const handleOpenWhatsAppModal = () => {
    setMenuOpen(false);
    clearEvaluationDraft();
    openSignIn({
      title: t('auth.whatsappTitle'),
      subtitle: t('auth.whatsappSubtitle'),
      onSuccess: () => navigate('/sell'),
    });
  };

  const handleSignOut = () => {
    setAccountMenuOpen(false);
    setMenuOpen(false);
    signOut();
    if (isAccountPage) {
      navigate('/');
    }
  };

  const accountLinks: { to: string; labelKey: TranslationKey; icon: typeof LayoutDashboard }[] = [
    { to: '/account', labelKey: 'nav.overview', icon: LayoutDashboard },
    { to: '/account/orders', labelKey: 'nav.orders', icon: ClipboardList },
    { to: '/account/quotes', labelKey: 'nav.quotes', icon: Tag },
    { to: '/account/profile', labelKey: 'nav.profile', icon: User },
    { to: '/account/security', labelKey: 'nav.security', icon: Shield },
  ];

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:start-4 focus:z-50 focus:rounded-full focus:bg-[#2095D3] focus:px-5 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 w-full border-b border-[#DCE7EE] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between px-4 sm:h-16 sm:px-8 lg:px-10">
          {/* Official arsouq Logo */}
          <Link
            to="/"
            onClick={() => {
              setMenuOpen(false);
              setAccountMenuOpen(false);
            }}
            aria-label="arsouq — Home"
            className="inline-flex shrink-0 items-center py-1 transition-opacity hover:opacity-85"
          >
            <img
              src="/images/arsouq-logo-nav.png"
              alt="arsouq.com"
              width={118}
              height={43}
              className="h-7 w-auto object-contain sm:h-8.5"
            />
          </Link>

          {/* Minimal Center Navigation */}
          <nav aria-label="Main navigation" className="hidden items-center gap-8 md:flex">
            <Link
              to="/"
              className={`nav-link-underline text-xs font-semibold tracking-[0.08em] uppercase transition-colors hover:text-[#0D1E2C] ${
                isHomePage ? 'nav-link-active text-[#0D1E2C]' : 'text-[#567185]'
              }`}
            >
              {t('nav.home')}
            </Link>
            <a
              href={!isHomePage ? '/#brands' : '#brands'}
              className="nav-link-underline text-xs font-semibold tracking-[0.08em] text-[#567185] uppercase transition-colors hover:text-[#0D1E2C]"
            >
              {t('nav.brands')}
            </a>
            <a
              href={!isHomePage ? '/#process' : '#process'}
              className="nav-link-underline text-xs font-semibold tracking-[0.08em] text-[#567185] uppercase transition-colors hover:text-[#0D1E2C]"
            >
              {t('nav.process')}
            </a>
            <a
              href={!isHomePage ? '/#standards' : '#standards'}
              className="nav-link-underline text-xs font-semibold tracking-[0.08em] text-[#567185] uppercase transition-colors hover:text-[#0D1E2C]"
            >
              {t('nav.standards')}
            </a>
          </nav>

          {/* Header Actions */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={toggleLang}
              aria-label="Toggle language"
              className="btn-press inline-flex h-9 cursor-pointer items-center justify-center rounded-full border border-[#DCE7EE] bg-[#F4F8FB] px-3 text-xs font-bold text-[#0D1E2C] hover:border-[#2095D3] hover:text-[#2095D3] sm:h-9.5"
            >
              {lang === 'en' ? 'عربي' : 'EN'}
            </button>

            {!isSellPage &&
              (isVerified ? (
                <Link
                  to="/sell"
                  onClick={() => {
                    setMenuOpen(false);
                    clearEvaluationDraft();
                  }}
                  className="btn-press shadow-ds-btn-brand hidden h-9.5 items-center gap-1.5 rounded-full bg-[#2095D3] px-5 text-xs font-semibold text-white hover:bg-[#187BB2] sm:inline-flex"
                >
                  <span>{t('nav.evaluate')}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenWhatsAppModal}
                  className="btn-press shadow-ds-btn-brand hidden h-9.5 cursor-pointer items-center gap-1.5 rounded-full bg-[#2095D3] px-5 text-xs font-semibold text-white hover:bg-[#187BB2] sm:inline-flex"
                >
                  <span>{t('nav.evaluate')}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              ))}

            {isHomePage && (
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#0D1E2C] transition-colors hover:bg-[#EDF3F7] md:hidden"
              >
                {menuOpen ? (
                  <X className="h-5 w-5" />
                ) : (
                  <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                    <circle cx="6" cy="6" r="1.8" />
                    <circle cx="14" cy="6" r="1.8" />
                    <circle cx="6" cy="14" r="1.8" />
                    <circle cx="14" cy="14" r="1.8" />
                  </svg>
                )}
              </button>
            )}

            {!isVerified ? (
              <button
                type="button"
                onClick={handleOpenWhatsAppModal}
                className="btn-press inline-flex h-9.5 cursor-pointer items-center gap-1.5 rounded-full border border-[#C5D5E0] bg-white px-3.5 text-xs font-semibold text-[#0D1E2C] hover:border-[#2095D3] hover:text-[#2095D3] sm:h-10 sm:px-4"
              >
                <User className="h-3.5 w-3.5 shrink-0" />
                <span>{t('nav.signIn')}</span>
              </button>
            ) : (
              <div ref={accountMenuRef} className="relative">
                <button
                  type="button"
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => {
                    setMenuOpen(false);
                    setAccountMenuOpen((prev) => !prev);
                  }}
                  className={`btn-press flex h-9.5 cursor-pointer items-center gap-2 rounded-full border pe-2.5 ps-1 transition-colors sm:h-10 sm:pe-3 ${
                    isAccountPage || accountMenuOpen
                      ? 'border-[#2095D3] bg-[#EFF8FD] text-[#0D1E2C]'
                      : 'border-[#C5D5E0] bg-white text-[#0D1E2C] hover:border-[#2095D3]'
                  }`}
                >
                  <span className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-full bg-[#2095D3] font-['Plus_Jakarta_Sans'] text-xs font-extrabold text-white">
                    {initials || <User className="h-3.5 w-3.5" />}
                  </span>
                  <span className="hidden max-w-[96px] truncate text-xs font-semibold sm:inline">
                    {firstName}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 text-[#567185] transition-transform duration-200 ${
                      accountMenuOpen ? 'rotate-180 text-[#2095D3]' : ''
                    }`}
                  />
                </button>

                {accountMenuOpen && (
                  <div
                    role="menu"
                    className="dropdown-enter shadow-ds-elevated absolute end-0 z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-[#DCE7EE] bg-white"
                  >
                    <div className="border-b border-[#EDF3F7] px-4 py-3 text-start">
                      <p className="truncate text-sm font-bold text-[#0D1E2C]">{user?.fullName}</p>
                      <p className="mt-0.5 font-mono text-xs font-medium text-[#567185]" dir="ltr">
                        {user ? formatUaeMobile(user.phoneE164) : ''}
                      </p>
                    </div>

                    <div className="p-1.5">
                      {accountLinks.map((item) => {
                        const Icon = item.icon;
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            role="menuitem"
                            onClick={() => setAccountMenuOpen(false)}
                            className="flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold text-[#284154] transition-colors hover:bg-[#F4F8FB] hover:text-[#0D1E2C]"
                          >
                            <Icon className="h-4 w-4 shrink-0 text-[#567185]" />
                            <span>{t(item.labelKey)}</span>
                          </Link>
                        );
                      })}
                    </div>

                    <div className="border-t border-[#EDF3F7] p-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleSignOut}
                        className="flex w-full cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-start text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEF2F2]"
                      >
                        <LogOut className="h-4 w-4 shrink-0" />
                        <span>{t('nav.signOut')}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Clean Mobile Drawer on Home Page */}
        {menuOpen && isHomePage && (
          <div className="route-enter border-t border-[#DCE7EE] bg-white px-4 py-3 md:hidden">
            <nav className="flex flex-col gap-0.5" aria-label="Mobile navigation">
              <Link
                to="/"
                onClick={() => setMenuOpen(false)}
                className="whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold text-[#0D1E2C] hover:bg-[#F4F8FB]"
              >
                {t('nav.home')}
              </Link>
              <a
                href="#brands"
                onClick={() => setMenuOpen(false)}
                className="whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold text-[#0D1E2C] hover:bg-[#F4F8FB]"
              >
                {t('nav.brands')}
              </a>
              <a
                href="#process"
                onClick={() => setMenuOpen(false)}
                className="whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold text-[#0D1E2C] hover:bg-[#F4F8FB]"
              >
                {t('nav.process')}
              </a>
              <a
                href="#standards"
                onClick={() => setMenuOpen(false)}
                className="whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold text-[#0D1E2C] hover:bg-[#F4F8FB]"
              >
                {t('nav.standards')}
              </a>
              {isVerified ? (
                <>
                  <Link
                    to="/sell"
                    onClick={() => {
                      setMenuOpen(false);
                      clearEvaluationDraft();
                    }}
                    className="whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold text-[#2095D3] hover:bg-[#F4F8FB]"
                  >
                    {t('nav.evaluate')}
                  </Link>
                  <Link
                    to="/account"
                    onClick={() => setMenuOpen(false)}
                    className="whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold text-[#0D1E2C] hover:bg-[#F4F8FB]"
                  >
                    {t('nav.myAccount')}
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="cursor-pointer whitespace-nowrap rounded-xl px-3 py-2.5 text-start text-sm font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]"
                  >
                    {t('nav.signOut')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenWhatsAppModal}
                  className="cursor-pointer whitespace-nowrap rounded-xl px-3 py-2.5 text-start text-sm font-semibold text-[#2095D3] hover:bg-[#F4F8FB]"
                >
                  {t('nav.signIn')}
                </button>
              )}
            </nav>
          </div>
        )}
      </header>
    </>
  );
};
