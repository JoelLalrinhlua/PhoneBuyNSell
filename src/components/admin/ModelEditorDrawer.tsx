import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Trash2, Upload, X } from 'lucide-react';
import { compressImageToDataUrl } from '../../lib/imageUtils';
import { randomId } from '../../lib/storage';
import {
  calculateCatalogValuation,
  formatAed,
  getVariantBasePriceAed,
} from '../../lib/valuationEngine';
import type {
  CatalogBrand,
  CatalogConditionTier,
  CatalogPhoneModel,
  CatalogPhoneStyle,
  CatalogPhoneType,
  CatalogState,
  ConditionId,
  DeviceColor,
  ModelVariant,
} from '../../types/buyback';

const DEFAULT_RELEASE_YEAR = 2025;

interface VariantDraft {
  id: string;
  capacity: string;
  priceText: string;
  enabled: boolean;
  conditionDeductions?: Partial<Record<ConditionId, number | null>>;
  initialDelta: number;
  manualPrice: boolean;
}

interface ModelEditorDrawerProps {
  isOpen: boolean;
  editingModel: CatalogPhoneModel | null;
  catalog: CatalogState;
  brands: CatalogBrand[];
  phoneTypes: CatalogPhoneType[];
  phoneStyles: CatalogPhoneStyle[];
  conditionTiers: CatalogConditionTier[];
  onClose: () => void;
  onSave: (
    model: Omit<CatalogPhoneModel, 'id' | 'storageOptions'> & { id?: string }
  ) => void;
}

export const ModelEditorDrawer: React.FC<ModelEditorDrawerProps> = (props) => {
  if (!props.isOpen) return null;
  return (
    <ModelEditorDrawerContent
      key={props.editingModel?.id ?? 'new-model'}
      {...props}
    />
  );
};

const ModelEditorDrawerContent: React.FC<ModelEditorDrawerProps> = ({
  editingModel,
  catalog,
  brands,
  phoneTypes,
  phoneStyles,
  conditionTiers,
  onClose,
  onSave,
}) => {
  const [brandId, setBrandId] = useState(
    editingModel?.brandId ?? brands[0]?.id ?? 'apple'
  );
  const [name, setName] = useState(editingModel?.name ?? '');
  const [series, setSeries] = useState(editingModel?.series ?? '');
  const [releaseYear, setReleaseYear] = useState(
    String(editingModel?.releaseYear ?? DEFAULT_RELEASE_YEAR)
  );
  const [image, setImage] = useState(
    editingModel?.image ?? '/images/phone-ultra-slate.jpg'
  );
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [specBadge, setSpecBadge] = useState(editingModel?.specBadge ?? '');
  const [popular, setPopular] = useState(Boolean(editingModel?.popular));
  const [enabled, setEnabled] = useState(editingModel?.enabled !== false);

  const [basePriceAed, setBasePriceAed] = useState(
    String(editingModel?.basePriceAed ?? 1500)
  );

  const [variants, setVariants] = useState<VariantDraft[]>(() => {
    if (editingModel?.variants && editingModel.variants.length > 0) {
      return editingModel.variants.map((v) => {
        const fullPrice = getVariantBasePriceAed(editingModel, v);
        return {
          id: v.id,
          capacity: v.capacity,
          priceText: String(fullPrice),
          enabled: v.enabled !== false,
          conditionDeductions: v.conditionDeductions,
          initialDelta: fullPrice - editingModel.basePriceAed,
          manualPrice: false,
        };
      });
    }
    return [
      {
        id: randomId('v_', 6),
        capacity: '256 GB',
        priceText: '1500',
        enabled: true,
        initialDelta: 0,
        manualPrice: false,
      },
      {
        id: randomId('v_', 6),
        capacity: '512 GB',
        priceText: '1750',
        enabled: true,
        initialDelta: 250,
        manualPrice: false,
      },
    ];
  });

  const [colors, setColors] = useState<DeviceColor[]>(
    editingModel?.colors && editingModel.colors.length > 0
      ? editingModel.colors.map((c) => ({ ...c }))
      : []
  );
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#2B2B2D');

  const [limitTypes, setLimitTypes] = useState(
    Boolean(editingModel?.availableTypeIds && editingModel.availableTypeIds.length > 0)
  );
  const [selectedTypeIds, setSelectedTypeIds] = useState<string[]>(
    editingModel?.availableTypeIds ?? phoneTypes.map((t) => t.id)
  );

  const [limitStyles, setLimitStyles] = useState(
    Boolean(editingModel?.availableStyleIds && editingModel.availableStyleIds.length > 0)
  );
  const [selectedStyleIds, setSelectedStyleIds] = useState<string[]>(
    editingModel?.availableStyleIds ?? phoneStyles.map((s) => s.id)
  );

  const editableConditionTiers = useMemo(
    () => conditionTiers.filter((t) => t.id !== 'others-agent'),
    [conditionTiers]
  );

  // Per-model condition deduction overrides (empty string = inherit global default)
  const [deductionDrafts, setDeductionDrafts] = useState<
    Record<string, { agent: boolean; value: string }>
  >(() => {
    const init: Record<string, { agent: boolean; value: string }> = {};
    const map = editingModel?.conditionDeductions ?? {};
    for (const tier of conditionTiers) {
      if (tier.id === 'others-agent') continue;
      const existing = map[tier.id];
      if (existing === null) init[tier.id] = { agent: true, value: '' };
      else if (typeof existing === 'number')
        init[tier.id] = { agent: false, value: String(existing) };
      else init[tier.id] = { agent: false, value: '' };
    }
    return init;
  });

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleBasePriceChange = (raw: string) => {
    setBasePriceAed(raw);
    const trimmed = raw.trim();
    const num = trimmed === '' ? NaN : Number(trimmed);
    if (trimmed !== '' && Number.isFinite(num) && num >= 0) {
      setVariants((prev) =>
        prev.map((v) =>
          v.manualPrice
            ? v
            : {
                ...v,
                priceText: String(Math.max(0, Math.round(num + v.initialDelta))),
              }
        )
      );
    }
  };

  const handleVariantPriceChange = (idx: number, raw: string) => {
    setVariants((prev) =>
      prev.map((v, i) => (i === idx ? { ...v, priceText: raw, manualPrice: true } : v))
    );
    const trimmed = raw.trim();
    const num = trimmed === '' ? NaN : Number(trimmed);
    if (idx === 0 && trimmed !== '' && Number.isFinite(num) && num >= 1) {
      setBasePriceAed(String(Math.round(num)));
    }
  };

  const handleAddVariant = () => {
    const fallbackPrice =
      basePriceAed.trim() !== '' && Number.isFinite(Number(basePriceAed))
        ? String(Math.max(0, Math.round(Number(basePriceAed))))
        : '1000';
    setVariants((prev) => [
      ...prev,
      {
        id: randomId('v_', 6),
        capacity: '1 TB',
        priceText: fallbackPrice,
        enabled: true,
        initialDelta: 0,
        manualPrice: true,
      },
    ]);
  };

  const handleUpdateVariant = (idx: number, patch: Partial<VariantDraft>) => {
    setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, ...patch } : v)));
  };

  const handleRemoveVariant = (idx: number) => {
    setVariants((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleAddColor = () => {
    const trimmed = newColorName.trim();
    if (!trimmed) return;
    setColors((prev) => [...prev, { name: trimmed, hex: newColorHex }]);
    setNewColorName('');
  };

  const toggleId = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  // Build live draft model & catalog for instant preview calculations
  const livePreview = useMemo(() => {
    const parsedBase = Number(basePriceAed);
    const safeBase =
      basePriceAed.trim() !== '' && Number.isFinite(parsedBase) && parsedBase >= 0
        ? Math.round(parsedBase)
        : 0;

    const draftDeductions: Partial<Record<ConditionId, number | null>> = {};
    for (const tier of editableConditionTiers) {
      const entry = deductionDrafts[tier.id];
      if (!entry) continue;
      if (entry.agent) {
        draftDeductions[tier.id] = null;
      } else if (entry.value.trim() !== '') {
        const num = Number(entry.value);
        if (Number.isFinite(num) && num >= 0) {
          draftDeductions[tier.id] = Math.round(num);
        }
      }
    }

    const draftVariants: ModelVariant[] = variants.map((v) => {
      const pNum = Number(v.priceText);
      const priceAed =
        v.priceText.trim() !== '' && Number.isFinite(pNum) && pNum >= 0
          ? Math.round(pNum)
          : safeBase;
      return {
        id: v.id,
        capacity: v.capacity.trim() || 'Standard',
        priceAed,
        priceDeltaAed: priceAed - safeBase,
        enabled: v.enabled,
        conditionDeductions: v.conditionDeductions,
      };
    });

    const draftModelId = editingModel?.id ?? '__draft_model__';
    const draftModel: CatalogPhoneModel = {
      id: draftModelId,
      brandId,
      name: name.trim() || 'Phone Model',
      series: series.trim() || 'Standard Series',
      releaseYear: Number(releaseYear) || DEFAULT_RELEASE_YEAR,
      image: image.trim() || '/images/phone-ultra-slate.jpg',
      basePriceAed: safeBase,
      enabled,
      popular,
      specBadge: specBadge.trim() || undefined,
      variants: draftVariants,
      storageOptions: draftVariants.map((v) => ({
        capacity: v.capacity,
        priceDeltaAed: v.priceDeltaAed,
      })),
      colors,
      conditionDeductions:
        Object.keys(draftDeductions).length > 0 ? draftDeductions : undefined,
    };

    const existsInCatalog = catalog.models.some((m) => m.id === draftModelId);
    const draftCatalog: CatalogState = {
      ...catalog,
      models: existsInCatalog
        ? catalog.models.map((m) => (m.id === draftModelId ? draftModel : m))
        : [draftModel, ...catalog.models],
    };

    const enabledTiers = editableConditionTiers.filter((t) => t.enabled);
    const enabledVariants = draftVariants.filter((v) => v.enabled);
    const firstVariant = enabledVariants[0] ?? draftVariants[0] ?? null;

    const hasPerSizeOverrides = enabledVariants.some(
      (v) => v.conditionDeductions && Object.keys(v.conditionDeductions).length > 0
    );

    return {
      draftCatalog,
      draftModel,
      enabledTiers,
      enabledVariants,
      firstVariant,
      hasPerSizeOverrides,
    };
  }, [
    basePriceAed,
    brandId,
    catalog,
    colors,
    editableConditionTiers,
    deductionDrafts,
    editingModel?.id,
    enabled,
    image,
    name,
    popular,
    releaseYear,
    series,
    specBadge,
    variants,
  ]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Model name is required.');
      return;
    }
    const baseNum = Number(basePriceAed);
    if (basePriceAed.trim() === '' || !Number.isFinite(baseNum) || baseNum < 1) {
      setError('Default base price must be at least AED 1.');
      return;
    }
    const validVariants = variants.filter((v) => v.capacity.trim().length > 0);
    if (validVariants.length === 0) {
      setError('Add at least one storage variant (e.g. 256 GB).');
      return;
    }

    const preparedVariants: ModelVariant[] = [];
    for (const v of validVariants) {
      const pNum = Number(v.priceText);
      if (v.priceText.trim() === '' || !Number.isFinite(pNum) || pNum < 0) {
        setError(`Enter a valid AED price for storage variant "${v.capacity.trim()}".`);
        return;
      }
      const roundedPrice = Math.round(pNum);
      preparedVariants.push({
        id: v.id,
        capacity: v.capacity.trim(),
        priceAed: roundedPrice,
        priceDeltaAed: roundedPrice - Math.round(baseNum),
        enabled: v.enabled,
        conditionDeductions: v.conditionDeductions,
      });
    }

    const conditionDeductions: Partial<Record<ConditionId, number | null>> = {};
    for (const tier of editableConditionTiers) {
      const entry = deductionDrafts[tier.id];
      if (!entry) continue;
      if (entry.agent) {
        conditionDeductions[tier.id] = null;
      } else if (entry.value.trim() !== '') {
        const num = Number(entry.value);
        if (Number.isFinite(num) && num >= 0) {
          conditionDeductions[tier.id] = Math.round(num);
        }
      }
    }

    onSave({
      id: editingModel?.id,
      brandId,
      name: name.trim(),
      series: series.trim() || 'Standard Series',
      releaseYear: Number(releaseYear) || new Date().getFullYear(),
      image: image.trim() || '/images/phone-ultra-slate.jpg',
      specBadge: specBadge.trim() || undefined,
      popular,
      enabled,
      basePriceAed: Math.round(baseNum),
      variants: preparedVariants,
      colors,
      availableTypeIds:
        limitTypes && selectedTypeIds.length > 0 ? selectedTypeIds : undefined,
      availableStyleIds:
        limitStyles && selectedStyleIds.length > 0 ? selectedStyleIds : undefined,
      conditionDeductions:
        Object.keys(conditionDeductions).length > 0 ? conditionDeductions : undefined,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingModel ? `Edit ${editingModel.name}` : 'Add phone model'}
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div
        onClick={onClose}
        className="backdrop-fade fixed inset-0 bg-[#111317]/50 backdrop-blur-[1px]"
      />

      <div className="sheet-enter fade-group relative z-10 flex h-full w-full max-w-3xl flex-col bg-[#F4F8FB] shadow-ds-modal sm:rounded-l-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E4E7EC] bg-white px-6 py-4 sm:rounded-tl-2xl">
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#111827]">
              {editingModel ? `Edit ${editingModel.name}` : 'Add phone model'}
            </h2>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              Update model details, image, storage prices, and condition deductions in AED
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close model editor"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#4B5563] hover:text-[#111827]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Card 1: Unified Model Details, Image & Default Base Price */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Model details, image &amp; pricing
            </h3>

            <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-12">
              {/* Left: Image preview + upload + direct URL */}
              <div className="flex flex-col items-start gap-2.5 sm:col-span-4">
                <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-xl border border-[#E4E7EC] bg-[#F8F9FA] p-2">
                  <img
                    src={image || '/images/phone-ultra-slate.jpg'}
                    alt={name || 'Phone preview'}
                    className="h-full w-full object-contain"
                  />
                </div>
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0E74B0] bg-[#EFF7FC] px-3 text-xs font-medium text-[#0B6499] hover:bg-[#E0F1FA]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploadingImage ? 'Uploading...' : 'Upload image'}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setUploadingImage(true);
                    setError(null);
                    try {
                      const dataUrl = await compressImageToDataUrl(file, 640, 0.78);
                      setImage(dataUrl);
                    } catch (err) {
                      setError(
                        err instanceof Error ? err.message : 'Failed to upload image.'
                      );
                    } finally {
                      setUploadingImage(false);
                    }
                  }}
                />
                <div className="w-full">
                  <label
                    htmlFor="me-image-url"
                    className="block text-[11px] font-medium text-[#6B7280]"
                  >
                    Image URL
                  </label>
                  <input
                    id="me-image-url"
                    type="text"
                    value={image}
                    onChange={(e) => setImage(e.target.value)}
                    placeholder="/images/phone.jpg or https://..."
                    className="mt-1 h-8.5 w-full rounded-lg border border-[#E4E7EC] bg-white px-2.5 font-mono text-[11px] text-[#111827] focus:border-[#0E74B0]"
                  />
                </div>
              </div>

              {/* Right: Model metadata */}
              <div className="grid grid-cols-1 gap-3 sm:col-span-8 sm:grid-cols-2">
                <div>
                  <label htmlFor="me-brand" className="block text-xs font-medium text-[#4B5563]">
                    Brand
                  </label>
                  <select
                    id="me-brand"
                    value={brandId}
                    onChange={(e) => setBrandId(e.target.value)}
                    className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0]"
                  >
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} {!b.enabled ? '(Hidden)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="me-name" className="block text-xs font-medium text-[#4B5563]">
                    Model name
                  </label>
                  <input
                    id="me-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. iPhone 17 Pro Max"
                    className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0]"
                  />
                </div>
                <div>
                  <label htmlFor="me-series" className="block text-xs font-medium text-[#4B5563]">
                    Series / Category
                  </label>
                  <input
                    id="me-series"
                    type="text"
                    value={series}
                    onChange={(e) => setSeries(e.target.value)}
                    placeholder="e.g. iPhone 17 Series"
                    className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0]"
                  />
                </div>
                <div>
                  <label htmlFor="me-year" className="block text-xs font-medium text-[#4B5563]">
                    Release year
                  </label>
                  <input
                    id="me-year"
                    type="number"
                    min={2015}
                    max={2035}
                    value={releaseYear}
                    onChange={(e) => setReleaseYear(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm text-[#111827] focus:border-[#0E74B0]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="me-spec" className="block text-xs font-medium text-[#4B5563]">
                    Spec badge (optional)
                  </label>
                  <input
                    id="me-spec"
                    type="text"
                    value={specBadge}
                    onChange={(e) => setSpecBadge(e.target.value)}
                    placeholder='e.g. 6.9" OLED · A19 Pro'
                    className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0]"
                  />
                </div>
              </div>
            </div>

            {/* Unified divider -> Default base price (AED) & availability */}
            <div className="mt-5 flex flex-col gap-4 border-t border-[#E4E7EC] pt-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="w-full sm:max-w-[280px]">
                <label htmlFor="me-base" className="block text-xs font-semibold text-[#111827]">
                  Default base price (AED)
                </label>
                <div className="mt-1 flex h-10 items-center overflow-hidden rounded-lg border border-[#C5D5E0] bg-white focus-within:border-[#0E74B0]">
                  <span className="border-r border-[#E4E7EC] bg-[#F8F9FA] px-3 font-mono text-xs font-semibold text-[#4B5563] leading-[40px]">
                    AED
                  </span>
                  <input
                    id="me-base"
                    type="number"
                    min={1}
                    step={10}
                    required
                    value={basePriceAed}
                    onChange={(e) => handleBasePriceChange(e.target.value)}
                    className="h-full w-full bg-transparent px-3 font-mono text-sm font-semibold text-[#111827] focus:outline-none"
                  />
                </div>
                <p className="mt-1 text-[11px] text-[#6B7280]">
                  Full default price in AED before any condition deductions.
                </p>
              </div>

              <div className="flex flex-wrap gap-4 pb-1">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#111827]">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                  />
                  <span>Available to customers</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#111827]">
                  <input
                    type="checkbox"
                    checked={popular}
                    onChange={(e) => setPopular(e.target.checked)}
                    className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                  />
                  <span>Feature in Popular phones</span>
                </label>
              </div>
            </div>
          </section>

          {/* Card 2: Storage Variant Pricing (AED) */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                  Storage variant pricing (AED) ({variants.length})
                </h3>
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  Set the full AED base price for each storage variant. Condition deductions apply to the selected variant&apos;s price.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddVariant}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add variant</span>
              </button>
            </div>

            <div className="mt-3 overflow-hidden rounded-lg border border-[#E4E7EC]">
              <div className="grid grid-cols-12 items-center gap-2 border-b border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-[11px] font-semibold text-[#6B7280]">
                <span className="col-span-4">Storage variant</span>
                <span className="col-span-5">Full price (AED)</span>
                <span className="col-span-2 text-center">Available</span>
                <span className="col-span-1 text-right" />
              </div>

              <div className="divide-y divide-[#EDF3F7]">
                {variants.map((v, idx) => (
                  <div
                    key={v.id}
                    className="grid grid-cols-12 items-center gap-2 bg-white px-3 py-2.5"
                  >
                    <div className="col-span-4">
                      <input
                        type="text"
                        value={v.capacity}
                        onChange={(e) =>
                          handleUpdateVariant(idx, { capacity: e.target.value })
                        }
                        placeholder="256 GB"
                        aria-label="Storage variant"
                        className="h-8.5 w-full rounded-md border border-[#E4E7EC] bg-white px-2.5 text-xs font-semibold text-[#111827] focus:border-[#0E74B0]"
                      />
                    </div>
                    <div className="col-span-5">
                      <div className="flex h-8.5 items-center overflow-hidden rounded-md border border-[#E4E7EC] bg-white focus-within:border-[#0E74B0]">
                        <span className="border-r border-[#E4E7EC] bg-[#F8F9FA] px-2 font-mono text-[11px] font-semibold text-[#6B7280] leading-[34px]">
                          AED
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={10}
                          value={v.priceText}
                          onChange={(e) => handleVariantPriceChange(idx, e.target.value)}
                          placeholder="1000"
                          aria-label={`${v.capacity} full price AED`}
                          className="h-full w-full bg-transparent px-2.5 font-mono text-xs font-semibold text-[#111827] focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="col-span-2 flex items-center justify-center">
                      <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[#4B5563]">
                        <input
                          type="checkbox"
                          checked={v.enabled}
                          onChange={(e) =>
                            handleUpdateVariant(idx, { enabled: e.target.checked })
                          }
                          className="h-3.5 w-3.5 cursor-pointer accent-[#0E74B0]"
                        />
                        <span>On</span>
                      </label>
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <button
                        type="button"
                        disabled={variants.length <= 1}
                        onClick={() => handleRemoveVariant(idx)}
                        aria-label="Remove variant"
                        className="cursor-pointer rounded p-1 text-[#6B7280] hover:text-[#B91C1C] disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Card 3: Condition Deductions (AED) */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Condition deductions (AED)
            </h3>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              Enter the AED amount to deduct for each condition. Final prices are calculated automatically.
            </p>

            <div className="mt-3 divide-y divide-[#EDF3F7] overflow-hidden rounded-lg border border-[#E4E7EC]">
              {editableConditionTiers.map((tier) => {
                const entry = deductionDrafts[tier.id] ?? { agent: false, value: '' };
                const isOverridden = entry.agent || entry.value.trim() !== '';
                const previewVariant = livePreview.firstVariant;
                const previewVal = previewVariant
                  ? calculateCatalogValuation({
                      catalog: livePreview.draftCatalog,
                      model: livePreview.draftModel,
                      variantIdOrCapacity: previewVariant.id,
                      conditionId: tier.id,
                      quantity: 1,
                    })
                  : null;

                return (
                  <div
                    key={tier.id}
                    className="flex flex-col gap-3 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          style={{ backgroundColor: tier.indicatorHex }}
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                        />
                        <span className="text-xs font-semibold text-[#111827]">
                          {tier.title}
                        </span>
                        <span className="rounded bg-[#F8F9FA] px-1.5 py-0.5 font-mono text-[10.5px] text-[#6B7280]">
                          Default:{' '}
                          {tier.deductionAed === null
                            ? 'Agent review'
                            : formatAed(tier.deductionAed)}
                        </span>
                      </div>
                      <p className="mt-0.5 ps-4.5 text-[11px] text-[#6B7280]">
                        {tier.summary}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
                      <div
                        className={`flex h-8.5 w-32 items-center overflow-hidden rounded-md border bg-white ${
                          entry.agent
                            ? 'border-[#E4E7EC] opacity-50'
                            : 'border-[#C5D5E0] focus-within:border-[#0E74B0]'
                        }`}
                      >
                        <span className="border-r border-[#E4E7EC] bg-[#F8F9FA] px-2 font-mono text-[11px] font-semibold text-[#6B7280] leading-[34px]">
                          AED
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={10}
                          disabled={entry.agent}
                          value={entry.agent ? '' : entry.value}
                          onChange={(e) =>
                            setDeductionDrafts((prev) => ({
                              ...prev,
                              [tier.id]: { agent: false, value: e.target.value },
                            }))
                          }
                          placeholder={
                            tier.deductionAed === null
                              ? 'Agent'
                              : String(tier.deductionAed)
                          }
                          aria-label={`${tier.title} deduction AED`}
                          className="h-full w-full bg-transparent px-2 font-mono text-xs font-semibold text-[#111827] focus:outline-none"
                        />
                      </div>

                      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#4B5563]">
                        <input
                          type="checkbox"
                          checked={entry.agent}
                          onChange={(e) =>
                            setDeductionDrafts((prev) => ({
                              ...prev,
                              [tier.id]: { agent: e.target.checked, value: '' },
                            }))
                          }
                          className="h-3.5 w-3.5 accent-[#0E74B0]"
                        />
                        <span>Agent review</span>
                      </label>

                      {isOverridden && (
                        <button
                          type="button"
                          onClick={() =>
                            setDeductionDrafts((prev) => ({
                              ...prev,
                              [tier.id]: { agent: false, value: '' },
                            }))
                          }
                          className="cursor-pointer text-[11px] font-medium text-[#0E74B0] hover:underline"
                        >
                          Use default
                        </button>
                      )}

                      {previewVal && (
                        <div className="min-w-[165px] text-left font-mono text-[11px] tabular-nums sm:text-right">
                          {previewVal.isAgentQuote ? (
                            <span className="font-semibold text-[#0F5C88]">
                              Agent review
                            </span>
                          ) : previewVal.deductionAed > 0 ? (
                            <span className="text-[#4B5563]">
                              {formatAed(previewVal.regularUnitPriceAed)} −{' '}
                              {previewVal.deductionAed.toLocaleString('en-US')} ={' '}
                              <strong className="text-[#111827]">
                                {formatAed(previewVal.unitEstimateAed)}
                              </strong>
                            </span>
                          ) : (
                            <strong className="text-[#047857]">
                              {formatAed(previewVal.unitEstimateAed)}
                            </strong>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Card 4: Live Calculated Price Preview Matrix */}
          <section className="rounded-xl border border-[#BAE0F5] bg-[#F0F8FD]/50 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Live calculated price preview
              </h3>
              <span className="text-[11px] font-medium text-[#0F5C88]">
                Final amounts in AED
              </span>
            </div>

            {livePreview.enabledVariants.length > 0 &&
            livePreview.enabledTiers.length > 0 ? (
              <div className="mt-3 overflow-x-auto rounded-lg border border-[#DCE7EE] bg-white">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA]">
                      <th className="px-3 py-2.5 font-semibold text-[#4B5563]">
                        Storage
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold text-[#4B5563]">
                        Base Price
                      </th>
                      {livePreview.enabledTiers.map((tier) => {
                        const firstVar = livePreview.firstVariant;
                        const headerVal = firstVar
                          ? calculateCatalogValuation({
                              catalog: livePreview.draftCatalog,
                              model: livePreview.draftModel,
                              variantIdOrCapacity: firstVar.id,
                              conditionId: tier.id,
                              quantity: 1,
                            })
                          : null;
                        return (
                          <th
                            key={tier.id}
                            className="px-3 py-2.5 text-right font-semibold text-[#111827]"
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <span
                                style={{ backgroundColor: tier.indicatorHex }}
                                className="h-2 w-2 rounded-full"
                              />
                              <span>{tier.shortLabel || tier.title}</span>
                            </div>
                            <span className="mt-0.5 block font-mono text-[10.5px] font-medium text-[#6B7280]">
                              {!headerVal || headerVal.isAgentQuote
                                ? 'Agent review'
                                : `-${formatAed(headerVal.deductionAed)}`}
                            </span>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF3F7]">
                    {livePreview.enabledVariants.map((variant) => {
                      const baseAmt = getVariantBasePriceAed(
                        livePreview.draftModel,
                        variant
                      );
                      return (
                        <tr key={variant.id} className="hover:bg-[#F8F9FA]">
                          <td className="px-3 py-2.5 font-mono font-semibold text-[#111827]">
                            {variant.capacity}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-[#4B5563] tabular-nums">
                            {formatAed(baseAmt)}
                          </td>
                          {livePreview.enabledTiers.map((tier) => {
                            const cellVal = calculateCatalogValuation({
                              catalog: livePreview.draftCatalog,
                              model: livePreview.draftModel,
                              variantIdOrCapacity: variant.id,
                              conditionId: tier.id,
                              quantity: 1,
                            });
                            return (
                              <td
                                key={tier.id}
                                className="px-3 py-2.5 text-right font-mono font-semibold text-[#111827] tabular-nums"
                              >
                                {cellVal.isAgentQuote ? (
                                  <span className="text-[11px] font-medium text-[#0F5C88]">
                                    Agent review
                                  </span>
                                ) : (
                                  formatAed(cellVal.unitEstimateAed)
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-3 rounded-lg border border-dashed border-[#DCE7EE] bg-white px-4 py-3 text-xs text-[#6B7280]">
                Enable at least one storage variant and one condition tier to preview prices.
              </p>
            )}

            <p className="mt-2.5 text-[11px] text-[#0F5C88]">
              Customers only see the final AED amount shown above — deduction amounts are hidden from customers.
              {livePreview.hasPerSizeOverrides
                ? ' Per-size deduction overrides from the Condition Deductions tab are reflected.'
                : ''}
            </p>
          </section>

          {/* Card 5: Additional options (collapsed by default) */}
          <details className="group rounded-xl border border-[#E4E7EC] bg-white">
            <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-[#111827]">
              <span>Additional options (Colors, Types &amp; Styles)</span>
              <ChevronDown className="h-4 w-4 text-[#6B7280] transition-transform group-open:rotate-180" />
            </summary>

            <div className="space-y-5 border-t border-[#E4E7EC] p-5">
              {/* Colors */}
              <div>
                <h4 className="text-xs font-semibold text-[#111827]">
                  Colors (optional)
                </h4>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {colors.map((c, idx) => (
                    <span
                      key={`${c.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 py-1 text-xs"
                    >
                      <span
                        style={{ backgroundColor: c.hex }}
                        className="h-2.5 w-2.5 rounded-full border border-black/15"
                      />
                      <span>{c.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setColors((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove ${c.name}`}
                        className="cursor-pointer text-[#6B7280] hover:text-[#B91C1C]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <input
                    type="color"
                    value={newColorHex}
                    onChange={(e) => setNewColorHex(e.target.value)}
                    aria-label="Color swatch"
                    className="h-9 w-10 cursor-pointer rounded border border-[#E4E7EC] bg-white p-0.5"
                  />
                  <input
                    type="text"
                    value={newColorName}
                    onChange={(e) => setNewColorName(e.target.value)}
                    placeholder="e.g. Desert Titanium"
                    className="h-9 flex-1 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddColor}
                    className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Phone Types restriction */}
              <div className="border-t border-[#E4E7EC] pt-4">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#111827]">
                  <input
                    type="checkbox"
                    checked={limitTypes}
                    onChange={(e) => setLimitTypes(e.target.checked)}
                    className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                  />
                  <span>Restrict available phone types for this model</span>
                </label>
                {limitTypes && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {phoneTypes.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          toggleId(selectedTypeIds, t.id, setSelectedTypeIds)
                        }
                        className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium ${
                          selectedTypeIds.includes(t.id)
                            ? 'border-[#0E74B0] bg-[#EFF7FC] text-[#0B6499]'
                            : 'border-[#E4E7EC] bg-[#F8F9FA] text-[#6B7280]'
                        }`}
                      >
                        {t.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Phone Styles restriction */}
              <div className="border-t border-[#E4E7EC] pt-4">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#111827]">
                  <input
                    type="checkbox"
                    checked={limitStyles}
                    onChange={(e) => setLimitStyles(e.target.checked)}
                    className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                  />
                  <span>Restrict available phone styles for this model</span>
                </label>
                {limitStyles && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {phoneStyles.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          toggleId(selectedStyleIds, s.id, setSelectedStyleIds)
                        }
                        className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium ${
                          selectedStyleIds.includes(s.id)
                            ? 'border-[#0E74B0] bg-[#EFF7FC] text-[#0B6499]'
                            : 'border-[#E4E7EC] bg-[#F8F9FA] text-[#6B7280]'
                        }`}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </details>

          {error && (
            <p className="rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-4 text-xs font-medium text-[#4B5563]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white hover:bg-[#0B5E90]"
            >
              <Check className="h-4 w-4" strokeWidth={1.5} />
              <span>{editingModel ? 'Save changes' : 'Add model'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
