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
    <div className="step-slide-forward fade-group shadow-ds-elevated mx-auto w-full max-w-lg rounded-3xl border border-[#DCE7EE] bg-white p-6 sm:p-8">
      <div className="text-center">
        <span
          className={`mx-auto flex h-13 w-13 items-center justify-center rounded-2xl ${
            step === 'phone'
              ? 'bg-[#ECFDF5] text-[#16A34A]'
              : 'bg-[#EFF8FD] text-[#2095D3]'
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
          <p className="mt-4 inline-flex items-center rounded-full border border-[#B5DDF4] bg-[#EFF8FD] px-3 py-1 text-xs font-semibold text-[#0F5C88]">
            {t('auth.continueTo')}: {selectionLabel}
          </p>
        )}

        <h2 className="mt-3.5 font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#08141E] sm:text-2xl">
          {resolvedTitle}
        </h2>

        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed font-medium text-[#567185]">
          {resolvedDesc}
        </p>
      </div>

      {showSteps && step === 'phone' && (
        <div className="mx-auto mt-5 grid grid-cols-3 gap-2 rounded-2xl border border-[#DCE7EE] bg-[#F4F8FB] p-3 text-center">
          <div>
            <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-[#DCEFFA] font-mono text-xs font-bold text-[#0F5C88]">
              1
            </span>
            <p className="mt-1.5 text-xs font-semibold text-[#0D1E2C]">{t('auth.step1')}</p>
          </div>
          <div>
            <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-[#DCEFFA] font-mono text-xs font-bold text-[#0F5C88]">
              2
            </span>
            <p className="mt-1.5 text-xs font-semibold text-[#0D1E2C]">{t('auth.step2')}</p>
          </div>
          <div>
            <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-[#DCEFFA] font-mono text-xs font-bold text-[#0F5C88]">
              3
            </span>
            <p className="mt-1.5 text-xs font-semibold text-[#0D1E2C]">{t('auth.step3')}</p>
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
            className="cursor-pointer whitespace-nowrap text-xs font-semibold text-[#567185] hover:text-[#0D1E2C]"
          >
            {secondaryAction.label}
          </button>
        </div>
      )}
    </div>
  );
};
