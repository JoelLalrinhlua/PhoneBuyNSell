import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { subscribeToDataChanges } from '../lib/storage';
import {
  endSession,
  getSessionUserId,
  startSession,
  USER_SESSION_KEY,
} from '../services/sessionService';
import { getUserById, recordLogin, USERS_STORAGE_KEY } from '../services/userService';
import type { CustomerAccount } from '../types/buyback';
import { VerifySheet } from '../components/auth/VerifySheet';

export interface AuthSheetOptions {
  title?: string;
  subtitle?: string;
  mode?: 'login' | 'register';
  onSuccess?: (user: CustomerAccount) => void;
}

interface AuthContextValue {
  user: CustomerAccount | null;
  isVerified: boolean;
  isBlocked: boolean;
  authSheetOpen: boolean;
  authSheetContext: { title?: string; subtitle?: string; mode?: 'login' | 'register' } | null;
  openSignIn: (opts?: AuthSheetOptions) => void;
  closeSignIn: () => void;
  requireVerified: (
    onVerified: (user: CustomerAccount) => void,
    opts?: Omit<AuthSheetOptions, 'onSuccess'>
  ) => boolean;
  completeSignIn: (user: CustomerAccount) => void;
  signOut: () => void;
  refreshUser: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadCurrentUser(): CustomerAccount | null {
  const userId = getSessionUserId();
  if (!userId) return null;
  const found = getUserById(userId);
  if (!found) {
    endSession();
    return null;
  }
  return found;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<CustomerAccount | null>(() => loadCurrentUser());
  const [authSheetOpen, setAuthSheetOpen] = useState(false);
  const [authSheetContext, setAuthSheetContext] = useState<{
    title?: string;
    subtitle?: string;
    mode?: 'login' | 'register';
  } | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);

  const pendingCallbackRef = useRef<((user: CustomerAccount) => void) | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToastText(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastText(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const refreshUser = useCallback(() => {
    setUser(loadCurrentUser());
  }, []);

  useEffect(() => {
    return subscribeToDataChanges([USER_SESSION_KEY, USERS_STORAGE_KEY], refreshUser);
  }, [refreshUser]);

  const openSignIn = useCallback((opts?: AuthSheetOptions) => {
    pendingCallbackRef.current = opts?.onSuccess ?? null;
    setAuthSheetContext(
      opts?.title || opts?.subtitle || opts?.mode
        ? { title: opts.title, subtitle: opts.subtitle, mode: opts.mode }
        : null
    );
    setAuthSheetOpen(true);
  }, []);

  const closeSignIn = useCallback(() => {
    pendingCallbackRef.current = null;
    setAuthSheetOpen(false);
  }, []);

  const completeSignIn = useCallback(
    (signedInUser: CustomerAccount) => {
      startSession(signedInUser.id);
      const updated = recordLogin(signedInUser.id) ?? signedInUser;
      setUser(updated);
      setAuthSheetOpen(false);
      setAuthSheetContext(null);
      showToast('Verified');
      const cb = pendingCallbackRef.current;
      pendingCallbackRef.current = null;
      if (cb) {
        cb(updated);
      }
    },
    [showToast]
  );

  const requireVerified = useCallback(
    (
      onVerified: (verifiedUser: CustomerAccount) => void,
      opts?: Omit<AuthSheetOptions, 'onSuccess'>
    ) => {
      if (user && user.phoneVerifiedAt) {
        onVerified(user);
        return true;
      }
      openSignIn({ ...opts, onSuccess: onVerified });
      return false;
    },
    [user, openSignIn]
  );

  const signOut = useCallback(() => {
    endSession();
    pendingCallbackRef.current = null;
    setUser(null);
    setAuthSheetOpen(false);
    showToast('Signed out');
  }, [showToast]);

  const isVerified = Boolean(user && user.phoneVerifiedAt);
  const isBlocked = user?.status === 'blocked';

  return (
    <AuthContext.Provider
      value={{
        user,
        isVerified,
        isBlocked,
        authSheetOpen,
        authSheetContext,
        openSignIn,
        closeSignIn,
        requireVerified,
        completeSignIn,
        signOut,
        refreshUser,
      }}
    >
      {children}
      <VerifySheet />
      {toastText && (
        <div
          role="status"
          aria-live="polite"
          className="no-print shadow-ds-dark-panel fixed end-4 bottom-20 z-[60] flex items-center gap-2 rounded-full bg-[#08141E] px-4 py-2 text-xs font-semibold text-white sm:bottom-16"
        >
          <CheckCircle2 className="h-4 w-4 text-[#5CC2F8]" />
          <span>{toastText}</span>
        </div>
      )}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
