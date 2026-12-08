import { BRANDS, CONDITION_TIERS, DEFAULT_B2B_ACCOUNT, PHONE_MODELS } from '../data/catalog';
import { calculateValuation } from '../lib/valuationEngine';
import type {
  B2BAccountProfile,
  BrandId,
  ConditionId,
  PayoutStatus,
  PickupSlot,
  SellSubmissionRecord,
  StatusHistoryEntry,
  StorageCapacity,
  SubmissionStatus,
  UAEEmirate,
} from '../types/buyback';

export const SUBMISSIONS_STORAGE_KEY = 'arsouq_b2b_submissions_v2';

function normalizeRecord(raw: SellSubmissionRecord): SellSubmissionRecord {
  const defaultPayout: PayoutStatus =
    raw.payoutStatus ?? (raw.status === 'completed' ? 'paid' : 'unpaid');
  const defaultHistory: StatusHistoryEntry[] =
    Array.isArray(raw.statusHistory) && raw.statusHistory.length > 0
      ? raw.statusHistory
      : [
          {
            status: raw.status,
            atIso: raw.createdAtIso,
            note: 'Order submitted',
          },
        ];

  return {
    ...raw,
    payoutStatus: defaultPayout,
    statusHistory: defaultHistory,
  };
}

function persistSubmissions(records: SellSubmissionRecord[]): void {
  try {
    localStorage.setItem(SUBMISSIONS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Graceful fallback in private browsing
  }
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

export interface PartnerSummary {
  key: string;
  account: B2BAccountProfile;
  orderCount: number;
  totalUnits: number;
  totalValueAed: number;
  settledAed: number;
  unpaidAed: number;
  avgOrderAed: number;
  lastSubmissionIso: string;
  orders: SellSubmissionRecord[];
}

export function aggregatePartners(records: SellSubmissionRecord[]): PartnerSummary[] {
  const groups = new Map<string, SellSubmissionRecord[]>();

  for (const rec of records) {
    const key =
      rec.account.accountCode.trim() ||
      rec.account.contactEmail.trim() ||
      rec.account.contactPhone.trim();
    const list = groups.get(key) ?? [];
    list.push(rec);
    groups.set(key, list);
  }

  const summaries: PartnerSummary[] = [];

  for (const [key, groupOrders] of groups.entries()) {
    const sorted = [...groupOrders].sort(
      (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()
    );
    const latest = sorted[0];

    let totalUnits = 0;
    let totalValueAed = 0;
    let settledAed = 0;
    let unpaidAed = 0;
    let activeOrderCount = 0;

    for (const order of sorted) {
      if (order.status === 'cancelled') continue;
      activeOrderCount += 1;
      const qty = order.saleDetails.quantity || 1;
      const offer = getEffectiveOfferAed(order);
      totalUnits += qty;
      totalValueAed += offer;
      if ((order.payoutStatus ?? 'unpaid') === 'paid') {
        settledAed += offer;
      } else {
        unpaidAed += offer;
      }
    }

    summaries.push({
      key,
      account: latest.account,
      orderCount: sorted.length,
      totalUnits,
      totalValueAed,
      settledAed,
      unpaidAed,
      avgOrderAed: activeOrderCount > 0 ? Math.round(totalValueAed / activeOrderCount) : 0,
      lastSubmissionIso: latest.createdAtIso,
      orders: sorted,
    });
  }

  return summaries.sort(
    (a, b) =>
      b.totalValueAed - a.totalValueAed ||
      new Date(b.lastSubmissionIso).getTime() - new Date(a.lastSubmissionIso).getTime()
  );
}

export function saveSellSubmission(
  payload: Omit<SellSubmissionRecord, 'referenceCode' | 'createdAtIso' | 'status'>
): SellSubmissionRecord {
  const randomDigits = Math.floor(10000 + Math.random() * 90000);
  const createdAtIso = new Date().toISOString();
  const initialStatus: SubmissionStatus = payload.valuation.isAgentQuote
    ? 'agent_quote_pending'
    : 'pending_pickup';

  const record: SellSubmissionRecord = {
    ...payload,
    referenceCode: `ARS-B2B-${randomDigits}`,
    createdAtIso,
    updatedAtIso: createdAtIso,
    status: initialStatus,
    payoutStatus: 'unpaid',
    statusHistory: [
      {
        status: initialStatus,
        atIso: createdAtIso,
        note: payload.valuation.isAgentQuote
          ? 'Unlisted device submitted for agent quote'
          : 'Pickup scheduled by seller',
      },
    ],
  };

  const existing = listSavedSubmissions();
  persistSubmissions([record, ...existing]);

  return record;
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
  imeiOrBatchRef: string;
  deviceSpecRegion: 'UAE TDRA' | 'International';
  emirate: UAEEmirate;
  pickupSlot: PickupSlot;
  status: SubmissionStatus;
  adminFinalOfferAed?: number;
  expectedResaleAed?: number;
  assignedCourier?: string;
  payoutStatus?: PayoutStatus;
  payoutReference?: string;
  notes?: string;
  internalNotes?: string;
  account: B2BAccountProfile;
}

export function createAdminSubmission(input: AdminCreateOrderInput): SellSubmissionRecord {
  const randomDigits = Math.floor(10000 + Math.random() * 90000);
  const nowIso = new Date().toISOString();

  const model = input.isCustomDevice
    ? null
    : (PHONE_MODELS.find((m) => m.id === input.modelId) ?? null);
  const brand =
    input.brandId === 'other'
      ? null
      : (BRANDS.find((b) => b.id === input.brandId) ?? null);
  const tier = CONDITION_TIERS.find((t) => t.id === input.conditionId);

  const valuation = calculateValuation(
    model,
    input.storage === 'Custom' ? null : input.storage,
    input.conditionId,
    input.quantity
  );

  const conditionTitle = input.isCustomDevice
    ? 'Others — Reply by Agent'
    : (tier?.title ?? valuation.appliedTierTitle);

  const record: SellSubmissionRecord = normalizeRecord({
    referenceCode: `ARS-B2B-${randomDigits}`,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    status: input.status,
    brandId: input.isCustomDevice ? 'other' : (brand?.id ?? 'other'),
    brandName: input.isCustomDevice ? 'Other' : (brand?.name ?? 'Other'),
    modelId: model ? model.id : 'other-device',
    modelName: model ? model.name : (input.customDeviceName?.trim() || 'Unlisted device'),
    storage: model ? input.storage : 'Custom',
    colorName: input.colorName.trim() || 'Standard',
    conditionId: input.isCustomDevice ? 'others-agent' : input.conditionId,
    conditionTitle,
    valuation,
    account: input.account,
    saleDetails: {
      quantity: Math.max(1, Math.floor(input.quantity || 1)),
      imeiOrBatchRef: input.imeiOrBatchRef.trim(),
      deviceSpecRegion: input.deviceSpecRegion,
      emirate: input.emirate,
      pickupSlot: input.pickupSlot,
      notes: input.notes?.trim() || undefined,
    },
    adminFinalOfferAed: input.adminFinalOfferAed,
    expectedResaleAed: input.expectedResaleAed,
    assignedCourier: input.assignedCourier?.trim() || undefined,
    payoutStatus: input.payoutStatus ?? (input.status === 'completed' ? 'paid' : 'unpaid'),
    payoutReference: input.payoutReference?.trim() || undefined,
    internalNotes: input.internalNotes?.trim() || undefined,
    imeiVerified: input.status === 'completed',
    activationLockOff: input.status === 'completed',
    dataErased: input.status === 'completed',
    statusHistory: [
      {
        status: input.status,
        atIso: nowIso,
        note: 'Logged manually from Operations Console',
      },
    ],
  });

  const existing = listSavedSubmissions();
  persistSubmissions([record, ...existing]);
  return record;
}

export function listSavedSubmissions(): SellSubmissionRecord[] {
  try {
    const existingRaw = localStorage.getItem(SUBMISSIONS_STORAGE_KEY);
    if (!existingRaw) return [];
    const parsed = JSON.parse(existingRaw) as SellSubmissionRecord[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeRecord);
  } catch {
    return [];
  }
}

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
        ? [
            ...history,
            {
              status,
              atIso: nowIso,
              note: note || `Bulk status update to ${status}`,
            },
          ]
        : history;

    return {
      ...rec,
      status,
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

export function seedDemoSubmissions(): SellSubmissionRecord[] {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();
  const daysAgo = (d: number, extraHours = 0) =>
    new Date(now - (d * 24 + extraHours) * 3_600_000).toISOString();

  const findModel = (id: string) => PHONE_MODELS.find((m) => m.id === id) ?? PHONE_MODELS[0];

  const mIphone17PM = findModel('iphone-17-pro-max');
  const mS24Ultra = findModel('galaxy-s24-ultra');
  const mPixel9PXL = findModel('pixel-9-pro-xl');
  const mOnePlus13 = findModel('oneplus-13');
  const mIphone15Pro = findModel('iphone-15-pro');
  const mIphone16ProMax = findModel('iphone-16-pro-max');
  const mZFold6 = findModel('galaxy-z-fold6');

  const partnerHorizon: B2BAccountProfile = {
    ...DEFAULT_B2B_ACCOUNT,
    accountCode: 'B2B-DXB-5120',
    companyName: 'Emirates Horizon Telecom LLC',
    contactPerson: 'Rashid Al Suwaidi',
    contactPhone: '+971 55 319 4480',
    contactEmail: 'trade@horizonmobile.ae',
    registeredAddress: 'Office 402, Deira Mobile Market, Dubai, UAE',
    maskedIban: 'AE41 •••• •••• •••• •••• 8821',
  };

  const partnerCapital: B2BAccountProfile = {
    ...DEFAULT_B2B_ACCOUNT,
    accountCode: 'B2B-AUH-2091',
    companyName: 'Capital Mobility Partners',
    tradeLicenseEmirate: 'Abu Dhabi',
    contactPerson: 'Noura Al Dhaheri',
    contactPhone: '+971 52 904 7182',
    contactEmail: 'ops@capitalmobility.ae',
    registeredAddress: 'Tower B, Al Maryah Island, Abu Dhabi, UAE',
    maskedIban: 'AE19 •••• •••• •••• •••• 3109',
  };

  const partnerMajaz: B2BAccountProfile = {
    ...DEFAULT_B2B_ACCOUNT,
    accountCode: 'B2B-SHJ-3318',
    companyName: 'Al Majaz Smart Devices TR',
    tradeLicenseEmirate: 'Sharjah',
    contactPerson: 'Karim Haddad',
    contactPhone: '+971 56 771 2039',
    contactEmail: 'karim@almajazdevices.ae',
    registeredAddress: 'Shop 9, Al Wahda Street, Sharjah, UAE',
    maskedIban: 'AE82 •••• •••• •••• •••• 7742',
  };

  const partnerNorthern: B2BAccountProfile = {
    ...DEFAULT_B2B_ACCOUNT,
    accountCode: 'B2B-RAK-1180',
    companyName: 'Northern Tech Exchange',
    tradeLicenseEmirate: 'Ras Al Khaimah',
    contactPerson: 'Zayd Al Qasimi',
    contactPhone: '+971 50 612 8830',
    contactEmail: 'zayd@northerntech.ae',
    registeredAddress: 'Al Nakheel Business Hub, Ras Al Khaimah, UAE',
    maskedIban: 'AE64 •••• •••• •••• •••• 1903',
  };

  const v17PM = calculateValuation(mIphone17PM, '512 GB', 'zero-scratch', 1);
  const vS24U = calculateValuation(mS24Ultra, '512 GB', 'small-scratch', 3);
  const vOP13 = calculateValuation(mOnePlus13, '512 GB', 'medium-scratch', 4);
  const v16PM = calculateValuation(mIphone16ProMax, '256 GB', 'small-scratch', 2);
  const vPixel = calculateValuation(mPixel9PXL, '256 GB', 'zero-scratch', 2);
  const v15P = calculateValuation(mIphone15Pro, '256 GB', 'more-scratch-broken', 1);
  const vFold6 = calculateValuation(mZFold6, '256 GB', 'medium-scratch', 1);

  const demoRecords: SellSubmissionRecord[] = [
    {
      referenceCode: 'ARS-B2B-90412',
      createdAtIso: hoursAgo(1),
      updatedAtIso: hoursAgo(1),
      status: 'agent_quote_pending',
      brandId: 'other',
      brandName: 'Other',
      modelId: 'other-device',
      modelName: 'Honor Magic7 Pro 512 GB',
      storage: 'Custom',
      colorName: 'Standard',
      conditionId: 'others-agent',
      conditionTitle: 'Others — Reply by Agent',
      valuation: calculateValuation(null, null, 'others-agent', 1),
      account: partnerHorizon,
      saleDetails: {
        quantity: 1,
        imeiOrBatchRef: '358910482910384',
        deviceSpecRegion: 'UAE TDRA',
        emirate: 'Dubai',
        pickupSlot: 'today-evening',
        notes: 'Sealed UAE retail box with original 100W charger.',
      },
      payoutStatus: 'unpaid',
      imeiVerified: false,
      activationLockOff: false,
      dataErased: false,
      statusHistory: [
        {
          status: 'agent_quote_pending',
          atIso: hoursAgo(1),
          note: 'Unlisted device submitted for agent valuation',
        },
      ],
      isDemo: true,
    },
    {
      referenceCode: 'ARS-B2B-90408',
      createdAtIso: hoursAgo(4),
      updatedAtIso: hoursAgo(3),
      status: 'pending_pickup',
      brandId: 'apple',
      brandName: 'Apple',
      modelId: mIphone17PM.id,
      modelName: mIphone17PM.name,
      storage: '512 GB',
      colorName: 'Cosmic Orange',
      conditionId: 'zero-scratch',
      conditionTitle: 'Flawless',
      valuation: v17PM,
      expectedResaleAed: v17PM.finalEstimateAed + 520,
      account: DEFAULT_B2B_ACCOUNT,
      saleDetails: {
        quantity: 1,
        imeiOrBatchRef: '356791204958172',
        deviceSpecRegion: 'UAE TDRA',
        emirate: 'Dubai',
        pickupSlot: 'today-evening',
        notes: 'Battery health 100%, active AppleCare+.',
      },
      assignedCourier: 'Faisal K. (DXB-04)',
      payoutStatus: 'unpaid',
      imeiVerified: false,
      activationLockOff: false,
      dataErased: false,
      statusHistory: [
        {
          status: 'pending_pickup',
          atIso: hoursAgo(4),
          note: 'Pickup scheduled by seller',
        },
      ],
      isDemo: true,
    },
    {
      referenceCode: 'ARS-B2B-90394',
      createdAtIso: daysAgo(1, 3),
      updatedAtIso: hoursAgo(6),
      status: 'inspecting',
      brandId: 'samsung',
      brandName: 'Samsung',
      modelId: mS24Ultra.id,
      modelName: mS24Ultra.name,
      storage: '512 GB',
      colorName: 'Titanium Gray',
      conditionId: 'small-scratch',
      conditionTitle: 'Good',
      valuation: vS24U,
      expectedResaleAed: vS24U.finalEstimateAed + 1140,
      account: partnerCapital,
      saleDetails: {
        quantity: 3,
        imeiOrBatchRef: 'BATCH-AUH-S24U-03',
        deviceSpecRegion: 'UAE TDRA',
        emirate: 'Abu Dhabi',
        pickupSlot: 'tomorrow-morning',
        notes: 'Corporate fleet refresh — 3 identical units with S-Pen.',
      },
      assignedCourier: 'Omar H. (AUH-02)',
      payoutStatus: 'processing',
      imeiVerified: true,
      activationLockOff: true,
      dataErased: false,
      internalNotes: 'Courier collected 3 units; running diagnostic screen check.',
      statusHistory: [
        { status: 'pending_pickup', atIso: daysAgo(1, 3), note: 'Pickup scheduled by seller' },
        { status: 'inspecting', atIso: hoursAgo(6), note: 'Collected by courier; QC in progress' },
      ],
      isDemo: true,
    },
    {
      referenceCode: 'ARS-B2B-90361',
      createdAtIso: daysAgo(2, 5),
      updatedAtIso: daysAgo(2, 2),
      status: 'pending_pickup',
      brandId: 'oneplus',
      brandName: 'OnePlus',
      modelId: mOnePlus13.id,
      modelName: mOnePlus13.name,
      storage: '512 GB',
      colorName: 'Midnight Ocean',
      conditionId: 'medium-scratch',
      conditionTitle: 'Fair',
      valuation: vOP13,
      expectedResaleAed: vOP13.finalEstimateAed + 960,
      account: partnerMajaz,
      saleDetails: {
        quantity: 4,
        imeiOrBatchRef: 'BATCH-SHJ-OP13-04',
        deviceSpecRegion: 'International',
        emirate: 'Sharjah',
        pickupSlot: 'tomorrow-morning',
        notes: 'Minor frame scuffs on 2 units; all unlocked dual-SIM.',
      },
      payoutStatus: 'unpaid',
      imeiVerified: false,
      activationLockOff: false,
      dataErased: false,
      statusHistory: [
        { status: 'pending_pickup', atIso: daysAgo(2, 5), note: 'Pickup scheduled by seller' },
      ],
      isDemo: true,
    },
    {
      referenceCode: 'ARS-B2B-90344',
      createdAtIso: daysAgo(3, 2),
      updatedAtIso: daysAgo(2, 8),
      status: 'completed',
      brandId: 'apple',
      brandName: 'Apple',
      modelId: mIphone16ProMax.id,
      modelName: mIphone16ProMax.name,
      storage: '256 GB',
      colorName: 'Desert Titanium',
      conditionId: 'small-scratch',
      conditionTitle: 'Good',
      valuation: v16PM,
      expectedResaleAed: v16PM.finalEstimateAed + 880,
      account: partnerHorizon,
      saleDetails: {
        quantity: 2,
        imeiOrBatchRef: 'BATCH-DXB-16PM-02',
        deviceSpecRegion: 'UAE TDRA',
        emirate: 'Dubai',
        pickupSlot: 'tomorrow-evening',
        notes: 'Clean frames, battery health 94% and 96%.',
      },
      assignedCourier: 'Faisal K. (DXB-04)',
      payoutStatus: 'processing',
      imeiVerified: true,
      activationLockOff: true,
      dataErased: true,
      internalNotes: 'QC approved; queued for afternoon IBAN settlement batch.',
      statusHistory: [
        { status: 'pending_pickup', atIso: daysAgo(3, 2), note: 'Pickup scheduled by seller' },
        { status: 'inspecting', atIso: daysAgo(3, 0), note: 'Received at Dubai QC bench' },
        { status: 'completed', atIso: daysAgo(2, 8), note: 'QC passed; awaiting IBAN release' },
      ],
      isDemo: true,
    },
    {
      referenceCode: 'ARS-B2B-90319',
      createdAtIso: daysAgo(5, 4),
      updatedAtIso: daysAgo(4, 10),
      status: 'completed',
      brandId: 'google',
      brandName: 'Google',
      modelId: mPixel9PXL.id,
      modelName: mPixel9PXL.name,
      storage: '256 GB',
      colorName: 'Obsidian',
      conditionId: 'zero-scratch',
      conditionTitle: 'Flawless',
      valuation: vPixel,
      expectedResaleAed: vPixel.finalEstimateAed + 680,
      account: DEFAULT_B2B_ACCOUNT,
      saleDetails: {
        quantity: 2,
        imeiOrBatchRef: '354120987611204',
        deviceSpecRegion: 'International',
        emirate: 'Ajman',
        pickupSlot: 'tomorrow-evening',
      },
      assignedCourier: 'Saeed M. (SHJ-01)',
      payoutStatus: 'paid',
      payoutReference: 'IBAN-TXN-884120',
      imeiVerified: true,
      activationLockOff: true,
      dataErased: true,
      internalNotes: 'Both units passed 24-point QC and certified erasure.',
      statusHistory: [
        { status: 'pending_pickup', atIso: daysAgo(5, 4), note: 'Pickup scheduled by seller' },
        { status: 'inspecting', atIso: daysAgo(5, 0), note: 'Arrived at Dubai QC lab' },
        { status: 'completed', atIso: daysAgo(4, 10), note: 'QC passed and IBAN settled' },
      ],
      isDemo: true,
    },
    {
      referenceCode: 'ARS-B2B-90288',
      createdAtIso: daysAgo(6, 2),
      updatedAtIso: daysAgo(5, 16),
      status: 'completed',
      brandId: 'apple',
      brandName: 'Apple',
      modelId: mIphone15Pro.id,
      modelName: mIphone15Pro.name,
      storage: '256 GB',
      colorName: 'Natural Titanium',
      conditionId: 'more-scratch-broken',
      conditionTitle: 'Damaged',
      valuation: v15P,
      adminFinalOfferAed: 2150,
      expectedResaleAed: 2590,
      account: partnerNorthern,
      saleDetails: {
        quantity: 1,
        imeiOrBatchRef: '359284017562019',
        deviceSpecRegion: 'UAE TDRA',
        emirate: 'Ras Al Khaimah',
        pickupSlot: 'tomorrow-evening',
        notes: 'Back glass cracked, Face ID and OLED intact.',
      },
      assignedCourier: 'Yousef A. (RAK-01)',
      payoutStatus: 'paid',
      payoutReference: 'IBAN-TXN-883901',
      imeiVerified: true,
      activationLockOff: true,
      dataErased: true,
      internalNotes: 'Adjusted offer to AED 2,150 after frame inspection; seller accepted.',
      statusHistory: [
        { status: 'pending_pickup', atIso: daysAgo(6, 2), note: 'Pickup scheduled by seller' },
        { status: 'inspecting', atIso: daysAgo(6, 0), note: 'Back glass damage verified' },
        { status: 'completed', atIso: daysAgo(5, 16), note: 'Final offer AED 2,150 settled' },
      ],
      isDemo: true,
    },
    {
      referenceCode: 'ARS-B2B-90241',
      createdAtIso: daysAgo(9, 1),
      updatedAtIso: daysAgo(8, 20),
      status: 'cancelled',
      brandId: 'samsung',
      brandName: 'Samsung',
      modelId: mZFold6.id,
      modelName: mZFold6.name,
      storage: '256 GB',
      colorName: 'Navy',
      conditionId: 'medium-scratch',
      conditionTitle: 'Fair',
      valuation: vFold6,
      account: partnerCapital,
      saleDetails: {
        quantity: 1,
        imeiOrBatchRef: '357810293847561',
        deviceSpecRegion: 'UAE TDRA',
        emirate: 'Abu Dhabi',
        pickupSlot: 'tomorrow-morning',
        notes: 'Seller postponed fleet upgrade to next month.',
      },
      payoutStatus: 'unpaid',
      imeiVerified: false,
      activationLockOff: false,
      dataErased: false,
      internalNotes: 'Cancelled at partner request prior to dispatch.',
      statusHistory: [
        { status: 'pending_pickup', atIso: daysAgo(9, 1), note: 'Pickup scheduled by seller' },
        { status: 'cancelled', atIso: daysAgo(8, 20), note: 'Cancelled by partner' },
      ],
      isDemo: true,
    },
  ];

  const existing = listSavedSubmissions();
  const existingRefs = new Set(existing.map((r) => r.referenceCode));
  const merged = [...demoRecords.filter((d) => !existingRefs.has(d.referenceCode)), ...existing];
  persistSubmissions(merged);
  return merged;
}

export function clearDemoSubmissions(): SellSubmissionRecord[] {
  const next = listSavedSubmissions().filter((r) => !r.isDemo);
  persistSubmissions(next);
  return next;
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportSubmissionsToCsv(records: SellSubmissionRecord[]): string {
  const headers = [
    'Reference',
    'Created At',
    'Updated At',
    'Status',
    'Payout Status',
    'Payout Reference',
    'Brand',
    'Model',
    'Storage',
    'Color',
    'Condition',
    'Device Region',
    'Quantity',
    'IMEI / Batch Ref',
    'Base Storage Unit AED',
    'Condition Deduction AED',
    'Unit Estimate AED',
    'Total Estimate AED',
    'Admin Final Offer AED',
    'Effective Payout AED',
    'Pickup Emirate',
    'Pickup Slot',
    'Assigned Courier',
    'Company Name',
    'Account Code',
    'Contact Person',
    'Contact Phone',
    'Contact Email',
    'Pickup Address',
    'Masked IBAN',
    'IMEI Verified',
    'Activation Lock Off',
    'Data Erased',
    'Expected Resale AED',
    'Gross Margin AED',
    'Seller Notes',
    'Internal Ops Notes',
  ];

  const rows = records.map((r) => {
    const margin = getOrderMarginAed(r);
    return [
      r.referenceCode,
      r.createdAtIso,
      r.updatedAtIso ?? '',
      r.status,
      r.payoutStatus ?? 'unpaid',
      r.payoutReference ?? '',
      r.brandName,
      r.modelName,
      r.storage,
      r.colorName,
      r.conditionTitle,
      r.saleDetails.deviceSpecRegion,
      r.saleDetails.quantity,
      r.saleDetails.imeiOrBatchRef,
      r.valuation.storageBaseAed,
      r.valuation.deductionAed,
      r.valuation.unitEstimateAed,
      r.valuation.finalEstimateAed,
      r.adminFinalOfferAed ?? '',
      getEffectiveOfferAed(r),
      r.saleDetails.emirate ?? r.account.tradeLicenseEmirate,
      r.saleDetails.pickupSlot,
      r.assignedCourier ?? '',
      r.account.companyName,
      r.account.accountCode,
      r.account.contactPerson,
      r.account.contactPhone,
      r.account.contactEmail,
      r.account.registeredAddress,
      r.account.maskedIban,
      r.imeiVerified ? 'Yes' : 'No',
      r.activationLockOff ? 'Yes' : 'No',
      r.dataErased ? 'Yes' : 'No',
      r.expectedResaleAed ?? '',
      margin ?? '',
      r.saleDetails.notes ?? '',
      r.internalNotes ?? '',
    ];
  });

  const csvLines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${csvLines.join('\r\n')}`;
}

export function exportFinanceCsv(records: SellSubmissionRecord[]): string {
  const headers = [
    'Reference',
    'Created At',
    'Status',
    'Payout Status',
    'Payout Reference',
    'Company',
    'Account Code',
    'Contact Person',
    'Masked IBAN',
    'Brand',
    'Model',
    'Quantity',
    'Effective Payout AED',
    'Expected Resale AED',
    'Gross Margin AED',
    'Pickup Emirate',
  ];

  const rows = records.map((r) => [
    r.referenceCode,
    r.createdAtIso,
    r.status,
    r.payoutStatus ?? 'unpaid',
    r.payoutReference ?? '',
    r.account.companyName,
    r.account.accountCode,
    r.account.contactPerson,
    r.account.maskedIban,
    r.brandName,
    r.modelName,
    r.saleDetails.quantity,
    getEffectiveOfferAed(r),
    r.expectedResaleAed ?? '',
    getOrderMarginAed(r) ?? '',
    r.saleDetails.emirate ?? r.account.tradeLicenseEmirate,
  ]);

  const csvLines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${csvLines.join('\r\n')}`;
}

export function exportSubmissionsToJson(records: SellSubmissionRecord[]): string {
  return JSON.stringify(records, null, 2);
}

function isValidImportedRecord(item: unknown): item is SellSubmissionRecord {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.referenceCode === 'string' &&
    candidate.referenceCode.trim().length > 0 &&
    typeof candidate.modelName === 'string' &&
    typeof candidate.valuation === 'object' &&
    candidate.valuation !== null &&
    typeof candidate.account === 'object' &&
    candidate.account !== null &&
    typeof candidate.saleDetails === 'object' &&
    candidate.saleDetails !== null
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
    throw new Error('Backup JSON must contain an array of submission records.');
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
