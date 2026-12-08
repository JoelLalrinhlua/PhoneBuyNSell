import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  MapPin,
  Minus,
  Pause,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Search,
  User,
  X,
} from 'lucide-react';
import {
  BRANDS,
  CONDITION_TIERS,
  DEFAULT_B2B_ACCOUNT,
  INSPECTION_VIDEO_CONFIG,
  PHONE_MODELS,
  UAE_EMIRATES,
} from '../data/catalog';
import { BrandLogo } from '../components/BrandLogo';
import { AnimatedAed } from '../components/MotionPrimitives';
import { calculateValuation, formatAed } from '../lib/valuationEngine';
import { saveSellSubmission } from '../services/submissionService';
import type {
  BrandId,
  ConditionId,
  PickupSlot,
  SellSubmissionRecord,
  StorageCapacity,
  UAEEmirate,
} from '../types/buyback';

/**
 * Simple 6-Step Phone Evaluation Flow:
 *  Step 1: Brand
 *  Step 2: Model
 *  Step 3: Storage
 *  Step 4: Condition (4 simple tiers)
 *  Step 5: Video (Quick Inspection)
 *  Step 6: Evaluation (Offer & Pickup Confirm)
 */
type StepNumber = 1 | 2 | 3 | 4 | 5 | 6;

const STEPS: { step: StepNumber; label: string }[] = [
  { step: 1, label: 'Brand' },
  { step: 2, label: 'Phone' },
  { step: 3, label: 'Storage' },
  { step: 4, label: 'Condition' },
  { step: 5, label: 'Video' },
  { step: 6, label: 'Offer' },
];

const DRAFT_STORAGE_KEY = 'arsouq_sell_draft_v4';
const RESUME_DRAFT_FLAG_KEY = 'arsouq_resume_draft';
const AUTO_ADVANCE_MS = 210;

const VIDEO_CHAPTER_LABELS = ['Screen', 'Battery', 'Features'] as const;

interface SellDraftState {
  step: StepNumber;
  brandId: BrandId | 'other' | null;
  modelId: string | null;
  customDeviceName: string;
  storage: StorageCapacity | null;
  colorName: string;
  condition: ConditionId | null;
  quantity: number;
  imeiOrBatchRef: string;
  deviceSpecRegion: 'UAE TDRA' | 'International';
  emirate: UAEEmirate;
  pickupSlot: PickupSlot;
  notes: string;
}

function readSavedDraft(): SellDraftState | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SellDraftState>;
    if (!parsed || typeof parsed.step !== 'number' || parsed.step < 1 || parsed.step > 6) {
      return null;
    }
    const validEmirate = UAE_EMIRATES.includes(parsed.emirate as UAEEmirate)
      ? (parsed.emirate as UAEEmirate)
      : 'Dubai';
    return {
      step: parsed.step as StepNumber,
      brandId: parsed.brandId ?? null,
      modelId: parsed.modelId ?? null,
      customDeviceName: parsed.customDeviceName ?? '',
      storage: parsed.storage ?? null,
      colorName: parsed.colorName ?? '',
      condition: parsed.condition ?? null,
      quantity: typeof parsed.quantity === 'number' && parsed.quantity >= 1 ? parsed.quantity : 1,
      imeiOrBatchRef: parsed.imeiOrBatchRef ?? '',
      deviceSpecRegion:
        parsed.deviceSpecRegion === 'International' ? 'International' : 'UAE TDRA',
      emirate: validEmirate,
      pickupSlot: parsed.pickupSlot ?? 'tomorrow-morning',
      notes: parsed.notes ?? '',
    };
  } catch {
    return null;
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

  const handleJumpChapter = (idx: number) => {
    onSelectChapter(idx);
    setPreviewProgress(idx === 0 ? 10 : idx === 1 ? 42 : 76);
  };

  const activeCheckpoint =
    INSPECTION_VIDEO_CONFIG.checkpoints[activeChapterIndex] ??
    INSPECTION_VIDEO_CONFIG.checkpoints[0];

  if (hasRealVideo) {
    return (
      <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#090D16] shadow-[0_12px_30px_rgba(15,23,42,0.08)] sm:rounded-3xl">
        <video
          src={INSPECTION_VIDEO_CONFIG.src}
          poster={INSPECTION_VIDEO_CONFIG.poster}
          controls
          autoPlay
          muted
          playsInline
          className="aspect-video max-h-[240px] w-full bg-[#090D16] object-cover sm:max-h-[340px]"
        >
          Your browser does not support embedded inspection videos.
        </video>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#090D16] text-white shadow-[0_12px_30px_rgba(15,23,42,0.08)] sm:rounded-3xl">
        <div className="relative aspect-video max-h-[235px] w-full overflow-hidden sm:max-h-[330px]">
          <img
            src={INSPECTION_VIDEO_CONFIG.poster}
            alt="Phone inspection video"
            width={960}
            height={540}
            className="h-full w-full object-cover opacity-30"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#090D16] via-[#090D16]/55 to-[#090D16]/30" />

          {/* Duration Pill */}
          <div className="absolute top-3 right-3">
            <span className="rounded-full bg-black/45 px-2.5 py-1 font-mono text-[10.5px] font-medium text-slate-200 backdrop-blur-md">
              {INSPECTION_VIDEO_CONFIG.durationLabel}
            </span>
          </div>

          {/* Center Play / Pause + Short Caption */}
          <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
            <button
              type="button"
              onClick={() => setIsPlayingPreview((p) => !p)}
              aria-label={isPlayingPreview ? 'Pause inspection video' : 'Play inspection video'}
              className="btn-press flex h-13 w-13 cursor-pointer items-center justify-center rounded-full bg-[#2095D3] text-white shadow-[0_10px_28px_rgba(32,149,211,0.45)] hover:bg-[#187BB2] sm:h-15 sm:w-15"
            >
              {isPlayingPreview ? (
                <Pause className="h-5 w-5 fill-current sm:h-6 sm:w-6" />
              ) : (
                <Play className="ml-0.5 h-5 w-5 fill-current sm:h-6 sm:w-6" />
              )}
            </button>

            <p className="mt-3 font-['Plus_Jakarta_Sans'] text-base font-bold text-white sm:text-lg">
              {activeCheckpoint.title}
            </p>
            <p className="mt-0.5 max-w-xs text-xs text-slate-300 sm:text-sm">
              {activeCheckpoint.detail}
            </p>
          </div>

          {/* Minimal Scrubber */}
          <div className="absolute right-0 bottom-0 left-0 px-4 pb-3">
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
              <div
                style={{ width: `${previewProgress}%` }}
                className="h-full rounded-full bg-[#2095D3] transition-all duration-250 ease-out"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Compact 3-Pill Chapter Switcher */}
      <div className="grid grid-cols-3 gap-2">
        {INSPECTION_VIDEO_CONFIG.checkpoints.map((cp, idx) => {
          const isCurrent = activeChapterIndex === idx;
          return (
            <button
              key={cp.step}
              type="button"
              onClick={() => handleJumpChapter(idx)}
              className={`btn-press flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                isCurrent
                  ? 'border-[#2095D3] bg-[#F0F8FD] text-[#0F172A]'
                  : 'border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#2095D3]'
              }`}
            >
              <span
                className={`font-mono text-[10px] font-bold ${
                  isCurrent ? 'text-[#2095D3]' : 'text-[#94A3B8]'
                }`}
              >
                {cp.step}
              </span>
              <span>{VIDEO_CHAPTER_LABELS[idx] ?? cp.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface LocationDropdownProps {
  value: UAEEmirate;
  onChange: (city: UAEEmirate) => void;
}

const LocationDropdown: React.FC<LocationDropdownProps> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`btn-press flex h-11.5 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border bg-white px-3.5 text-left transition-all duration-200 ${
          open
            ? 'border-[#2095D3] ring-2 ring-[#2095D3]/20'
            : 'border-[#CBD5E1] hover:border-[#2095D3]'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <MapPin className="h-4 w-4 shrink-0 text-[#2095D3]" />
          <span className="truncate text-sm font-semibold text-[#0F172A]">{value}</span>
        </span>
        <ChevronDown
          className={`h-4.5 w-4.5 shrink-0 text-[#64748B] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            open ? 'rotate-180 text-[#2095D3]' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="UAE location"
          className="dropdown-enter absolute right-0 left-0 z-30 mt-2 max-h-60 overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-[0_18px_40px_-12px_rgba(15,23,42,0.18)]"
        >
          {UAE_EMIRATES.map((city) => {
            const active = value === city;
            return (
              <button
                key={city}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(city);
                  setOpen(false);
                }}
                className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition-colors duration-150 ${
                  active
                    ? 'bg-[#F0F8FD] font-bold text-[#0F172A]'
                    : 'font-medium text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                <span>{city}</span>
                {active && <Check className="check-pop h-4 w-4 shrink-0 text-[#2095D3]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface SellFlowProps {
  searchParams: URLSearchParams;
}

const SellPageFlow: React.FC<SellFlowProps> = ({ searchParams }) => {
  const advanceTimerRef = useRef<number | null>(null);

  const initialSetup = useMemo((): SellDraftState => {
    const brandParam = searchParams.get('brand') as BrandId | null;
    const modelParam = searchParams.get('model');

    const validBrand = BRANDS.find((b) => b.id === brandParam) ?? null;
    const validModel = modelParam
      ? (PHONE_MODELS.find((m) => m.id === modelParam) ?? null)
      : null;

    if (validModel) {
      return {
        step: 3,
        brandId: validModel.brandId,
        modelId: validModel.id,
        customDeviceName: '',
        storage: validModel.storageOptions[0].capacity,
        colorName: '',
        condition: null,
        quantity: 1,
        imeiOrBatchRef: '',
        deviceSpecRegion: 'UAE TDRA',
        emirate: 'Dubai',
        pickupSlot: 'tomorrow-morning',
        notes: '',
      };
    }

    if (validBrand) {
      return {
        step: 2,
        brandId: validBrand.id,
        modelId: null,
        customDeviceName: '',
        storage: null,
        colorName: '',
        condition: null,
        quantity: 1,
        imeiOrBatchRef: '',
        deviceSpecRegion: 'UAE TDRA',
        emirate: 'Dubai',
        pickupSlot: 'tomorrow-morning',
        notes: '',
      };
    }

    let shouldResumeDraft = false;
    try {
      shouldResumeDraft = sessionStorage.getItem(RESUME_DRAFT_FLAG_KEY) === '1';
      sessionStorage.removeItem(RESUME_DRAFT_FLAG_KEY);
    } catch {
      shouldResumeDraft = false;
    }

    if (shouldResumeDraft) {
      const saved = readSavedDraft();
      if (saved) return saved;
    } else {
      try {
        sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // Ignore
      }
    }

    return {
      step: 1,
      brandId: null,
      modelId: null,
      customDeviceName: '',
      storage: null,
      colorName: '',
      condition: null,
      quantity: 1,
      imeiOrBatchRef: '',
      deviceSpecRegion: 'UAE TDRA',
      emirate: 'Dubai',
      pickupSlot: 'tomorrow-morning',
      notes: '',
    };
  }, [searchParams]);

  const [currentStep, setCurrentStep] = useState<StepNumber>(initialSetup.step);
  const [transitionDir, setTransitionDir] = useState<'forward' | 'backward'>('forward');

  const [selectedBrandId, setSelectedBrandId] = useState<BrandId | 'other' | null>(
    initialSetup.brandId
  );
  const [selectedModelId, setSelectedModelId] = useState<string | null>(initialSetup.modelId);
  const [customDeviceName, setCustomDeviceName] = useState(initialSetup.customDeviceName);
  const [selectedStorage, setSelectedStorage] = useState<StorageCapacity | null>(
    initialSetup.storage
  );
  const [selectedColor, setSelectedColor] = useState<string>(initialSetup.colorName);
  const [selectedCondition, setSelectedCondition] = useState<ConditionId | null>(
    initialSetup.condition
  );
  const [expandedCondition, setExpandedCondition] = useState<ConditionId | null>(
    initialSetup.condition
  );

  const [modelQuery, setModelQuery] = useState('');
  const [seriesFilter, setSeriesFilter] = useState<string>('all');
  const [activeVideoChapter, setActiveVideoChapter] = useState<number>(0);

  const [quantity, setQuantity] = useState<number>(initialSetup.quantity);
  const [imeiOrBatchRef, setImeiOrBatchRef] = useState(initialSetup.imeiOrBatchRef);
  const [deviceSpecRegion, setDeviceSpecRegion] = useState<'UAE TDRA' | 'International'>(
    initialSetup.deviceSpecRegion
  );
  const [emirate, setEmirate] = useState<UAEEmirate>(initialSetup.emirate);
  const [pickupSlot, setPickupSlot] = useState<PickupSlot>(initialSetup.pickupSlot);
  const [notes, setNotes] = useState(initialSetup.notes);
  const [showMoreOptions, setShowMoreOptions] = useState(
    Boolean(initialSetup.notes) || initialSetup.quantity > 1
  );
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submittedRecord, setSubmittedRecord] = useState<SellSubmissionRecord | null>(null);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    };
  }, []);

  const scheduleAutoAdvance = (fn: () => void) => {
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = window.setTimeout(() => {
      setTransitionDir('forward');
      fn();
    }, AUTO_ADVANCE_MS);
  };

  const navigateToStep = (target: StepNumber) => {
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    setTransitionDir(target >= currentStep ? 'forward' : 'backward');
    setCurrentStep(target);
  };

  useEffect(() => {
    if (window.scrollY > 12) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [currentStep]);

  useEffect(() => {
    if (submittedRecord) return;
    try {
      const draft: SellDraftState = {
        step: currentStep,
        brandId: selectedBrandId,
        modelId: selectedModelId,
        customDeviceName,
        storage: selectedStorage,
        colorName: selectedColor,
        condition: selectedCondition,
        quantity,
        imeiOrBatchRef,
        deviceSpecRegion,
        emirate,
        pickupSlot,
        notes,
      };
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage quota issues
    }
  }, [
    submittedRecord,
    currentStep,
    selectedBrandId,
    selectedModelId,
    customDeviceName,
    selectedStorage,
    selectedColor,
    selectedCondition,
    quantity,
    imeiOrBatchRef,
    deviceSpecRegion,
    emirate,
    pickupSlot,
    notes,
  ]);

  const isCustomUnlistedDevice =
    selectedBrandId === 'other' || selectedModelId === 'other-device';

  const selectedBrand = useMemo(() => {
    if (!selectedBrandId || selectedBrandId === 'other') return null;
    return BRANDS.find((b) => b.id === selectedBrandId) ?? null;
  }, [selectedBrandId]);

  const selectedModel = useMemo(() => {
    if (!selectedModelId || selectedModelId === 'other-device') return null;
    return PHONE_MODELS.find((m) => m.id === selectedModelId) ?? null;
  }, [selectedModelId]);

  const brandModels = useMemo(() => {
    if (!selectedBrandId || selectedBrandId === 'other') return PHONE_MODELS;
    return PHONE_MODELS.filter((m) => m.brandId === selectedBrandId);
  }, [selectedBrandId]);

  const availableSeries = useMemo(() => {
    return Array.from(new Set(brandModels.map((m) => m.series)));
  }, [brandModels]);

  const filteredModels = useMemo(() => {
    const q = modelQuery.trim().toLowerCase();
    let pool = brandModels;
    if (q) {
      const brandMatches = brandModels.filter(
        (m) =>
          m.name.toLowerCase().includes(q) || m.series.toLowerCase().includes(q)
      );
      pool =
        brandMatches.length > 0
          ? brandMatches
          : PHONE_MODELS.filter(
              (m) =>
                m.name.toLowerCase().includes(q) || m.series.toLowerCase().includes(q)
            );
    } else if (seriesFilter !== 'all') {
      pool = pool.filter((m) => m.series === seriesFilter);
    }
    return pool;
  }, [brandModels, modelQuery, seriesFilter]);

  const activeConditionForCalc: ConditionId = isCustomUnlistedDevice
    ? 'others-agent'
    : (selectedCondition ?? 'zero-scratch');

  const liveValuation = useMemo(() => {
    if (isCustomUnlistedDevice) {
      return calculateValuation(null, null, 'others-agent', quantity);
    }
    if (!selectedModel) return null;
    const activeStorage = selectedStorage ?? selectedModel.storageOptions[0].capacity;
    return calculateValuation(
      selectedModel,
      activeStorage,
      activeConditionForCalc,
      quantity
    );
  }, [isCustomUnlistedDevice, selectedModel, selectedStorage, activeConditionForCalc, quantity]);

  const canNavigateToStep = (target: StepNumber): boolean => {
    if (submittedRecord) return false;
    if (target === 1) return true;
    if (isCustomUnlistedDevice) {
      return target === 5 || target === 6 || (target === 2 && selectedBrandId !== 'other');
    }
    if (target === 2) return Boolean(selectedBrandId);
    if (target === 3) return Boolean(selectedBrandId && selectedModelId);
    if (target === 4) return Boolean(selectedBrandId && selectedModelId && selectedStorage);
    if (target === 5 || target === 6) {
      return Boolean(
        selectedBrandId && selectedModelId && selectedStorage && selectedCondition
      );
    }
    return false;
  };

  const handleSelectBrand = (brandId: BrandId) => {
    if (brandId !== selectedBrandId) {
      setSelectedBrandId(brandId);
      setSelectedModelId(null);
      setSelectedStorage(null);
      setSelectedColor('');
      setSelectedCondition(null);
      setSeriesFilter('all');
      setModelQuery('');
    } else if (selectedModelId === 'other-device') {
      setSelectedModelId(null);
      setSelectedCondition(null);
    }
    scheduleAutoAdvance(() => setCurrentStep(2));
  };

  const handleSelectOtherUnlistedDevice = () => {
    setSelectedBrandId((prev) => prev ?? 'other');
    setSelectedModelId('other-device');
    setSelectedCondition('others-agent');
    scheduleAutoAdvance(() => setCurrentStep(5));
  };

  const handleSelectModel = (modelId: string) => {
    const model = PHONE_MODELS.find((m) => m.id === modelId);
    if (!model) return;
    setSelectedBrandId(model.brandId);
    setSelectedModelId(model.id);

    const hasExistingStorage =
      selectedStorage && model.storageOptions.some((s) => s.capacity === selectedStorage);
    setSelectedStorage(
      hasExistingStorage ? selectedStorage : model.storageOptions[0].capacity
    );

    const hasExistingColor =
      selectedColor && model.colors.some((c) => c.name === selectedColor);
    setSelectedColor(hasExistingColor ? selectedColor : '');

    if (selectedCondition === 'others-agent' && isCustomUnlistedDevice) {
      setSelectedCondition(null);
    }

    scheduleAutoAdvance(() => setCurrentStep(3));
  };

  const handleSelectStorage = (capacity: StorageCapacity) => {
    setSelectedStorage(capacity);
    scheduleAutoAdvance(() => setCurrentStep(4));
  };

  const handleToggleCondition = (condId: ConditionId) => {
    setExpandedCondition((prev) => (prev === condId ? null : condId));
    setSelectedCondition(condId);
  };

  const handleConfirmCondition = (condId: ConditionId) => {
    setSelectedCondition(condId);
    setActiveVideoChapter(0);
    setTransitionDir('forward');
    setCurrentStep(5);
  };

  const handleStepBack = () => {
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    setTransitionDir('backward');

    if (currentStep === 5 && isCustomUnlistedDevice) {
      setCurrentStep(selectedBrandId && selectedBrandId !== 'other' ? 2 : 1);
      return;
    }
    if (currentStep > 1) {
      setCurrentStep((prev) => (prev - 1) as StepNumber);
    }
  };

  const adjustQuantity = (delta: number) => {
    setQuantity((prev) => Math.min(500, Math.max(1, prev + delta)));
  };

  const validateAndSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveValuation) return;

    const errors: Record<string, string> = {};
    if (isCustomUnlistedDevice && customDeviceName.trim().length < 2) {
      errors.customDeviceName = 'Enter your phone name.';
    }
    if (imeiOrBatchRef.trim().length < 5) {
      errors.imeiOrBatchRef = 'Enter your IMEI or serial number.';
    }
    if (liveValuation.isAgentQuote && notes.trim().length < 4) {
      errors.notes = 'Briefly describe your phone condition.';
    }

    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const saved = saveSellSubmission({
      brandId: selectedBrand ? selectedBrand.id : 'other',
      brandName: selectedBrand ? selectedBrand.name : 'Other',
      modelId: selectedModel ? selectedModel.id : 'other-device',
      modelName: selectedModel
        ? selectedModel.name
        : customDeviceName.trim() || 'Unlisted Phone',
      storage: selectedStorage ?? 'Custom',
      colorName: selectedColor || 'Standard',
      conditionId: liveValuation.appliedTierId,
      conditionTitle: liveValuation.appliedTierTitle,
      valuation: liveValuation,
      account: DEFAULT_B2B_ACCOUNT,
      saleDetails: {
        quantity,
        imeiOrBatchRef: imeiOrBatchRef.trim(),
        deviceSpecRegion,
        emirate,
        pickupSlot,
        notes: notes.trim() || undefined,
      },
    });

    try {
      sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore
    }

    setSubmittedRecord(saved);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleResetAnotherPhone = () => {
    try {
      sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setSubmittedRecord(null);
    setSelectedBrandId(null);
    setSelectedModelId(null);
    setCustomDeviceName('');
    setSelectedStorage(null);
    setSelectedColor('');
    setSelectedCondition(null);
    setExpandedCondition(null);
    setQuantity(1);
    setEmirate('Dubai');
    setImeiOrBatchRef('');
    setNotes('');
    setShowMoreOptions(false);
    setFormErrors({});
    setTransitionDir('forward');
    setCurrentStep(1);
  };

  const showBottomBar = Boolean(selectedBrandId) && currentStep >= 2 && !submittedRecord;
  const slideAnimationClass =
    transitionDir === 'forward' ? 'step-slide-forward' : 'step-slide-backward';

  // =========================================================================
  // SUBMITTED CONFIRMATION VIEW (Clean & Minimal)
  // =========================================================================
  if (submittedRecord) {
    const slotLabel =
      submittedRecord.saleDetails.pickupSlot === 'today-evening'
        ? 'Today · 6–9 PM'
        : submittedRecord.saleDetails.pickupSlot === 'tomorrow-morning'
          ? 'Tomorrow · 10–1 PM'
          : 'Tomorrow · 5–9 PM';

    return (
      <main
        id="main-content"
        className="min-h-[calc(100svh-3.5rem)] bg-[#F6F8FB] py-6 sm:min-h-[calc(100svh-4rem)] sm:py-12"
      >
        <div className="step-slide-forward mx-auto max-w-lg px-4 sm:px-6">
          <div className="overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-[0_12px_36px_rgba(15,23,42,0.05)]">
            <div className="bg-[#090D16] px-6 py-7 text-center text-white">
              <span className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#2095D3]/20 text-[#5CC2F8]">
                <CheckCircle2 className="h-6 w-6" />
              </span>

              <h1 className="mt-3 font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em]">
                {submittedRecord.valuation.isAgentQuote
                  ? 'Quote Requested'
                  : 'Pickup Confirmed'}
              </h1>

              <p className="mt-2 font-['Plus_Jakarta_Sans'] text-3xl font-extrabold tracking-[-0.03em] text-white tabular-nums sm:text-4xl">
                {submittedRecord.valuation.isAgentQuote
                  ? 'Agent Review'
                  : `~${formatAed(submittedRecord.valuation.finalEstimateAed)}`}
              </p>

              <p className="mt-1.5 text-xs text-slate-300">
                {submittedRecord.modelName}
                {submittedRecord.storage !== 'Custom' ? ` · ${submittedRecord.storage}` : ''}
                {submittedRecord.colorName && submittedRecord.colorName !== 'Standard'
                  ? ` · ${submittedRecord.colorName}`
                  : ''}{' '}
                · {submittedRecord.conditionTitle}
              </p>
            </div>

            <div className="p-5 sm:p-6">
              <dl className="divide-y divide-[#F1F5F9] text-sm">
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[#64748B]">Reference</dt>
                  <dd className="font-mono font-semibold text-[#0F172A]">
                    {submittedRecord.referenceCode}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[#64748B]">Location</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {submittedRecord.saleDetails.emirate ??
                      submittedRecord.account.tradeLicenseEmirate}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[#64748B]">Pickup</dt>
                  <dd className="font-semibold text-[#0F172A]">{slotLabel}</dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[#64748B]">IMEI</dt>
                  <dd className="font-mono font-semibold text-[#0F172A]">
                    {submittedRecord.saleDetails.imeiOrBatchRef}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[#64748B]">Payout</dt>
                  <dd className="font-mono text-xs font-semibold text-[#0F172A]">
                    {submittedRecord.account.maskedIban}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
                <Link
                  to="/dashboard"
                  className="btn-press inline-flex h-11 flex-1 items-center justify-center rounded-full bg-[#2095D3] px-5 text-sm font-bold text-white hover:bg-[#187BB2]"
                >
                  View Orders
                </Link>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleResetAnotherPhone}
                    className="btn-press inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0F172A] hover:border-[#2095D3]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Sell Another
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    aria-label="Print receipt"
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

  // =========================================================================
  // 6-STEP PHONE EVALUATION FLOW
  // =========================================================================
  return (
    <>
      <main
        id="main-content"
        className={`route-enter min-h-[calc(100svh-3.5rem)] overflow-x-clip bg-[#F6F8FB] sm:min-h-[calc(100svh-4rem)] ${
          showBottomBar ? 'pb-18 sm:pb-20' : 'pb-8 sm:pb-12'
        }`}
      >
        <div className="mx-auto max-w-[1180px] px-4 pt-5 sm:px-8 sm:pt-8 lg:px-10">
          {/* =================================================================
              STEP 1: BRAND (Big Branding & Names, No "Up to Money")
             ================================================================= */}
          {currentStep === 1 && (
            <section key="step-1" className={slideAnimationClass}>
              <h1 className="mb-4 font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#0F172A] sm:mb-6 sm:text-2xl">
                Select brand
              </h1>

              <div
                className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
                role="radiogroup"
                aria-label="Smartphone brands"
              >
                {BRANDS.map((brand, idx) => {
                  const isSelected = selectedBrandId === brand.id;
                  return (
                    <button
                      key={brand.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      style={staggerStyle(idx)}
                      onClick={() => handleSelectBrand(brand.id)}
                      className={`stagger-item card-lift group relative flex h-[88px] cursor-pointer items-center justify-center rounded-2xl border px-4 py-3 sm:h-[104px] sm:px-6 ${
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
                        className="h-8.5 w-auto max-w-[144px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 sm:h-10 sm:max-w-[168px]"
                      />
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                style={staggerStyle(8)}
                onClick={handleSelectOtherUnlistedDevice}
                className="stagger-item card-lift mt-4 flex w-full cursor-pointer items-center justify-between rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3.5 text-left hover:border-[#2095D3]"
              >
                <span className="text-sm font-semibold text-[#0F172A]">Brand not listed?</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2095D3]">
                  Request quote
                  <ChevronRight className="h-4 w-4" />
                </span>
              </button>
            </section>
          )}

          {/* =================================================================
              STEPS 2..5 (Clean Focused View + Minimal Desktop Summary Rail)
             ================================================================= */}
          {currentStep >= 2 && currentStep <= 5 && (
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
              <div className="min-w-0 lg:col-span-8">
                {/* =============================================================
                    STEP 2: MODEL (Phone Image + Phone Name ONLY)
                   ============================================================= */}
                {currentStep === 2 && (
                  <section key="step-2" className={slideAnimationClass}>
                    <div className="mb-3.5 flex items-center gap-2.5 sm:mb-4">
                      <button
                        type="button"
                        onClick={handleStepBack}
                        aria-label="Back to Brand"
                        className="btn-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#2095D3]"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </button>
                      <h1 className="truncate font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#0F172A] sm:text-2xl">
                        Select {selectedBrand?.name ?? 'phone'}
                      </h1>
                    </div>

                    {/* Search + Series Filter */}
                    <div className="mb-4 space-y-2.5">
                      <div className="relative">
                        <label htmlFor="model-search" className="sr-only">
                          Search phones
                        </label>
                        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                        <input
                          id="model-search"
                          type="text"
                          value={modelQuery}
                          onChange={(e) => setModelQuery(e.target.value)}
                          placeholder={`Search ${selectedBrand?.name ?? ''} phones...`}
                          className="h-11 w-full rounded-xl border border-[#CBD5E1] bg-white pr-9 pl-10 text-base text-[#0F172A] transition-colors duration-200 placeholder:text-slate-400 focus:border-[#2095D3] focus:outline-none sm:text-sm"
                        />
                        {modelQuery && (
                          <button
                            type="button"
                            onClick={() => setModelQuery('')}
                            aria-label="Clear search"
                            className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#64748B] hover:bg-slate-100"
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

                    {/* Clean Phone Model Grid — Phone Image + Phone Name Only */}
                    <div
                      className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4"
                      role="radiogroup"
                      aria-label="Phone models"
                    >
                      {filteredModels.map((model, idx) => {
                        const isSelected = selectedModelId === model.id;
                        return (
                          <button
                            key={model.id}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            style={staggerStyle(idx)}
                            onClick={() => handleSelectModel(model.id)}
                            className={`stagger-item card-lift group relative flex cursor-pointer flex-col items-center justify-between rounded-2xl border bg-white px-3 pt-4 pb-3.5 text-center sm:p-5 ${
                              isSelected
                                ? 'border-[#2095D3] bg-[#F8FCFF] ring-2 ring-[#2095D3]'
                                : 'border-[#E2E8F0] hover:border-[#2095D3]'
                            }`}
                          >
                            {isSelected && (
                              <span className="check-pop absolute top-2.5 right-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#2095D3] text-white">
                                <Check className="h-3 w-3" />
                              </span>
                            )}

                            <div className="flex h-24 w-full items-center justify-center sm:h-28">
                              <img
                                src={model.image}
                                alt={model.name}
                                width={140}
                                height={140}
                                loading="lazy"
                                decoding="async"
                                className="img-zoom h-full w-full object-contain"
                              />
                            </div>

                            <p className="mt-3 font-['Plus_Jakarta_Sans'] text-sm leading-snug font-bold text-[#0F172A] sm:text-[15px]">
                              {model.name}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      style={staggerStyle(filteredModels.length)}
                      onClick={handleSelectOtherUnlistedDevice}
                      className="stagger-item card-lift mt-3.5 flex w-full cursor-pointer items-center justify-between rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3.5 text-left hover:border-[#2095D3]"
                    >
                      <span className="text-sm font-semibold text-[#0F172A]">
                        Phone not listed?
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2095D3]">
                        Request quote
                        <ChevronRight className="h-4 w-4" />
                      </span>
                    </button>
                  </section>
                )}

                {/* =============================================================
                    STEP 3: STORAGE (Clean & Direct)
                   ============================================================= */}
                {currentStep === 3 && selectedModel && (
                  <section key="step-3" className={slideAnimationClass}>
                    <div className="mb-4 flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleStepBack}
                        aria-label="Back to Phone"
                        className="btn-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#2095D3]"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </button>
                      <h1 className="truncate font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#0F172A] sm:text-2xl">
                        Select storage
                      </h1>
                    </div>

                    {/* Selected Phone Pill */}
                    <div
                      style={staggerStyle(0)}
                      className="stagger-item mb-4 flex items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-3.5 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <img
                          src={selectedModel.image}
                          alt={selectedModel.name}
                          width={44}
                          height={44}
                          className="h-11 w-11 shrink-0 rounded-xl bg-[#F8FAFC] object-contain p-1"
                        />
                        <p className="truncate font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#0F172A] sm:text-base">
                          {selectedModel.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateToStep(2)}
                        className="btn-press shrink-0 cursor-pointer rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-semibold text-[#2095D3] hover:border-[#2095D3]"
                      >
                        Change
                      </button>
                    </div>

                    {/* Optional Color Selector */}
                    {selectedModel.colors.length > 0 && (
                      <div
                        style={staggerStyle(1)}
                        className="stagger-item mb-4 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#0F172A]">
                            Color{' '}
                            <span className="font-normal text-[#94A3B8]">(optional)</span>
                          </span>
                          {selectedColor && (
                            <button
                              type="button"
                              onClick={() => setSelectedColor('')}
                              className="cursor-pointer text-[11px] font-semibold text-[#64748B] hover:text-[#0F172A]"
                            >
                              Clear
                            </button>
                          )}
                        </div>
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
                                className={`btn-press inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
                                  active
                                    ? 'border-[#2095D3] bg-[#F0F8FD] font-semibold text-[#0F172A] ring-1 ring-[#2095D3]'
                                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#CBD5E1]'
                                }`}
                              >
                                <span
                                  style={{ backgroundColor: c.hex }}
                                  className="h-3 w-3 shrink-0 rounded-full border border-black/15"
                                />
                                <span>{c.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Storage Capacity Tiles */}
                    <div
                      className="grid grid-cols-2 gap-3 sm:gap-4"
                      role="radiogroup"
                      aria-label="Phone storage capacity"
                    >
                      {selectedModel.storageOptions.map((opt, idx) => {
                        const isSelected = selectedStorage === opt.capacity;
                        return (
                          <button
                            key={opt.capacity}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            style={staggerStyle(idx + 1)}
                            onClick={() => handleSelectStorage(opt.capacity)}
                            className={`stagger-item card-lift flex min-h-[82px] cursor-pointer items-center justify-between rounded-2xl border bg-white px-4 py-4 text-left sm:min-h-[96px] sm:px-6 ${
                              isSelected
                                ? 'border-[#2095D3] bg-[#F8FCFF] ring-2 ring-[#2095D3]'
                                : 'border-[#E2E8F0] hover:border-[#2095D3]'
                            }`}
                          >
                            <span className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#0F172A] sm:text-2xl">
                              {opt.capacity}
                            </span>

                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors duration-200 ${
                                isSelected
                                  ? 'check-pop border-[#2095D3] bg-[#2095D3] text-white'
                                  : 'border-[#CBD5E1] bg-white'
                              }`}
                            >
                              {isSelected ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-[#64748B]" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* =============================================================
                    STEP 4: CONDITION (4 Simple Expandable Dropdown Cards)
                   ============================================================= */}
                {currentStep === 4 && selectedModel && selectedStorage && (
                  <section key="step-4" className={slideAnimationClass}>
                    <div className="mb-4 flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleStepBack}
                        aria-label="Back to Storage"
                        className="btn-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#2095D3]"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </button>
                      <div className="min-w-0">
                        <h1 className="truncate font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#0F172A] sm:text-2xl">
                          Phone condition
                        </h1>
                        <p className="truncate text-xs text-[#64748B]">
                          {selectedModel.name} · {selectedStorage}
                          {selectedColor ? ` · ${selectedColor}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2.5 sm:space-y-3">
                      {CONDITION_TIERS.map((tier, idx) => {
                        const isExpanded = expandedCondition === tier.id;
                        const previewVal = calculateValuation(
                          selectedModel,
                          selectedStorage,
                          tier.id,
                          1
                        );
                        const isFlawless = previewVal.deductionAed === 0;
                        return (
                          <div
                            key={tier.id}
                            style={staggerStyle(idx)}
                            className={`stagger-item overflow-hidden rounded-2xl border bg-white transition-all duration-250 ${
                              isExpanded
                                ? 'border-[#2095D3] bg-[#F8FCFF] ring-2 ring-[#2095D3]/90'
                                : 'border-[#E2E8F0] hover:border-[#2095D3]'
                            }`}
                          >
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() => handleToggleCondition(tier.id)}
                              className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left sm:px-5 sm:py-4"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  style={{ backgroundColor: tier.indicatorHex }}
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                />
                                <span className="font-['Plus_Jakarta_Sans'] text-base font-bold text-[#0F172A]">
                                  {tier.title}
                                </span>
                              </div>

                              <div className="flex shrink-0 items-center gap-3">
                                <div className="text-right">
                                  <span className="block font-mono text-xs font-extrabold text-[#0F172A] tabular-nums sm:text-sm">
                                    ~{formatAed(previewVal.unitEstimateAed)}
                                  </span>
                                  <span
                                    className={`block font-mono text-[10.5px] font-semibold tabular-nums ${
                                      isFlawless ? 'text-emerald-600' : 'text-[#64748B]'
                                    }`}
                                  >
                                    {isFlawless
                                      ? 'No deduction'
                                      : `-AED ${previewVal.deductionAed.toLocaleString('en-US')}`}
                                  </span>
                                </div>

                                <ChevronDown
                                  className={`h-5 w-5 shrink-0 text-[#64748B] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                    isExpanded ? 'rotate-180 text-[#2095D3]' : ''
                                  }`}
                                />
                              </div>
                            </button>

                            {/* Smooth Accordion Dropdown Details */}
                            <div
                              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                isExpanded
                                  ? 'grid-rows-[1fr] opacity-100'
                                  : 'grid-rows-[0fr] opacity-0'
                              }`}
                            >
                              <div className="overflow-hidden">
                                <div className="border-t border-[#E2E8F0]/80 px-4 pt-3 pb-4 sm:px-5 sm:pb-5">
                                  <ul className="space-y-1.5">
                                    {tier.criteria.map((point) => (
                                      <li
                                        key={point}
                                        className="flex items-center gap-2 text-xs font-medium text-[#475569] sm:text-sm"
                                      >
                                        <Check className="h-3.5 w-3.5 shrink-0 text-[#2095D3]" />
                                        <span>{point}</span>
                                      </li>
                                    ))}
                                  </ul>

                                  <button
                                    type="button"
                                    onClick={() => handleConfirmCondition(tier.id)}
                                    className="btn-press mt-4 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#090D16] px-5 text-sm font-bold text-white hover:bg-[#2095D3]"
                                  >
                                    <span>Continue</span>
                                    <ArrowRight className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* =============================================================
                    STEP 5: INSPECTION VIDEO -> CONTINUE TO EVALUATION
                   ============================================================= */}
                {currentStep === 5 && (
                  <section key="step-5" className={`${slideAnimationClass} space-y-4`}>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleStepBack}
                        aria-label="Previous step"
                        className="btn-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#2095D3]"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </button>
                      <h1 className="truncate font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#0F172A] sm:text-2xl">
                        {INSPECTION_VIDEO_CONFIG.title}
                      </h1>
                    </div>

                    <InspectionVideoStage
                      activeChapterIndex={activeVideoChapter}
                      onSelectChapter={setActiveVideoChapter}
                    />

                    <button
                      type="button"
                      onClick={() => navigateToStep(6)}
                      className="btn-press flex h-12.5 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#090D16] px-6 text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(9,13,22,0.28)] hover:bg-[#2095D3]"
                    >
                      <span>Continue to Evaluation</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </section>
                )}
              </div>

              {/* DESKTOP SUMMARY RAIL (Steps 2–5) */}
              <aside className="hidden lg:sticky lg:top-22 lg:col-span-4 lg:block">
                <div className="overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-[0_8px_28px_rgba(15,23,42,0.03)]">
                  <div className="mb-4 flex h-32 items-center justify-center rounded-2xl bg-[#F6F8FB] p-4">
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
                        className="h-9 w-auto max-w-[156px]"
                      />
                    ) : (
                      <span className="text-sm font-semibold text-[#64748B]">Custom Phone</span>
                    )}
                  </div>

                  <dl className="divide-y divide-[#F1F5F9] text-sm">
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-[#64748B]">Brand</dt>
                      <dd className="font-semibold text-[#0F172A]">
                        {selectedBrand ? selectedBrand.name : 'Other'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-[#64748B]">Phone</dt>
                      <dd className="max-w-[175px] truncate font-semibold text-[#0F172A]">
                        {selectedModel ? selectedModel.name : isCustomUnlistedDevice ? 'Unlisted' : '—'}
                      </dd>
                    </div>
                    {!isCustomUnlistedDevice && (
                      <>
                        <div className="flex items-center justify-between py-2.5">
                          <dt className="text-[#64748B]">Storage</dt>
                          <dd className="font-semibold text-[#0F172A]">{selectedStorage ?? '—'}</dd>
                        </div>
                        {selectedColor && (
                          <div className="flex items-center justify-between py-2.5">
                            <dt className="text-[#64748B]">Color</dt>
                            <dd className="font-semibold text-[#0F172A]">{selectedColor}</dd>
                          </div>
                        )}
                      </>
                    )}
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-[#64748B]">Condition</dt>
                      <dd className="font-semibold text-[#0F172A]">
                        {selectedCondition
                          ? (CONDITION_TIERS.find((t) => t.id === selectedCondition)?.shortLabel ??
                            'Custom')
                          : '—'}
                      </dd>
                    </div>
                  </dl>
                </div>
              </aside>
            </div>
          )}

          {/* =================================================================
              STEP 6: FINAL EVALUATION & CLEAN PICKUP CONFIRMATION
             ================================================================= */}
          {currentStep === 6 && liveValuation && (
            <section key="step-6" className={slideAnimationClass}>
              <div className="mb-4 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleStepBack}
                  aria-label="Back to Inspection Video"
                  className="btn-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#2095D3]"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <h1 className="truncate font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-[-0.03em] text-[#0F172A] sm:text-2xl">
                  Your offer
                </h1>
              </div>

              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-7">
                {/* Offer Summary Card */}
                <div className="min-w-0 space-y-3 lg:col-span-5">
                  <div
                    style={staggerStyle(0)}
                    className="stagger-item overflow-hidden rounded-3xl bg-[#090D16] p-5 text-white shadow-[0_14px_34px_rgba(9,13,22,0.14)] sm:p-6"
                  >
                    <div className="flex items-center gap-3.5">
                      {selectedModel && (
                        <div className="flex h-15 w-15 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5">
                          <img
                            src={selectedModel.image}
                            alt={selectedModel.name}
                            width={60}
                            height={60}
                            className="h-full w-full object-contain"
                          />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-['Plus_Jakarta_Sans'] text-base font-bold text-white">
                          {selectedModel
                            ? selectedModel.name
                            : customDeviceName || 'Unlisted Phone'}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-300">
                          {selectedModel && selectedStorage ? `${selectedStorage} · ` : ''}
                          {selectedColor ? `${selectedColor} · ` : ''}
                          {liveValuation.appliedTierTitle}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 border-t border-white/10 pt-4">
                      <p className="text-xs text-slate-400">Estimated payout</p>
                      <p className="mt-1 font-['Plus_Jakarta_Sans'] text-3xl font-extrabold tracking-[-0.03em] text-white tabular-nums sm:text-4xl">
                        {liveValuation.isAgentQuote ? (
                          <span className="text-2xl text-[#5CC2F8]">Reply by Agent</span>
                        ) : (
                          <AnimatedAed amount={liveValuation.finalEstimateAed} prefix="~" />
                        )}
                      </p>
                      {!liveValuation.isAgentQuote && (
                        <p className="mt-1.5 text-xs text-slate-400">
                          {quantity > 1
                            ? `~${formatAed(liveValuation.unitEstimateAed)} × ${quantity} · `
                            : ''}
                          Free UAE pickup
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Minimal Linked Account Row */}
                  <Link
                    to="/dashboard"
                    style={staggerStyle(1)}
                    className="stagger-item card-lift flex items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 text-xs hover:border-[#2095D3]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <User className="h-4 w-4 shrink-0 text-[#2095D3]" />
                      <span className="truncate font-semibold text-[#0F172A]">
                        {DEFAULT_B2B_ACCOUNT.contactPerson} ·{' '}
                        <span className="font-normal text-[#64748B]">
                          {DEFAULT_B2B_ACCOUNT.tradeLicenseEmirate}
                        </span>
                      </span>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#64748B]" />
                  </Link>
                </div>

                {/* Clean Confirmation Form */}
                <form
                  onSubmit={validateAndSubmit}
                  noValidate
                  style={staggerStyle(2)}
                  className="stagger-item min-w-0 rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.03)] sm:p-6 lg:col-span-7"
                >
                  <div className="space-y-4">
                    {isCustomUnlistedDevice && (
                      <div>
                        <label
                          htmlFor="custom-device-name"
                          className="block text-xs font-semibold text-[#0F172A]"
                        >
                          Phone name &amp; storage
                        </label>
                        <input
                          id="custom-device-name"
                          type="text"
                          value={customDeviceName}
                          onChange={(e) => setCustomDeviceName(e.target.value)}
                          placeholder="e.g. Honor Magic6 Pro 512 GB"
                          className="mt-1.5 h-11 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#2095D3] focus:outline-none sm:text-sm"
                        />
                        {formErrors.customDeviceName && (
                          <p className="mt-1 text-xs font-medium text-[#DC2626]">
                            {formErrors.customDeviceName}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Location Dropdown Button */}
                    <div>
                      <span className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                        Location
                      </span>
                      <LocationDropdown value={emirate} onChange={setEmirate} />
                    </div>

                    {/* Pickup Time */}
                    <div>
                      <span className="block text-xs font-semibold text-[#0F172A]">
                        Free pickup time
                      </span>
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'today-evening' as PickupSlot, day: 'Today', hours: '6–9 PM' },
                            {
                              id: 'tomorrow-morning' as PickupSlot,
                              day: 'Tomorrow',
                              hours: '10–1 PM',
                            },
                            {
                              id: 'tomorrow-evening' as PickupSlot,
                              day: 'Tomorrow',
                              hours: '5–9 PM',
                            },
                          ] as const
                        ).map((slot) => {
                          const active = pickupSlot === slot.id;
                          return (
                            <button
                              key={slot.id}
                              type="button"
                              onClick={() => setPickupSlot(slot.id)}
                              className={`btn-press cursor-pointer rounded-xl border px-2 py-2.5 text-center ${
                                active
                                  ? 'border-[#2095D3] bg-[#F0F8FD] ring-1 ring-[#2095D3]'
                                  : 'border-[#E2E8F0] bg-white hover:border-[#2095D3]'
                              }`}
                            >
                              <span className="block font-['Plus_Jakarta_Sans'] text-xs font-bold text-[#0F172A]">
                                {slot.day}
                              </span>
                              <span className="mt-0.5 block font-mono text-[10.5px] text-[#64748B]">
                                {slot.hours}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* IMEI or Serial */}
                    <div>
                      <label
                        htmlFor="imei-batch-ref"
                        className="block text-xs font-semibold text-[#0F172A]"
                      >
                        IMEI or serial number
                      </label>
                      <input
                        id="imei-batch-ref"
                        type="text"
                        value={imeiOrBatchRef}
                        onChange={(e) => setImeiOrBatchRef(e.target.value)}
                        placeholder="Dial *#06# to find IMEI"
                        className="mt-1.5 h-11 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 font-mono text-base text-[#0F172A] placeholder:font-sans placeholder:text-sm placeholder:text-slate-400 focus:border-[#2095D3] focus:outline-none sm:text-sm"
                      />
                      {formErrors.imeiOrBatchRef && (
                        <p className="mt-1 text-xs font-medium text-[#DC2626]">
                          {formErrors.imeiOrBatchRef}
                        </p>
                      )}
                    </div>

                    {/* Agent Quote Notes (Required only for unlisted) */}
                    {liveValuation.isAgentQuote && (
                      <div>
                        <label
                          htmlFor="sale-notes"
                          className="block text-xs font-semibold text-[#0F172A]"
                        >
                          Condition details
                        </label>
                        <textarea
                          id="sale-notes"
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Describe your phone condition..."
                          className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base text-[#0F172A] focus:border-[#2095D3] focus:outline-none sm:text-sm"
                        />
                        {formErrors.notes && (
                          <p className="mt-1 text-xs font-medium text-[#DC2626]">
                            {formErrors.notes}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Optional Extras Smooth Accordion (Quantity, Region, Note) */}
                    <div>
                      <button
                        type="button"
                        aria-expanded={showMoreOptions}
                        onClick={() => setShowMoreOptions((v) => !v)}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#64748B] transition-colors hover:text-[#0F172A]"
                      >
                        <span>More options</span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                            showMoreOptions ? 'rotate-180 text-[#2095D3]' : ''
                          }`}
                        />
                      </button>

                      <div
                        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          showMoreOptions
                            ? 'grid-rows-[1fr] opacity-100'
                            : 'grid-rows-[0fr] opacity-0'
                        }`}
                      >
                        <div className="overflow-hidden">
                          <div className="mt-3 space-y-3 border-t border-[#F1F5F9] pt-3">
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label
                                  htmlFor="sale-quantity"
                                  className="block text-xs font-semibold text-[#0F172A]"
                                >
                                  Quantity
                                </label>
                                <div className="mt-1.5 flex h-10 items-center rounded-xl border border-[#CBD5E1] bg-white px-1.5">
                                  <button
                                    type="button"
                                    onClick={() => adjustQuantity(-1)}
                                    aria-label="Decrease quantity"
                                    className="btn-press flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#0F172A] hover:bg-[#F6F8FB]"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <input
                                    id="sale-quantity"
                                    type="number"
                                    min={1}
                                    max={500}
                                    value={quantity}
                                    onChange={(e) =>
                                      setQuantity(
                                        Math.min(500, Math.max(1, parseInt(e.target.value, 10) || 1))
                                      )
                                    }
                                    className="w-full bg-transparent text-center font-mono text-sm font-bold text-[#0F172A] focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => adjustQuantity(1)}
                                    aria-label="Increase quantity"
                                    className="btn-press flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#0F172A] hover:bg-[#F6F8FB]"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div>
                                <span className="block text-xs font-semibold text-[#0F172A]">
                                  Region
                                </span>
                                <div className="mt-1.5 grid h-10 grid-cols-2 gap-1.5">
                                  {(['UAE TDRA', 'International'] as const).map((reg) => (
                                    <button
                                      key={reg}
                                      type="button"
                                      onClick={() => setDeviceSpecRegion(reg)}
                                      className={`btn-press cursor-pointer rounded-xl border px-1.5 text-[11px] font-semibold ${
                                        deviceSpecRegion === reg
                                          ? 'border-[#2095D3] bg-[#2095D3] text-white'
                                          : 'border-[#CBD5E1] bg-white text-[#64748B]'
                                      }`}
                                    >
                                      {reg === 'International' ? "Int'l" : 'UAE'}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>

                            {!liveValuation.isAgentQuote && (
                              <div>
                                <label
                                  htmlFor="sale-notes-opt"
                                  className="block text-xs font-semibold text-[#0F172A]"
                                >
                                  Note (optional)
                                </label>
                                <input
                                  id="sale-notes-opt"
                                  type="text"
                                  value={notes}
                                  onChange={(e) => setNotes(e.target.value)}
                                  placeholder="Gate code or courier note"
                                  className="mt-1.5 h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-base text-[#0F172A] focus:border-[#2095D3] focus:outline-none sm:text-sm"
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Primary Confirm CTA */}
                    <button
                      type="submit"
                      className="btn-press flex h-12.5 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#2095D3] px-6 text-sm font-bold text-white shadow-[0_8px_20px_rgba(32,149,211,0.26)] hover:bg-[#187BB2]"
                    >
                      <span>
                        {liveValuation.isAgentQuote
                          ? 'Request Agent Quote'
                          : `Confirm Pickup · ~${formatAed(liveValuation.finalEstimateAed)}`}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              </div>
            </section>
          )}
        </div>
      </main>

      {/* ===================================================================
          MINIMALIST BOTTOM PROGRESS BAR (Shown After Brand Selected)
         =================================================================== */}
      {showBottomBar && (
        <nav
          aria-label="Evaluation progress"
          className="bottom-dock-enter fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-lg sm:px-4"
        >
          <ol className="mx-auto grid max-w-2xl grid-cols-6 gap-1.5 sm:gap-2">
            {STEPS.map((item) => {
              const isActive = currentStep === item.step;
              const isCompleted = currentStep > item.step;
              const unlocked = canNavigateToStep(item.step);

              return (
                <li key={item.step} className="min-w-0">
                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() => unlocked && navigateToStep(item.step)}
                    aria-current={isActive ? 'step' : undefined}
                    className={`group flex w-full min-w-0 flex-col items-center py-0.5 text-center transition-opacity duration-200 ${
                      unlocked ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className="h-[3px] w-full overflow-hidden rounded-full bg-slate-200/90"
                    >
                      <div
                        className={`h-full w-full origin-left rounded-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isCompleted
                            ? 'scale-x-100 bg-[#2095D3]/65'
                            : isActive
                              ? 'scale-x-100 bg-[#2095D3]'
                              : 'scale-x-0 bg-[#2095D3]'
                        }`}
                      />
                    </div>

                    <span
                      className={`mt-1.5 truncate text-[10px] leading-none tracking-[-0.01em] transition-colors duration-300 sm:text-[11px] ${
                        isActive
                          ? 'font-bold text-[#2095D3]'
                          : isCompleted
                            ? 'font-medium text-[#0F172A] group-hover:text-[#2095D3]'
                            : 'font-medium text-[#94A3B8]'
                      }`}
                    >
                      {item.label}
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
  const [searchParams] = useSearchParams();
  const location = useLocation();
  return <SellPageFlow key={`${searchParams.toString()}-${location.key}`} searchParams={searchParams} />;
};

export default SellPage;
