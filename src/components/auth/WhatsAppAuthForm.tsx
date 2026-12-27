import React, { useEffect, useId, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, User } from 'lucide-react';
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
      className={`fade-group text-start ${shakeKey > 0 ? 'admin-shake' : ''}`}
    >
      {step === 'phone' && (
        <form onSubmit={handleSendCode} noValidate className={compact ? 'space-y-3' : 'space-y-4'}>
          <div>
            <label
              htmlFor={phoneInputId}
              className="block text-xs font-semibold text-[#0D1E2C]"
            >
              {t('auth.whatsappLabel')}
            </label>
            <div
              dir="ltr"
              className={`mt-1.5 flex h-12.5 items-center rounded-xl border bg-white px-3.5 transition-colors ${
                errorMsg
                  ? 'border-[#DC2626] ring-2 ring-[#DC2626]/15'
                  : 'border-[#C5D5E0] focus-within:border-[#2095D3]'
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
                className="w-full min-w-0 rounded-md bg-transparent px-3 py-1 font-mono text-base font-semibold text-[#0D1E2C] placeholder:font-medium placeholder:text-[#7E97AA] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2095D3]"
              />
              {normalizedPreview && (
                <CheckCircle2
                  aria-hidden="true"
                  className="h-4.5 w-4.5 shrink-0 text-[#16A34A]"
                />
              )}
            </div>
            <p className="mt-1.5 text-xs font-medium text-[#567185]">{t('auth.whatsappHint')}</p>
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
              <span>
                <strong className="font-bold">Action needed:</strong> {errorMsg}
              </span>
            </p>
          )}

          <button
            type="submit"
            disabled={busy || rawPhone.trim().length === 0}
            className="btn-press shadow-ds-btn-ink flex h-12 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#08141E] px-6 text-sm font-bold text-white hover:bg-[#2095D3] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                <span>{t('auth.sending')}</span>
              </>
            ) : (
              <>
                <span>{t('auth.continue')}</span>
                <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" />
              </>
            )}
          </button>

          <p className="text-center text-xs font-medium text-[#567185]">
            {t('auth.noEmailNote')}
          </p>
        </form>
      )}

      {step === 'otp' && (
        <div className="space-y-4">
          {otpIsMock && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#B5DDF4] bg-[#EFF8FD] px-3.5 py-2 text-xs font-medium text-[#0F5C88]">
              <span>
                {t('auth.testMode')}{' '}
                <strong className="text-highlight ms-1 font-mono font-bold tracking-widest">
                  {MOCK_OTP_CODE}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setOtpCode(MOCK_OTP_CODE);
                  void handleVerifyCode(MOCK_OTP_CODE);
                }}
                disabled={busy}
                className="btn-press cursor-pointer whitespace-nowrap rounded-full bg-white px-3 py-1 text-xs font-bold text-[#0F5C88] ring-1 ring-[#B5DDF4] hover:bg-[#2095D3] hover:text-white disabled:opacity-50"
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
              className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
              <span>
                <strong className="font-bold">Action needed:</strong> {errorMsg}
              </span>
            </p>
          )}

          <button
            type="button"
            disabled={busy || otpCode.length !== 6}
            onClick={() => void handleVerifyCode()}
            className="btn-press shadow-ds-btn-brand flex h-12 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#2095D3] px-6 text-sm font-bold text-white hover:bg-[#187BB2] disabled:cursor-not-allowed disabled:opacity-45"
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
              className="cursor-pointer whitespace-nowrap font-semibold text-[#567185] hover:text-[#0D1E2C]"
            >
              {t('auth.editNumber')}
            </button>

            <button
              type="button"
              disabled={busy || cooldownSec > 0}
              onClick={() => void handleResend()}
              className="cursor-pointer whitespace-nowrap font-semibold text-[#2095D3] hover:text-[#187BB2] disabled:cursor-not-allowed disabled:text-[#7E97AA]"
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
              className="block text-xs font-semibold text-[#0D1E2C]"
            >
              {t('auth.fullNameLabel')}
            </label>
            <div className="relative mt-1.5">
              <User className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#7E97AA]" />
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
                className="h-12 w-full rounded-xl border border-[#C5D5E0] bg-white ps-10 pe-3.5 text-base font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3] sm:text-sm"
              />
            </div>
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
              <span>
                <strong className="font-bold">Action needed:</strong> {errorMsg}
              </span>
            </p>
          )}

          <button
            type="submit"
            className="btn-press shadow-ds-btn-ink flex h-12 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#08141E] px-6 text-sm font-bold text-white hover:bg-[#2095D3]"
          >
            <span>{t('auth.finishContinue')}</span>
            <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" />
          </button>
        </form>
      )}
    </div>
  );
};
