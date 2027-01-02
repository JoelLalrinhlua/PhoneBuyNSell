import { SECURITY_RULES } from '../config/security';
import { DEFAULT_COUNTRY, DEFAULT_DUBAI_AREA, isDubaiArea } from '../data/dubaiAreas';
import { formatUaeMobile, maskIban, normalizeUaeMobile } from '../lib/phone';
import { isPickupDateInFuture, isPickupSlotInFuture, toLocalDateKey } from '../lib/pickupSlots';
import { randomDigits, readJson, writeJson } from '../lib/storage';
import { calculateCatalogValuation } from '../lib/valuationEngine';
import { assertAdminSession, assertCustomerSession } from './authGuard';
import { getAdminCatalog, getCustomerCatalog } from './catalogService';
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
  updateProfile,
  upsertDefaultAddress,
  USERS_STORAGE_KEY,
  validatePayout,
} from './userService';
import type {
  BrandId,
  CollectionDetails,
  ConditionId,
  CustomerAccount,
  DubaiArea,
  InquiryPhoneItem,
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
  ValuationBreakdown,
} from '../types/buyback';
import { MAX_PHONES_PER_ORDER } from '../types/buyback';

export const SUBMISSIONS_STORAGE_KEY = 'arsouq_submissions_v3';

/** Inquiries in these states can still be updated/cancelled by the customer. */
export const CUSTOMER_EDITABLE_STATUSES: SubmissionStatus[] = [
  'new_inquiry',
  'contacted',
  'collection_arranged',
];
export const ACTIVE_STATUSES: SubmissionStatus[] = [
  'new_inquiry',
  'contacted',
  'collection_arranged',
];

const DEDUPE_WINDOW_MS = 24 * 3_600_000;

function clampQuantity(qty: number): number {
  return Math.min(MAX_PHONES_PER_ORDER, Math.max(1, Math.floor(qty || 1)));
}

function normalizeTotalQuantity(qty: number): number {
  return Math.max(1, Math.floor(qty || 1));
}

function mapLegacyStatus(rawStatus: string): SubmissionStatus {
  switch (rawStatus) {
    case 'new_inquiry':
    case 'contacted':
    case 'collection_arranged':
    case 'completed':
    case 'cancelled':
      return rawStatus;
    case 'agent_quote_pending':
      return 'new_inquiry';
    case 'pending_pickup':
    case 'inspecting':
      return 'collection_arranged';
    default:
      return 'new_inquiry';
  }
}

function normalizeValuation(rawVal: Partial<ValuationBreakdown> | undefined): ValuationBreakdown {
  const storageBase = typeof rawVal?.storageBaseAed === 'number' ? rawVal.storageBaseAed : 0;
  const regularUnit =
    typeof rawVal?.regularUnitPriceAed === 'number'
      ? rawVal.regularUnitPriceAed
      : storageBase;

  const cleanLineItems = Array.isArray(rawVal?.lineItems)
    ? rawVal.lineItems.filter(
        (item) => item && item.id !== 'special-offer' && (item.kind as string) !== 'offer'
      )
    : [];

  return {
    currency: 'AED',
    isAgentQuote: Boolean(rawVal?.isAgentQuote),
    appliedTierId: rawVal?.appliedTierId ?? 'zero-scratch',
    appliedTierTitle: rawVal?.appliedTierTitle ?? 'Flawless',
    maxPossibleAed: typeof rawVal?.maxPossibleAed === 'number' ? rawVal.maxPossibleAed : storageBase,
    storageBaseAed: storageBase,
    regularUnitPriceAed: regularUnit,
    phoneTypeId: rawVal?.phoneTypeId,
    phoneTypeName: rawVal?.phoneTypeName,
    typeAdjustmentAed: rawVal?.typeAdjustmentAed,
    phoneStyleId: rawVal?.phoneStyleId,
    phoneStyleName: rawVal?.phoneStyleName,
    styleAdjustmentAed: rawVal?.styleAdjustmentAed,
    deductionAed: typeof rawVal?.deductionAed === 'number' ? rawVal.deductionAed : 0,
    deductionSourceLabel: rawVal?.deductionSourceLabel,
    unitEstimateAed: typeof rawVal?.unitEstimateAed === 'number' ? rawVal.unitEstimateAed : 0,
    quantity: normalizeTotalQuantity(rawVal?.quantity ?? 1),
    finalEstimateAed: typeof rawVal?.finalEstimateAed === 'number' ? rawVal.finalEstimateAed : 0,
    lineItems: cleanLineItems,
  };
}

function normalizeRecord(raw: SellSubmissionRecord): SellSubmissionRecord {
  const status = mapLegacyStatus(raw.status as string);
  const defaultPayout: PayoutStatus =
    raw.payoutStatus ?? (status === 'completed' ? 'paid' : 'unpaid');

  const rawHistory = Array.isArray(raw.statusHistory) ? raw.statusHistory : [];
  const defaultHistory: StatusHistoryEntry[] =
    rawHistory.length > 0
      ? rawHistory.map((h) => ({ ...h, status: mapLegacyStatus(h.status as string) }))
      : [{ status, atIso: raw.createdAtIso, note: 'Inquiry submitted' }];

  const contactName = (raw.contactName || raw.seller?.fullName || '').trim();
  const contactPhone = (raw.contactPhone || raw.seller?.phoneE164 || '').trim();

  const legacyHasAddress = Boolean(raw.seller?.address?.building?.trim());
  const collectionSubmitted =
    typeof raw.collectionSubmitted === 'boolean'
      ? raw.collectionSubmitted
      : legacyHasAddress || Boolean(raw.collectionDetails?.address?.trim());

  let collectionDetails: CollectionDetails | undefined = raw.collectionDetails;
  if (!collectionDetails && collectionSubmitted && raw.seller?.address) {
    collectionDetails = {
      shopNumber: raw.collectionDetails?.shopNumber || raw.saleDetails?.shopNumber || raw.seller.address.shopNumber || '',
      area: isDubaiArea(raw.seller.address.area) ? raw.seller.address.area : DEFAULT_DUBAI_AREA,
      city: raw.seller.address.area || DEFAULT_DUBAI_AREA,
      country: raw.seller.address.country || DEFAULT_COUNTRY,
      address: [raw.seller.address.flat, raw.seller.address.building, raw.seller.address.street]
        .filter(Boolean)
        .join(', '),
      landmark: raw.seller.address.landmark,
      preferredDate: raw.saleDetails?.pickupDate,
      preferredWindow: raw.saleDetails?.pickupWindow,
      notes: raw.saleDetails?.notes,
      submittedAtIso: raw.updatedAtIso || raw.createdAtIso,
    };
  }

  return {
    ...raw,
    status,
    contactName,
    contactPhone,
    valuation: normalizeValuation(raw.valuation),
    items: Array.isArray(raw.items)
      ? raw.items.map((it) => ({
          ...it,
          inspectionRemarks: it.inspectionRemarks?.trim() || undefined,
        }))
      : raw.items,
    inspectionRemarks: raw.inspectionRemarks?.trim() || undefined,
    saleDetails: {
      quantity: normalizeTotalQuantity(raw.saleDetails?.quantity ?? 1),
      shopNumber: raw.saleDetails?.shopNumber || collectionDetails?.shopNumber || undefined,
      pickupDate: raw.saleDetails?.pickupDate || collectionDetails?.preferredDate || undefined,
      pickupWindow: raw.saleDetails?.pickupWindow || collectionDetails?.preferredWindow || undefined,
      notes: raw.saleDetails?.notes || collectionDetails?.notes || undefined,
    },
    collectionSubmitted,
    collectionDetails,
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
  let ref = `INQ-${randomDigits(6)}`;
  while (refs.has(ref)) ref = `INQ-${randomDigits(6)}`;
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

/** Customer-safe lookup: returns null unless the inquiry belongs to the user. */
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
  return 'Cash at collection';
}

export function buildSellerSnapshot(
  user: CustomerAccount,
  address: Omit<SavedAddress, 'id' | 'isDefault'>,
  contactOverride?: { fullName?: string; phoneE164?: string }
): SellerSnapshot {
  return {
    userId: user.id,
    fullName: contactOverride?.fullName?.trim() || user.fullName,
    phoneE164: contactOverride?.phoneE164?.trim() || user.phoneE164,
    email: user.email,
    address: {
      shopNumber: address.shopNumber?.trim() || undefined,
      area: address.area,
      building: address.building.trim(),
      flat: address.flat?.trim() || undefined,
      street: address.street?.trim() || undefined,
      landmark: address.landmark?.trim() || undefined,
    },
  };
}

export function buildInquiryFingerprint(input: {
  brandId: string;
  modelId: string;
  storage: string;
  phoneTypeId?: string;
  phoneStyleId?: string;
  conditionId: ConditionId;
}): string {
  return [
    input.brandId,
    input.modelId,
    input.storage,
    input.phoneTypeId || '',
    input.phoneStyleId || '',
    input.conditionId,
  ]
    .join('|')
    .toLowerCase();
}

// ---------------------------------------------------------------------------
// Customer summaries (admin "Customers" tab)
// ---------------------------------------------------------------------------

export interface CustomerSummary {
  userId: string;
  user: CustomerAccount | null;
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
  conversionPct: number;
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
      displayName:
        user?.fullName ??
        latestOrder?.contactName ??
        latestOrder?.seller.fullName ??
        'Unknown customer',
      phoneE164:
        user?.phoneE164 ??
        latestOrder?.contactPhone ??
        latestOrder?.seller.phoneE164 ??
        '',
      area:
        latestOrder?.collectionDetails?.area ??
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
      quotesLast24h: userQuotes.filter(
        (q) => now - new Date(q.createdAtIso).getTime() < 86_400_000
      ).length,
      conversionPct:
        quoteCount > 0
          ? Math.min(100, Math.round((nonCancelledOrders / quoteCount) * 100))
          : nonCancelledOrders > 0
            ? 100
            : 0,
      isPriceChecker:
        quoteCount >= SECURITY_RULES.quotes.priceCheckerQuoteThreshold &&
        nonCancelledOrders === 0,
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
// Connected Customer Inquiry Workflow (guarded + deduplicated)
// ---------------------------------------------------------------------------

export interface InquiryItemDraftInput {
  id?: string;
  brandId: BrandId | 'other';
  brandName: string;
  modelId: string;
  modelName: string;
  customDeviceName?: string;
  variantId?: string | null;
  storage: StorageCapacity | 'Custom';
  colorName: string;
  phoneTypeId?: string;
  phoneStyleId?: string;
  conditionId: ConditionId;
  quantity?: number;
  photos?: string[];
  inspectionRemarks?: string;
}

export interface CreateOrUpdateInquiryInput extends InquiryItemDraftInput {
  activeInquiryRef?: string | null;
  contactName: string;
  contactPhone: string;
  extraItems?: InquiryItemDraftInput[];
  devicePhotos?: string[];
  inspectionRemarks?: string;
}

/**
 * Step 4 (Pre-Price Inquiry Gate):
 * Immediately creates a New Inquiry in the admin dashboard when the customer
 * submits their Full Name + Contact Phone, BEFORE showing prices.
 *
 * Deduplication guarantees:
 * 1. If `activeInquiryRef` belongs to the signed-in customer and is still open,
 *    updates that exact record in place.
 * 2. Otherwise, if an open unsubmitted inquiry (`collectionSubmitted === false`,
 *    `status === 'new_inquiry'`) for the same phone fingerprint exists within
 *    the last 24 hours, reuses and updates it in place.
 * 3. Only creates a new `INQ-XXXXXX` inquiry when none matches.
 */
export function createOrUpdateCustomerInquiry(
  input: CreateOrUpdateInquiryInput
): SellSubmissionRecord {
  const user = assertCustomerSession();
  const catalog = getCustomerCatalog();

  const trimmedName = input.contactName.trim();
  if (trimmedName.length < 2) {
    throw new Error('Please enter your full name.');
  }
  const normalizedPhone = normalizeUaeMobile(input.contactPhone);
  if (!normalizedPhone) {
    throw new Error('Please enter a valid UAE contact phone number.');
  }

  const buildItem = (spec: InquiryItemDraftInput, idx: number): InquiryPhoneItem => {
    const qty = clampQuantity(spec.quantity ?? 1);
    const isCustomItem = spec.brandId === 'other' || spec.modelId === 'other-device';
    const m = isCustomItem ? null : catalog.models.find((x) => x.id === spec.modelId) ?? null;
    const pType = spec.phoneTypeId
      ? catalog.phoneTypes.find((t) => t.id === spec.phoneTypeId) ?? null
      : null;
    const pStyle = spec.phoneStyleId
      ? catalog.phoneStyles.find((s) => s.id === spec.phoneStyleId) ?? null
      : null;
    const itemVal = calculateCatalogValuation({
      catalog,
      model: m,
      variantIdOrCapacity: spec.variantId || spec.storage,
      phoneTypeId: pType?.id ?? null,
      phoneStyleId: pStyle?.id ?? null,
      conditionId: isCustomItem ? 'others-agent' : spec.conditionId,
      quantity: qty,
    });
    return {
      id: spec.id || `item_${idx}_${randomDigits(4)}`,
      brandId: m ? m.brandId : spec.brandId,
      brandName: spec.brandName || (m ? m.brandId : 'Other'),
      modelId: m ? m.id : 'other-device',
      modelName: m
        ? m.name
        : spec.customDeviceName?.trim() || spec.modelName || 'Unlisted Phone',
      storage: m ? spec.storage : 'Custom',
      colorName: spec.colorName?.trim() || 'Standard',
      phoneTypeId: pType?.id,
      phoneTypeName: pType?.name,
      phoneStyleId: pStyle?.id,
      phoneStyleName: pStyle?.name,
      conditionId: itemVal.appliedTierId,
      conditionTitle: itemVal.appliedTierTitle,
      quantity: qty,
      valuation: itemVal,
      photos: spec.photos?.slice(0, 3),
      inspectionRemarks: spec.inspectionRemarks?.trim() || undefined,
    };
  };

  const allItems: InquiryPhoneItem[] = [
    buildItem(input, 0),
    ...(input.extraItems ?? []).map((item, i) => buildItem(item, i + 1)),
  ];

  const primaryItem = allItems[0];
  const phoneType = primaryItem.phoneTypeId
    ? catalog.phoneTypes.find((t) => t.id === primaryItem.phoneTypeId) ?? null
    : null;
  const phoneStyle = primaryItem.phoneStyleId
    ? catalog.phoneStyles.find((s) => s.id === primaryItem.phoneStyleId) ?? null
    : null;

  const totalLotQuantity = allItems.reduce((sum, it) => sum + it.quantity, 0);
  const totalLotEstimate = allItems.reduce(
    (sum, it) => sum + (it.valuation.isAgentQuote ? 0 : it.valuation.finalEstimateAed),
    0
  );
  const anyAgentQuote = allItems.some((it) => it.valuation.isAgentQuote);

  const valuation: ValuationBreakdown =
    allItems.length === 1
      ? primaryItem.valuation
      : {
          ...primaryItem.valuation,
          isAgentQuote: anyAgentQuote && totalLotEstimate === 0,
          quantity: totalLotQuantity,
          finalEstimateAed: totalLotEstimate,
          lineItems: allItems.map((it) => ({
            id: it.id,
            label: `${it.modelName}${it.storage !== 'Custom' ? ` (${it.storage})` : ''} – ${it.quantity}x`,
            detail: [it.phoneTypeName, it.phoneStyleName, it.conditionTitle]
              .filter(Boolean)
              .join(' · '),
            amountAed: it.valuation.finalEstimateAed,
            kind: 'base' as const,
          })),
        };

  const mergedPhotos = (input.devicePhotos ?? primaryItem.photos ?? []).slice(0, 3);
  const explicitRemarks =
    input.inspectionRemarks !== undefined
      ? input.inspectionRemarks.trim() || undefined
      : undefined;
  const resolvedRemarks =
    input.inspectionRemarks !== undefined
      ? explicitRemarks
      : primaryItem.inspectionRemarks;
  const model = primaryItem.modelId === 'other-device'
    ? null
    : catalog.models.find((m) => m.id === primaryItem.modelId) ?? null;
  const quantity = totalLotQuantity;

  const fingerprint = allItems
    .map((it) =>
      buildInquiryFingerprint({
        brandId: it.brandId,
        modelId: it.modelId,
        storage: it.storage,
        phoneTypeId: it.phoneTypeId,
        phoneStyleId: it.phoneStyleId,
        conditionId: it.conditionId,
      })
    )
    .join(';;');

  const records = listSavedSubmissions();
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  // Save name on customer profile if empty (never mutates verified login phone).
  if (!user.fullName || user.fullName.trim().length < 2) {
    updateProfile(user.id, { fullName: trimmedName });
  }

  // Lookup existing inquiry to prevent duplicates
  let targetIdx = -1;
  if (input.activeInquiryRef) {
    targetIdx = records.findIndex(
      (r) =>
        r.referenceCode === input.activeInquiryRef &&
        r.userId === user.id &&
        r.status !== 'completed' &&
        r.status !== 'cancelled'
    );
  }
  if (targetIdx === -1) {
    targetIdx = records.findIndex((r) => {
      if (r.userId !== user.id) return false;
      if (r.collectionSubmitted) return false;
      if (r.status !== 'new_inquiry') return false;
      if (r.inquiryFingerprint !== fingerprint) return false;
      const age = now - new Date(r.createdAtIso).getTime();
      return age <= DEDUPE_WINDOW_MS;
    });
  }

  const defaultAddr = user.addresses.find((a) => a.isDefault) ?? user.addresses[0];
  const fallbackAddr: Omit<SavedAddress, 'id' | 'isDefault'> = defaultAddr
    ? {
        shopNumber: defaultAddr.shopNumber,
        area: isDubaiArea(defaultAddr.area) ? defaultAddr.area : DEFAULT_DUBAI_AREA,
        building: defaultAddr.building ?? '',
        flat: defaultAddr.flat,
        street: defaultAddr.street,
        landmark: defaultAddr.landmark,
      }
    : { area: DEFAULT_DUBAI_AREA, building: '' };

  if (targetIdx >= 0) {
    const prev = records[targetIdx];
    const specChanged =
      prev.modelId !== (model ? model.id : 'other-device') ||
      prev.storage !== input.storage ||
      prev.phoneTypeId !== phoneType?.id ||
      prev.phoneStyleId !== phoneStyle?.id ||
      prev.conditionId !== valuation.appliedTierId ||
      prev.valuation.finalEstimateAed !== valuation.finalEstimateAed ||
      prev.saleDetails.quantity !== quantity ||
      (prev.items?.length ?? 1) !== allItems.length;

    const history = prev.statusHistory ?? [];
    const nextHistory: StatusHistoryEntry[] = specChanged
      ? [
          ...history,
          {
            status: prev.status,
            atIso: nowIso,
            note: `Inquiry updated (${model ? model.name : input.customDeviceName || input.modelName}, ${input.storage}${quantity > 1 ? ` × ${quantity}` : ''})`,
          },
        ]
      : history;

    const updated = normalizeRecord({
      ...prev,
      updatedAtIso: nowIso,
      contactName: trimmedName,
      contactPhone: normalizedPhone,
      brandId: model ? model.brandId : input.brandId,
      brandName: input.brandName || (model ? model.brandId : 'Other'),
      modelId: model ? model.id : 'other-device',
      modelName: model
        ? model.name
        : input.customDeviceName?.trim() || input.modelName || 'Unlisted Phone',
      storage: model ? input.storage : 'Custom',
      colorName: input.colorName?.trim() || 'Standard',
      phoneTypeId: phoneType?.id,
      phoneTypeName: phoneType?.name,
      phoneStyleId: phoneStyle?.id,
      phoneStyleName: phoneStyle?.name,
      conditionId: valuation.appliedTierId,
      conditionTitle: valuation.appliedTierTitle,
      valuation,
      items: allItems,
      devicePhotos: mergedPhotos.length > 0 ? mergedPhotos : prev.devicePhotos,
      inspectionRemarks:
        input.inspectionRemarks !== undefined
          ? resolvedRemarks
          : resolvedRemarks ?? prev.inspectionRemarks,
      inquiryFingerprint: fingerprint,
      seller: {
        ...prev.seller,
        fullName: trimmedName,
        phoneE164: normalizedPhone,
      },
      saleDetails: {
        ...prev.saleDetails,
        quantity,
      },
      statusHistory: nextHistory,
    });

    const next = [...records];
    next[targetIdx] = updated;
    persistSubmissions(next);
    return updated;
  }

  const created = normalizeRecord({
    referenceCode: newReferenceCode(records),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    status: 'new_inquiry',
    userId: user.id,
    contactName: trimmedName,
    contactPhone: normalizedPhone,
    brandId: model ? model.brandId : input.brandId,
    brandName: input.brandName || (model ? model.brandId : 'Other'),
    modelId: model ? model.id : 'other-device',
    modelName: model
      ? model.name
      : input.customDeviceName?.trim() || input.modelName || 'Unlisted Phone',
    storage: model ? input.storage : 'Custom',
    colorName: input.colorName?.trim() || 'Standard',
    phoneTypeId: phoneType?.id,
    phoneTypeName: phoneType?.name,
    phoneStyleId: phoneStyle?.id,
    phoneStyleName: phoneStyle?.name,
    conditionId: valuation.appliedTierId,
    conditionTitle: valuation.appliedTierTitle,
    valuation,
    items: allItems,
    devicePhotos: mergedPhotos.length > 0 ? mergedPhotos : undefined,
    inspectionRemarks: resolvedRemarks,
    seller: buildSellerSnapshot(user, fallbackAddr, {
      fullName: trimmedName,
      phoneE164: normalizedPhone,
    }),
    payout: user.payout ?? { method: 'cash' },
    saleDetails: { quantity },
    collectionSubmitted: false,
    inquiryFingerprint: fingerprint,
    payoutStatus: 'unpaid',
    statusHistory: [
      {
        status: 'new_inquiry',
        atIso: nowIso,
        note: 'Price inquiry submitted — customer contact captured before pricing',
      },
    ],
  });

  persistSubmissions([created, ...records]);
  return created;
}

export interface SubmitCollectionDetailsInput {
  contactName?: string;
  contactPhone?: string;
  shopNumber: string;
  area: DubaiArea;
  city?: string;
  country?: string;
  address: string;
  landmark?: string;
  mapsUrl?: string;
  coordinates?: { lat: number; lng: number };
  preferredDate?: string;
  preferredWindow?: PickupWindow;
  notes?: string;
  inspectionRemarks?: string;
  devicePhotos?: string[];
  payout: PayoutPreference;
  saveAsDefaultAddress?: boolean;
}

/**
 * Step 6 (Final Collection Details):
 * Updates the existing inquiry with Shop Number, Location (UAE, Oman, Qatar, etc.),
 * Address, and optional preferred pickup / shipping slot. Never requests an IMEI number.
 */
export function submitInquiryCollectionDetails(
  inquiryRef: string,
  details: SubmitCollectionDetailsInput
): { ok: boolean; error?: string; record?: SellSubmissionRecord } {
  const user = assertCustomerSession();
  const records = listSavedSubmissions();
  const idx = records.findIndex(
    (r) => r.referenceCode === inquiryRef && r.userId === user.id
  );
  if (idx === -1) {
    return { ok: false, error: 'Inquiry not found for your account.' };
  }

  const shopNumber = details.shopNumber.trim();
  const address = details.address.trim();
  const area = details.area.trim();
  const country = details.country?.trim() || DEFAULT_COUNTRY;
  const city = details.city?.trim() || area;
  if (!shopNumber) {
    return { ok: false, error: 'Please enter your shop, office, apartment, or villa number.' };
  }
  if (!isDubaiArea(area)) {
    return { ok: false, error: 'Please enter your city.' };
  }
  if (address.length < 3) {
    return { ok: false, error: 'Please enter your street name.' };
  }
  const payoutErr = validatePayout(details.payout);
  if (payoutErr) {
    return { ok: false, error: payoutErr };
  }

  const nowIso = new Date().toISOString();
  const prev = records[idx];
  const cleanPayoutVal = cleanPayout(details.payout);

  let nextContactName = prev.contactName;
  if (details.contactName !== undefined) {
    const trimmedName = details.contactName.trim();
    if (trimmedName.length < 2) {
      return { ok: false, error: 'Please enter your full name.' };
    }
    nextContactName = trimmedName;
  }

  let nextContactPhone = prev.contactPhone;
  if (details.contactPhone !== undefined) {
    const normalizedPhone = normalizeUaeMobile(details.contactPhone);
    if (!normalizedPhone) {
      return { ok: false, error: 'Please enter a valid WhatsApp / mobile number.' };
    }
    nextContactPhone = normalizedPhone;
  }

  const collectionDetails: CollectionDetails = {
    shopNumber,
    area,
    city,
    country,
    address,
    landmark: details.landmark?.trim() || undefined,
    mapsUrl: details.mapsUrl?.trim() || undefined,
    coordinates: details.coordinates,
    preferredDate: details.preferredDate || undefined,
    preferredWindow: details.preferredWindow || undefined,
    notes: details.notes?.trim() || undefined,
    submittedAtIso: nowIso,
  };

  const sellerAddress: Omit<SavedAddress, 'id' | 'isDefault'> = {
    shopNumber,
    area,
    country,
    building: address,
    landmark: details.landmark?.trim() || undefined,
  };

  const updated = normalizeRecord({
    ...prev,
    updatedAtIso: nowIso,
    contactName: nextContactName,
    contactPhone: nextContactPhone,
    collectionSubmitted: true,
    collectionDetails,
    devicePhotos:
      details.devicePhotos && details.devicePhotos.length > 0
        ? details.devicePhotos.slice(0, 3)
        : prev.devicePhotos,
    inspectionRemarks:
      details.inspectionRemarks !== undefined
        ? details.inspectionRemarks.trim() || undefined
        : prev.inspectionRemarks,
    payout: cleanPayoutVal,
    seller: {
      ...prev.seller,
      fullName: nextContactName,
      phoneE164: nextContactPhone,
      address: sellerAddress,
    },
    saleDetails: {
      ...prev.saleDetails,
      shopNumber,
      pickupDate: details.preferredDate || prev.saleDetails.pickupDate,
      pickupWindow: details.preferredWindow || prev.saleDetails.pickupWindow,
      notes: details.notes?.trim() || undefined,
    },
    statusHistory: [
      ...(prev.statusHistory ?? []),
      {
        status: prev.status,
        atIso: nowIso,
        note: `Collection details submitted (${shopNumber}, ${area}, ${country})`,
      },
    ],
  });

  const next = [...records];
  next[idx] = updated;
  persistSubmissions(next);

  if (details.saveAsDefaultAddress) {
    upsertDefaultAddress(user.id, sellerAddress);
  }

  return { ok: true, record: updated };
}

// ---------------------------------------------------------------------------
// Customer-side mutations
// ---------------------------------------------------------------------------

type CustomerActionResult = { ok: boolean; error?: string; record?: SellSubmissionRecord };

function customerEditable(
  referenceCode: string,
  userId: string
): { record: SellSubmissionRecord | null; error?: string } {
  const record = getSubmissionForUser(referenceCode, userId);
  if (!record) return { record: null, error: 'Inquiry not found.' };
  if (!CUSTOMER_EDITABLE_STATUSES.includes(record.status)) {
    return { record: null, error: 'This inquiry can no longer be changed.' };
  }
  return { record };
}

function mutateRecordInternal(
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

export function cancelOrderByCustomer(
  referenceCode: string,
  userId: string,
  reason?: string
): CustomerActionResult {
  const user = assertCustomerSession();
  if (user.id !== userId) return { ok: false, error: 'Unauthorized.' };
  const { record, error } = customerEditable(referenceCode, user.id);
  if (!record) return { ok: false, error };
  const updated = mutateRecordInternal(
    referenceCode,
    { status: 'cancelled', cancelledBy: 'customer' },
    reason?.trim() ? `Cancelled by customer: ${reason.trim()}` : 'Cancelled by customer'
  );
  return updated ? { ok: true, record: updated } : { ok: false, error: 'Unable to cancel inquiry.' };
}

export function rescheduleOrderPickup(
  referenceCode: string,
  userId: string,
  pickupDate: string,
  pickupWindow?: PickupWindow
): CustomerActionResult {
  const user = assertCustomerSession();
  if (user.id !== userId) return { ok: false, error: 'Unauthorized.' };
  const { record, error } = customerEditable(referenceCode, user.id);
  if (!record) return { ok: false, error };
  const isValidDate = pickupWindow
    ? isPickupSlotInFuture(pickupDate, pickupWindow)
    : isPickupDateInFuture(pickupDate);
  if (!isValidDate) {
    return { ok: false, error: 'Choose a collection date starting from tomorrow.' };
  }
  const updated = mutateRecordInternal(
    referenceCode,
    {
      saleDetails: { ...record.saleDetails, pickupDate, pickupWindow },
      collectionDetails: record.collectionDetails
        ? {
            ...record.collectionDetails,
            preferredDate: pickupDate,
            preferredWindow: pickupWindow,
          }
        : undefined,
    },
    `Collection rescheduled by customer to ${pickupDate}${pickupWindow ? ` (${pickupWindow})` : ''}`
  );
  return updated ? { ok: true, record: updated } : { ok: false, error: 'Unable to reschedule.' };
}

export function changeOrderPayout(
  referenceCode: string,
  userId: string,
  payout: PayoutPreference
): CustomerActionResult {
  const user = assertCustomerSession();
  if (user.id !== userId) return { ok: false, error: 'Unauthorized.' };
  const record = getSubmissionForUser(referenceCode, user.id);
  if (!record) return { ok: false, error: 'Inquiry not found.' };
  if (record.status === 'cancelled' || (record.payoutStatus ?? 'unpaid') === 'paid') {
    return { ok: false, error: 'Payout can no longer be changed for this inquiry.' };
  }
  const validation = validatePayout(payout);
  if (validation) return { ok: false, error: validation };
  const clean = cleanPayout(payout);
  const updated = mutateRecordInternal(
    referenceCode,
    { payout: clean },
    `Payout method changed by customer to ${clean.method === 'bank' ? 'bank transfer' : 'cash at collection'}`
  );
  return updated ? { ok: true, record: updated } : { ok: false, error: 'Unable to update payout.' };
}

export function respondToAdminOffer(
  referenceCode: string,
  userId: string,
  decision: 'accepted' | 'declined',
  note?: string
): CustomerActionResult {
  const user = assertCustomerSession();
  if (user.id !== userId) return { ok: false, error: 'Unauthorized.' };
  const record = getSubmissionForUser(referenceCode, user.id);
  if (!record) return { ok: false, error: 'Inquiry not found.' };
  if (typeof record.adminFinalOfferAed !== 'number') {
    return { ok: false, error: 'No updated offer to respond to.' };
  }
  const nowIso = new Date().toISOString();
  const updated = mutateRecordInternal(
    referenceCode,
    {
      offerResponse: {
        status: decision,
        respondedAtIso: nowIso,
        customerNote: note?.trim() || undefined,
      },
    },
    decision === 'accepted'
      ? `Customer accepted updated offer of AED ${record.adminFinalOfferAed.toLocaleString('en-US')}`
      : `Customer declined updated offer${note?.trim() ? `: ${note.trim()}` : ''}`
  );
  return updated ? { ok: true, record: updated } : { ok: false, error: 'Could not save response.' };
}

export function getCustomerHistoryStats(
  records: SellSubmissionRecord[],
  userId: string
): { totalInquiries: number; completedCount: number; lifetimeAed: number } {
  const mine = records.filter((r) => r.userId === userId);
  const completed = mine.filter((r) => r.status === 'completed');
  const lifetimeAed = completed.reduce((sum, r) => sum + getEffectiveOfferAed(r), 0);
  return {
    totalInquiries: mine.length,
    completedCount: completed.length,
    lifetimeAed,
  };
}

export function deleteCustomerAccount(userId: string): { ok: boolean; error?: string } {
  const user = assertCustomerSession();
  if (user.id !== userId) return { ok: false, error: 'Unauthorized.' };
  const records = listSavedSubmissions();
  const active = records.filter((r) => r.userId === userId && ACTIVE_STATUSES.includes(r.status));
  if (active.length > 0) {
    return {
      ok: false,
      error: `You have ${active.length} active inquir${active.length === 1 ? 'y' : 'ies'}. Cancel or complete ${active.length === 1 ? 'it' : 'them'} first.`,
    };
  }
  const anonymised = records.map((r) =>
    r.userId === userId
      ? {
          ...r,
          contactName: 'Deleted account',
          contactPhone: '',
          seller: {
            userId: r.seller.userId,
            fullName: 'Deleted account',
            phoneE164: '',
            address: { area: r.seller.address.area, building: '' },
          },
          collectionDetails: r.collectionDetails
            ? { ...r.collectionDetails, address: '', shopNumber: '' }
            : undefined,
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
// Admin mutations (all guarded with assertAdminSession)
// ---------------------------------------------------------------------------

export function updateSubmission(
  referenceCode: string,
  patch: Partial<SellSubmissionRecord>,
  historyNote?: string
): SellSubmissionRecord | null {
  assertAdminSession();
  const prev = getSubmission(referenceCode);
  let enrichedPatch = patch;
  if (
    prev &&
    'adminFinalOfferAed' in patch &&
    typeof patch.adminFinalOfferAed === 'number' &&
    patch.adminFinalOfferAed !== prev.adminFinalOfferAed &&
    patch.offerResponse === undefined
  ) {
    enrichedPatch = {
      ...patch,
      offerResponse: { status: 'pending' },
    };
  }
  return mutateRecordInternal(referenceCode, enrichedPatch, historyNote);
}

export function bulkUpdateSubmissionStatus(
  referenceCodes: string[],
  status: SubmissionStatus,
  note?: string
): SellSubmissionRecord[] {
  assertAdminSession();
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
  assertAdminSession();
  const next = listSavedSubmissions().filter((r) => r.referenceCode !== referenceCode);
  persistSubmissions(next);
  return next;
}

export function deleteSubmissionsBulk(referenceCodes: string[]): SellSubmissionRecord[] {
  assertAdminSession();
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
  phoneTypeId?: string;
  phoneStyleId?: string;
  conditionId: ConditionId;
  quantity: number;
  shopNumber?: string;
  pickupDate?: string;
  pickupWindow?: PickupWindow;
  status: SubmissionStatus;
  payout: PayoutPreference;
  adminFinalOfferAed?: number;
  expectedResaleAed?: number;
  assignedCourier?: string;
  payoutStatus?: PayoutStatus;
  payoutReference?: string;
  notes?: string;
  inspectionRemarks?: string;
  internalNotes?: string;
  customer: {
    userId?: string;
    fullName: string;
    phoneE164: string;
    email?: string;
    address: Omit<SavedAddress, 'id' | 'isDefault'>;
  };
}

export function createAdminSubmission(input: AdminCreateOrderInput): SellSubmissionRecord {
  assertAdminSession();
  const nowIso = new Date().toISOString();
  const existing = listSavedSubmissions();
  const catalog = getAdminCatalog();

  let user: CustomerAccount | null = input.customer.userId
    ? getUserById(input.customer.userId)
    : null;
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

  const model = input.isCustomDevice
    ? null
    : catalog.models.find((m) => m.id === input.modelId) ?? null;
  const brand =
    input.brandId === 'other'
      ? null
      : catalog.brands.find((b) => b.id === input.brandId) ?? null;
  const phoneType = input.phoneTypeId
    ? catalog.phoneTypes.find((t) => t.id === input.phoneTypeId) ?? null
    : null;
  const phoneStyle = input.phoneStyleId
    ? catalog.phoneStyles.find((s) => s.id === input.phoneStyleId) ?? null
    : null;
  const tier = catalog.conditionTiers.find((t) => t.id === input.conditionId);
  const quantity = clampQuantity(input.quantity);

  const valuation = calculateCatalogValuation({
    catalog,
    model,
    variantIdOrCapacity: input.storage === 'Custom' ? null : input.storage,
    phoneTypeId: phoneType?.id ?? null,
    phoneStyleId: phoneStyle?.id ?? null,
    conditionId: input.isCustomDevice ? 'others-agent' : input.conditionId,
    quantity,
  });

  const shopNumber = input.shopNumber?.trim() || input.customer.address.shopNumber?.trim() || '';
  const hasCollection = Boolean(shopNumber || input.customer.address.building?.trim());

  const seller = buildSellerSnapshot(
    {
      ...user,
      fullName: input.customer.fullName.trim() || user.fullName,
      email: input.customer.email?.trim() || user.email,
    },
    { ...input.customer.address, shopNumber: shopNumber || undefined },
    { fullName: input.customer.fullName.trim(), phoneE164: input.customer.phoneE164 }
  );

  const collectionDetails: CollectionDetails | undefined = hasCollection
    ? {
        shopNumber,
        area: input.customer.address.area,
        city: input.customer.address.area,
        country: input.customer.address.country || DEFAULT_COUNTRY,
        address: input.customer.address.building?.trim() || input.customer.address.area,
        landmark: input.customer.address.landmark?.trim() || undefined,
        preferredDate: input.pickupDate || undefined,
        preferredWindow: input.pickupWindow || undefined,
        notes: input.notes?.trim() || undefined,
        submittedAtIso: nowIso,
      }
    : undefined;

  const record: SellSubmissionRecord = normalizeRecord({
    referenceCode: newReferenceCode(existing),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    status: input.status,
    userId: user.id,
    contactName: input.customer.fullName.trim() || user.fullName,
    contactPhone: input.customer.phoneE164,
    brandId: input.isCustomDevice ? 'other' : brand?.id ?? 'other',
    brandName: input.isCustomDevice ? 'Other' : brand?.name ?? 'Other',
    modelId: model ? model.id : 'other-device',
    modelName: model
      ? model.name
      : input.customDeviceName?.trim() || 'Unlisted phone',
    storage: model ? input.storage : 'Custom',
    colorName: input.colorName.trim() || 'Standard',
    phoneTypeId: phoneType?.id,
    phoneTypeName: phoneType?.name,
    phoneStyleId: phoneStyle?.id,
    phoneStyleName: phoneStyle?.name,
    conditionId: input.isCustomDevice ? 'others-agent' : input.conditionId,
    conditionTitle: input.isCustomDevice
      ? 'Others — Agent Review'
      : tier?.title ?? valuation.appliedTierTitle,
    valuation,
    seller,
    payout: cleanPayout(input.payout),
    saleDetails: {
      quantity,
      shopNumber: shopNumber || undefined,
      pickupDate: input.pickupDate || undefined,
      pickupWindow: input.pickupWindow || undefined,
      notes: input.notes?.trim() || undefined,
    },
    collectionSubmitted: hasCollection,
    collectionDetails,
    adminFinalOfferAed: input.adminFinalOfferAed,
    expectedResaleAed: input.expectedResaleAed,
    assignedCourier: input.assignedCourier?.trim() || undefined,
    payoutStatus: input.payoutStatus ?? (input.status === 'completed' ? 'paid' : 'unpaid'),
    payoutReference: input.payoutReference?.trim() || undefined,
    inspectionRemarks: input.inspectionRemarks?.trim() || undefined,
    internalNotes: input.internalNotes?.trim() || undefined,
    idVerified: input.status === 'completed',
    activationLockOff: input.status === 'completed',
    dataErased: input.status === 'completed',
    statusHistory: [
      {
        status: input.status,
        atIso: nowIso,
        note: 'Logged manually from Admin Dashboard',
      },
    ],
  });

  persistSubmissions([record, ...existing]);
  return record;
}

// ---------------------------------------------------------------------------
// Demo data (ZERO IMEI fields)
// ---------------------------------------------------------------------------

export function seedDemoSubmissions(): SellSubmissionRecord[] {
  assertAdminSession();
  const catalog = getAdminCatalog();
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();
  const dayKey = (offsetDays: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offsetDays);
    return toLocalDateKey(d);
  };
  const findModel = (id: string) =>
    catalog.models.find((m) => m.id === id) ?? catalog.models[0];
  const brandName = (id: BrandId) =>
    catalog.brands.find((b) => b.id === id)?.name ?? id;

  const demoUsersSpec = [
    { phone: '+971501110001', name: 'Omar Al Hashimi', area: 'Dubai Marina' as DubaiArea, country: 'United Arab Emirates', shopNumber: '14', building: 'Marina Gate 2, Retail Arcade', email: 'omar.h@example.ae' },
    { phone: '+971551110002', name: 'Priya Nair', area: 'Abu Dhabi' as DubaiArea, country: 'United Arab Emirates', shopNumber: '208', building: 'Al Wahda Mobile Market' },
    { phone: '+96891110003', name: 'Tariq Al Balushi', area: 'Muscat' as DubaiArea, country: 'Oman', shopNumber: '7', building: 'Ruwi High Street Electronics' },
    { phone: '+97455110004', name: 'Hessa Al Thani', area: 'Doha' as DubaiArea, country: 'Qatar', shopNumber: '42', building: 'Al Gharrafa Mobile Souq', email: 'hessa.t@example.qa' },
    { phone: '+971581110005', name: 'Kevin L.', area: 'Deira' as DubaiArea, country: 'United Arab Emirates', shopNumber: '', building: '' },
  ];

  const existingUsersBefore = new Set(listUsers().map((u) => u.id));
  const users = demoUsersSpec.map((spec) =>
    createUser({
      phoneE164: spec.phone,
      fullName: spec.name,
      area: spec.area,
      email: spec.email,
      address: { shopNumber: spec.shopNumber || undefined, country: spec.country, building: spec.building },
      isDemo: true,
    })
  );
  const createdIds = users.filter((u) => !existingUsersBefore.has(u.id)).map((u) => u.id);
  if (createdIds.length > 0) {
    const all = listUsers().map((u) => (createdIds.includes(u.id) ? { ...u, isDemo: true } : u));
    writeJson(localStorage, USERS_STORAGE_KEY, all);
  }

  const [omar, priya, daniel, hessa, kevin] = users;

  const mkInquiry = (opts: {
    ref: string;
    user: CustomerAccount;
    modelId: string;
    storage: StorageCapacity;
    colorName: string;
    phoneTypeId?: string;
    phoneStyleId?: string;
    conditionId: ConditionId;
    qty?: number;
    createdHoursAgo: number;
    status: SubmissionStatus;
    collectionSubmitted: boolean;
    shopNumber?: string;
    address?: string;
    pickupOffsetDays?: number;
    window?: PickupWindow;
    payout?: PayoutPreference;
    payoutStatus?: PayoutStatus;
    adminFinalOfferAed?: number;
    courier?: string;
    history: StatusHistoryEntry[];
    inspectionRemarks?: string;
    internalNotes?: string;
  }): SellSubmissionRecord => {
    const model = findModel(opts.modelId);
    const phoneType = opts.phoneTypeId
      ? catalog.phoneTypes.find((t) => t.id === opts.phoneTypeId) ?? null
      : null;
    const phoneStyle = opts.phoneStyleId
      ? catalog.phoneStyles.find((s) => s.id === opts.phoneStyleId) ?? null
      : null;

    const valuation = calculateCatalogValuation({
      catalog,
      model,
      variantIdOrCapacity: opts.storage,
      phoneTypeId: phoneType?.id ?? null,
      phoneStyleId: phoneStyle?.id ?? null,
      conditionId: opts.conditionId,
      quantity: opts.qty ?? 1,
    });
    const baseAddr = opts.user.addresses[0];
    const completed = opts.status === 'completed';

    const collectionDetails: CollectionDetails | undefined = opts.collectionSubmitted
      ? {
          shopNumber: opts.shopNumber || baseAddr.shopNumber || '101',
          area: baseAddr.area,
          city: 'Dubai',
          address: opts.address || baseAddr.building || baseAddr.area,
          preferredDate:
            typeof opts.pickupOffsetDays === 'number' ? dayKey(opts.pickupOffsetDays) : undefined,
          preferredWindow: opts.window,
          submittedAtIso: hoursAgo(Math.max(0.2, opts.createdHoursAgo - 0.1)),
        }
      : undefined;

    return normalizeRecord({
      referenceCode: opts.ref,
      createdAtIso: hoursAgo(opts.createdHoursAgo),
      updatedAtIso: opts.history[opts.history.length - 1]?.atIso ?? hoursAgo(opts.createdHoursAgo),
      status: opts.status,
      userId: opts.user.id,
      contactName: opts.user.fullName,
      contactPhone: opts.user.phoneE164,
      brandId: model.brandId,
      brandName: brandName(model.brandId),
      modelId: model.id,
      modelName: model.name,
      storage: opts.storage,
      colorName: opts.colorName,
      phoneTypeId: phoneType?.id,
      phoneTypeName: phoneType?.name,
      phoneStyleId: phoneStyle?.id,
      phoneStyleName: phoneStyle?.name,
      conditionId: opts.conditionId,
      conditionTitle: valuation.appliedTierTitle,
      valuation,
      seller: buildSellerSnapshot(opts.user, {
        shopNumber: collectionDetails?.shopNumber,
        area: baseAddr.area,
        building: collectionDetails?.address ?? '',
      }),
      payout: opts.payout ?? { method: 'cash' },
      saleDetails: {
        quantity: opts.qty ?? 1,
        shopNumber: collectionDetails?.shopNumber,
        pickupDate: collectionDetails?.preferredDate,
        pickupWindow: collectionDetails?.preferredWindow,
      },
      collectionSubmitted: opts.collectionSubmitted,
      collectionDetails,
      adminFinalOfferAed: opts.adminFinalOfferAed,
      expectedResaleAed: Math.round(
        (opts.adminFinalOfferAed ?? valuation.finalEstimateAed) * 1.18
      ),
      assignedCourier: opts.courier,
      payoutStatus: opts.payoutStatus ?? (completed ? 'paid' : 'unpaid'),
      payoutReference:
        completed && opts.payoutStatus !== 'processing' ? `PAY-${randomDigits(6)}` : undefined,
      idVerified: completed,
      activationLockOff: completed,
      dataErased: completed,
      inspectionRemarks: opts.inspectionRemarks,
      internalNotes: opts.internalNotes,
      statusHistory: opts.history,
      isDemo: true,
    });
  };

  const demoOrders: SellSubmissionRecord[] = [
    mkInquiry({
      ref: 'INQ-900425',
      user: kevin,
      modelId: 'iphone-16-pro-max',
      storage: '256 GB',
      colorName: 'Desert Titanium',
      phoneTypeId: 'type-uae-tdra',
      phoneStyleId: 'style-pro',
      conditionId: 'zero-scratch',
      createdHoursAgo: 0.6,
      status: 'new_inquiry',
      collectionSubmitted: false,
      history: [
        {
          status: 'new_inquiry',
          atIso: hoursAgo(0.6),
          note: 'Price inquiry submitted — awaiting customer collection details',
        },
      ],
    }),
    mkInquiry({
      ref: 'INQ-900412',
      user: omar,
      modelId: 'iphone-16-pro-max',
      storage: '256 GB',
      colorName: 'Desert Titanium',
      phoneTypeId: 'type-uae-tdra',
      phoneStyleId: 'style-pro',
      conditionId: 'zero-scratch',
      createdHoursAgo: 3,
      status: 'contacted',
      collectionSubmitted: true,
      shopNumber: '14',
      address: 'Marina Gate 2, Retail Arcade',
      pickupOffsetDays: 1,
      window: 'morning',
      courier: 'Faisal K. (DXB-04)',
      history: [
        { status: 'new_inquiry', atIso: hoursAgo(3), note: 'Price inquiry submitted' },
        { status: 'contacted', atIso: hoursAgo(2), note: 'Called customer to confirm price & shop hours' },
      ],
    }),
    mkInquiry({
      ref: 'INQ-900398',
      user: priya,
      modelId: 'galaxy-s24-ultra',
      storage: '512 GB',
      colorName: 'Titanium Gray',
      phoneTypeId: 'type-standard',
      phoneStyleId: 'style-classic',
      conditionId: 'small-scratch',
      createdHoursAgo: 20,
      status: 'collection_arranged',
      collectionSubmitted: true,
      shopNumber: '208',
      address: 'Al Sabkha Mobile Market, Deira',
      pickupOffsetDays: 0,
      window: 'morning',
      courier: 'Omar H. (DXB-02)',
      payout: { method: 'bank', iban: 'AE070331234567890123456', accountName: 'Priya Nair' },
      history: [
        { status: 'new_inquiry', atIso: hoursAgo(20), note: 'Price inquiry submitted' },
        { status: 'contacted', atIso: hoursAgo(14), note: 'Confirmed price via WhatsApp' },
        { status: 'collection_arranged', atIso: hoursAgo(2), note: 'Courier scheduled for morning collection' },
      ],
      inspectionRemarks: 'Small crack near the volume button; camera and display work properly.',
      internalNotes: 'Shop opens at 10 AM.',
    }),
    mkInquiry({
      ref: 'INQ-900351',
      user: omar,
      modelId: 'iphone-15-pro',
      storage: '256 GB',
      colorName: 'Natural Titanium',
      phoneTypeId: 'type-dual-sim',
      phoneStyleId: 'style-pro',
      conditionId: 'medium-scratch',
      createdHoursAgo: 24 * 6,
      status: 'completed',
      collectionSubmitted: true,
      shopNumber: '14',
      address: 'Marina Gate 2, Retail Arcade',
      pickupOffsetDays: -5,
      window: 'evening',
      courier: 'Faisal K. (DXB-04)',
      adminFinalOfferAed: 2150,
      history: [
        { status: 'new_inquiry', atIso: hoursAgo(24 * 6), note: 'Price inquiry submitted' },
        { status: 'collection_arranged', atIso: hoursAgo(24 * 5), note: 'Collection arranged' },
        { status: 'completed', atIso: hoursAgo(24 * 5 - 2), note: 'Collected and paid AED 2,150 in cash' },
      ],
    }),
    mkInquiry({
      ref: 'INQ-900327',
      user: hessa,
      modelId: 'pixel-9-pro-xl',
      storage: '256 GB',
      colorName: 'Obsidian',
      phoneTypeId: 'type-standard',
      phoneStyleId: 'style-classic',
      conditionId: 'zero-scratch',
      createdHoursAgo: 24 * 3,
      status: 'completed',
      collectionSubmitted: true,
      shopNumber: '42',
      address: 'Meena Bazaar Electronics Lane, Bur Dubai',
      pickupOffsetDays: -2,
      window: 'morning',
      courier: 'Saeed M. (DXB-01)',
      payout: { method: 'bank', iban: 'AE460260001234567890123', accountName: 'Hessa Al Marri' },
      payoutStatus: 'processing',
      history: [
        { status: 'new_inquiry', atIso: hoursAgo(24 * 3), note: 'Price inquiry submitted' },
        { status: 'collection_arranged', atIso: hoursAgo(24 * 2), note: 'Collection arranged' },
        { status: 'completed', atIso: hoursAgo(24 * 2 - 3), note: 'Collected; bank transfer queued' },
      ],
    }),
    mkInquiry({
      ref: 'INQ-900290',
      user: daniel,
      modelId: 'oneplus-13',
      storage: '512 GB',
      colorName: 'Midnight Ocean',
      phoneTypeId: 'type-standard',
      phoneStyleId: 'style-classic',
      conditionId: 'small-scratch',
      createdHoursAgo: 24 * 8,
      status: 'cancelled',
      collectionSubmitted: true,
      shopNumber: '7',
      address: 'Al Barsha 1 Plaza',
      pickupOffsetDays: -7,
      window: 'evening',
      history: [
        { status: 'new_inquiry', atIso: hoursAgo(24 * 8), note: 'Price inquiry submitted' },
        { status: 'cancelled', atIso: hoursAgo(24 * 7.5), note: 'Cancelled by customer' },
      ],
    }),
  ];
  demoOrders[5] = { ...demoOrders[5], cancelledBy: 'customer' };

  const mkQuote = (
    user: CustomerAccount,
    modelId: string,
    storage: StorageCapacity,
    conditionId: ConditionId,
    hours: number,
    orderRef?: string
  ): QuoteRecord => {
    const model = findModel(modelId);
    const v = calculateCatalogValuation({
      catalog,
      model,
      variantIdOrCapacity: storage,
      conditionId,
      quantity: 1,
    });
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

  insertQuotes([
    mkQuote(omar, 'iphone-16-pro-max', '256 GB', 'zero-scratch', 3.1, 'INQ-900412'),
    mkQuote(priya, 'galaxy-s24-ultra', '512 GB', 'small-scratch', 20.2, 'INQ-900398'),
    mkQuote(omar, 'iphone-15-pro', '256 GB', 'medium-scratch', 24 * 6 + 0.2, 'INQ-900351'),
    mkQuote(hessa, 'pixel-9-pro-xl', '256 GB', 'zero-scratch', 24 * 3 + 0.3, 'INQ-900327'),
  ]);

  const existing = listSavedSubmissions();
  const existingRefs = new Set(existing.map((r) => r.referenceCode));
  const merged = [...demoOrders.filter((d) => !existingRefs.has(d.referenceCode)), ...existing];
  persistSubmissions(merged);
  return merged;
}

export function clearDemoSubmissions(): SellSubmissionRecord[] {
  assertAdminSession();
  const next = listSavedSubmissions().filter((r) => !r.isDemo);
  persistSubmissions(next);
  removeDemoQuotes();
  const keepUsers = listUsers().filter((u) => !u.isDemo);
  writeJson(localStorage, USERS_STORAGE_KEY, keepUsers);
  return next;
}

// ---------------------------------------------------------------------------
// Export / import (ZERO IMEI columns)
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
    'Inquiry Ref',
    'Created At',
    'Updated At',
    'Status',
    'Contact Name',
    'Contact Phone',
    'Brand',
    'Model',
    'Variant',
    'Color',
    'Phone Type',
    'Phone Style',
    'Condition',
    'Quantity',
    'Regular Price AED',
    'Condition Deduction AED',
    'Applicable Unit AED',
    'Applicable Total AED',
    'Admin Final Offer AED',
    'Effective Payout AED',
    'Payout Status',
    'Payout Method',
    'Payout Reference',
    'Collection Submitted',
    'Shop Number',
    'Dubai Area',
    'Collection Address',
    'Landmark',
    'Preferred Date',
    'Preferred Window',
    'Assigned Courier',
    'ID Verified',
    'Activation Lock Off',
    'Data Erased',
    'Expected Resale AED',
    'Gross Margin AED',
    'Inspection Remarks',
    'Customer Notes',
    'Internal Ops Notes',
  ];
  const rows = records.map((r) => [
    r.referenceCode,
    r.createdAtIso,
    r.updatedAtIso ?? '',
    r.status,
    r.contactName || r.seller.fullName,
    r.contactPhone ? formatUaeMobile(r.contactPhone) : formatUaeMobile(r.seller.phoneE164),
    r.brandName,
    r.modelName,
    r.storage,
    r.colorName,
    r.phoneTypeName ?? '',
    r.phoneStyleName ?? '',
    r.conditionTitle,
    r.saleDetails.quantity,
    r.valuation.regularUnitPriceAed,
    r.valuation.deductionAed,
    r.valuation.unitEstimateAed,
    r.valuation.finalEstimateAed,
    r.adminFinalOfferAed ?? '',
    getEffectiveOfferAed(r),
    r.payoutStatus ?? 'unpaid',
    getPayoutLabel(r.payout),
    r.payoutReference ?? '',
    r.collectionSubmitted ? 'Yes' : 'No',
    r.collectionDetails?.shopNumber ?? r.saleDetails.shopNumber ?? '',
    r.collectionDetails?.area ?? r.seller.address.area,
    r.collectionDetails?.address ?? formatAddress(r.seller.address),
    r.collectionDetails?.landmark ?? r.seller.address.landmark ?? '',
    r.collectionDetails?.preferredDate ?? r.saleDetails.pickupDate ?? '',
    r.collectionDetails?.preferredWindow ?? r.saleDetails.pickupWindow ?? '',
    r.assignedCourier ?? '',
    r.idVerified ? 'Yes' : 'No',
    r.activationLockOff ? 'Yes' : 'No',
    r.dataErased ? 'Yes' : 'No',
    r.expectedResaleAed ?? '',
    getOrderMarginAed(r) ?? '',
    r.inspectionRemarks ?? '',
    r.collectionDetails?.notes ?? r.saleDetails.notes ?? '',
    r.internalNotes ?? '',
  ]);
  return toCsv(headers, rows);
}

export function exportFinanceCsv(records: SellSubmissionRecord[]): string {
  const headers = [
    'Inquiry Ref',
    'Created At',
    'Status',
    'Payout Status',
    'Payout Method',
    'Account Holder',
    'IBAN',
    'Payout Reference',
    'Contact Name',
    'Contact Phone',
    'Brand',
    'Model',
    'Quantity',
    'Effective Payout AED',
    'Expected Resale AED',
    'Gross Margin AED',
    'Dubai Area',
    'Shop Number',
  ];
  const rows = records.map((r) => [
    r.referenceCode,
    r.createdAtIso,
    r.status,
    r.payoutStatus ?? 'unpaid',
    r.payout.method === 'bank' ? 'Bank transfer' : 'Cash at collection',
    r.payout.accountName ?? '',
    r.payout.iban ?? '',
    r.payoutReference ?? '',
    r.contactName || r.seller.fullName,
    r.contactPhone ? formatUaeMobile(r.contactPhone) : '',
    r.brandName,
    r.modelName,
    r.saleDetails.quantity,
    getEffectiveOfferAed(r),
    r.expectedResaleAed ?? '',
    getOrderMarginAed(r) ?? '',
    r.collectionDetails?.area ?? r.seller.address.area,
    r.collectionDetails?.shopNumber ?? '',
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
    typeof c.valuation === 'object' &&
    c.valuation !== null &&
    typeof c.seller === 'object' &&
    c.seller !== null &&
    typeof c.saleDetails === 'object' &&
    c.saleDetails !== null
  );
}

export function importSubmissionsFromJson(jsonText: string): {
  imported: number;
  skipped: number;
  records: SellSubmissionRecord[];
} {
  assertAdminSession();
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON file format.');
  }
  if (!Array.isArray(parsed)) {
    throw new Error('Backup JSON must contain an array of inquiry records.');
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
