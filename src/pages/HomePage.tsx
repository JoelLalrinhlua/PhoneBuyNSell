import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Star,
  Truck,
  Wallet,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { Reveal } from '../components/MotionPrimitives';
import { SignInPromptCard } from '../components/auth/SignInPromptCard';
import { useAuth } from '../context/AuthContext';
import { useI18n, type TranslationKey } from '../context/I18nContext';
import { subscribeToDataChanges } from '../lib/storage';
import { formatAed } from '../lib/valuationEngine';
import {
  CATALOG_STORAGE_KEY,
  getCustomerCatalog,
} from '../services/catalogService';
import type { BrandId } from '../types/buyback';

const SELLING_STEPS: { num: string; titleKey: TranslationKey; descKey: TranslationKey }[] = [
  { num: '01', titleKey: 'home.step1Title', descKey: 'home.step1Desc' },
  { num: '02', titleKey: 'home.step2Title', descKey: 'home.step2Desc' },
  { num: '03', titleKey: 'home.step3Title', descKey: 'home.step3Desc' },
  { num: '04', titleKey: 'home.step4Title', descKey: 'home.step4Desc' },
];

const PLATFORM_STANDARDS: TranslationKey[] = [
  'home.std1',
  'home.std2',
  'home.std3',
  'home.std4',
];

const SELLER_REVIEWS: {
  id: string;
  seller: string;
  location: string;
  bodyKey: TranslationKey;
  deviceSold: string;
  payoutAed: number;
  thumb: string;
}[] = [
  {
    id: 'rev-1',
    seller: 'Tariq A.',
    location: 'Dubai Marina',
    bodyKey: 'home.review1Body',
    deviceSold: 'iPhone 15 Pro Max',
    payoutAed: 3050,
    thumb: '/images/iphone-15-pro.jpg',
  },
  {
    id: 'rev-2',
    seller: 'Noor M.',
    location: 'Business Bay',
    bodyKey: 'home.review2Body',
    deviceSold: 'Galaxy S24 Ultra',
    payoutAed: 3220,
    thumb: '/images/phone-ultra-slate.jpg',
  },
  {
    id: 'rev-3',
    seller: 'Karim S.',
    location: 'Deira',
    bodyKey: 'home.review3Body',
    deviceSold: 'Pixel 9 Pro XL',
    payoutAed: 2770,
    thumb: '/images/phone-bar-porcelain.jpg',
  },
];

export const HomePage: React.FC = () => {
  const { isVerified, isBlocked, openSignIn } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [activeBrandFilter, setActiveBrandFilter] = useState<'all' | BrandId>('all');
  const [catalogTick, setCatalogTick] = useState(0);

  useEffect(() => {
    return subscribeToDataChanges([CATALOG_STORAGE_KEY], () => setCatalogTick((v) => v + 1));
  }, []);

  const customerCatalog = useMemo(() => {
    if (!isVerified || isBlocked) return null;
    try {
      return getCustomerCatalog();
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVerified, isBlocked, catalogTick]);

  const filterTabs = useMemo(() => {
    if (!customerCatalog) return [];
    return [
      { id: 'all' as const, label: t('home.allBrands') },
      ...customerCatalog.brands.slice(0, 5).map((b) => ({ id: b.id, label: b.name })),
    ];
  }, [customerCatalog, t]);

  const displayedPopularModels = useMemo(() => {
    if (!customerCatalog) return [];
    const filtered =
      activeBrandFilter === 'all'
        ? customerCatalog.models.filter((m) => m.popular)
        : customerCatalog.models.filter((m) => m.brandId === activeBrandFilter);
    const list = filtered.length > 0 ? filtered : customerCatalog.models;
    return list.slice(0, 5);
  }, [customerCatalog, activeBrandFilter]);

  const clearEvaluationDraft = () => {
    try {
      sessionStorage.removeItem('arsouq_resume_draft');
      sessionStorage.removeItem('arsouq_sell_draft_v5');
    } catch {
      // Ignore
    }
  };

  const handleGuestPriceCta = () => {
    clearEvaluationDraft();
    openSignIn({
      title: t('auth.whatsappTitle'),
      subtitle: t('auth.whatsappSubtitle'),
      onSuccess: () => navigate('/sell'),
    });
  };

  return (
    <main id="main-content" className="route-enter">
      {/* 1. HERO */}
      <section
        data-enter=""
        className="relative flex min-h-[calc(100svh-3.5rem)] flex-col justify-between overflow-hidden border-b border-[#E2E8F0] bg-white pt-6 pb-6 sm:pt-12 sm:pb-12 lg:min-h-[calc(100svh-4rem)] lg:max-h-[820px] lg:justify-center lg:py-14"
      >
        {/* Subtle atmospheric radial accent */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(60%_50%_at_75%_35%,rgba(32,149,211,0.08),transparent_70%)]"
        />

        <div className="relative mx-auto flex w-full max-w-[1280px] flex-1 flex-col justify-between px-4 sm:px-8 lg:block lg:flex-none lg:px-10">
          <div className="flex flex-1 flex-col justify-between gap-5 lg:grid lg:grid-cols-12 lg:items-center lg:gap-x-10 lg:gap-y-7">
            <div className="text-center lg:col-span-7 lg:col-start-1 lg:row-start-1 lg:self-end lg:text-start">
              <p className="hero-enter-1 inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-1 text-[11px] font-semibold tracking-[0.04em] text-[#475569] sm:text-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-[#2095D3]" />
                <span>{t('hero.eyebrow')}</span>
              </p>

              <h1 className="hero-enter-1 mt-4 font-['Plus_Jakarta_Sans'] text-[36px] leading-[1.06] font-extrabold tracking-[-0.035em] text-[#090D16] sm:text-[54px] lg:text-[64px] xl:text-[70px]">
                {t('hero.title1')}
                <span className="mt-1 block text-[#2095D3]">{t('hero.title2')}</span>
              </h1>

              <p className="hero-enter-2 mx-auto mt-3 max-w-md text-[14.5px] leading-relaxed text-[#475569] sm:mt-4 sm:text-lg lg:mx-0">
                {t('hero.subtitle')}
              </p>
            </div>

            <div className="hero-enter-2 my-auto flex items-center justify-center py-1 lg:col-span-5 lg:col-start-8 lg:row-span-2 lg:row-start-1 lg:my-0 lg:justify-end lg:py-0">
              <img
                src="/images/hero-phone-isolated.jpg"
                alt="Flagship smartphones"
                width={551}
                height={680}
                fetchPriority="high"
                className="h-auto max-h-[34svh] w-auto max-w-[210px] object-contain sm:max-h-[380px] sm:max-w-[270px] lg:max-h-none lg:w-[355px] lg:max-w-none xl:w-[390px]"
              />
            </div>

            <div className="hero-enter-3 w-full space-y-5 lg:col-span-7 lg:col-start-1 lg:row-start-2 lg:self-start lg:space-y-8">
              <div className="flex flex-col items-center gap-2.5 lg:items-start">
                {isVerified ? (
                  <Link
                    to="/sell"
                    onClick={clearEvaluationDraft}
                    className="btn-press inline-flex h-13 w-full max-w-[360px] items-center justify-center gap-2.5 rounded-full bg-[#090D16] px-8 text-[15px] font-bold text-white shadow-[0_14px_30px_-8px_rgba(9,13,22,0.3)] hover:bg-[#2095D3] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#2095D3] sm:h-13.5 sm:w-auto sm:max-w-none sm:px-9"
                  >
                    <span>{t('hero.ctaLoggedIn')}</span>
                    <ArrowRight className="h-4.5 w-4.5 rtl:rotate-180" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={handleGuestPriceCta}
                    className="btn-press inline-flex h-13 w-full max-w-[360px] cursor-pointer items-center justify-center gap-2.5 rounded-full bg-[#090D16] px-8 text-[15px] font-bold text-white shadow-[0_14px_30px_-8px_rgba(9,13,22,0.3)] hover:bg-[#2095D3] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#2095D3] sm:h-13.5 sm:w-auto sm:max-w-none sm:px-9"
                  >
                    <span>{t('hero.ctaGuest')}</span>
                    <ArrowRight className="h-4.5 w-4.5 rtl:rotate-180" />
                  </button>
                )}

                {!isVerified && (
                  <p className="text-[11.5px] font-medium text-[#64748B]">
                    {t('hero.ctaHint')}
                  </p>
                )}
              </div>

              <div className="mx-auto grid max-w-[380px] grid-cols-3 divide-x divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 rtl:divide-x-reverse sm:max-w-md lg:mx-0 lg:rounded-none lg:border-0 lg:border-t lg:bg-transparent lg:py-0 lg:pt-5 lg:divide-x-0">
                <div className="flex flex-col items-center justify-center gap-1 px-1.5 lg:flex-row lg:justify-start lg:gap-2 lg:px-0">
                  <BadgeCheck className="h-4 w-4 shrink-0 text-[#2095D3]" />
                  <span className="text-[11px] font-semibold text-[#0F172A] sm:text-xs">
                    {t('hero.trust1')}
                  </span>
                </div>
                <div className="flex flex-col items-center justify-center gap-1 px-1.5 lg:flex-row lg:justify-start lg:gap-2 lg:px-0">
                  <Truck className="h-4 w-4 shrink-0 text-[#2095D3]" />
                  <span className="text-[11px] font-semibold text-[#0F172A] sm:text-xs">
                    {t('hero.trust2')}
                  </span>
                </div>
                <div className="flex flex-col items-center justify-center gap-1 px-1.5 lg:flex-row lg:justify-start lg:gap-2 lg:px-0">
                  <Wallet className="h-4 w-4 shrink-0 text-[#2095D3]" />
                  <span className="text-[11px] font-semibold text-[#0F172A] sm:text-xs">
                    {t('hero.trust3')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. BRANDS (Inline WhatsApp Auth Component when signed out, Live Admin Catalogue when signed in) */}
      <section id="brands" className="bg-[#F8FAFC] py-14 sm:py-18 lg:py-22">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10">
          <Reveal>
            {!customerCatalog ? (
              <div className="space-y-8">
                {/* Non-interactive trust showcase above the inline WhatsApp card */}
                <div className="mx-auto max-w-3xl text-center">
                  <p className="text-[11px] font-bold tracking-[0.12em] text-[#64748B] uppercase">
                    {t('home.supportedLabel')}
                  </p>
                  <div
                    aria-hidden="true"
                    className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-bold tracking-[0.04em] text-[#94A3B8] select-none sm:text-sm"
                  >
                    <span>Apple</span>
                    <span>Samsung</span>
                    <span>Google</span>
                    <span>OnePlus</span>
                    <span>Xiaomi</span>
                    <span>Nothing</span>
                    <span>OPPO</span>
                    <span>vivo</span>
                  </div>
                  <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-full border border-[#E2E8F0] bg-white px-5 py-2 text-xs font-semibold text-[#334155] shadow-2xs">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#2095D3]" />
                      {t('home.trustMetric1')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#2095D3]" />
                      {t('home.trustMetric2')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#2095D3]" />
                      {t('home.trustMetric3')}
                    </span>
                  </div>
                </div>

                <SignInPromptCard
                  title={t('home.gateTitle')}
                  description={t('home.gateDesc')}
                  onAuthenticated={() => navigate('/sell')}
                />
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-[-0.03em] text-[#0F172A] sm:text-3xl">
                    {t('home.selectBrand')}
                  </h2>
                  <Link
                    to="/sell"
                    className="text-xs font-semibold text-[#2095D3] hover:underline"
                  >
                    {t('home.startFull')}
                  </Link>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-8 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                  {customerCatalog.brands.map((brand) => (
                    <Link
                      key={brand.id}
                      to={`/sell?brand=${encodeURIComponent(brand.id)}`}
                      className="card-lift group flex h-[88px] items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 hover:border-[#2095D3] sm:h-[104px] sm:px-6"
                    >
                      <BrandLogo
                        brandId={brand.id}
                        brandName={brand.name}
                        logoUrl={brand.logoUrl}
                        className="h-8.5 w-auto max-w-[144px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 sm:h-10 sm:max-w-[168px]"
                      />
                    </Link>
                  ))}
                </div>
              </>
            )}
          </Reveal>
        </div>
      </section>

      {/* 3. POPULAR PHONES (Verified customers only — strictly admin-enabled models) */}
      {customerCatalog && displayedPopularModels.length > 0 && (
        <section className="border-y border-[#E2E8F0] bg-white py-12 sm:py-16 lg:py-20">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10">
            <Reveal>
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-[-0.03em] text-[#0F172A] sm:text-3xl">
                  {t('home.popularPhones')}
                </h2>

                <div
                  className="flex flex-wrap gap-1.5 sm:gap-2"
                  role="tablist"
                  aria-label="Filter models"
                >
                  {filterTabs.map((tab) => {
                    const active = activeBrandFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveBrandFilter(tab.id)}
                        className={`btn-press cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold sm:px-4 ${
                          active
                            ? 'bg-[#2095D3] text-white'
                            : 'border border-[#CBD5E1] bg-white text-[#64748B] hover:border-[#2095D3] hover:text-[#0F172A]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                key={activeBrandFilter}
                className="route-enter mt-7 grid grid-cols-2 gap-3 sm:mt-9 sm:grid-cols-3 sm:gap-5 lg:grid-cols-5"
              >
                {displayedPopularModels.map((model) => (
                  <Link
                    key={model.id}
                    to={`/sell?brand=${encodeURIComponent(model.brandId)}&model=${encodeURIComponent(model.id)}`}
                    className="card-lift group flex flex-col items-center rounded-2xl border border-[#E2E8F0] bg-white p-4 text-center hover:border-[#2095D3] sm:p-5"
                  >
                    <div className="flex aspect-square w-full items-center justify-center overflow-hidden p-2">
                      <img
                        src={model.image}
                        alt={model.name}
                        width={260}
                        height={260}
                        loading="lazy"
                        decoding="async"
                        className="img-zoom h-full w-full object-contain"
                      />
                    </div>
                    <h3 className="mt-3 font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#0F172A] sm:text-[15px]">
                      {model.name}
                    </h3>
                  </Link>
                ))}
              </div>
            </Reveal>
          </div>
        </section>
      )}

      {/* 4. HOW IT WORKS */}
      <section id="process" className="border-t border-[#E2E8F0] bg-white py-14 sm:py-18 lg:py-22">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10">
          <Reveal>
            <p className="text-[11px] font-bold tracking-[0.12em] text-[#2095D3] uppercase">
              {t('home.eyebrowProcess')}
            </p>
            <h2 className="mt-1.5 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-[-0.03em] text-[#0F172A] sm:text-3xl">
              {t('home.howItWorks')}
            </h2>

            <div className="mt-7 grid grid-cols-2 gap-3.5 sm:mt-10 sm:gap-5 lg:grid-cols-4">
              {SELLING_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4 transition-colors hover:border-[#BAE0F5] hover:bg-white sm:p-6"
                >
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#EBF7FD] font-mono text-xs font-bold text-[#2095D3]">
                    {step.num}
                  </span>
                  <h3 className="mt-3.5 font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#0F172A] sm:text-base">
                    {t(step.titleKey)}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B] sm:text-sm">
                    {t(step.descKey)}
                  </p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* 5. STANDARDS */}
      <section id="standards" className="border-y border-[#E2E8F0] bg-[#F6F8FB] py-14 sm:py-18 lg:py-22">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10">
          <Reveal>
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
              <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_8px_24px_rgba(15,23,42,0.04)] sm:rounded-3xl lg:col-span-6">
                <img
                  src="/images/editorial-handover.jpg"
                  alt="Smartphone prepared for courier handover"
                  width={960}
                  height={717}
                  loading="lazy"
                  decoding="async"
                  className="h-[220px] w-full object-cover sm:h-[340px]"
                />
              </div>

              <div className="lg:col-span-6">
                <p className="text-[11px] font-bold tracking-[0.12em] text-[#2095D3] uppercase">
                  {t('home.eyebrowStandards')}
                </p>
                <h2 className="mt-1.5 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-[-0.03em] text-[#0F172A] sm:text-3xl">
                  {t('home.whyArsouq')}
                </h2>

                <ul className="mt-5 divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white px-5 shadow-[0_4px_16px_rgba(15,23,42,0.02)]">
                  {PLATFORM_STANDARDS.map((key) => (
                    <li key={key} className="flex items-center gap-3 py-4">
                      <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#2095D3]" />
                      <span className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#0F172A]">
                        {t(key)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 6. REVIEWS + CLOSING CTA */}
      <section id="reviews" className="bg-white py-14 sm:py-18 lg:py-22">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10">
          <Reveal>
            <p className="text-[11px] font-bold tracking-[0.12em] text-[#2095D3] uppercase">
              {t('home.eyebrowReviews')}
            </p>
            <h2 className="mt-1.5 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-[-0.03em] text-[#0F172A] sm:text-3xl">
              {t('home.recentSellers')}
            </h2>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:mt-8 sm:gap-6 md:grid-cols-3">
              {SELLER_REVIEWS.map((rev) => (
                <article
                  key={rev.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.02)] transition-shadow hover:shadow-[0_10px_28px_rgba(15,23,42,0.06)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <p className="text-xs font-bold text-[#0F172A]">
                        {rev.seller}{' '}
                        <span className="font-normal text-[#64748B]">· {rev.location}</span>
                      </p>
                      <div
                        className="mt-1 flex items-center gap-0.5 text-[#2095D3]"
                        aria-label="5 out of 5 stars"
                      >
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                        ))}
                      </div>
                      <p className="mt-2.5 text-xs leading-relaxed text-[#475569]">
                        {t(rev.bodyKey)}
                      </p>
                    </div>

                    <img
                      src={rev.thumb}
                      alt={rev.deviceSold}
                      width={64}
                      height={64}
                      loading="lazy"
                      decoding="async"
                      className="h-14 w-14 shrink-0 rounded-xl border border-[#F1F5F9] bg-white object-contain p-1"
                    />
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#F1F5F9] pt-3 text-xs">
                    <span className="font-medium text-[#64748B]">{rev.deviceSold}</span>
                    <span className="font-mono font-bold text-[#187BB2] tabular-nums" dir="ltr">
                      {formatAed(rev.payoutAed)}
                    </span>
                  </div>
                </article>
              ))}
            </div>

            {/* High-Contrast Closing CTA */}
            <div className="relative mt-14 overflow-hidden rounded-3xl bg-[#090D16] px-6 py-10 text-center text-white shadow-[0_24px_60px_-20px_rgba(9,13,22,0.45)] sm:mt-18 sm:px-10 sm:py-14">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_80%_at_50%_0%,rgba(32,149,211,0.28),transparent_70%)]"
              />
              <div className="relative">
                <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-extrabold tracking-[-0.03em] text-white sm:text-3xl lg:text-4xl">
                  {t('home.closingTitle')}
                </h2>
                <p className="mx-auto mt-2.5 max-w-md text-sm text-slate-300">
                  {t('home.closingSubtitle')}
                </p>
                <div className="mt-6">
                  {isVerified ? (
                    <Link
                      to="/sell"
                      onClick={clearEvaluationDraft}
                      className="btn-press inline-flex h-12.5 items-center gap-2 rounded-full bg-[#2095D3] px-8 text-sm font-bold text-white shadow-[0_12px_28px_-8px_rgba(32,149,211,0.5)] hover:bg-[#187BB2]"
                    >
                      <span>{t('hero.ctaLoggedIn')}</span>
                      <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={handleGuestPriceCta}
                      className="btn-press inline-flex h-12.5 cursor-pointer items-center gap-2 rounded-full bg-white px-8 text-sm font-bold text-[#090D16] shadow-[0_12px_28px_-8px_rgba(255,255,255,0.2)] hover:bg-[#2095D3] hover:text-white"
                    >
                      <span>{t('hero.ctaGuest')}</span>
                      <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </main>
  );
};
