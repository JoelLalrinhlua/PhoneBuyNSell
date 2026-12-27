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
    <footer className="bg-[#07121B] text-white">
      <div className="mx-auto max-w-[1280px] px-4 pt-14 pb-10 sm:px-8 lg:px-10">
        <div className="grid grid-cols-1 gap-10 border-b border-[#B5DDF4]/15 pb-12 md:grid-cols-12">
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
            <p className="mt-3.5 max-w-xs text-sm leading-relaxed font-medium text-[#9BB4C7]">
              {t('footer.tagline')}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-8">
            <div>
              <h3 className="text-xs font-semibold tracking-[0.1em] text-[#9BB4C7] uppercase">
                {t('footer.brands')}
              </h3>
              <ul className="mt-3.5 space-y-2 text-sm font-medium text-[#DCE7EE]">
                {FOOTER_BRANDS.map((brand) => (
                  <li key={brand.id}>
                    {isVerified ? (
                      <Link
                        to={`/sell?brand=${encodeURIComponent(brand.id)}`}
                        className="whitespace-nowrap transition-colors hover:text-[#58B9EC]"
                      >
                        {brand.label}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleGuestBrandClick(brand.id)}
                        className="cursor-pointer whitespace-nowrap transition-colors hover:text-[#58B9EC]"
                      >
                        {brand.label}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold tracking-[0.1em] text-[#9BB4C7] uppercase">
                {t('footer.navigation')}
              </h3>
              <ul className="mt-3.5 space-y-2 text-sm font-medium text-[#DCE7EE]">
                <li>
                  <a href="/#brands" className="whitespace-nowrap transition-colors hover:text-[#58B9EC]">
                    {t('footer.supportedBrands')}
                  </a>
                </li>
                <li>
                  <a href="/#process" className="whitespace-nowrap transition-colors hover:text-[#58B9EC]">
                    {t('footer.sellingProcess')}
                  </a>
                </li>
                <li>
                  <a href="/#standards" className="whitespace-nowrap transition-colors hover:text-[#58B9EC]">
                    {t('footer.standards')}
                  </a>
                </li>
                <li>
                  <a href="/#reviews" className="whitespace-nowrap transition-colors hover:text-[#58B9EC]">
                    {t('footer.sellerFeedback')}
                  </a>
                </li>
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h3 className="text-xs font-semibold tracking-[0.1em] text-[#9BB4C7] uppercase">
                {t('footer.dubaiService')}
              </h3>
              <ul className="mt-3.5 space-y-2 text-sm font-medium text-[#9BB4C7]">
                <li>{t('footer.dubaiItem1')}</li>
                <li>{t('footer.dubaiItem2')}</li>
                <li>{t('footer.dubaiItem3')}</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-col items-start justify-between gap-3 text-xs font-medium text-[#7E97AA] sm:flex-row sm:items-center">
          <p>{t('footer.copyright', { year: CURRENT_YEAR })}</p>
          <p>{t('footer.trademarks')}</p>
        </div>
      </div>
    </footer>
  );
};
