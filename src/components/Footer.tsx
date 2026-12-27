import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';

const CURRENT_YEAR = new Date().getFullYear();

const FOOTER_BRANDS = [
  { id: 'apple', label: 'Apple' },
  { id: 'samsung', label: 'Samsung' },
  { id: 'google', label: 'Google' },
  { id: 'oneplus', label: 'OnePlus' },
  { id: 'xiaomi', label: 'Xiaomi' },
];

export const Footer: React.FC = () => {
  const { isVerified, openSignIn } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  const handleGuestBrandClick = (brandId: string) => {
    openSignIn({
      title: t('auth.whatsappTitle'),
      subtitle: t('auth.whatsappSubtitle'),
      onSuccess: () => navigate(`/sell?brand=${encodeURIComponent(brandId)}`),
    });
  };

  return (
    <footer className="bg-[#0B1120] text-white">
      <div className="mx-auto max-w-[1280px] px-4 pt-14 pb-10 sm:px-8 lg:px-10">
        <div className="grid grid-cols-1 gap-10 border-b border-white/10 pb-12 md:grid-cols-12">
          <div className="md:col-span-4">
            <Link to="/" aria-label="arsouq — Home" className="inline-block">
              <img
                src="/images/arsouq-logo-dark.png"
                alt="arsouq.com — online mobile store"
                width={150}
                height={71}
                loading="lazy"
                decoding="async"
                className="h-12 w-auto object-contain"
              />
            </Link>
            <p className="mt-3.5 max-w-xs text-sm leading-relaxed text-slate-400">
              {t('footer.tagline')}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-8">
            <div>
              <h3 className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                {t('footer.brands')}
              </h3>
              <ul className="mt-3.5 space-y-2 text-sm text-slate-300">
                {FOOTER_BRANDS.map((brand) => (
                  <li key={brand.id}>
                    {isVerified ? (
                      <Link
                        to={`/sell?brand=${encodeURIComponent(brand.id)}`}
                        className="transition-colors hover:text-[#2095D3]"
                      >
                        {brand.label}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleGuestBrandClick(brand.id)}
                        className="cursor-pointer transition-colors hover:text-[#2095D3]"
                      >
                        {brand.label}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                {t('footer.navigation')}
              </h3>
              <ul className="mt-3.5 space-y-2 text-sm text-slate-300">
                <li>
                  <a href="/#brands" className="transition-colors hover:text-[#2095D3]">
                    {t('footer.supportedBrands')}
                  </a>
                </li>
                <li>
                  <a href="/#process" className="transition-colors hover:text-[#2095D3]">
                    {t('footer.sellingProcess')}
                  </a>
                </li>
                <li>
                  <a href="/#standards" className="transition-colors hover:text-[#2095D3]">
                    {t('footer.standards')}
                  </a>
                </li>
                <li>
                  <a href="/#reviews" className="transition-colors hover:text-[#2095D3]">
                    {t('footer.sellerFeedback')}
                  </a>
                </li>
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h3 className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                {t('footer.dubaiService')}
              </h3>
              <ul className="mt-3.5 space-y-2 text-sm text-slate-400">
                <li>{t('footer.dubaiItem1')}</li>
                <li>{t('footer.dubaiItem2')}</li>
                <li>{t('footer.dubaiItem3')}</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-col items-start justify-between gap-3 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>{t('footer.copyright', { year: CURRENT_YEAR })}</p>
          <p>{t('footer.trademarks')}</p>
        </div>
      </div>
    </footer>
  );
};
