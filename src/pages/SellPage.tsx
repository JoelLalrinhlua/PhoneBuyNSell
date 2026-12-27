import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Store,
  Tag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { AnimatedAed } from '../components/MotionPrimitives';
import { DubaiAreaSelect } from '../components/account/DubaiAreaSelect';
import { PayoutMethodPicker } from '../components/account/PayoutMethodPicker';
import { SignInPromptCard } from '../components/auth/SignInPromptCard';
import { WhatsAppIcon } from '../components/icons/WhatsAppIcon';
import { useAuth } from '../context/AuthContext';
import { useI18n, type TranslationKey } from '../context/I18nContext';
import { DEFAULT_DUBAI_AREA, type DubaiArea, isDubaiArea } from '../data/dubaiAreas';
import { compressImageToDataUrl } from '../lib/imageUtils';
import {
  formatUaeMobile,
  normalizeWhatsAppNumber,
  sanitizeWhatsAppInput,
  toEditableWhatsAppNumber,
} from '../lib/phone';
import { formatPickupSlot, getAvailablePickupSlots } from '../lib/pickupSlots';
import { randomId, subscribeToDataChanges } from '../lib/storage';
import { calculateCatalogValuation, formatAed } from '../lib/valuationEngine';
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
  type PickupWindow,
  type SellSubmissionRecord,
  type StorageCapacity,
} from '../types/buyback';

/**
 * Connected 6-Step Phone Enquiry, Pricing & Collection Workflow:
 *  Gate:   Account required BEFORE browsing brands or models
 *  Step 1: Brand (ONLY admin-enabled brands â€” no prices)
 *  Step 2: Model (ONLY admin-enabled models â€” no prices)
 *  Step 3: Options (Variant, compact Type/Style chips, Condition, Color, optional Photos, Add to Lot â€” no prices)
 *  Step 4: Contact (Confirm Name + Contact Phone BEFORE viewing price -> creates/updates ONE inquiry!)
 *  Step 5: Price (Bonus Offer vs Updated Rate, multi-phone lot total, add another phone)
 *  Step 6: Collection (Shop No., Dubai Location, Collection Address, Google Maps pin â€” ZERO IMEI!)
 */
type StepNumber = 1 | 2 | 3 | 4 | 5 | 6;

const STEP_DEFS: { step: StepNumber; labelKey: TranslationKey }[] = [
  { step: 1, labelKey: 'step.brand' },
  { step: 2, labelKey: 'step.model' },
  { step: 3, labelKey: 'step.options' },
  { step: 4, labelKey: 'step.contact' },
  { step: 5, labelKey: 'step.price' },
  { step: 6, labelKey: 'step.collection' },
];

const DRAFT_STORAGE_KEY = 'arsouq_sell_draft_v5';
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
    sessionStorage.removeItem('arsouq_resume_draft');
  } catch {
    // Ignore
  }
}

const staggerStyle = (idx: number): React.CSSProperties =>
  ({ '--stagger': Math.min(idx, 8) }) as React.CSSProperties;

interface SellFlowProps {
  searchParams: URLSearchParams;
}

const SellPageFlow: React.FC<SellFlowProps> = ({ searchParams }) => {
  const { user, isVerified, isBlocked, refreshUser } = useAuth();
  const { t } = useI18n();
  const advanceTimerRef = useRef<number | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const availableSlots = useMemo(() => getAvailablePickupSlots(), []);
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
        const startStep: StepNumber = existing.collectionSubmitted ? 5 : 6;
        return {
          draft: {
            step: startStep,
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
        lotItems: [],
        contactName: user?.fullName ?? '',
        contactPhoneLocal: user ? toEditableWhatsAppNumber(user.phoneE164) : '',
        activeInquiryRef: null,
      },
      activeInquiry: null,
      intentLabel: undefined,
    };
    // Evaluated once per route mount (keyed in SellPage).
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
  const [quantity, setQuantity] = useState<number>(initial.draft.quantity);

  // Multi-phone lot cart (for shops / multiple devices in one inquiry)
  const [lotItems, setLotItems] = useState<LotDraftItem[]>(initial.draft.lotItems);

  // Optional device photos (up to 3 compressed data URLs)
  const [devicePhotos, setDevicePhotos] = useState<string[]>(
    initial.activeInquiry?.devicePhotos ?? []
  );
  const [photoBusy, setPhotoBusy] = useState(false);

  // Step 4 Contact fields (prefilled from verified account)
  const [contactName, setContactName] = useState<string>(
    initial.draft.contactName || user?.fullName || ''
  );
  const [contactPhoneLocal, setContactPhoneLocal] = useState<string>(
    initial.draft.contactPhoneLocal || (user ? toEditableWhatsAppNumber(user.phoneE164) : '')
  );
  const [activeInquiry, setActiveInquiry] = useState<SellSubmissionRecord | null>(
    initial.activeInquiry
  );

  // Step 6 Collection details (NO IMEI!)
  const defaultAddr = user ? getDefaultAddress(user) : null;
  const [shopNumber, setShopNumber] = useState<string>(
    initial.activeInquiry?.collectionDetails?.shopNumber || defaultAddr?.shopNumber || ''
  );
  const [area, setArea] = useState<DubaiArea>(
    initial.activeInquiry?.collectionDetails?.area ||
      (defaultAddr && isDubaiArea(defaultAddr.area) ? defaultAddr.area : DEFAULT_DUBAI_AREA)
  );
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

  const [pickupDate, setPickupDate] = useState<string>(
    initial.activeInquiry?.collectionDetails?.preferredDate || availableSlots[0]?.dateKey || ''
  );
  const [pickupWindow, setPickupWindow] = useState<PickupWindow>(
    initial.activeInquiry?.collectionDetails?.preferredWindow ||
      availableSlots[0]?.window ||
      'morning'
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

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    };
  }, []);

  // Persist draft without devicePhotos (keeps sessionStorage tiny and fast)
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
    return (
      modelVariants.find(
        (v) => v.id === selectedVariantId || v.capacity === selectedStorage
      ) ?? modelVariants[0]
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
    if (!availableTypes.length) return null;
    return availableTypes.find((tItem) => tItem.id === selectedPhoneTypeId) ?? availableTypes[0];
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
    if (!availableStyles.length) return null;
    return availableStyles.find((sItem) => sItem.id === selectedPhoneStyleId) ?? availableStyles[0];
  }, [availableStyles, selectedPhoneStyleId]);

  const availableConditions = useMemo(() => catalog?.conditionTiers ?? [], [catalog]);
  const activeCondition = useMemo(() => {
    if (isCustomDevice || !availableConditions.length) return null;
    return (
      availableConditions.find((c) => c.id === selectedConditionId) ?? availableConditions[0]
    );
  }, [isCustomDevice, availableConditions, selectedConditionId]);

  // Valuation only computed for Steps 5 & 6
  const displayedSingleValuation = useMemo(() => {
    if (currentStep < 5 || !catalog) return null;
    if (isCustomDevice) {
      return calculateCatalogValuation({
        catalog,
        model: null,
        variantIdOrCapacity: null,
        conditionId: 'others-agent',
        quantity,
      });
    }
    if (!selectedModel) return null;
    return calculateCatalogValuation({
      catalog,
      model: selectedModel,
      variantIdOrCapacity: activeVariant?.id ?? activeVariant?.capacity ?? null,
      phoneTypeId: activePhoneType?.id ?? null,
      phoneStyleId: activePhoneStyle?.id ?? null,
      conditionId: activeCondition?.id ?? 'zero-scratch',
      quantity,
    });
  }, [
    currentStep,
    catalog,
    isCustomDevice,
    selectedModel,
    activeVariant,
    activePhoneType,
    activePhoneStyle,
    activeCondition,
    quantity,
  ]);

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

  const canJumpTo = (step: StepNumber): boolean => {
    if (!isVerified || isBlocked || completedRecord) return false;
    if (step === 1) return true;
    if (step === 2) return Boolean(selectedBrandId && !isCustomDevice);
    if (step === 3) return Boolean(selectedModel && !isCustomDevice);
    if (step === 4) return Boolean(isCustomDevice || selectedModel || lotItems.length > 0);
    if (step === 5 || step === 6) return Boolean(activeInquiry);
    return false;
  };

  const handleSelectBrand = (brandId: BrandId) => {
    if (brandId !== selectedBrandId) {
      setSelectedBrandId(brandId);
      setSelectedModelId(null);
      setSelectedVariantId(null);
      setSelectedStorage(null);
      setSelectedColor('');
      setSeriesFilter('all');
      setModelQuery('');
    }
    scheduleNext(2);
  };

  const handleSelectCustomDevice = () => {
    setSelectedBrandId('other');
    setSelectedModelId('other-device');
    setSelectedConditionId('others-agent');
    scheduleNext(4);
  };

  const handleSelectModel = (modelId: string) => {
    const model = catalog?.models.find((m) => m.id === modelId);
    if (!model) return;
    setSelectedBrandId(model.brandId);
    setSelectedModelId(model.id);
    setSelectedVariantId(model.variants[0]?.id ?? null);
    setSelectedStorage(model.variants[0]?.capacity ?? null);
    setSelectedColor('');
    setSelectedPhoneTypeId(null);
    setSelectedPhoneStyleId(null);
    if (!selectedConditionId || selectedConditionId === 'others-agent') {
      setSelectedConditionId(availableConditions[0]?.id ?? 'zero-scratch');
    }
    scheduleNext(3);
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
    };
    setLotItems((prev) => [...prev, item]);
    setSelectedBrandId(null);
    setSelectedModelId(null);
    setSelectedVariantId(null);
    setSelectedStorage(null);
    setSelectedColor('');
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

  // Step 4 submit: creates/updates ONE inquiry with all lot items BEFORE showing prices
  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const hasCurrentPhone = Boolean(selectedModel || (isCustomDevice && customDeviceName.trim().length >= 2));
    if (!hasCurrentPhone && lotItems.length === 0) {
      nextErrors.customDeviceName = 'Enter the phone name and storage.';
    }
    if (contactName.trim().length < 2) {
      nextErrors.contactName = 'Please enter your full name.';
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
      });

      setActiveInquiry(saved);
      goToStep(5);
    } catch (err) {
      setErrors({
        submit: err instanceof Error ? err.message : 'Unable to save your inquiry. Please try again.',
      });
    }
  };

  // Adjusting quantity on Step 5 updates same inquiry in place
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
        });
        setActiveInquiry(updated);
      } catch {
        // Ignore transient update error
      }
    }
  };

  const handleCollectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInquiry) return;

    const nextErrors: Record<string, string> = {};
    if (!shopNumber.trim()) nextErrors.shopNumber = 'Please enter your shop number.';
    if (collectionAddress.trim().length < 3) {
      nextErrors.collectionAddress = 'Please enter the collection address in Dubai.';
    }
    const payoutError = validatePayout(payout);
    if (payoutError) nextErrors.payout = payoutError;

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const res = submitInquiryCollectionDetails(activeInquiry.referenceCode, {
      shopNumber: shopNumber.trim(),
      area,
      address: collectionAddress.trim(),
      landmark: landmark.trim() || undefined,
      mapsUrl: mapsUrl.trim() || undefined,
      coordinates,
      preferredDate: pickupDate || undefined,
      preferredWindow: pickupWindow || undefined,
      notes: collectionNotes.trim() || undefined,
      devicePhotos,
      payout,
      saveAsDefaultAddress,
    });

    if (!res.ok || !res.record) {
      setErrors({ submit: res.error ?? 'Could not submit collection details.' });
      return;
    }

    if (saveAsDefaultAddress) refreshUser();
    clearSavedDraft();
    setActiveInquiry(res.record);
    setCompletedRecord(res.record);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleStartNewInquiry = () => {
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
    setQuantity(1);
    setLotItems([]);
    setDevicePhotos([]);
    setMapsUrl('');
    setCoordinates(undefined);
    setErrors({});
    setTransitionDir('forward');
    setCurrentStep(1);
  };

  // 1. ACCOUNT GATE
  if (!isVerified) {
    return (
      <main
        id="main-content"
        className="flex min-h-[calc(100svh-3.5rem)] items-center justify-center bg-[#F6F8FB] px-4 py-12 sm:min-h-[calc(100svh-4rem)]"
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
        className="flex min-h-[calc(100svh-3.5rem)] items-center justify-center bg-[#F6F8FB] px-4 py-12 sm:min-h-[calc(100svh-4rem)]"
      >
        <div className="step-slide-forward mx-auto max-w-md rounded-3xl border border-[#FECACA] bg-white p-7 text-center shadow-[0_12px_36px_rgba(15,23,42,0.06)]">
          <span className="mx-auto flex h-13 w-13 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#DC2626]">
            <Ban className="h-6 w-6" />
          </span>
          <h1 className="mt-4 font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#0F172A]">
            Account restricted
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
            Your account is currently restricted from creating new inquiries.
          </p>
          <Link
            to="/account/orders"
            className="btn-press mt-6 inline-flex h-11 items-center justify-center rounded-full bg-[#090D16] px-6 text-sm font-bold text-white hover:bg-[#2095D3]"
          >
            {t('nav.orders')}
          </Link>
        </div>
      </main>
    );
  }

  // 2. FINAL CONFIRMATION SCREEN (NO IMEI!)
  if (completedRecord) {
    const val = completedRecord.valuation;
    const cd = completedRecord.collectionDetails;
    const itemCount = completedRecord.items?.length ?? 1;

    return (
      <main
        id="main-content"
        className="min-h-[calc(100svh-3.5rem)] bg-[#F6F8FB] py-6 sm:min-h-[calc(100svh-4rem)] sm:py-12"
      >
        <div className="step-slide-forward mx-auto max-w-lg px-4 sm:px-6">
          <div className="overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-[0_12px_36px_rgba(15,23,42,0.06)]">
            <div className="bg-[#090D16] px-6 py-7 text-center text-white">
              <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#2095D3]/20 text-[#5CC2F8]">
                <CheckCircle2 className="h-6 w-6" />
              </span>
              <h1 className="mt-3 font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em]">
                {t('sell.confirmedTitle')}
              </h1>
              <p className="mt-2 font-['Plus_Jakarta_Sans'] text-3xl font-extrabold text-white tabular-nums" dir="ltr">
                {val.isAgentQuote ? 'Agent Review' : formatAed(val.finalEstimateAed)}
              </p>
              <p className="mt-1.5 text-xs text-slate-300">
                {itemCount > 1
                  ? `${itemCount} phone models Â· ${completedRecord.valuation.quantity} units total`
                  : `${completedRecord.modelName}${completedRecord.storage !== 'Custom' ? ` Â· ${completedRecord.storage}` : ''}`}
              </p>
            </div>

            <div className="p-5 sm:p-6">
              <dl className="divide-y divide-[#F1F5F9] text-sm">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[#64748B]">Ref</dt>
                  <dd className="font-mono font-semibold text-[#0F172A]" dir="ltr">
                    {completedRecord.referenceCode}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[#64748B]">{t('auth.fullNameLabel')}</dt>
                  <dd className="font-semibold text-[#0F172A]">{completedRecord.contactName}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[#64748B]">{t('sell.contactPhoneLabel')}</dt>
                  <dd className="font-mono font-semibold text-[#0F172A]" dir="ltr">
                    {formatUaeMobile(completedRecord.contactPhone)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[#64748B]">{t('sell.shopNumber')}</dt>
                  <dd className="font-semibold text-[#0F172A]">{cd?.shopNumber || 'â€”'}</dd>
                </div>
                <div className="flex items-start justify-between gap-3 py-2.5">
                  <dt className="text-[#64748B]">{t('sell.dubaiArea')}</dt>
                  <dd className="max-w-[230px] text-end font-semibold text-[#0F172A]">
                    {cd ? `${cd.address}, ${cd.area}, Dubai` : 'Dubai'}
                  </dd>
                </div>
                {cd?.mapsUrl && (
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-[#64748B]">Maps Pin</dt>
                    <dd>
                      <a
                        href={cd.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#2095D3] hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open Pin
                      </a>
                    </dd>
                  </div>
                )}
                {cd?.preferredDate && cd?.preferredWindow && (
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-[#64748B]">{t('sell.preferredSlot')}</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatPickupSlot(cd.preferredDate, cd.preferredWindow)}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[#64748B]">{t('sell.payoutMethod')}</dt>
                  <dd className="font-mono text-xs font-semibold text-[#0F172A]">
                    {getPayoutLabel(completedRecord.payout)}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
                <Link
                  to={`/account/orders/${completedRecord.referenceCode}`}
                  className="btn-press inline-flex h-11 flex-1 items-center justify-center rounded-full bg-[#2095D3] px-5 text-sm font-bold text-white hover:bg-[#187BB2]"
                >
                  {t('sell.trackInquiry')}
                </Link>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleStartNewInquiry}
                    className="btn-press inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0F172A] hover:border-[#2095D3]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t('sell.newInquiry')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    aria-label="Print summary"
                    className="btn-press inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#2095D3]"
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
  const activeOfferDir = activeInquiry?.valuation.offerDirection ?? displayedSingleValuation?.offerDirection ?? 'none';

  return (
    <div className="min-h-[calc(100svh-3.5rem)] bg-[#F6F8FB] sm:min-h-[calc(100svh-4rem)]">
      {/* SLIM STICKY TOP 6-STEP PROGRESS BAR (keyboard-friendly on mobile!) */}
      <nav
        aria-label="Enquiry progress"
        className="no-print sticky top-14 z-30 border-b border-[#DCE7EE] bg-white/95 backdrop-blur-md sm:top-16"
      >
        <ol className="mx-auto grid max-w-[1280px] grid-cols-6 gap-1.5 px-3 py-2.5 sm:gap-2 sm:px-8 lg:px-10">
          {STEP_DEFS.map((item) => {
            const isActive = currentStep === item.step;
            const isCompleted = currentStep > item.step;
            const unlocked = canJumpTo(item.step);
            return (
              <li key={item.step} className="min-w-0">
                <button
                  type="button"
                  disabled={!unlocked}
                  onClick={() => unlocked && goToStep(item.step)}
                  aria-current={isActive ? 'step' : undefined}
                  className={`flex w-full min-w-0 flex-col items-center gap-1 py-0.5 text-center transition-opacity ${
                    unlocked ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
                  }`}
                >
                  <div className="h-[3px] w-full overflow-hidden rounded-full bg-slate-200/90">
                    <div
                      className={`h-full w-full origin-left rounded-full transition-transform duration-300 ${
                        isCompleted
                          ? 'scale-x-100 bg-[#2095D3]/60'
                          : isActive
                            ? 'scale-x-100 bg-[#2095D3]'
                            : 'scale-x-0 bg-[#2095D3]'
                      }`}
                    />
                  </div>
                  <span
                    className={`truncate text-[10px] leading-none sm:text-[11px] ${
                      isActive
                        ? 'font-bold text-[#2095D3]'
                        : isCompleted
                          ? 'font-semibold text-[#0F172A]'
                          : 'font-medium text-[#94A3B8]'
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

      <main id="main-content" className="route-enter overflow-x-clip pb-20 sm:pb-14">
        <div className="mx-auto max-w-[1280px] px-4 pt-5 sm:px-8 sm:pt-8 lg:px-10">
          {/* Active Multi-Phone Lot Pill (visible on Steps 1â€“4 when phones are added) */}
          {lotItems.length > 0 && currentStep <= 4 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#BAE0F5] bg-[#F0F8FD] px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#0B6499]">
                  {t('sell.lotPill', { count: lotItems.length })}:
                </span>
                {lotItems.map((it) => (
                  <span
                    key={it.id}
                    className="inline-flex items-center gap-1 rounded-full border border-[#BAE0F5] bg-white px-2.5 py-0.5 font-medium text-[#0F172A]"
                  >
                    <span>
                      {it.quantity}Ã— {it.modelName} ({it.storage})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveLotItem(it.id)}
                      aria-label={`Remove ${it.modelName}`}
                      className="cursor-pointer text-[#64748B] hover:text-[#DC2626]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              {currentStep < 4 && (
                <button
                  type="button"
                  onClick={() => goToStep(4)}
                  className="cursor-pointer font-bold text-[#0B6499] hover:underline"
                >
                  {t('sell.continueUnlock')} â†’
                </button>
              )}
            </div>
          )}

          {/* STEP 1: BRAND */}
          {currentStep === 1 && (
            <section key="step-1" className={slideClass}>
              <div className="mb-5">
                <h1 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#0F172A] sm:text-2xl">
                  {t('sell.brandTitle')}
                </h1>
                <p className="mt-1 text-xs text-[#64748B]">{t('sell.brandSubtitle')}</p>
              </div>

              <div
                className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
                role="radiogroup"
                aria-label="Phone brands"
              >
                {enabledBrands.map((brand, idx) => {
                  const isSelected = selectedBrandId === brand.id;
                  return (
                    <button
                      key={brand.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      style={staggerStyle(idx)}
                      onClick={() => handleSelectBrand(brand.id)}
                      className={`stagger-item card-lift group relative flex h-[92px] cursor-pointer items-center justify-center rounded-2xl border px-4 py-3 sm:h-[108px] sm:px-6 ${
                        isSelected
                          ? 'border-[#2095D3] bg-[#F8FCFF] ring-2 ring-[#2095D3]'
                          : 'border-[#E2E8F0] bg-white hover:border-[#2095D3]'
                      }`}
                    >
                      {isSelected && (
                        <span className="check-pop absolute top-2.5 right-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#2095D3] text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                      <BrandLogo
                        brandId={brand.id}
                        brandName={brand.name}
                        logoUrl={brand.logoUrl}
                        className="h-8.5 w-auto max-w-[144px] transition-transform duration-300 group-hover:scale-105 sm:h-10 sm:max-w-[168px]"
                      />
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleSelectCustomDevice}
                className="card-lift mt-4 flex w-full cursor-pointer items-center justify-between rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3.5 text-start hover:border-[#2095D3]"
              >
                <span className="text-sm font-semibold text-[#0F172A]">{t('sell.notListed')}</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2095D3]">
                  {t('sell.customInquiry')}
                  <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                </span>
              </button>
            </section>
          )}

          {/* STEP 2: MODEL */}
          {currentStep === 2 && (
            <section key="step-2" className={slideClass}>
              <div className="mb-4 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  aria-label="Back to brand"
                  className="btn-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#2095D3]"
                >
                  <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                </button>
                <div className="min-w-0">
                  <h1 className="truncate font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#0F172A] sm:text-2xl">
                    {t('sell.modelTitle', { brand: selectedBrand?.name ?? 'phone' })}
                  </h1>
                  <p className="text-xs text-[#64748B]">{t('sell.modelSubtitle')}</p>
                </div>
              </div>

              <div className="mb-4 space-y-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B] rtl:right-3.5 rtl:left-auto" />
                  <input
                    type="text"
                    value={modelQuery}
                    onChange={(e) => setModelQuery(e.target.value)}
                    placeholder={`Search ${selectedBrand?.name ?? ''} models...`}
                    className="h-11 w-full rounded-xl border border-[#CBD5E1] bg-white px-10 text-base text-[#0F172A] focus:border-[#2095D3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3] sm:text-sm"
                  />
                </div>

                {!modelQuery && availableSeries.length > 1 && (
                  <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <button
                      type="button"
                      onClick={() => setSeriesFilter('all')}
                      className={`btn-press shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                        seriesFilter === 'all'
                          ? 'bg-[#2095D3] text-white'
                          : 'border border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#2095D3]'
                      }`}
                    >
                      All
                    </button>
                    {availableSeries.map((series) => (
                      <button
                        key={series}
                        type="button"
                        onClick={() => setSeriesFilter(series)}
                        className={`btn-press shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                          seriesFilter === series
                            ? 'bg-[#2095D3] text-white'
                            : 'border border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#2095D3]'
                        }`}
                      >
                        {series}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                {filteredModels.map((model, idx) => {
                  const isSelected = selectedModelId === model.id;
                  return (
                    <button
                      key={model.id}
                      type="button"
                      style={staggerStyle(idx)}
                      onClick={() => handleSelectModel(model.id)}
                      className={`stagger-item card-lift group relative flex cursor-pointer flex-col items-center justify-between rounded-2xl border bg-white px-3 pt-4 pb-3.5 text-center sm:p-5 ${
                        isSelected
                          ? 'border-[#2095D3] bg-[#F8FCFF] ring-2 ring-[#2095D3]'
                          : 'border-[#E2E8F0] hover:border-[#2095D3]'
                      }`}
                    >
                      <div className="flex h-24 w-full items-center justify-center sm:h-28">
                        <img
                          src={model.image}
                          alt={model.name}
                          width={140}
                          height={140}
                          loading="lazy"
                          className="img-zoom h-full w-full object-contain"
                        />
                      </div>
                      <p className="mt-3 font-['Plus_Jakarta_Sans'] text-sm leading-snug font-bold text-[#0F172A]">
                        {model.name}
                      </p>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleSelectCustomDevice}
                className="card-lift mt-4 flex w-full cursor-pointer items-center justify-between rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3.5 text-start hover:border-[#2095D3]"
              >
                <span className="text-sm font-semibold text-[#0F172A]">{t('sell.phoneNotListed')}</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2095D3]">
                  {t('sell.customInquiry')}
                  <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                </span>
              </button>
            </section>
          )}

          {/* STEP 3: PHONE OPTIONS (Compact chips + Photos + Multi-Phone Lot â€” ZERO prices!) */}
          {currentStep === 3 && selectedModel && (
            <section key="step-3" className={slideClass}>
              <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 lg:gap-8">
                <div className="min-w-0 space-y-3.5 lg:col-span-8">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      aria-label="Back to model"
                      className="btn-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#2095D3]"
                    >
                      <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                    </button>
                    <div className="min-w-0">
                      <h1 className="truncate font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#0F172A] sm:text-2xl">
                        {t('sell.optionsTitle')}
                      </h1>
                      <p className="truncate text-xs text-[#64748B]">
                        {selectedBrand?.name} Â· {selectedModel.name}
                      </p>
                    </div>
                  </div>

                  {/* Variant / Storage */}
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-bold tracking-[0.04em] text-[#0F172A] uppercase">
                        {t('sell.storageVariant')}
                      </h2>
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-[#64748B]">Qty</span>
                        <button
                          type="button"
                          disabled={quantity <= 1}
                          onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-[#CBD5E1] bg-white disabled:opacity-35"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-5 text-center font-mono font-bold">{quantity}</span>
                        <button
                          type="button"
                          disabled={quantity >= MAX_PHONES_PER_ORDER}
                          onClick={() => setQuantity((q) => Math.min(MAX_PHONES_PER_ORDER, q + 1))}
                          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-[#CBD5E1] bg-white disabled:opacity-35"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {modelVariants.map((variant) => {
                        const active = activeVariant?.id === variant.id;
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            onClick={() => {
                              setSelectedVariantId(variant.id);
                              setSelectedStorage(variant.capacity);
                            }}
                            className={`btn-press flex h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-xs font-bold transition-colors ${
                              active
                                ? 'border-[#2095D3] bg-[#2095D3] text-white'
                                : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#2095D3]'
                            }`}
                          >
                            {active && <Check className="h-3.5 w-3.5" />}
                            <span dir="ltr">{variant.capacity}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Compact Pill Chips for Phone Type & Phone Style */}
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    {availableTypes.length > 0 && (
                      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                        <h2 className="text-xs font-bold tracking-[0.04em] text-[#0F172A] uppercase">
                          {t('sell.phoneType')}
                        </h2>
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {availableTypes.map((type) => {
                            const active = activePhoneType?.id === type.id;
                            return (
                              <button
                                key={type.id}
                                type="button"
                                onClick={() => setSelectedPhoneTypeId(type.id)}
                                className={`btn-press cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                                  active
                                    ? 'border-[#2095D3] bg-[#F0F8FD] text-[#0B6499] ring-1 ring-[#2095D3]'
                                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#2095D3]'
                                }`}
                              >
                                {type.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {availableStyles.length > 0 && (
                      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                        <h2 className="text-xs font-bold tracking-[0.04em] text-[#0F172A] uppercase">
                          {t('sell.phoneStyle')}
                        </h2>
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {availableStyles.map((style) => {
                            const active = activePhoneStyle?.id === style.id;
                            return (
                              <button
                                key={style.id}
                                type="button"
                                onClick={() => setSelectedPhoneStyleId(style.id)}
                                className={`btn-press cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                                  active
                                    ? 'border-[#2095D3] bg-[#F0F8FD] text-[#0B6499] ring-1 ring-[#2095D3]'
                                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#2095D3]'
                                }`}
                              >
                                {style.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Condition (ZERO prices!) */}
                  {availableConditions.length > 0 && (
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                      <h2 className="text-xs font-bold tracking-[0.04em] text-[#0F172A] uppercase">
                        {t('sell.condition')}
                      </h2>
                      <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {availableConditions.map((tier) => {
                          const active = activeCondition?.id === tier.id;
                          return (
                            <button
                              key={tier.id}
                              type="button"
                              onClick={() => setSelectedConditionId(tier.id)}
                              className={`card-lift w-full cursor-pointer rounded-xl border p-3 text-start ${
                                active
                                  ? 'border-[#2095D3] bg-[#EFF8FD] ring-1 ring-[#2095D3]'
                                  : 'border-[#DCE7EE] bg-[#F4F8FB] hover:border-[#2095D3]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="flex items-center gap-2 text-xs font-bold text-[#0D1E2C]">
                                  <span
                                    style={{ backgroundColor: tier.indicatorHex }}
                                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  />
                                  {tier.title}
                                </span>
                                {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#2095D3]" />}
                              </div>
                              <p className="mt-1 text-xs font-medium text-[#567185]">{tier.summary}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Color (optional) */}
                  {selectedModel.colors.length > 0 && (
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                      <h2 className="text-xs font-bold tracking-[0.04em] text-[#0F172A] uppercase">
                        {t('sell.colorOptional')}
                      </h2>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {selectedModel.colors.map((c) => {
                          const active = selectedColor === c.name;
                          return (
                            <button
                              key={c.name}
                              type="button"
                              onClick={() =>
                                setSelectedColor((prev) => (prev === c.name ? '' : c.name))
                              }
                              className={`btn-press inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                                active
                                  ? 'border-[#2095D3] bg-[#F0F8FD] font-semibold text-[#0F172A]'
                                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
                              }`}
                            >
                              <span
                                style={{ backgroundColor: c.hex }}
                                className="h-2.5 w-2.5 rounded-full border border-black/15"
                              />
                              <span>{c.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Optional Device Photos (helps guarantee exact price before pickup!) */}
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-xs font-bold tracking-[0.04em] text-[#0F172A] uppercase">
                          {t('sell.photosTitle')}
                        </h2>
                        <p className="mt-0.5 text-xs font-medium text-[#567185]">{t('sell.photosHint')}</p>
                      </div>
                      {devicePhotos.length < MAX_DEVICE_PHOTOS && (
                        <button
                          type="button"
                          disabled={photoBusy}
                          onClick={() => photoInputRef.current?.click()}
                          className="btn-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] hover:border-[#2095D3]"
                        >
                          <Camera className="h-3.5 w-3.5 text-[#2095D3]" />
                          <span>{photoBusy ? '...' : t('sell.addPhotos')}</span>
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
                    </div>
                    {devicePhotos.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {devicePhotos.map((src, i) => (
                          <div key={i} className="fade-group relative">
                            <img
                              src={src}
                              alt={`Uploaded ${i + 1}`}
                              className="h-16 w-16 rounded-xl border border-[#E2E8F0] object-cover"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setDevicePhotos((prev) => prev.filter((_, idx) => idx !== i))
                              }
                              aria-label="Remove photo"
                              className="absolute -top-1.5 -right-1.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-[#090D16] text-white"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {errors.photos && (
                      <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#991B1B]">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" aria-hidden="true" />
                        <span><strong className="font-bold">Action needed:</strong> {errors.photos}</span>
                      </p>
                    )}
                  </div>

                  {/* Desktop Action Buttons */}
                  <div className="hidden flex-wrap gap-2.5 sm:flex">
                    <button
                      type="button"
                      onClick={() => goToStep(4)}
                      className="btn-press flex h-12.5 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#090D16] px-6 text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(9,13,22,0.28)] hover:bg-[#2095D3]"
                    >
                      <span>{t('sell.continueUnlock')}</span>
                      <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                    </button>
                    <button
                      type="button"
                      onClick={handleAddCurrentToLot}
                      className="btn-press inline-flex h-12.5 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#2095D3] bg-[#F0F8FD] px-5 text-xs font-bold text-[#0B6499] hover:bg-[#2095D3] hover:text-white"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{t('sell.addAnotherPhone')}</span>
                    </button>
                  </div>
                </div>

                {/* Desktop Summary Rail */}
                <aside className="hidden lg:sticky lg:top-32 lg:col-span-4 lg:block">
                  <div className="rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-[0_8px_28px_rgba(15,23,42,0.03)]">
                    <div className="mb-4 flex h-32 items-center justify-center rounded-2xl bg-[#F6F8FB] p-4">
                      <img
                        src={selectedModel.image}
                        alt={selectedModel.name}
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <dl className="divide-y divide-[#F1F5F9] text-sm">
                      <div className="flex justify-between py-2">
                        <dt className="text-[#64748B]">Brand</dt>
                        <dd className="font-semibold text-[#0F172A]">{selectedBrand?.name}</dd>
                      </div>
                      <div className="flex justify-between py-2">
                        <dt className="text-[#64748B]">Model</dt>
                        <dd className="font-semibold text-[#0F172A]">{selectedModel.name}</dd>
                      </div>
                      <div className="flex justify-between py-2">
                        <dt className="text-[#64748B]">Variant</dt>
                        <dd className="font-semibold text-[#0F172A]" dir="ltr">
                          {activeVariant?.capacity ?? 'â€”'} Ã— {quantity}
                        </dd>
                      </div>
                      {activePhoneType && (
                        <div className="flex justify-between gap-2 py-2">
                          <dt className="text-[#64748B]">Type</dt>
                          <dd className="text-end font-semibold text-[#0F172A]">{activePhoneType.name}</dd>
                        </div>
                      )}
                      {activePhoneStyle && (
                        <div className="flex justify-between gap-2 py-2">
                          <dt className="text-[#64748B]">Style</dt>
                          <dd className="text-end font-semibold text-[#0F172A]">{activePhoneStyle.name}</dd>
                        </div>
                      )}
                      {activeCondition && (
                        <div className="flex justify-between py-2">
                          <dt className="text-[#64748B]">Condition</dt>
                          <dd className="font-semibold text-[#0F172A]">{activeCondition.title}</dd>
                        </div>
                      )}
                    </dl>
                  </div>
                </aside>
              </div>

              {/* Mobile Sticky Bottom CTA Bar ONLY on Step 3 */}
              <div className="no-print fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-[#E2E8F0] bg-white/95 px-3 pt-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:hidden">
                <button
                  type="button"
                  onClick={handleAddCurrentToLot}
                  aria-label={t('sell.addAnotherPhone')}
                  className="flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-full border border-[#2095D3] bg-[#F0F8FD] px-3.5 text-xs font-bold text-[#0B6499]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add</span>
                </button>
                <button
                  type="button"
                  onClick={() => goToStep(4)}
                  className="btn-press flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#090D16] px-4 text-xs font-bold text-white"
                >
                  <span>{t('sell.continueUnlock')}</span>
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </button>
              </div>
            </section>
          )}

          {/* STEP 4: CONFIRM CONTACT DETAILS BEFORE SHOWING PRICES */}
          {currentStep === 4 && (
            <section key="step-4" className={`${slideClass} mx-auto max-w-xl`}>
              <div className="mb-4 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => goToStep(isCustomDevice ? 1 : selectedModel ? 3 : 1)}
                  aria-label="Back"
                  className="btn-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#2095D3]"
                >
                  <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                </button>
                <div>
                  <h1 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#0F172A] sm:text-2xl">
                    {t('sell.contactTitle')}
                  </h1>
                  <p className="text-xs text-[#64748B]">{t('sell.contactSubtitle')}</p>
                </div>
              </div>

              {/* Selected Phones Summary (NO prices shown!) */}
              <div className="mb-4 space-y-2 rounded-2xl border border-[#E2E8F0] bg-white p-4">
                {selectedModel && (
                  <div className="flex items-center gap-3">
                    <img
                      src={selectedModel.image}
                      alt={selectedModel.name}
                      className="h-11 w-11 shrink-0 rounded-xl bg-[#F8FAFC] object-contain p-1"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#0F172A]">
                        {quantity > 1 ? `${quantity}Ã— ` : ''}
                        {selectedBrand?.name} {selectedModel.name}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {[activeVariant?.capacity, activePhoneType?.name, activePhoneStyle?.name, activeCondition?.title]
                          .filter(Boolean)
                          .join(' Â· ')}
                      </p>
                    </div>
                  </div>
                )}
                {lotItems.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2 text-xs"
                  >
                    <span className="font-semibold text-[#0F172A]">
                      {it.quantity}Ã— {it.modelName} ({it.storage})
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
                className="space-y-4 rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.03)] sm:p-6"
              >
                {isCustomDevice && (
                  <div>
                    <label
                      htmlFor="custom-device-input"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Phone brand, model &amp; storage
                    </label>
                    <input
                      id="custom-device-input"
                      type="text"
                      value={customDeviceName}
                      onChange={(e) => setCustomDeviceName(e.target.value)}
                      placeholder="e.g. Honor Magic7 Pro 512 GB"
                      className="mt-1.5 h-11.5 w-full rounded-xl border border-[#CBD5E1] px-3.5 text-base sm:text-sm"
                    />
                    {errors.customDeviceName && (
                      <p className="mt-1 text-xs text-[#DC2626]">{errors.customDeviceName}</p>
                    )}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="inquiry-contact-name"
                    className="block text-xs font-semibold text-[#0F172A]"
                  >
                    {t('auth.fullNameLabel')}
                  </label>
                  <div className="relative mt-1.5">
                    <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8] rtl:right-3.5 rtl:left-auto" />
                    <input
                      id="inquiry-contact-name"
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => {
                        setContactName(e.target.value);
                        if (errors.contactName) setErrors((p) => ({ ...p, contactName: '' }));
                      }}
                      className="h-12 w-full rounded-xl border border-[#CBD5E1] bg-white px-10 text-base text-[#0F172A] focus:border-[#2095D3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3] sm:text-sm"
                    />
                  </div>
                  {errors.contactName && (
                    <p className="mt-1 text-xs font-medium text-[#DC2626]">{errors.contactName}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="inquiry-contact-phone"
                    className="block text-xs font-semibold text-[#0F172A]"
                  >
                    {t('sell.contactPhoneLabel')}
                  </label>
                  <div
                    dir="ltr"
                    className={`mt-1.5 flex h-12 items-center rounded-xl border bg-white px-3.5 transition-colors ${
                      errors.contactPhone
                        ? 'border-[#DC2626] ring-2 ring-[#DC2626]/15'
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
                        setContactPhoneLocal(sanitizeWhatsAppInput(e.target.value));
                        if (errors.contactPhone) setErrors((p) => ({ ...p, contactPhone: '' }));
                      }}
                      placeholder={t('auth.whatsappPlaceholder')}
                      className="w-full min-w-0 rounded-md bg-transparent px-3 py-1 font-mono text-base font-semibold text-[#0D1E2C] placeholder:font-medium placeholder:text-[#7E97AA] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2095D3] sm:text-sm"
                    />
                  </div>
                  {errors.contactPhone && (
                    <p role="alert" className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#991B1B]">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" aria-hidden="true" />
                      <span><strong className="font-bold">Required:</strong> {errors.contactPhone}</span>
                    </p>
                  )}
                </div>

                {errors.submit && (
                  <p role="alert" className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
                    <span><strong className="font-bold">Action needed:</strong> {errors.submit}</span>
                  </p>
                )}

                <p className="rounded-xl bg-[#F4F8FB] px-3.5 py-2.5 text-xs leading-relaxed font-medium text-[#567185]">
                  {t('sell.contactNote')}
                </p>

                <button
                  type="submit"
                  className="btn-press shadow-ds-btn-brand flex h-12.5 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#2095D3] px-6 text-sm font-bold text-white hover:bg-[#187BB2]"
                >
                  <span>{t('sell.confirmViewPrice')}</span>
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </button>
              </form>
            </section>
          )}

          {/* STEP 5: APPLICABLE PRICE (Buyback-aligned Bonus vs Updated Rate + Multi-Phone Lot) */}
          {currentStep === 5 && activeInquiry && (
            <section key="step-5" className={`${slideClass} mx-auto max-w-2xl`}>
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => goToStep(4)}
                    aria-label="Back to contact"
                    className="btn-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#2095D3]"
                  >
                    <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                  </button>
                  <h1 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#0F172A] sm:text-2xl">
                    {t('sell.priceTitle')}
                  </h1>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BCE3D4] bg-[#F2FBF7] px-3 py-1 font-mono text-xs font-semibold text-[#047857]" dir="ltr">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {activeInquiry.referenceCode}
                </span>
              </div>

              <div className="overflow-hidden rounded-3xl bg-[#090D16] p-6 text-white shadow-[0_16px_40px_rgba(9,13,22,0.16)] sm:p-7">
                <div className="flex items-center gap-4">
                  {selectedModel && (!activeInquiry.items || activeInquiry.items.length <= 1) && (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5">
                      <img src={selectedModel.image} alt={selectedModel.name} className="h-full w-full object-contain" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-['Plus_Jakarta_Sans'] text-lg font-extrabold text-white">
                        {activeInquiry.items && activeInquiry.items.length > 1
                          ? `${activeInquiry.items.length} phone models (${activeInquiry.valuation.quantity} units)`
                          : activeInquiry.modelName}
                      </p>
                      {activeInquiry.valuation.hasSpecialOffer &&
                        (!activeInquiry.items || activeInquiry.items.length <= 1) && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              activeOfferDir === 'bonus'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {activeOfferDir === 'bonus' ? (
                              <>
                                <Sparkles className="h-3 w-3" />
                                {activeInquiry.valuation.offerLabel ||
                                  t('sell.bonusBadge', {
                                    amount: formatAed(activeInquiry.valuation.bonusAed ?? 0),
                                  })}
                              </>
                            ) : (
                              <>
                                <Tag className="h-3 w-3" />
                                {activeInquiry.valuation.offerLabel || t('sell.updatedRateBadge')}
                              </>
                            )}
                          </span>
                        )}
                    </div>
                    {(!activeInquiry.items || activeInquiry.items.length <= 1) && (
                      <p className="mt-0.5 text-xs text-slate-300">
                        {[
                          activeInquiry.storage !== 'Custom' ? activeInquiry.storage : '',
                          activeInquiry.phoneTypeName,
                          activeInquiry.phoneStyleName,
                          activeInquiry.conditionTitle,
                        ]
                          .filter(Boolean)
                          .join(' Â· ')}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-6 border-t border-white/10 pt-5">
                  {activeInquiry.valuation.hasSpecialOffer &&
                    !activeInquiry.valuation.isAgentQuote &&
                    (!activeInquiry.items || activeInquiry.items.length <= 1) && (
                      <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-slate-400">{t('sell.regularPrice')}</span>
                        <span className="font-mono text-slate-400 line-through" dir="ltr">
                          {formatAed(activeInquiry.valuation.regularUnitPriceAed)}
                        </span>
                      </div>
                    )}

                  <p className="text-xs text-slate-400">
                    {activeInquiry.items && activeInquiry.items.length > 1
                      ? t('sell.totalPayout')
                      : t('sell.applicablePrice')}
                  </p>
                  <p className="mt-1 font-['Plus_Jakarta_Sans'] text-4xl font-extrabold tracking-[-0.03em] text-white tabular-nums" dir="ltr">
                    {activeInquiry.valuation.isAgentQuote ? (
                      <span className="text-2xl text-[#5CC2F8]">
                        Our team will reply with your price
                      </span>
                    ) : (
                      <AnimatedAed amount={activeInquiry.valuation.finalEstimateAed} />
                    )}
                  </p>

                  {!activeInquiry.valuation.isAgentQuote &&
                    (!activeInquiry.items || activeInquiry.items.length <= 1) && (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/[0.06] px-4 py-3">
                        <span className="text-xs text-slate-300" dir="ltr">
                          Quantity ({formatAed(activeInquiry.valuation.unitEstimateAed)} / phone)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={quantity <= 1}
                            onClick={() => handleQuantityChange(-1)}
                            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-35"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-6 text-center font-mono text-sm font-bold text-white">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            disabled={quantity >= MAX_PHONES_PER_ORDER}
                            onClick={() => handleQuantityChange(1)}
                            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-35"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                </div>

                {activeInquiry.valuation.lineItems.length > 0 && (
                  <dl className="mt-5 divide-y divide-white/10 border-t border-white/10 pt-3 text-xs">
                    {activeInquiry.valuation.lineItems.map((line) => (
                      <div key={line.id} className="flex items-center justify-between gap-3 py-2">
                        <dt className="text-slate-300">{line.label}</dt>
                        <dd
                          dir="ltr"
                          className={`font-mono font-semibold tabular-nums ${
                            line.kind === 'offer'
                              ? 'text-emerald-300'
                              : line.kind === 'deduction' || line.amountAed < 0
                                ? 'text-amber-300'
                                : 'text-white'
                          }`}
                        >
                          {line.amountAed < 0
                            ? `-${formatAed(Math.abs(line.amountAed))}`
                            : line.kind === 'offer' || (line.kind === 'adjustment' && line.amountAed > 0)
                              ? `+${formatAed(line.amountAed)}`
                              : formatAed(line.amountAed)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => goToStep(6)}
                  className="btn-press flex h-12.5 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#2095D3] px-6 text-sm font-bold text-white shadow-[0_10px_22px_-8px_rgba(32,149,211,0.4)] hover:bg-[#187BB2]"
                >
                  <span>{t('sell.continueCollection')}</span>
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={handleAddCurrentToLot}
                  className="btn-press inline-flex h-12.5 cursor-pointer items-center justify-center rounded-full border border-[#CBD5E1] bg-white px-5 text-xs font-semibold text-[#0F172A] hover:border-[#2095D3]"
                >
                  {t('sell.addAnotherToInquiry')}
                </button>
              </div>
            </section>
          )}

          {/* STEP 6: FINAL COLLECTION DETAILS (Shop No., Dubai, Address, Google Maps Pin â€” ZERO IMEI!) */}
          {currentStep === 6 && activeInquiry && (
            <section key="step-6" className={slideClass}>
              <div className="mb-4 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => goToStep(5)}
                  aria-label="Back to price"
                  className="btn-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#2095D3]"
                >
                  <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                </button>
                <div>
                  <h1 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#0F172A] sm:text-2xl">
                    {t('sell.collectionTitle')}
                  </h1>
                  <p className="text-xs text-[#64748B]">{t('sell.collectionSubtitle')}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
                <aside className="space-y-3 lg:col-span-5">
                  <div className="rounded-3xl bg-[#090D16] p-5 text-white shadow-[0_14px_34px_rgba(9,13,22,0.14)]">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                      <span className="font-mono font-semibold text-[#5CC2F8]" dir="ltr">
                        {activeInquiry.referenceCode}
                      </span>
                      <span>{activeInquiry.valuation.quantity} unit{activeInquiry.valuation.quantity > 1 ? 's' : ''}</span>
                    </div>
                    <p className="mt-2 font-['Plus_Jakarta_Sans'] text-base font-bold text-white">
                      {activeInquiry.items && activeInquiry.items.length > 1
                        ? `${activeInquiry.items.length} phone models`
                        : activeInquiry.modelName}
                    </p>
                    <div className="mt-4 border-t border-white/10 pt-3">
                      <p className="text-xs text-slate-400">{t('sell.totalPayout')}</p>
                      <p className="mt-0.5 font-['Plus_Jakarta_Sans'] text-2xl font-extrabold tabular-nums" dir="ltr">
                        {activeInquiry.valuation.isAgentQuote
                          ? 'Agent Review'
                          : formatAed(activeInquiry.valuation.finalEstimateAed)}
                      </p>
                    </div>
                    <div className="mt-4 border-t border-white/10 pt-3 text-xs text-slate-300">
                      <p className="font-semibold text-white">{activeInquiry.contactName}</p>
                      <p className="font-mono" dir="ltr">
                        {formatUaeMobile(activeInquiry.contactPhone)}
                      </p>
                    </div>
                  </div>
                </aside>

                <form
                  onSubmit={handleCollectionSubmit}
                  noValidate
                  className="space-y-4 rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.03)] sm:p-6 lg:col-span-7"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="collection-shop-number" className="block text-xs font-semibold text-[#0F172A]">
                        {t('sell.shopNumber')}
                      </label>
                      <div className="relative mt-1.5">
                        <Store className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8] rtl:right-3.5 rtl:left-auto" />
                        <input
                          id="collection-shop-number"
                          type="text"
                          required
                          value={shopNumber}
                          onChange={(e) => {
                            setShopNumber(e.target.value);
                            if (errors.shopNumber) setErrors((p) => ({ ...p, shopNumber: '' }));
                          }}
                          placeholder="e.g. Shop 14 / Unit 208"
                          className="h-11.5 w-full rounded-xl border border-[#CBD5E1] bg-white px-10 text-base sm:text-sm"
                        />
                      </div>
                      {errors.shopNumber && <p className="mt-1 text-xs text-[#DC2626]">{errors.shopNumber}</p>}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0F172A]">{t('sell.city')}</label>
                      <div className="mt-1.5 flex h-11.5 items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm font-semibold text-[#0F172A]">
                        <MapPin className="h-4 w-4 text-[#2095D3]" />
                        <span>Dubai, UAE</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="collection-dubai-area" className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                      {t('sell.dubaiArea')}
                    </label>
                    <DubaiAreaSelect id="collection-dubai-area" value={area} onChange={setArea} />
                  </div>

                  <div>
                    <label htmlFor="collection-address" className="block text-xs font-semibold text-[#0F172A]">
                      {t('sell.collectionAddress')}
                    </label>
                    <textarea
                      id="collection-address"
                      rows={2}
                      required
                      value={collectionAddress}
                      onChange={(e) => {
                        setCollectionAddress(e.target.value);
                        if (errors.collectionAddress) setErrors((p) => ({ ...p, collectionAddress: '' }));
                      }}
                      placeholder="Building / market name, floor, street..."
                      className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base sm:text-sm"
                    />
                    {errors.collectionAddress && (
                      <p className="mt-1 text-xs text-[#DC2626]">{errors.collectionAddress}</p>
                    )}
                  </div>

                  {/* Google Maps Pin / Share Current Location */}
                  <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="collection-maps-url" className="text-xs font-semibold text-[#0F172A]">
                        {t('sell.mapsPin')}
                      </label>
                      <button
                        type="button"
                        disabled={locating}
                        onClick={handleUseCurrentLocation}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[#2095D3] bg-white px-3 text-xs font-semibold text-[#0B6499] hover:bg-[#F0F8FD] disabled:opacity-50"
                      >
                        <LocateFixed className="h-3.5 w-3.5" />
                        <span>{locating ? t('sell.locating') : t('sell.useCurrentLocation')}</span>
                      </button>
                    </div>
                    <input
                      id="collection-maps-url"
                      type="url"
                      dir="ltr"
                      value={mapsUrl}
                      onChange={(e) => {
                        setMapsUrl(e.target.value);
                        setCoordinates(undefined);
                      }}
                      placeholder="https://maps.google.com/..."
                      className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 font-mono text-xs"
                    />
                    {mapsUrl && (
                      <div className="flex items-center justify-between text-xs text-[#047857]">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t('sell.locationAttached')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setMapsUrl('');
                            setCoordinates(undefined);
                          }}
                          className="cursor-pointer text-[#64748B] hover:text-[#DC2626]"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                    {locationError && <p className="text-xs text-[#B91C1C]">{locationError}</p>}
                  </div>

                  <div>
                    <label htmlFor="collection-landmark" className="block text-xs font-semibold text-[#0F172A]">
                      {t('sell.landmark')}
                    </label>
                    <input
                      id="collection-landmark"
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#CBD5E1] px-3.5 text-base sm:text-sm"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-[#0F172A]">
                      {t('sell.preferredSlot')}
                    </span>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {availableSlots.map((slot) => {
                        const active = pickupDate === slot.dateKey && pickupWindow === slot.window;
                        return (
                          <button
                            key={`${slot.dateKey}-${slot.window}`}
                            type="button"
                            onClick={() => {
                              setPickupDate(slot.dateKey);
                              setPickupWindow(slot.window);
                            }}
                            className={`btn-press cursor-pointer rounded-xl border px-2 py-2.5 text-center ${
                              active
                                ? 'border-[#2095D3] bg-[#F0F8FD] ring-1 ring-[#2095D3]'
                                : 'border-[#E2E8F0] bg-white hover:border-[#2095D3]'
                            }`}
                          >
                            <span className="block text-xs font-bold text-[#0F172A]">
                              {slot.dayLabel}
                            </span>
                            <span className="mt-0.5 block font-mono text-[10.5px] text-[#64748B]" dir="ltr">
                              {slot.hours}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                      {t('sell.payoutMethod')}
                    </span>
                    <PayoutMethodPicker
                      value={payout}
                      onChange={(next) => {
                        setPayout(next);
                        if (errors.payout) setErrors((p) => ({ ...p, payout: '' }));
                      }}
                      error={errors.payout}
                      idPrefix="collection-payout"
                    />
                  </div>

                  <div>
                    <label htmlFor="collection-notes" className="block text-xs font-semibold text-[#0F172A]">
                      {t('sell.additionalNotes')}
                    </label>
                    <input
                      id="collection-notes"
                      type="text"
                      value={collectionNotes}
                      onChange={(e) => setCollectionNotes(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#CBD5E1] px-3.5 text-base sm:text-sm"
                    />
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs text-[#475569]">
                    <input
                      type="checkbox"
                      checked={saveAsDefaultAddress}
                      onChange={(e) => setSaveAsDefaultAddress(e.target.checked)}
                      className="h-4 w-4 cursor-pointer rounded accent-[#2095D3]"
                    />
                    <span>{t('sell.saveDefaultAddress')}</span>
                  </label>

                  {errors.submit && (
                    <p role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#B91C1C]">
                      {errors.submit}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="btn-press flex h-12.5 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#2095D3] px-6 text-sm font-bold text-white shadow-[0_8px_20px_rgba(32,149,211,0.26)] hover:bg-[#187BB2]"
                  >
                    <span>{t('sell.submitCollection')}</span>
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                  </button>
                </form>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
};

export const SellPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { user } = useAuth();
  return (
    <SellPageFlow
      key={`${searchParams.toString()}-${location.key}-${user?.id ?? 'guest'}`}
      searchParams={searchParams}
    />
  );
};

export default SellPage;
