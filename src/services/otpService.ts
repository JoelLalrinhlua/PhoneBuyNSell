import { IS_MOCK_OTP, MOCK_OTP_CODE, SECURITY_RULES } from '../config/security';
import { readJson, writeJson } from '../lib/storage';

/**
 * Phone OTP verification.
 *
 * MOCK PROVIDER: no SMS is sent and the only valid code is 123456.
 * To go live, replace `mockProvider` with a call to your backend
 * (e.g. Twilio Verify / Firebase Phone Auth) — the UI only uses
 * `sendOtp` and `verifyOtp` and does not need to change.
 */

const OTP_STATE_KEY = 'arsouq_otp_state_v1';

interface OtpPhoneState {
  sentAtMs: number[]; // send timestamps (last hour window)
  codeExpiresAtMs: number;
  wrongAttempts: number;
  lockedUntilMs: number;
}

type OtpStateMap = Record<string, OtpPhoneState>;

export interface SendOtpResult {
  ok: boolean;
  error?: string;
  /** Seconds before another code can be requested. */
  retryAfterSec?: number;
}

export interface VerifyOtpResult {
  ok: boolean;
  error?: string;
  attemptsLeft?: number;
  lockedSeconds?: number;
}

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

function readState(): OtpStateMap {
  const parsed = readJson<OtpStateMap>(localStorage, OTP_STATE_KEY, {});
  return parsed && typeof parsed === 'object' ? parsed : {};
}

function writeState(map: OtpStateMap): void {
  writeJson(localStorage, OTP_STATE_KEY, map);
}

function getPhoneState(map: OtpStateMap, phone: string): OtpPhoneState {
  return (
    map[phone] ?? { sentAtMs: [], codeExpiresAtMs: 0, wrongAttempts: 0, lockedUntilMs: 0 }
  );
}

const mockProvider = {
  async deliver(_phoneE164: string): Promise<void> {
    await wait(650);
  },
  async check(_phoneE164: string, code: string): Promise<boolean> {
    await wait(450);
    return code === MOCK_OTP_CODE;
  },
};

export const otpIsMock = IS_MOCK_OTP;

export function getResendCooldownSec(phoneE164: string): number {
  const state = getPhoneState(readState(), phoneE164);
  const last = state.sentAtMs[state.sentAtMs.length - 1] ?? 0;
  const remaining = SECURITY_RULES.otp.resendCooldownSec * 1000 - (Date.now() - last);
  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
}

export async function sendOtp(phoneE164: string): Promise<SendOtpResult> {
  const now = Date.now();
  const map = readState();
  const state = getPhoneState(map, phoneE164);

  if (state.lockedUntilMs > now) {
    const secs = Math.ceil((state.lockedUntilMs - now) / 1000);
    return {
      ok: false,
      error: `Too many wrong codes. Try again in ${Math.ceil(secs / 60)} min.`,
      retryAfterSec: secs,
    };
  }

  const cooldown = getResendCooldownSec(phoneE164);
  if (cooldown > 0) {
    return { ok: false, error: `Please wait ${cooldown}s before requesting a new code.`, retryAfterSec: cooldown };
  }

  const recentSends = state.sentAtMs.filter((t) => now - t < 3_600_000);
  if (recentSends.length >= SECURITY_RULES.otp.maxSendsPerHour) {
    const retryMs = 3_600_000 - (now - recentSends[0]);
    return {
      ok: false,
      error: `Code limit reached for this number. Try again in ${Math.ceil(retryMs / 60_000)} min.`,
      retryAfterSec: Math.ceil(retryMs / 1000),
    };
  }

  await mockProvider.deliver(phoneE164);

  map[phoneE164] = {
    sentAtMs: [...recentSends, now],
    codeExpiresAtMs: now + SECURITY_RULES.otp.codeTtlMs,
    wrongAttempts: 0,
    lockedUntilMs: 0,
  };
  writeState(map);
  return { ok: true, retryAfterSec: SECURITY_RULES.otp.resendCooldownSec };
}

export async function verifyOtp(phoneE164: string, code: string): Promise<VerifyOtpResult> {
  const now = Date.now();
  const map = readState();
  const state = getPhoneState(map, phoneE164);

  if (state.lockedUntilMs > now) {
    const secs = Math.ceil((state.lockedUntilMs - now) / 1000);
    return { ok: false, error: `Too many wrong codes. Try again in ${Math.ceil(secs / 60)} min.`, lockedSeconds: secs };
  }
  if (!state.codeExpiresAtMs) {
    return { ok: false, error: 'Request a code first.' };
  }
  if (state.codeExpiresAtMs < now) {
    return { ok: false, error: 'This code has expired. Request a new one.' };
  }
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: 'Enter the 6-digit code.' };
  }

  const valid = await mockProvider.check(phoneE164, code);
  if (valid) {
    map[phoneE164] = { ...state, codeExpiresAtMs: 0, wrongAttempts: 0, lockedUntilMs: 0 };
    writeState(map);
    return { ok: true };
  }

  const wrongAttempts = state.wrongAttempts + 1;
  const maxWrong = SECURITY_RULES.otp.maxWrongAttempts;
  if (wrongAttempts >= maxWrong) {
    map[phoneE164] = {
      ...state,
      wrongAttempts: 0,
      codeExpiresAtMs: 0,
      lockedUntilMs: now + SECURITY_RULES.otp.lockoutMs,
    };
    writeState(map);
    return {
      ok: false,
      error: `Too many wrong codes. Try again in ${Math.round(SECURITY_RULES.otp.lockoutMs / 60_000)} min.`,
      lockedSeconds: Math.round(SECURITY_RULES.otp.lockoutMs / 1000),
      attemptsLeft: 0,
    };
  }

  map[phoneE164] = { ...state, wrongAttempts };
  writeState(map);
  const attemptsLeft = maxWrong - wrongAttempts;
  return {
    ok: false,
    error: `Wrong code. ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} left.`,
    attemptsLeft,
  };
}
