import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Reveal } from './MotionPrimitives';
import { useI18n } from '../context/I18nContext';
import { subscribeToDataChanges } from '../lib/storage';
import { FAQ_STORAGE_KEY, listFaqItems, type FaqItem } from '../services/faqService';

export const HomeAnswersSection: React.FC = () => {
  const { lang, t } = useI18n();
  const [items, setItems] = useState<FaqItem[]>(() => listFaqItems());
  const [openFaqId, setOpenFaqId] = useState<string | null>(() => {
    const initial = listFaqItems();
    return initial[0]?.id ?? null;
  });

  useEffect(() => {
    return subscribeToDataChanges([FAQ_STORAGE_KEY], () => {
      const next = listFaqItems();
      setItems(next);
      setOpenFaqId((prev) =>
        prev && next.some((item) => item.id === prev) ? prev : (next[0]?.id ?? null)
      );
    });
  }, []);

  if (items.length === 0) return null;

  return (
    <section id="brands" className="bg-surface-ease py-14 sm:py-18 lg:py-22">
      <div className="mx-auto max-w-3xl px-4 sm:px-8">
        <Reveal>
          <div className="text-center">
            <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-extrabold tracking-[-0.03em] text-[#08141E] sm:text-3xl">
              {t('home.faqHeading')}
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed font-medium text-[#567185] sm:text-[15px]">
              {t('home.faqSub')}
            </p>
          </div>

          <div className="shadow-ds-card mt-7 divide-y divide-[#DCE7EE] overflow-hidden rounded-3xl border border-[#DCE7EE] bg-white">
            {items.map((item, idx) => {
              const isOpen = openFaqId === item.id;
              const question =
                lang === 'ar' ? item.questionAr.trim() || item.questionEn : item.questionEn;
              const answer =
                lang === 'ar' ? item.answerAr.trim() || item.answerEn : item.answerEn;

              return (
                <div key={item.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId((prev) => (prev === item.id ? null : item.id))}
                    className="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-start transition-colors hover:bg-[#F4F8FB]/70 sm:px-6"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="inline-flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full bg-[#EFF8FD] font-mono text-[11px] font-bold text-[#0F5C88] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#0D1E2C] sm:text-[15px]">
                        {question}
                      </span>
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
                      <p className="ps-14.5 pe-5 pb-5 text-sm leading-relaxed font-medium text-[#3D586D] sm:ps-15.5 sm:pe-6">
                        {answer}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
};
