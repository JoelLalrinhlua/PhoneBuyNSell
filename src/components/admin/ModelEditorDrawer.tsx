import React, { useEffect, useRef, useState } from 'react';
import { Check, Plus, Trash2, Upload, X } from 'lucide-react';
import { compressImageToDataUrl } from '../../lib/imageUtils';
import { randomId } from '../../lib/storage';
import type {
  CatalogBrand,
  CatalogConditionTier,
  CatalogPhoneModel,
  CatalogPhoneStyle,
  CatalogPhoneType,
  ConditionId,
  DeviceColor,
  ModelVariant,
} from '../../types/buyback';

const DEFAULT_RELEASE_YEAR = 2025;

const IMAGE_PRESETS = [
  { label: 'iPhone 17 Pro', src: '/images/iphone-17-pro.jpg' },
  { label: 'iPhone 17 Air', src: '/images/iphone-17-air.jpg' },
  { label: 'iPhone 17', src: '/images/iphone-17.jpg' },
  { label: 'iPhone 16 Pro', src: '/images/iphone-16-pro.jpg' },
  { label: 'iPhone 16', src: '/images/iphone-16.jpg' },
  { label: 'iPhone 15 Pro', src: '/images/iphone-15-pro.jpg' },
  { label: 'iPhone 15', src: '/images/iphone-15.jpg' },
  { label: 'iPhone 14 Pro', src: '/images/iphone-14-pro.jpg' },
  { label: 'iPhone 13 Pro', src: '/images/iphone-13-pro.jpg' },
  { label: 'Ultra Slate', src: '/images/phone-ultra-slate.jpg' },
  { label: 'Fold Platinum', src: '/images/phone-fold-platinum.jpg' },
  { label: 'Bar Porcelain', src: '/images/phone-bar-porcelain.jpg' },
  { label: 'Circle Obsidian', src: '/images/phone-circle-obsidian.jpg' },
  { label: 'Pro Titanium', src: '/images/phone-pro-titanium.jpg' },
  { label: 'Glyph Mono', src: '/images/phone-glyph-mono.jpg' },
];

interface ModelEditorDrawerProps {
  isOpen: boolean;
  editingModel: CatalogPhoneModel | null;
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
  const [reducedPriceAed, setReducedPriceAed] = useState(
    typeof editingModel?.reducedPriceAed === 'number'
      ? String(editingModel.reducedPriceAed)
      : ''
  );
  const [offerLabel, setOfferLabel] = useState(editingModel?.offerLabel ?? '');

  const [variants, setVariants] = useState<ModelVariant[]>(
    editingModel?.variants && editingModel.variants.length > 0
      ? editingModel.variants.map((v) => ({ ...v }))
      : [
          {
            id: randomId('v_', 6),
            capacity: '128 GB',
            priceDeltaAed: 0,
            reducedPriceAed: null,
            enabled: true,
          },
          {
            id: randomId('v_', 6),
            capacity: '256 GB',
            priceDeltaAed: 250,
            reducedPriceAed: null,
            enabled: true,
          },
        ]
  );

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

  // Per-model condition deduction overrides (empty string = inherit global/rule default)
  const [deductionDrafts, setDeductionDrafts] = useState<Record<string, { agent: boolean; value: string }>>(() => {
    const init: Record<string, { agent: boolean; value: string }> = {};
    const map = editingModel?.conditionDeductions ?? {};
    for (const tier of conditionTiers) {
      const existing = map[tier.id];
      if (existing === null) init[tier.id] = { agent: true, value: '' };
      else if (typeof existing === 'number') init[tier.id] = { agent: false, value: String(existing) };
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

  const handleAddVariant = () => {
    setVariants((prev) => [
      ...prev,
      {
        id: randomId('v_', 6),
        capacity: '512 GB',
        priceDeltaAed: 0,
        reducedPriceAed: null,
        enabled: true,
      },
    ]);
  };

  const handleUpdateVariant = (idx: number, patch: Partial<ModelVariant>) => {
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Model name is required.');
      return;
    }
    const baseNum = Number(basePriceAed);
    if (!Number.isFinite(baseNum) || baseNum < 50) {
      setError('Regular base price must be at least AED 50.');
      return;
    }
    const reducedNum =
      reducedPriceAed.trim() === '' ? null : Number(reducedPriceAed);
    if (reducedNum !== null && (!Number.isFinite(reducedNum) || reducedNum < 50)) {
      setError('Reduced / offer price must be at least AED 50 or left blank.');
      return;
    }
    const validVariants = variants.filter((v) => v.capacity.trim().length > 0);
    if (validVariants.length === 0) {
      setError('Add at least one variant (e.g. 128 GB).');
      return;
    }

    const conditionDeductions: Partial<Record<ConditionId, number | null>> = {};
    for (const tier of conditionTiers) {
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
      reducedPriceAed: reducedNum !== null ? Math.round(reducedNum) : null,
      offerLabel: offerLabel.trim() || undefined,
      variants: validVariants.map((v) => ({
        ...v,
        capacity: v.capacity.trim(),
        priceDeltaAed: Math.round(Number(v.priceDeltaAed) || 0),
        reducedPriceAed:
          typeof v.reducedPriceAed === 'number' &&
          Number.isFinite(v.reducedPriceAed) &&
          v.reducedPriceAed >= 50
            ? Math.round(v.reducedPriceAed)
            : null,
        offerLabel: v.offerLabel?.trim() || undefined,
        conditionDeductions: v.conditionDeductions,
      })),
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

      <div className="sheet-enter fade-group relative z-10 flex h-full w-full max-w-2xl flex-col bg-[#F4F8FB] shadow-ds-modal sm:rounded-l-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E4E7EC] bg-white px-6 py-4 sm:rounded-tl-2xl">
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#111827]">
              {editingModel ? `Edit ${editingModel.name}` : 'Add phone model'}
            </h2>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              Configure model details, variants, special offers, and customer availability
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
          {/* Basic Info */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Model details
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="me-brand" className="block text-xs font-medium text-[#4B5563]">
                  Brand
                </label>
                <select
                  id="me-brand"
                  value={brandId}
                  onChange={(e) => setBrandId(e.target.value)}
                  className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827]"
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
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm focus:border-[#0E74B0]"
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
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm focus:border-[#0E74B0]"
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
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm"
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
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-4">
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
          </section>

          {/* Image Picker & Drag/Drop Upload */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Model image
            </h3>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <img
                src={image || '/images/phone-ultra-slate.jpg'}
                alt="Preview"
                className="h-14 w-14 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] object-contain p-1"
              />
              <input
                type="text"
                value={image}
                onChange={(e) => setImage(e.target.value)}
                placeholder="/images/phone-ultra-slate.jpg or https://..."
                aria-label="Image URL"
                className="h-9 min-w-[180px] flex-1 rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-xs"
              />
              <button
                type="button"
                disabled={uploadingImage}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0E74B0] bg-[#EFF7FC] px-3 text-xs font-medium text-[#0B6499]"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{uploadingImage ? 'Compressing...' : 'Upload file'}</span>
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
                    setError(err instanceof Error ? err.message : 'Failed to upload image.');
                  } finally {
                    setUploadingImage(false);
                  }
                }}
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {IMAGE_PRESETS.map((preset) => (
                <button
                  key={preset.src}
                  type="button"
                  onClick={() => setImage(preset.src)}
                  className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium ${
                    image === preset.src
                      ? 'border-[#0E74B0] bg-[#EFF7FC] text-[#0B6499]'
                      : 'border-[#E4E7EC] bg-[#F8F9FA] text-[#4B5563] hover:border-[#0E74B0]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </section>

          {/* Pricing & Special Offers */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Regular price &amp; bonus / reduced offer
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="me-base" className="block text-xs font-medium text-[#4B5563]">
                  Regular base price (AED)
                </label>
                <input
                  id="me-base"
                  type="number"
                  min={50}
                  step={10}
                  required
                  value={basePriceAed}
                  onChange={(e) => setBasePriceAed(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="me-reduced" className="block text-xs font-medium text-[#4B5563]">
                  Special offer / reduced (AED)
                </label>
                <input
                  id="me-reduced"
                  type="number"
                  min={50}
                  step={10}
                  value={reducedPriceAed}
                  onChange={(e) => setReducedPriceAed(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="me-offer-label" className="block text-xs font-medium text-[#4B5563]">
                  Offer label (opt.)
                </label>
                <input
                  id="me-offer-label"
                  type="text"
                  value={offerLabel}
                  onChange={(e) => setOfferLabel(e.target.value)}
                  placeholder="e.g. Weekend Bonus"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm"
                />
              </div>
            </div>
            {reducedPriceAed.trim() !== '' && Number(reducedPriceAed) >= 50 && Number(basePriceAed) >= 50 && (
              <p
                className={`mt-2.5 text-xs font-medium ${
                  Number(reducedPriceAed) > Number(basePriceAed)
                    ? 'text-[#047857]'
                    : Number(reducedPriceAed) < Number(basePriceAed)
                      ? 'text-[#B45309]'
                      : 'text-[#6B7280]'
                }`}
              >
                {Number(reducedPriceAed) > Number(basePriceAed)
                  ? `Bonus offer: +AED ${(Number(reducedPriceAed) - Number(basePriceAed)).toLocaleString('en-US')} above regular price`
                  : Number(reducedPriceAed) < Number(basePriceAed)
                    ? `Updated market rate: -AED ${(Number(basePriceAed) - Number(reducedPriceAed)).toLocaleString('en-US')} below regular price`
                    : 'Same as regular base price'}
              </p>
            )}
          </section>

          {/* Variants */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Variants ({variants.length})
              </h3>
              <button
                type="button"
                onClick={handleAddVariant}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add variant</span>
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {variants.map((v, idx) => (
                <div
                  key={v.id}
                  className="grid grid-cols-12 items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-2.5"
                >
                  <div className="col-span-3">
                    <input
                      type="text"
                      value={v.capacity}
                      onChange={(e) => handleUpdateVariant(idx, { capacity: e.target.value })}
                      placeholder="256 GB"
                      aria-label="Variant name"
                      className="h-8 w-full rounded-md border border-[#E4E7EC] bg-white px-2 text-xs font-medium"
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      type="number"
                      step={10}
                      value={v.priceDeltaAed}
                      onChange={(e) =>
                        handleUpdateVariant(idx, { priceDeltaAed: Number(e.target.value) || 0 })
                      }
                      placeholder="+AED delta"
                      aria-label="Variant price delta AED"
                      className="h-8 w-full rounded-md border border-[#E4E7EC] bg-white px-2 font-mono text-xs"
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      type="number"
                      step={10}
                      value={v.reducedPriceAed ?? ''}
                      onChange={(e) =>
                        handleUpdateVariant(idx, {
                          reducedPriceAed:
                            e.target.value.trim() === '' ? null : Number(e.target.value),
                        })
                      }
                      placeholder="Offer AED"
                      aria-label="Variant reduced price AED"
                      className="h-8 w-full rounded-md border border-[#E4E7EC] bg-white px-2 font-mono text-xs"
                    />
                  </div>
                  <div className="col-span-2 flex items-center justify-center">
                    <label className="flex cursor-pointer items-center gap-1 text-[11px] text-[#4B5563]">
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
              <p className="text-[11px] text-[#6B7280]">
                Columns: Variant label · +AED delta vs base · Optional reduced/offer price (AED) · Available
              </p>
            </div>
          </section>

          {/* Per-Model Condition Deduction Overrides */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Condition deduction overrides (optional)
            </h3>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              Leave blank to inherit the global condition default (or set per-size overrides in the Condition Deductions tab).
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {conditionTiers.map((tier) => {
                const entry = deductionDrafts[tier.id] ?? { agent: false, value: '' };
                return (
                  <div
                    key={tier.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        style={{ backgroundColor: tier.indicatorHex }}
                        className="h-2 w-2 shrink-0 rounded-full"
                      />
                      <span className="truncate font-semibold text-[#111827]">
                        {tier.shortLabel || tier.title}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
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
                          tier.deductionAed === null ? 'Agent' : String(tier.deductionAed)
                        }
                        aria-label={`${tier.title} deduction override`}
                        className="h-7.5 w-20 rounded border border-[#E4E7EC] bg-white px-2 font-mono text-xs disabled:opacity-50"
                      />
                      <label className="flex cursor-pointer items-center gap-1 text-[10.5px] text-[#4B5563]">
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
                        <span>Ag</span>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Phone Types & Styles assignment */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5 space-y-4">
            <div>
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
                      onClick={() => toggleId(selectedTypeIds, t.id, setSelectedTypeIds)}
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

            <div className="border-t border-[#E4E7EC] pt-3">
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
                      onClick={() => toggleId(selectedStyleIds, s.id, setSelectedStyleIds)}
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
          </section>

          {/* Colors */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Colors (optional)
            </h3>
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
                    onClick={() => setColors((prev) => prev.filter((_, i) => i !== idx))}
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
          </section>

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
