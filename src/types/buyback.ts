import type { DubaiArea } from '../data/dubaiAreas';

export type { DubaiArea };

export type BuiltinBrandId =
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

export type BrandId = string;

export type StorageCapacity = string;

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

export interface CatalogBrand {
  id: string;
  name: string;
  enabled: boolean;
  sortOrder: number;
  logoUrl?: string;
}

export interface ModelVariant {
  id: string;
  capacity: string;
  priceDeltaAed: number;
  reducedPriceAed?: number | null;
  offerLabel?: string;
  enabled: boolean;
  /** Optional per-size condition deduction overrides (0 = No deduction, >0 = -AED, null = Agent review). */
  conditionDeductions?: Partial<Record<ConditionId, number | null>>;
}

export interface CatalogPhoneType {
  id: string;
  name: string;
  description: string;
  priceAdjustmentAed: number;
  enabled: boolean;
  sortOrder: number;
}

export interface CatalogPhoneStyle {
  id: string;
  name: string;
  description: string;
  priceAdjustmentAed: number;
  enabled: boolean;
  sortOrder: number;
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

export interface CatalogPhoneModel extends PhoneModel {
  enabled: boolean;
  reducedPriceAed?: number | null;
  offerLabel?: string;
  variants: ModelVariant[];
  availableTypeIds?: string[];
  availableStyleIds?: string[];
  /** Optional per-model condition deduction overrides (0 = No deduction, >0 = -AED, null = Agent review). */
  conditionDeductions?: Partial<Record<ConditionId, number | null>>;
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

export interface CatalogConditionTier extends ConditionTier {
  enabled: boolean;
}

export interface CatalogPriceRule {
  id: string;
  label?: string;
  brandId: string;
  modelId?: string;
  variantId?: string;
  typeId?: string;
  styleId?: string;
  regularPriceAed?: number | null;
  priceAdjustmentAed?: number;
  reducedPriceAed?: number | null;
  offerLabel?: string;
  enabled: boolean;
}

export interface CatalogConditionRule {
  id: string;
  label?: string;
  conditionId: ConditionId;
  brandId?: string;
  modelId?: string;
  variantId?: string;
  typeId?: string;
  styleId?: string;
  deductionAed: number | null; // 0 = No deduction, >0 = deduct AED, null = Agent review
  enabled: boolean;
}

export interface CatalogState {
  version: 1;
  brands: CatalogBrand[];
  models: CatalogPhoneModel[];
  phoneTypes: CatalogPhoneType[];
  phoneStyles: CatalogPhoneStyle[];
  conditionTiers: CatalogConditionTier[];
  priceRules: CatalogPriceRule[];
  conditionRules?: CatalogConditionRule[];
  updatedAtIso: string;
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
  kind: 'base' | 'adjustment' | 'offer' | 'deduction';
}

export interface ValuationBreakdown {
  currency: 'AED';
  isAgentQuote: boolean;
  appliedTierId: ConditionId;
  appliedTierTitle: string;
  maxPossibleAed: number;
  storageBaseAed: number;
  regularUnitPriceAed: number;
  reducedUnitPriceAed: number | null;
  reductionAed: number;
  bonusAed?: number;
  offerDirection?: 'bonus' | 'reduced' | 'none';
  hasSpecialOffer: boolean;
  offerLabel?: string;
  phoneTypeId?: string;
  phoneTypeName?: string;
  typeAdjustmentAed?: number;
  phoneStyleId?: string;
  phoneStyleName?: string;
  styleAdjustmentAed?: number;
  deductionAed: number;
  deductionSourceLabel?: string;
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
  shopNumber?: string;
  area: DubaiArea;
  country?: string;
  building: string; // Building / villa name or number
  flat?: string; // Apartment / villa number
  street?: string;
  landmark?: string;
  isDefault: boolean;
}

export interface PayoutPreference {
  method: PayoutMethod;
  /** Only for method === 'bank'. Stored normalized (ISO IBAN). */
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

/** Immutable copy of the seller's details at the moment the inquiry/order was placed. */
export interface SellerSnapshot {
  userId: string;
  fullName: string;
  phoneE164: string;
  email?: string;
  address: Omit<SavedAddress, 'id' | 'isDefault'>;
}

export interface CollectionDetails {
  shopNumber: string;
  area: DubaiArea;
  city: string;
  country?: string;
  address: string;
  landmark?: string;
  mapsUrl?: string;
  coordinates?: { lat: number; lng: number };
  preferredDate?: string;
  preferredWindow?: PickupWindow;
  notes?: string;
  submittedAtIso: string;
}

export interface InquiryPhoneItem {
  id: string;
  brandId: BrandId | 'other';
  brandName: string;
  modelId: string;
  modelName: string;
  storage: StorageCapacity | 'Custom';
  colorName: string;
  phoneTypeId?: string;
  phoneTypeName?: string;
  phoneStyleId?: string;
  phoneStyleName?: string;
  conditionId: ConditionId;
  conditionTitle: string;
  quantity: number;
  valuation: ValuationBreakdown;
  photos?: string[];
}

export interface AdminOfferResponse {
  status: 'pending' | 'accepted' | 'declined';
  respondedAtIso?: string;
  customerNote?: string;
}

export interface SaleDetails {
  quantity: number; // 1..MAX_PHONES_PER_ORDER
  shopNumber?: string;
  pickupDate?: string; // YYYY-MM-DD (Dubai local)
  pickupWindow?: PickupWindow;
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
  | 'new_inquiry'
  | 'contacted'
  | 'collection_arranged'
  | 'completed'
  | 'cancelled';

export type PayoutStatus = 'unpaid' | 'processing' | 'paid';

export interface StatusHistoryEntry {
  status: SubmissionStatus;
  atIso: string;
  note?: string;
}

export interface SellSubmissionRecord {
  referenceCode: string; // INQ-XXXXXX (legacy ARS-XXXXXX preserved)
  createdAtIso: string;
  updatedAtIso?: string;
  status: SubmissionStatus;
  userId: string;
  quoteRef?: string;
  contactName: string;
  contactPhone: string;
  brandId: BrandId | 'other';
  brandName: string;
  modelId: string;
  modelName: string;
  storage: StorageCapacity | 'Custom';
  colorName: string;
  phoneTypeId?: string;
  phoneTypeName?: string;
  phoneStyleId?: string;
  phoneStyleName?: string;
  conditionId: ConditionId;
  conditionTitle: string;
  valuation: ValuationBreakdown;
  items?: InquiryPhoneItem[];
  devicePhotos?: string[];
  offerResponse?: AdminOfferResponse;
  seller: SellerSnapshot;
  saleDetails: SaleDetails;
  collectionSubmitted: boolean;
  collectionDetails?: CollectionDetails;
  inquiryFingerprint?: string;
  /** Payout method for this inquiry; customer may change it until paid. */
  payout: PayoutPreference;
  adminFinalOfferAed?: number;
  expectedResaleAed?: number;
  assignedCourier?: string;
  payoutStatus?: PayoutStatus;
  payoutReference?: string;
  internalNotes?: string;
  /** Courier sighted the seller's Emirates ID and the name matches. */
  idVerified?: boolean;
  activationLockOff?: boolean;
  dataErased?: boolean;
  cancelledBy?: 'customer' | 'admin';
  statusHistory?: StatusHistoryEntry[];
  isDemo?: boolean;
}
