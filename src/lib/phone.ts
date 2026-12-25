/**
 * UAE mobile number helpers.
 * Accepted inputs: 050 123 4567 · 50 123 4567 · +971 50 123 4567 · 00971501234567
 * Stored format (E.164): +971501234567
 */

const UAE_MOBILE_E164 = /^\+9715[024568]\d{7}$/;

export function normalizeUaeMobile(raw: string): string | null {
  let digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  if (digits.startsWith('00971')) digits = digits.slice(5);
  else if (digits.startsWith('971')) digits = digits.slice(3);
  if (digits.startsWith('0')) digits = digits.slice(1);

  const candidate = `+971${digits}`;
  return UAE_MOBILE_E164.test(candidate) ? candidate : null;
}

export function isValidUaeMobile(raw: string): boolean {
  return normalizeUaeMobile(raw) !== null;
}

/** +971501234567 -> +971 50 123 4567 */
export function formatUaeMobile(e164: string): string {
  const m = /^\+971(\d{2})(\d{3})(\d{4})$/.exec(e164);
  if (!m) return e164;
  return `+971 ${m[1]} ${m[2]} ${m[3]}`;
}

/** +971501234567 -> +971 50 ••• 4567 */
export function maskUaeMobile(e164: string): string {
  const m = /^\+971(\d{2})(\d{3})(\d{4})$/.exec(e164);
  if (!m) return e164;
  return `+971 ${m[1]} ••• ${m[3]}`;
}

/** Digits-only local entry formatting while typing: 501234567 -> 50 123 4567 */
export function formatLocalMobileInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9);
  const parts = [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 9)].filter(Boolean);
  return parts.join(' ');
}

/** UAE IBAN: AE + 2 check digits + 19 digits (23 chars). */
export function normalizeIban(raw: string): string | null {
  const cleaned = raw.replace(/\s+/g, '').toUpperCase();
  return /^AE\d{21}$/.test(cleaned) ? cleaned : null;
}

export function maskIban(iban: string): string {
  const cleaned = iban.replace(/\s+/g, '').toUpperCase();
  if (cleaned.length < 8) return cleaned;
  return `${cleaned.slice(0, 4)} •••• •••• •••• ${cleaned.slice(-4)}`;
}
