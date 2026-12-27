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

const HERO_PREVIEW_MODELS: {
  name: string;
  subKey: TranslationKey;
  thumb: string;
}[] = [
  {
    name: 'iPhone 16 Pro Max',
    subKey: 'hero.liveSub1',
    thumb: '/images/iphone-16-pro.jpg',
  },
  {
    name: 'Galaxy S24 Ultra',
    subKey: 'hero.liveSub2',
    thumb: '/images/phone-ultra-slate.jpg',
  },
  {
    name: 'Pixel 9 Pro XL',
    subKey: 'hero.liveSub3',
    thumb: '/images/phone-bar-porcelain.jpg',
  },
];

const SUPPORTED_BRANDS = [
  'Apple',
  'Samsung',
  'Google',
  'OnePlus',
  'Xiaomi',
  'Nothing',
  'OPPO',
  'vivo',
];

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
  const [heroPreviewIdx, setHeroPreviewIdx] = useState(0);

  useEffect(() => {
    return subscribeToDataChanges([CATALOG_STORAGE_KEY], () => setCatalogTick((v) => v + 1));
  }, []);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    const timer = window.setInterval(() => {
      setHeroPreviewIdx((prev) => (prev + 1) % HERO_PREVIEW_MODELS.length);
    }, 3600);
    return () => window.clearInterval(timer);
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
      sessionStorage.removeItem('arsouq_sell_draft_v6');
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

  const activePreview = HERO_PREVIEW_MODELS[heroPreviewIdx];

  return (
    <main id="main-content" className="route-enter">
      {/* 1. HERO — Clean editorial copy + silky GPU-animated studio showcase */}
      <section
        data-enter=""
        className="fade-group relative flex min-h-[calc(100svh-3.5rem)] flex-col justify-center overflow-hidden border-b border-[#DCE7EE] bg-white py-10 sm:py-14 lg:min-h-[calc(100svh-4rem)] lg:max-h-[840px] lg:py-16"
      >
        {/* Ambient breathing studio radial glow */}
        <div
          aria-hidden="true"
          className="bg-hero-glow hero-glow-breathe pointer-events-none absolute inset-x-0 top-0 h-[620px]"
        />

        <div className="relative mx-auto w-full max-w-[1280px] px-4 sm:px-8 lg:px-10">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Copy Column — crisp, uncluttered, single alignment spine */}
            <div className="text-center lg:col-span-6 lg:text-start">
              <h1 className="hero-enter-1 font-['Plus_Jakarta_Sans'] text-[40px] leading-[1.03] font-extrabold tracking-[-0.04em] text-[#08141E] sm:text-[56px] lg:text-[66px] xl:text-[74px]">
                {t('hero.title1')}
                <span className="mt-1 block text-[#2095D3]">{t('hero.title2')}</span>
              </h1>

              <p className="hero-enter-2 mx-auto mt-4 max-w-md text-[15px] leading-relaxed font-medium text-[#3D586D] sm:mt-5 sm:text-lg lg:mx-0">
                {t('hero.subtitle')}
              </p>

              <div className="hero-enter-3 mt-7 flex flex-col items-center gap-3.5 sm:flex-row sm:justify-center lg:justify-start">
                {isVerified ? (
                  <Link
                    to="/sell"
                    onClick={clearEvaluationDraft}
                    className="group btn-press shadow-ds-btn-ink inline-flex h-13.5 w-full max-w-[320px] items-center justify-center gap-2.5 whitespace-nowrap rounded-full bg-[#08141E] px-8 text-[15px] font-bold text-white hover:bg-[#2095D3] sm:h-14 sm:w-auto sm:max-w-none sm:px-9"
                  >
                    <span>{t('hero.ctaLoggedIn')}</span>
                    <ArrowRight className="h-4.5 w-4.5 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={handleGuestPriceCta}
                    className="group btn-press shadow-ds-btn-ink inline-flex h-13.5 w-full max-w-[320px] cursor-pointer items-center justify-center gap-2.5 whitespace-nowrap rounded-full bg-[#08141E] px-8 text-[15px] font-bold text-white hover:bg-[#2095D3] sm:h-14 sm:w-auto sm:max-w-none sm:px-9"
                  >
                    <span>{t('hero.ctaGuest')}</span>
                    <ArrowRight className="h-4.5 w-4.5 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
                  </button>
                )}

                <a
                  href="#process"
                  className="btn-press inline-flex h-11 items-center justify-center whitespace-nowrap rounded-full px-5 text-sm font-semibold text-[#3D586D] hover:bg-[#F4F8FB] hover:text-[#08141E]"
                >
                  {t('hero.secondaryCta')}
                </a>
              </div>

              {/* Minimalist hairline 3-item trust strip */}
              <div className="hero-enter-3 mx-auto mt-9 flex max-w-md flex-wrap items-center justify-center gap-x-6 gap-y-2.5 border-t border-[#DCE7EE] pt-5 lg:mx-0 lg:justify-start">
                <div className="inline-flex items-center gap-2">
                  <BadgeCheck className="h-4 w-4 shrink-0 text-[#2095D3]" />
                  <span className="text-xs font-semibold whitespace-nowrap text-[#0D1E2C]">
                    {t('hero.trust1')}
                  </span>
                </div>
                <div className="inline-flex items-center gap-2">
                  <Truck className="h-4 w-4 shrink-0 text-[#2095D3]" />
                  <span className="text-xs font-semibold whitespace-nowrap text-[#0D1E2C]">
                    {t('hero.trust2')}
                  </span>
                </div>
                <div className="inline-flex items-center gap-2">
                  <Wallet className="h-4 w-4 shrink-0 text-[#2095D3]" />
                  <span className="text-xs font-semibold whitespace-nowrap text-[#0D1E2C]">
                    {t('hero.trust3')}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Flagship Showcase Stage — floating device + breathing shadow + live status chip */}
            <div className="hero-enter-2 relative flex items-center justify-center lg:col-span-6 lg:justify-end">
              <div className="relative flex w-full max-w-[440px] flex-col items-center justify-center py-4 lg:py-6">
                <div className="hero-float relative z-10 flex items-center justify-center">
                  <img
                    src="/images/hero-phone-isolated.jpg"
                    alt="Flagship smartphones"
                    width={551}
                    height={680}
                    fetchPriority="high"
                    className="h-auto max-h-[38svh] w-auto max-w-[230px] object-contain sm:max-h-[410px] sm:max-w-[290px] lg:max-h-[480px] lg:max-w-[360px] xl:max-w-[395px]"
                  />
                </div>

                {/* Phase-locked breathing hue-tinted shadow beneath phone */}
                <div
                  aria-hidden="true"
                  className="hero-shadow-breathe mt-2 h-5 w-44 rounded-full bg-[#082338] blur-xl sm:w-56 lg:w-64"
                />

                {/* One restrained floating showcase chip (ZERO prices leaked) */}
                <div
                  key={activePreview.name}
                  className="fade-group hero-chip-swap shadow-ds-elevated absolute bottom-6 start-2 z-20 hidden items-center gap-3 rounded-2xl border border-[#DCE7EE]/90 bg-white/95 px-3.5 py-2.5 backdrop-blur-md sm:flex lg:bottom-10 lg:-start-6"
                >
                  <img
                    src={activePreview.thumb}
                    alt={activePreview.name}
                    width={40}
                    height={40}
                    className="h-10 w-10 shrink-0 rounded-xl border border-[#EDF3F7] bg-white object-contain p-1"
                  />
                  <div className="min-w-0 text-start">
                    <div className="flex items-center gap-1.5">
                      <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                        <span className="live-pulse-ring absolute inset-0 rounded-full bg-[#2095D3]" />
                        <span className="relative h-2 w-2 rounded-full bg-[#2095D3]" />
                      </span>
                      <p className="truncate font-['Plus_Jakarta_Sans'] text-xs font-bold text-[#08141E]">
                        {activePreview.name}
                      </p>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-[#567185]">
                      {t(activePreview.subKey)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. BRANDS — Streamlined inline WhatsApp unlock for guests; live catalogue for verified users */}
      <section id="brands" className="bg-surface-ease py-14 sm:py-18 lg:py-22">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10">
          <Reveal>
            {!customerCatalog ? (
              <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
                <div className="space-y-5 text-start lg:col-span-6">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-3xl leading-[1.12] font-extrabold tracking-[-0.03em] text-[#08141E] sm:text-4xl">
                    {t('home.brandsHeading')}
                  </h2>

                  <p className="max-w-md text-[15px] leading-relaxed font-medium text-[#3D586D]">
                    {t('home.brandsSub')}
                  </p>

                  <div
                    aria-label={t('home.supportedLabel')}
                    className="flex flex-wrap gap-2 pt-2"
                  >
                    {SUPPORTED_BRANDS.map((brand) => (
                      <span
                        key={brand}
                        className="rounded-full border border-[#DCE7EE] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#3D586D]"
                      >
                        {brand}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-6 lg:w-full lg:max-w-md lg:justify-self-end">
                  <SignInPromptCard
                    showSteps={false}
                    title={t('home.gateTitle')}
                    description={t('auth.whatsappSubtitle')}
                    onAuthenticated={() => navigate('/sell')}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-[-0.03em] text-[#08141E] sm:text-3xl">
                    {t('home.selectBrand')}
                  </h2>
                  <Link
                    to="/sell"
                    className="whitespace-nowrap text-xs font-semibold text-[#2095D3] hover:text-[#187BB2] hover:underline"
                  >
                    {t('home.startFull')}
                  </Link>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-8 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                  {customerCatalog.brands.map((brand) => (
                    <Link
                      key={brand.id}
                      to={`/sell?brand=${encodeURIComponent(brand.id)}`}
                      className="card-lift group flex h-[88px] items-center justify-center rounded-2xl border border-[#DCE7EE] bg-white px-4 py-3 hover:border-[#2095D3] sm:h-[104px] sm:px-6"
                    >
                      <BrandLogo
                        brandId={brand.id}
                        brandName={brand.name}
                        logoUrl={brand.logoUrl}
                        className="h-8.5 w-auto max-w-[144px] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105 sm:h-10 sm:max-w-[168px]"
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
        <section className="border-y border-[#DCE7EE] bg-white py-12 sm:py-16 lg:py-20">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10">
            <Reveal>
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-[-0.03em] text-[#08141E] sm:text-3xl">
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
                        className={`btn-press cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold sm:px-4 ${
                          active
                            ? 'bg-[#2095D3] text-white'
                            : 'border border-[#C5D5E0] bg-white text-[#567185] hover:border-[#2095D3] hover:text-[#0D1E2C]'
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
                    className="card-lift group flex flex-col items-center rounded-2xl border border-[#DCE7EE] bg-white p-4 text-center hover:border-[#2095D3] sm:p-5"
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
                    <h3 className="mt-3 font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#0D1E2C] sm:text-[15px]">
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
      <section id="process" className="border-t border-[#DCE7EE] bg-white py-14 sm:py-18 lg:py-22">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10">
          <Reveal>
            <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-[-0.03em] text-[#08141E] sm:text-3xl">
              {t('home.howItWorks')}
            </h2>

            <div className="mt-7 grid grid-cols-2 gap-3.5 sm:mt-10 sm:gap-5 lg:grid-cols-4">
              {SELLING_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="card-lift rounded-2xl border border-[#DCE7EE] bg-[#F4F8FB] p-4 hover:border-[#B5DDF4] hover:bg-white sm:p-6"
                >
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#DCEFFA] font-mono text-xs font-bold text-[#0F5C88]">
                    {step.num}
                  </span>
                  <h3 className="mt-3.5 font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#0D1E2C] sm:text-base">
                    {t(step.titleKey)}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed font-medium text-[#567185] sm:text-sm">
                    {t(step.descKey)}
                  </p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* 5. STANDARDS */}
      <section id="standards" className="border-y border-[#DCE7EE] bg-[#F4F8FB] py-14 sm:py-18 lg:py-22">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10">
          <Reveal>
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
              <div className="group shadow-ds-card overflow-hidden rounded-2xl border border-[#DCE7EE] bg-white sm:rounded-3xl lg:col-span-6">
                <img
                  src="/images/editorial-handover.jpg"
                  alt="Smartphone prepared for courier handover"
                  width={960}
                  height={717}
                  loading="lazy"
                  decoding="async"
                  className="img-zoom h-[220px] w-full object-cover sm:h-[340px]"
                />
              </div>

              <div className="lg:col-span-6">
                <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-[-0.03em] text-[#08141E] sm:text-3xl">
                  {t('home.whyArsouq')}
                </h2>

                <ul className="shadow-ds-card mt-5 divide-y divide-[#DCE7EE] rounded-2xl border border-[#DCE7EE] bg-white px-5">
                  {PLATFORM_STANDARDS.map((key) => (
                    <li key={key} className="flex items-center gap-3 py-4">
                      <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#2095D3]" />
                      <span className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#0D1E2C]">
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
            <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-[-0.03em] text-[#08141E] sm:text-3xl">
              {t('home.recentSellers')}
            </h2>

            <div className="fade-group mt-6 grid grid-cols-1 gap-4 sm:mt-8 sm:gap-6 md:grid-cols-3">
              {SELLER_REVIEWS.map((rev) => (
                <article
                  key={rev.id}
                  className="shadow-ds-card flex flex-col justify-between rounded-2xl border border-[#DCE7EE] bg-white py-5 ps-7 pe-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#0D1E2C]">
                        {rev.seller}{' '}
                        <span className="font-medium text-[#567185]">· {rev.location}</span>
                      </p>
                      <div
                        className="mt-1 flex items-center gap-0.5 text-[#2095D3]"
                        aria-label="5 out of 5 stars"
                      >
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                        ))}
                      </div>
                      <p className="pull-quote mt-3 text-[13px] leading-relaxed font-medium text-[#3D586D]">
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
                      className="h-14 w-14 shrink-0 rounded-xl border border-[#EDF3F7] bg-white object-contain p-1"
                    />
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#EDF3F7] pt-3 text-xs">
                    <span className="font-semibold text-[#567185]">{rev.deviceSold}</span>
                    <span className="font-mono font-bold text-[#187BB2] tabular-nums" dir="ltr">
                      {formatAed(rev.payoutAed)}
                    </span>
                  </div>
                </article>
              ))}
            </div>

            {/* High-Contrast Closing CTA */}
            <div className="fade-group shadow-ds-dark-panel relative mt-14 overflow-hidden rounded-3xl bg-[#08141E] px-6 py-10 text-center text-white sm:mt-18 sm:px-10 sm:py-14">
              <div
                aria-hidden="true"
                className="bg-dark-glow hero-glow-breathe pointer-events-none absolute inset-0"
              />
              <div className="relative">
                <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-extrabold tracking-[-0.03em] text-white sm:text-3xl lg:text-4xl">
                  {t('home.closingTitle')}
                </h2>
                <p className="mx-auto mt-2.5 max-w-md text-sm font-medium text-[#B7CEDE]">
                  {t('home.closingSubtitle')}
                </p>
                <div className="mt-6">
                  {isVerified ? (
                    <Link
                      to="/sell"
                      onClick={clearEvaluationDraft}
                      className="group btn-press shadow-ds-on-dark inline-flex h-12.5 items-center gap-2 whitespace-nowrap rounded-full bg-[#2095D3] px-8 text-sm font-bold text-white hover:bg-[#187BB2]"
                    >
                      <span>{t('hero.ctaLoggedIn')}</span>
                      <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={handleGuestPriceCta}
                      className="group btn-press shadow-ds-on-dark inline-flex h-12.5 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full bg-white px-8 text-sm font-bold text-[#08141E] hover:bg-[#2095D3] hover:text-white"
                    >
                      <span>{t('hero.ctaGuest')}</span>
                      <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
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
