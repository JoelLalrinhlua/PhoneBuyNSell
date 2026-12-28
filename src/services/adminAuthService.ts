import {
  derivePasswordHashHex,
  generateRandomSaltHex,
  timingSafeEqualHex,
} from '../lib/adminCrypto';
import { randomId, readJson, writeJson } from '../lib/storage';

export const DEFAULT_PBKDF2_ITERATIONS = 50000;

const DEFAULT_CREDENTIAL_SALT = 'arsouq-vault-v1-salt-9x4k';
const DEFAULT_CREDENTIAL_HASH =
  '0e4952d8576817397ec2911563a5dbb48f0b06045b45212b6956bc1b648fea8b';

const LOCAL_CRED_KEY = 'arsouq_admin_cred_v1';
const SESSION_KEY = 'arsouq_admin_session_v1';
const LOCKOUT_KEY = 'arsouq_admin_lockout_v1';
const IDLE_MINS_KEY = 'arsouq_admin_idle_mins_v1';

export const ADMIN_LOGIN_LOGS_STORAGE_KEY = 'arsouq_admin_login_logs_v1';
const MAX_LOGIN_LOG_ENTRIES = 500;
const PENDING_VERIFICATION_TTL_MS = 10 * 60_000;

export type CredentialSource = 'custom_local' | 'env_config' | 'default';
export type IdleTimeoutMinutes = 15 | 30 | 60;
export type AdminLogoutReason = 'manual' | 'idle_timeout';

export interface AdminLoginLogEntry {
  id: string;
  adminName: string;
  loggedInAtIso: string;
  loggedOutAtIso?: string;
  logoutReason?: AdminLogoutReason;
  credentialSource: CredentialSource;
}

interface StoredCredential {
  salt: string;
  hash: string;
  updatedAtIso: string;
}

interface StoredSession {
  sessionId: string;
  adminName: string;
  authenticatedAtIso: string;
  lastActivityAtMs: number;
}

interface StoredLockout {
  failedAttempts: number;
  lockedUntilMs: number;
}

let pendingPasswordVerifiedAtMs: number | null = null;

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

function isValidCredentialSource(value: unknown): value is CredentialSource {
  return value === 'custom_local' || value === 'env_config' || value === 'default';
}

function isValidLogoutReason(value: unknown): value is AdminLogoutReason {
  return value === 'manual' || value === 'idle_timeout';
}

function isValidLoginLogEntry(value: unknown): value is AdminLoginLogEntry {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.trim().length > 0 &&
    typeof candidate.adminName === 'string' &&
    candidate.adminName.trim().length > 0 &&
    typeof candidate.loggedInAtIso === 'string' &&
    candidate.loggedInAtIso.trim().length > 0
  );
}

export function listAdminLoginLogs(): AdminLoginLogEntry[] {
  const stored = readJson<unknown>(localStorage, ADMIN_LOGIN_LOGS_STORAGE_KEY, []);
  if (!Array.isArray(stored)) return [];
  return stored
    .filter(isValidLoginLogEntry)
    .map((entry) => ({
      id: entry.id,
      adminName: entry.adminName.trim(),
      loggedInAtIso: entry.loggedInAtIso,
      loggedOutAtIso:
        typeof entry.loggedOutAtIso === 'string' && entry.loggedOutAtIso.trim().length > 0
          ? entry.loggedOutAtIso
          : undefined,
      logoutReason: isValidLogoutReason(entry.logoutReason) ? entry.logoutReason : undefined,
      credentialSource: isValidCredentialSource(entry.credentialSource)
        ? entry.credentialSource
        : 'default',
    }))
    .sort((a, b) => new Date(b.loggedInAtIso).getTime() - new Date(a.loggedInAtIso).getTime());
}

function recordAdminLoginLog(entry: AdminLoginLogEntry): void {
  const current = listAdminLoginLogs();
  const next = [entry, ...current].slice(0, MAX_LOGIN_LOG_ENTRIES);
  writeJson(localStorage, ADMIN_LOGIN_LOGS_STORAGE_KEY, next);
}

function markLoginLogEnded(
  sessionId: string | undefined,
  endedAtIso: string,
  reason: AdminLogoutReason
): void {
  if (!sessionId) return;
  const current = listAdminLoginLogs();
  let changed = false;
  const next = current.map((entry) => {
    if (entry.id !== sessionId || entry.loggedOutAtIso) return entry;
    changed = true;
    return {
      ...entry,
      loggedOutAtIso: endedAtIso,
      logoutReason: reason,
    };
  });
  if (changed) {
    writeJson(localStorage, ADMIN_LOGIN_LOGS_STORAGE_KEY, next);
  }
}

export function clearAdminLoginLogs(): void {
  writeJson(localStorage, ADMIN_LOGIN_LOGS_STORAGE_KEY, []);
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function formatLogDuration(startIso: string, endIso?: string): string {
  if (!endIso) return '';
  const startMs = new Date(startIso).getTime();
  const endMs = new Date(endIso).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return '';
  const totalMins = Math.floor((endMs - startMs) / 60_000);
  if (totalMins < 1) return '<1m';
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours === 0) return `${mins}m`;
  return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
}

function formatLocalTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-AE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatCredentialSourceLabel(source: CredentialSource): string {
  if (source === 'custom_local') return 'Custom local';
  if (source === 'env_config') return 'Environment (.env)';
  return 'Default vault';
}

export function exportAdminLoginLogsToCsv(
  logs: AdminLoginLogEntry[],
  activeSessionId?: string | null
): string {
  const headers = [
    'Admin Name',
    'Logged In (Local)',
    'Logged In (ISO)',
    'Session Status',
    'Logged Out (Local)',
    'Duration',
    'Credential Source',
  ];

  const rows = logs.map((entry) => {
    const isActive = Boolean(activeSessionId && entry.id === activeSessionId && !entry.loggedOutAtIso);
    const status = isActive
      ? 'Active'
      : entry.logoutReason === 'idle_timeout'
        ? 'Idle timeout'
        : entry.logoutReason === 'manual'
          ? 'Locked'
          : 'Session ended';

    return [
      entry.adminName,
      formatLocalTimestamp(entry.loggedInAtIso),
      entry.loggedInAtIso,
      status,
      entry.loggedOutAtIso ? formatLocalTimestamp(entry.loggedOutAtIso) : '',
      formatLogDuration(entry.loggedInAtIso, entry.loggedOutAtIso),
      formatCredentialSourceLabel(entry.credentialSource),
    ];
  });

  const csvLines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${csvLines.join('\r\n')}`;
}

function writeSession(sessionId: string, adminName: string, nowMs: number): void {
  const payload: StoredSession = {
    sessionId,
    adminName,
    authenticatedAtIso: new Date(nowMs).toISOString(),
    lastActivityAtMs: nowMs,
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
    if (
      typeof parsed.lastActivityAtMs !== 'number' ||
      typeof parsed.authenticatedAtIso !== 'string' ||
      typeof parsed.adminName !== 'string' ||
      parsed.adminName.trim().length === 0
    ) {
      sessionStorage.removeItem(SESSION_KEY);
      return false;
    }
    const maxIdleMs = getIdleTimeoutMinutes() * 60_000;
    if (Date.now() - parsed.lastActivityAtMs >= maxIdleMs) {
      markLoginLogEnded(
        parsed.sessionId,
        new Date(parsed.lastActivityAtMs + maxIdleMs).toISOString(),
        'idle_timeout'
      );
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
    if (!parsed.authenticatedAtIso || !parsed.adminName || !parsed.sessionId) return;
    const updated: StoredSession = {
      sessionId: parsed.sessionId,
      adminName: parsed.adminName,
      authenticatedAtIso: parsed.authenticatedAtIso,
      lastActivityAtMs: Date.now(),
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
}

export function lockAdminSession(reason: AdminLogoutReason = 'manual'): void {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredSession>;
      if (parsed.sessionId) {
        markLoginLogEnded(parsed.sessionId, new Date().toISOString(), reason);
      }
    }
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
  pendingPasswordVerifiedAtMs = null;
}

export function getSessionInfo(): {
  sessionId: string;
  adminName: string;
  authenticatedAtIso: string;
  idleMinutes: IdleTimeoutMinutes;
  credentialSource: CredentialSource;
} | null {
  if (!isAdminSessionValid()) return null;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (!parsed.authenticatedAtIso || !parsed.adminName || !parsed.sessionId) return null;
    return {
      sessionId: parsed.sessionId,
      adminName: parsed.adminName,
      authenticatedAtIso: parsed.authenticatedAtIso,
      idleMinutes: getIdleTimeoutMinutes(),
      credentialSource: resolveActiveCredential().source,
    };
  } catch {
    return null;
  }
}

export function clearPendingAdminVerification(): void {
  pendingPasswordVerifiedAtMs = null;
}

export function completeAdminSignIn(rawName: string): {
  ok: boolean;
  error?: string;
  expired?: boolean;
  logEntry?: AdminLoginLogEntry;
} {
  const trimmedName = rawName.trim().slice(0, 80);
  if (!trimmedName) {
    return { ok: false, error: 'Please enter your name to continue.' };
  }

  if (
    pendingPasswordVerifiedAtMs === null ||
    Date.now() - pendingPasswordVerifiedAtMs > PENDING_VERIFICATION_TTL_MS
  ) {
    pendingPasswordVerifiedAtMs = null;
    return {
      ok: false,
      expired: true,
      error: 'Password verification expired. Please enter the password again.',
    };
  }

  const sessionId = randomId('alog_');
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const credentialSource = resolveActiveCredential().source;

  writeSession(sessionId, trimmedName, nowMs);

  const logEntry: AdminLoginLogEntry = {
    id: sessionId,
    adminName: trimmedName,
    loggedInAtIso: nowIso,
    credentialSource,
  };
  recordAdminLoginLog(logEntry);
  pendingPasswordVerifiedAtMs = null;

  return { ok: true, logEntry };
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
    pendingPasswordVerifiedAtMs = Date.now();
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
