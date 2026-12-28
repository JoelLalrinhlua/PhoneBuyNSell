import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Star,
} from 'lucide-react';
import { HomeAnswersSection } from '../components/HomeAnswersSection';
import { HomeHero } from '../components/HomeHero';
import { Reveal } from '../components/MotionPrimitives';
import { useAuth } from '../context/AuthContext';
import { useI18n, type TranslationKey } from '../context/I18nContext';
import { formatAed } from '../lib/valuationEngine';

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
  const { isVerified, openSignIn } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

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

  return (
    <main id="main-content" className="route-enter">
      {/* 1. HERO — Mobile-first editorial copy + interactive studio device showcase */}
      <HomeHero
        isVerified={isVerified}
        onClearDraft={clearEvaluationDraft}
        onGuestCta={handleGuestPriceCta}
      />

      {/* 2. DUBAI PICKUP COVERAGE & INSTANT SELLER FAQ */}
      <HomeAnswersSection
        isVerified={isVerified}
        onClearDraft={clearEvaluationDraft}
        onGuestCta={handleGuestPriceCta}
      />

      {/* 3. HOW IT WORKS */}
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
