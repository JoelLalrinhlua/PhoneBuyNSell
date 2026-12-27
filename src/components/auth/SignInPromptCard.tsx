import React from 'react';
import { ArrowRight, Lock, UserPlus } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

interface SignInPromptCardProps {
  title?: string;
  description?: string;
  selectionLabel?: string;
  showSteps?: boolean;
  onSignIn: () => void;
  onRegister?: () => void;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
}

export const SignInPromptCard: React.FC<SignInPromptCardProps> = ({
  title,
  description,
  selectionLabel,
  showSteps = true,
  onSignIn,
  onRegister,
  secondaryAction,
}) => {
  const { t } = useI18n();

  return (
    <div className="step-slide-forward mx-auto w-full max-w-lg rounded-3xl border border-[#E2E8F0] bg-white p-6 text-center shadow-[0_12px_36px_rgba(15,23,42,0.06)] sm:p-8">
      <span className="mx-auto flex h-13 w-13 items-center justify-center rounded-2xl bg-[#F0F8FD] text-[#2095D3]">
        <Lock className="h-6 w-6" />
      </span>

      {selectionLabel && (
        <p className="mt-4 inline-flex items-center rounded-full border border-[#BAE0F5] bg-[#F0F8FD] px-3 py-1 text-xs font-semibold text-[#0B6499]">
          {t('auth.continueTo')}: {selectionLabel}
        </p>
      )}

      <h2 className="mt-3.5 font-['Plus_Jakarta_Sans'] text-2xl font-extrabold tracking-[-0.03em] text-[#0F172A]">
        {title ?? t('home.gateTitle')}
      </h2>

      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[#64748B]">
        {description ?? t('home.gateDesc')}
      </p>

      {showSteps && (
        <div className="mx-auto mt-5 grid max-w-sm grid-cols-3 gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center">
          <div>
            <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-[#EBF7FD] font-mono text-[11px] font-bold text-[#2095D3]">
              1
            </span>
            <p className="mt-1.5 text-[11px] font-semibold text-[#0F172A]">{t('auth.step1')}</p>
          </div>
          <div>
            <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-[#EBF7FD] font-mono text-[11px] font-bold text-[#2095D3]">
              2
            </span>
            <p className="mt-1.5 text-[11px] font-semibold text-[#0F172A]">{t('auth.step2')}</p>
          </div>
          <div>
            <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-[#EBF7FD] font-mono text-[11px] font-bold text-[#2095D3]">
              3
            </span>
            <p className="mt-1.5 text-[11px] font-semibold text-[#0F172A]">{t('auth.step3')}</p>
          </div>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
        <button
          type="button"
          onClick={onSignIn}
          className="btn-press inline-flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#090D16] px-6 text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(9,13,22,0.28)] hover:bg-[#2095D3]"
        >
          <span>{t('auth.login')}</span>
          <ArrowRight className="h-4 w-4 rtl:rotate-180" />
        </button>

        {onRegister && (
          <button
            type="button"
            onClick={onRegister}
            className="btn-press inline-flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-[#2095D3] bg-[#F0F8FD] px-6 text-sm font-bold text-[#0B6499] hover:bg-[#2095D3] hover:text-white"
          >
            <UserPlus className="h-4 w-4" />
            <span>{t('auth.register')}</span>
          </button>
        )}
      </div>

      {secondaryAction && (
        <button
          type="button"
          onClick={secondaryAction.onClick}
          className="mt-3 cursor-pointer text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
        >
          {secondaryAction.label}
        </button>
      )}

      <p className="mt-4 text-[11.5px] text-[#94A3B8]">{t('auth.gateNote')}</p>
    </div>
  );
};
