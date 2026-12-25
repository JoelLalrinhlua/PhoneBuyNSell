import { BRANDS, CONDITION_TIERS, PHONE_MODELS } from '../data/catalog';
import { SECURITY_RULES } from '../config/security';
import { calculateValuation } from '../lib/valuationEngine';
import { formatUaeMobile, maskIban } from '../lib/phone';
import { isPickupSlotInFuture, toLocalDateKey } from '../lib/pickupSlots';
import { randomDigits, readJson, writeJson } from '../lib/storage';
import {
  deleteQuotesForUser,
  insertQuotes,
  listAllQuotes,
  removeDemoQuotes,
} from './quoteService';
import {
  cleanPayout,
  createUser,
  findUserByPhone,
  formatAddress,
  getUserById,
  listUsers,
  removeUserRecord,
  validatePayout,
} from './userService';
import { USERS_STORAGE_KEY } from './userService';
import type {
  BrandId,
  ConditionId,
  CustomerAccount,
  PayoutPreference,
  PayoutStatus,
  PickupWindow,
  QuoteRecord,
  SavedAddress,
  SellSubmissionRecord,
  SellerSnapshot,
  StatusHistoryEntry,
  StorageCapacity,
  SubmissionStatus,
} from '../types/buyback';
import { MAX_PHONES_PER_ORDER } from '../types/buyback';

export const SUBMISSIONS_STORAGE_KEY = 'arsouq_submissions_v3';

/** Orders in these states can still be changed/cancelled by the customer. */
export const CUSTOMER_EDITABLE_STATUSES: SubmissionStatus[] = ['agent_quote_pending', 'pending_pickup'];
export const ACTIVE_STATUSES: SubmissionStatus[] = ['agent_quote_pending', 'pending_pickup', 'inspecting'];

function clampQuantity(qty: number): number {
  return Math.min(MAX_PHONES_PER_ORDER, Math.max(1, Math.floor(qty || 1)));
}

function normalizeRecord(raw: SellSubmissionRecord): SellSubmissionRecord {
  const defaultPayout: PayoutStatus =
    raw.payoutStatus ?? (raw.status === 'completed' ? 'paid' : 'unpaid');
  const defaultHistory: StatusHistoryEntry[] =
    Array.isArray(raw.statusHistory) && raw.statusHistory.length > 0
      ? raw.statusHistory
      : [{ status: raw.status, atIso: raw.createdAtIso, note: 'Order submitted' }];

  return {
    ...raw,
    payout: raw.payout?.method === 'bank' ? raw.payout : { method: 'cash' },
    payoutStatus: defaultPayout,
    statusHistory: defaultHistory,
  };
}

function persistSubmissions(records: SellSubmissionRecord[]): void {
  writeJson(localStorage, SUBMISSIONS_STORAGE_KEY, records);
}

function newReferenceCode(existing: SellSubmissionRecord[]): string {
  const refs = new Set(existing.map((r) => r.referenceCode));
  let ref = `ARS-${randomDigits(6)}`;
  while (refs.has(ref)) ref = `ARS-${randomDigits(6)}`;
  return ref;
}

export function listSavedSubmissions(): SellSubmissionRecord[] {
  const parsed = readJson<SellSubmissionRecord[]>(localStorage, SUBMISSIONS_STORAGE_KEY, []);
  return Array.isArray(parsed) ? parsed.filter((r) => r && r.seller).map(normalizeRecord) : [];
}

export function listSubmissionsForUser(userId: string): SellSubmissionRecord[] {
  return listSavedSubmissions()
    .filter((r) => r.userId === userId)
    .sort((a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime());
}

export function getSubmission(referenceCode: string): SellSubmissionRecord | null {
  return listSavedSubmissions().find((r) => r.referenceCode === referenceCode) ?? null;
}

/** Customer-safe lookup: returns null unless the order belongs to the user. */
export function getSubmissionForUser(referenceCode: string, userId: string): SellSubmissionRecord | null {
  const rec = getSubmission(referenceCode);
  return rec && rec.userId === userId ? rec : null;
}

export function getEffectiveOfferAed(record: SellSubmissionRecord): number {
  return typeof record.adminFinalOfferAed === 'number'
    ? record.adminFinalOfferAed
    : record.valuation.finalEstimateAed;
}

export function getOrderMarginAed(record: SellSubmissionRecord): number | null {
  if (typeof record.expectedResaleAed !== 'number' || !Number.isFinite(record.expectedResaleAed)) {
    return null;
  }
  const effectiveOffer = getEffectiveOfferAed(record);
  if (effectiveOffer <= 0) return null;
  return Math.round(record.expectedResaleAed - effectiveOffer);
}

export function getKnownCouriers(records: SellSubmissionRecord[]): string[] {
  const set = new Set<string>();
  for (const r of records) {
    const trimmed = (r.assignedCourier ?? '').trim();
    if (trimmed) set.add(trimmed);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function getPayoutLabel(payout: PayoutPreference): string {
  if (payout.method === 'bank' && payout.iban) return `Bank transfer · ${maskIban(payout.iban)}`;
  return 'Cash at pickup';
}

export function buildSellerSnapshot(
  user: CustomerAccount,
  address: Omit<SavedAddress, 'id' | 'isDefault'>
): SellerSnapshot {
  return {
    userId: user.id,
    fullName: user.fullName,
    phoneE164: user.phoneE164,
    email: user.email,
    address: {
      area: address.area,
      building: address.building.trim(),
      flat: address.flat?.trim() || undefined,
      street: address.street?.trim() || undefined,
      landmark: address.landmark?.trim() || undefined,
    },
  };
}

// ---------------------------------------------------------------------------
// Customer summaries (admin "Customers" tab)
// ---------------------------------------------------------------------------

export interface CustomerSummary {
  userId: string;
  user: CustomerAccount | null;
  /** Falls back to the most recent order snapshot if the account was deleted. */
  displayName: string;
  phoneE164: string;
  area: string;
  orderCount: number;
  activeOrderCount: number;
  completedOrderCount: number;
  totalUnits: number;
  totalValueAed: number;
  paidAed: number;
  unpaidAed: number;
  quoteCount: number;
  quotesLast24h: number;
  /** Orders placed / quotes viewed, 0-100. */
  conversionPct: number;
  /** Many quotes and no bookings — label only, nothing is blocked automatically. */
  isPriceChecker: boolean;
  lastActivityIso: string;
  orders: SellSubmissionRecord[];
  quotes: QuoteRecord[];
}

export function aggregateCustomers(
  records: SellSubmissionRecord[] = listSavedSubmissions(),
  users: CustomerAccount[] = listUsers(),
  quotes: QuoteRecord[] = listAllQuotes()
): CustomerSummary[] {
  const now = Date.now();
  const ids = new Set<string>([
    ...users.map((u) => u.id),
    ...records.map((r) => r.userId),
    ...quotes.map((q) => q.userId),
  ]);

  const summaries: CustomerSummary[] = [];
  for (const userId of ids) {
    if (!userId) continue;
    const user = users.find((u) => u.id === userId) ?? null;
    const orders = records
      .filter((r) => r.userId === userId)
      .sort((a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime());
    const userQuotes = quotes
      .filter((q) => q.userId === userId)
      .sort((a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime());

    let totalUnits = 0;
    let totalValueAed = 0;
    let paidAed = 0;
    let unpaidAed = 0;
    let activeOrderCount = 0;
    let completedOrderCount = 0;

    for (const o of orders) {
      if (ACTIVE_STATUSES.includes(o.status)) activeOrderCount += 1;
      if (o.status === 'completed') completedOrderCount += 1;
      if (o.status === 'cancelled') continue;
      const offer = getEffectiveOfferAed(o);
      totalUnits += o.saleDetails.quantity || 1;
      totalValueAed += offer;
      if ((o.payoutStatus ?? 'unpaid') === 'paid') paidAed += offer;
      else unpaidAed += offer;
    }

    const nonCancelledOrders = orders.filter((o) => o.status !== 'cancelled').length;
    const quoteCount = userQuotes.length;
    const latestOrder = orders[0];
    const activityCandidates = [
      user?.lastLoginIso,
      latestOrder?.createdAtIso,
      userQuotes[0]?.createdAtIso,
      user?.createdAtIso,
    ].filter(Boolean) as string[];
    const lastActivityIso =
      activityCandidates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] ??
      new Date(0).toISOString();

    summaries.push({
      userId,
      user,
      displayName: user?.fullName ?? latestOrder?.seller.fullName ?? 'Unknown seller',
      phoneE164: user?.phoneE164 ?? latestOrder?.seller.phoneE164 ?? '',
      area:
        user?.addresses.find((a) => a.isDefault)?.area ??
        latestOrder?.seller.address.area ??
        '—',
      orderCount: orders.length,
      activeOrderCount,
      completedOrderCount,
      totalUnits,
      totalValueAed,
      paidAed,
      unpaidAed,
      quoteCount,
      quotesLast24h: userQuotes.filter((q) => now - new Date(q.createdAtIso).getTime() < 86_400_000)
        .length,
      conversionPct: quoteCount > 0 ? Math.min(100, Math.round((nonCancelledOrders / quoteCount) * 100)) : nonCancelledOrders > 0 ? 100 : 0,
      isPriceChecker:
        quoteCount >= SECURITY_RULES.quotes.priceCheckerQuoteThreshold && nonCancelledOrders === 0,
      lastActivityIso,
      orders,
      quotes: userQuotes,
    });
  }

  return summaries.sort(
    (a, b) => new Date(b.lastActivityIso).getTime() - new Date(a.lastActivityIso).getTime()
  );
}

// ---------------------------------------------------------------------------
// Customer-side mutations
// ---------------------------------------------------------------------------

export type NewSubmissionPayload = Omit<
  SellSubmissionRecord,
  'referenceCode' | 'createdAtIso' | 'updatedAtIso' | 'status' | 'statusHistory' | 'payoutStatus'
>;

export function saveSellSubmission(payload: NewSubmissionPayload): SellSubmissionRecord {
  const existing = listSavedSubmissions();
  const createdAtIso = new Date().toISOString();
  const initialStatus: SubmissionStatus = payload.valuation.isAgentQuote
    ? 'agent_quote_pending'
    : 'pending_pickup';

  const record: SellSubmissionRecord = normalizeRecord({
    ...payload,
    payout: cleanPayout(payload.payout),
    saleDetails: { ...payload.saleDetails, quantity: clampQuantity(payload.saleDetails.quantity) },
    referenceCode: newReferenceCode(existing),
    createdAtIso,
    updatedAtIso: createdAtIso,
    status: initialStatus,
    payoutStatus: 'unpaid',
    statusHistory: [
      {
        status: initialStatus,
        atIso: createdAtIso,
        note: payload.valuation.isAgentQuote
          ? 'Unlisted phone submitted for an agent quote'
          : 'Pickup booked by seller',
      },
    ],
  });

  persistSubmissions([record, ...existing]);
  return record;
}

type CustomerActionResult = { ok: boolean; error?: string; record?: SellSubmissionRecord };

function customerEditable(
  referenceCode: string,
  userId: string
): { record: SellSubmissionRecord | null; error?: string } {
  const record = getSubmissionForUser(referenceCode, userId);
  if (!record) return { record: null, error: 'Order not found.' };
  if (!CUSTOMER_EDITABLE_STATUSES.includes(record.status)) {
    return { record: null, error: 'This order can no longer be changed.' };
  }
  return { record };
}

export function cancelOrderByCustomer(
  referenceCode: string,
  userId: string,
  reason?: string
): CustomerActionResult {
  const { record, error } = customerEditable(referenceCode, userId);
  if (!record) return { ok: false, error };
  const updated = updateSubmission(
    referenceCode,
    { status: 'cancelled', cancelledBy: 'customer' },
    reason?.trim() ? `Cancelled by seller: ${reason.trim()}` : 'Cancelled by seller'
  );
  return updated ? { ok: true, record: updated } : { ok: false, error: 'Unable to cancel order.' };
}

export function rescheduleOrderPickup(
  referenceCode: string,
  userId: string,
  pickupDate: string,
  pickupWindow: PickupWindow
): CustomerActionResult {
  const { record, error } = customerEditable(referenceCode, userId);
  if (!record) return { ok: false, error };
  if (!isPickupSlotInFuture(pickupDate, pickupWindow)) {
    return { ok: false, error: 'Choose a pickup time in the future.' };
  }
  const updated = updateSubmission(
    referenceCode,
    { saleDetails: { ...record.saleDetails, pickupDate, pickupWindow } },
    `Pickup rescheduled by seller to ${pickupDate} (${pickupWindow})`
  );
  return updated ? { ok: true, record: updated } : { ok: false, error: 'Unable to reschedule.' };
}

/** Customers may switch payout method any time before the order is paid. */
export function changeOrderPayout(
  referenceCode: string,
  userId: string,
  payout: PayoutPreference
): CustomerActionResult {
  const record = getSubmissionForUser(referenceCode, userId);
  if (!record) return { ok: false, error: 'Order not found.' };
  if (record.status === 'cancelled' || (record.payoutStatus ?? 'unpaid') === 'paid') {
    return { ok: false, error: 'Payout can no longer be changed for this order.' };
  }
  const validation = validatePayout(payout);
  if (validation) return { ok: false, error: validation };
  const clean = cleanPayout(payout);
  const updated = updateSubmission(
    referenceCode,
    { payout: clean },
    `Payout method changed by seller to ${clean.method === 'bank' ? 'bank transfer' : 'cash at pickup'}`
  );
  return updated ? { ok: true, record: updated } : { ok: false, error: 'Unable to update payout.' };
}

/**
 * Deletes a customer account. Refused while orders are active.
 * Past orders are kept for accounting but personal details are removed.
 */
export function deleteCustomerAccount(userId: string): { ok: boolean; error?: string } {
  const records = listSavedSubmissions();
  const active = records.filter((r) => r.userId === userId && ACTIVE_STATUSES.includes(r.status));
  if (active.length > 0) {
    return {
      ok: false,
      error: `You have ${active.length} active order${active.length === 1 ? '' : 's'}. Cancel or complete ${active.length === 1 ? 'it' : 'them'} first.`,
    };
  }
  const anonymised = records.map((r) =>
    r.userId === userId
      ? {
          ...r,
          seller: {
            userId: r.seller.userId,
            fullName: 'Deleted account',
            phoneE164: '',
            address: { area: r.seller.address.area, building: '' },
          },
          payout: r.payout.method === 'bank' ? { method: 'bank' as const } : r.payout,
          saleDetails: { ...r.saleDetails, notes: undefined },
        }
      : r
  );
  persistSubmissions(anonymised);
  deleteQuotesForUser(userId);
  removeUserRecord(userId);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Admin mutations
// ---------------------------------------------------------------------------

export function updateSubmission(
  referenceCode: string,
  patch: Partial<SellSubmissionRecord>,
  historyNote?: string
): SellSubmissionRecord | null {
  const records = listSavedSubmissions();
  const idx = records.findIndex((r) => r.referenceCode === referenceCode);
  if (idx === -1) return null;

  const prev = records[idx];
  const nowIso = new Date().toISOString();
  const nextStatus = patch.status ?? prev.status;
  const statusChanged = nextStatus !== prev.status;

  const existingHistory = prev.statusHistory ?? [];
  const nextHistory: StatusHistoryEntry[] =
    statusChanged || historyNote
      ? [
          ...existingHistory,
          {
            status: nextStatus,
            atIso: nowIso,
            note: historyNote || (statusChanged ? `Status updated to ${nextStatus}` : undefined),
          },
        ]
      : existingHistory;

  const updated: SellSubmissionRecord = normalizeRecord({
    ...prev,
    ...patch,
    updatedAtIso: nowIso,
    statusHistory: nextHistory,
  });

  const nextRecords = [...records];
  nextRecords[idx] = updated;
  persistSubmissions(nextRecords);
  return updated;
}

export function bulkUpdateSubmissionStatus(
  referenceCodes: string[],
  status: SubmissionStatus,
  note?: string
): SellSubmissionRecord[] {
  const targetSet = new Set(referenceCodes);
  const nowIso = new Date().toISOString();
  const records = listSavedSubmissions();

  const nextRecords = records.map((rec) => {
    if (!targetSet.has(rec.referenceCode)) return rec;
    const statusChanged = rec.status !== status;
    const history = rec.statusHistory ?? [];
    const nextHistory =
      statusChanged || note
        ? [...history, { status, atIso: nowIso, note: note || `Bulk status update to ${status}` }]
        : history;
    return {
      ...rec,
      status,
      cancelledBy: status === 'cancelled' ? ('admin' as const) : rec.cancelledBy,
      updatedAtIso: nowIso,
      statusHistory: nextHistory,
    };
  });

  persistSubmissions(nextRecords);
  return nextRecords;
}

export function deleteSubmission(referenceCode: string): SellSubmissionRecord[] {
  const next = listSavedSubmissions().filter((r) => r.referenceCode !== referenceCode);
  persistSubmissions(next);
  return next;
}

export function deleteSubmissionsBulk(referenceCodes: string[]): SellSubmissionRecord[] {
  const targetSet = new Set(referenceCodes);
  const next = listSavedSubmissions().filter((r) => !targetSet.has(r.referenceCode));
  persistSubmissions(next);
  return next;
}

export interface AdminCreateOrderInput {
  isCustomDevice: boolean;
  brandId: BrandId | 'other';
  modelId: string;
  customDeviceName?: string;
  storage: StorageCapacity | 'Custom';
  colorName: string;
  conditionId: ConditionId;
  quantity: number;
  imeiOrSerial: string;
  pickupDate: string;
  pickupWindow: PickupWindow;
  status: SubmissionStatus;
  payout: PayoutPreference;
  adminFinalOfferAed?: number;
  expectedResaleAed?: number;
  assignedCourier?: string;
  payoutStatus?: PayoutStatus;
  payoutReference?: string;
  notes?: string;
  internalNotes?: string;
  /** Link to an existing account, or provide details to find/create one by phone. */
  customer: {
    userId?: string;
    fullName: string;
    phoneE164: string;
    email?: string;
    address: Omit<SavedAddress, 'id' | 'isDefault'>;
  };
}

export function createAdminSubmission(input: AdminCreateOrderInput): SellSubmissionRecord {
  const nowIso = new Date().toISOString();
  const existing = listSavedSubmissions();

  let user: CustomerAccount | null = input.customer.userId ? getUserById(input.customer.userId) : null;
  if (!user) user = findUserByPhone(input.customer.phoneE164);
  if (!user) {
    user = createUser({
      phoneE164: input.customer.phoneE164,
      fullName: input.customer.fullName,
      email: input.customer.email,
      area: input.customer.address.area,
      address: input.customer.address,
      verified: false,
    });
  }

  const model = input.isCustomDevice ? null : (PHONE_MODELS.find((m) => m.id === input.modelId) ?? null);
  const brand = input.brandId === 'other' ? null : (BRANDS.find((b) => b.id === input.brandId) ?? null);
  const tier = CONDITION_TIERS.find((t) => t.id === input.conditionId);
  const quantity = clampQuantity(input.quantity);

  const valuation = calculateValuation(
    model,
    input.storage === 'Custom' ? null : input.storage,
    input.isCustomDevice ? 'others-agent' : input.conditionId,
    quantity
  );

  const seller = buildSellerSnapshot(
    { ...user, fullName: input.customer.fullName.trim() || user.fullName, email: input.customer.email?.trim() || user.email },
    input.customer.address
  );

  const record: SellSubmissionRecord = normalizeRecord({
    referenceCode: newReferenceCode(existing),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    status: input.status,
    userId: user.id,
    brandId: input.isCustomDevice ? 'other' : (brand?.id ?? 'other'),
    brandName: input.isCustomDevice ? 'Other' : (brand?.name ?? 'Other'),
    modelId: model ? model.id : 'other-device',
    modelName: model ? model.name : input.customDeviceName?.trim() || 'Unlisted phone',
    storage: model ? input.storage : 'Custom',
    colorName: input.colorName.trim() || 'Standard',
    conditionId: input.isCustomDevice ? 'others-agent' : input.conditionId,
    conditionTitle: input.isCustomDevice ? 'Others — Reply by Agent' : (tier?.title ?? valuation.appliedTierTitle),
    valuation,
    seller,
    payout: cleanPayout(input.payout),
    saleDetails: {
      quantity,
      imeiOrSerial: input.imeiOrSerial.trim(),
      pickupDate: input.pickupDate,
      pickupWindow: input.pickupWindow,
      notes: input.notes?.trim() || undefined,
    },
    adminFinalOfferAed: input.adminFinalOfferAed,
    expectedResaleAed: input.expectedResaleAed,
    assignedCourier: input.assignedCourier?.trim() || undefined,
    payoutStatus: input.payoutStatus ?? (input.status === 'completed' ? 'paid' : 'unpaid'),
    payoutReference: input.payoutReference?.trim() || undefined,
    internalNotes: input.internalNotes?.trim() || undefined,
    idVerified: input.status === 'completed',
    imeiVerified: input.status === 'completed',
    activationLockOff: input.status === 'completed',
    dataErased: input.status === 'completed',
    statusHistory: [{ status: input.status, atIso: nowIso, note: 'Logged manually from Operations Console' }],
  });

  persistSubmissions([record, ...existing]);
  return record;
}

// ---------------------------------------------------------------------------
// Demo data
// ---------------------------------------------------------------------------

export function seedDemoSubmissions(): SellSubmissionRecord[] {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();
  const dayKey = (offsetDays: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offsetDays);
    return toLocalDateKey(d);
  };
  const findModel = (id: string) => PHONE_MODELS.find((m) => m.id === id) ?? PHONE_MODELS[0];
  const brandName = (id: BrandId) => BRANDS.find((b) => b.id === id)?.name ?? id;

  const demoUsersSpec = [
    { phone: '+971501110001', name: 'Omar Al Hashimi', area: 'Dubai Marina', building: 'Marina Gate 2', flat: '1904', email: 'omar.h@example.ae' },
    { phone: '+971551110002', name: 'Priya Nair', area: 'Jumeirah Lake Towers (JLT)', building: 'Cluster D, Lake Terrace', flat: '702' },
    { phone: '+971521110003', name: 'Daniel Okafor', area: 'Al Barsha', building: 'Al Barsha 1, Villa 22', flat: '' },
    { phone: '+971561110004', name: 'Hessa Al Marri', area: 'Mirdif', building: 'Uptown Mirdif Residences', flat: '311', email: 'hessa.m@example.ae' },
    { phone: '+971581110005', name: 'Kevin L.', area: 'Business Bay', building: 'Executive Tower B', flat: '2210' },
  ] as const;

  const existingUsersBefore = new Set(listUsers().map((u) => u.id));
  const users = demoUsersSpec.map((spec) => {
    const u = createUser({
      phoneE164: spec.phone,
      fullName: spec.name,
      area: spec.area,
      email: 'email' in spec ? spec.email : undefined,
      address: { building: spec.building, flat: spec.flat || undefined },
      isDemo: true,
    });
    return u;
  });
  // Mark freshly created demo users as demo (createUser returns existing if phone already used).
  const createdIds = users.filter((u) => !existingUsersBefore.has(u.id)).map((u) => u.id);
  if (createdIds.length > 0) {
    const all = listUsers().map((u) => (createdIds.includes(u.id) ? { ...u, isDemo: true } : u));
    writeJson(localStorage, USERS_STORAGE_KEY, all);
  }

  const [omar, priya, daniel, hessa, kevin] = users;

  const mkOrder = (opts: {
    ref: string;
    user: CustomerAccount;
    modelId: string;
    storage: StorageCapacity;
    colorName: string;
    conditionId: ConditionId;
    qty?: number;
    createdHoursAgo: number;
    status: SubmissionStatus;
    pickupOffsetDays: number;
    window: PickupWindow;
    payout?: PayoutPreference;
    payoutStatus?: PayoutStatus;
    adminFinalOfferAed?: number;
    courier?: string;
    history: StatusHistoryEntry[];
    internalNotes?: string;
  }): SellSubmissionRecord => {
    const model = findModel(opts.modelId);
    const valuation = calculateValuation(model, opts.storage, opts.conditionId, opts.qty ?? 1);
    const address = opts.user.addresses[0];
    const completed = opts.status === 'completed';
    return normalizeRecord({
      referenceCode: opts.ref,
      createdAtIso: hoursAgo(opts.createdHoursAgo),
      updatedAtIso: opts.history[opts.history.length - 1]?.atIso ?? hoursAgo(opts.createdHoursAgo),
      status: opts.status,
      userId: opts.user.id,
      brandId: model.brandId,
      brandName: brandName(model.brandId),
      modelId: model.id,
      modelName: model.name,
      storage: opts.storage,
      colorName: opts.colorName,
      conditionId: opts.conditionId,
      conditionTitle: valuation.appliedTierTitle,
      valuation,
      seller: buildSellerSnapshot(opts.user, address),
      payout: opts.payout ?? { method: 'cash' },
      saleDetails: {
        quantity: opts.qty ?? 1,
        imeiOrSerial: `35${randomDigits(13)}`,
        pickupDate: dayKey(opts.pickupOffsetDays),
        pickupWindow: opts.window,
      },
      adminFinalOfferAed: opts.adminFinalOfferAed,
      expectedResaleAed: Math.round((opts.adminFinalOfferAed ?? valuation.finalEstimateAed) * 1.18),
      assignedCourier: opts.courier,
      payoutStatus: opts.payoutStatus ?? (completed ? 'paid' : 'unpaid'),
      payoutReference: completed && opts.payoutStatus !== 'processing' ? `PAY-${randomDigits(6)}` : undefined,
      idVerified: completed || opts.status === 'inspecting',
      imeiVerified: completed || opts.status === 'inspecting',
      activationLockOff: completed,
      dataErased: completed,
      internalNotes: opts.internalNotes,
      statusHistory: opts.history,
      isDemo: true,
    });
  };

  const demoOrders: SellSubmissionRecord[] = [
    mkOrder({
      ref: 'ARS-900412', user: omar, modelId: 'iphone-16-pro-max', storage: '256 GB', colorName: 'Desert Titanium',
      conditionId: 'zero-scratch', createdHoursAgo: 3, status: 'pending_pickup', pickupOffsetDays: 1, window: 'morning',
      courier: 'Faisal K. (DXB-04)',
      history: [{ status: 'pending_pickup', atIso: hoursAgo(3), note: 'Pickup booked by seller' }],
    }),
    mkOrder({
      ref: 'ARS-900398', user: priya, modelId: 'galaxy-s24-ultra', storage: '512 GB', colorName: 'Titanium Gray',
      conditionId: 'small-scratch', createdHoursAgo: 20, status: 'inspecting', pickupOffsetDays: 0, window: 'morning',
      courier: 'Omar H. (DXB-02)', payout: { method: 'bank', iban: 'AE070331234567890123456', accountName: 'Priya Nair' },
      history: [
        { status: 'pending_pickup', atIso: hoursAgo(20), note: 'Pickup booked by seller' },
        { status: 'inspecting', atIso: hoursAgo(2), note: 'Collected; QC in progress' },
      ],
      internalNotes: 'Emirates ID sighted, name matches.',
    }),
    mkOrder({
      ref: 'ARS-900351', user: omar, modelId: 'iphone-15-pro', storage: '256 GB', colorName: 'Natural Titanium',
      conditionId: 'medium-scratch', createdHoursAgo: 24 * 6, status: 'completed', pickupOffsetDays: -5, window: 'evening',
      courier: 'Faisal K. (DXB-04)', adminFinalOfferAed: 2150,
      history: [
        { status: 'pending_pickup', atIso: hoursAgo(24 * 6), note: 'Pickup booked by seller' },
        { status: 'inspecting', atIso: hoursAgo(24 * 5), note: 'Collected by courier' },
        { status: 'completed', atIso: hoursAgo(24 * 5 - 2), note: 'Final offer AED 2,150 paid in cash' },
      ],
    }),
    mkOrder({
      ref: 'ARS-900327', user: hessa, modelId: 'pixel-9-pro-xl', storage: '256 GB', colorName: 'Obsidian',
      conditionId: 'zero-scratch', createdHoursAgo: 24 * 3, status: 'completed', pickupOffsetDays: -2, window: 'morning',
      courier: 'Saeed M. (DXB-01)', payout: { method: 'bank', iban: 'AE460260001234567890123', accountName: 'Hessa Al Marri' },
      payoutStatus: 'processing',
      history: [
        { status: 'pending_pickup', atIso: hoursAgo(24 * 3), note: 'Pickup booked by seller' },
        { status: 'inspecting', atIso: hoursAgo(24 * 2), note: 'Collected by courier' },
        { status: 'completed', atIso: hoursAgo(24 * 2 - 3), note: 'QC passed; bank transfer queued' },
      ],
    }),
    mkOrder({
      ref: 'ARS-900290', user: daniel, modelId: 'oneplus-13', storage: '512 GB', colorName: 'Midnight Ocean',
      conditionId: 'small-scratch', createdHoursAgo: 24 * 8, status: 'cancelled', pickupOffsetDays: -7, window: 'evening',
      history: [
        { status: 'pending_pickup', atIso: hoursAgo(24 * 8), note: 'Pickup booked by seller' },
        { status: 'cancelled', atIso: hoursAgo(24 * 7.5), note: 'Cancelled by seller: Decided to keep the phone' },
      ],
    }),
  ];
  demoOrders[4] = { ...demoOrders[4], cancelledBy: 'customer' };

  // Quotes: converted ones for orders, plus a "price checker" (Kevin) with many quotes, no orders.
  const mkQuote = (user: CustomerAccount, modelId: string, storage: StorageCapacity, conditionId: ConditionId, hours: number, orderRef?: string): QuoteRecord => {
    const model = findModel(modelId);
    const v = calculateValuation(model, storage, conditionId, 1);
    const created = now - hours * 3_600_000;
    return {
      quoteRef: `ARS-Q-${randomDigits(6)}`,
      userId: user.id,
      brandId: model.brandId,
      brandName: brandName(model.brandId),
      modelId: model.id,
      modelName: model.name,
      storage,
      colorName: model.colors[0]?.name ?? '',
      conditionId,
      conditionTitle: v.appliedTierTitle,
      quantity: 1,
      unitEstimateAed: v.unitEstimateAed,
      finalEstimateAed: v.finalEstimateAed,
      createdAtIso: new Date(created).toISOString(),
      expiresAtIso: new Date(created + SECURITY_RULES.quotes.validityMs).toISOString(),
      convertedToOrderRef: orderRef,
      isDemo: true,
    };
  };

  const checkerModels: [string, StorageCapacity, ConditionId][] = [
    ['iphone-17-pro-max', '256 GB', 'zero-scratch'],
    ['iphone-17-pro-max', '256 GB', 'small-scratch'],
    ['iphone-17-pro-max', '512 GB', 'medium-scratch'],
    ['iphone-16-pro-max', '256 GB', 'zero-scratch'],
    ['iphone-16-pro-max', '256 GB', 'more-scratch-broken'],
    ['galaxy-s24-ultra', '256 GB', 'zero-scratch'],
    ['galaxy-s24-ultra', '512 GB', 'small-scratch'],
    ['galaxy-z-fold6', '256 GB', 'zero-scratch'],
    ['pixel-9-pro-xl', '128 GB', 'medium-scratch'],
    ['iphone-15-pro-max', '256 GB', 'zero-scratch'],
    ['iphone-15-pro-max', '512 GB', 'small-scratch'],
  ];

  const demoQuotes: QuoteRecord[] = [
    mkQuote(omar, 'iphone-16-pro-max', '256 GB', 'zero-scratch', 3.1, 'ARS-900412'),
    mkQuote(priya, 'galaxy-s24-ultra', '512 GB', 'small-scratch', 20.2, 'ARS-900398'),
    mkQuote(omar, 'iphone-15-pro', '256 GB', 'medium-scratch', 24 * 6 + 0.2, 'ARS-900351'),
    mkQuote(hessa, 'pixel-9-pro-xl', '256 GB', 'zero-scratch', 24 * 3 + 0.3, 'ARS-900327'),
    mkQuote(daniel, 'oneplus-13', '512 GB', 'small-scratch', 24 * 8 + 0.2, 'ARS-900290'),
    mkQuote(daniel, 'oneplus-13', '512 GB', 'medium-scratch', 24 * 8 + 0.4),
    ...checkerModels.map(([m, s, c], i) => mkQuote(kevin, m, s, c, 1 + i * 1.7)),
  ];
  insertQuotes(demoQuotes);

  const existing = listSavedSubmissions();
  const existingRefs = new Set(existing.map((r) => r.referenceCode));
  const merged = [...demoOrders.filter((d) => !existingRefs.has(d.referenceCode)), ...existing];
  persistSubmissions(merged);
  return merged;
}

export function clearDemoSubmissions(): SellSubmissionRecord[] {
  const next = listSavedSubmissions().filter((r) => !r.isDemo);
  persistSubmissions(next);
  removeDemoQuotes();
  const keepUsers = listUsers().filter((u) => !u.isDemo);
  writeJson(localStorage, USERS_STORAGE_KEY, keepUsers);
  return next;
}

// ---------------------------------------------------------------------------
// Export / import
// ---------------------------------------------------------------------------

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const csvLines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${csvLines.join('\r\n')}`;
}

export function exportSubmissionsToCsv(records: SellSubmissionRecord[]): string {
  const headers = [
    'Reference', 'Created At', 'Updated At', 'Status', 'Payout Status', 'Payout Method', 'Payout Reference',
    'Brand', 'Model', 'Storage', 'Color', 'Condition', 'Quantity', 'IMEI / Serial',
    'Base Unit AED', 'Condition Deduction AED', 'Unit Estimate AED', 'Total Estimate AED',
    'Admin Final Offer AED', 'Effective Payout AED', 'Pickup Date', 'Pickup Window', 'Dubai Area',
    'Pickup Address', 'Landmark', 'Assigned Courier', 'Customer ID', 'Customer Name', 'Customer Phone',
    'Customer Email', 'ID Verified', 'IMEI Verified', 'Activation Lock Off', 'Data Erased',
    'Expected Resale AED', 'Gross Margin AED', 'Seller Notes', 'Internal Ops Notes', 'Quote Ref',
  ];
  const rows = records.map((r) => [
    r.referenceCode, r.createdAtIso, r.updatedAtIso ?? '', r.status, r.payoutStatus ?? 'unpaid',
    getPayoutLabel(r.payout), r.payoutReference ?? '',
    r.brandName, r.modelName, r.storage, r.colorName, r.conditionTitle, r.saleDetails.quantity,
    r.saleDetails.imeiOrSerial,
    r.valuation.storageBaseAed, r.valuation.deductionAed, r.valuation.unitEstimateAed, r.valuation.finalEstimateAed,
    r.adminFinalOfferAed ?? '', getEffectiveOfferAed(r), r.saleDetails.pickupDate, r.saleDetails.pickupWindow,
    r.seller.address.area, formatAddress(r.seller.address), r.seller.address.landmark ?? '',
    r.assignedCourier ?? '', r.userId, r.seller.fullName,
    r.seller.phoneE164 ? formatUaeMobile(r.seller.phoneE164) : '', r.seller.email ?? '',
    r.idVerified ? 'Yes' : 'No', r.imeiVerified ? 'Yes' : 'No', r.activationLockOff ? 'Yes' : 'No',
    r.dataErased ? 'Yes' : 'No', r.expectedResaleAed ?? '', getOrderMarginAed(r) ?? '',
    r.saleDetails.notes ?? '', r.internalNotes ?? '', r.quoteRef ?? '',
  ]);
  return toCsv(headers, rows);
}

export function exportFinanceCsv(records: SellSubmissionRecord[]): string {
  const headers = [
    'Reference', 'Created At', 'Status', 'Payout Status', 'Payout Method', 'Account Holder', 'IBAN',
    'Payout Reference', 'Customer Name', 'Customer Phone', 'Brand', 'Model', 'Quantity',
    'Effective Payout AED', 'Expected Resale AED', 'Gross Margin AED', 'Dubai Area',
  ];
  const rows = records.map((r) => [
    r.referenceCode, r.createdAtIso, r.status, r.payoutStatus ?? 'unpaid',
    r.payout.method === 'bank' ? 'Bank transfer' : 'Cash at pickup', r.payout.accountName ?? '',
    r.payout.iban ?? '', r.payoutReference ?? '', r.seller.fullName,
    r.seller.phoneE164 ? formatUaeMobile(r.seller.phoneE164) : '', r.brandName, r.modelName,
    r.saleDetails.quantity, getEffectiveOfferAed(r), r.expectedResaleAed ?? '',
    getOrderMarginAed(r) ?? '', r.seller.address.area,
  ]);
  return toCsv(headers, rows);
}

export function exportSubmissionsToJson(records: SellSubmissionRecord[]): string {
  return JSON.stringify(records, null, 2);
}

function isValidImportedRecord(item: unknown): item is SellSubmissionRecord {
  if (!item || typeof item !== 'object') return false;
  const c = item as Record<string, unknown>;
  return (
    typeof c.referenceCode === 'string' &&
    c.referenceCode.trim().length > 0 &&
    typeof c.userId === 'string' &&
    typeof c.modelName === 'string' &&
    typeof c.valuation === 'object' && c.valuation !== null &&
    typeof c.seller === 'object' && c.seller !== null &&
    typeof c.saleDetails === 'object' && c.saleDetails !== null
  );
}

export function importSubmissionsFromJson(jsonText: string): {
  imported: number;
  skipped: number;
  records: SellSubmissionRecord[];
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON file format.');
  }
  if (!Array.isArray(parsed)) {
    throw new Error('Backup JSON must contain an array of order records.');
  }

  const existing = listSavedSubmissions();
  const existingRefs = new Set(existing.map((r) => r.referenceCode));
  const additions: SellSubmissionRecord[] = [];
  let skipped = 0;

  for (const item of parsed) {
    if (!isValidImportedRecord(item) || existingRefs.has(item.referenceCode)) {
      skipped += 1;
      continue;
    }
    existingRefs.add(item.referenceCode);
    additions.push(normalizeRecord(item));
  }

  const merged = [...additions, ...existing];
  persistSubmissions(merged);
  return { imported: additions.length, skipped, records: merged };
}
