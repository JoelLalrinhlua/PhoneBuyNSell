import React, { useCallback, useState } from 'react';
import { ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import type { CustomerAccount } from '../../types/buyback';
import { WhatsAppIcon } from '../icons/WhatsAppIcon';
import { WhatsAppAuthForm, type WhatsAppAuthStep } from './WhatsAppAuthForm';

interface SignInPromptCardProps {
  title?: string;
  description?: string;
  selectionLabel?: string;
  showSteps?: boolean;
  autoFocus?: boolean;
  onAuthenticated?: (user: CustomerAccount) => void;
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
  autoFocus = false,
  onAuthenticated,
  secondaryAction,
}) => {
  const { completeSignIn } = useAuth();
  const { t } = useI18n();
  const [step, setStep] = useState<WhatsAppAuthStep>('phone');
  const [formattedPhone, setFormattedPhone] = useState<string>('');

  const handleStepChange = useCallback(
    (nextStep: WhatsAppAuthStep, nextPhone?: string) => {
      setStep(nextStep);
      if (nextPhone) setFormattedPhone(nextPhone);
    },
    []
  );

  const handleComplete = useCallback(
    (user: CustomerAccount) => {
      completeSignIn(user);
      onAuthenticated?.(user);
    },
    [completeSignIn, onAuthenticated]
  );

  const resolvedTitle =
    step === 'phone'
      ? title ?? t('home.gateTitle')
      : step === 'otp'
        ? t('auth.otpTitle')
        : t('auth.nameTitle');

  const resolvedDesc =
    step === 'phone'
      ? description ?? t('home.gateDesc')
      : step === 'otp'
        ? t('auth.otpSubtitle', { phone: formattedPhone })
        : t('auth.nameSubtitle');

  return (
    <div className="step-slide-forward mx-auto w-full max-w-lg rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-[0_18px_48px_-16px_rgba(15,23,42,0.1)] sm:p-8">
      <div className="text-center">
        <span
          className={`mx-auto flex h-13 w-13 items-center justify-center rounded-2xl ${
            step === 'phone'
              ? 'bg-[#ECFDF5] text-[#16A34A]'
              : 'bg-[#F0F8FD] text-[#2095D3]'
          }`}
        >
          {step === 'phone' ? (
            <WhatsAppIcon className="h-6.5 w-6.5" />
          ) : step === 'otp' ? (
            <ShieldCheck className="h-6 w-6" />
          ) : (
            <User className="h-6 w-6" />
          )}
        </span>

        {selectionLabel && (
          <p className="mt-4 inline-flex items-center rounded-full border border-[#BAE0F5] bg-[#F0F8FD] px-3 py-1 text-xs font-semibold text-[#0B6499]">
            {t('auth.continueTo')}: {selectionLabel}
          </p>
        )}

        <h2 className="mt-3.5 font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#0F172A] sm:text-2xl">
          {resolvedTitle}
        </h2>

        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[#64748B]">
          {resolvedDesc}
        </p>
      </div>

      {showSteps && step === 'phone' && (
        <div className="mx-auto mt-5 grid grid-cols-3 gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center">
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

      <div className="mt-6">
        <WhatsAppAuthForm
          autoFocus={autoFocus}
          onComplete={handleComplete}
          onStepChange={handleStepChange}
          compact
        />
      </div>

      {secondaryAction && (
        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={secondaryAction.onClick}
            className="cursor-pointer text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
          >
            {secondaryAction.label}
          </button>
        </div>
      )}
    </div>
  );
};
