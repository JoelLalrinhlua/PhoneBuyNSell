import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, User, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import type { CustomerAccount } from '../../types/buyback';
import { WhatsAppIcon } from '../icons/WhatsAppIcon';
import { WhatsAppAuthForm, type WhatsAppAuthStep } from './WhatsAppAuthForm';

export const VerifySheet: React.FC = () => {
  const { authSheetOpen, authSheetContext, closeSignIn, completeSignIn } = useAuth();
  if (!authSheetOpen) return null;

  return (
    <VerifySheetContent
      title={authSheetContext?.title}
      subtitle={authSheetContext?.subtitle}
      onClose={closeSignIn}
      onComplete={completeSignIn}
    />
  );
};

interface VerifySheetContentProps {
  title?: string;
  subtitle?: string;
  onClose: () => void;
  onComplete: (user: CustomerAccount) => void;
}

const VerifySheetContent: React.FC<VerifySheetContentProps> = ({
  title,
  subtitle,
  onClose,
  onComplete,
}) => {
  const { t } = useI18n();
  const [step, setStep] = useState<WhatsAppAuthStep>('phone');
  const [formattedPhone, setFormattedPhone] = useState<string>('');

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const handleStepChange = useCallback(
    (nextStep: WhatsAppAuthStep, nextPhone?: string) => {
      setStep(nextStep);
      if (nextPhone) setFormattedPhone(nextPhone);
    },
    []
  );

  const headerTitle =
    step === 'phone'
      ? title ?? t('auth.whatsappTitle')
      : step === 'otp'
        ? t('auth.otpTitle')
        : t('auth.nameTitle');

  const headerSubtitle =
    step === 'phone'
      ? subtitle ?? t('auth.whatsappSubtitle')
      : step === 'otp'
        ? t('auth.otpSubtitle', { phone: formattedPhone })
        : t('auth.nameSubtitle');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-sheet-title"
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
    >
      <div
        onClick={onClose}
        className="backdrop-fade fixed inset-0 bg-[#090D16]/60 backdrop-blur-[3px]"
      />

      <div className="sheet-enter relative z-10 w-full max-w-md overflow-hidden rounded-t-3xl border border-[#E2E8F0] bg-white shadow-[0_24px_64px_-16px_rgba(9,13,22,0.38)] sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] px-5 pt-5 pb-4 sm:px-6">
          <div className="flex items-start gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                step === 'phone'
                  ? 'bg-[#ECFDF5] text-[#16A34A]'
                  : 'bg-[#F0F8FD] text-[#2095D3]'
              }`}
            >
              {step === 'phone' ? (
                <WhatsAppIcon className="h-5 w-5" />
              ) : step === 'otp' ? (
                <ShieldCheck className="h-5 w-5" />
              ) : (
                <User className="h-5 w-5" />
              )}
            </span>
            <div className="min-w-0">
              <h2
                id="verify-sheet-title"
                className="font-['Plus_Jakarta_Sans'] text-lg font-extrabold tracking-[-0.02em] text-[#0F172A]"
              >
                {headerTitle}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[#64748B] sm:text-[13px]">
                {headerSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
          <WhatsAppAuthForm
            autoFocus
            onComplete={onComplete}
            onStepChange={handleStepChange}
          />
        </div>
      </div>
    </div>
  );
};
