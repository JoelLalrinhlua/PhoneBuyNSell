import { isAdminSessionValid } from './adminAuthService';
import { endSession, getSessionUserId } from './sessionService';
import { getUserById } from './userService';
import type { CustomerAccount } from '../types/buyback';

export class AuthRequiredError extends Error {
  constructor(message = 'Please log in or create an account to continue.') {
    super(message);
    this.name = 'AuthRequiredError';
  }
}

export class AccountBlockedError extends Error {
  constructor(message = 'Your account is currently restricted. Please contact support.') {
    super(message);
    this.name = 'AccountBlockedError';
  }
}

export class AdminAuthRequiredError extends Error {
  constructor(message = 'Administrator authentication required.') {
    super(message);
    this.name = 'AdminAuthRequiredError';
  }
}

/**
 * Returns the currently verified customer account, or null if not logged in.
 */
export function getAuthenticatedCustomer(): CustomerAccount | null {
  const userId = getSessionUserId();
  if (!userId) return null;
  const user = getUserById(userId);
  if (!user) {
    endSession();
    return null;
  }
  if (!user.phoneVerifiedAt) return null;
  return user;
}

/**
 * Service-layer guard enforcing that a verified, active customer account
 * is signed in before reading catalogue data, calculating prices, or
 * creating/updating inquiries.
 */
export function assertCustomerSession(): CustomerAccount {
  const user = getAuthenticatedCustomer();
  if (!user) {
    throw new AuthRequiredError();
  }
  if (user.status === 'blocked') {
    throw new AccountBlockedError();
  }
  return user;
}

/**
 * Service-layer guard enforcing that an admin session is active before
 * modifying catalogue entries, pricing rules, or inquiry statuses.
 */
export function assertAdminSession(): void {
  if (!isAdminSessionValid()) {
    throw new AdminAuthRequiredError();
  }
}
