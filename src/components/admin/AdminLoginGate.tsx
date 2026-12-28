import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  User,
} from 'lucide-react';
import {
  clearPendingAdminVerification,
  completeAdminSignIn,
  getLockoutState,
  verifyAdminPassword,
} from '../../services/adminAuthService';

interface AdminLoginGateProps {
  onAuthenticated: (adminName: string) => void;
}

export const AdminLoginGate: React.FC<AdminLoginGateProps> = ({ onAuthenticated }) => {
  const [step, setStep] = useState<'password' | 'name'>('password');
  const [password, setPassword] = useState('');
  const [adminName, setAdminName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [lockSeconds, setLockSeconds] = useState<number>(() => getLockoutState().remainingSeconds);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (step === 'password') {
      inputRef.current?.focus();
    } else {
      nameInputRef.current?.focus();
    }
  }, [step]);

  useEffect(() => {
    return () => {
      clearPendingAdminVerification();
    };
  }, []);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = window.setInterval(() => {
      const state = getLockoutState();
      setLockSeconds(state.remainingSeconds);
      if (!state.isLocked) {
        setErrorMsg(null);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockSeconds]);

  const handleKeyState = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || lockSeconds > 0) return;

    setSubmitting(true);
    setErrorMsg(null);

    const result = await verifyAdminPassword(password);
    setSubmitting(false);

    if (result.ok) {
      setPassword('');
      setShowPassword(false);
      setCapsLockOn(false);
      setErrorMsg(null);
      setShakeKey(0);
      setStep('name');
      return;
    }

    setShakeKey((k) => k + 1);
    setErrorMsg(result.error ?? 'Authentication failed');
    if (typeof result.lockedSeconds === 'number' && result.lockedSeconds > 0) {
      setLockSeconds(result.lockedSeconds);
    }
    setPassword('');
    inputRef.current?.focus();
  };

  const handleNameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const result = completeAdminSignIn(adminName);
    if (result.ok) {
      const signedInName = result.logEntry?.adminName ?? adminName.trim();
      setAdminName('');
      onAuthenticated(signedInName);
      return;
    }

    setShakeKey((k) => k + 1);
    setErrorMsg(result.error ?? 'Unable to complete sign-in');
    if (result.expired) {
      setStep('password');
      return;
    }
    nameInputRef.current?.focus();
  };

  const handleBackToPassword = () => {
    clearPendingAdminVerification();
    setAdminName('');
    setErrorMsg(null);
    setShakeKey(0);
    setStep('password');
  };

  const isLocked = lockSeconds > 0;

  return (
    <main
      id="main-content"
      className="flex min-h-[100svh] flex-col items-center justify-center bg-[#07121B] px-4 py-10 text-[#F4F8FB]"
    >
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src="/images/arsouq-logo-dark.png"
            alt="arsouq"
            width={120}
            height={56}
            className="h-8 w-auto object-contain"
          />

          <h1 className="mt-6 font-['Plus_Jakarta_Sans'] text-xl font-semibold tracking-[-0.02em] text-[#F4F4F5]">
            Operations Console
          </h1>
          <p className="mt-1 text-xs font-medium text-[#A3BACB]">
            Authorized personnel only
          </p>
        </div>

        {step === 'password' ? (
          <form
            key={`pw-${shakeKey}`}
            onSubmit={handlePasswordSubmit}
            className={`fade-group rounded-2xl border border-white/[0.08] bg-[#0B1A26] p-6 shadow-ds-dark-panel ${
              shakeKey > 0 ? 'admin-shake' : ''
            }`}
          >
            <div>
              <label
                htmlFor="admin-vault-password"
                className="block text-xs font-medium text-[#D1D5DB]"
              >
                Access password
              </label>

              <div className="relative mt-2">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <input
                  ref={inputRef}
                  id="admin-vault-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  disabled={isLocked || submitting}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={handleKeyState}
                  onKeyUp={handleKeyState}
                  autoComplete="current-password"
                  placeholder="Enter password"
                  className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#07121B] pr-10 pl-9 text-sm text-[#F4F8FB] placeholder:text-[#7E97AA] focus:border-[#2095D3] disabled:cursor-not-allowed disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#9CA3AF] transition-colors duration-150 hover:bg-white/[0.06] hover:text-[#F4F4F5]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                  ) : (
                    <Eye className="h-4 w-4" strokeWidth={1.5} />
                  )}
                </button>
              </div>

              {capsLockOn && (
                <p className="mt-2 flex items-center gap-2 text-xs font-medium text-[#F59E0B]">
                  <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                  <span>Caps Lock is active</span>
                </p>
              )}
            </div>

            {(errorMsg || isLocked) && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/12 px-3 py-2 text-xs font-medium text-[#FCA5A5]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]" strokeWidth={1.5} />
                <div className="min-w-0 flex-1">
                  {isLocked ? (
                    <span>
                      <strong className="font-bold text-[#FECACA]">Locked:</strong> Temporary lockout active. Retry in{' '}
                      <span className="font-mono font-semibold text-[#F4F8FB] tabular-nums">
                        {lockSeconds}s
                      </span>
                    </span>
                  ) : (
                    <span>
                      <strong className="font-bold text-[#FECACA]">Sign-in failed:</strong> {errorMsg}
                    </span>
                  )}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isLocked || submitting || password.length === 0}
              className="btn-press mt-5 flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#F4F4F5] px-4 text-sm font-medium text-[#111317] transition-colors duration-150 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#111317]/25 border-t-[#111317]" />
                  <span>Verifying</span>
                </>
              ) : (
                <span>Continue</span>
              )}
            </button>
          </form>
        ) : (
          <form
            key={`name-${shakeKey}`}
            onSubmit={handleNameSubmit}
            className={`step-slide-forward rounded-2xl border border-white/[0.08] bg-[#0B1A26] p-6 shadow-ds-dark-panel ${
              shakeKey > 0 ? 'admin-shake' : ''
            }`}
          >
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6EE7B7]">
                <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>Password verified</span>
              </span>
              <button
                type="button"
                onClick={handleBackToPassword}
                className="cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-[#9CA3AF] transition-colors hover:bg-white/[0.06] hover:text-[#F4F4F5]"
              >
                Back
              </button>
            </div>

            <div>
              <label
                htmlFor="admin-vault-name"
                className="block text-xs font-medium text-[#D1D5DB]"
              >
                Your name
              </label>
              <p className="mt-1 text-xs text-[#7E97AA]">
                Enter any name to log your access and open the dashboard.
              </p>

              <div className="relative mt-2.5">
                <User
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <input
                  ref={nameInputRef}
                  id="admin-vault-name"
                  type="text"
                  value={adminName}
                  onChange={(e) => {
                    setAdminName(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  autoComplete="off"
                  maxLength={80}
                  placeholder="Enter your name"
                  className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#07121B] pr-3 pl-9 text-sm text-[#F4F8FB] placeholder:text-[#7E97AA] focus:border-[#2095D3]"
                />
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/12 px-3 py-2 text-xs font-medium text-[#FCA5A5]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]" strokeWidth={1.5} />
                <span className="min-w-0 flex-1">{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={adminName.trim().length === 0}
              className="btn-press mt-5 flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#F4F4F5] px-4 text-sm font-medium text-[#111317] transition-colors duration-150 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>Access dashboard</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </form>
        )}

        <div className="mt-6 text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#9CA3AF] transition-colors duration-150 hover:text-[#F4F4F5]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            <span>Return to arsouq.com</span>
          </Link>
        </div>
      </div>
    </main>
  );
};
