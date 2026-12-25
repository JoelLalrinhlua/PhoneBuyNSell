import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Star,
  Truck,
  Wallet,
} from 'lucide-react';
import { BRANDS, PHONE_MODELS } from '../data/catalog';
import { BrandLogo } from '../components/BrandLogo';
import { Reveal } from '../components/MotionPrimitives';
import { formatAed } from '../lib/valuationEngine';
import type { BrandId } from '../types/buyback';

const POPULAR_FILTER_TABS: { id: 'all' | BrandId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'apple', label: 'Apple' },
  { id: 'samsung', label: 'Samsung' },
  { id: 'google', label: 'Google' },
  { id: 'oneplus', label: 'OnePlus' },
  { id: 'xiaomi', label: 'Xiaomi' },
];

const SELLING_STEPS = [
  { num: '01', title: 'Select phone', desc: 'Pick brand, model & storage.' },
  { num: '02', title: 'Set condition', desc: 'Choose from 4 simple tiers.' },
  { num: '03', title: 'Quick check', desc: 'Watch a 45-second guide.' },
  { num: '04', title: 'Get paid', desc: 'Free pickup & instant AED.' },
];

const PLATFORM_STANDARDS = [
  'Transparent AED pricing upfront',
  'Free doorstep pickup anywhere in Dubai',
  'Certified data erasure on every device',
  'Cash at pickup or instant UAE bank transfer',
];

const SELLER_REVIEWS = [
  {
    id: 'rev-1',
    seller: 'Tariq A.',
    location: 'Dubai Marina',
    body: 'Took less than a minute and got the exact AED transfer at pickup.',
    deviceSold: 'iPhone 15 Pro Max',
    payoutAed: 3050,
    thumb: '/images/iphone-15-pro.jpg',
  },
  {
    id: 'rev-2',
    seller: 'Noor M.',
    location: 'Business Bay',
    body: 'Clear price upfront with zero haggling when the courier arrived.',
    deviceSold: 'Galaxy S24 Ultra',
    payoutAed: 3220,
    thumb: '/images/phone-ultra-slate.jpg',
  },
  {
    id: 'rev-3',
    seller: 'Karim S.',
    location: 'JLT',
    body: 'Simple evaluation on my phone and instant cash handover at my door.',
    deviceSold: 'Pixel 9 Pro XL',
    payoutAed: 2770,
    thumb: '/images/phone-bar-porcelain.jpg',
  },
];

export const HomePage: React.FC = () => {
  const [activeBrandFilter, setActiveBrandFilter] = useState<'all' | BrandId>('all');

  const clearEvaluationDraft = () => {
    try {
      sessionStorage.removeItem('arsouq_resume_draft');
      sessionStorage.removeItem('arsouq_sell_draft_v4');
    } catch {
      // Ignore
    }
  };

  const displayedPopularModels = useMemo(() => {
    const filtered =
      activeBrandFilter === 'all'
        ? PHONE_MODELS.filter((m) => m.popular)
        : PHONE_MODELS.filter((m) => m.brandId === activeBrandFilter);
    return filtered.slice(0, 5);
  }, [activeBrandFilter]);

  return (
    <main id="main-content" className="route-enter">
      {/* =====================================================================
          1. ORGANIZED MOBILE-FIRST HERO
             Mobile order: Headline -> Phone -> Evaluate Your Phone -> Trust Bar
             Desktop order: Left column (Headline, CTA, Trust Bar) | Right (Phone)
         ===================================================================== */}
      <section
        data-enter=""
        className="relative flex min-h-[calc(100svh-3.5rem)] flex-col justify-between overflow-hidden border-b border-[#E2E8F0] bg-white pt-6 pb-5 sm:pt-12 sm:pb-10 lg:min-h-[calc(100svh-4rem)] lg:max-h-[820px] lg:justify-center lg:py-14"
      >
        <div className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col justify-between px-4 sm:px-8 lg:block lg:flex-none lg:px-10">
          <div className="flex flex-1 flex-col justify-between gap-5 lg:grid lg:grid-cols-12 lg:items-center lg:gap-x-10 lg:gap-y-7">
            {/* Top Block: Crisp Headline + 1-Line Subtitle */}
            <div className="text-center lg:col-span-7 lg:col-start-1 lg:row-start-1 lg:self-end lg:text-left">
              <h1 className="hero-enter-1 font-['Plus_Jakarta_Sans'] text-[36px] leading-[1.06] font-extrabold tracking-[-0.035em] text-[#090D16] sm:text-[54px] lg:text-[66px] xl:text-[72px]">
                Sell your phone.
                <span className="mt-1 block text-[#2095D3]">Paid at your door.</span>
              </h1>

              <p className="hero-enter-2 mx-auto mt-2.5 max-w-sm text-[14px] leading-relaxed text-[#64748B] sm:mt-4 sm:max-w-md sm:text-lg lg:mx-0">
                Instant AED offer with free Dubai pickup.
              </p>
            </div>

            {/* Middle on Mobile / Right on Desktop: Clean Phone Visual ABOVE CTA */}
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

            {/* Bottom Block on Mobile / Bottom-Left on Desktop: Evaluate CTA + Bottom Trust Bar */}
            <div className="hero-enter-3 w-full space-y-4 lg:col-span-7 lg:col-start-1 lg:row-start-2 lg:self-start lg:space-y-8">
              <div className="flex justify-center lg:justify-start">
                <Link
                  to="/sell"
                  onClick={clearEvaluationDraft}
                  className="btn-press inline-flex h-13 w-full max-w-[360px] items-center justify-center gap-2.5 rounded-full bg-[#090D16] px-7 text-[15px] font-bold text-white shadow-[0_14px_30px_-8px_rgba(9,13,22,0.3)] hover:bg-[#2095D3] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#2095D3] sm:h-13.5 sm:w-auto sm:max-w-none sm:px-9"
                >
                  <span>Evaluate Your Phone</span>
                  <ArrowRight className="h-4.5 w-4.5" />
                </Link>
              </div>

              {/* Clean Bottom Trust Strip */}
              <div className="mx-auto grid max-w-[360px] grid-cols-3 divide-x divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 sm:max-w-md lg:mx-0 lg:rounded-none lg:border-0 lg:border-t lg:bg-transparent lg:py-0 lg:pt-5 lg:divide-x-0">
                <div className="flex flex-col items-center justify-center gap-1 px-1.5 lg:flex-row lg:justify-start lg:gap-2 lg:px-0">
                  <BadgeCheck className="h-4 w-4 shrink-0 text-[#2095D3]" />
                  <span className="text-[11px] font-semibold text-[#0F172A] sm:text-xs">
                    Instant Offer
                  </span>
                </div>
                <div className="flex flex-col items-center justify-center gap-1 px-1.5 lg:flex-row lg:justify-start lg:gap-2 lg:px-0">
                  <Truck className="h-4 w-4 shrink-0 text-[#2095D3]" />
                  <span className="text-[11px] font-semibold text-[#0F172A] sm:text-xs">
                    Free Pickup
                  </span>
                </div>
                <div className="flex flex-col items-center justify-center gap-1 px-1.5 lg:flex-row lg:justify-start lg:gap-2 lg:px-0">
                  <Wallet className="h-4 w-4 shrink-0 text-[#2095D3]" />
                  <span className="text-[11px] font-semibold text-[#0F172A] sm:text-xs">
                    Instant Pay
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          2. SELECT YOUR BRAND (Big Logos & Names, Zero Price Clutter)
         ===================================================================== */}
      <section id="brands" className="bg-white py-12 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10">
          <Reveal>
            <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-[-0.03em] text-[#0F172A] sm:text-3xl">
              Select your brand
            </h2>

            <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-8 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {BRANDS.map((brand) => (
                <Link
                  key={brand.id}
                  to={`/sell?brand=${brand.id}`}
                  className="card-lift group flex h-[88px] items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 hover:border-[#2095D3] sm:h-[104px] sm:px-6"
                >
                  <BrandLogo
                    brandId={brand.id}
                    className="h-8.5 w-auto max-w-[144px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 sm:h-10 sm:max-w-[168px]"
                  />
                </Link>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* =====================================================================
          3. POPULAR PHONES (Clean Image + Name Only)
         ===================================================================== */}
      <section className="border-y border-[#E2E8F0] bg-[#F6F8FB] py-12 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10">
          <Reveal>
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-[-0.03em] text-[#0F172A] sm:text-3xl">
                Popular phones
              </h2>

              <div className="flex flex-wrap gap-1.5 sm:gap-2" role="tablist" aria-label="Filter models">
                {POPULAR_FILTER_TABS.map((tab) => {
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
                  to={`/sell?brand=${model.brandId}&model=${model.id}`}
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

      {/* =====================================================================
          4. HOW IT WORKS (4 Minimal Steps)
         ===================================================================== */}
      <section id="process" className="bg-white py-12 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10">
          <Reveal>
            <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-[-0.03em] text-[#0F172A] sm:text-3xl">
              How it works
            </h2>

            <div className="mt-7 grid grid-cols-2 gap-3 sm:mt-10 sm:gap-5 lg:grid-cols-4">
              {SELLING_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-6"
                >
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#EBF7FD] font-mono text-xs font-bold text-[#2095D3]">
                    {step.num}
                  </span>
                  <h3 className="mt-3.5 font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#0F172A] sm:text-base">
                    {step.title}
                  </h3>
                  <p className="mt-1 text-xs leading-snug text-[#64748B] sm:text-sm">
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* =====================================================================
          5. STANDARDS (Clean Split, Minimal Lines)
         ===================================================================== */}
      <section id="standards" className="border-y border-[#E2E8F0] bg-[#F6F8FB] py-12 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10">
          <Reveal>
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
              <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white sm:rounded-3xl lg:col-span-6">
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
                <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-[-0.03em] text-[#0F172A] sm:text-3xl">
                  Why arsouq
                </h2>

                <ul className="mt-5 divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white px-5">
                  {PLATFORM_STANDARDS.map((item) => (
                    <li key={item} className="flex items-center gap-3 py-3.5">
                      <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#2095D3]" />
                      <span className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#0F172A]">
                        {item}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* =====================================================================
          6. REVIEWS + SINGLE CLOSING CTA
         ===================================================================== */}
      <section id="reviews" className="bg-white py-12 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10">
          <Reveal>
            <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-[-0.03em] text-[#0F172A] sm:text-3xl">
              Recent Dubai sellers
            </h2>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:mt-8 sm:gap-6 md:grid-cols-3">
              {SELLER_REVIEWS.map((rev) => (
                <article
                  key={rev.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5"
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
                      <p className="mt-2.5 text-xs leading-relaxed text-[#475569]">{rev.body}</p>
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
                    <span className="font-mono font-bold text-[#187BB2] tabular-nums">
                      {formatAed(rev.payoutAed)}
                    </span>
                  </div>
                </article>
              ))}
            </div>

            <div className="mt-12 rounded-3xl border border-[#E2E8F0] bg-[#F6F8FB] px-6 py-9 text-center sm:mt-16 sm:py-12">
              <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-extrabold tracking-[-0.03em] text-[#0F172A] sm:text-3xl">
                Ready to evaluate your phone?
              </h2>
              <div className="mt-5">
                <Link
                  to="/sell"
                  onClick={clearEvaluationDraft}
                  className="btn-press inline-flex h-12 items-center gap-2 rounded-full bg-[#090D16] px-8 text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(9,13,22,0.28)] hover:bg-[#2095D3]"
                >
                  <span>Evaluate Your Phone</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </main>
  );
};
