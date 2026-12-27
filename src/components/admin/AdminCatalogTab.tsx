import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  Check,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { triggerFileDownload } from '../../lib/adminMetadata';
import { subscribeToDataChanges } from '../../lib/storage';
import { calculateCatalogValuation, formatAed } from '../../lib/valuationEngine';
import {
  bulkAdjustCatalogPrices,
  CATALOG_STORAGE_KEY,
  deleteBrand,
  deleteModel,
  deletePhoneStyle,
  deletePhoneType,
  deletePriceRule,
  exportCatalogPricesCsv,
  getAdminCatalog,
  importCatalogPricesCsv,
  quickUpdateModelPricing,
  resetCatalogToDefault,
  toggleBrandEnabled,
  toggleModelEnabled,
  updateConditionTier,
  upsertBrand,
  upsertModel,
  upsertPhoneStyle,
  upsertPhoneType,
  upsertPriceRule,
} from '../../services/catalogService';
import {
  MAX_PHONES_PER_ORDER,
  type CatalogPhoneModel,
  type CatalogState,
  type ConditionId,
} from '../../types/buyback';
import { AdminDeductionsPanel } from './AdminDeductionsPanel';
import type { ManualOrderPrefillQuote } from './ManualOrderDrawer';
import { ModelEditorDrawer } from './ModelEditorDrawer';

type CatalogSubTab = 'brands' | 'models' | 'deductions' | 'options' | 'rules';

interface AdminCatalogTabProps {
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onCreateOrderFromQuote: (quote: ManualOrderPrefillQuote) => void;
  onNotify: (message: string) => void;
}

export const AdminCatalogTab: React.FC<AdminCatalogTabProps> = ({
  searchInputRef,
  onCreateOrderFromQuote,
  onNotify,
}) => {
  const [catalog, setCatalog] = useState<CatalogState>(() => getAdminCatalog());
  const [subTab, setSubTab] = useState<CatalogSubTab>('models');
  const [confirmReset, setConfirmReset] = useState(false);

  // Sync cross-tab / same-tab updates
  useEffect(() => {
    return subscribeToDataChanges([CATALOG_STORAGE_KEY], () => {
      try {
        setCatalog(getAdminCatalog());
      } catch {
        // Ignore if session locked
      }
    });
  }, []);

  // --- Brands state ---
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandLogo, setNewBrandLogo] = useState('');
  const [editingBrandId, setEditingBrandId] = useState<string | null>(null);
  const [editBrandName, setEditBrandName] = useState('');
  const [editBrandLogo, setEditBrandLogo] = useState('');
  const [confirmDeleteBrandId, setConfirmDeleteBrandId] = useState<string | null>(null);

  // --- Models state ---
  const [modelSearch, setModelSearch] = useState('');
  const [modelBrandFilter, setModelBrandFilter] = useState('all');
  const [modelAvailFilter, setModelAvailFilter] = useState<'all' | 'enabled' | 'hidden'>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingModel, setEditingModel] = useState<CatalogPhoneModel | null>(null);
  const [confirmDeleteModelId, setConfirmDeleteModelId] = useState<string | null>(null);

  // Inline quick price edit state
  const [inlinePriceId, setInlinePriceId] = useState<string | null>(null);
  const [inlineBase, setInlineBase] = useState('');
  const [inlineOffer, setInlineOffer] = useState('');

  // Bulk price adjust & CSV import/export state
  const [showBulkPanel, setShowBulkPanel] = useState(false);
  const [bulkBrandId, setBulkBrandId] = useState('all');
  const [bulkTarget, setBulkTarget] = useState<'base' | 'offer'>('base');
  const [bulkMode, setBulkMode] = useState<'fixed_aed' | 'percent'>('fixed_aed');
  const [bulkValue, setBulkValue] = useState('-50');
  const [bulkOfferLabel, setBulkOfferLabel] = useState('');
  const csvImportRef = useRef<HTMLInputElement | null>(null);

  // --- Types & Styles state ---
  const [newTypeName, setNewTypeName] = useState('');
  const [newTypeDesc, setNewTypeDesc] = useState('');
  const [newTypeAdj, setNewTypeAdj] = useState('0');
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);
  const [editTypeDraft, setEditTypeDraft] = useState({ name: '', description: '', adj: '0' });

  const [newStyleName, setNewStyleName] = useState('');
  const [newStyleDesc, setNewStyleDesc] = useState('');
  const [newStyleAdj, setNewStyleAdj] = useState('0');
  const [editingStyleId, setEditingStyleId] = useState<string | null>(null);
  const [editStyleDraft, setEditStyleDraft] = useState({ name: '', description: '', adj: '0' });

  const [editingTierId, setEditingTierId] = useState<ConditionId | null>(null);
  const [tierDedDraft, setTierDedDraft] = useState('0');

  // --- Price Rules state ---
  const [ruleLabel, setRuleLabel] = useState('');
  const [ruleBrandId, setRuleBrandId] = useState<string>(catalog.brands[0]?.id ?? 'apple');
  const [ruleModelId, setRuleModelId] = useState<string>('');
  const [ruleVariantId, setRuleVariantId] = useState<string>('');
  const [ruleTypeId, setRuleTypeId] = useState<string>('');
  const [ruleStyleId, setRuleStyleId] = useState<string>('');
  const [ruleRegularPrice, setRuleRegularPrice] = useState('');
  const [ruleAdj, setRuleAdj] = useState('0');
  const [ruleReducedPrice, setRuleReducedPrice] = useState('');
  const [ruleOfferLabel, setRuleOfferLabel] = useState('');

  // --- Calculator state ---
  const [calcBrandId, setCalcBrandId] = useState(catalog.brands[0]?.id ?? 'apple');
  const calcBrandModels = useMemo(
    () => catalog.models.filter((m) => m.brandId === calcBrandId),
    [catalog.models, calcBrandId]
  );
  const [calcModelId, setCalcModelId] = useState(catalog.models[0]?.id ?? '');
  const activeCalcModel = useMemo(
    () => calcBrandModels.find((m) => m.id === calcModelId) ?? calcBrandModels[0] ?? null,
    [calcBrandModels, calcModelId]
  );
  const [calcVariantId, setCalcVariantId] = useState('');
  const activeCalcVariant = useMemo(() => {
    if (!activeCalcModel) return null;
    return (
      activeCalcModel.variants.find((v) => v.id === calcVariantId) ??
      activeCalcModel.variants[0] ??
      null
    );
  }, [activeCalcModel, calcVariantId]);
  const [calcTypeId, setCalcTypeId] = useState(catalog.phoneTypes[0]?.id ?? '');
  const [calcStyleId, setCalcStyleId] = useState(catalog.phoneStyles[0]?.id ?? '');
  const [calcConditionId, setCalcConditionId] = useState<ConditionId>('zero-scratch');
  const [calcQty, setCalcQty] = useState(1);

  const calcValuation = useMemo(() => {
    return calculateCatalogValuation({
      catalog,
      model: activeCalcModel,
      variantIdOrCapacity: activeCalcVariant?.id ?? null,
      phoneTypeId: calcTypeId || null,
      phoneStyleId: calcStyleId || null,
      conditionId: calcConditionId,
      quantity: calcQty,
    });
  }, [catalog, activeCalcModel, activeCalcVariant, calcTypeId, calcStyleId, calcConditionId, calcQty]);

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    return catalog.models.filter((m) => {
      if (modelBrandFilter !== 'all' && m.brandId !== modelBrandFilter) return false;
      if (modelAvailFilter === 'enabled' && !m.enabled) return false;
      if (modelAvailFilter === 'hidden' && m.enabled) return false;
      if (q) {
        return (
          m.name.toLowerCase().includes(q) ||
          m.series.toLowerCase().includes(q) ||
          m.brandId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [catalog.models, modelSearch, modelBrandFilter, modelAvailFilter]);

  const stats = useMemo(() => {
    const enabledBrands = catalog.brands.filter((b) => b.enabled).length;
    const enabledModels = catalog.models.filter((m) => m.enabled).length;
    const offerModels = catalog.models.filter(
      (m) =>
        typeof m.reducedPriceAed === 'number' ||
        m.variants.some((v) => typeof v.reducedPriceAed === 'number')
    ).length;
    let deductionOverrides = (catalog.conditionRules ?? []).length;
    for (const m of catalog.models) {
      if (m.conditionDeductions) deductionOverrides += Object.keys(m.conditionDeductions).length;
      for (const v of m.variants) {
        if (v.conditionDeductions) deductionOverrides += Object.keys(v.conditionDeductions).length;
      }
    }
    return {
      enabledBrands,
      totalBrands: catalog.brands.length,
      enabledModels,
      totalModels: catalog.models.length,
      typesStyles: catalog.phoneTypes.length + catalog.phoneStyles.length,
      rulesAndOffers: catalog.priceRules.length + offerModels,
      deductionOverrides,
    };
  }, [catalog]);

  // Handlers
  const handleAddBrand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBrandName.trim()) return;
    setCatalog(upsertBrand({ name: newBrandName, logoUrl: newBrandLogo, enabled: true }));
    setNewBrandName('');
    setNewBrandLogo('');
    onNotify('Brand added to catalogue');
  };

  const handleSaveBrandEdit = (brandId: string) => {
    if (!editBrandName.trim()) return;
    setCatalog(upsertBrand({ id: brandId, name: editBrandName, logoUrl: editBrandLogo }));
    setEditingBrandId(null);
    onNotify('Brand updated');
  };

  const handleSaveModel = (
    modelData: Omit<CatalogPhoneModel, 'id' | 'storageOptions'> & { id?: string }
  ) => {
    setCatalog(upsertModel(modelData));
    setEditorOpen(false);
    setEditingModel(null);
    onNotify(modelData.id ? 'Model updated across site' : 'New model added to catalogue');
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    const regularNum = ruleRegularPrice.trim() ? Number(ruleRegularPrice) : null;
    const reducedNum = ruleReducedPrice.trim() ? Number(ruleReducedPrice) : null;
    setCatalog(
      upsertPriceRule({
        label: ruleLabel.trim() || undefined,
        brandId: ruleBrandId,
        modelId: ruleModelId || undefined,
        variantId: ruleVariantId || undefined,
        typeId: ruleTypeId || undefined,
        styleId: ruleStyleId || undefined,
        regularPriceAed: regularNum,
        priceAdjustmentAed: Number(ruleAdj) || 0,
        reducedPriceAed: reducedNum,
        offerLabel: ruleOfferLabel.trim() || undefined,
        enabled: true,
      })
    );
    setRuleLabel('');
    setRuleRegularPrice('');
    setRuleAdj('0');
    setRuleReducedPrice('');
    setRuleOfferLabel('');
    onNotify('Pricing rule saved');
  };

  const ruleBrandModels = useMemo(
    () => catalog.models.filter((m) => m.brandId === ruleBrandId),
    [catalog.models, ruleBrandId]
  );
  const selectedRuleModel = useMemo(
    () => ruleBrandModels.find((m) => m.id === ruleModelId) ?? null,
    [ruleBrandModels, ruleModelId]
  );

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E4E7EC] bg-white p-4">
          <p className="text-xs text-[#6B7280]">Available brands</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[#111827] tabular-nums">
            {stats.enabledBrands}{' '}
            <span className="text-xs font-normal text-[#6B7280]">/ {stats.totalBrands}</span>
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white p-4">
          <p className="text-xs text-[#6B7280]">Available models</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[#111827] tabular-nums">
            {stats.enabledModels}{' '}
            <span className="text-xs font-normal text-[#6B7280]">/ {stats.totalModels}</span>
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white p-4">
          <p className="text-xs text-[#6B7280]">Types &amp; styles</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[#111827] tabular-nums">
            {stats.typesStyles}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white p-4">
          <p className="text-xs text-[#6B7280]">Price rules &amp; offers</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[#0B6499] tabular-nums">
            {stats.rulesAndOffers}
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E7EC] bg-white p-2.5">
        <div className="flex flex-wrap gap-1">
          {(
            [
              { id: 'models', label: `Models & Variants (${catalog.models.length})` },
              {
                id: 'deductions',
                label:
                  stats.deductionOverrides > 0
                    ? `Condition Deductions (${stats.deductionOverrides})`
                    : 'Condition Deductions',
              },
              { id: 'brands', label: `Brands (${catalog.brands.length})` },
              { id: 'options', label: 'Types, Styles & Defaults' },
              { id: 'rules', label: 'Price Rules & Calculator' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`cursor-pointer rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                subTab === t.id
                  ? 'bg-[#111827] text-white'
                  : 'text-[#4B5563] hover:bg-[#F4F6F8] hover:text-[#111827]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#4B5563] hover:border-[#0E74B0] hover:text-[#111827]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset defaults</span>
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setCatalog(resetCatalogToDefault());
                setConfirmReset(false);
                onNotify('Catalogue reset to default items');
              }}
              className="h-8 cursor-pointer rounded-lg bg-[#B91C1C] px-3 text-xs font-medium text-white"
            >
              Confirm reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="h-8 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs text-[#4B5563]"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* ================= TAB: CONDITION DEDUCTIONS ================= */}
      {subTab === 'deductions' && (
        <AdminDeductionsPanel
          catalog={catalog}
          onCatalogChange={setCatalog}
          onNotify={onNotify}
        />
      )}

      {/* ================= TAB: BRANDS ================= */}
      {subTab === 'brands' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddBrand}
            className="flex flex-wrap items-end gap-3 rounded-xl border border-[#E4E7EC] bg-white p-4"
          >
            <div className="min-w-[180px] flex-1">
              <label htmlFor="new-brand-name" className="block text-xs font-medium text-[#4B5563]">
                Add new phone brand
              </label>
              <input
                id="new-brand-name"
                type="text"
                value={newBrandName}
                onChange={(e) => setNewBrandName(e.target.value)}
                placeholder="e.g. Honor, Huawei, Sony"
                className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm focus:border-[#0E74B0]"
              />
            </div>
            <div className="min-w-[200px] flex-1">
              <label htmlFor="new-brand-logo" className="block text-xs font-medium text-[#4B5563]">
                Logo URL (optional)
              </label>
              <input
                id="new-brand-logo"
                type="text"
                value={newBrandLogo}
                onChange={(e) => setNewBrandLogo(e.target.value)}
                placeholder="https://... or leave blank for wordmark"
                className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-xs"
              />
            </div>
            <button
              type="submit"
              className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white hover:bg-[#0B5E90]"
            >
              <Plus className="h-4 w-4" />
              <span>Add brand</span>
            </button>
          </form>

          <section className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] font-medium text-[#6B7280]">
                    <th className="px-4 py-3">Brand</th>
                    <th className="px-4 py-3">Models</th>
                    <th className="px-4 py-3">Availability</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {catalog.brands.map((brand) => {
                    const modelCount = catalog.models.filter((m) => m.brandId === brand.id).length;
                    const isEditing = editingBrandId === brand.id;
                    return (
                      <tr key={brand.id} className="hover:bg-[#F8F9FA]">
                        <td className="px-4 py-3">
                          {isEditing ? (
                            <div className="flex flex-wrap gap-2">
                              <input
                                type="text"
                                value={editBrandName}
                                onChange={(e) => setEditBrandName(e.target.value)}
                                className="h-8 rounded-lg border border-[#0E74B0] px-2.5 text-xs"
                              />
                              <input
                                type="text"
                                value={editBrandLogo}
                                onChange={(e) => setEditBrandLogo(e.target.value)}
                                placeholder="Logo URL (opt.)"
                                className="h-8 rounded-lg border border-[#E4E7EC] px-2.5 font-mono text-xs"
                              />
                            </div>
                          ) : (
                            <div>
                              <p className="font-medium text-[#111827]">{brand.name}</p>
                              <p className="font-mono text-[11px] text-[#6B7280]">{brand.id}</p>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[#4B5563]">{modelCount}</td>
                        <td className="px-4 py-3">
                          <label className="inline-flex cursor-pointer items-center gap-2">
                            <input
                              type="checkbox"
                              checked={brand.enabled}
                              onChange={(e) => {
                                setCatalog(toggleBrandEnabled(brand.id, e.target.checked));
                                onNotify(
                                  `${brand.name} ${e.target.checked ? 'enabled' : 'hidden'} for customers`
                                );
                              }}
                              className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                            />
                            <span
                              className={
                                brand.enabled
                                  ? 'font-medium text-[#047857]'
                                  : 'font-medium text-[#6B7280]'
                              }
                            >
                              {brand.enabled ? 'Visible' : 'Hidden'}
                            </span>
                          </label>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {isEditing ? (
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleSaveBrandEdit(brand.id)}
                                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#0E74B0] px-2.5 text-white"
                              >
                                <Check className="h-3.5 w-3.5" /> Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingBrandId(null)}
                                className="h-8 cursor-pointer rounded-lg border border-[#E4E7EC] px-2.5 text-[#4B5563]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : confirmDeleteBrandId === brand.id ? (
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setCatalog(deleteBrand(brand.id, false));
                                  setConfirmDeleteBrandId(null);
                                  onNotify(`Removed brand ${brand.name}`);
                                }}
                                className="h-8 cursor-pointer rounded-lg bg-[#B91C1C] px-2.5 text-white"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBrandId(null)}
                                className="h-8 cursor-pointer rounded-lg border border-[#E4E7EC] px-2.5"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBrandId(brand.id);
                                  setEditBrandName(brand.name);
                                  setEditBrandLogo(brand.logoUrl ?? '');
                                }}
                                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#E4E7EC] bg-white px-2.5 hover:border-[#0E74B0]"
                              >
                                <Pencil className="h-3.5 w-3.5" /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBrandId(brand.id)}
                                className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] px-2 text-[#B91C1C]"
                                aria-label={`Delete ${brand.name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ================= TAB: MODELS & VARIANTS ================= */}
      {subTab === 'models' && (
        <section className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
          <div className="flex flex-col gap-3 border-b border-[#E4E7EC] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder="Search models..."
                  className="h-9 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] pr-3 pl-9 text-xs focus:border-[#0E74B0] focus:bg-white"
                />
              </div>

              <select
                aria-label="Filter models by brand"
                value={modelBrandFilter}
                onChange={(e) => setModelBrandFilter(e.target.value)}
                className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 text-xs font-medium"
              >
                <option value="all">All brands</option>
                {catalog.brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter models by availability"
                value={modelAvailFilter}
                onChange={(e) =>
                  setModelAvailFilter(e.target.value as 'all' | 'enabled' | 'hidden')
                }
                className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 text-xs font-medium"
              >
                <option value="all">All statuses</option>
                <option value="enabled">Available</option>
                <option value="hidden">Hidden</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowBulkPanel((v) => !v)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
              >
                <span>Bulk adjust / CSV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingModel(null);
                  setEditorOpen(true);
                }}
                className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white hover:bg-[#0B5E90]"
              >
                <Plus className="h-4 w-4" />
                <span>Add model</span>
              </button>
            </div>
          </div>

          {showBulkPanel && (
            <div className="border-b border-[#E4E7EC] bg-[#F8F9FA] p-4 space-y-3">
              <div className="flex flex-wrap items-end gap-2.5 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-[#4B5563]">Brand scope</label>
                  <select
                    value={bulkBrandId}
                    onChange={(e) => setBulkBrandId(e.target.value)}
                    className="mt-1 h-8 rounded-lg border border-[#E4E7EC] bg-white px-2.5"
                  >
                    <option value="all">All brands</option>
                    {catalog.brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#4B5563]">Target</label>
                  <select
                    value={bulkTarget}
                    onChange={(e) => setBulkTarget(e.target.value as 'base' | 'offer')}
                    className="mt-1 h-8 rounded-lg border border-[#E4E7EC] bg-white px-2.5"
                  >
                    <option value="base">Regular base price</option>
                    <option value="offer">Bonus / reduced offer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#4B5563]">Adjustment</label>
                  <select
                    value={bulkMode}
                    onChange={(e) => setBulkMode(e.target.value as 'fixed_aed' | 'percent')}
                    className="mt-1 h-8 rounded-lg border border-[#E4E7EC] bg-white px-2.5"
                  >
                    <option value="fixed_aed">Fixed AED (+/-)</option>
                    <option value="percent">Percent (%)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#4B5563]">Amount</label>
                  <input
                    type="number"
                    value={bulkValue}
                    onChange={(e) => setBulkValue(e.target.value)}
                    className="mt-1 h-8 w-24 rounded-lg border border-[#E4E7EC] bg-white px-2 font-mono"
                  />
                </div>
                {bulkTarget === 'offer' && (
                  <div>
                    <label className="block text-[11px] font-medium text-[#4B5563]">Offer label</label>
                    <input
                      value={bulkOfferLabel}
                      onChange={(e) => setBulkOfferLabel(e.target.value)}
                      placeholder="e.g. Weekend Bonus"
                      className="mt-1 h-8 w-36 rounded-lg border border-[#E4E7EC] bg-white px-2"
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const num = Number(bulkValue);
                    if (!Number.isFinite(num) || num === 0) return;
                    const res = bulkAdjustCatalogPrices({
                      brandId: bulkBrandId,
                      target: bulkTarget,
                      mode: bulkMode,
                      value: num,
                      offerLabel: bulkOfferLabel,
                    });
                    setCatalog(res.state);
                    onNotify(`Adjusted ${res.updatedCount} models`);
                  }}
                  className="h-8 cursor-pointer rounded-lg bg-[#111827] px-3 font-medium text-white hover:bg-[#0E74B0]"
                >
                  Apply bulk adjust
                </button>
                <div className="ml-auto flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const csv = exportCatalogPricesCsv();
                      triggerFileDownload('arsouq-price-sheet.csv', csv, 'text/csv;charset=utf-8;');
                      onNotify('Exported price sheet CSV');
                    }}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#E4E7EC] bg-white px-2.5 font-medium"
                  >
                    <Download className="h-3.5 w-3.5" /> Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => csvImportRef.current?.click()}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#E4E7EC] bg-white px-2.5 font-medium"
                  >
                    <Upload className="h-3.5 w-3.5" /> Import CSV
                  </button>
                  <input
                    ref={csvImportRef}
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      try {
                        const text = await f.text();
                        const res = importCatalogPricesCsv(text);
                        setCatalog(res.state);
                        onNotify(`Updated ${res.updated} models (${res.skipped} skipped)`);
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Invalid CSV file');
                      }
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] font-medium text-[#6B7280]">
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3">Brand</th>
                  <th className="px-4 py-3 text-right">Base Price</th>
                  <th className="px-4 py-3">Variants</th>
                  <th className="px-4 py-3">Available</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {filteredModels.map((model) => {
                  const brand = catalog.brands.find((b) => b.id === model.brandId);
                  const hasOffer = typeof model.reducedPriceAed === 'number';
                  return (
                    <tr key={model.id} className="hover:bg-[#F8F9FA]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={model.image}
                            alt={model.name}
                            className="h-9 w-9 shrink-0 rounded-lg border border-[#E4E7EC] bg-white object-contain p-0.5"
                            loading="lazy"
                          />
                          <div>
                            <p className="font-medium text-[#111827]">{model.name}</p>
                            <p className="text-[11px] text-[#6B7280]">
                              {model.series} · {model.releaseYear}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-[#111827]">
                          {brand?.name ?? model.brandId}
                        </span>
                        {brand && !brand.enabled && (
                          <span className="ml-1.5 text-[10px] text-[#B45309]">(Brand hidden)</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {inlinePriceId === model.id ? (
                          <div className="inline-flex flex-col items-end gap-1">
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={50}
                                step={10}
                                value={inlineBase}
                                onChange={(e) => setInlineBase(e.target.value)}
                                aria-label="Regular base AED"
                                placeholder="Base"
                                className="h-7 w-20 rounded border border-[#0E74B0] bg-white px-1.5 text-right text-[11px]"
                              />
                              <input
                                type="number"
                                min={50}
                                step={10}
                                value={inlineOffer}
                                onChange={(e) => setInlineOffer(e.target.value)}
                                aria-label="Offer AED"
                                placeholder="Offer"
                                className="h-7 w-20 rounded border border-[#E4E7EC] bg-white px-1.5 text-right text-[11px]"
                              />
                            </div>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const b = Number(inlineBase);
                                  const o = inlineOffer.trim() === '' ? null : Number(inlineOffer);
                                  setCatalog(
                                    quickUpdateModelPricing(model.id, {
                                      basePriceAed: Number.isFinite(b) ? b : model.basePriceAed,
                                      reducedPriceAed: o,
                                    })
                                  );
                                  setInlinePriceId(null);
                                  onNotify(`Updated pricing for ${model.name}`);
                                }}
                                className="inline-flex h-6 cursor-pointer items-center gap-0.5 rounded bg-[#0E74B0] px-2 text-[10px] text-white"
                              >
                                <Check className="h-3 w-3" /> Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setInlinePriceId(null)}
                                className="h-6 cursor-pointer rounded border border-[#E4E7EC] bg-white px-2 text-[10px]"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setInlinePriceId(model.id);
                              setInlineBase(String(model.basePriceAed));
                              setInlineOffer(
                                typeof model.reducedPriceAed === 'number'
                                  ? String(model.reducedPriceAed)
                                  : ''
                              );
                            }}
                            title="Click to quick-edit price"
                            className="cursor-pointer rounded px-1.5 py-0.5 text-right hover:bg-[#EFF7FC]"
                          >
                            {hasOffer ? (
                              <div>
                                <p className="text-[11px] text-[#9CA3AF] line-through">
                                  {formatAed(model.basePriceAed)}
                                </p>
                                <p
                                  className={`font-semibold ${
                                    model.reducedPriceAed! > model.basePriceAed
                                      ? 'text-[#047857]'
                                      : 'text-[#B45309]'
                                  }`}
                                >
                                  {formatAed(model.reducedPriceAed!)}
                                </p>
                                <span
                                  className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] ${
                                    model.reducedPriceAed! > model.basePriceAed
                                      ? 'bg-[#F2FBF7] text-[#047857]'
                                      : 'bg-[#FEF9F2] text-[#B45309]'
                                  }`}
                                >
                                  <Sparkles className="h-2.5 w-2.5" />
                                  {model.offerLabel ||
                                    (model.reducedPriceAed! > model.basePriceAed
                                      ? 'Bonus'
                                      : 'Updated')}
                                </span>
                              </div>
                            ) : (
                              <span className="font-medium text-[#111827] underline decoration-dotted decoration-[#CBD5E1] underline-offset-4">
                                {formatAed(model.basePriceAed)}
                              </span>
                            )}
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {model.variants.map((v) => (
                            <span
                              key={v.id}
                              className={`rounded border px-2 py-0.5 font-mono text-[10.5px] ${
                                v.enabled
                                  ? 'border-[#E4E7EC] bg-[#F8F9FA] text-[#111827]'
                                  : 'border-dashed border-[#D1D5DB] bg-white text-[#9CA3AF] line-through'
                              }`}
                            >
                              {v.capacity}
                              {typeof v.reducedPriceAed === 'number' ? ' ★' : ''}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <label className="inline-flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={model.enabled}
                            onChange={(e) => {
                              setCatalog(toggleModelEnabled(model.id, e.target.checked));
                              onNotify(
                                `${model.name} ${e.target.checked ? 'visible' : 'hidden'} to customers`
                              );
                            }}
                            className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                          />
                          <span className={model.enabled ? 'text-[#047857]' : 'text-[#6B7280]'}>
                            {model.enabled ? 'Yes' : 'No'}
                          </span>
                        </label>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {confirmDeleteModelId === model.id ? (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setCatalog(deleteModel(model.id));
                                setConfirmDeleteModelId(null);
                                onNotify(`Deleted ${model.name}`);
                              }}
                              className="h-8 cursor-pointer rounded-lg bg-[#B91C1C] px-2.5 text-white"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteModelId(null)}
                              className="h-8 cursor-pointer rounded-lg border border-[#E4E7EC] px-2"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingModel(model);
                                setEditorOpen(true);
                              }}
                              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#E4E7EC] bg-white px-2.5 font-medium hover:border-[#0E74B0]"
                            >
                              <Pencil className="h-3.5 w-3.5" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteModelId(model.id)}
                              aria-label={`Delete ${model.name}`}
                              className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] px-2 text-[#B91C1C]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ================= TAB: TYPES, STYLES & CONDITIONS ================= */}
      {subTab === 'options' && (
        <div className="space-y-5">
          {/* Phone Types */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Phone types
            </h2>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              e.g. Standard (Unlocked), UAE / TDRA Spec, Dual SIM, eSIM Only
            </p>
            <div className="mt-3 space-y-2">
              {catalog.phoneTypes.map((t) => {
                const isEditing = editingTypeId === t.id;
                return (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3.5 py-2.5 text-xs"
                  >
                    {isEditing ? (
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        <input
                          value={editTypeDraft.name}
                          onChange={(e) => setEditTypeDraft((p) => ({ ...p, name: e.target.value }))}
                          className="h-8 rounded border border-[#0E74B0] bg-white px-2 text-xs"
                        />
                        <input
                          value={editTypeDraft.description}
                          onChange={(e) =>
                            setEditTypeDraft((p) => ({ ...p, description: e.target.value }))
                          }
                          placeholder="Description"
                          className="h-8 flex-1 rounded border border-[#E4E7EC] bg-white px-2 text-xs"
                        />
                        <input
                          type="number"
                          step={10}
                          value={editTypeDraft.adj}
                          onChange={(e) => setEditTypeDraft((p) => ({ ...p, adj: e.target.value }))}
                          className="h-8 w-24 rounded border border-[#E4E7EC] bg-white px-2 font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setCatalog(
                              upsertPhoneType({
                                id: t.id,
                                name: editTypeDraft.name,
                                description: editTypeDraft.description,
                                priceAdjustmentAed: Number(editTypeDraft.adj) || 0,
                              })
                            );
                            setEditingTypeId(null);
                            onNotify('Phone type updated');
                          }}
                          className="h-8 cursor-pointer rounded bg-[#0E74B0] px-2.5 text-white"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTypeId(null)}
                          className="h-8 cursor-pointer rounded border border-[#E4E7EC] bg-white px-2"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <div>
                          <span className="font-semibold text-[#111827]">{t.name}</span>
                          {t.description && (
                            <span className="ml-2 text-[#6B7280]">{t.description}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-semibold text-[#111827]">
                            {t.priceAdjustmentAed > 0
                              ? `+${formatAed(t.priceAdjustmentAed)}`
                              : t.priceAdjustmentAed < 0
                                ? `-${formatAed(Math.abs(t.priceAdjustmentAed))}`
                                : 'AED 0'}
                          </span>
                          <label className="flex cursor-pointer items-center gap-1">
                            <input
                              type="checkbox"
                              checked={t.enabled}
                              onChange={(e) =>
                                setCatalog(
                                  upsertPhoneType({
                                    ...t,
                                    enabled: e.target.checked,
                                  })
                                )
                              }
                              className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                            />
                            <span>{t.enabled ? 'On' : 'Off'}</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTypeId(t.id);
                              setEditTypeDraft({
                                name: t.name,
                                description: t.description,
                                adj: String(t.priceAdjustmentAed),
                              });
                            }}
                            className="cursor-pointer rounded border border-[#E4E7EC] bg-white p-1"
                            aria-label={`Edit ${t.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCatalog(deletePhoneType(t.id));
                              onNotify(`Deleted phone type ${t.name}`);
                            }}
                            className="cursor-pointer rounded border border-[#F3C5C5] bg-[#FEF2F2] p-1 text-[#B91C1C]"
                            aria-label={`Delete ${t.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <input
                value={newTypeName}
                onChange={(e) => setNewTypeName(e.target.value)}
                placeholder="New phone type name"
                className="h-9 flex-1 rounded-lg border border-[#E4E7EC] px-3 text-xs"
              />
              <input
                value={newTypeDesc}
                onChange={(e) => setNewTypeDesc(e.target.value)}
                placeholder="Short description"
                className="h-9 flex-1 rounded-lg border border-[#E4E7EC] px-3 text-xs"
              />
              <input
                type="number"
                step={10}
                value={newTypeAdj}
                onChange={(e) => setNewTypeAdj(e.target.value)}
                placeholder="+/- AED"
                className="h-9 w-28 rounded-lg border border-[#E4E7EC] px-3 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newTypeName.trim()) return;
                  setCatalog(
                    upsertPhoneType({
                      name: newTypeName,
                      description: newTypeDesc,
                      priceAdjustmentAed: Number(newTypeAdj) || 0,
                      enabled: true,
                    })
                  );
                  setNewTypeName('');
                  setNewTypeDesc('');
                  setNewTypeAdj('0');
                  onNotify('Phone type added');
                }}
                className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg bg-[#0E74B0] px-3.5 text-xs font-medium text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add type
              </button>
            </div>
          </section>

          {/* Phone Styles */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Phone styles
            </h2>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              e.g. Standard Finish, Pro / Titanium Edition, Foldable / Flip, Special Edition
            </p>
            <div className="mt-3 space-y-2">
              {catalog.phoneStyles.map((s) => {
                const isEditing = editingStyleId === s.id;
                return (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3.5 py-2.5 text-xs"
                  >
                    {isEditing ? (
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        <input
                          value={editStyleDraft.name}
                          onChange={(e) => setEditStyleDraft((p) => ({ ...p, name: e.target.value }))}
                          className="h-8 rounded border border-[#0E74B0] bg-white px-2 text-xs"
                        />
                        <input
                          value={editStyleDraft.description}
                          onChange={(e) =>
                            setEditStyleDraft((p) => ({ ...p, description: e.target.value }))
                          }
                          placeholder="Description"
                          className="h-8 flex-1 rounded border border-[#E4E7EC] bg-white px-2 text-xs"
                        />
                        <input
                          type="number"
                          step={10}
                          value={editStyleDraft.adj}
                          onChange={(e) => setEditStyleDraft((p) => ({ ...p, adj: e.target.value }))}
                          className="h-8 w-24 rounded border border-[#E4E7EC] bg-white px-2 font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setCatalog(
                              upsertPhoneStyle({
                                id: s.id,
                                name: editStyleDraft.name,
                                description: editStyleDraft.description,
                                priceAdjustmentAed: Number(editStyleDraft.adj) || 0,
                              })
                            );
                            setEditingStyleId(null);
                            onNotify('Phone style updated');
                          }}
                          className="h-8 cursor-pointer rounded bg-[#0E74B0] px-2.5 text-white"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingStyleId(null)}
                          className="h-8 cursor-pointer rounded border border-[#E4E7EC] bg-white px-2"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <div>
                          <span className="font-semibold text-[#111827]">{s.name}</span>
                          {s.description && (
                            <span className="ml-2 text-[#6B7280]">{s.description}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-semibold text-[#111827]">
                            {s.priceAdjustmentAed > 0
                              ? `+${formatAed(s.priceAdjustmentAed)}`
                              : s.priceAdjustmentAed < 0
                                ? `-${formatAed(Math.abs(s.priceAdjustmentAed))}`
                                : 'AED 0'}
                          </span>
                          <label className="flex cursor-pointer items-center gap-1">
                            <input
                              type="checkbox"
                              checked={s.enabled}
                              onChange={(e) =>
                                setCatalog(
                                  upsertPhoneStyle({
                                    ...s,
                                    enabled: e.target.checked,
                                  })
                                )
                              }
                              className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                            />
                            <span>{s.enabled ? 'On' : 'Off'}</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingStyleId(s.id);
                              setEditStyleDraft({
                                name: s.name,
                                description: s.description,
                                adj: String(s.priceAdjustmentAed),
                              });
                            }}
                            className="cursor-pointer rounded border border-[#E4E7EC] bg-white p-1"
                            aria-label={`Edit ${s.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCatalog(deletePhoneStyle(s.id));
                              onNotify(`Deleted phone style ${s.name}`);
                            }}
                            className="cursor-pointer rounded border border-[#F3C5C5] bg-[#FEF2F2] p-1 text-[#B91C1C]"
                            aria-label={`Delete ${s.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <input
                value={newStyleName}
                onChange={(e) => setNewStyleName(e.target.value)}
                placeholder="New phone style name"
                className="h-9 flex-1 rounded-lg border border-[#E4E7EC] px-3 text-xs"
              />
              <input
                value={newStyleDesc}
                onChange={(e) => setNewStyleDesc(e.target.value)}
                placeholder="Short description"
                className="h-9 flex-1 rounded-lg border border-[#E4E7EC] px-3 text-xs"
              />
              <input
                type="number"
                step={10}
                value={newStyleAdj}
                onChange={(e) => setNewStyleAdj(e.target.value)}
                placeholder="+/- AED"
                className="h-9 w-28 rounded-lg border border-[#E4E7EC] px-3 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newStyleName.trim()) return;
                  setCatalog(
                    upsertPhoneStyle({
                      name: newStyleName,
                      description: newStyleDesc,
                      priceAdjustmentAed: Number(newStyleAdj) || 0,
                      enabled: true,
                    })
                  );
                  setNewStyleName('');
                  setNewStyleDesc('');
                  setNewStyleAdj('0');
                  onNotify('Phone style added');
                }}
                className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg bg-[#0E74B0] px-3.5 text-xs font-medium text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add style
              </button>
            </div>
          </section>

          {/* Condition Tiers */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Condition tiers &amp; deductions
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {catalog.conditionTiers.map((tier) => {
                const isEditing = editingTierId === tier.id;
                return (
                  <div
                    key={tier.id}
                    className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-semibold text-[#111827]">
                        <span
                          style={{ backgroundColor: tier.indicatorHex }}
                          className="h-2 w-2 rounded-full"
                        />
                        {tier.title}
                      </span>
                      <label className="flex cursor-pointer items-center gap-1 text-[11px]">
                        <input
                          type="checkbox"
                          checked={tier.enabled}
                          onChange={(e) =>
                            setCatalog(updateConditionTier(tier.id, { enabled: e.target.checked }))
                          }
                          className="h-3.5 w-3.5 cursor-pointer accent-[#0E74B0]"
                        />
                        <span>On</span>
                      </label>
                    </div>
                    {isEditing ? (
                      <div className="mt-2 flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          step={10}
                          value={tierDedDraft}
                          onChange={(e) => setTierDedDraft(e.target.value)}
                          className="h-8 w-full rounded border border-[#0E74B0] bg-white px-2 font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setCatalog(
                              updateConditionTier(tier.id, {
                                deductionAed: Number(tierDedDraft) || 0,
                              })
                            );
                            setEditingTierId(null);
                            onNotify('Condition deduction updated');
                          }}
                          className="h-8 cursor-pointer rounded bg-[#0E74B0] px-2 text-white"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTierId(null)}
                          className="h-8 cursor-pointer rounded border border-[#E4E7EC] bg-white px-1.5"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="mt-2 flex items-center justify-between">
                        <span className="font-mono font-semibold text-[#111827]">
                          {tier.deductionAed ? `-${formatAed(tier.deductionAed)}` : 'AED 0'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTierId(tier.id);
                            setTierDedDraft(String(tier.deductionAed ?? 0));
                          }}
                          className="cursor-pointer rounded border border-[#E4E7EC] bg-white px-2 py-0.5 text-[11px] hover:border-[#0E74B0]"
                        >
                          Edit
                        </button>
                      </div>
                    )}
                    <p className="mt-1 text-[11px] text-[#6B7280]">{tier.summary}</p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ================= TAB: PRICING RULES & CALCULATOR ================= */}
      {subTab === 'rules' && (
        <div className="space-y-5">
          {/* Live Price Preview Calculator */}
          <section className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] bg-[#F8F9FA] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Calculator className="h-4 w-4 text-[#4B5563]" />
                <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                  Live price preview calculator
                </h2>
              </div>
              {activeCalcModel && (
                <button
                  type="button"
                  onClick={() =>
                    onCreateOrderFromQuote({
                      brandId: activeCalcModel.brandId,
                      modelId: activeCalcModel.id,
                      storage: activeCalcVariant?.capacity ?? '128 GB',
                      conditionId: calcConditionId,
                      quantity: calcQty,
                    })
                  }
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#0E74B0] px-3 text-xs font-medium text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Log inquiry from quote
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 p-5 lg:grid-cols-12">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-8">
                <select
                  aria-label="Brand"
                  value={calcBrandId}
                  onChange={(e) => {
                    const nb = e.target.value;
                    setCalcBrandId(nb);
                    const first = catalog.models.find((m) => m.brandId === nb);
                    setCalcModelId(first?.id ?? '');
                    setCalcVariantId(first?.variants[0]?.id ?? '');
                  }}
                  className="h-9 rounded-lg border border-[#E4E7EC] px-3 text-xs"
                >
                  {catalog.brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Model"
                  value={activeCalcModel?.id ?? ''}
                  onChange={(e) => {
                    setCalcModelId(e.target.value);
                    const m = catalog.models.find((x) => x.id === e.target.value);
                    setCalcVariantId(m?.variants[0]?.id ?? '');
                  }}
                  className="h-9 rounded-lg border border-[#E4E7EC] px-3 text-xs"
                >
                  {calcBrandModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Variant"
                  value={activeCalcVariant?.id ?? ''}
                  onChange={(e) => setCalcVariantId(e.target.value)}
                  className="h-9 rounded-lg border border-[#E4E7EC] px-3 text-xs"
                >
                  {(activeCalcModel?.variants ?? []).map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.capacity}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Phone type"
                  value={calcTypeId}
                  onChange={(e) => setCalcTypeId(e.target.value)}
                  className="h-9 rounded-lg border border-[#E4E7EC] px-3 text-xs"
                >
                  <option value="">No type adjustment</option>
                  {catalog.phoneTypes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.priceAdjustmentAed >= 0 ? '+' : ''}
                      {t.priceAdjustmentAed})
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Phone style"
                  value={calcStyleId}
                  onChange={(e) => setCalcStyleId(e.target.value)}
                  className="h-9 rounded-lg border border-[#E4E7EC] px-3 text-xs"
                >
                  <option value="">No style adjustment</option>
                  {catalog.phoneStyles.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.priceAdjustmentAed >= 0 ? '+' : ''}
                      {s.priceAdjustmentAed})
                    </option>
                  ))}
                </select>

                <div className="flex gap-2">
                  <select
                    aria-label="Condition"
                    value={calcConditionId}
                    onChange={(e) => setCalcConditionId(e.target.value as ConditionId)}
                    className="h-9 flex-1 rounded-lg border border-[#E4E7EC] px-2 text-xs"
                  >
                    {catalog.conditionTiers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={MAX_PHONES_PER_ORDER}
                    value={calcQty}
                    onChange={(e) =>
                      setCalcQty(
                        Math.min(MAX_PHONES_PER_ORDER, Math.max(1, Number(e.target.value) || 1))
                      )
                    }
                    className="h-9 w-16 rounded-lg border border-[#E4E7EC] px-2 text-center font-mono text-xs"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-4 lg:col-span-4">
                {calcValuation.hasSpecialOffer && (
                  <p className="text-[11px] text-[#6B7280]">
                    Regular:{' '}
                    <span className="font-mono line-through">
                      {formatAed(calcValuation.regularUnitPriceAed)}
                    </span>{' '}
                    <span className="font-semibold text-[#047857]">
                      ({calcValuation.offerLabel || 'Special Offer'})
                    </span>
                  </p>
                )}
                <p className="font-['Plus_Jakarta_Sans'] text-2xl font-semibold text-[#111827] tabular-nums">
                  {formatAed(calcValuation.finalEstimateAed)}
                </p>
                <p className="font-mono text-[11px] text-[#0B6499]">
                  {formatAed(calcValuation.unitEstimateAed)} / unit × {calcValuation.quantity}
                </p>
                <p className="mt-1.5 border-t border-[#E4E7EC] pt-1.5 text-[11px] font-medium text-[#4B5563]">
                  Deduction:{' '}
                  <span className="font-mono font-semibold text-[#111827]">
                    {calcValuation.isAgentQuote
                      ? 'Agent review'
                      : calcValuation.deductionAed > 0
                        ? `-${formatAed(calcValuation.deductionAed)}`
                        : 'No deduction'}
                  </span>
                  {calcValuation.deductionSourceLabel && (
                    <span className="text-[#6B7280]"> · {calcValuation.deductionSourceLabel}</span>
                  )}
                </p>
              </div>
            </div>
          </section>

          {/* Add Price Rule Form */}
          <form
            onSubmit={handleAddRule}
            className="rounded-xl border border-[#E4E7EC] bg-white p-5 space-y-3"
          >
            <div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Add combination price rule / special offer
              </h2>
              <p className="text-xs text-[#6B7280]">
                Override regular price, adjustment, or set a reduced offer price by brand, model, variant, type, and style
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
              <select
                value={ruleBrandId}
                onChange={(e) => {
                  setRuleBrandId(e.target.value);
                  setRuleModelId('');
                  setRuleVariantId('');
                }}
                aria-label="Rule brand"
                className="h-9 rounded-lg border border-[#E4E7EC] px-2.5 text-xs"
              >
                {catalog.brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <select
                value={ruleModelId}
                onChange={(e) => {
                  setRuleModelId(e.target.value);
                  setRuleVariantId('');
                }}
                aria-label="Rule model"
                className="h-9 rounded-lg border border-[#E4E7EC] px-2.5 text-xs"
              >
                <option value="">All models</option>
                {ruleBrandModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <select
                value={ruleVariantId}
                onChange={(e) => setRuleVariantId(e.target.value)}
                aria-label="Rule variant"
                className="h-9 rounded-lg border border-[#E4E7EC] px-2.5 text-xs"
              >
                <option value="">All variants</option>
                {(selectedRuleModel?.variants ?? []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.capacity}
                  </option>
                ))}
              </select>
              <select
                value={ruleTypeId}
                onChange={(e) => setRuleTypeId(e.target.value)}
                aria-label="Rule phone type"
                className="h-9 rounded-lg border border-[#E4E7EC] px-2.5 text-xs"
              >
                <option value="">All types</option>
                {catalog.phoneTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <select
                value={ruleStyleId}
                onChange={(e) => setRuleStyleId(e.target.value)}
                aria-label="Rule phone style"
                className="h-9 rounded-lg border border-[#E4E7EC] px-2.5 text-xs"
              >
                <option value="">All styles</option>
                {catalog.phoneStyles.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <input
                value={ruleLabel}
                onChange={(e) => setRuleLabel(e.target.value)}
                placeholder="Rule label (optional)"
                className="h-9 rounded-lg border border-[#E4E7EC] px-3 text-xs"
              />
              <input
                type="number"
                step={10}
                value={ruleRegularPrice}
                onChange={(e) => setRuleRegularPrice(e.target.value)}
                placeholder="Exact regular AED (opt.)"
                className="h-9 rounded-lg border border-[#E4E7EC] px-3 font-mono text-xs"
              />
              <input
                type="number"
                step={10}
                value={ruleAdj}
                onChange={(e) => setRuleAdj(e.target.value)}
                placeholder="+/- AED adj."
                className="h-9 rounded-lg border border-[#E4E7EC] px-3 font-mono text-xs"
              />
              <input
                type="number"
                step={10}
                value={ruleReducedPrice}
                onChange={(e) => setRuleReducedPrice(e.target.value)}
                placeholder="Reduced offer AED (opt.)"
                className="h-9 rounded-lg border border-[#E4E7EC] px-3 font-mono text-xs"
              />
              <input
                value={ruleOfferLabel}
                onChange={(e) => setRuleOfferLabel(e.target.value)}
                placeholder="Offer badge (e.g. Promo)"
                className="h-9 rounded-lg border border-[#E4E7EC] px-3 text-xs"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white hover:bg-[#0B5E90]"
              >
                <Plus className="h-4 w-4" /> Save price rule
              </button>
            </div>
          </form>

          {/* Existing Price Rules Table */}
          <section className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
            <div className="border-b border-[#E4E7EC] px-5 py-3.5">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Active price rules ({catalog.priceRules.length})
              </h3>
            </div>
            {catalog.priceRules.length === 0 ? (
              <p className="p-8 text-center text-xs text-[#6B7280]">
                No custom combination rules yet. Add one above to set special pricing by brand, model, variant, type, or style.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] font-medium text-[#6B7280]">
                      <th className="px-4 py-3">Match</th>
                      <th className="px-4 py-3">Regular / Adj.</th>
                      <th className="px-4 py-3">Reduced / Offer</th>
                      <th className="px-4 py-3">Enabled</th>
                      <th className="px-4 py-3 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {catalog.priceRules.map((rule) => {
                      const bName = catalog.brands.find((b) => b.id === rule.brandId)?.name ?? rule.brandId;
                      const mName = rule.modelId
                        ? catalog.models.find((m) => m.id === rule.modelId)?.name ?? rule.modelId
                        : 'All models';
                      const tName = rule.typeId
                        ? catalog.phoneTypes.find((t) => t.id === rule.typeId)?.name
                        : null;
                      const sName = rule.styleId
                        ? catalog.phoneStyles.find((s) => s.id === rule.styleId)?.name
                        : null;
                      return (
                        <tr key={rule.id} className="hover:bg-[#F8F9FA]">
                          <td className="px-4 py-3">
                            <p className="font-medium text-[#111827]">
                              {rule.label || `${bName} · ${mName}`}
                            </p>
                            <p className="text-[11px] text-[#6B7280]">
                              {bName} · {mName}
                              {tName ? ` · ${tName}` : ''}
                              {sName ? ` · ${sName}` : ''}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-[#111827]">
                            {rule.regularPriceAed
                              ? formatAed(rule.regularPriceAed)
                              : rule.priceAdjustmentAed
                                ? `${rule.priceAdjustmentAed > 0 ? '+' : ''}${formatAed(rule.priceAdjustmentAed)}`
                                : '—'}
                          </td>
                          <td className="px-4 py-3 font-mono">
                            {rule.reducedPriceAed ? (
                              <span className="font-semibold text-[#047857]">
                                {formatAed(rule.reducedPriceAed)}
                                {rule.offerLabel ? ` (${rule.offerLabel})` : ''}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={rule.enabled}
                              onChange={(e) =>
                                setCatalog(
                                  upsertPriceRule({ ...rule, enabled: e.target.checked })
                                )
                              }
                              className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                            />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setCatalog(deletePriceRule(rule.id));
                                onNotify('Price rule removed');
                              }}
                              className="cursor-pointer rounded border border-[#F3C5C5] bg-[#FEF2F2] p-1.5 text-[#B91C1C]"
                              aria-label="Delete rule"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Model Editor Slide-over */}
      <ModelEditorDrawer
        isOpen={editorOpen}
        editingModel={editingModel}
        brands={catalog.brands}
        phoneTypes={catalog.phoneTypes}
        phoneStyles={catalog.phoneStyles}
        conditionTiers={catalog.conditionTiers}
        onClose={() => {
          setEditorOpen(false);
          setEditingModel(null);
        }}
        onSave={handleSaveModel}
      />
    </div>
  );
};
