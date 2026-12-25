import type { DubaiArea } from '../data/dubaiAreas';

export type { DubaiArea };

export type BrandId =
  | 'apple'
  | 'google'
  | 'iqoo'
  | 'motorola'
  | 'nothing'
  | 'oneplus'
  | 'oppo'
  | 'poco'
  | 'realme'
  | 'samsung'
  | 'vivo'
  | 'xiaomi';

export type StorageCapacity = '128 GB' | '256 GB' | '512 GB' | '1 TB' | '2 TB';

export interface StorageOption {
  capacity: StorageCapacity;
  priceDeltaAed: number;
}

export interface DeviceColor {
  name: string;
  hex: string;
}

export interface Brand {
  id: BrandId;
  name: string;
  maxPayoutAed: number;
  deviceCount: number;
}

export interface PhoneModel {
  id: string;
  brandId: BrandId;
  name: string;
  series: string;
  releaseYear: number;
  image: string;
  basePriceAed: number;
  storageOptions: StorageOption[];
  colors: DeviceColor[];
  popular?: boolean;
  specBadge?: string;
}

export type ConditionId =
  | 'zero-scratch'
  | 'small-scratch'
  | 'medium-scratch'
  | 'parts-change-genuine'
  | 'more-scratch-broken'
  | 'hardware-unknown-parts'
  | 'others-agent';

export interface ConditionTier {
  id: ConditionId;
  title: string;
  shortLabel: string;
  deductionAed: number | null; // null = Reply by agent
  badgeLabel?: string;
  summary: string;
  criteria: string[];
  indicatorHex: string;
}

export interface InspectionVideoConfig {
  /** Drop your video file in public/videos/ and set its path here (e.g. '/videos/inspection-guide.mp4'). */
  src: string;
  poster: string;
  durationLabel: string;
  title: string;
  subtitle: string;
  checkpoints: {
    step: string;
    title: string;
    detail: string;
  }[];
}

export interface ValuationLineItem {
  id: string;
  label: string;
  detail?: string;
  amountAed: number;
  kind: 'base' | 'deduction';
}

export interface ValuationBreakdown {
  currency: 'AED';
  isAgentQuote: boolean;
  appliedTierId: ConditionId;
  appliedTierTitle: string;
  maxPossibleAed: number;
  storageBaseAed: number;
  deductionAed: number;
  unitEstimateAed: number;
  quantity: number;
  finalEstimateAed: number;
  lineItems: ValuationLineItem[];
}

/** Individual sellers may submit up to this many identical phones per order. */
export const MAX_PHONES_PER_ORDER = 3;

export type PickupWindow = 'morning' | 'evening';

export type PayoutMethod = 'cash' | 'bank';

export interface SavedAddress {
  id: string;
  area: DubaiArea;
  building: string; // Building / villa name or number
  flat?: string; // Apartment / villa number
  street?: string;
  landmark?: string;
  isDefault: boolean;
}

export interface PayoutPreference {
  method: PayoutMethod;
  /** Only for method === 'bank'. Stored normalized (AE + 21 digits). */
  iban?: string;
  accountName?: string;
}

export type CustomerStatus = 'active' | 'blocked';

/** An individual Dubai seller account, created after phone OTP verification. */
export interface CustomerAccount {
  id: string; // usr_xxxxxxxx
  phoneE164: string; // +9715XXXXXXXX (unique)
  phoneVerifiedAt?: string; // missing for accounts created manually by admin
  fullName: string;
  email?: string;
  addresses: SavedAddress[];
  payout: PayoutPreference;
  status: CustomerStatus;
  adminNote?: string;
  createdAtIso: string;
  updatedAtIso: string;
  lastLoginIso?: string;
  isDemo?: boolean;
}

/** Immutable copy of the seller's details at the moment the order was placed. */
export interface SellerSnapshot {
  userId: string;
  fullName: string;
  phoneE164: string;
  email?: string;
  address: Omit<SavedAddress, 'id' | 'isDefault'>;
}

export interface SaleDetails {
  quantity: number; // 1..MAX_PHONES_PER_ORDER
  imeiOrSerial: string;
  pickupDate: string; // YYYY-MM-DD (Dubai local)
  pickupWindow: PickupWindow;
  notes?: string;
}

/** Every time a verified user views a price on the offer step, a quote is logged. */
export interface QuoteRecord {
  quoteRef: string; // ARS-Q-XXXXXX
  userId: string;
  brandId: BrandId;
  brandName: string;
  modelId: string;
  modelName: string;
  storage: StorageCapacity;
  colorName: string;
  conditionId: ConditionId;
  conditionTitle: string;
  quantity: number;
  unitEstimateAed: number;
  finalEstimateAed: number;
  createdAtIso: string;
  expiresAtIso: string;
  convertedToOrderRef?: string;
  isDemo?: boolean;
}

export type SubmissionStatus =
  | 'pending_pickup'
  | 'agent_quote_pending'
  | 'inspecting'
  | 'completed'
  | 'cancelled';

export type PayoutStatus = 'unpaid' | 'processing' | 'paid';

export interface StatusHistoryEntry {
  status: SubmissionStatus;
  atIso: string;
  note?: string;
}

export interface SellSubmissionRecord {
  referenceCode: string; // ARS-XXXXXX
  createdAtIso: string;
  updatedAtIso?: string;
  status: SubmissionStatus;
  userId: string;
  quoteRef?: string;
  brandId: BrandId | 'other';
  brandName: string;
  modelId: string;
  modelName: string;
  storage: StorageCapacity | 'Custom';
  colorName: string;
  conditionId: ConditionId;
  conditionTitle: string;
  valuation: ValuationBreakdown;
  seller: SellerSnapshot;
  saleDetails: SaleDetails;
  /** Payout method for this order; customer may change it until the order is paid. */
  payout: PayoutPreference;
  adminFinalOfferAed?: number;
  expectedResaleAed?: number;
  assignedCourier?: string;
  payoutStatus?: PayoutStatus;
  payoutReference?: string;
  internalNotes?: string;
  /** Courier sighted the seller's Emirates ID and the name matches. */
  idVerified?: boolean;
  imeiVerified?: boolean;
  activationLockOff?: boolean;
  dataErased?: boolean;
  cancelledBy?: 'customer' | 'admin';
  statusHistory?: StatusHistoryEntry[];
  isDemo?: boolean;
}
