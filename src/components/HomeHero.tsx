import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, ShieldCheck, Truck } from 'lucide-react';
import { useI18n } from '../context/I18nContext';

interface HomeHeroProps {
  isVerified: boolean;
  onClearDraft: () => void;
  onGuestCta: () => void;
}

interface HeroDevice {
  alt: string;
  image: string;
  width: number;
  height: number;
  imageScale: string;
}

const HERO_DEVICES: HeroDevice[] = [
  {
    alt: 'Flagship smartphone',
    image: '/images/hero-phone-isolated.jpg',
    width: 551,
    height: 680,
    imageScale: 'scale-[1.02]',
  },
  {
    alt: 'Flagship smartphone',
    image: '/images/iphone-17-pro.jpg',
    width: 1024,
    height: 1024,
    imageScale: 'scale-[1.12]',
  },
  {
    alt: 'Flagship smartphone',
    image: '/images/phone-ultra-slate.jpg',
    width: 560,
    height: 560,
    imageScale: 'scale-[1.12]',
  },
  {
    alt: 'Flagship smartphone',
    image: '/images/phone-bar-porcelain.jpg',
    width: 560,
    height: 560,
    imageScale: 'scale-[1.12]',
  },
];

const AUTO_SWAP_MS = 8000;
const SWIPE_THRESHOLD_PX = 36;

export const HomeHero: React.FC<HomeHeroProps> = ({
  isVerified,
  onClearDraft,
  onGuestCta,
}) => {
  const { t } = useI18n();
  const [activeIdx, setActiveIdx] = useState(0);
  const [prevIdx, setPrevIdx] = useState<number | null>(null);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [slideKey, setSlideKey] = useState(0);
  const [cycleNonce, setCycleNonce] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragWrapRef = useRef<HTMLDivElement | null>(null);
  const tiltRef = useRef<HTMLDivElement | null>(null);
  const pointerStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    dragging: boolean;
    deltaX: number;
    moved: boolean;
  } | null>(null);

  // Preload remaining showcase device images silently so swaps have zero decode flash
  useEffect(() => {
    const imgs: HTMLImageElement[] = [];
    for (let i = 1; i < HERO_DEVICES.length; i += 1) {
      const img = new Image();
      img.decoding = 'async';
      img.src = HERO_DEVICES[i].image;
      imgs.push(img);
    }
    return () => {
      imgs.forEach((img) => {
        img.src = '';
      });
    };
  }, []);

  const switchTo = useCallback((nextIdx: number, dir: 'next' | 'prev') => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const wrapped = (nextIdx + HERO_DEVICES.length) % HERO_DEVICES.length;

    setDirection(dir);
    setActiveIdx((current) => {
      if (!prefersReduced) {
        setPrevIdx(current);
      }
      return wrapped;
    });
    setSlideKey((k) => k + 1);
    setCycleNonce((n) => n + 1);
  }, []);

  // Automatically swap phone every 8 seconds; pauses on hover/press and resets after manual swap
  useEffect(() => {
    if (isPaused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      setDirection('next');
      setActiveIdx((current) => {
        setPrevIdx(current);
        return (current + 1) % HERO_DEVICES.length;
      });
      setSlideKey((k) => k + 1);
      setCycleNonce((n) => n + 1);
    }, AUTO_SWAP_MS);

    return () => window.clearTimeout(timer);
  }, [activeIdx, cycleNonce, isPaused]);

  const resetDragVisual = useCallback(() => {
    if (!dragWrapRef.current) return;
    dragWrapRef.current.style.transition = 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)';
    dragWrapRef.current.style.transform = 'translate3d(0, 0, 0)';
  }, []);

  const resetTilt = useCallback(() => {
    if (!tiltRef.current) return;
    tiltRef.current.style.setProperty('--tilt-rx', '0deg');
    tiltRef.current.style.setProperty('--tilt-ry', '0deg');
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    pointerStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
      deltaX: 0,
      moved: false,
    };

    if (e.pointerType === 'touch') {
      setIsPaused(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = pointerStateRef.current;

    if (drag && drag.pointerId === e.pointerId) {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;

      if (Math.hypot(dx, dy) >= 10) {
        drag.moved = true;
      }

      if (!drag.dragging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        drag.dragging = true;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore capture errors on synthetic events
        }
      }

      if (drag.dragging) {
        drag.deltaX = dx;
        if (dragWrapRef.current) {
          const damped = Math.max(-80, Math.min(80, dx * 0.55));
          dragWrapRef.current.style.transition = 'none';
          dragWrapRef.current.style.transform = `translate3d(${damped}px, 0, 0)`;
        }
      }
      return;
    }

    // Fine-pointer subtle 3D tilt (desktop only, zero React re-renders)
    if (
      e.pointerType === 'mouse' &&
      tiltRef.current &&
      stageRef.current &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const rect = stageRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const px = (e.clientX - rect.left) / rect.width - 0.5;
      const py = (e.clientY - rect.top) / rect.height - 0.5;
      const rx = (-py * 8).toFixed(2);
      const ry = (px * 8).toFixed(2);
      tiltRef.current.style.setProperty('--tilt-rx', `${rx}deg`);
      tiltRef.current.style.setProperty('--tilt-ry', `${ry}deg`);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = pointerStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    pointerStateRef.current = null;
    if (e.pointerType === 'touch') {
      setIsPaused(false);
    }

    if (drag.dragging) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      const dx = drag.deltaX;
      if (Math.abs(dx) >= SWIPE_THRESHOLD_PX) {
        const isRtl =
          typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
        const swipedForward = isRtl ? dx > 0 : dx < 0;
        switchTo(
          swipedForward ? activeIdx + 1 : activeIdx - 1,
          swipedForward ? 'next' : 'prev'
        );
      }
      resetDragVisual();
      return;
    }

    // Clean click/tap directly on the phone swaps to the next device
    if (!drag.moved) {
      switchTo(activeIdx + 1, 'next');
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = pointerStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    pointerStateRef.current = null;
    if (e.pointerType === 'touch') {
      setIsPaused(false);
    }

    if (drag.dragging) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      resetDragVisual();
    }
  };

  const handleStageKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const isRtl =
      typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      switchTo(activeIdx + 1, 'next');
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      switchTo(isRtl ? activeIdx - 1 : activeIdx + 1, isRtl ? 'prev' : 'next');
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      switchTo(isRtl ? activeIdx + 1 : activeIdx - 1, isRtl ? 'next' : 'prev');
    }
  };

  const activeDevice = HERO_DEVICES[activeIdx];
  const outgoingDevice = prevIdx !== null ? HERO_DEVICES[prevIdx] : null;

  return (
    <section
      data-enter=""
      className="fade-group relative flex min-h-[calc(100svh-3.5rem)] flex-col overflow-hidden border-b border-[#DCE7EE] bg-white pt-4 pb-3 sm:pt-8 sm:pb-5 lg:min-h-[calc(100svh-4rem)] lg:max-h-[820px] lg:justify-center lg:py-14"
    >
      {/* Ambient single-hue breathing studio glow */}
      <div
        aria-hidden="true"
        className="bg-hero-glow hero-glow-breathe pointer-events-none absolute inset-x-0 top-0 h-[560px]"
      />

      <div className="relative mx-auto flex w-full max-w-[1280px] flex-1 flex-col px-4 sm:px-8 lg:flex-none lg:px-10">
        {/*
          Single DOM tree, 3-block mobile-first CSS grid:
          Mobile: A (Copy) -> B (Borderless Floating Phone centered in 1fr) -> C (CTA + Trust Rail pinned to bottom)
          Desktop: A+C left (6 cols) | B right spanning both rows (6 cols)
        */}
        <div className="grid flex-1 grid-cols-1 grid-rows-[auto_1fr_auto] gap-y-3 min-[390px]:gap-y-4 lg:flex-none lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:items-center lg:gap-x-12 lg:gap-y-0">
          {/* Block A — Masked Line Headline & Concise Subtitle */}
          <div className="order-1 text-center lg:col-span-6 lg:col-start-1 lg:row-start-1 lg:self-end lg:text-start">
            <h1 className="hero-headline font-['Plus_Jakarta_Sans'] text-[34px] leading-[1.03] font-extrabold tracking-[-0.04em] text-[#08141E] [text-wrap:balance] min-[390px]:text-[36px] sm:text-[50px] lg:text-[54px] xl:text-[62px]">
              <span className="-my-[0.06em] block overflow-hidden py-[0.06em]">
                <span className="hero-line-reveal-1 block">{t('hero.title1')}</span>
              </span>
              <span className="-my-[0.06em] mt-0.5 block overflow-hidden py-[0.06em]">
                <span className="hero-line-reveal-2 block text-[#2095D3]">
                  {t('hero.title2')}
                </span>
              </span>
            </h1>

            <p className="hero-enter-2 mx-auto mt-3 max-w-[330px] text-[15px] leading-[1.5] font-medium text-[#3D586D] [text-wrap:pretty] sm:mt-4 sm:max-w-md sm:text-lg lg:mx-0">
              {t('hero.subtitle')}
            </p>
          </div>

          {/* Block B — Borderless Interactive Floating Phone (mix-blend-multiply on outer wrapper with no transform/opacity so white JPG backgrounds dissolve into .bg-hero-glow) */}
          <div className="order-2 flex items-center justify-center mix-blend-multiply lg:col-span-6 lg:col-start-7 lg:row-span-2 lg:row-start-1 lg:self-center">
            <div className="hero-stage-enter flex w-full items-center justify-center">
              <div
                ref={stageRef}
                tabIndex={0}
                role="button"
                aria-label={t('hero.nextDevice')}
                onKeyDown={handleStageKeyDown}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerCancel}
                onMouseEnter={() => setIsPaused(true)}
                onMouseLeave={() => {
                  setIsPaused(false);
                  resetTilt();
                }}
                className="relative flex w-full max-w-[420px] cursor-pointer touch-pan-y flex-col items-center justify-center rounded-full py-2 select-none active:cursor-grabbing lg:max-w-[500px] lg:py-4"
              >
                <div
                  ref={dragWrapRef}
                  className="flex flex-col items-center justify-center will-change-transform"
                >
                  {/* Desktop fine-pointer 3D tilt wrapper */}
                  <div
                    ref={tiltRef}
                    className="hero-stage-tilt grid h-[195px] place-items-center min-[390px]:h-[240px] sm:h-[310px] lg:h-[405px]"
                  >
                    {outgoingDevice && (
                      <div
                        key={`out-${slideKey}`}
                        onAnimationEnd={() => setPrevIdx(null)}
                        className={`pointer-events-none col-start-1 row-start-1 ${
                          direction === 'next' ? 'hero-phone-exit-next' : 'hero-phone-exit-prev'
                        }`}
                      >
                        <div className="flex items-center justify-center">
                          <img
                            src={outgoingDevice.image}
                            alt=""
                            aria-hidden="true"
                            width={outgoingDevice.width}
                            height={outgoingDevice.height}
                            draggable={false}
                            className={`pointer-events-none h-[180px] w-auto object-contain min-[390px]:h-[224px] sm:h-[295px] lg:h-[385px] ${outgoingDevice.imageScale}`}
                          />
                        </div>
                      </div>
                    )}

                    <div
                      key={`in-${slideKey}`}
                      className={`col-start-1 row-start-1 ${
                        slideKey === 0
                          ? ''
                          : direction === 'next'
                            ? 'hero-phone-enter-next'
                            : 'hero-phone-enter-prev'
                      }`}
                    >
                      <div className="hero-stage-float flex items-center justify-center">
                        <img
                          src={activeDevice.image}
                          alt={activeDevice.alt}
                          width={activeDevice.width}
                          height={activeDevice.height}
                          fetchPriority={activeIdx === 0 ? 'high' : 'auto'}
                          draggable={false}
                          className={`pointer-events-none h-[180px] w-auto object-contain min-[390px]:h-[224px] sm:h-[295px] lg:h-[385px] ${activeDevice.imageScale}`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Phase-locked breathing hue-tinted studio shadow */}
                  <div
                    aria-hidden="true"
                    className="hero-shadow-breathe mt-2 h-4 w-40 rounded-full bg-[#082338] blur-xl sm:h-5 sm:w-56"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Block C — Thumb-Zone Actions & 3-Column Architectural Hairline Trust Strip pinned at exact bottom on mobile */}
          <div className="hero-enter-3 order-3 w-full self-end lg:col-span-6 lg:col-start-1 lg:row-start-2 lg:self-start">
            <div className="mx-auto flex max-w-[440px] flex-col items-center gap-2 sm:mt-7 sm:max-w-none sm:flex-row sm:justify-center sm:gap-3.5 lg:mx-0 lg:justify-start">
              {isVerified ? (
                <Link
                  to="/sell"
                  onClick={onClearDraft}
                  className="group btn-press shadow-ds-btn-brand relative inline-flex h-13.5 w-full items-center justify-center gap-2.5 overflow-hidden rounded-full bg-[#2095D3] px-7 text-[15px] font-bold whitespace-nowrap text-white hover:bg-[#187BB2] sm:h-14 sm:w-auto sm:px-9"
                >
                  <span
                    aria-hidden="true"
                    className="hero-cta-sheen pointer-events-none absolute inset-y-0 left-0 w-16 bg-white/15 blur-[2px]"
                  />
                  <span className="relative">{t('hero.ctaLoggedIn')}</span>
                  <ArrowRight className="relative h-4.5 w-4.5 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={onGuestCta}
                  className="group btn-press shadow-ds-btn-brand relative inline-flex h-13.5 w-full cursor-pointer items-center justify-center gap-2.5 overflow-hidden rounded-full bg-[#2095D3] px-7 text-[15px] font-bold whitespace-nowrap text-white hover:bg-[#187BB2] sm:h-14 sm:w-auto sm:px-9"
                >
                  <span
                    aria-hidden="true"
                    className="hero-cta-sheen pointer-events-none absolute inset-y-0 left-0 w-16 bg-white/15 blur-[2px]"
                  />
                  <span className="relative">{t('hero.ctaGuest')}</span>
                  <ArrowRight className="relative h-4.5 w-4.5 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
                </button>
              )}

              <a
                href="#process"
                className="btn-press inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-semibold whitespace-nowrap text-[#3D586D] hover:bg-[#F4F8FB] hover:text-[#08141E]"
              >
                {t('hero.secondaryCta')}
              </a>
            </div>

            {/* 3-column architectural hairline trust strip */}
            <div className="mx-auto mt-3 grid max-w-[440px] grid-cols-3 divide-x divide-[#DCE7EE] border-t border-[#DCE7EE] pt-3 pb-[env(safe-area-inset-bottom)] sm:mt-8 sm:max-w-md sm:pt-5 lg:mx-0 rtl:divide-x-reverse">
              <div className="flex flex-col items-center gap-1 px-1.5 text-center sm:flex-row sm:justify-start sm:gap-2 sm:px-0 sm:pe-3">
                <BadgeCheck className="h-4 w-4 shrink-0 text-[#2095D3]" />
                <span className="text-[11px] font-semibold whitespace-nowrap text-[#0D1E2C] sm:text-xs">
                  {t('hero.trust1')}
                </span>
              </div>
              <div className="flex flex-col items-center gap-1 px-1.5 text-center sm:flex-row sm:justify-center sm:gap-2 sm:px-3">
                <Truck className="h-4 w-4 shrink-0 text-[#2095D3]" />
                <span className="text-[11px] font-semibold whitespace-nowrap text-[#0D1E2C] sm:text-xs">
                  {t('hero.trust2')}
                </span>
              </div>
              <div className="flex flex-col items-center gap-1 px-1.5 text-center sm:flex-row sm:justify-end sm:gap-2 sm:px-0 sm:ps-3">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#2095D3]" />
                <span className="text-[11px] font-semibold whitespace-nowrap text-[#0D1E2C] sm:text-xs">
                  {t('hero.trust3')}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
