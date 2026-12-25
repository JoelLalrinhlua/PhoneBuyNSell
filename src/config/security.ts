/**
 * Customer security rules. Tune here; enforced client-side today and
 * server-side once a backend exists (see implementation plan, Phase 7).
 */
export const SECURITY_RULES = {
  otp: {
    codeLength: 6,
    codeTtlMs: 5 * 60_000,
    resendCooldownSec: 30,
    maxSendsPerHour: 3,
    maxWrongAttempts: 5,
    lockoutMs: 15 * 60_000,
  },
  session: {
    /** "Remember me" duration for customer sessions. */
    ttlMs: 30 * 24 * 3_600_000,
  },
  quotes: {
    /** Offers are honoured for this long; old screenshots lose value. */
    validityMs: 48 * 3_600_000,
    /** Admin label only (no limit is enforced): many quotes but no bookings. */
    priceCheckerQuoteThreshold: 10,
  },
} as const;

/**
 * MOCK OTP. Every code is 123456 until a real SMS provider is connected
 * (swap the implementation inside services/otpService.ts only).
 */
export const MOCK_OTP_CODE = '123456';
export const IS_MOCK_OTP = true;
