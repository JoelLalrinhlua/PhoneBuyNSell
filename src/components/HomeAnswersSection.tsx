import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import { Reveal } from './MotionPrimitives';
import { useI18n, type TranslationKey } from '../context/I18nContext';
import { DEFAULT_DUBAI_AREA, DUBAI_AREAS } from '../data/dubaiAreas';

interface HomeAnswersSectionProps {
  isVerified: boolean;
  onClearDraft: () => void;
  onGuestCta: () => void;
}

const QUICK_DUBAI_AREAS: string[] = [
  'Dubai Marina',
  'Downtown Dubai',
  'Business Bay',
  'Deira',
  'Bur Dubai',
  'Jumeirah Lake Towers (JLT)',
  'Jumeirah Village Circle (JVC)',
  'Al Barsha',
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

const FAQ_ITEMS: { qKey: TranslationKey; aKey: TranslationKey }[] = [
  { qKey: 'home.faq1Q', aKey: 'home.faq1A' },
  { qKey: 'home.faq2Q', aKey: 'home.faq2A' },
  { qKey: 'home.faq3Q', aKey: 'home.faq3A' },
  { qKey: 'home.faq4Q', aKey: 'home.faq4A' },
  { qKey: 'home.faq5Q', aKey: 'home.faq5A' },
];

export const HomeAnswersSection: React.FC<HomeAnswersSectionProps> = ({
  isVerified,
  onClearDraft,
  onGuestCta,
}) => {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [selectedArea, setSelectedArea] = useState<string>(DEFAULT_DUBAI_AREA);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const displayedAreas = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return QUICK_DUBAI_AREAS;
    return DUBAI_AREAS.filter((area) => area.toLowerCase().includes(trimmed)).slice(0, 8);
  }, [query]);

  return (
    <section id="brands" className="bg-surface-ease py-14 sm:py-18 lg:py-22">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-10">
        <Reveal>
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-12">
            {/* Left Column — Interactive Dubai Pickup Area Checker */}
            <div className="lg:col-span-5">
              <div className="shadow-ds-card rounded-3xl border border-[#DCE7EE] bg-white p-5 sm:p-6">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EFF8FD] text-[#2095D3]">
                    <MapPin className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-['Plus_Jakarta_Sans'] text-xl leading-[1.18] font-extrabold tracking-[-0.03em] text-[#08141E] sm:text-2xl">
                      {t('home.coverageHeading')}
                    </h2>
                    <p className="mt-1 text-sm leading-relaxed font-medium text-[#567185]">
                      {t('home.coverageSub')}
                    </p>
                  </div>
                </div>

                {/* Search Input */}
                <div className="mt-5 flex h-11 items-center gap-2 rounded-xl border border-[#C5D5E0] bg-[#F4F8FB] px-3 transition-colors focus-within:border-[#2095D3] focus-within:bg-white">
                  <Search className="h-4 w-4 shrink-0 text-[#567185]" aria-hidden="true" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('home.areaSearchPlaceholder')}
                    aria-label={t('home.areaSearchPlaceholder')}
                    className="w-full min-w-0 bg-transparent text-sm font-medium text-[#0D1E2C] placeholder:text-[#7E97AA]"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear search"
                      className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#567185] hover:bg-[#EDF3F7] hover:text-[#0D1E2C]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Inline Area Chips */}
                <div className="mt-3.5 flex flex-wrap gap-2">
                  {displayedAreas.length > 0 ? (
                    displayedAreas.map((area) => {
                      const active = selectedArea === area;
                      return (
                        <button
                          key={area}
                          type="button"
                          onClick={() => setSelectedArea(area)}
                          className={`btn-press inline-flex min-h-[36px] cursor-pointer items-center rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                            active
                              ? 'bg-[#2095D3] text-white'
                              : 'border border-[#DCE7EE] bg-white text-[#284154] hover:border-[#2095D3] hover:text-[#0D1E2C]'
                          }`}
                        >
                          {area}
                        </button>
                      );
                    })
                  ) : (
                    <p className="text-xs leading-relaxed font-medium text-[#567185]">
                      {t('home.areaNoMatch')}
                    </p>
                  )}
                </div>

                {/* Live Availability Confirmation */}
                <div className="mt-5 rounded-2xl border border-[#B5DDF4] bg-[#EFF8FD]/70 p-4">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#2095D3]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#08141E]">
                        {t('home.areaAvailable', { area: selectedArea })}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed font-medium text-[#3D586D]">
                        {t('home.areaPayoutNote')}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3.5">
                    {isVerified ? (
                      <Link
                        to="/sell"
                        onClick={onClearDraft}
                        className="group btn-press inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#2095D3] px-5 text-sm font-bold text-white hover:bg-[#187BB2]"
                      >
                        <span>{t('hero.ctaLoggedIn')}</span>
                        <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={onGuestCta}
                        className="group btn-press inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#2095D3] px-5 text-sm font-bold text-white hover:bg-[#187BB2]"
                      >
                        <span>{t('hero.ctaGuest')}</span>
                        <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Supported Brands Quiet Hairline Footer */}
                <p className="mt-4 border-t border-[#EDF3F7] pt-3.5 text-center text-xs font-medium text-[#567185]">
                  {SUPPORTED_BRANDS.join(' · ')}
                </p>
              </div>
            </div>

            {/* Right Column — Instant Seller FAQ Accordion */}
            <div className="lg:col-span-7">
              <div className="text-start">
                <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-extrabold tracking-[-0.03em] text-[#08141E] sm:text-3xl">
                  {t('home.faqHeading')}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed font-medium text-[#567185] sm:text-[15px]">
                  {t('home.faqSub')}
                </p>
              </div>

              <div className="shadow-ds-card mt-5 divide-y divide-[#DCE7EE] overflow-hidden rounded-3xl border border-[#DCE7EE] bg-white">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaqIdx === idx;
                  return (
                    <div key={item.qKey}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqIdx((prev) => (prev === idx ? null : idx))}
                        className="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-start transition-colors hover:bg-[#F4F8FB]/70 sm:px-6"
                      >
                        <span className="font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#0D1E2C] sm:text-[15px]">
                          {t(item.qKey)}
                        </span>
                        <ChevronDown
                          className={`h-4.5 w-4.5 shrink-0 text-[#567185] transition-transform duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                            isOpen ? 'rotate-180 text-[#2095D3]' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      <div
                        className={`grid transition-[grid-template-rows] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                        }`}
                      >
                        <div className="overflow-hidden">
                          <p className="px-5 pb-5 text-sm leading-relaxed font-medium text-[#3D586D] sm:px-6">
                            {t(item.aKey)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
};
