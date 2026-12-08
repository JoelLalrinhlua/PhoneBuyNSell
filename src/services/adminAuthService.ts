import {
  derivePasswordHashHex,
  generateRandomSaltHex,
  timingSafeEqualHex,
} from '../lib/adminCrypto';

export const DEFAULT_PBKDF2_ITERATIONS = 50000;

const DEFAULT_CREDENTIAL_SALT = 'arsouq-vault-v1-salt-9x4k';
const DEFAULT_CREDENTIAL_HASH =
  '0e4952d8576817397ec2911563a5dbb48f0b06045b45212b6956bc1b648fea8b';

const LOCAL_CRED_KEY = 'arsouq_admin_cred_v1';
const SESSION_KEY = 'arsouq_admin_session_v1';
const LOCKOUT_KEY = 'arsouq_admin_lockout_v1';
const IDLE_MINS_KEY = 'arsouq_admin_idle_mins_v1';

export type CredentialSource = 'custom_local' | 'env_config' | 'default';
export type IdleTimeoutMinutes = 15 | 30 | 60;

interface StoredCredential {
  salt: string;
  hash: string;
  updatedAtIso: string;
}

interface StoredSession {
  authenticatedAtIso: string;
  lastActivityAtMs: number;
}

interface StoredLockout {
  failedAttempts: number;
  lockedUntilMs: number;
}

function normalizeRoutePath(rawRoute: string | undefined): string {
  const trimmed = (rawRoute ?? '').trim();
  if (!trimmed) return '/ops-console-9x4k';
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const withoutTrailing = withLeading.replace(/\/+$/, '');
  return withoutTrailing || '/ops-console-9x4k';
}

export const ADMIN_ROUTE_PATH = normalizeRoutePath(import.meta.env.VITE_ADMIN_ROUTE);

function resolveActiveCredential(): {
  salt: string;
  hash: string;
  source: CredentialSource;
} {
  try {
    const raw = localStorage.getItem(LOCAL_CRED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredCredential>;
      if (parsed.salt && parsed.hash) {
        return { salt: parsed.salt, hash: parsed.hash, source: 'custom_local' };
      }
    }
  } catch {
    // Ignore storage read failure
  }

  const envSalt = (import.meta.env.VITE_ADMIN_PASSWORD_SALT ?? '').trim();
  const envHash = (import.meta.env.VITE_ADMIN_PASSWORD_HASH ?? '').trim();
  if (envSalt && envHash) {
    return { salt: envSalt, hash: envHash, source: 'env_config' };
  }

  return {
    salt: DEFAULT_CREDENTIAL_SALT,
    hash: DEFAULT_CREDENTIAL_HASH,
    source: 'default',
  };
}

function readLockoutRecord(): StoredLockout {
  try {
    const raw = localStorage.getItem(LOCKOUT_KEY);
    if (!raw) return { failedAttempts: 0, lockedUntilMs: 0 };
    const parsed = JSON.parse(raw) as Partial<StoredLockout>;
    return {
      failedAttempts: typeof parsed.failedAttempts === 'number' ? parsed.failedAttempts : 0,
      lockedUntilMs: typeof parsed.lockedUntilMs === 'number' ? parsed.lockedUntilMs : 0,
    };
  } catch {
    return { failedAttempts: 0, lockedUntilMs: 0 };
  }
}

function writeLockoutRecord(record: StoredLockout): void {
  try {
    localStorage.setItem(LOCKOUT_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage error
  }
}

export function getLockoutState(): {
  isLocked: boolean;
  remainingSeconds: number;
  failedAttempts: number;
} {
  const record = readLockoutRecord();
  const now = Date.now();
  if (record.lockedUntilMs > now) {
    return {
      isLocked: true,
      remainingSeconds: Math.ceil((record.lockedUntilMs - now) / 1000),
      failedAttempts: record.failedAttempts,
    };
  }
  return {
    isLocked: false,
    remainingSeconds: 0,
    failedAttempts: record.failedAttempts,
  };
}

export function getIdleTimeoutMinutes(): IdleTimeoutMinutes {
  try {
    const raw = localStorage.getItem(IDLE_MINS_KEY);
    const num = Number(raw);
    if (num === 15 || num === 30 || num === 60) return num;
  } catch {
    // Ignore
  }
  return 30;
}

export function setIdleTimeoutMinutes(mins: IdleTimeoutMinutes): void {
  try {
    localStorage.setItem(IDLE_MINS_KEY, String(mins));
  } catch {
    // Ignore
  }
}

function writeSession(): void {
  const now = Date.now();
  const payload: StoredSession = {
    authenticatedAtIso: new Date(now).toISOString(),
    lastActivityAtMs: now,
  };
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload));
  } catch {
    // Ignore
  }
}

export function isAdminSessionValid(): boolean {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (typeof parsed.lastActivityAtMs !== 'number') {
      sessionStorage.removeItem(SESSION_KEY);
      return false;
    }
    const maxIdleMs = getIdleTimeoutMinutes() * 60_000;
    if (Date.now() - parsed.lastActivityAtMs >= maxIdleMs) {
      sessionStorage.removeItem(SESSION_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function touchAdminSession(): void {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (!parsed.authenticatedAtIso) return;
    const updated: StoredSession = {
      authenticatedAtIso: parsed.authenticatedAtIso,
      lastActivityAtMs: Date.now(),
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
}

export function lockAdminSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
}

export function getSessionInfo(): {
  authenticatedAtIso: string;
  idleMinutes: IdleTimeoutMinutes;
  credentialSource: CredentialSource;
} | null {
  if (!isAdminSessionValid()) return null;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (!parsed.authenticatedAtIso) return null;
    return {
      authenticatedAtIso: parsed.authenticatedAtIso,
      idleMinutes: getIdleTimeoutMinutes(),
      credentialSource: resolveActiveCredential().source,
    };
  } catch {
    return null;
  }
}

export async function verifyAdminPassword(password: string): Promise<{
  ok: boolean;
  error?: string;
  remainingAttempts?: number;
  lockedSeconds?: number;
}> {
  const lockState = getLockoutState();
  if (lockState.isLocked) {
    return {
      ok: false,
      error: `Too many failed attempts. Try again in ${lockState.remainingSeconds}s.`,
      lockedSeconds: lockState.remainingSeconds,
      remainingAttempts: 0,
    };
  }

  if (!password) {
    return { ok: false, error: 'Enter the operations password.' };
  }

  const cred = resolveActiveCredential();
  const candidateHash = await derivePasswordHashHex(
    password,
    cred.salt,
    DEFAULT_PBKDF2_ITERATIONS
  );

  if (timingSafeEqualHex(candidateHash, cred.hash)) {
    writeLockoutRecord({ failedAttempts: 0, lockedUntilMs: 0 });
    writeSession();
    return { ok: true };
  }

  const prev = readLockoutRecord();
  const nextAttempts = prev.failedAttempts + 1;
  let lockedUntilMs = 0;
  let lockedSeconds: number | undefined;

  if (nextAttempts >= 10) {
    lockedSeconds = 300;
    lockedUntilMs = Date.now() + 300_000;
  } else if (nextAttempts >= 5 && nextAttempts % 5 === 0) {
    lockedSeconds = 60;
    lockedUntilMs = Date.now() + 60_000;
  }

  writeLockoutRecord({ failedAttempts: nextAttempts, lockedUntilMs });

  if (lockedSeconds) {
    return {
      ok: false,
      error: `Access temporarily locked for ${lockedSeconds}s after repeated failed attempts.`,
      lockedSeconds,
      remainingAttempts: 0,
    };
  }

  const nextThreshold = nextAttempts < 5 ? 5 : 10;
  const remainingAttempts = nextThreshold - nextAttempts;

  return {
    ok: false,
    error: `Incorrect password. ${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} remaining before temporary lockout.`,
    remainingAttempts,
  };
}

export async function rotateAdminPassword(
  currentPassword: string,
  newPassword: string
): Promise<{
  ok: boolean;
  error?: string;
  salt?: string;
  hash?: string;
}> {
  if (newPassword.length < 8) {
    return { ok: false, error: 'New password must be at least 8 characters.' };
  }

  const activeCred = resolveActiveCredential();
  const currentHash = await derivePasswordHashHex(
    currentPassword,
    activeCred.salt,
    DEFAULT_PBKDF2_ITERATIONS
  );

  if (!timingSafeEqualHex(currentHash, activeCred.hash)) {
    return { ok: false, error: 'Current password is incorrect.' };
  }

  const newSalt = generateRandomSaltHex(16);
  const newHash = await derivePasswordHashHex(
    newPassword,
    newSalt,
    DEFAULT_PBKDF2_ITERATIONS
  );

  const payload: StoredCredential = {
    salt: newSalt,
    hash: newHash,
    updatedAtIso: new Date().toISOString(),
  };

  try {
    localStorage.setItem(LOCAL_CRED_KEY, JSON.stringify(payload));
  } catch {
    return { ok: false, error: 'Unable to persist credential in browser storage.' };
  }

  return { ok: true, salt: newSalt, hash: newHash };
}

export function resetToDefaultCredential(): void {
  try {
    localStorage.removeItem(LOCAL_CRED_KEY);
  } catch {
    // Ignore
  }
}
