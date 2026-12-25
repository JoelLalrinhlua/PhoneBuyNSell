import { SECURITY_RULES } from '../config/security';
import { readJson, removeKey, writeJson } from '../lib/storage';

export const USER_SESSION_KEY = 'arsouq_user_session_v1';

interface CustomerSession {
  userId: string;
  startedAtIso: string;
  expiresAtMs: number;
}

export function getSessionUserId(): string | null {
  const session = readJson<CustomerSession | null>(localStorage, USER_SESSION_KEY, null);
  if (!session || typeof session.userId !== 'string') return null;
  if (typeof session.expiresAtMs !== 'number' || session.expiresAtMs < Date.now()) {
    removeKey(localStorage, USER_SESSION_KEY);
    return null;
  }
  return session.userId;
}

export function startSession(userId: string): void {
  const now = Date.now();
  const session: CustomerSession = {
    userId,
    startedAtIso: new Date(now).toISOString(),
    expiresAtMs: now + SECURITY_RULES.session.ttlMs,
  };
  writeJson(localStorage, USER_SESSION_KEY, session);
}

export function endSession(): void {
  removeKey(localStorage, USER_SESSION_KEY);
}

export function getSessionStartedAt(): string | null {
  const session = readJson<CustomerSession | null>(localStorage, USER_SESSION_KEY, null);
  return session?.startedAtIso ?? null;
}
