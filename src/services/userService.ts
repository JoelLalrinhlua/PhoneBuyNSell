import { DEFAULT_COUNTRY, DEFAULT_DUBAI_AREA, isDubaiArea } from '../data/dubaiAreas';
import { normalizeIban } from '../lib/phone';
import { randomId, readJson, writeJson } from '../lib/storage';
import type {
  CustomerAccount,
  CustomerStatus,
  DubaiArea,
  PayoutPreference,
  SavedAddress,
} from '../types/buyback';

export const USERS_STORAGE_KEY = 'arsouq_users_v1';

function normalizeUser(raw: CustomerAccount): CustomerAccount {
  const addresses = Array.isArray(raw.addresses)
    ? raw.addresses.filter((a) => a && isDubaiArea(a.area))
    : [];
  if (addresses.length > 0 && !addresses.some((a) => a.isDefault)) {
    addresses[0] = { ...addresses[0], isDefault: true };
  }
  return {
    ...raw,
    addresses,
    payout: raw.payout?.method === 'bank' ? raw.payout : { method: 'cash' },
    status: raw.status === 'blocked' ? 'blocked' : 'active',
  };
}

export function listUsers(): CustomerAccount[] {
  const parsed = readJson<CustomerAccount[]>(localStorage, USERS_STORAGE_KEY, []);
  return Array.isArray(parsed) ? parsed.map(normalizeUser) : [];
}

function persistUsers(users: CustomerAccount[]): void {
  writeJson(localStorage, USERS_STORAGE_KEY, users);
}

export function getUserById(userId: string): CustomerAccount | null {
  return listUsers().find((u) => u.id === userId) ?? null;
}

export function findUserByPhone(phoneE164: string): CustomerAccount | null {
  return listUsers().find((u) => u.phoneE164 === phoneE164) ?? null;
}

export function getDefaultAddress(user: CustomerAccount): SavedAddress | null {
  return user.addresses.find((a) => a.isDefault) ?? user.addresses[0] ?? null;
}

export interface CreateUserInput {
  phoneE164: string;
  fullName: string;
  area: DubaiArea;
  email?: string;
  verified?: boolean;
  isDemo?: boolean;
  address?: Omit<SavedAddress, 'id' | 'isDefault' | 'area'>;
}

export function createUser(input: CreateUserInput): CustomerAccount {
  const existing = findUserByPhone(input.phoneE164);
  if (existing) return existing;

  const nowIso = new Date().toISOString();
  const area = isDubaiArea(input.area) ? input.area : DEFAULT_DUBAI_AREA;
  const user: CustomerAccount = {
    id: randomId('usr_'),
    phoneE164: input.phoneE164,
    phoneVerifiedAt: input.verified === false ? undefined : nowIso,
    fullName: input.fullName.trim(),
    email: input.email?.trim() || undefined,
    addresses: [
      {
        id: randomId('adr_', 6),
        area,
        building: input.address?.building?.trim() ?? '',
        flat: input.address?.flat?.trim() || undefined,
        street: input.address?.street?.trim() || undefined,
        landmark: input.address?.landmark?.trim() || undefined,
        isDefault: true,
      },
    ],
    payout: { method: 'cash' },
    status: 'active',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    lastLoginIso: input.verified === false ? undefined : nowIso,
    isDemo: input.isDemo || undefined,
  };
  persistUsers([user, ...listUsers()]);
  return user;
}

export type UserProfilePatch = Partial<Pick<CustomerAccount, 'fullName' | 'email' | 'adminNote'>>;

export function updateUser(
  userId: string,
  patch: Partial<Omit<CustomerAccount, 'id' | 'createdAtIso'>>
): CustomerAccount | null {
  const users = listUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) return null;
  const updated = normalizeUser({
    ...users[idx],
    ...patch,
    updatedAtIso: new Date().toISOString(),
  });
  if (typeof updated.email === 'string' && !updated.email.trim()) updated.email = undefined;
  const next = [...users];
  next[idx] = updated;
  persistUsers(next);
  return updated;
}

export function updateProfile(userId: string, patch: UserProfilePatch): CustomerAccount | null {
  return updateUser(userId, {
    ...(patch.fullName !== undefined ? { fullName: patch.fullName.trim() } : {}),
    ...(patch.email !== undefined ? { email: patch.email.trim() || undefined } : {}),
    ...(patch.adminNote !== undefined ? { adminNote: patch.adminNote.trim() || undefined } : {}),
  });
}

export function recordLogin(userId: string): CustomerAccount | null {
  const nowIso = new Date().toISOString();
  const user = getUserById(userId);
  return updateUser(userId, {
    lastLoginIso: nowIso,
    phoneVerifiedAt: user?.phoneVerifiedAt ?? nowIso,
  });
}

/** Phone change must be OTP-verified on the NEW number before calling this. */
export function changeUserPhone(
  userId: string,
  newPhoneE164: string
): { ok: boolean; error?: string; user?: CustomerAccount } {
  const owner = findUserByPhone(newPhoneE164);
  if (owner && owner.id !== userId) {
    return { ok: false, error: 'This number is already linked to another account.' };
  }
  const user = updateUser(userId, {
    phoneE164: newPhoneE164,
    phoneVerifiedAt: new Date().toISOString(),
  });
  return user ? { ok: true, user } : { ok: false, error: 'Account not found.' };
}

export function setUserStatus(userId: string, status: CustomerStatus, adminNote?: string) {
  return updateUser(userId, {
    status,
    ...(adminNote !== undefined ? { adminNote: adminNote.trim() || undefined } : {}),
  });
}

// ---------------------------------------------------------------------------
// Addresses
// ---------------------------------------------------------------------------

export type AddressInput = Omit<SavedAddress, 'id' | 'isDefault'> & { isDefault?: boolean };

function cleanAddress(input: AddressInput): Omit<SavedAddress, 'id' | 'isDefault'> {
  return {
    shopNumber: input.shopNumber?.trim() || undefined,
    area: isDubaiArea(input.area) ? input.area.trim() : DEFAULT_DUBAI_AREA,
    country: input.country?.trim() || DEFAULT_COUNTRY,
    building: input.building.trim(),
    flat: input.flat?.trim() || undefined,
    street: input.street?.trim() || undefined,
    landmark: input.landmark?.trim() || undefined,
  };
}

export function addAddress(userId: string, input: AddressInput): CustomerAccount | null {
  const user = getUserById(userId);
  if (!user) return null;
  const makeDefault = Boolean(input.isDefault) || user.addresses.length === 0;
  const address: SavedAddress = { id: randomId('adr_', 6), ...cleanAddress(input), isDefault: makeDefault };
  const others = makeDefault ? user.addresses.map((a) => ({ ...a, isDefault: false })) : user.addresses;
  return updateUser(userId, { addresses: [...others, address] });
}

export function updateAddress(
  userId: string,
  addressId: string,
  input: AddressInput
): CustomerAccount | null {
  const user = getUserById(userId);
  if (!user) return null;
  const makeDefault = Boolean(input.isDefault);
  const addresses = user.addresses.map((a) => {
    if (a.id === addressId) {
      return { ...a, ...cleanAddress(input), isDefault: makeDefault || a.isDefault };
    }
    return makeDefault ? { ...a, isDefault: false } : a;
  });
  return updateUser(userId, { addresses });
}

export function deleteAddress(userId: string, addressId: string): CustomerAccount | null {
  const user = getUserById(userId);
  if (!user) return null;
  const remaining = user.addresses.filter((a) => a.id !== addressId);
  if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
    remaining[0] = { ...remaining[0], isDefault: true };
  }
  return updateUser(userId, { addresses: remaining });
}

export function setDefaultAddress(userId: string, addressId: string): CustomerAccount | null {
  const user = getUserById(userId);
  if (!user) return null;
  return updateUser(userId, {
    addresses: user.addresses.map((a) => ({ ...a, isDefault: a.id === addressId })),
  });
}

/** Saves an address used at checkout: updates the default if identical area, else adds. */
export function upsertDefaultAddress(userId: string, input: AddressInput): CustomerAccount | null {
  const user = getUserById(userId);
  if (!user) return null;
  const current = getDefaultAddress(user);
  if (current) return updateAddress(userId, current.id, { ...input, isDefault: true });
  return addAddress(userId, { ...input, isDefault: true });
}

export function formatAddress(address: Omit<SavedAddress, 'id' | 'isDefault'>): string {
  return [
    address.shopNumber ? `Shop ${address.shopNumber.replace(/^shop\s*/i, '')}` : '',
    address.flat ? `Flat/Villa ${address.flat}` : '',
    address.building,
    address.street,
    address.area,
    address.country || DEFAULT_COUNTRY,
  ]
    .map((p) => (p ?? '').trim())
    .filter(Boolean)
    .join(', ');
}

// ---------------------------------------------------------------------------
// Payout
// ---------------------------------------------------------------------------

export function validatePayout(payout: PayoutPreference): string | null {
  if (payout.method === 'cash') return null;
  if (!payout.accountName || payout.accountName.trim().length < 3) {
    return 'Enter the account holder name.';
  }
  if (!payout.iban || !normalizeIban(payout.iban)) {
    return 'Enter a valid IBAN (e.g. AE..., OM..., QA...).';
  }
  return null;
}

export function cleanPayout(payout: PayoutPreference): PayoutPreference {
  if (payout.method === 'cash') return { method: 'cash' };
  return {
    method: 'bank',
    iban: normalizeIban(payout.iban ?? '') ?? undefined,
    accountName: payout.accountName?.trim(),
  };
}

export function setPayoutPreference(
  userId: string,
  payout: PayoutPreference
): { ok: boolean; error?: string; user?: CustomerAccount } {
  const error = validatePayout(payout);
  if (error) return { ok: false, error };
  const user = updateUser(userId, { payout: cleanPayout(payout) });
  return user ? { ok: true, user } : { ok: false, error: 'Account not found.' };
}

export function removeUserRecord(userId: string): void {
  persistUsers(listUsers().filter((u) => u.id !== userId));
}
