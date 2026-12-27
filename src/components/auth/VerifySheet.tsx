import React, { useEffect, useState } from 'react';
import { ArrowRight, MapPin, ShieldCheck, Smartphone, X } from 'lucide-react';
import { DEFAULT_DUBAI_AREA, DUBAI_AREAS, type DubaiArea } from '../../data/dubaiAreas';
import { MOCK_OTP_CODE } from '../../config/security';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import {
  formatLocalMobileInput,
  formatUaeMobile,
  normalizeUaeMobile,
} from '../../lib/phone';
import {
  getResendCooldownSec,
  otpIsMock,
  sendOtp,
  verifyOtp,
} from '../../services/otpService';
import { createUser, findUserByPhone } from '../../services/userService';
import { OtpInput } from './OtpInput';

type SheetStep = 'phone' | 'otp' | 'profile';
type AuthMode = 'login' | 'register';

export const VerifySheet: React.FC = () => {
  const { authSheetOpen, authSheetContext, closeSignIn, completeSignIn } = useAuth();
  if (!authSheetOpen) return null;

  return (
    <VerifySheetContent
      key={authSheetContext?.mode ?? 'login'}
      title={authSheetContext?.title}
      subtitle={authSheetContext?.subtitle}
      initialMode={authSheetContext?.mode ?? 'login'}
      onClose={closeSignIn}
      onComplete={completeSignIn}
    />
  );
};

interface VerifySheetContentProps {
  title?: string;
  subtitle?: string;
  initialMode: AuthMode;
  onClose: () => void;
  onComplete: (user: ReturnType<typeof createUser>) => void;
}

const VerifySheetContent: React.FC<VerifySheetContentProps> = ({
  title,
  subtitle,
  initialMode,
  onClose,
  onComplete,
}) => {
  const { t } = useI18n();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [step, setStep] = useState<SheetStep>('phone');
  const [localPhone, setLocalPhone] = useState('');
  const [verifiedPhoneE164, setVerifiedPhoneE164] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [cooldownSec, setCooldownSec] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  // Profile fields (collected upfront on Register or after OTP for new numbers)
  const [fullName, setFullName] = useState('');
  const [area, setArea] = useState<DubaiArea>(DEFAULT_DUBAI_AREA);
  const [email, setEmail] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  const normalizedPhone = normalizeUaeMobile(`+971${localPhone}`);

  const handleSendCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (busy) return;
    setErrorMsg(null);

    if (mode === 'register' && fullName.trim().length < 2) {
      setErrorMsg('Enter your full name to create your account.');
      setShakeKey((k) => k + 1);
      return;
    }

    const e164 = normalizeUaeMobile(`+971${localPhone}`);
    if (!e164) {
      setErrorMsg('Enter a valid UAE mobile number (e.g. 50 123 4567).');
      setShakeKey((k) => k + 1);
      return;
    }

    setBusy(true);
    const result = await sendOtp(e164);
    setBusy(false);

    if (!result.ok) {
      setErrorMsg(result.error ?? 'Could not send code.');
      if (result.retryAfterSec) setCooldownSec(result.retryAfterSec);
      setShakeKey((k) => k + 1);
      return;
    }

    setVerifiedPhoneE164(e164);
    setOtpCode('');
    setCooldownSec(result.retryAfterSec ?? getResendCooldownSec(e164));
    setStep('otp');
  };

  const handleVerifyCode = async (codeArg?: string) => {
    const code = codeArg ?? otpCode;
    if (busy || !verifiedPhoneE164) return;
    setErrorMsg(null);

    if (code.length !== 6) {
      setErrorMsg('Enter the 6-digit verification code.');
      setShakeKey((k) => k + 1);
      return;
    }

    setBusy(true);
    const result = await verifyOtp(verifiedPhoneE164, code);
    setBusy(false);

    if (!result.ok) {
      setErrorMsg(result.error ?? 'Wrong code. Try again.');
      setOtpCode('');
      setShakeKey((k) => k + 1);
      return;
    }

    const existing = findUserByPhone(verifiedPhoneE164);
    if (existing) {
      onComplete(existing);
      return;
    }

    if (mode === 'register' && fullName.trim().length >= 2) {
      const created = createUser({
        phoneE164: verifiedPhoneE164,
        fullName: fullName.trim(),
        area,
        email: email.trim() || undefined,
        verified: true,
      });
      onComplete(created);
      return;
    }

    setStep('profile');
  };

  const handleResend = async () => {
    if (busy || cooldownSec > 0 || !verifiedPhoneE164) return;
    setErrorMsg(null);
    setBusy(true);
    const result = await sendOtp(verifiedPhoneE164);
    setBusy(false);
    if (!result.ok) {
      setErrorMsg(result.error ?? 'Could not resend code.');
      if (result.retryAfterSec) setCooldownSec(result.retryAfterSec);
      return;
    }
    setOtpCode('');
    setCooldownSec(result.retryAfterSec ?? 30);
  };

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (fullName.trim().length < 2) {
      setErrorMsg('Enter your full name.');
      setShakeKey((k) => k + 1);
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Enter a valid email address or leave it blank.');
      setShakeKey((k) => k + 1);
      return;
    }

    const created = createUser({
      phoneE164: verifiedPhoneE164,
      fullName: fullName.trim(),
      area,
      email: email.trim() || undefined,
      verified: true,
    });
    onComplete(created);
  };

  const headerTitle =
    step === 'phone'
      ? title ?? (mode === 'register' ? 'Create your account' : 'Log in to your account')
      : step === 'otp'
        ? 'Enter verification code'
        : 'Complete your profile';

  const headerSubtitle =
    step === 'phone'
      ? subtitle ??
        (mode === 'register'
          ? 'Register with your UAE mobile number to browse phones and request pricing.'
          : 'Sign in with your UAE mobile number to access phone selection and your inquiries.')
      : step === 'otp'
        ? `We sent a 6-digit code to ${formatUaeMobile(verifiedPhoneE164)}.`
        : 'Just two quick details so we can prepare your Dubai inquiry.';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-sheet-title"
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
    >
      <div
        onClick={onClose}
        className="backdrop-fade fixed inset-0 bg-[#090D16]/55 backdrop-blur-[2px]"
      />

      <div
        key={`${step}-${mode}-${shakeKey}`}
        className={`sheet-enter relative z-10 w-full max-w-md overflow-hidden rounded-t-3xl border border-[#E2E8F0] bg-white shadow-[0_24px_64px_-16px_rgba(9,13,22,0.35)] sm:rounded-3xl ${
          shakeKey > 0 ? 'admin-shake' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] px-5 pt-5 pb-4 sm:px-6">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#F0F8FD] text-[#2095D3]">
              {step === 'profile' ? (
                <MapPin className="h-5 w-5" />
              ) : step === 'otp' ? (
                <ShieldCheck className="h-5 w-5" />
              ) : (
                <Smartphone className="h-5 w-5" />
              )}
            </span>
            <div>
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
            aria-label="Close sign in"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
          {step === 'phone' && (
            <form onSubmit={handleSendCode} noValidate className="space-y-4">
              {/* Log in / Create account segmented switch */}
              <div
                role="tablist"
                aria-label="Account mode"
                className="grid grid-cols-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                  }}
                  className={`cursor-pointer rounded-lg py-2 text-xs font-bold transition-colors ${
                    mode === 'login'
                      ? 'bg-white text-[#0F172A] shadow-2xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {t('auth.login')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  onClick={() => {
                    setMode('register');
                    setErrorMsg(null);
                  }}
                  className={`cursor-pointer rounded-lg py-2 text-xs font-bold transition-colors ${
                    mode === 'register'
                      ? 'bg-white text-[#0F172A] shadow-2xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {t('auth.register')}
                </button>
              </div>

              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-register-name"
                    className="block text-xs font-semibold text-[#0F172A]"
                  >
                    Full name
                  </label>
                  <input
                    id="auth-register-name"
                    type="text"
                    autoFocus
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="e.g. Omar Al Hashimi"
                    className="mt-1.5 h-11.5 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-base text-[#0F172A] placeholder:text-slate-400 focus:border-[#2095D3] focus:ring-2 focus:ring-[#2095D3]/20 focus:outline-none sm:text-sm"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-mobile-input"
                  className="block text-xs font-semibold text-[#0F172A]"
                >
                  UAE mobile number
                </label>
                <div dir="ltr" className="mt-1.5 flex h-12 overflow-hidden rounded-xl border border-[#CBD5E1] bg-white transition-colors focus-within:border-[#2095D3] focus-within:ring-2 focus-within:ring-[#2095D3]/20">
                  <span className="flex shrink-0 items-center border-r border-[#E2E8F0] bg-[#F8FAFC] px-3.5 font-mono text-sm font-semibold text-[#0F172A]">
                    +971
                  </span>
                  <input
                    id="auth-mobile-input"
                    type="tel"
                    inputMode="numeric"
                    autoFocus={mode === 'login'}
                    autoComplete="tel-national"
                    value={localPhone}
                    onChange={(e) => {
                      setLocalPhone(formatLocalMobileInput(e.target.value));
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="50 123 4567"
                    className="w-full bg-transparent px-3.5 font-mono text-base font-semibold text-[#0F172A] placeholder:font-normal placeholder:text-slate-400 focus:outline-none sm:text-sm"
                  />
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-register-area"
                    className="block text-xs font-semibold text-[#0F172A]"
                  >
                    Your area in Dubai
                  </label>
                  <select
                    id="auth-register-area"
                    value={area}
                    onChange={(e) => setArea(e.target.value as DubaiArea)}
                    className="mt-1.5 h-11 w-full cursor-pointer rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-base font-medium text-[#0F172A] focus:border-[#2095D3] focus:ring-2 focus:ring-[#2095D3]/20 focus:outline-none sm:text-sm"
                  >
                    {DUBAI_AREAS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
              )}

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
                disabled={busy || !normalizedPhone}
                className="btn-press flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#090D16] px-6 text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(9,13,22,0.28)] hover:bg-[#2095D3] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {busy ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    <span>Sending code...</span>
                  </>
                ) : (
                  <>
                    <span>
                      {mode === 'register'
                        ? t('auth.sendCodeRegister')
                        : t('auth.sendCode')}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <p className="text-center text-[11.5px] text-[#64748B]">
                {t('auth.dubaiOnly')}
              </p>
            </form>
          )}

          {step === 'otp' && (
            <div className="space-y-4">
              {otpIsMock && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#BAE0F5] bg-[#F0F8FD] px-3.5 py-2 text-xs text-[#0B6499]">
                  <span>Test mode: enter</span>
                  <span className="font-mono font-bold tracking-widest">{MOCK_OTP_CODE}</span>
                </div>
              )}

              <OtpInput
                value={otpCode}
                onChange={(next) => {
                  setOtpCode(next);
                  if (errorMsg) setErrorMsg(null);
                }}
                onComplete={(code) => handleVerifyCode(code)}
                disabled={busy}
                hasError={Boolean(errorMsg)}
                autoFocus
              />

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
                onClick={() => handleVerifyCode()}
                className="btn-press flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#2095D3] px-6 text-sm font-bold text-white shadow-[0_10px_22px_-8px_rgba(32,149,211,0.4)] hover:bg-[#187BB2] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {busy ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <span>Verify &amp; continue</span>
                )}
              </button>

              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setOtpCode('');
                    setStep('phone');
                  }}
                  className="cursor-pointer font-semibold text-[#64748B] hover:text-[#0F172A]"
                >
                  Edit number
                </button>

                <button
                  type="button"
                  disabled={busy || cooldownSec > 0}
                  onClick={handleResend}
                  className="cursor-pointer font-semibold text-[#2095D3] hover:text-[#187BB2] disabled:cursor-not-allowed disabled:text-[#94A3B8]"
                >
                  {cooldownSec > 0 ? `Resend in ${cooldownSec}s` : 'Resend code'}
                </button>
              </div>
            </div>
          )}

          {step === 'profile' && (
            <form onSubmit={handleCreateAccount} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="auth-fullname-input"
                  className="block text-xs font-semibold text-[#0F172A]"
                >
                  Full name
                </label>
                <input
                  id="auth-fullname-input"
                  type="text"
                  autoFocus
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="e.g. Omar Al Hashimi"
                  className="mt-1.5 h-11.5 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-base text-[#0F172A] placeholder:text-slate-400 focus:border-[#2095D3] focus:ring-2 focus:ring-[#2095D3]/20 focus:outline-none sm:text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-area-select"
                  className="block text-xs font-semibold text-[#0F172A]"
                >
                  Your area in Dubai
                </label>
                <select
                  id="auth-area-select"
                  value={area}
                  onChange={(e) => setArea(e.target.value as DubaiArea)}
                  className="mt-1.5 h-11.5 w-full cursor-pointer rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-base font-medium text-[#0F172A] focus:border-[#2095D3] focus:ring-2 focus:ring-[#2095D3]/20 focus:outline-none sm:text-sm"
                >
                  {DUBAI_AREAS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="auth-email-input"
                  className="block text-xs font-semibold text-[#0F172A]"
                >
                  Email <span className="font-normal text-[#94A3B8]">(optional)</span>
                </label>
                <input
                  id="auth-email-input"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="you@example.com"
                  className="mt-1.5 h-11.5 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-base text-[#0F172A] placeholder:text-slate-400 focus:border-[#2095D3] focus:ring-2 focus:ring-[#2095D3]/20 focus:outline-none sm:text-sm"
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
                type="submit"
                className="btn-press flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#090D16] px-6 text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(9,13,22,0.28)] hover:bg-[#2095D3]"
              >
                <span>Create account &amp; continue</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
