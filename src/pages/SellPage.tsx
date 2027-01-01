import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  CreditCard,
  ExternalLink,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  MessageSquareText,
  Minus,
  Pause,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Smartphone,
  Store,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { AnimatedAed } from '../components/MotionPrimitives';
import {
  LocationMapPicker,
  parseGoogleMapsCoords,
} from '../components/account/LocationMapPicker';
import { PayoutMethodPicker } from '../components/account/PayoutMethodPicker';
import { SignInPromptCard } from '../components/auth/SignInPromptCard';
import { WhatsAppIcon } from '../components/icons/WhatsAppIcon';
import { useAuth } from '../context/AuthContext';
import { useI18n, type TranslationKey } from '../context/I18nContext';
import { INSPECTION_VIDEO_CONFIG, SUPPORT_WHATSAPP_PRIMARY } from '../data/catalog';
import {
  DEFAULT_COUNTRY,
  SHIPPING_COUNTRIES,
  type DubaiArea,
} from '../data/dubaiAreas';
import { buildWhatsAppUrl, getModelImage } from '../lib/adminMetadata';
import { compressImageToDataUrl } from '../lib/imageUtils';
import {
  formatUaeMobile,
  formatWhatsAppInput,
  normalizeWhatsAppNumber,
  toEditableWhatsAppNumber,
} from '../lib/phone';
import {
  formatPickupDate,
  formatPickupSlot,
  getAvailablePickupDates,
  getPickupDateBounds,
} from '../lib/pickupSlots';
import { randomId, subscribeToDataChanges } from '../lib/storage';
import {
  calculateCatalogValuation,
  formatAed,
  resolveConditionDeduction,
} from '../lib/valuationEngine';
import {
  formatDeductionShort,
  getOrCreateSellActivitySessionId,
  resetSellActivitySessionId,
  trackSellerClick,
  type TrackSellerClickInput,
} from '../services/activityService';
import {
  CATALOG_STORAGE_KEY,
  getCustomerCatalog,
} from '../services/catalogService';
import {
  createOrUpdateCustomerInquiry,
  getPayoutLabel,
  getSubmissionForUser,
  submitInquiryCollectionDetails,
  type InquiryItemDraftInput,
} from '../services/submissionService';
import { getDefaultAddress, validatePayout } from '../services/userService';
import {
  MAX_PHONES_PER_ORDER,
  type BrandId,
  type ConditionId,
  type PayoutPreference,
  type SellSubmissionRecord,
  type StorageCapacity,
} from '../types/buyback';

/**
 * Restored Original 6-Step Flow (with Account Gate, Pre-Price Contact Capture & NO IMEI):
 *  Gate:   Inline WhatsApp account verification before browsing brands/models
 *  Step 1: Brand (admin-enabled brands — no prices)
 *  Step 2: Phone / Model (search + series filter — no prices)
 *  Step 3: Storage (color + compact type/style chips + big capacity cards — no prices)
 *  Step 4: Condition (expandable accordion with criteria checklist — no prices)
 *  Step 5: Video (InspectionVideoStage + optional quick device photos)
 *  Step 6: Offer (Name + WhatsApp gate creates ONE deduplicated inquiry -> 2-col Offer + Dubai Collection — ZERO IMEI!)
 */
type StepNumber = 1 | 2 | 3 | 4 | 5 | 6;

const STEP_DEFS: { step: StepNumber; labelKey: TranslationKey }[] = [
  { step: 1, labelKey: 'step.brand' },
  { step: 2, labelKey: 'step.phone' },
  { step: 3, labelKey: 'step.storage' },
  { step: 4, labelKey: 'step.condition' },
  { step: 5, labelKey: 'step.video' },
  { step: 6, labelKey: 'step.offer' },
];

const DRAFT_STORAGE_KEY = 'arsouq_sell_draft_v6';
const AUTO_ADVANCE_MS = 180;
const MAX_DEVICE_PHOTOS = 3;

interface LotDraftItem extends InquiryItemDraftInput {
  id: string;
  phoneTypeName?: string;
  phoneStyleName?: string;
  conditionTitle?: string;
}

interface SellDraftState {
  step: StepNumber;
  brandId: BrandId | 'other' | null;
  modelId: string | null;
  customDeviceName: string;
  variantId: string | null;
  storage: StorageCapacity | null;
  phoneTypeId: string | null;
  phoneStyleId: string | null;
  colorName: string;
  conditionId: ConditionId | null;
  quantity: number;
  inspectionRemarks: string;
  lotItems: LotDraftItem[];
  contactName: string;
  contactPhoneLocal: string;
  activeInquiryRef: string | null;
}

function readSavedDraft(): SellDraftState | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SellDraftState>;
    if (!parsed || typeof parsed.step !== 'number' || parsed.step < 1 || parsed.step > 6) {
      return null;
    }
    return {
      step: parsed.step as StepNumber,
      brandId: parsed.brandId ?? null,
      modelId: parsed.modelId ?? null,
      customDeviceName: parsed.customDeviceName ?? '',
      variantId: parsed.variantId ?? null,
      storage: parsed.storage ?? null,
      phoneTypeId: parsed.phoneTypeId ?? null,
      phoneStyleId: parsed.phoneStyleId ?? null,
      colorName: parsed.colorName ?? '',
      conditionId: parsed.conditionId ?? null,
      quantity:
        typeof parsed.quantity === 'number'
          ? Math.min(MAX_PHONES_PER_ORDER, Math.max(1, Math.floor(parsed.quantity)))
          : 1,
      inspectionRemarks:
        typeof parsed.inspectionRemarks === 'string' ? parsed.inspectionRemarks : '',
      lotItems: Array.isArray(parsed.lotItems) ? parsed.lotItems : [],
      contactName: parsed.contactName ?? '',
      contactPhoneLocal: parsed.contactPhoneLocal ?? '',
      activeInquiryRef: parsed.activeInquiryRef ?? null,
    };
  } catch {
    return null;
  }
}

function clearSavedDraft(): void {
  try {
    sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    sessionStorage.removeItem('arsouq_sell_draft_v5');
    sessionStorage.removeItem('arsouq_sell_draft_v4');
    sessionStorage.removeItem('arsouq_resume_draft');
  } catch {
    // Ignore
  }
}

const staggerStyle = (idx: number): React.CSSProperties =>
  ({ '--stagger': Math.min(idx, 8) }) as React.CSSProperties;

interface InspectionVideoStageProps {
  activeChapterIndex: number;
  onSelectChapter: (idx: number) => void;
}

const InspectionVideoStage: React.FC<InspectionVideoStageProps> = ({
  activeChapterIndex,
  onSelectChapter,
}) => {
  const hasRealVideo = Boolean(INSPECTION_VIDEO_CONFIG.src.trim());
  const [isPlayingPreview, setIsPlayingPreview] = useState(true);
  const [previewProgress, setPreviewProgress] = useState(12);

  useEffect(() => {
    if (hasRealVideo || !isPlayingPreview) return;
    const timer = window.setInterval(() => {
      setPreviewProgress((prev) => {
        const next = prev >= 100 ? 0 : prev + 2;
        const nextIdx = next < 34 ? 0 : next < 68 ? 1 : 2;
        onSelectChapter(nextIdx);
        return next;
      });
    }, 240);
    return () => window.clearInterval(timer);
  }, [hasRealVideo, isPlayingPreview, onSelectChapter]);

  const activeCheckpoint =
    INSPECTION_VIDEO_CONFIG.checkpoints[activeChapterIndex] ??
    INSPECTION_VIDEO_CONFIG.checkpoints[0];

  if (hasRealVideo) {
    return (
      <div className="fade-group shadow-ds-card overflow-hidden rounded-2xl border border-[#DCE7EE] bg-[#08141E] sm:rounded-3xl">
        <video
          src={INSPECTION_VIDEO_CONFIG.src}
          poster={INSPECTION_VIDEO_CONFIG.poster}
          controls
          autoPlay
          muted
          playsInline
          className="aspect-video max-h-[210px] w-full bg-[#08141E] object-cover sm:max-h-[260px]"
        >
          Your browser does not support embedded inspection videos.
        </video>
      </div>
    );
  }

  return (
    <div className="fade-group shadow-ds-card overflow-hidden rounded-2xl border border-[#DCE7EE] bg-[#08141E] text-white sm:rounded-3xl">
      <div className="relative aspect-video max-h-[210px] w-full overflow-hidden sm:max-h-[260px]">
        <img
          src={INSPECTION_VIDEO_CONFIG.poster}
          alt="Phone inspection guide"
          width={960}
          height={540}
          className="h-full w-full object-cover opacity-30"
        />
        <div className="bg-video-scrim pointer-events-none absolute inset-0" />

        <div className="absolute top-3 end-3">
          <span className="rounded-full bg-[#07121B]/65 px-2.5 py-1 font-mono text-xs font-medium text-[#DCE7EE] backdrop-blur-md">
            {INSPECTION_VIDEO_CONFIG.durationLabel}
          </span>
        </div>

        <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
          <button
            type="button"
            onClick={() => setIsPlayingPreview((p) => !p)}
            aria-label={isPlayingPreview ? 'Pause inspection preview' : 'Play inspection preview'}
            className="btn-press shadow-ds-on-dark flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-[#2095D3] text-white hover:bg-[#187BB2] sm:h-14 sm:w-14"
          >
            {isPlayingPreview ? (
              <Pause className="h-5 w-5 fill-current" />
            ) : (
              <Play className="ms-0.5 h-5 w-5 fill-current" />
            )}
          </button>

          <p className="mt-2.5 font-['Plus_Jakarta_Sans'] text-sm font-bold text-white sm:text-base">
            {activeCheckpoint.title}
          </p>
          <p className="mt-0.5 max-w-xs text-xs font-medium text-[#C5D5E0]">
            {activeCheckpoint.detail}
          </p>
        </div>

        <div className="absolute inset-x-0 bottom-0 px-4 pb-3">
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
            <div
              style={{ width: `${previewProgress}%` }}
              className="h-full rounded-full bg-[#2095D3] transition-[width] duration-200 ease-out"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

interface SellFlowProps {
  searchParams: URLSearchParams;
}

const SellPageFlow: React.FC<SellFlowProps> = ({ searchParams }) => {
  const { user, isVerified, isBlocked, refreshUser } = useAuth();
  const { t } = useI18n();
  const advanceTimerRef = useRef<number | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const urlTrackedRef = useRef(false);
  const lastLoggedSearchRef = useRef('');
  const availableDates = useMemo(() => getAvailablePickupDates(4), []);
  const { minDateKey, maxDateKey } = useMemo(() => getPickupDateBounds(30), []);
  const [catalogTick, setCatalogTick] = useState(0);

  useEffect(() => {
    return subscribeToDataChanges([CATALOG_STORAGE_KEY], () => setCatalogTick((v) => v + 1));
  }, []);

  const catalog = useMemo(() => {
    if (!isVerified || isBlocked) return null;
    try {
      return getCustomerCatalog();
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVerified, isBlocked, catalogTick]);

  const initial = useMemo((): {
    draft: SellDraftState;
    activeInquiry: SellSubmissionRecord | null;
    intentLabel: string | undefined;
  } => {
    const inquiryParam = searchParams.get('inquiry');
    const brandParam = searchParams.get('brand');
    const modelParam = searchParams.get('model');

    if (inquiryParam && user && user.phoneVerifiedAt) {
      const existing = getSubmissionForUser(inquiryParam, user.id);
      if (existing && existing.status !== 'cancelled') {
        return {
          draft: {
            step: 6,
            brandId: existing.brandId,
            modelId: existing.modelId === 'other-device' ? 'other-device' : existing.modelId,
            customDeviceName: existing.modelId === 'other-device' ? existing.modelName : '',
            variantId: null,
            storage: existing.storage === 'Custom' ? null : existing.storage,
            phoneTypeId: existing.phoneTypeId ?? null,
            phoneStyleId: existing.phoneStyleId ?? null,
            colorName: existing.colorName === 'Standard' ? '' : existing.colorName,
            conditionId: existing.conditionId,
            quantity: existing.saleDetails.quantity || 1,
            inspectionRemarks: existing.inspectionRemarks ?? '',
            lotItems: (existing.items ?? []).slice(1).map((it) => ({
              id: it.id,
              brandId: it.brandId,
              brandName: it.brandName,
              modelId: it.modelId,
              modelName: it.modelName,
              storage: it.storage,
              colorName: it.colorName,
              phoneTypeId: it.phoneTypeId,
              phoneTypeName: it.phoneTypeName,
              phoneStyleId: it.phoneStyleId,
              phoneStyleName: it.phoneStyleName,
              conditionId: it.conditionId,
              conditionTitle: it.conditionTitle,
              quantity: it.quantity,
              inspectionRemarks: it.inspectionRemarks,
            })),
            contactName: existing.contactName || user.fullName,
            contactPhoneLocal: toEditableWhatsAppNumber(existing.contactPhone || user.phoneE164),
            activeInquiryRef: existing.referenceCode,
          },
          activeInquiry: existing,
          intentLabel: existing.modelName,
        };
      }
    }

    if (modelParam && brandParam) {
      return {
        draft: {
          step: 3,
          brandId: brandParam,
          modelId: modelParam,
          customDeviceName: '',
          variantId: null,
          storage: null,
          phoneTypeId: null,
          phoneStyleId: null,
          colorName: '',
          conditionId: null,
          quantity: 1,
          inspectionRemarks: '',
          lotItems: [],
          contactName: user?.fullName ?? '',
          contactPhoneLocal: user ? toEditableWhatsAppNumber(user.phoneE164) : '',
          activeInquiryRef: null,
        },
        activeInquiry: null,
        intentLabel: undefined,
      };
    }

    if (brandParam) {
      return {
        draft: {
          step: 2,
          brandId: brandParam,
          modelId: null,
          customDeviceName: '',
          variantId: null,
          storage: null,
          phoneTypeId: null,
          phoneStyleId: null,
          colorName: '',
          conditionId: null,
          quantity: 1,
          inspectionRemarks: '',
          lotItems: [],
          contactName: user?.fullName ?? '',
          contactPhoneLocal: user ? toEditableWhatsAppNumber(user.phoneE164) : '',
          activeInquiryRef: null,
        },
        activeInquiry: null,
        intentLabel: undefined,
      };
    }

    const saved = readSavedDraft();
    if (saved) {
      const hydrated =
        saved.activeInquiryRef && user
          ? getSubmissionForUser(saved.activeInquiryRef, user.id)
          : null;
      return { draft: saved, activeInquiry: hydrated, intentLabel: undefined };
    }

    return {
      draft: {
        step: 1,
        brandId: null,
        modelId: null,
        customDeviceName: '',
        variantId: null,
        storage: null,
        phoneTypeId: null,
        phoneStyleId: null,
        colorName: '',
        conditionId: null,
        quantity: 1,
        inspectionRemarks: '',
        lotItems: [],
        contactName: user?.fullName ?? '',
        contactPhoneLocal: user ? toEditableWhatsAppNumber(user.phoneE164) : '',
        activeInquiryRef: null,
      },
      activeInquiry: null,
      intentLabel: undefined,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [currentStep, setCurrentStep] = useState<StepNumber>(initial.draft.step);
  const [transitionDir, setTransitionDir] = useState<'forward' | 'backward'>('forward');

  const [selectedBrandId, setSelectedBrandId] = useState<BrandId | 'other' | null>(
    initial.draft.brandId
  );
  const [selectedModelId, setSelectedModelId] = useState<string | null>(initial.draft.modelId);
  const [customDeviceName, setCustomDeviceName] = useState(initial.draft.customDeviceName);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    initial.draft.variantId
  );
  const [selectedStorage, setSelectedStorage] = useState<StorageCapacity | null>(
    initial.draft.storage
  );
  const [selectedPhoneTypeId, setSelectedPhoneTypeId] = useState<string | null>(
    initial.draft.phoneTypeId
  );
  const [selectedPhoneStyleId, setSelectedPhoneStyleId] = useState<string | null>(
    initial.draft.phoneStyleId
  );
  const [selectedColor, setSelectedColor] = useState<string>(initial.draft.colorName);
  const [selectedConditionId, setSelectedConditionId] = useState<ConditionId | null>(
    initial.draft.conditionId
  );
  const [expandedCondition, setExpandedCondition] = useState<ConditionId | null>(
    initial.draft.conditionId
  );
  const [activeVideoChapter, setActiveVideoChapter] = useState(0);
  const [inspectionRemarks, setInspectionRemarks] = useState<string>(
    initial.draft.inspectionRemarks
  );
  const lastLoggedRemarkRef = useRef<string>(initial.draft.inspectionRemarks.trim());
  const [quantity, setQuantity] = useState<number>(initial.draft.quantity);

  // Multi-phone lot cart (for shops / multiple devices in one inquiry)
  const [lotItems, setLotItems] = useState<LotDraftItem[]>(initial.draft.lotItems);

  // Optional device photos (up to 3 compressed data URLs)
  const [devicePhotos, setDevicePhotos] = useState<string[]>(
    initial.activeInquiry?.devicePhotos ?? []
  );
  const [photoBusy, setPhotoBusy] = useState(false);

  // Pre-price contact fields on Step 6 (prefilled from verified account)
  const [contactName, setContactName] = useState<string>(
    initial.draft.contactName || user?.fullName || ''
  );
  const [contactPhoneLocal, setContactPhoneLocal] = useState<string>(
    initial.draft.contactPhoneLocal || (user ? toEditableWhatsAppNumber(user.phoneE164) : '')
  );
  const [activeInquiry, setActiveInquiry] = useState<SellSubmissionRecord | null>(
    initial.activeInquiry
  );

  // Collection details on Step 6 (NO IMEI!)
  const defaultAddr = user ? getDefaultAddress(user) : null;
  const [shopNumber, setShopNumber] = useState<string>(
    initial.activeInquiry?.collectionDetails?.shopNumber || defaultAddr?.shopNumber || ''
  );
  const [area, setArea] = useState<DubaiArea>(
    initial.activeInquiry?.collectionDetails?.area || defaultAddr?.area || ''
  );
  const [countryChoice, setCountryChoice] = useState<string>(() => {
    const saved =
      initial.activeInquiry?.collectionDetails?.country || defaultAddr?.country || DEFAULT_COUNTRY;
    return (SHIPPING_COUNTRIES as readonly string[]).includes(saved) && saved !== 'Other Country'
      ? saved
      : saved === DEFAULT_COUNTRY
        ? DEFAULT_COUNTRY
        : 'Other Country';
  });
  const [customCountry, setCustomCountry] = useState<string>(() => {
    const saved =
      initial.activeInquiry?.collectionDetails?.country || defaultAddr?.country || DEFAULT_COUNTRY;
    return (SHIPPING_COUNTRIES as readonly string[]).includes(saved) ? '' : saved;
  });
  const [collectionAddress, setCollectionAddress] = useState<string>(
    initial.activeInquiry?.collectionDetails?.address || defaultAddr?.building || ''
  );
  const [landmark, setLandmark] = useState<string>(
    initial.activeInquiry?.collectionDetails?.landmark || defaultAddr?.landmark || ''
  );
  const [mapsUrl, setMapsUrl] = useState<string>(
    initial.activeInquiry?.collectionDetails?.mapsUrl || ''
  );
  const [coordinates, setCoordinates] = useState<{ lat: number; lng: number } | undefined>(
    initial.activeInquiry?.collectionDetails?.coordinates
  );
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [showMapPicker, setShowMapPicker] = useState(false);

  const [pickupDate, setPickupDate] = useState<string>(
    initial.activeInquiry?.collectionDetails?.preferredDate || availableDates[0]?.dateKey || ''
  );
  const [payout, setPayout] = useState<PayoutPreference>(
    initial.activeInquiry?.payout || user?.payout || { method: 'cash' }
  );
  const [collectionNotes, setCollectionNotes] = useState<string>(
    initial.activeInquiry?.collectionDetails?.notes || ''
  );
  const [saveAsDefaultAddress, setSaveAsDefaultAddress] = useState(true);

  const [modelQuery, setModelQuery] = useState('');
  const [seriesFilter, setSeriesFilter] = useState('all');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [completedRecord, setCompletedRecord] = useState<SellSubmissionRecord | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    };
  }, []);

  // Persist draft without devicePhotos
  useEffect(() => {
    if (completedRecord || !isVerified) return;
    try {
      const draft: SellDraftState = {
        step: currentStep,
        brandId: selectedBrandId,
        modelId: selectedModelId,
        customDeviceName,
        variantId: selectedVariantId,
        storage: selectedStorage,
        phoneTypeId: selectedPhoneTypeId,
        phoneStyleId: selectedPhoneStyleId,
        colorName: selectedColor,
        conditionId: selectedConditionId,
        quantity,
        inspectionRemarks,
        lotItems: lotItems.map((it) => ({ ...it, photos: undefined })),
        contactName,
        contactPhoneLocal,
        activeInquiryRef: activeInquiry?.referenceCode ?? null,
      };
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore quota issues
    }
  }, [
    completedRecord,
    isVerified,
    currentStep,
    selectedBrandId,
    selectedModelId,
    customDeviceName,
    selectedVariantId,
    selectedStorage,
    selectedPhoneTypeId,
    selectedPhoneStyleId,
    selectedColor,
    selectedConditionId,
    quantity,
    inspectionRemarks,
    lotItems,
    contactName,
    contactPhoneLocal,
    activeInquiry?.referenceCode,
  ]);

  const isCustomDevice =
    selectedBrandId === 'other' || selectedModelId === 'other-device';

  const selectedBrand = useMemo(() => {
    if (!catalog || !selectedBrandId || selectedBrandId === 'other') return null;
    return catalog.brands.find((b) => b.id === selectedBrandId) ?? null;
  }, [catalog, selectedBrandId]);

  const selectedModel = useMemo(() => {
    if (!catalog || !selectedModelId || selectedModelId === 'other-device') return null;
    return catalog.models.find((m) => m.id === selectedModelId) ?? null;
  }, [catalog, selectedModelId]);

  const brandModels = useMemo(() => {
    if (!catalog) return [];
    if (!selectedBrandId || selectedBrandId === 'other') return catalog.models;
    return catalog.models.filter((m) => m.brandId === selectedBrandId);
  }, [catalog, selectedBrandId]);

  const availableSeries = useMemo(
    () => Array.from(new Set(brandModels.map((m) => m.series))),
    [brandModels]
  );

  const filteredModels = useMemo(() => {
    if (!catalog) return [];
    const q = modelQuery.trim().toLowerCase();
    let pool = brandModels;
    if (q) {
      const localMatches = brandModels.filter(
        (m) => m.name.toLowerCase().includes(q) || m.series.toLowerCase().includes(q)
      );
      pool =
        localMatches.length > 0
          ? localMatches
          : catalog.models.filter(
              (m) => m.name.toLowerCase().includes(q) || m.series.toLowerCase().includes(q)
            );
    } else if (seriesFilter !== 'all') {
      pool = pool.filter((m) => m.series === seriesFilter);
    }
    return pool;
  }, [catalog, brandModels, modelQuery, seriesFilter]);

  const modelVariants = useMemo(() => selectedModel?.variants ?? [], [selectedModel]);
  const activeVariant = useMemo(() => {
    if (!modelVariants.length) return null;
    if (!selectedVariantId && !selectedStorage) return null;
    return (
      modelVariants.find(
        (v) => v.id === selectedVariantId || v.capacity === selectedStorage
      ) ?? null
    );
  }, [modelVariants, selectedVariantId, selectedStorage]);

  const availableTypes = useMemo(() => {
    if (!catalog) return [];
    if (
      selectedModel &&
      Array.isArray(selectedModel.availableTypeIds) &&
      selectedModel.availableTypeIds.length > 0
    ) {
      const filtered = catalog.phoneTypes.filter((tItem) =>
        selectedModel.availableTypeIds!.includes(tItem.id)
      );
      if (filtered.length > 0) return filtered;
    }
    return catalog.phoneTypes;
  }, [catalog, selectedModel]);

  const activePhoneType = useMemo(() => {
    if (!availableTypes.length || !selectedPhoneTypeId) return null;
    return availableTypes.find((tItem) => tItem.id === selectedPhoneTypeId) ?? null;
  }, [availableTypes, selectedPhoneTypeId]);

  const availableStyles = useMemo(() => {
    if (!catalog) return [];
    if (
      selectedModel &&
      Array.isArray(selectedModel.availableStyleIds) &&
      selectedModel.availableStyleIds.length > 0
    ) {
      const filtered = catalog.phoneStyles.filter((sItem) =>
        selectedModel.availableStyleIds!.includes(sItem.id)
      );
      if (filtered.length > 0) return filtered;
    }
    return catalog.phoneStyles;
  }, [catalog, selectedModel]);

  const activePhoneStyle = useMemo(() => {
    if (!availableStyles.length || !selectedPhoneStyleId) return null;
    return availableStyles.find((sItem) => sItem.id === selectedPhoneStyleId) ?? null;
  }, [availableStyles, selectedPhoneStyleId]);

  const availableConditions = useMemo(() => catalog?.conditionTiers ?? [], [catalog]);
  const activeCondition = useMemo(() => {
    if (isCustomDevice || !availableConditions.length || !selectedConditionId) return null;
    return availableConditions.find((c) => c.id === selectedConditionId) ?? null;
  }, [isCustomDevice, availableConditions, selectedConditionId]);

  const formatConditionLabel = (title: string): string => {
    if (selectedBrand && selectedBrand.id !== 'apple') {
      return title.replace(/\bApple\b/, selectedBrand.name);
    }
    return title;
  };

  const conditionAgentWaUrl = useMemo(() => {
    const deviceLabel = [
      selectedBrand?.name ?? '',
      selectedModel?.name ?? (customDeviceName.trim() || 'phone'),
    ]
      .filter(Boolean)
      .join(' ');
    const spec = activeVariant ? ` (${activeVariant.capacity})` : '';
    return buildWhatsAppUrl(
      SUPPORT_WHATSAPP_PRIMARY,
      `Hello arsouq, I need help checking the condition of my ${deviceLabel}${spec}. Could an agent assist me?`
    );
  }, [selectedBrand?.name, selectedModel?.name, customDeviceName, activeVariant]);

  const inspectorWaUrl = useMemo(() => {
    const deviceLabel = [
      selectedBrand?.name ?? '',
      selectedModel?.name ?? (customDeviceName.trim() || 'phone'),
    ]
      .filter(Boolean)
      .join(' ');
    const spec = activeVariant ? ` (${activeVariant.capacity})` : '';
    const condLabel = activeCondition
      ? ` — ${selectedBrand && selectedBrand.id !== 'apple' ? activeCondition.title.replace(/\bApple\b/, selectedBrand.name) : activeCondition.title}`
      : '';
    const trimmedRemark = inspectionRemarks.trim();
    const remarkPart = trimmedRemark ? ` Remarks: ${trimmedRemark}` : '';
    return buildWhatsAppUrl(
      SUPPORT_WHATSAPP_PRIMARY,
      `Hello arsouq, I'm on the inspection step for my ${deviceLabel}${spec}${condLabel}.${remarkPart} Can an inspector help me check my device?`
    );
  }, [
    selectedBrand,
    selectedModel?.name,
    customDeviceName,
    activeVariant,
    activeCondition,
    inspectionRemarks,
  ]);

  const activeExpandedCondition: ConditionId | null = expandedCondition;

  const logClick = (payload: Omit<TrackSellerClickInput, 'sessionId' | 'user'>) => {
    if (!user || !isVerified || isBlocked) return;
    const sessionId = getOrCreateSellActivitySessionId(user.id);
    trackSellerClick({
      ...payload,
      sessionId,
      user: {
        id: user.id,
        fullName: contactName.trim() || user.fullName || 'Seller',
        phoneE164: normalizeWhatsAppNumber(contactPhoneLocal) || user.phoneE164,
        area: defaultAddr?.area,
      },
    });
  };

  const computeAdminEstimate = (overrides?: {
    model?: typeof selectedModel;
    variantIdOrCapacity?: string | null;
    phoneTypeId?: string | null;
    phoneStyleId?: string | null;
    conditionId?: ConditionId;
    qty?: number;
  }): number | null => {
    const model = overrides?.model !== undefined ? overrides.model : selectedModel;
    if (!catalog || !model) return null;
    try {
      const val = calculateCatalogValuation({
        catalog,
        model,
        variantIdOrCapacity:
          overrides?.variantIdOrCapacity !== undefined
            ? overrides.variantIdOrCapacity
            : activeVariant?.id ?? activeVariant?.capacity ?? null,
        phoneTypeId:
          overrides?.phoneTypeId !== undefined
            ? overrides.phoneTypeId
            : activePhoneType?.id ?? null,
        phoneStyleId:
          overrides?.phoneStyleId !== undefined
            ? overrides.phoneStyleId
            : activePhoneStyle?.id ?? null,
        conditionId: overrides?.conditionId ?? activeCondition?.id ?? 'zero-scratch',
        quantity: overrides?.qty ?? quantity,
      });
      return val.isAgentQuote ? null : val.unitEstimateAed;
    } catch {
      return null;
    }
  };

  // Track initial URL deep-link brand/model selection once (StrictMode-safe)
  useEffect(() => {
    if (urlTrackedRef.current || !catalog || !isVerified || isBlocked || !user) return;
    const brandParam = searchParams.get('brand');
    const modelParam = searchParams.get('model');
    if (!brandParam && !modelParam) {
      urlTrackedRef.current = true;
      return;
    }
    urlTrackedRef.current = true;
    const sessionId = getOrCreateSellActivitySessionId(user.id);
    const brandObj = brandParam
      ? catalog.brands.find((b) => b.id === brandParam) ?? null
      : null;
    const modelObj = modelParam
      ? catalog.models.find((m) => m.id === modelParam) ?? null
      : null;

    if (modelObj) {
      const resolvedBrandName =
        brandObj?.name ??
        catalog.brands.find((b) => b.id === modelObj.brandId)?.name ??
        modelObj.brandId;
      trackSellerClick({
        sessionId,
        user: {
          id: user.id,
          fullName: user.fullName || 'Seller',
          phoneE164: user.phoneE164,
          area: defaultAddr?.area,
        },
        step: 2,
        type: 'model_selected',
        label: `Clicked phone: ${modelObj.name}`,
        brandId: modelObj.brandId,
        brandName: resolvedBrandName,
        modelId: modelObj.id,
        modelName: modelObj.name,
        estimatedPriceAed: modelObj.basePriceAed,
      });
    } else if (brandObj) {
      trackSellerClick({
        sessionId,
        user: {
          id: user.id,
          fullName: user.fullName || 'Seller',
          phoneE164: user.phoneE164,
          area: defaultAddr?.area,
        },
        step: 1,
        type: 'brand_selected',
        label: `Clicked brand: ${brandObj.name}`,
        brandId: brandObj.id,
        brandName: brandObj.name,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, isVerified, isBlocked, user]);

  // Debounced model search tracking on Step 2
  useEffect(() => {
    if (currentStep !== 2 || !isVerified || isBlocked || !user) return;
    const q = modelQuery.trim();
    if (q.length < 2 || q === lastLoggedSearchRef.current) return;
    const timer = window.setTimeout(() => {
      lastLoggedSearchRef.current = q;
      const sessionId = getOrCreateSellActivitySessionId(user.id);
      trackSellerClick({
        sessionId,
        user: {
          id: user.id,
          fullName: contactName.trim() || user.fullName || 'Seller',
          phoneE164: normalizeWhatsAppNumber(contactPhoneLocal) || user.phoneE164,
          area: defaultAddr?.area,
        },
        step: 2,
        type: 'model_searched',
        label: `Searched "${q}"`,
        searchQuery: q,
        brandId: selectedBrand?.id,
        brandName: selectedBrand?.name,
      });
    }, 700);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelQuery, currentStep, isVerified, isBlocked, user]);

  // Live customer-facing final payout preview (never leaks deduction amounts)
  const livePreviewConditionId: ConditionId | null =
    selectedConditionId ?? activeExpandedCondition ?? null;

  const livePreviewValuation = useMemo(() => {
    if (!catalog || isCustomDevice || !selectedModel || !activeVariant || !livePreviewConditionId) {
      return null;
    }
    return calculateCatalogValuation({
      catalog,
      model: selectedModel,
      variantIdOrCapacity: activeVariant.id,
      phoneTypeId: activePhoneType?.id ?? null,
      phoneStyleId: activePhoneStyle?.id ?? null,
      conditionId: livePreviewConditionId,
      quantity,
    });
  }, [
    catalog,
    isCustomDevice,
    selectedModel,
    activeVariant,
    activePhoneType,
    activePhoneStyle,
    livePreviewConditionId,
    quantity,
  ]);

  // Live real-time sync: if admin edits prices/deductions while customer views an open offer on Step 6,
  // update that exact inquiry in place (never creating duplicates or modifying submitted inquiries).
  useEffect(() => {
    if (catalogTick === 0) return;
    if (currentStep !== 6 || !activeInquiry || activeInquiry.collectionSubmitted) return;
    const normalizedPhone =
      normalizeWhatsAppNumber(contactPhoneLocal) || activeInquiry.contactPhone;
    if (!normalizedPhone) return;
    try {
      const updated = createOrUpdateCustomerInquiry({
        activeInquiryRef: activeInquiry.referenceCode,
        contactName: contactName.trim() || activeInquiry.contactName,
        contactPhone: normalizedPhone,
        brandId: activeInquiry.brandId,
        brandName: activeInquiry.brandName,
        modelId: activeInquiry.modelId,
        modelName: activeInquiry.modelName,
        variantId: activeVariant?.id ?? null,
        storage: activeInquiry.storage,
        colorName: activeInquiry.colorName,
        phoneTypeId: activeInquiry.phoneTypeId,
        phoneStyleId: activeInquiry.phoneStyleId,
        conditionId: activeInquiry.conditionId,
        quantity: activeInquiry.saleDetails.quantity || quantity,
        extraItems: lotItems,
        devicePhotos,
        inspectionRemarks: inspectionRemarks.trim(),
      });
      setActiveInquiry(updated);
    } catch {
      // Ignore transient catalog sync errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogTick]);

  const goToStep = (target: StepNumber) => {
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    setTransitionDir(target >= currentStep ? 'forward' : 'backward');
    setCurrentStep(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scheduleNext = (target: StepNumber) => {
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = window.setTimeout(() => goToStep(target), AUTO_ADVANCE_MS);
  };

  const handleStepBack = () => {
    if (currentStep <= 1) return;
    if (isCustomDevice && currentStep === 5) {
      goToStep(1);
      return;
    }
    if (isCustomDevice && currentStep === 6) {
      goToStep(5);
      return;
    }
    goToStep((currentStep - 1) as StepNumber);
  };

  const canJumpTo = (step: StepNumber): boolean => {
    if (!isVerified || isBlocked || completedRecord) return false;
    if (step === 1) return true;
    if (isCustomDevice) return step === 5 || step === 6;
    if (step === 2) return Boolean(selectedBrandId);
    if (step === 3) return Boolean(selectedBrandId && selectedModel);
    if (step === 4) return Boolean(selectedBrandId && selectedModel && activeVariant);
    if (step === 5 || step === 6) {
      return Boolean(
        (selectedBrandId && selectedModel && activeVariant && selectedConditionId) ||
          lotItems.length > 0
      );
    }
    return false;
  };

  const handleSelectBrand = (brandId: BrandId) => {
    const brandName = catalog?.brands.find((b) => b.id === brandId)?.name ?? brandId;
    logClick({
      step: 1,
      type: 'brand_selected',
      label: `Clicked brand: ${brandName}`,
      brandId,
      brandName,
    });
    if (brandId !== selectedBrandId) {
      setSelectedBrandId(brandId);
      setSelectedModelId(null);
      setSelectedVariantId(null);
      setSelectedStorage(null);
      setSelectedColor('');
      setSelectedConditionId(null);
      setExpandedCondition(null);
      setSeriesFilter('all');
      setModelQuery('');
    }
    scheduleNext(2);
  };

  const handleSelectCustomDevice = () => {
    logClick({
      step: currentStep,
      type: 'custom_device_selected',
      label: 'Clicked unlisted / custom phone',
      brandId: 'other',
      brandName: 'Other / Unlisted',
      isCustomDevice: true,
    });
    setSelectedBrandId('other');
    setSelectedModelId('other-device');
    setSelectedConditionId('others-agent');
    setActiveVideoChapter(0);
    scheduleNext(5);
  };

  const handleSelectModel = (modelId: string) => {
    const model = catalog?.models.find((m) => m.id === modelId);
    if (!model) return;
    const brandName =
      catalog?.brands.find((b) => b.id === model.brandId)?.name ?? model.brandId;
    logClick({
      step: 2,
      type: 'model_selected',
      label: `Clicked phone: ${model.name}`,
      brandId: model.brandId,
      brandName,
      modelId: model.id,
      modelName: model.name,
      estimatedPriceAed: model.basePriceAed,
    });
    setSelectedBrandId(model.brandId);
    setSelectedModelId(model.id);
    setSelectedVariantId(null);
    setSelectedStorage(null);
    setSelectedColor('');
    setSelectedPhoneTypeId(null);
    setSelectedPhoneStyleId(null);
    setSelectedConditionId(null);
    setExpandedCondition(null);
    scheduleNext(3);
  };

  const handleSelectStorage = (variantId: string, capacity: StorageCapacity) => {
    setSelectedVariantId(variantId);
    setSelectedStorage(capacity);
    logClick({
      step: 3,
      type: 'storage_selected',
      label: `Selected storage: ${capacity}`,
      brandId: selectedBrand?.id,
      brandName: selectedBrand?.name,
      modelId: selectedModel?.id,
      modelName: selectedModel?.name,
      variantId,
      storage: capacity,
      estimatedPriceAed: computeAdminEstimate({ variantIdOrCapacity: variantId }),
    });
  };

  const handleContinueFromStorage = () => {
    if (!activeVariant) return;
    logClick({
      step: 3,
      type: 'storage_confirmed',
      label: `Confirmed ${activeVariant.capacity} & continued to Condition`,
      brandId: selectedBrand?.id,
      brandName: selectedBrand?.name,
      modelId: selectedModel?.id,
      modelName: selectedModel?.name,
      variantId: activeVariant.id,
      storage: activeVariant.capacity,
      colorName: selectedColor || undefined,
      phoneTypeId: activePhoneType?.id,
      phoneTypeName: activePhoneType?.name,
      phoneStyleId: activePhoneStyle?.id,
      phoneStyleName: activePhoneStyle?.name,
      estimatedPriceAed: computeAdminEstimate(),
    });
    if (!selectedConditionId) {
      setExpandedCondition(null);
    }
    goToStep(4);
  };

  const handleToggleCondition = (conditionId: ConditionId) => {
    const isExpanding = expandedCondition !== conditionId;
    setExpandedCondition(isExpanding ? conditionId : null);
    if (isExpanding) {
      setSelectedConditionId(conditionId);
    }
    if (isExpanding && catalog && selectedModel) {
      const tier = availableConditions.find((c) => c.id === conditionId);
      const resolvedDed = resolveConditionDeduction({
        catalog,
        model: selectedModel,
        variantIdOrCapacity: activeVariant?.id ?? null,
        phoneTypeId: activePhoneType?.id ?? null,
        phoneStyleId: activePhoneStyle?.id ?? null,
        conditionId,
      });
      const condTitle = tier?.title ?? conditionId;
      logClick({
        step: 4,
        type: 'condition_inspected',
        label: `Checked ${condTitle} condition (${formatDeductionShort(resolvedDed.deductionAed)})`,
        brandId: selectedBrand?.id,
        brandName: selectedBrand?.name,
        modelId: selectedModel.id,
        modelName: selectedModel.name,
        variantId: activeVariant?.id,
        storage: activeVariant?.capacity,
        colorName: selectedColor || undefined,
        phoneTypeId: activePhoneType?.id,
        phoneTypeName: activePhoneType?.name,
        phoneStyleId: activePhoneStyle?.id,
        phoneStyleName: activePhoneStyle?.name,
        conditionId,
        conditionTitle: condTitle,
        deductionAed: resolvedDed.deductionAed,
        deductionSourceLabel: resolvedDed.sourceLabel,
        estimatedPriceAed: computeAdminEstimate({ conditionId }),
      });
    }
  };

  const handleConfirmCondition = (conditionId: ConditionId) => {
    if (catalog && selectedModel) {
      const tier = availableConditions.find((c) => c.id === conditionId);
      const resolvedDed = resolveConditionDeduction({
        catalog,
        model: selectedModel,
        variantIdOrCapacity: activeVariant?.id ?? null,
        phoneTypeId: activePhoneType?.id ?? null,
        phoneStyleId: activePhoneStyle?.id ?? null,
        conditionId,
      });
      const condTitle = tier?.title ?? conditionId;
      logClick({
        step: 4,
        type: 'condition_confirmed',
        label: `Selected ${condTitle} condition (${formatDeductionShort(resolvedDed.deductionAed)})`,
        brandId: selectedBrand?.id,
        brandName: selectedBrand?.name,
        modelId: selectedModel.id,
        modelName: selectedModel.name,
        variantId: activeVariant?.id,
        storage: activeVariant?.capacity,
        colorName: selectedColor || undefined,
        phoneTypeId: activePhoneType?.id,
        phoneTypeName: activePhoneType?.name,
        phoneStyleId: activePhoneStyle?.id,
        phoneStyleName: activePhoneStyle?.name,
        conditionId,
        conditionTitle: condTitle,
        deductionAed: resolvedDed.deductionAed,
        deductionSourceLabel: resolvedDed.sourceLabel,
        estimatedPriceAed: computeAdminEstimate({ conditionId }),
      });
    }
    setSelectedConditionId(conditionId);
    setActiveVideoChapter(0);
    goToStep(5);
  };

  const handleAddPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setPhotoBusy(true);
    setErrors((prev) => ({ ...prev, photos: '' }));
    try {
      const remaining = MAX_DEVICE_PHOTOS - devicePhotos.length;
      const slice = Array.from(files).slice(0, Math.max(0, remaining));
      const compressed = await Promise.all(
        slice.map((file) => compressImageToDataUrl(file, 800, 0.7))
      );
      setDevicePhotos((prev) => [...prev, ...compressed].slice(0, MAX_DEVICE_PHOTOS));
      if (compressed.length > 0) {
        logClick({
          step: 5,
          type: 'photos_added',
          label: `Added ${compressed.length} device photo${compressed.length === 1 ? '' : 's'}`,
          brandId: selectedBrand?.id,
          brandName: selectedBrand?.name,
          modelId: selectedModel?.id,
          modelName: selectedModel?.name,
          storage: activeVariant?.capacity,
        });
      }
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        photos: err instanceof Error ? err.message : 'Could not attach image.',
      }));
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleAddCurrentToLot = () => {
    if (!selectedModel) return;
    logClick({
      step: currentStep,
      type: 'lot_item_added',
      label: `Added ${quantity}× ${selectedModel.name} (${activeVariant?.capacity ?? 'Standard'}) to multi-phone lot`,
      brandId: selectedBrand?.id ?? selectedModel.brandId,
      brandName: selectedBrand?.name ?? selectedModel.brandId,
      modelId: selectedModel.id,
      modelName: selectedModel.name,
      storage: activeVariant?.capacity ?? 'Standard',
      quantity,
      estimatedPriceAed: computeAdminEstimate(),
    });
    const item: LotDraftItem = {
      id: randomId('lot_', 5),
      brandId: selectedBrand?.id ?? selectedModel.brandId,
      brandName: selectedBrand?.name ?? selectedModel.brandId,
      modelId: selectedModel.id,
      modelName: selectedModel.name,
      variantId: activeVariant?.id ?? null,
      storage: activeVariant?.capacity ?? 'Standard',
      colorName: selectedColor || 'Standard',
      phoneTypeId: activePhoneType?.id,
      phoneTypeName: activePhoneType?.name,
      phoneStyleId: activePhoneStyle?.id,
      phoneStyleName: activePhoneStyle?.name,
      conditionId: activeCondition?.id ?? 'zero-scratch',
      conditionTitle: activeCondition?.title ?? 'Flawless',
      quantity,
      inspectionRemarks: inspectionRemarks.trim() || undefined,
    };
    setLotItems((prev) => [...prev, item]);
    setSelectedBrandId(null);
    setSelectedModelId(null);
    setSelectedVariantId(null);
    setSelectedStorage(null);
    setSelectedColor('');
    setSelectedConditionId(null);
    setExpandedCondition(null);
    setInspectionRemarks('');
    lastLoggedRemarkRef.current = '';
    setQuantity(1);
    goToStep(1);
  };

  const handleRemoveLotItem = (id: string) => {
    setLotItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleUseCurrentLocation = () => {
    setLocationError(null);
    if (!navigator.geolocation) {
      setLocationError('Location is not supported by your browser. You can paste a Google Maps link instead.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCoordinates({ lat, lng });
        setMapsUrl(`https://www.google.com/maps?q=${lat},${lng}`);
        setLocating(false);
      },
      () => {
        setLocating(false);
        setLocationError('Could not access location. Please allow permission or paste a Google Maps link.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Step 6 Pre-Price Contact submit -> creates/updates ONE deduplicated inquiry immediately!
  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const hasCurrentPhone = Boolean(
      selectedModel || (isCustomDevice && customDeviceName.trim().length >= 2)
    );
    if (!hasCurrentPhone && lotItems.length === 0) {
      nextErrors.customDeviceName = 'Enter the phone name and storage.';
    }
    if (contactName.trim().length < 2) {
      nextErrors.contactName = t('auth.nameInvalid');
    }
    const normalizedPhone = normalizeWhatsAppNumber(contactPhoneLocal);
    if (!normalizedPhone) {
      nextErrors.contactPhone = t('auth.whatsappInvalid');
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !normalizedPhone) return;

    try {
      const primaryItem: InquiryItemDraftInput = hasCurrentPhone
        ? {
            brandId: isCustomDevice ? 'other' : selectedBrand?.id ?? 'other',
            brandName: isCustomDevice ? 'Other' : selectedBrand?.name ?? 'Other',
            modelId: isCustomDevice ? 'other-device' : selectedModel?.id ?? 'other-device',
            modelName: isCustomDevice
              ? customDeviceName.trim()
              : selectedModel?.name ?? 'Unlisted phone',
            customDeviceName: isCustomDevice ? customDeviceName.trim() : undefined,
            variantId: activeVariant?.id ?? null,
            storage: isCustomDevice ? 'Custom' : activeVariant?.capacity ?? 'Standard',
            colorName: selectedColor || 'Standard',
            phoneTypeId: activePhoneType?.id,
            phoneStyleId: activePhoneStyle?.id,
            conditionId: isCustomDevice ? 'others-agent' : activeCondition?.id ?? 'zero-scratch',
            quantity,
            inspectionRemarks: inspectionRemarks.trim(),
          }
        : lotItems[0];

      const extraItems = hasCurrentPhone ? lotItems : lotItems.slice(1);

      const saved = createOrUpdateCustomerInquiry({
        activeInquiryRef: activeInquiry?.referenceCode ?? null,
        contactName: contactName.trim(),
        contactPhone: normalizedPhone,
        ...primaryItem,
        extraItems,
        devicePhotos,
        inspectionRemarks: inspectionRemarks.trim(),
      });

      setActiveInquiry(saved);
      logClick({
        step: 6,
        type: 'offer_unlocked',
        label: `Unlocked offer ${saved.referenceCode} (${saved.valuation.isAgentQuote ? 'Agent Quote' : formatAed(saved.valuation.finalEstimateAed)})`,
        brandId: saved.brandId,
        brandName: saved.brandName,
        modelId: saved.modelId === 'other-device' ? undefined : saved.modelId,
        modelName: saved.modelName,
        storage: saved.storage === 'Custom' ? undefined : saved.storage,
        conditionId: saved.conditionId,
        conditionTitle: saved.conditionTitle,
        quantity: saved.valuation.quantity,
        inquiryRef: saved.referenceCode,
        hasUnlockedOffer: true,
        estimatedPriceAed: saved.valuation.isAgentQuote ? null : saved.valuation.finalEstimateAed,
      });
    } catch (err) {
      setErrors({
        submit: err instanceof Error ? err.message : 'Unable to save your inquiry. Please try again.',
      });
    }
  };

  // Adjusting quantity on Step 6 updates the same inquiry in place
  const handleQuantityChange = (delta: number) => {
    const nextQty = Math.min(MAX_PHONES_PER_ORDER, Math.max(1, quantity + delta));
    setQuantity(nextQty);
    const normalizedPhone =
      normalizeWhatsAppNumber(contactPhoneLocal) || activeInquiry?.contactPhone;
    if (activeInquiry && normalizedPhone) {
      try {
        const updated = createOrUpdateCustomerInquiry({
          activeInquiryRef: activeInquiry.referenceCode,
          contactName: contactName.trim() || activeInquiry.contactName,
          contactPhone: normalizedPhone,
          brandId: activeInquiry.brandId,
          brandName: activeInquiry.brandName,
          modelId: activeInquiry.modelId,
          modelName: activeInquiry.modelName,
          variantId: activeVariant?.id ?? null,
          storage: activeInquiry.storage,
          colorName: activeInquiry.colorName,
          phoneTypeId: activeInquiry.phoneTypeId,
          phoneStyleId: activeInquiry.phoneStyleId,
          conditionId: activeInquiry.conditionId,
          quantity: nextQty,
          extraItems: lotItems,
          devicePhotos,
          inspectionRemarks: inspectionRemarks.trim(),
        });
        setActiveInquiry(updated);
        logClick({
          step: 6,
          type: 'quantity_changed',
          label: `Changed quantity to ${nextQty}`,
          brandId: updated.brandId,
          brandName: updated.brandName,
          modelId: updated.modelId === 'other-device' ? undefined : updated.modelId,
          modelName: updated.modelName,
          storage: updated.storage === 'Custom' ? undefined : updated.storage,
          quantity: nextQty,
          inquiryRef: updated.referenceCode,
          estimatedPriceAed: updated.valuation.isAgentQuote ? null : updated.valuation.finalEstimateAed,
        });
      } catch {
        // Ignore transient update error
      }
    }
  };

  const handleCollectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInquiry) return;

    const nextErrors: Record<string, string> = {};
    if (contactName.trim().length < 2) {
      nextErrors.contactName = t('auth.nameInvalid');
    }
    const normalizedPhone = normalizeWhatsAppNumber(contactPhoneLocal);
    if (!normalizedPhone) {
      nextErrors.contactPhone = t('auth.whatsappInvalid');
    }
    if (area.trim().length < 2) {
      nextErrors.area = 'Please enter your city.';
    }
    if (!shopNumber.trim()) {
      nextErrors.shopNumber = 'Please enter your shop, office, apartment, or villa number.';
    }
    const resolvedCountry =
      countryChoice === 'Other Country'
        ? customCountry.trim() || 'Other Country'
        : countryChoice;
    if (collectionAddress.trim().length < 3) {
      nextErrors.collectionAddress = 'Please enter your street name.';
    }
    const payoutError = validatePayout(payout);
    if (payoutError) nextErrors.payout = payoutError;

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !normalizedPhone) {
      window.requestAnimationFrame(() => {
        document.querySelector('[role="alert"]')?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      });
      return;
    }

    const res = submitInquiryCollectionDetails(activeInquiry.referenceCode, {
      contactName: contactName.trim(),
      contactPhone: normalizedPhone,
      shopNumber: shopNumber.trim(),
      area: area.trim(),
      city: area.trim(),
      country: resolvedCountry,
      address: collectionAddress.trim(),
      landmark: landmark.trim() || undefined,
      mapsUrl: mapsUrl.trim() || undefined,
      coordinates,
      preferredDate: pickupDate || undefined,
      preferredWindow: undefined,
      notes: collectionNotes.trim() || undefined,
      inspectionRemarks: inspectionRemarks.trim(),
      devicePhotos,
      payout,
      saveAsDefaultAddress,
    });

    if (!res.ok || !res.record) {
      setErrors({ submit: res.error ?? 'Could not submit collection details.' });
      return;
    }

    if (saveAsDefaultAddress) refreshUser();
    logClick({
      step: 6,
      type: 'collection_submitted',
      label: `Completed collection booking (${res.record.referenceCode})`,
      brandId: res.record.brandId,
      brandName: res.record.brandName,
      modelId: res.record.modelId === 'other-device' ? undefined : res.record.modelId,
      modelName: res.record.modelName,
      storage: res.record.storage === 'Custom' ? undefined : res.record.storage,
      conditionId: res.record.conditionId,
      conditionTitle: res.record.conditionTitle,
      quantity: res.record.valuation.quantity,
      inquiryRef: res.record.referenceCode,
      hasUnlockedOffer: true,
      hasCompletedSale: true,
      estimatedPriceAed: res.record.valuation.isAgentQuote
        ? null
        : res.record.valuation.finalEstimateAed,
    });
    resetSellActivitySessionId();
    clearSavedDraft();
    setActiveInquiry(res.record);
    setCompletedRecord(res.record);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const ensureActiveInquiryAndGoToStep6 = () => {
    const resolvedName = (contactName.trim() || user?.fullName?.trim() || '');
    const resolvedPhone =
      normalizeWhatsAppNumber(contactPhoneLocal) ||
      (user?.phoneE164 ? normalizeWhatsAppNumber(user.phoneE164) : null);
    const hasCatalogSelection = Boolean(!isCustomDevice && selectedModel && activeVariant);

    if (
      (hasCatalogSelection || lotItems.length > 0) &&
      !isCustomDevice &&
      resolvedName.length >= 2 &&
      resolvedPhone
    ) {
      try {
        const primaryItem: InquiryItemDraftInput = hasCatalogSelection && selectedModel
          ? {
              brandId: selectedBrand?.id ?? selectedModel.brandId,
              brandName: selectedBrand?.name ?? selectedModel.brandId,
              modelId: selectedModel.id,
              modelName: selectedModel.name,
              variantId: activeVariant?.id ?? null,
              storage: activeVariant?.capacity ?? 'Standard',
              colorName: selectedColor || 'Standard',
              phoneTypeId: activePhoneType?.id,
              phoneStyleId: activePhoneStyle?.id,
              conditionId: activeCondition?.id ?? 'zero-scratch',
              quantity,
              inspectionRemarks: inspectionRemarks.trim(),
            }
          : lotItems[0];

        const extraItems = hasCatalogSelection ? lotItems : lotItems.slice(1);
        const wasNew = !activeInquiry;

        const saved = createOrUpdateCustomerInquiry({
          activeInquiryRef: activeInquiry?.referenceCode ?? null,
          contactName: resolvedName,
          contactPhone: resolvedPhone,
          ...primaryItem,
          extraItems,
          devicePhotos,
          inspectionRemarks: inspectionRemarks.trim(),
        });

        setActiveInquiry(saved);
        if (!contactName.trim()) setContactName(resolvedName);
        if (!contactPhoneLocal.trim()) setContactPhoneLocal(toEditableWhatsAppNumber(resolvedPhone));

        if (wasNew) {
          logClick({
            step: 6,
            type: 'offer_unlocked',
            label: `Viewed final price ${saved.referenceCode} (${saved.valuation.isAgentQuote ? 'Agent Quote' : formatAed(saved.valuation.finalEstimateAed)})`,
            brandId: saved.brandId,
            brandName: saved.brandName,
            modelId: saved.modelId === 'other-device' ? undefined : saved.modelId,
            modelName: saved.modelName,
            storage: saved.storage === 'Custom' ? undefined : saved.storage,
            conditionId: saved.conditionId,
            conditionTitle: saved.conditionTitle,
            quantity: saved.valuation.quantity,
            inquiryRef: saved.referenceCode,
            hasUnlockedOffer: true,
            estimatedPriceAed: saved.valuation.isAgentQuote ? null : saved.valuation.finalEstimateAed,
          });
        }
      } catch {
        // Fall through to Step 6 contact form if creation fails
      }
    }

    goToStep(6);
  };

  const handleStartNewInquiry = () => {
    resetSellActivitySessionId();
    clearSavedDraft();
    setCompletedRecord(null);
    setActiveInquiry(null);
    setSelectedBrandId(null);
    setSelectedModelId(null);
    setCustomDeviceName('');
    setSelectedVariantId(null);
    setSelectedStorage(null);
    setSelectedPhoneTypeId(null);
    setSelectedPhoneStyleId(null);
    setSelectedColor('');
    setSelectedConditionId(null);
    setExpandedCondition(null);
    setActiveVideoChapter(0);
    setInspectionRemarks('');
    lastLoggedRemarkRef.current = '';
    setQuantity(1);
    setLotItems([]);
    setDevicePhotos([]);
    setMapsUrl('');
    setCoordinates(undefined);
    setShowMapPicker(false);
    setErrors({});
    setTransitionDir('forward');
    setCurrentStep(1);
  };

  const handleContinueFromInspection = () => {
    const trimmedRemark = inspectionRemarks.trim();
    if (trimmedRemark) {
      lastLoggedRemarkRef.current = trimmedRemark;
    }
    logClick({
      step: 6,
      type: 'offer_step_reached',
      label: 'Continued to final price & pickup details',
      brandId: selectedBrand?.id,
      brandName: selectedBrand?.name,
      modelId: selectedModel?.id,
      modelName: selectedModel?.name,
      storage: activeVariant?.capacity,
      conditionId: activeCondition?.id,
      conditionTitle: activeCondition?.title,
      inspectionRemarks: trimmedRemark || undefined,
      estimatedPriceAed: computeAdminEstimate(),
    });
    ensureActiveInquiryAndGoToStep6();
  };

  // 1. ACCOUNT GATE (Inline WhatsApp number input)
  if (!isVerified) {
    return (
      <main
        id="main-content"
        className="flex min-h-[calc(100svh-3.5rem)] items-center justify-center bg-[#F4F8FB] px-4 py-12 sm:min-h-[calc(100svh-4rem)]"
      >
        <SignInPromptCard
          autoFocus
          title={t('home.gateTitle')}
          description={t('home.gateDesc')}
          selectionLabel={initial.intentLabel}
        />
      </main>
    );
  }

  if (isBlocked) {
    return (
      <main
        id="main-content"
        className="flex min-h-[calc(100svh-3.5rem)] items-center justify-center bg-[#F4F8FB] px-4 py-12 sm:min-h-[calc(100svh-4rem)]"
      >
        <div className="step-slide-forward fade-group shadow-ds-elevated mx-auto max-w-md rounded-3xl border border-[#FECACA] bg-white p-7 text-center">
          <span className="mx-auto flex h-13 w-13 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#DC2626]">
            <Ban className="h-6 w-6" />
          </span>
          <h1 className="mt-4 font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#08141E]">
            Action needed: Account restricted
          </h1>
          <p className="mt-2 text-sm leading-relaxed font-medium text-[#567185]">
            Your account is currently restricted from creating new inquiries.
          </p>
          <Link
            to="/account/orders"
            className="btn-press mt-6 inline-flex h-11 items-center justify-center rounded-full bg-[#08141E] px-6 text-sm font-bold text-white hover:bg-[#2095D3]"
          >
            {t('nav.orders')}
          </Link>
        </div>
      </main>
    );
  }

  // 2. FINAL CONFIRMATION SCREEN (ZERO IMEI!)
  if (completedRecord) {
    const val = completedRecord.valuation;
    const cd = completedRecord.collectionDetails;
    const itemCount = completedRecord.items?.length ?? 1;
    const thumb = getModelImage(completedRecord.modelId);
    const supportWaUrl = buildWhatsAppUrl(
      SUPPORT_WHATSAPP_PRIMARY,
      `Hello arsouq, I just submitted collection details for ${completedRecord.referenceCode} (${completedRecord.modelName}${completedRecord.storage !== 'Custom' ? ` · ${completedRecord.storage}` : ''}).`
    );

    const handleCopyRef = async () => {
      try {
        await navigator.clipboard.writeText(completedRecord.referenceCode);
        setCopiedRef(true);
        window.setTimeout(() => setCopiedRef(false), 1800);
      } catch {
        // Ignore clipboard denial
      }
    };

    const addressLines = cd
      ? [
          cd.shopNumber,
          cd.address,
          [cd.area, cd.country].filter(Boolean).join(', '),
          cd.landmark ? `Near ${cd.landmark}` : '',
        ].filter(Boolean)
      : [];

    return (
      <main
        id="main-content"
        className="min-h-[calc(100svh-3.5rem)] bg-[#F4F8FB] py-6 sm:min-h-[calc(100svh-4rem)] sm:py-10"
      >
        <div className="step-slide-forward fade-group mx-auto max-w-2xl px-4 sm:px-6">
          <div className="shadow-ds-elevated overflow-hidden rounded-3xl border border-[#DCE7EE] bg-white">
            {/* Dark Confirmation Hero */}
            <div className="bg-dark-glow relative bg-[#08141E] px-6 py-7 text-white sm:px-8">
              <div className="flex flex-col items-center text-center">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#10B981]/18 text-[#6EE7B7] ring-4 ring-[#10B981]/10">
                  <CheckCircle2 className="h-6 w-6" />
                </span>
                <p className="mt-3 text-[11px] font-bold tracking-[0.12em] text-[#8AD3F6] uppercase">
                  Booking Confirmed
                </p>
                <h1 className="mt-1 font-['Plus_Jakarta_Sans'] text-2xl font-extrabold tracking-[-0.03em] sm:text-[26px]">
                  {t('sell.confirmedTitle')}
                </h1>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed font-medium text-[#B7CEDE] sm:text-sm">
                  Our team has received your pickup details and will confirm shortly on WhatsApp.
                </p>

                <button
                  type="button"
                  onClick={handleCopyRef}
                  className="btn-press mt-4 inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 font-mono text-xs font-semibold text-white hover:bg-white/18"
                  dir="ltr"
                >
                  <span>Ref: {completedRecord.referenceCode}</span>
                  {copiedRef ? (
                    <Check className="h-3.5 w-3.5 text-[#6EE7B7]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-[#9BB4C7]" />
                  )}
                  {copiedRef && <span className="font-sans text-[11px] text-[#6EE7B7]">Copied</span>}
                </button>
              </div>

              {/* Embedded Device & Payout Strip */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/[0.06] px-4 py-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white p-1.5">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={completedRecord.modelName}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <Smartphone className="h-5 w-5 text-[#567185]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-['Plus_Jakarta_Sans'] text-sm font-bold text-white">
                      {itemCount > 1
                        ? `${itemCount} phone models (${completedRecord.valuation.quantity} units)`
                        : completedRecord.modelName}
                    </p>
                    <p className="truncate text-xs font-medium text-[#B7CEDE]">
                      {itemCount > 1
                        ? 'Multi-phone lot inquiry'
                        : [
                            completedRecord.storage !== 'Custom'
                              ? completedRecord.storage
                              : null,
                            formatConditionLabel(completedRecord.conditionTitle),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                  </div>
                </div>
                <div className="text-end">
                  <p className="text-[11px] font-medium text-[#9BB4C7]">
                    {t('sell.youReceive')}
                  </p>
                  <p
                    className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-white tabular-nums sm:text-2xl"
                    dir="ltr"
                  >
                    {val.isAgentQuote ? (
                      <span className="text-base text-[#8AD3F6]">Agent Review</span>
                    ) : (
                      formatAed(val.finalEstimateAed)
                    )}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              {/* 3-Step What Happens Next */}
              <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#DCE7EE] bg-[#F4F8FB] p-3">
                {[
                  { num: '1', title: 'WhatsApp confirm', sub: 'Team reviews request' },
                  { num: '2', title: 'Quick check', sub: 'Pickup or shipping' },
                  { num: '3', title: 'Instant payout', sub: 'Cash or IBAN transfer' },
                ].map((step) => (
                  <div key={step.num} className="text-center">
                    <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-[#2095D3] font-mono text-[11px] font-bold text-white">
                      {step.num}
                    </span>
                    <p className="mt-1.5 text-[11px] font-bold text-[#0D1E2C] sm:text-xs">
                      {step.title}
                    </p>
                    <p className="hidden text-[11px] font-medium text-[#567185] sm:block">
                      {step.sub}
                    </p>
                  </div>
                ))}
              </div>

              {/* 2-Column Structured Details */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#DCE7EE] bg-white p-4">
                  <p className="mb-2.5 flex items-center gap-1.5 text-[11px] font-bold tracking-[0.06em] text-[#0F5C88] uppercase">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Collection &amp; Contact</span>
                  </p>
                  <dl className="space-y-2 text-xs">
                    <div>
                      <dt className="font-medium text-[#7E97AA]">{t('auth.fullNameLabel')}</dt>
                      <dd className="font-semibold text-[#0D1E2C]">{completedRecord.contactName}</dd>
                    </div>
                    <div>
                      <dt className="font-medium text-[#7E97AA]">{t('sell.contactPhoneLabel')}</dt>
                      <dd className="font-mono font-semibold text-[#0D1E2C]" dir="ltr">
                        {formatUaeMobile(completedRecord.contactPhone)}
                      </dd>
                    </div>
                    {addressLines.length > 0 && (
                      <div>
                        <dt className="font-medium text-[#7E97AA]">Address</dt>
                        <dd className="space-y-0.5 font-semibold text-[#0D1E2C]">
                          {addressLines.map((line, i) => (
                            <span key={i} className="block">
                              {line}
                            </span>
                          ))}
                        </dd>
                      </div>
                    )}
                    {cd?.mapsUrl && (
                      <div>
                        <a
                          href={cd.mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#2095D3] hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>Open Maps pin</span>
                        </a>
                      </div>
                    )}
                    {cd?.preferredDate && (
                      <div>
                        <dt className="font-medium text-[#7E97AA]">{t('sell.sectionDate')}</dt>
                        <dd className="font-semibold text-[#0D1E2C]">
                          {cd.preferredWindow
                            ? formatPickupSlot(cd.preferredDate, cd.preferredWindow)
                            : formatPickupDate(cd.preferredDate)}
                        </dd>
                      </div>
                    )}
                    {cd?.notes && (
                      <div>
                        <dt className="font-medium text-[#7E97AA]">Notes</dt>
                        <dd className="font-medium text-[#3D586D]">{cd.notes}</dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="space-y-3">
                  <div className="rounded-2xl border border-[#DCE7EE] bg-white p-4">
                    <p className="mb-2.5 flex items-center gap-1.5 text-[11px] font-bold tracking-[0.06em] text-[#0F5C88] uppercase">
                      <CreditCard className="h-3.5 w-3.5" />
                      <span>Payout &amp; Device</span>
                    </p>
                    <dl className="space-y-2 text-xs">
                      <div>
                        <dt className="font-medium text-[#7E97AA]">{t('sell.payoutMethod')}</dt>
                        <dd className="font-mono font-semibold text-[#0D1E2C]">
                          {getPayoutLabel(completedRecord.payout)}
                        </dd>
                      </div>
                      {itemCount <= 1 && (
                        <>
                          <div>
                            <dt className="font-medium text-[#7E97AA]">{t('step.storage')}</dt>
                            <dd className="font-mono font-semibold text-[#0D1E2C]" dir="ltr">
                              {completedRecord.storage}
                            </dd>
                          </div>
                          <div>
                            <dt className="font-medium text-[#7E97AA]">{t('step.condition')}</dt>
                            <dd className="font-semibold text-[#0D1E2C]">
                              {formatConditionLabel(completedRecord.conditionTitle)}
                            </dd>
                          </div>
                        </>
                      )}
                      {completedRecord.saleDetails.quantity > 1 && (
                        <div>
                          <dt className="font-medium text-[#7E97AA]">Quantity</dt>
                          <dd className="font-mono font-semibold text-[#0D1E2C]">
                            × {completedRecord.saleDetails.quantity}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>

                  {completedRecord.inspectionRemarks && (
                    <div className="flex items-start gap-2 rounded-2xl border border-[#F3D9B1] bg-[#FEF9F2] px-3.5 py-3 text-xs text-[#92400E]">
                      <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="font-bold">{t('sell.inspectionRemarksLabel')}</p>
                        <p className="mt-0.5 whitespace-pre-wrap text-[#78350F]">
                          {completedRecord.inspectionRemarks}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col gap-2.5 border-t border-[#EDF3F7] pt-4 sm:flex-row">
                <Link
                  to={`/account/orders/${completedRecord.referenceCode}`}
                  className="btn-press shadow-ds-btn-brand inline-flex h-11.5 flex-1 items-center justify-center gap-2 rounded-full bg-[#2095D3] px-5 text-sm font-bold text-white hover:bg-[#187BB2]"
                >
                  <span>{t('sell.trackInquiry')}</span>
                  <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" />
                </Link>
                <a
                  href={supportWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-press inline-flex h-11.5 items-center justify-center gap-2 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-4 text-xs font-bold text-[#15803D] hover:bg-[#16A34A] hover:text-white"
                >
                  <WhatsAppIcon className="h-4 w-4 shrink-0" />
                  <span>WhatsApp</span>
                </a>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleStartNewInquiry}
                    className="btn-press inline-flex h-11.5 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#C5D5E0] bg-white px-4 text-xs font-semibold text-[#0D1E2C] hover:border-[#2095D3]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                    <span>{t('sell.newInquiry')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    aria-label="Print summary"
                    className="btn-press inline-flex h-11.5 w-11.5 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#C5D5E0] bg-white text-[#0D1E2C] hover:border-[#2095D3]"
                  >
                    <Printer className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const slideClass = transitionDir === 'forward' ? 'step-slide-forward' : 'step-slide-backward';
  const enabledBrands = catalog?.brands ?? [];
  const showBottomBar =
    isVerified &&
    !isBlocked &&
    Boolean(selectedBrandId || lotItems.length > 0) &&
    currentStep >= 2 &&
    !completedRecord;
  const showStickyAction =
    showBottomBar && (currentStep === 5 || (currentStep === 6 && Boolean(activeInquiry)));

  return (
    <>
      <main
        id="main-content"
        className={`route-enter min-h-[calc(100svh-3.5rem)] overflow-x-clip bg-[#F4F8FB] sm:min-h-[calc(100svh-4rem)] ${
          showStickyAction
            ? 'pb-38 sm:pb-34'
            : showBottomBar
              ? 'pb-22 sm:pb-24'
              : 'pb-10 sm:pb-14'
        }`}
      >
        <div className="mx-auto max-w-[1280px] px-4 pt-5 sm:px-8 sm:pt-8 lg:px-10">
          {/* Active Multi-Phone Lot Pill */}
          {lotItems.length > 0 && currentStep <= 5 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#B5DDF4] bg-[#EFF8FD] px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#0F5C88]">
                  {t('sell.lotPill', { count: lotItems.length })}:
                </span>
                {lotItems.map((it) => (
                  <span
                    key={it.id}
                    className="inline-flex items-center gap-1 rounded-full border border-[#B5DDF4] bg-white px-2.5 py-0.5 font-medium text-[#0D1E2C]"
                  >
                    <span>
                      {it.quantity}× {it.modelName} ({it.storage})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveLotItem(it.id)}
                      aria-label={`Remove ${it.modelName}`}
                      className="cursor-pointer text-[#567185] hover:text-[#DC2626]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={ensureActiveInquiryAndGoToStep6}
                className="cursor-pointer whitespace-nowrap font-bold text-[#0F5C88] hover:underline"
              >
                {t('sell.continueToOffer')} →
              </button>
            </div>
          )}

          {/* STEP 1: BRAND */}
          {currentStep === 1 && (
            <section key="step-1" className={slideClass}>
              <div className="mb-5">
                <h1 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#08141E] sm:text-2xl">
                  {t('sell.brandTitle')}
                </h1>
                <p className="mt-1 text-xs font-medium text-[#567185] sm:text-sm">
                  {t('sell.brandSubtitle')}
                </p>
              </div>

              <div
                className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
                role="radiogroup"
                aria-label="Phone brands"
              >
                {enabledBrands.map((brand, idx) => {
                  const active = selectedBrandId === brand.id;
                  return (
                    <button
                      key={brand.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      style={staggerStyle(idx)}
                      onClick={() => handleSelectBrand(brand.id)}
                      className={`stagger-item card-lift group relative flex h-[88px] cursor-pointer items-center justify-center rounded-2xl border px-4 py-3 sm:h-[104px] sm:px-6 ${
                        active
                          ? 'border-[#2095D3] bg-[#EFF8FD] ring-2 ring-[#2095D3]'
                          : 'border-[#DCE7EE] bg-white hover:border-[#2095D3]'
                      }`}
                    >
                      {active && (
                        <span className="check-pop absolute top-2.5 end-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#2095D3] text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                      <BrandLogo
                        brandId={brand.id}
                        brandName={brand.name}
                        logoUrl={brand.logoUrl}
                        className="h-8.5 w-auto max-w-[144px] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105 sm:h-10 sm:max-w-[168px]"
                      />
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleSelectCustomDevice}
                className="card-lift mt-4 flex w-full cursor-pointer items-center justify-between rounded-2xl border border-[#DCE7EE] bg-white px-4 py-3.5 text-start hover:border-[#2095D3]"
              >
                <span className="text-sm font-semibold text-[#0D1E2C]">{t('sell.notListed')}</span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#2095D3]">
                  {t('sell.customInquiry')}
                  <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                </span>
              </button>
            </section>
          )}

          {/* STEPS 2..5 — Original 2-Column Layout with Sticky Summary Rail */}
          {currentStep >= 2 && currentStep <= 5 && (
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
              <div className="min-w-0 lg:col-span-8">
                {/* STEP 2: PHONE / MODEL */}
                {currentStep === 2 && (
                  <section key="step-2" className={slideClass}>
                    <div className="mb-4 flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleStepBack}
                        aria-label="Back to brand"
                        className="btn-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#C5D5E0] bg-white text-[#0D1E2C] hover:border-[#2095D3]"
                      >
                        <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                      </button>
                      <h1 className="truncate font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#08141E] sm:text-2xl">
                        {t('sell.modelTitle', { brand: selectedBrand?.name ?? 'phone' })}
                      </h1>
                    </div>

                    <div className="mb-4 space-y-2.5">
                      <div className="relative">
                        <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#567185]" />
                        <input
                          type="text"
                          value={modelQuery}
                          onChange={(e) => setModelQuery(e.target.value)}
                          placeholder={`Search ${selectedBrand?.name ?? ''} models...`}
                          className="h-11 w-full rounded-xl border border-[#C5D5E0] bg-white px-10 text-base font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3] sm:text-sm"
                        />
                        {modelQuery && (
                          <button
                            type="button"
                            onClick={() => setModelQuery('')}
                            aria-label="Clear search"
                            className="absolute top-1/2 end-2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#567185] hover:bg-[#EDF3F7]"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      {!modelQuery && availableSeries.length > 1 && (
                        <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                          <button
                            type="button"
                            onClick={() => setSeriesFilter('all')}
                            className={`btn-press shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                              seriesFilter === 'all'
                                ? 'bg-[#2095D3] text-white'
                                : 'border border-[#DCE7EE] bg-white text-[#567185] hover:border-[#2095D3]'
                            }`}
                          >
                            {t('home.allBrands')}
                          </button>
                          {availableSeries.map((series) => (
                            <button
                              key={series}
                              type="button"
                              onClick={() => {
                                setSeriesFilter(series);
                                logClick({
                                  step: 2,
                                  type: 'series_filtered',
                                  label: `Filtered series: ${series}`,
                                  brandId: selectedBrand?.id,
                                  brandName: selectedBrand?.name,
                                });
                              }}
                              className={`btn-press shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                                seriesFilter === series
                                  ? 'bg-[#2095D3] text-white'
                                  : 'border border-[#DCE7EE] bg-white text-[#567185] hover:border-[#2095D3]'
                              }`}
                            >
                              {series}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div
                      className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4"
                      role="radiogroup"
                      aria-label="Phone models"
                    >
                      {filteredModels.map((model, idx) => {
                        const active = selectedModelId === model.id;
                        return (
                          <button
                            key={model.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            style={staggerStyle(idx)}
                            onClick={() => handleSelectModel(model.id)}
                            className={`stagger-item card-lift group relative flex flex-col items-center rounded-2xl border bg-white p-4 text-center sm:p-5 ${
                              active
                                ? 'border-[#2095D3] bg-[#EFF8FD] ring-2 ring-[#2095D3]'
                                : 'border-[#DCE7EE] hover:border-[#2095D3]'
                            }`}
                          >
                            <div className="flex aspect-square w-full max-w-[118px] items-center justify-center p-1.5">
                              <img
                                src={model.image}
                                alt={model.name}
                                loading="lazy"
                                decoding="async"
                                className="img-zoom h-full w-full object-contain"
                              />
                            </div>
                            <span className="mt-2 font-['Plus_Jakarta_Sans'] text-xs font-bold text-[#0D1E2C] sm:text-sm">
                              {model.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={handleSelectCustomDevice}
                      className="card-lift mt-4 flex w-full cursor-pointer items-center justify-between rounded-2xl border border-[#DCE7EE] bg-white px-4 py-3.5 text-start hover:border-[#2095D3]"
                    >
                      <span className="text-sm font-semibold text-[#0D1E2C]">
                        {t('sell.phoneNotListed')}
                      </span>
                      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#2095D3]">
                        {t('sell.customInquiry')}
                        <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                      </span>
                    </button>
                  </section>
                )}

                {/* STEP 3: STORAGE — Apple-style: Storage FIRST at top, NO Change strip, compact Optional details below */}
                {currentStep === 3 && selectedModel && (
                  <section key="step-3" className={slideClass}>
                    <div className="mb-5 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleStepBack}
                        aria-label="Back to phone"
                        className="btn-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#DCE7EE] bg-white text-[#0D1E2C] hover:border-[#2095D3]"
                      >
                        <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                      </button>
                      <div className="min-w-0">
                        <h1 className="truncate font-['Plus_Jakarta_Sans'] text-[22px] leading-tight font-extrabold tracking-[-0.03em] text-[#08141E] sm:text-[26px]">
                          {t('sell.storageTitle')}
                        </h1>
                        <p className="mt-0.5 truncate text-xs font-medium text-[#567185]">
                          {selectedBrand?.name} {selectedModel.name}
                        </p>
                      </div>
                    </div>

                    {/* 1. Storage Capacity Cards AT THE VERY TOP */}
                    <div
                      className="grid grid-cols-2 gap-2.5 sm:gap-3.5"
                      role="radiogroup"
                      aria-label="Phone storage capacity"
                    >
                      {modelVariants.map((variant, idx) => {
                        const isSelected = activeVariant?.id === variant.id;

                        return (
                          <button
                            key={variant.id}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            style={staggerStyle(idx)}
                            onClick={() => handleSelectStorage(variant.id, variant.capacity)}
                            className={`stagger-item card-lift flex min-h-[76px] cursor-pointer items-center justify-between gap-2 rounded-2xl border px-4 py-3.5 text-start sm:min-h-[88px] sm:px-5 ${
                              isSelected
                                ? 'border-[#2095D3] bg-[#EFF8FD] ring-1 ring-[#2095D3]'
                                : 'border-[#DCE7EE] bg-white hover:border-[#2095D3]'
                            }`}
                          >
                            <span
                              className="font-['Plus_Jakarta_Sans'] text-lg font-extrabold tracking-[-0.03em] text-[#08141E] tabular-nums sm:text-xl"
                              dir="ltr"
                            >
                              {variant.capacity}
                            </span>

                            <span
                              className={`flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                isSelected
                                  ? 'check-pop border-[#2095D3] bg-[#2095D3] text-white'
                                  : 'border-[#C5D5E0] bg-white'
                              }`}
                            >
                              {isSelected && <Check className="h-3.5 w-3.5" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* 2. Compact Optional Details (Color, Phone Type, Phone Style — all neatly inside one hairline card) */}
                    {(selectedModel.colors.length > 0 ||
                      availableTypes.length > 0 ||
                      availableStyles.length > 0) && (
                      <div className="mt-4 divide-y divide-[#EDF3F7] rounded-2xl border border-[#DCE7EE] bg-white">
                        {selectedModel.colors.length > 0 && (
                          <div className="px-4 py-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#0D1E2C]">
                                Color{' '}
                                <span className="font-medium text-[#7E97AA]">
                                  · {t('sell.optional')}
                                </span>
                              </span>
                              {selectedColor && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedColor('')}
                                  className="cursor-pointer whitespace-nowrap text-xs font-semibold text-[#2095D3] hover:text-[#187BB2]"
                                >
                                  {t('sell.clear')}
                                </button>
                              )}
                            </div>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {selectedModel.colors.map((c) => {
                                const active = selectedColor === c.name;
                                return (
                                  <button
                                    key={c.name}
                                    type="button"
                                    onClick={() =>
                                      setSelectedColor((prev) => {
                                        const next = prev === c.name ? '' : c.name;
                                        if (next) {
                                          logClick({
                                            step: 3,
                                            type: 'color_selected',
                                            label: `Selected color: ${c.name}`,
                                            brandId: selectedBrand?.id,
                                            brandName: selectedBrand?.name,
                                            modelId: selectedModel.id,
                                            modelName: selectedModel.name,
                                            storage: activeVariant?.capacity,
                                            colorName: c.name,
                                          });
                                        }
                                        return next;
                                      })
                                    }
                                    className={`btn-press inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                                      active
                                        ? 'border-[#2095D3] bg-[#EFF8FD] font-semibold text-[#0F5C88]'
                                        : 'border-[#DCE7EE] bg-[#F4F8FB] text-[#3D586D] hover:border-[#C5D5E0]'
                                    }`}
                                  >
                                    <span
                                      style={{ backgroundColor: c.hex }}
                                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
                                    />
                                    <span>{c.name}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {availableTypes.length > 0 && (
                          <div className="px-4 py-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#0D1E2C]">
                                {t('sell.phoneType')}{' '}
                                <span className="font-medium text-[#7E97AA]">
                                  · {t('sell.optional')}
                                </span>
                              </span>
                              {selectedPhoneTypeId && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedPhoneTypeId(null)}
                                  className="cursor-pointer whitespace-nowrap text-xs font-semibold text-[#2095D3] hover:text-[#187BB2]"
                                >
                                  {t('sell.clear')}
                                </button>
                              )}
                            </div>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {availableTypes.map((typeItem) => {
                                const active = activePhoneType?.id === typeItem.id;
                                return (
                                  <button
                                    key={typeItem.id}
                                    type="button"
                                    onClick={() =>
                                      setSelectedPhoneTypeId((prev) => {
                                        const next = prev === typeItem.id ? null : typeItem.id;
                                        if (next) {
                                          logClick({
                                            step: 3,
                                            type: 'phone_type_selected',
                                            label: `Selected phone type: ${typeItem.name}`,
                                            brandId: selectedBrand?.id,
                                            brandName: selectedBrand?.name,
                                            modelId: selectedModel.id,
                                            modelName: selectedModel.name,
                                            storage: activeVariant?.capacity,
                                            phoneTypeId: typeItem.id,
                                            phoneTypeName: typeItem.name,
                                            estimatedPriceAed: computeAdminEstimate({
                                              phoneTypeId: typeItem.id,
                                            }),
                                          });
                                        }
                                        return next;
                                      })
                                    }
                                    className={`btn-press cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium ${
                                      active
                                        ? 'border-[#2095D3] bg-[#EFF8FD] font-semibold text-[#0F5C88]'
                                        : 'border-[#DCE7EE] bg-[#F4F8FB] text-[#3D586D] hover:border-[#C5D5E0]'
                                    }`}
                                  >
                                    {typeItem.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {availableStyles.length > 0 && (
                          <div className="px-4 py-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#0D1E2C]">
                                {t('sell.phoneStyle')}{' '}
                                <span className="font-medium text-[#7E97AA]">
                                  · {t('sell.optional')}
                                </span>
                              </span>
                              {selectedPhoneStyleId && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedPhoneStyleId(null)}
                                  className="cursor-pointer whitespace-nowrap text-xs font-semibold text-[#2095D3] hover:text-[#187BB2]"
                                >
                                  {t('sell.clear')}
                                </button>
                              )}
                            </div>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {availableStyles.map((styleItem) => {
                                const active = activePhoneStyle?.id === styleItem.id;
                                return (
                                  <button
                                    key={styleItem.id}
                                    type="button"
                                    onClick={() =>
                                      setSelectedPhoneStyleId((prev) => {
                                        const next = prev === styleItem.id ? null : styleItem.id;
                                        if (next) {
                                          logClick({
                                            step: 3,
                                            type: 'phone_style_selected',
                                            label: `Selected phone style: ${styleItem.name}`,
                                            brandId: selectedBrand?.id,
                                            brandName: selectedBrand?.name,
                                            modelId: selectedModel.id,
                                            modelName: selectedModel.name,
                                            storage: activeVariant?.capacity,
                                            phoneStyleId: styleItem.id,
                                            phoneStyleName: styleItem.name,
                                            estimatedPriceAed: computeAdminEstimate({
                                              phoneStyleId: styleItem.id,
                                            }),
                                          });
                                        }
                                        return next;
                                      })
                                    }
                                    className={`btn-press cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium ${
                                      active
                                        ? 'border-[#2095D3] bg-[#EFF8FD] font-semibold text-[#0F5C88]'
                                        : 'border-[#DCE7EE] bg-[#F4F8FB] text-[#3D586D] hover:border-[#C5D5E0]'
                                    }`}
                                  >
                                    {styleItem.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* 3. Explicit Continue CTA */}
                    <button
                      type="button"
                      disabled={!activeVariant}
                      onClick={handleContinueFromStorage}
                      className="btn-press shadow-ds-btn-ink mt-5 flex h-12.5 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#08141E] px-6 text-sm font-bold text-white hover:bg-[#2095D3] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span>{t('sell.storageContinue')}</span>
                      <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" />
                    </button>
                  </section>
                )}

                {/* STEP 4: CONDITION — Nothing auto-selected + clear deduction pill on every row (NO total price leaked!) */}
                {currentStep === 4 && selectedModel && activeVariant && (
                  <section key="step-4" className={slideClass}>
                    <div className="mb-5 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleStepBack}
                        aria-label="Back to storage"
                        className="btn-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#DCE7EE] bg-white text-[#0D1E2C] hover:border-[#2095D3]"
                      >
                        <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                      </button>
                      <div className="min-w-0">
                        <h1 className="truncate font-['Plus_Jakarta_Sans'] text-[22px] leading-tight font-extrabold tracking-[-0.03em] text-[#08141E] sm:text-[26px]">
                          {t('sell.conditionTitle')}
                        </h1>
                        <p className="mt-0.5 truncate text-xs font-medium text-[#567185]">
                          {[
                            selectedModel.name,
                            activeVariant.capacity,
                            selectedColor || null,
                            activePhoneType?.name || null,
                            activePhoneStyle?.name || null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </div>

                    {modelVariants.length > 1 && (
                      <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Change storage">
                        {modelVariants.map((v) => {
                          const isCur = activeVariant.id === v.id;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => handleSelectStorage(v.id, v.capacity)}
                              dir="ltr"
                              className={`btn-press cursor-pointer rounded-full border px-3.5 py-1.5 font-mono text-xs font-bold transition-colors ${
                                isCur
                                  ? 'border-[#08141E] bg-[#08141E] text-white'
                                  : 'border-[#DCE7EE] bg-white text-[#3D586D] hover:border-[#2095D3]'
                              }`}
                            >
                              {v.capacity}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <p className="mb-3 text-xs font-medium text-[#567185]">
                      {t('sell.conditionSubtitle')}
                    </p>

                    <div className="space-y-2.5 sm:space-y-3" role="radiogroup" aria-label="Phone condition">
                      {availableConditions.map((tier, idx) => {
                        const isExpanded = activeExpandedCondition === tier.id;
                        const isSavedChoice = selectedConditionId === tier.id;
                        const isSelected = isExpanded || isSavedChoice;
                        const isAgentRow = tier.id === 'others-agent';
                        const displayTitle = formatConditionLabel(tier.title);
                        const tierVal =
                          !isAgentRow && catalog
                            ? calculateCatalogValuation({
                                catalog,
                                model: selectedModel,
                                variantIdOrCapacity: activeVariant.id,
                                phoneTypeId: activePhoneType?.id ?? null,
                                phoneStyleId: activePhoneStyle?.id ?? null,
                                conditionId: tier.id,
                                quantity: 1,
                              })
                            : null;
                        return (
                          <div
                            key={tier.id}
                            style={staggerStyle(idx)}
                            className={`stagger-item overflow-hidden rounded-2xl border bg-white transition-colors ${
                              isSelected
                                ? 'border-[#2095D3] bg-[#EFF8FD]/60 ring-1 ring-[#2095D3]'
                                : 'border-[#DCE7EE] hover:border-[#2095D3]'
                            }`}
                          >
                            <button
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              aria-expanded={isExpanded}
                              onClick={() => handleToggleCondition(tier.id)}
                              className="w-full cursor-pointer px-3.5 py-3.5 text-start sm:px-5 sm:py-4"
                            >
                              <div className="flex items-center justify-between gap-2 sm:gap-3">
                                <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
                                  <span
                                    style={{ backgroundColor: tier.indicatorHex }}
                                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                                    aria-hidden="true"
                                  />
                                  <span
                                    className={`font-['Plus_Jakarta_Sans'] text-[12.5px] leading-snug font-bold text-[#0D1E2C] sm:text-sm ${
                                      isAgentRow ? 'whitespace-nowrap' : ''
                                    }`}
                                  >
                                    {displayTitle}
                                  </span>
                                </div>

                                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                                  {isAgentRow || (tierVal && tierVal.isAgentQuote) ? (
                                    <span className="whitespace-nowrap rounded-full bg-[#EFF8FD] px-2 py-0.5 text-[10px] font-semibold text-[#0F5C88] sm:px-2.5 sm:text-[11px]">
                                      {t('sell.agentReview')}
                                    </span>
                                  ) : tierVal ? (
                                    <span
                                      dir="ltr"
                                      className="whitespace-nowrap font-mono text-[13px] font-bold text-[#08141E] tabular-nums sm:text-sm"
                                    >
                                      {formatAed(tierVal.unitEstimateAed)}
                                    </span>
                                  ) : null}

                                  <ChevronDown
                                    className={`h-4.5 w-4.5 shrink-0 text-[#567185] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                                      isExpanded ? 'rotate-180 text-[#2095D3]' : ''
                                    }`}
                                  />
                                </div>
                              </div>

                              <p className="mt-1 ps-4.5 text-[11.5px] leading-snug font-medium text-[#567185] sm:ps-5 sm:text-xs">
                                {tier.summary}
                              </p>
                            </button>

                            <div
                              aria-hidden={!isExpanded}
                              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                                isExpanded
                                  ? 'grid-rows-[1fr] opacity-100'
                                  : 'grid-rows-[0fr] opacity-0'
                              }`}
                            >
                              <div className="overflow-hidden">
                                <div className="border-t border-[#DCE7EE] px-4 pt-3 pb-4 sm:px-5 sm:pb-5">
                                  <ul className="space-y-1.5">
                                    {tier.criteria.map((point) => (
                                      <li
                                        key={point}
                                        className="flex items-center gap-2 text-xs font-medium text-[#3D586D] sm:text-sm"
                                      >
                                        <Check className="h-3.5 w-3.5 shrink-0 text-[#2095D3]" />
                                        <span>{formatConditionLabel(point)}</span>
                                      </li>
                                    ))}
                                  </ul>

                                  {isAgentRow ? (
                                    <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
                                      <a
                                        href={conditionAgentWaUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        tabIndex={isExpanded ? 0 : -1}
                                        className="btn-press whitespace-normal! flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#16A34A] px-5 py-3.5 text-center text-sm leading-snug font-bold text-white shadow-[0_10px_24px_-10px_rgba(22,163,74,0.55)] hover:bg-[#15803D]"
                                      >
                                        <WhatsAppIcon className="h-5 w-5 shrink-0" />
                                        <span>{t('sell.chatAgentWhatsapp')}</span>
                                      </a>
                                      <button
                                        type="button"
                                        disabled={!isExpanded}
                                        tabIndex={isExpanded ? 0 : -1}
                                        onClick={() => handleConfirmCondition(tier.id)}
                                        className="btn-press whitespace-normal! shadow-ds-btn-ink flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-[#08141E] px-5 py-3.5 text-center text-sm leading-snug font-bold text-white hover:bg-[#2095D3]"
                                      >
                                        <span>{t('sell.continueAgentQuote')}</span>
                                        <ArrowRight className="h-4.5 w-4.5 shrink-0 rtl:rotate-180" />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={!isExpanded}
                                      tabIndex={isExpanded ? 0 : -1}
                                      onClick={() => handleConfirmCondition(tier.id)}
                                      className="btn-press mt-4 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#08141E] px-5 text-sm font-bold text-white hover:bg-[#2095D3]"
                                    >
                                      <span>{t('sell.conditionContinue')}</span>
                                      <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* STEP 5: QUICK INSPECTION VIDEO + COMPACT REMARKS & PHOTOS */}
                {currentStep === 5 && (
                  <section key="step-5" className={`${slideClass} space-y-3`}>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleStepBack}
                        aria-label="Previous step"
                        className="btn-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#C5D5E0] bg-white text-[#0D1E2C] hover:border-[#2095D3]"
                      >
                        <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                      </button>
                      <h1 className="truncate font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#08141E] sm:text-2xl">
                        {t('sell.videoTitle')}
                      </h1>
                    </div>

                    <InspectionVideoStage
                      activeChapterIndex={activeVideoChapter}
                      onSelectChapter={setActiveVideoChapter}
                    />

                    {/* Compact Inspection Remarks + Photo Upload */}
                    <div className="rounded-2xl border border-[#DCE7EE] bg-white p-3.5 sm:p-4">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFF8FD] text-[#2095D3]">
                          <MessageSquareText className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <label
                            htmlFor="inspection-remarks-input"
                            className="block font-['Plus_Jakarta_Sans'] text-xs font-bold text-[#0D1E2C] sm:text-[13px]"
                          >
                            {t('sell.inspectionRemarksTitle')}
                          </label>
                          <p className="text-[11px] leading-snug font-medium text-[#567185]">
                            {t('sell.inspectionRemarksHint')}
                          </p>
                        </div>
                      </div>

                      <textarea
                        id="inspection-remarks-input"
                        rows={2}
                        maxLength={500}
                        value={inspectionRemarks}
                        onChange={(e) => setInspectionRemarks(e.target.value)}
                        onBlur={() => {
                          const trimmed = inspectionRemarks.trim();
                          if (trimmed.length > 0 && trimmed !== lastLoggedRemarkRef.current) {
                            lastLoggedRemarkRef.current = trimmed;
                            logClick({
                              step: 5,
                              type: 'inspection_remark_added',
                              label: `Added inspection remark: "${trimmed.slice(0, 80)}${trimmed.length > 80 ? '…' : ''}"`,
                              brandId: selectedBrand?.id,
                              brandName: selectedBrand?.name,
                              modelId: selectedModel?.id,
                              modelName: selectedModel?.name,
                              storage: activeVariant?.capacity,
                              conditionId: activeCondition?.id,
                              conditionTitle: activeCondition?.title,
                              inspectionRemarks: trimmed,
                            });
                          }
                        }}
                        placeholder={t('sell.inspectionRemarksPlaceholder')}
                        className="mt-2.5 w-full resize-y rounded-xl border border-[#C5D5E0] bg-[#F4F8FB] px-3 py-2 text-sm font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3] focus:bg-white sm:text-xs"
                      />

                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7E97AA]">
                        <span className="font-medium">{t('sell.inspectionRemarksHelper')}</span>
                        <div className="flex items-center gap-2.5">
                          {inspectionRemarks.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setInspectionRemarks('');
                                lastLoggedRemarkRef.current = '';
                              }}
                              className="cursor-pointer font-semibold text-[#2095D3] hover:text-[#187BB2]"
                            >
                              {t('sell.clear')}
                            </button>
                          )}
                          <span className="font-mono tabular-nums">
                            {inspectionRemarks.length}/500
                          </span>
                        </div>
                      </div>

                      {/* Photo Upload Action (heading text removed per request) */}
                      <div className="mt-2.5 border-t border-[#EDF3F7] pt-2.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          {devicePhotos.length < MAX_DEVICE_PHOTOS && (
                            <button
                              type="button"
                              disabled={photoBusy}
                              onClick={() => photoInputRef.current?.click()}
                              className="btn-press inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-full border border-[#C5D5E0] bg-[#F4F8FB] px-3.5 text-xs font-semibold text-[#0D1E2C] hover:border-[#2095D3]"
                            >
                              <Camera className="h-3.5 w-3.5 shrink-0 text-[#2095D3]" />
                              <span>{photoBusy ? '...' : t('sell.addPhotos')}</span>
                              {devicePhotos.length > 0 && (
                                <span className="rounded-full bg-[#DCEFFA] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0F5C88]">
                                  {devicePhotos.length}/{MAX_DEVICE_PHOTOS}
                                </span>
                              )}
                            </button>
                          )}
                          <input
                            ref={photoInputRef}
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={(e) => {
                              void handleAddPhotos(e.target.files);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />

                          {devicePhotos.map((src, i) => (
                            <div key={i} className="fade-group relative">
                              <img
                                src={src}
                                alt={`Uploaded ${i + 1}`}
                                className="h-12 w-12 rounded-xl border border-[#DCE7EE] object-cover"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setDevicePhotos((prev) => prev.filter((_, idx) => idx !== i))
                                }
                                aria-label="Remove photo"
                                className="absolute -top-1.5 -end-1.5 flex h-4.5 w-4.5 cursor-pointer items-center justify-center rounded-full bg-[#08141E] text-white"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </div>
                          ))}
                        </div>

                        {errors.photos && (
                          <p
                            role="alert"
                            className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#991B1B]"
                          >
                            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" aria-hidden="true" />
                            <span>
                              <strong className="font-bold">Action needed:</strong> {errors.photos}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Clean WhatsApp Inspector Button Only */}
                    <a
                      href={inspectorWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-press inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-5 text-xs font-bold text-[#15803D] transition-colors hover:bg-[#16A34A] hover:text-white"
                    >
                      <WhatsAppIcon className="h-4 w-4 shrink-0" />
                      <span>{t('sell.contactInspectorBtn')}</span>
                    </a>
                  </section>
                )}
              </div>

              {/* Desktop Sticky Summary Rail (Steps 2–5) */}
              <aside className="hidden lg:sticky lg:top-22 lg:col-span-4 lg:block">
                <div className="shadow-ds-card overflow-hidden rounded-3xl border border-[#DCE7EE] bg-white p-5">
                  <div className="mb-4 flex h-32 items-center justify-center rounded-2xl bg-[#F4F8FB] p-4">
                    {selectedModel ? (
                      <img
                        key={selectedModel.id}
                        src={selectedModel.image}
                        alt={selectedModel.name}
                        width={140}
                        height={140}
                        className="step-slide-forward h-full w-full object-contain"
                      />
                    ) : selectedBrand ? (
                      <BrandLogo
                        brandId={selectedBrand.id}
                        brandName={selectedBrand.name}
                        logoUrl={selectedBrand.logoUrl}
                        className="h-9 w-auto max-w-[156px]"
                      />
                    ) : (
                      <span className="text-sm font-semibold text-[#567185]">Custom Phone</span>
                    )}
                  </div>

                  <dl className="divide-y divide-[#EDF3F7] text-sm">
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="font-medium text-[#567185]">{t('step.brand')}</dt>
                      <dd className="font-semibold text-[#0D1E2C]">
                        {selectedBrand ? selectedBrand.name : 'Other'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="font-medium text-[#567185]">{t('step.phone')}</dt>
                      <dd className="max-w-[175px] truncate font-semibold text-[#0D1E2C]">
                        {selectedModel
                          ? selectedModel.name
                          : isCustomDevice
                            ? 'Unlisted'
                            : '—'}
                      </dd>
                    </div>
                    {!isCustomDevice && (
                      <>
                        <div className="flex items-center justify-between py-2.5">
                          <dt className="font-medium text-[#567185]">{t('step.storage')}</dt>
                          <dd className="font-semibold text-[#0D1E2C]" dir="ltr">
                            {activeVariant?.capacity ?? '—'}
                          </dd>
                        </div>
                        {selectedColor && (
                          <div className="flex items-center justify-between py-2.5">
                            <dt className="font-medium text-[#567185]">Color</dt>
                            <dd className="font-semibold text-[#0D1E2C]">{selectedColor}</dd>
                          </div>
                        )}
                        {activePhoneType && (
                          <div className="flex items-center justify-between gap-2 py-2.5">
                            <dt className="font-medium text-[#567185]">Type</dt>
                            <dd className="text-end font-semibold text-[#0D1E2C]">
                              {activePhoneType.name}
                            </dd>
                          </div>
                        )}
                        {activePhoneStyle && (
                          <div className="flex items-center justify-between gap-2 py-2.5">
                            <dt className="font-medium text-[#567185]">Style</dt>
                            <dd className="text-end font-semibold text-[#0D1E2C]">
                              {activePhoneStyle.name}
                            </dd>
                          </div>
                        )}
                      </>
                    )}
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="font-medium text-[#567185]">{t('step.condition')}</dt>
                      <dd className="font-semibold text-[#0D1E2C]">
                        {selectedConditionId
                          ? (activeCondition?.shortLabel ?? 'Custom')
                          : '—'}
                      </dd>
                    </div>
                    {inspectionRemarks.trim() && (
                      <div className="flex items-start justify-between gap-2 py-2.5">
                        <dt className="shrink-0 font-medium text-[#567185]">Remarks</dt>
                        <dd className="line-clamp-2 max-w-[175px] text-end font-semibold text-[#0D1E2C]">
                          {inspectionRemarks.trim()}
                        </dd>
                      </div>
                    )}
                    {lotItems.length > 0 && (
                      <div className="flex items-center justify-between py-2.5">
                        <dt className="font-medium text-[#567185]">Extra phones</dt>
                        <dd className="font-mono font-bold text-[#0F5C88]">{lotItems.length}</dd>
                      </div>
                    )}
                  </dl>

                  {currentStep !== 4 &&
                    !isCustomDevice &&
                    selectedModel &&
                    activeVariant &&
                    livePreviewValuation && (
                      <div className="mt-4 rounded-2xl bg-[#08141E] px-4 py-3.5 text-white">
                      <p className="text-[11px] font-medium text-[#9BB4C7]">
                        {t('sell.youReceive')}
                      </p>
                      <p
                        className="mt-0.5 font-['Plus_Jakarta_Sans'] text-2xl font-extrabold tracking-[-0.03em] text-white tabular-nums"
                        dir="ltr"
                      >
                        {livePreviewValuation.isAgentQuote ? (
                          <span className="text-base text-[#8AD3F6]">Agent Quote</span>
                        ) : (
                          <AnimatedAed amount={livePreviewValuation.finalEstimateAed} />
                        )}
                      </p>
                    </div>
                  )}
                </div>
              </aside>
            </div>
          )}

          {/* STEP 6: OFFER (Pre-Price Contact Gate -> Restored 2-Column Offer + Dubai Collection) */}
          {currentStep === 6 && (
            <section key="step-6" className={slideClass}>
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleStepBack}
                    aria-label="Back to video"
                    className="btn-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#C5D5E0] bg-white text-[#0D1E2C] hover:border-[#2095D3]"
                  >
                    <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                  </button>
                  <h1 className="truncate font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#08141E] sm:text-2xl">
                    {t('sell.offerTitle')}
                  </h1>
                </div>

                {activeInquiry && (
                  <span
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#BCE3D4] bg-[#F2FBF7] px-3 py-1 font-mono text-xs font-semibold text-[#047857]"
                    dir="ltr"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {activeInquiry.referenceCode}
                  </span>
                )}
              </div>

              {!activeInquiry ? (
                /* Pre-price Contact Gate right on Step 6 (creates ONE deduplicated inquiry before revealing price) */
                <div className="mx-auto max-w-xl">
                  <div className="mb-4 space-y-2 rounded-2xl border border-[#DCE7EE] bg-white p-4">
                    {selectedModel && (
                      <div className="flex items-center gap-3">
                        <img
                          src={selectedModel.image}
                          alt={selectedModel.name}
                          className="h-12 w-12 shrink-0 rounded-xl bg-[#F4F8FB] object-contain p-1"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-[#0D1E2C]">
                            {quantity > 1 ? `${quantity}× ` : ''}
                            {selectedBrand?.name} {selectedModel.name}
                          </p>
                          <p className="text-xs font-medium text-[#567185]">
                            {[
                              activeVariant?.capacity,
                              selectedColor || null,
                              activePhoneType?.name || null,
                              activePhoneStyle?.name || null,
                              activeCondition?.title,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                      </div>
                    )}
                    {inspectionRemarks.trim() && (
                      <div className="flex items-start gap-2 rounded-xl border border-[#F3D9B1] bg-[#FEF9F2] px-3 py-2 text-xs text-[#92400E]">
                        <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <p className="min-w-0 whitespace-pre-wrap">
                          <span className="font-bold">{t('sell.inspectionRemarksLabel')}: </span>
                          {inspectionRemarks.trim()}
                        </p>
                      </div>
                    )}
                    {lotItems.map((it) => (
                      <div
                        key={it.id}
                        className="flex items-center justify-between gap-2 border-t border-[#EDF3F7] pt-2 text-xs"
                      >
                        <span className="font-semibold text-[#0D1E2C]">
                          {it.quantity}× {it.modelName} ({it.storage})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveLotItem(it.id)}
                          className="cursor-pointer text-[#DC2626]"
                          aria-label={`Remove ${it.modelName}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handleContactSubmit}
                    noValidate
                    className="shadow-ds-card space-y-4 rounded-3xl border border-[#DCE7EE] bg-white p-5 sm:p-6"
                  >
                    <div>
                      <h2 className="font-['Plus_Jakarta_Sans'] text-base font-extrabold text-[#08141E]">
                        {t('sell.contactTitle')}
                      </h2>
                      <p className="mt-0.5 text-xs font-medium text-[#567185]">
                        {t('sell.contactSubtitle')}
                      </p>
                    </div>

                    {isCustomDevice && (
                      <div>
                        <label
                          htmlFor="custom-device-input"
                          className="block text-xs font-semibold text-[#0D1E2C]"
                        >
                          Phone brand, model &amp; storage
                        </label>
                        <input
                          id="custom-device-input"
                          type="text"
                          value={customDeviceName}
                          onChange={(e) => {
                            setCustomDeviceName(e.target.value);
                            if (errors.customDeviceName) {
                              setErrors((p) => ({ ...p, customDeviceName: '' }));
                            }
                          }}
                          placeholder="e.g. Honor Magic7 Pro 512 GB"
                          className="mt-1.5 h-11.5 w-full rounded-xl border border-[#C5D5E0] bg-white px-3.5 text-base font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3] sm:text-sm"
                        />
                        {errors.customDeviceName && (
                          <p
                            role="alert"
                            className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#991B1B]"
                          >
                            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" aria-hidden="true" />
                            <span>
                              <strong className="font-bold">Required:</strong>{' '}
                              {errors.customDeviceName}
                            </span>
                          </p>
                        )}
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="inquiry-contact-name"
                        className="block text-xs font-semibold text-[#0D1E2C]"
                      >
                        {t('auth.fullNameLabel')}
                      </label>
                      <div className="relative mt-1.5">
                        <User className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#7E97AA]" />
                        <input
                          id="inquiry-contact-name"
                          type="text"
                          required
                          value={contactName}
                          onChange={(e) => {
                            setContactName(e.target.value);
                            if (errors.contactName) setErrors((p) => ({ ...p, contactName: '' }));
                          }}
                          className="h-12 w-full rounded-xl border border-[#C5D5E0] bg-white ps-10 pe-3.5 text-base font-medium text-[#0D1E2C] focus:border-[#2095D3] sm:text-sm"
                        />
                      </div>
                      {errors.contactName && (
                        <p
                          role="alert"
                          className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#991B1B]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" aria-hidden="true" />
                          <span>
                            <strong className="font-bold">Required:</strong> {errors.contactName}
                          </span>
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="inquiry-contact-phone"
                        className="block text-xs font-semibold text-[#0D1E2C]"
                      >
                        {t('sell.contactPhoneLabel')}
                      </label>
                      <div
                        dir="ltr"
                        className={`mt-1.5 flex h-12 items-center rounded-xl border bg-white px-3.5 transition-colors ${
                          errors.contactPhone
                            ? 'border-[#DC2626]'
                            : 'border-[#C5D5E0] focus-within:border-[#2095D3]'
                        }`}
                      >
                        <WhatsAppIcon className="h-5 w-5 shrink-0 text-[#25D366]" />
                        <input
                          id="inquiry-contact-phone"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          required
                          value={contactPhoneLocal}
                          onChange={(e) => {
                            setContactPhoneLocal(formatWhatsAppInput(e.target.value));
                            if (errors.contactPhone) setErrors((p) => ({ ...p, contactPhone: '' }));
                          }}
                          placeholder={t('auth.whatsappPlaceholder')}
                          className="w-full min-w-0 bg-transparent px-3 py-1 font-mono text-base font-semibold text-[#0D1E2C] placeholder:font-medium placeholder:text-[#7E97AA] sm:text-sm"
                        />
                      </div>
                      {errors.contactPhone && (
                        <p
                          role="alert"
                          className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#991B1B]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" aria-hidden="true" />
                          <span>
                            <strong className="font-bold">Required:</strong> {errors.contactPhone}
                          </span>
                        </p>
                      )}
                    </div>

                    {errors.submit && (
                      <p
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
                      >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
                        <span>
                          <strong className="font-bold">Action needed:</strong> {errors.submit}
                        </span>
                      </p>
                    )}

                    <p className="rounded-xl bg-[#F4F8FB] px-3.5 py-2.5 text-xs leading-relaxed font-medium text-[#567185]">
                      {t('sell.contactNote')}
                    </p>

                    <button
                      type="submit"
                      className="btn-press shadow-ds-btn-brand flex h-12.5 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#2095D3] px-6 text-sm font-bold text-white hover:bg-[#187BB2]"
                    >
                      <span>{t('sell.unlockOfferBtn')}</span>
                      <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" />
                    </button>
                  </form>
                </div>
              ) : (
                /* Unlocked: Restored 2-Column Offer Summary + Dubai Collection Form (NO IMEI!) */
                <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 lg:gap-7">
                  {/* Left: Dark Single-Hue Offer Card */}
                  <div className="min-w-0 space-y-3 lg:sticky lg:top-22 lg:col-span-5">
                    <div className="fade-group shadow-ds-dark-panel overflow-hidden rounded-3xl bg-[#08141E] p-5 text-white sm:p-6">
                      <div className="flex items-center gap-3.5">
                        {selectedModel && (!activeInquiry.items || activeInquiry.items.length <= 1) && (
                          <div className="flex h-15 w-15 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5">
                            <img
                              src={selectedModel.image}
                              alt={selectedModel.name}
                              className="h-full w-full object-contain"
                            />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-['Plus_Jakarta_Sans'] text-base font-bold text-white">
                            {activeInquiry.items && activeInquiry.items.length > 1
                              ? `${activeInquiry.items.length} phone models (${activeInquiry.valuation.quantity} units)`
                              : activeInquiry.modelName}
                          </p>
                          <p className="mt-0.5 text-xs font-medium text-[#B7CEDE]">
                            {activeInquiry.items && activeInquiry.items.length > 1
                              ? 'Multi-phone lot inquiry'
                              : [
                                  activeInquiry.storage !== 'Custom' ? activeInquiry.storage : null,
                                  activeInquiry.phoneTypeName,
                                  activeInquiry.phoneStyleName,
                                  activeInquiry.conditionTitle,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                          </p>
                        </div>
                      </div>

                      {activeInquiry.items && activeInquiry.items.length > 1 && (
                        <ul className="mt-4 divide-y divide-white/10 rounded-2xl bg-white/[0.06] px-3.5 py-1 text-xs">
                          {activeInquiry.items.map((it) => (
                            <li key={it.id} className="flex items-center justify-between gap-2 py-2">
                              <span className="truncate font-medium text-[#DCE7EE]">
                                {it.quantity}× {it.modelName} ({it.storage})
                              </span>
                              <span className="font-mono font-semibold text-[#8AD3F6]" dir="ltr">
                                {it.valuation.isAgentQuote
                                  ? 'Review'
                                  : formatAed(it.valuation.finalEstimateAed)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="mt-5 border-t border-white/12 pt-4">
                        <p className="text-xs font-medium text-[#9BB4C7]">
                          {activeInquiry.items && activeInquiry.items.length > 1
                            ? t('sell.totalYouReceive')
                            : t('sell.youReceive')}
                        </p>

                        <p
                          className="mt-1 font-['Plus_Jakarta_Sans'] text-3xl font-extrabold tracking-[-0.03em] text-white tabular-nums sm:text-4xl"
                          dir="ltr"
                        >
                          {activeInquiry.valuation.isAgentQuote ? (
                            <span className="text-2xl text-[#8AD3F6]">Agent Quote</span>
                          ) : (
                            <AnimatedAed amount={activeInquiry.valuation.finalEstimateAed} />
                          )}
                        </p>

                        {activeInquiry.valuation.isAgentQuote && (
                          <a
                            href={conditionAgentWaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-press mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-[#16A34A] px-4 text-xs font-bold text-white hover:bg-[#15803D]"
                          >
                            <WhatsAppIcon className="h-4 w-4 shrink-0" />
                            <span>{t('sell.chatAgentWhatsapp')}</span>
                          </a>
                        )}

                        {!isCustomDevice &&
                          selectedModel &&
                          (!activeInquiry.items || activeInquiry.items.length <= 1) && (
                            <dl className="mt-4 space-y-2 border-t border-white/12 pt-3 text-xs">
                              <div className="flex items-center justify-between gap-3">
                                <dt className="font-medium text-[#9BB4C7]">{t('step.storage')}:</dt>
                                <dd className="font-mono font-semibold text-white" dir="ltr">
                                  {activeVariant?.capacity ||
                                    (activeInquiry.storage !== 'Custom'
                                      ? activeInquiry.storage
                                      : '—')}
                                </dd>
                              </div>
                              <div className="flex items-start justify-between gap-3">
                                <dt className="shrink-0 font-medium text-[#9BB4C7]">
                                  {t('step.condition')}:
                                </dt>
                                <dd className="text-end font-semibold text-white">
                                  {formatConditionLabel(
                                    activeCondition?.title ||
                                      activeInquiry.conditionTitle ||
                                      '—'
                                  )}
                                </dd>
                              </div>
                            </dl>
                          )}

                        {!isCustomDevice &&
                          (!activeInquiry.items || activeInquiry.items.length <= 1) &&
                          !activeInquiry.valuation.isAgentQuote && (
                            <div className="mt-4 flex items-center justify-between border-t border-white/12 pt-3">
                              <span className="text-xs font-medium text-[#B7CEDE]">
                                Quantity ({formatAed(activeInquiry.valuation.unitEstimateAed)} / unit)
                              </span>
                              <div className="flex items-center gap-1.5 rounded-full bg-white/10 p-1">
                                <button
                                  type="button"
                                  disabled={quantity <= 1}
                                  onClick={() => handleQuantityChange(-1)}
                                  aria-label="Decrease quantity"
                                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-white hover:bg-white/15 disabled:opacity-35"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="w-6 text-center font-mono text-xs font-bold">
                                  {quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={quantity >= MAX_PHONES_PER_ORDER}
                                  onClick={() => handleQuantityChange(1)}
                                  aria-label="Increase quantity"
                                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-white hover:bg-white/15 disabled:opacity-35"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2 border-t border-white/12 pt-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (!isCustomDevice && selectedModel) {
                              handleAddCurrentToLot();
                            } else {
                              goToStep(1);
                            }
                          }}
                          className="btn-press inline-flex h-9 cursor-pointer items-center gap-1 rounded-full bg-white/12 px-3.5 text-xs font-semibold text-white hover:bg-white/20"
                        >
                          <Plus className="h-3.5 w-3.5 shrink-0" />
                          <span>{t('sell.addAnotherPhone')}</span>
                        </button>
                        {!isCustomDevice && (
                          <button
                            type="button"
                            onClick={() => goToStep(3)}
                            className="btn-press inline-flex h-9 cursor-pointer items-center rounded-full border border-white/20 px-3.5 text-xs font-semibold text-[#DCE7EE] hover:bg-white/10"
                          >
                            {t('sell.changeOptions')}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#DCE7EE] bg-white px-4 py-3 text-xs font-medium text-[#3D586D]">
                      <p className="font-semibold text-[#0D1E2C]">{activeInquiry.contactName}</p>
                      <p className="mt-0.5 font-mono text-[#567185]" dir="ltr">
                        {formatUaeMobile(activeInquiry.contactPhone)}
                      </p>
                    </div>

                    {(activeInquiry.inspectionRemarks || inspectionRemarks.trim()) && (
                      <div className="flex items-start gap-2.5 rounded-2xl border border-[#F3D9B1] bg-[#FEF9F2] px-4 py-3 text-xs text-[#92400E]">
                        <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-bold">{t('sell.inspectionRemarksLabel')}</p>
                          <p className="mt-0.5 whitespace-pre-wrap text-[#78350F]">
                            {activeInquiry.inspectionRemarks || inspectionRemarks.trim()}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right: Pickup / Shipping Details Form (ZERO IMEI!) */}
                  <form
                    id="collection-details-form"
                    onSubmit={handleCollectionSubmit}
                    noValidate
                    className="shadow-ds-card min-w-0 space-y-6 rounded-3xl border border-[#DCE7EE] bg-white p-5 sm:p-6 lg:col-span-7"
                  >
                    <div className="border-b border-[#EDF3F7] pb-4">
                      <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-extrabold tracking-[-0.02em] text-[#08141E]">
                        {t('sell.collectionTitle')}
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed font-medium text-[#567185]">
                        {t('sell.collectionSubtitle')}
                      </p>
                    </div>

                    {/* Section 1: Contact details */}
                    <section className="space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EFF8FD] text-[#2095D3]">
                          <User className="h-3.5 w-3.5" />
                        </span>
                        <h3 className="text-xs font-bold tracking-[0.04em] text-[#0D1E2C] uppercase">
                          {t('sell.sectionContact')}
                        </h3>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="collection-contact-name"
                            className="block text-xs font-semibold text-[#0D1E2C]"
                          >
                            {t('auth.fullNameLabel')}
                          </label>
                          <div className="relative mt-1.5">
                            <User className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#7E97AA]" />
                            <input
                              id="collection-contact-name"
                              type="text"
                              required
                              value={contactName}
                              onChange={(e) => {
                                setContactName(e.target.value);
                                if (errors.contactName) setErrors((p) => ({ ...p, contactName: '' }));
                              }}
                              className="h-11 w-full rounded-xl border border-[#C5D5E0] bg-white ps-10 pe-3.5 text-base font-medium text-[#0D1E2C] focus:border-[#2095D3] sm:text-sm"
                            />
                          </div>
                          {errors.contactName && (
                            <p
                              role="alert"
                              className="mt-1 flex items-center gap-1 text-xs font-medium text-[#991B1B]"
                            >
                              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" aria-hidden="true" />
                              <span>
                                <strong className="font-bold">Required:</strong> {errors.contactName}
                              </span>
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="collection-contact-phone"
                            className="block text-xs font-semibold text-[#0D1E2C]"
                          >
                            {t('sell.contactPhoneLabel')}
                          </label>
                          <div
                            dir="ltr"
                            className={`mt-1.5 flex h-11 items-center rounded-xl border bg-white px-3 transition-colors ${
                              errors.contactPhone
                                ? 'border-[#DC2626]'
                                : 'border-[#C5D5E0] focus-within:border-[#2095D3]'
                            }`}
                          >
                            <WhatsAppIcon className="h-4.5 w-4.5 shrink-0 text-[#25D366]" />
                            <input
                              id="collection-contact-phone"
                              type="tel"
                              inputMode="tel"
                              autoComplete="tel"
                              required
                              value={contactPhoneLocal}
                              onChange={(e) => {
                                setContactPhoneLocal(formatWhatsAppInput(e.target.value));
                                if (errors.contactPhone) setErrors((p) => ({ ...p, contactPhone: '' }));
                              }}
                              placeholder={t('auth.whatsappPlaceholder')}
                              className="w-full min-w-0 bg-transparent px-2.5 py-1 font-mono text-sm font-semibold text-[#0D1E2C] placeholder:font-medium placeholder:text-[#7E97AA]"
                            />
                          </div>
                          {errors.contactPhone && (
                            <p
                              role="alert"
                              className="mt-1 flex items-center gap-1 text-xs font-medium text-[#991B1B]"
                            >
                              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" aria-hidden="true" />
                              <span>
                                <strong className="font-bold">Required:</strong> {errors.contactPhone}
                              </span>
                            </p>
                          )}
                        </div>
                      </div>
                    </section>

                    {/* Section 2: Pickup / shipping address + Draggable Map */}
                    <section className="space-y-3.5 border-t border-[#EDF3F7] pt-5">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EFF8FD] text-[#2095D3]">
                          <MapPin className="h-3.5 w-3.5" />
                        </span>
                        <h3 className="text-xs font-bold tracking-[0.04em] text-[#0D1E2C] uppercase">
                          {t('sell.sectionLocation')}
                        </h3>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="collection-country-select"
                            className="block text-xs font-semibold text-[#0D1E2C]"
                          >
                            {t('sell.city')}
                          </label>
                          <select
                            id="collection-country-select"
                            value={countryChoice}
                            onChange={(e) => setCountryChoice(e.target.value)}
                            className="mt-1.5 h-11 w-full cursor-pointer rounded-xl border border-[#C5D5E0] bg-white px-3 text-sm font-semibold text-[#0D1E2C] focus:border-[#2095D3]"
                          >
                            {SHIPPING_COUNTRIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                          {countryChoice === 'Other Country' && (
                            <input
                              type="text"
                              value={customCountry}
                              onChange={(e) => setCustomCountry(e.target.value)}
                              placeholder="Enter country name"
                              aria-label="Enter country name"
                              className="mt-2 h-10 w-full rounded-xl border border-[#C5D5E0] bg-white px-3 text-sm font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3]"
                            />
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="collection-city-input"
                            className="block text-xs font-semibold text-[#0D1E2C]"
                          >
                            {t('sell.dubaiArea')}
                          </label>
                          <input
                            id="collection-city-input"
                            type="text"
                            required
                            value={area}
                            onChange={(e) => {
                              setArea(e.target.value);
                              if (errors.area) setErrors((p) => ({ ...p, area: '' }));
                            }}
                            placeholder="e.g. Dubai, Abu Dhabi, Muscat, Doha"
                            className="mt-1.5 h-11 w-full rounded-xl border border-[#C5D5E0] bg-white px-3.5 text-base font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3] sm:text-sm"
                          />
                          {errors.area && (
                            <p
                              role="alert"
                              className="mt-1 flex items-center gap-1 text-xs font-medium text-[#991B1B]"
                            >
                              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" aria-hidden="true" />
                              <span>
                                <strong className="font-bold">Required:</strong> {errors.area}
                              </span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="shop-number-input"
                            className="block text-xs font-semibold text-[#0D1E2C]"
                          >
                            {t('sell.shopNumber')}
                          </label>
                          <div className="relative mt-1.5">
                            <Store className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#7E97AA]" />
                            <input
                              id="shop-number-input"
                              type="text"
                              required
                              value={shopNumber}
                              onChange={(e) => {
                                setShopNumber(e.target.value);
                                if (errors.shopNumber) setErrors((p) => ({ ...p, shopNumber: '' }));
                              }}
                              placeholder="e.g. Shop 14 / Office 203 / Villa 12"
                              className="h-11 w-full rounded-xl border border-[#C5D5E0] bg-white ps-10 pe-3.5 text-base font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3] sm:text-sm"
                            />
                          </div>
                          {errors.shopNumber && (
                            <p
                              role="alert"
                              className="mt-1 flex items-center gap-1 text-xs font-medium text-[#991B1B]"
                            >
                              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" aria-hidden="true" />
                              <span>
                                <strong className="font-bold">Required:</strong> {errors.shopNumber}
                              </span>
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="collection-address-input"
                            className="block text-xs font-semibold text-[#0D1E2C]"
                          >
                            {t('sell.collectionAddress')}
                          </label>
                          <div className="relative mt-1.5">
                            <MapPin className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#7E97AA]" />
                            <input
                              id="collection-address-input"
                              type="text"
                              required
                              value={collectionAddress}
                              onChange={(e) => {
                                setCollectionAddress(e.target.value);
                                if (errors.collectionAddress) {
                                  setErrors((p) => ({ ...p, collectionAddress: '' }));
                                }
                              }}
                              placeholder="e.g. Al Rigga Street, Building Name"
                              className="h-11 w-full rounded-xl border border-[#C5D5E0] bg-white ps-10 pe-3.5 text-base font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3] sm:text-sm"
                            />
                          </div>
                          {errors.collectionAddress && (
                            <p
                              role="alert"
                              className="mt-1 flex items-center gap-1 text-xs font-medium text-[#991B1B]"
                            >
                              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" aria-hidden="true" />
                              <span>
                                <strong className="font-bold">Required:</strong>{' '}
                                {errors.collectionAddress}
                              </span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="collection-landmark-input"
                          className="block text-xs font-semibold text-[#0D1E2C]"
                        >
                          {t('sell.landmark')}
                        </label>
                        <input
                          id="collection-landmark-input"
                          type="text"
                          value={landmark}
                          onChange={(e) => setLandmark(e.target.value)}
                          placeholder="e.g. Opposite Al Fahidi Metro Exit 2"
                          className="mt-1.5 h-11 w-full rounded-xl border border-[#C5D5E0] bg-white px-3.5 text-base font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3] sm:text-sm"
                        />
                      </div>

                      {/* Optional Google Maps Link + On-Demand Draggable Map */}
                      <div className="space-y-2.5 rounded-2xl border border-[#DCE7EE] bg-[#F4F8FB] p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor="collection-maps-input"
                            className="text-xs font-semibold text-[#0D1E2C]"
                          >
                            {t('sell.mapsPin')}
                          </label>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              aria-expanded={showMapPicker}
                              onClick={() => setShowMapPicker((prev) => !prev)}
                              className={`btn-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
                                showMapPicker
                                  ? 'border-[#2095D3] bg-[#2095D3] text-white hover:bg-[#187BB2]'
                                  : 'border-[#B5DDF4] bg-white text-[#0F5C88] hover:border-[#2095D3]'
                              }`}
                            >
                              <MapIcon className="h-3.5 w-3.5 shrink-0" />
                              <span>{showMapPicker ? t('sell.hideMap') : t('sell.openMap')}</span>
                            </button>
                            <button
                              type="button"
                              disabled={locating}
                              onClick={handleUseCurrentLocation}
                              className="btn-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[#B5DDF4] bg-white px-3 text-xs font-semibold text-[#0F5C88] hover:border-[#2095D3] disabled:opacity-50"
                            >
                              <LocateFixed className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                {locating ? t('sell.locating') : t('sell.useCurrentLocation')}
                              </span>
                            </button>
                          </div>
                        </div>

                        <input
                          id="collection-maps-input"
                          type="url"
                          dir="ltr"
                          value={mapsUrl}
                          onChange={(e) => {
                            const nextUrl = e.target.value;
                            setMapsUrl(nextUrl);
                            const parsed = parseGoogleMapsCoords(nextUrl);
                            if (parsed) {
                              setCoordinates(parsed);
                              setLocationError(null);
                            }
                          }}
                          placeholder="https://maps.google.com/..."
                          className="h-10 w-full rounded-xl border border-[#C5D5E0] bg-white px-3 text-xs font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3]"
                        />

                        {showMapPicker && (
                          <LocationMapPicker
                            coordinates={coordinates}
                            areaHint={area}
                            dragHintText={t('sell.mapDragHint')}
                            onChange={(pt) => {
                              setCoordinates(pt);
                              setMapsUrl(`https://www.google.com/maps?q=${pt.lat},${pt.lng}`);
                              setLocationError(null);
                            }}
                          />
                        )}

                        {coordinates && (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <p className="inline-flex items-center gap-1.5 font-semibold text-[#047857]">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              <span>{t('sell.locationAttached')}</span>
                              <span
                                dir="ltr"
                                className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#3D586D]"
                              >
                                {coordinates.lat.toFixed(5)}, {coordinates.lng.toFixed(5)}
                              </span>
                            </p>
                            {mapsUrl && (
                              <a
                                href={mapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-[#2095D3] hover:underline"
                              >
                                <ExternalLink className="h-3 w-3" />
                                <span>Open in Maps</span>
                              </a>
                            )}
                          </div>
                        )}
                        {locationError && (
                          <p
                            role="alert"
                            className="flex items-center gap-1 text-xs font-medium text-[#991B1B]"
                          >
                            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" aria-hidden="true" />
                            <span>
                              <strong className="font-bold">Notice:</strong> {locationError}
                            </span>
                          </p>
                        )}
                      </div>
                    </section>

                    {/* Section 3: Available Date (no cramped 10-2 / 4-9 times) */}
                    <section className="space-y-3 border-t border-[#EDF3F7] pt-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EFF8FD] text-[#2095D3]">
                            <Calendar className="h-3.5 w-3.5" />
                          </span>
                          <h3 className="text-xs font-bold tracking-[0.04em] text-[#0D1E2C] uppercase">
                            {t('sell.sectionDate')}
                          </h3>
                        </div>
                        {pickupDate && (
                          <span className="rounded-full bg-[#EFF8FD] px-2.5 py-1 text-[11px] font-semibold text-[#0F5C88]">
                            {formatPickupDate(pickupDate)}
                          </span>
                        )}
                      </div>

                      <p className="text-xs font-medium text-[#567185]">
                        {t('sell.preferredSlot')}
                      </p>

                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {availableDates.map((dateOpt) => {
                          const active = pickupDate === dateOpt.dateKey;
                          return (
                            <button
                              key={dateOpt.dateKey}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setPickupDate(dateOpt.dateKey)}
                              className={`btn-press cursor-pointer rounded-xl border px-2 py-2 text-center transition-colors ${
                                active
                                  ? 'border-[#2095D3] bg-[#EFF8FD] text-[#0F5C88] ring-1 ring-[#2095D3]'
                                  : 'border-[#DCE7EE] bg-white text-[#3D586D] hover:border-[#2095D3]'
                              }`}
                            >
                              <span
                                className={`block text-[10.5px] font-semibold ${
                                  active ? 'text-[#2095D3]' : 'text-[#7E97AA]'
                                }`}
                              >
                                {dateOpt.dayTag}
                              </span>
                              <span className="mt-0.5 block font-['Plus_Jakarta_Sans'] text-xs font-bold text-[#08141E]">
                                {dateOpt.dayNumber} {dateOpt.monthLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE7EE] bg-[#F4F8FB] px-3 py-2">
                        <label
                          htmlFor="collection-custom-date"
                          className="text-xs font-semibold text-[#3D586D]"
                        >
                          {t('sell.otherDate')}
                        </label>
                        <input
                          id="collection-custom-date"
                          type="date"
                          min={minDateKey}
                          max={maxDateKey}
                          value={pickupDate}
                          onChange={(e) => setPickupDate(e.target.value)}
                          className="h-8 cursor-pointer rounded-lg border border-[#C5D5E0] bg-white px-2.5 text-xs font-semibold text-[#0D1E2C] focus:border-[#2095D3]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="collection-notes-input"
                          className="block text-xs font-semibold text-[#0D1E2C]"
                        >
                          {t('sell.additionalNotes')}
                        </label>
                        <input
                          id="collection-notes-input"
                          type="text"
                          value={collectionNotes}
                          onChange={(e) => setCollectionNotes(e.target.value)}
                          placeholder="Best time to call, parking note, etc."
                          className="mt-1.5 h-11 w-full rounded-xl border border-[#C5D5E0] bg-white px-3.5 text-base font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3] sm:text-sm"
                        />
                      </div>
                    </section>

                    {/* Section 4: Payout method */}
                    <section className="space-y-4 border-t border-[#EDF3F7] pt-5">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EFF8FD] text-[#2095D3]">
                          <CreditCard className="h-3.5 w-3.5" />
                        </span>
                        <h3 className="text-xs font-bold tracking-[0.04em] text-[#0D1E2C] uppercase">
                          {t('sell.sectionPayout')}
                        </h3>
                      </div>

                      <div>
                        <PayoutMethodPicker
                          value={payout}
                          onChange={(next) => {
                            setPayout(next);
                            if (errors.payout) setErrors((p) => ({ ...p, payout: '' }));
                          }}
                          error={errors.payout}
                          idPrefix="sell-payout"
                        />
                      </div>

                      <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#3D586D]">
                        <input
                          type="checkbox"
                          checked={saveAsDefaultAddress}
                          onChange={(e) => setSaveAsDefaultAddress(e.target.checked)}
                          className="h-4 w-4 rounded border-[#C5D5E0] accent-[#2095D3]"
                        />
                        <span>{t('sell.saveDefaultAddress')}</span>
                      </label>

                      {errors.submit && (
                        <p
                          role="alert"
                          className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
                        >
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
                          <span>
                            <strong className="font-bold">Action needed:</strong> {errors.submit}
                          </span>
                        </p>
                      )}
                    </section>
                  </form>
                </div>
              )}
            </section>
          )}
        </div>
      </main>

      {/* FIXED BOTTOM PROGRESS DOCK (+ ALWAYS-VISIBLE CTA ON STEPS 5 & 6) */}
      {showBottomBar && (
        <nav
          aria-label="Evaluation progress"
          className="no-print bottom-dock-enter fixed inset-x-0 bottom-0 z-40 border-t border-[#DCE7EE] bg-white/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-lg sm:px-4"
        >
          {showStickyAction && (
            <div className="mx-auto mb-2 flex max-w-[1280px] items-center justify-between gap-3 border-b border-[#EDF3F7] pb-2 sm:px-4">
              {currentStep === 5 ? (
                <>
                  <div className="hidden min-w-0 sm:block">
                    <p className="truncate text-xs font-bold text-[#0D1E2C]">
                      {selectedModel?.name || customDeviceName.trim() || 'Phone'}
                      {activeVariant?.capacity ? ` · ${activeVariant.capacity}` : ''}
                    </p>
                    <p className="truncate text-[11px] font-medium text-[#567185]">
                      {activeCondition ? formatConditionLabel(activeCondition.title) : 'Ready for final offer'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleContinueFromInspection}
                    className="btn-press shadow-ds-btn-ink flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#08141E] px-6 text-sm font-bold text-white hover:bg-[#2095D3] sm:w-auto sm:min-w-[260px]"
                  >
                    <span>{t('sell.continueToOffer')}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" />
                  </button>
                </>
              ) : currentStep === 6 && activeInquiry ? (
                <>
                  <div className="min-w-0 shrink-0">
                    <p className="text-[10.5px] font-medium text-[#567185]">
                      {t('sell.youReceive')}
                    </p>
                    <p
                      className="font-['Plus_Jakarta_Sans'] text-base font-extrabold text-[#08141E] tabular-nums sm:text-lg"
                      dir="ltr"
                    >
                      {activeInquiry.valuation.isAgentQuote
                        ? 'Agent Quote'
                        : formatAed(activeInquiry.valuation.finalEstimateAed)}
                    </p>
                  </div>
                  <button
                    type="submit"
                    form="collection-details-form"
                    className="btn-press shadow-ds-btn-brand flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#2095D3] px-5 text-sm font-bold text-white hover:bg-[#187BB2] sm:max-w-[300px] sm:flex-none sm:px-7"
                  >
                    <span>{t('sell.submitCollection')}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" />
                  </button>
                </>
              ) : null}
            </div>
          )}

          <ol className="mx-auto grid max-w-2xl grid-cols-6 gap-1.5 sm:gap-2">
            {STEP_DEFS.map((item) => {
              const isActive = currentStep === item.step;
              const isCompleted = currentStep > item.step;
              const unlocked = canJumpTo(item.step);

              return (
                <li key={item.step} className="min-w-0">
                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() =>
                      unlocked &&
                      (item.step === 6 ? ensureActiveInquiryAndGoToStep6() : goToStep(item.step))
                    }
                    aria-current={isActive ? 'step' : undefined}
                    className={`group flex w-full min-w-0 flex-col items-center py-0.5 text-center transition-opacity ${
                      unlocked ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className="h-[3px] w-full overflow-hidden rounded-full bg-[#DCE7EE]"
                    >
                      <div
                        className={`h-full w-full origin-left rounded-full transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          isCompleted
                            ? 'scale-x-100 bg-[#2095D3]/65'
                            : isActive
                              ? 'scale-x-100 bg-[#2095D3]'
                              : 'scale-x-0 bg-[#2095D3]'
                        }`}
                      />
                    </div>

                    <span
                      className={`mt-1.5 truncate whitespace-nowrap text-[11px] leading-none transition-colors ${
                        isActive
                          ? 'font-bold text-[#2095D3]'
                          : isCompleted
                            ? 'font-semibold text-[#0D1E2C]'
                            : 'font-medium text-[#7E97AA]'
                      }`}
                    >
                      {t(item.labelKey)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      )}
    </>
  );
};

export const SellPage: React.FC = () => {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  return <SellPageFlow key={location.search || 'default'} searchParams={searchParams} />;
};

export default SellPage;
