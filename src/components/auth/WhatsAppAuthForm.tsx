import React, { useEffect, useId, useState } from 'react';
import { ArrowRight, CheckCircle2, User } from 'lucide-react';
import { MOCK_OTP_CODE } from '../../config/security';
import { DEFAULT_DUBAI_AREA } from '../../data/dubaiAreas';
import { useI18n } from '../../context/I18nContext';
import {
  formatUaeMobile,
  normalizeWhatsAppNumber,
  sanitizeWhatsAppInput,
} from '../../lib/phone';
import {
  getResendCooldownSec,
  otpIsMock,
  sendOtp,
  verifyOtp,
} from '../../services/otpService';
import { createUser, findUserByPhone } from '../../services/userService';
import type { CustomerAccount } from '../../types/buyback';
import { WhatsAppIcon } from '../icons/WhatsAppIcon';
import { OtpInput } from './OtpInput';

export type WhatsAppAuthStep = 'phone' | 'otp' | 'name';

interface WhatsAppAuthFormProps {
  autoFocus?: boolean;
  onComplete: (user: CustomerAccount) => void;
  onStepChange?: (step: WhatsAppAuthStep, formattedPhone?: string) => void;
  compact?: boolean;
}

export const WhatsAppAuthForm: React.FC<WhatsAppAuthFormProps> = ({
  autoFocus = false,
  onComplete,
  onStepChange,
  compact = false,
}) => {
  const { t } = useI18n();
  const phoneInputId = useId();
  const nameInputId = useId();

  const [step, setStep] = useState<WhatsAppAuthStep>('phone');
  const [rawPhone, setRawPhone] = useState('');
  const [verifiedPhoneE164, setVerifiedPhoneE164] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [cooldownSec, setCooldownSec] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const normalizedPreview = normalizeWhatsAppNumber(rawPhone);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  const updateStep = (nextStep: WhatsAppAuthStep, formattedPhone?: string) => {
    setStep(nextStep);
    onStepChange?.(nextStep, formattedPhone);
  };

  const triggerError = (message: string) => {
    setErrorMsg(message);
    setShakeKey((k) => k + 1);
  };

  const handleSendCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (busy) return;
    setErrorMsg(null);

    const e164 = normalizeWhatsAppNumber(rawPhone);
    if (!e164) {
      triggerError(t('auth.whatsappInvalid'));
      return;
    }

    setBusy(true);
    const result = await sendOtp(e164);
    setBusy(false);

    if (!result.ok) {
      if (result.retryAfterSec) setCooldownSec(result.retryAfterSec);
      triggerError(result.error ?? t('auth.whatsappInvalid'));
      return;
    }

    setVerifiedPhoneE164(e164);
    setOtpCode('');
    setCooldownSec(result.retryAfterSec ?? getResendCooldownSec(e164));
    updateStep('otp', formatUaeMobile(e164));
  };

  const handleVerifyCode = async (codeArg?: string) => {
    const code = codeArg ?? otpCode;
    if (busy || !verifiedPhoneE164) return;
    setErrorMsg(null);

    if (code.length !== 6) {
      triggerError('Enter the 6-digit verification code.');
      return;
    }

    setBusy(true);
    const result = await verifyOtp(verifiedPhoneE164, code);
    setBusy(false);

    if (!result.ok) {
      setOtpCode('');
      triggerError(result.error ?? 'Wrong code. Try again.');
      return;
    }

    const existing = findUserByPhone(verifiedPhoneE164);
    if (existing) {
      onComplete(existing);
      return;
    }

    updateStep('name', formatUaeMobile(verifiedPhoneE164));
  };

  const handleResend = async () => {
    if (busy || cooldownSec > 0 || !verifiedPhoneE164) return;
    setErrorMsg(null);
    setBusy(true);
    const result = await sendOtp(verifiedPhoneE164);
    setBusy(false);
    if (!result.ok) {
      if (result.retryAfterSec) setCooldownSec(result.retryAfterSec);
      triggerError(result.error ?? 'Could not resend code.');
      return;
    }
    setOtpCode('');
    setCooldownSec(result.retryAfterSec ?? 30);
  };

  const handleFinishName = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmed = fullName.trim();
    if (trimmed.length < 2) {
      triggerError(t('auth.nameInvalid'));
      return;
    }

    const created = createUser({
      phoneE164: verifiedPhoneE164,
      fullName: trimmed,
      area: DEFAULT_DUBAI_AREA,
      verified: true,
    });
    onComplete(created);
  };

  return (
    <div
      key={`${step}-${shakeKey}`}
      className={`text-start ${shakeKey > 0 ? 'admin-shake' : ''}`}
    >
      {step === 'phone' && (
        <form onSubmit={handleSendCode} noValidate className={compact ? 'space-y-3' : 'space-y-4'}>
          <div>
            <label
              htmlFor={phoneInputId}
              className="block text-xs font-semibold text-[#0F172A]"
            >
              {t('auth.whatsappLabel')}
            </label>
            <div
              dir="ltr"
              className={`mt-1.5 flex h-12.5 items-center rounded-xl border bg-white px-3.5 transition-all ${
                errorMsg
                  ? 'border-[#DC2626] ring-2 ring-[#DC2626]/15'
                  : 'border-[#CBD5E1] focus-within:border-[#2095D3] focus-within:ring-2 focus-within:ring-[#2095D3]/20'
              }`}
            >
              <WhatsAppIcon className="h-5 w-5 shrink-0 text-[#25D366]" />
              <input
                id={phoneInputId}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                autoFocus={autoFocus}
                value={rawPhone}
                onChange={(e) => {
                  setRawPhone(sanitizeWhatsAppInput(e.target.value));
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder={t('auth.whatsappPlaceholder')}
                className="w-full min-w-0 bg-transparent px-3 font-mono text-base font-semibold text-[#0F172A] placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
              />
              {normalizedPreview && (
                <CheckCircle2
                  aria-hidden="true"
                  className="h-4.5 w-4.5 shrink-0 text-[#16A34A]"
                />
              )}
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#64748B]">{t('auth.whatsappHint')}</p>
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
            >
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || rawPhone.trim().length === 0}
            className="btn-press flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#090D16] px-6 text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(9,13,22,0.28)] hover:bg-[#2095D3] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                <span>{t('auth.sending')}</span>
              </>
            ) : (
              <>
                <span>{t('auth.continue')}</span>
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </>
            )}
          </button>

          <p className="text-center text-[11.5px] text-[#64748B]">
            {t('auth.noEmailNote')}
          </p>
        </form>
      )}

      {step === 'otp' && (
        <div className="space-y-4">
          {otpIsMock && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#BAE0F5] bg-[#F0F8FD] px-3.5 py-2 text-xs text-[#0B6499]">
              <span>
                {t('auth.testMode')}{' '}
                <strong className="font-mono tracking-widest">{MOCK_OTP_CODE}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setOtpCode(MOCK_OTP_CODE);
                  void handleVerifyCode(MOCK_OTP_CODE);
                }}
                disabled={busy}
                className="cursor-pointer rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#0B6499] shadow-2xs ring-1 ring-[#BAE0F5] transition-colors hover:bg-[#2095D3] hover:text-white disabled:opacity-50"
              >
                {t('auth.fillTestCode')}
              </button>
            </div>
          )}

          <div dir="ltr">
            <OtpInput
              value={otpCode}
              onChange={(next) => {
                setOtpCode(next);
                if (errorMsg) setErrorMsg(null);
              }}
              onComplete={(code) => void handleVerifyCode(code)}
              disabled={busy}
              hasError={Boolean(errorMsg)}
              autoFocus
            />
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
            >
              {errorMsg}
            </p>
          )}

          <button
            type="button"
            disabled={busy || otpCode.length !== 6}
            onClick={() => void handleVerifyCode()}
            className="btn-press flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#2095D3] px-6 text-sm font-bold text-white shadow-[0_10px_22px_-8px_rgba(32,149,211,0.4)] hover:bg-[#187BB2] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                <span>{t('auth.verifying')}</span>
              </>
            ) : (
              <span>{t('auth.verifyContinue')}</span>
            )}
          </button>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setOtpCode('');
                updateStep('phone');
              }}
              className="cursor-pointer font-semibold text-[#64748B] hover:text-[#0F172A]"
            >
              {t('auth.editNumber')}
            </button>

            <button
              type="button"
              disabled={busy || cooldownSec > 0}
              onClick={() => void handleResend()}
              className="cursor-pointer font-semibold text-[#2095D3] hover:text-[#187BB2] disabled:cursor-not-allowed disabled:text-[#94A3B8]"
            >
              {cooldownSec > 0
                ? t('auth.resendIn', { sec: cooldownSec })
                : t('auth.resend')}
            </button>
          </div>
        </div>
      )}

      {step === 'name' && (
        <form onSubmit={handleFinishName} noValidate className="space-y-4">
          <div>
            <label
              htmlFor={nameInputId}
              className="block text-xs font-semibold text-[#0F172A]"
            >
              {t('auth.fullNameLabel')}
            </label>
            <div className="relative mt-1.5">
              <User className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                id={nameInputId}
                type="text"
                autoFocus
                autoComplete="name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder={t('auth.namePlaceholder')}
                className="h-12 w-full rounded-xl border border-[#CBD5E1] bg-white ps-10 pe-3.5 text-base text-[#0F172A] placeholder:text-slate-400 focus:border-[#2095D3] focus:ring-2 focus:ring-[#2095D3]/20 focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
            >
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            className="btn-press flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#090D16] px-6 text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(9,13,22,0.28)] hover:bg-[#2095D3]"
          >
            <span>{t('auth.finishContinue')}</span>
            <ArrowRight className="h-4 w-4 rtl:rotate-180" />
          </button>
        </form>
      )}
    </div>
  );
};
