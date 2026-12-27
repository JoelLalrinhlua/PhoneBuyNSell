/**
 * WhatsApp & UAE mobile number helpers.
 * Accepted inputs:
 *  - Local UAE: 050 123 4567 · 50 123 4567 · 059 123 4567
 *  - Full UAE: +971 50 123 4567 · 00971501234567 · 971501234567
 *  - International WhatsApp: +44 7700 900123 · 00447700900123 · +919876543210
 * Stored format (E.164): +971501234567 (preserves compatibility with existing accounts)
 */

const UAE_LOCAL_MOBILE = /^5\d{8}$/;
const INTL_E164 = /^\+[1-9]\d{7,14}$/;

export function normalizeWhatsAppNumber(raw: string): string | null {
  const cleaned = raw.trim().replace(/[^\d+]/g, '');
  if (!cleaned) return null;

  // Reject misplaced '+' characters after index 0
  if (cleaned.slice(1).includes('+')) return null;

  let candidate = cleaned;
  if (candidate.startsWith('00')) {
    candidate = `+${candidate.slice(2)}`;
  }

  if (candidate.startsWith('+971')) {
    let local = candidate.slice(4);
    if (local.startsWith('0')) local = local.slice(1);
    return UAE_LOCAL_MOBILE.test(local) ? `+971${local}` : null;
  }

  if (candidate.startsWith('+')) {
    return INTL_E164.test(candidate) ? candidate : null;
  }

  // No leading '+'
  if (/^9715\d{8}$/.test(candidate)) {
    return `+${candidate}`;
  }
  if (/^05\d{8}$/.test(candidate)) {
    return `+971${candidate.slice(1)}`;
  }
  if (UAE_LOCAL_MOBILE.test(candidate)) {
    return `+971${candidate}`;
  }
  if (/^[1-9]\d{9,14}$/.test(candidate)) {
    return `+${candidate}`;
  }

  return null;
}

export function normalizeUaeMobile(raw: string): string | null {
  return normalizeWhatsAppNumber(raw);
}

export function isValidUaeMobile(raw: string): boolean {
  return normalizeWhatsAppNumber(raw) !== null;
}

/** Gentle sanitizer while typing: keeps optional leading '+', digits, spaces, hyphens (max 20 chars). */
export function sanitizeWhatsAppInput(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '+' && out.length === 0) {
      out += ch;
    } else if (/[\d\s-]/.test(ch)) {
      out += ch;
    }
    if (out.length >= 20) break;
  }
  return out;
}

/** +971501234567 -> 050 123 4567; international E.164 stays as-is. */
export function toEditableWhatsAppNumber(e164: string): string {
  const m = /^\+971(\d{2})(\d{3})(\d{4})$/.exec(e164);
  if (m) return `0${m[1]} ${m[2]} ${m[3]}`;
  return e164;
}

/** +971501234567 -> +971 50 123 4567; international E.164 returns cleanly as-is. */
export function formatUaeMobile(e164: string): string {
  const m = /^\+971(\d{2})(\d{3})(\d{4})$/.exec(e164);
  if (m) return `+971 ${m[1]} ${m[2]} ${m[3]}`;
  return e164;
}

/** +971501234567 -> +971 50 ••• 4567; international E.164 masks middle digits. */
export function maskUaeMobile(e164: string): string {
  const m = /^\+971(\d{2})(\d{3})(\d{4})$/.exec(e164);
  if (m) return `+971 ${m[1]} ••• ${m[3]}`;
  if (e164.length >= 8) {
    return `${e164.slice(0, 4)} ••• ${e164.slice(-4)}`;
  }
  return e164;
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
