import React, { useMemo, useState } from 'react';
import { Calculator, Check, Pencil, Plus, RotateCcw, Search, X } from 'lucide-react';
import { BRANDS, CONDITION_TIERS, PHONE_MODELS } from '../../data/catalog';
import {
  countActiveOverrides,
  getCatalogOverrides,
  getEffectiveModelBasePrice,
  getEffectiveTierDeduction,
  resetAllCatalogOverrides,
  setModelBasePriceOverride,
  setTierDeductionOverride,
} from '../../lib/catalogOverrides';
import { calculateValuation, formatAed } from '../../lib/valuationEngine';
import { MAX_PHONES_PER_ORDER, type BrandId, type ConditionId, type StorageCapacity } from '../../types/buyback';
import type { ManualOrderPrefillQuote } from './ManualOrderDrawer';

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
  const [overrides, setOverrides] = useState(() => getCatalogOverrides());

  // Agent Valuation Calculator state
  const [calcBrandId, setCalcBrandId] = useState<BrandId>('apple');
  const brandModelsForCalc = useMemo(
    () => PHONE_MODELS.filter((m) => m.brandId === calcBrandId),
    [calcBrandId]
  );

  const [calcModelId, setCalcModelId] = useState<string>(PHONE_MODELS[0].id);
  const activeCalcModel = useMemo(
    () =>
      brandModelsForCalc.find((m) => m.id === calcModelId) ??
      brandModelsForCalc[0] ??
      PHONE_MODELS[0],
    [brandModelsForCalc, calcModelId]
  );

  const [calcStorage, setCalcStorage] = useState<StorageCapacity>(
    activeCalcModel.storageOptions[0].capacity
  );
  const validCalcStorage = activeCalcModel.storageOptions.some((s) => s.capacity === calcStorage)
    ? calcStorage
    : activeCalcModel.storageOptions[0].capacity;

  const [calcCondition, setCalcCondition] = useState<ConditionId>('zero-scratch');
  const [calcQty, setCalcQty] = useState<number>(1);

  const calcResult = useMemo(
    () => calculateValuation(activeCalcModel, validCalcStorage, calcCondition, calcQty),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeCalcModel, validCalcStorage, calcCondition, calcQty, overrides]
  );

  // Inline editing state
  const [editingTierId, setEditingTierId] = useState<ConditionId | null>(null);
  const [tierDraft, setTierDraft] = useState('');

  const [editingModelId, setEditingModelId] = useState<string | null>(null);
  const [modelDraft, setModelDraft] = useState('');

  // Catalog table filters
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogBrand, setCatalogBrand] = useState<'all' | BrandId>('all');

  const filteredModels = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return PHONE_MODELS.filter((m) => {
      if (catalogBrand !== 'all' && m.brandId !== catalogBrand) return false;
      if (q) {
        return (
          m.name.toLowerCase().includes(q) ||
          m.series.toLowerCase().includes(q) ||
          m.brandId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [catalogSearch, catalogBrand]);

  const activeOverrideCount = countActiveOverrides(overrides);

  const handleSaveTierDeduction = (tierId: ConditionId) => {
    const num = Number(tierDraft);
    if (Number.isNaN(num) || num < 0) return;
    const next = setTierDeductionOverride(tierId, num);
    setOverrides(next);
    setEditingTierId(null);
    onNotify('Condition tier deduction updated across site');
  };

  const handleResetTier = (tierId: ConditionId) => {
    const next = setTierDeductionOverride(tierId, null);
    setOverrides(next);
    setEditingTierId(null);
    onNotify('Condition tier deduction reset');
  };

  const handleSaveModelPrice = (modelId: string) => {
    const num = Number(modelDraft);
    if (Number.isNaN(num) || num < 100) return;
    const next = setModelBasePriceOverride(modelId, num);
    setOverrides(next);
    setEditingModelId(null);
    onNotify('Catalog base price updated across site');
  };

  const handleResetModel = (modelId: string) => {
    const next = setModelBasePriceOverride(modelId, null);
    setOverrides(next);
    setEditingModelId(null);
    onNotify('Model base price reset');
  };

  const handleResetAll = () => {
    const next = resetAllCatalogOverrides();
    setOverrides(next);
    setEditingModelId(null);
    setEditingTierId(null);
    onNotify('All catalog price overrides reset');
  };

  return (
    <div className="space-y-6">
      {/* Interactive Agent Valuation Calculator */}
      <section className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] bg-[#F8F9FA] px-5 py-4">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
            <div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Agent valuation calculator
              </h2>
              <p className="mt-0.5 text-xs font-normal text-[#6B7280]">
                Live AED quotes using current catalog prices and overrides
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onCreateOrderFromQuote({
                brandId: calcBrandId,
                modelId: activeCalcModel.id,
                storage: validCalcStorage,
                conditionId: calcCondition,
                quantity: calcQty,
              })
            }
            className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E74B0] px-3 text-xs font-medium text-white hover:bg-[#0B5E90]"
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            <span>Create order from quote</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-12">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-8 lg:grid-cols-3">
            <div>
              <label htmlFor="calc-brand" className="block text-xs font-medium text-[#4B5563]">
                Brand
              </label>
              <select
                id="calc-brand"
                value={calcBrandId}
                onChange={(e) => {
                  const nextBrand = e.target.value as BrandId;
                  setCalcBrandId(nextBrand);
                  const first = PHONE_MODELS.find((m) => m.brandId === nextBrand);
                  if (first) {
                    setCalcModelId(first.id);
                    setCalcStorage(first.storageOptions[0].capacity);
                  }
                }}
                className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
              >
                {BRANDS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.deviceCount})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="calc-model" className="block text-xs font-medium text-[#4B5563]">
                Phone model
              </label>
              <select
                id="calc-model"
                value={activeCalcModel.id}
                onChange={(e) => {
                  const nextModel = PHONE_MODELS.find((m) => m.id === e.target.value);
                  setCalcModelId(e.target.value);
                  if (nextModel) {
                    setCalcStorage(nextModel.storageOptions[0].capacity);
                  }
                }}
                className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
              >
                {brandModelsForCalc.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="calc-storage" className="block text-xs font-medium text-[#4B5563]">
                Storage
              </label>
              <select
                id="calc-storage"
                value={validCalcStorage}
                onChange={(e) => setCalcStorage(e.target.value as StorageCapacity)}
                className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
              >
                {activeCalcModel.storageOptions.map((s) => (
                  <option key={s.capacity} value={s.capacity}>
                    {s.capacity} ({s.priceDeltaAed > 0 ? `+AED ${s.priceDeltaAed}` : 'Base'})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="calc-condition" className="block text-xs font-medium text-[#4B5563]">
                Condition tier
              </label>
              <select
                id="calc-condition"
                value={calcCondition}
                onChange={(e) => setCalcCondition(e.target.value as ConditionId)}
                className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
              >
                {CONDITION_TIERS.map((tier) => {
                  const effDed = getEffectiveTierDeduction(tier, overrides) ?? 0;
                  return (
                    <option key={tier.id} value={tier.id}>
                      {tier.title} ({effDed === 0 ? 'No deduction' : `-AED ${effDed}`}) —{' '}
                      {tier.summary}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label htmlFor="calc-qty" className="block text-xs font-medium text-[#4B5563]">
                Quantity
              </label>
              <input
                id="calc-qty"
                type="number"
                min={1}
                max={MAX_PHONES_PER_ORDER}
                value={calcQty}
                onChange={(e) =>
                  setCalcQty(
                    Math.min(MAX_PHONES_PER_ORDER, Math.max(1, parseInt(e.target.value, 10) || 1))
                  )
                }
                className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm text-[#111827] tabular-nums focus:border-[#0E74B0] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-4 lg:col-span-4">
            <div>
              <p className="text-xs font-medium text-[#6B7280]">Calculated quote</p>
              <p className="mt-1 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#111827] tabular-nums">
                {formatAed(calcResult.finalEstimateAed)}
              </p>
              <p className="mt-0.5 font-mono text-xs text-[#0B6499] tabular-nums">
                {formatAed(calcResult.unitEstimateAed)} / unit × {calcResult.quantity}
              </p>
            </div>

            <dl className="mt-3 space-y-1 border-t border-[#E4E7EC] pt-3 text-xs">
              <div className="flex items-center justify-between text-[#4B5563]">
                <dt>Flawless base ({validCalcStorage})</dt>
                <dd className="font-mono font-medium text-[#111827] tabular-nums">
                  {formatAed(calcResult.storageBaseAed)}
                </dd>
              </div>
              <div className="flex items-center justify-between text-[#4B5563]">
                <dt>Tier adjustment</dt>
                <dd className="font-mono font-medium text-[#B91C1C] tabular-nums">
                  {calcResult.deductionAed > 0
                    ? `-${formatAed(calcResult.deductionAed)}`
                    : 'AED 0'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Live Editable Condition Tier Deductions */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Condition deduction schedule
            </h2>
            <p className="text-xs text-[#6B7280]">
              Edits apply live to both the admin calculator and public sell valuations
            </p>
          </div>
          {activeOverrideCount > 0 && (
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#6B7280]" strokeWidth={1.5} />
              <span>Reset all overrides ({activeOverrideCount})</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CONDITION_TIERS.map((tier) => {
            const effDeduction = getEffectiveTierDeduction(tier, overrides) ?? 0;
            const isCustom = typeof overrides.tierDeductionAed[tier.id] === 'number';
            const isEditing = editingTierId === tier.id;

            return (
              <div
                key={tier.id}
                className="rounded-xl border border-[#E4E7EC] bg-white p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-medium text-[#111827]">
                    <span
                      style={{ backgroundColor: tier.indicatorHex }}
                      className="h-2 w-2 rounded-full"
                    />
                    {tier.title}
                    {isCustom && (
                      <span className="font-mono text-[11px] font-normal text-[#0B6499]">
                        Custom
                      </span>
                    )}
                  </span>

                  {!isEditing && (
                    <div className="flex items-center gap-1">
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => handleResetTier(tier.id)}
                          aria-label={`Reset ${tier.title} deduction`}
                          className="cursor-pointer rounded-md p-1 text-[#6B7280] hover:bg-[#F4F6F8] hover:text-[#111827]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTierId(tier.id);
                          setTierDraft(String(effDeduction));
                        }}
                        aria-label={`Edit ${tier.title} deduction`}
                        className="cursor-pointer rounded-md p-1 text-[#6B7280] hover:bg-[#F4F6F8] hover:text-[#111827]"
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <div className="mt-2 flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      step={10}
                      value={tierDraft}
                      onChange={(e) => setTierDraft(e.target.value)}
                      aria-label={`${tier.title} deduction AED`}
                      className="h-8 w-full rounded-lg border border-[#0E74B0] bg-white px-2 font-mono text-xs text-[#111827] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveTierDeduction(tier.id)}
                      aria-label="Save deduction"
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#0E74B0] text-white"
                    >
                      <Check className="h-4 w-4" strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTierId(null)}
                      aria-label="Cancel edit"
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#6B7280]"
                    >
                      <X className="h-4 w-4" strokeWidth={1.5} />
                    </button>
                  </div>
                ) : (
                  <p className="mt-2 font-mono text-sm font-semibold text-[#111827] tabular-nums">
                    {effDeduction === 0 ? 'AED 0' : `-AED ${effDeduction.toLocaleString('en-US')}`}
                  </p>
                )}

                <p className="mt-1 text-xs text-[#6B7280]">{tier.summary}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Full Editable Catalog Reference Table */}
      <section className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#E4E7EC] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Buyback pricing matrix ({filteredModels.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              Flawless base payouts across storage tiers. Edit any base price inline
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
                strokeWidth={1.5}
              />
              <input
                ref={searchInputRef}
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Search models"
                className="h-9 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] pr-3 pl-9 text-xs text-[#111827] focus:border-[#0E74B0] focus:bg-white focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter catalog by brand"
              value={catalogBrand}
              onChange={(e) => setCatalogBrand(e.target.value as 'all' | BrandId)}
              className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 text-xs font-medium text-[#111827] focus:border-[#0E74B0] focus:outline-none"
            >
              <option value="all">All brands ({BRANDS.length})</option>
              {BRANDS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.deviceCount})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-xs font-medium text-[#6B7280]">
                <th className="px-4 py-3">Device</th>
                <th className="px-4 py-3">Brand &amp; series</th>
                <th className="px-4 py-3">Year</th>
                <th className="px-4 py-3 text-right">Base AED</th>
                <th className="px-4 py-3">Storage tiers (Flawless AED)</th>
                <th className="px-4 py-3 text-right">Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] text-xs">
              {filteredModels.map((model) => {
                const brandName =
                  BRANDS.find((b) => b.id === model.brandId)?.name ?? model.brandId;
                const effBase = getEffectiveModelBasePrice(model, overrides);
                const isCustom = typeof overrides.modelBaseAed[model.id] === 'number';
                const isEditing = editingModelId === model.id;

                return (
                  <tr key={model.id} className="hover:bg-[#F8F9FA]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={model.image}
                          alt={model.name}
                          width={36}
                          height={36}
                          loading="lazy"
                          className="h-9 w-9 shrink-0 rounded-lg border border-[#E4E7EC] bg-white object-contain p-0.5"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-[#111827]">{model.name}</p>
                            {isCustom && (
                              <span className="font-mono text-[11px] text-[#0B6499]">Custom</span>
                            )}
                          </div>
                          {model.specBadge && (
                            <p className="text-[11px] text-[#6B7280]">{model.specBadge}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-[#111827]">{brandName}</span>
                      <p className="text-[11px] text-[#6B7280]">{model.series}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[#6B7280] tabular-nums">
                      {model.releaseYear}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-medium text-[#111827] tabular-nums">
                      {isEditing ? (
                        <div className="inline-flex items-center justify-end gap-1">
                          <input
                            type="number"
                            min={100}
                            step={10}
                            value={modelDraft}
                            onChange={(e) => setModelDraft(e.target.value)}
                            aria-label={`Base price for ${model.name}`}
                            className="h-8 w-24 rounded-lg border border-[#0E74B0] bg-white px-2 text-right font-mono text-xs text-[#111827] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveModelPrice(model.id)}
                            aria-label="Save base price"
                            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-[#0E74B0] text-white"
                          >
                            <Check className="h-4 w-4" strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingModelId(null)}
                            aria-label="Cancel"
                            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#6B7280]"
                          >
                            <X className="h-4 w-4" strokeWidth={1.5} />
                          </button>
                        </div>
                      ) : (
                        formatAed(effBase)
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {model.storageOptions.map((opt) => (
                          <span
                            key={opt.capacity}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 font-mono text-[11px]"
                          >
                            <span className="text-[#4B5563]">{opt.capacity}:</span>
                            <span className="font-medium text-[#111827] tabular-nums">
                              {formatAed(effBase + opt.priceDeltaAed)}
                            </span>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!isEditing && (
                        <div className="inline-flex items-center gap-1">
                          {isCustom && (
                            <button
                              type="button"
                              onClick={() => handleResetModel(model.id)}
                              aria-label={`Reset ${model.name} price`}
                              className="cursor-pointer rounded-md p-1.5 text-[#6B7280] hover:bg-[#F4F6F8] hover:text-[#111827]"
                            >
                              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingModelId(model.id);
                              setModelDraft(String(effBase));
                            }}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                          >
                            <Pencil className="h-3.5 w-3.5 text-[#6B7280]" strokeWidth={1.5} />
                            <span>Edit</span>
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
  );
};
