import React, { useMemo, useState } from 'react';
import { Check, Plus, RotateCcw, SlidersHorizontal, Trash2, X } from 'lucide-react';
import {
  calculateCatalogValuation,
  formatAed,
  getVariantBasePriceAed,
  resolveConditionDeduction,
} from '../../lib/valuationEngine';
import {
  deleteConditionRule,
  updateConditionTier,
  updateModelConditionDeductions,
  upsertConditionRule,
} from '../../services/catalogService';
import type { CatalogState, ConditionId } from '../../types/buyback';

interface AdminDeductionsPanelProps {
  catalog: CatalogState;
  onCatalogChange: (next: CatalogState) => void;
  onNotify: (message: string) => void;
}

type DraftValue = {
  /** '' = inherit, 'agent' = null (Agent review), numeric string = override AED */
  mode: 'inherit' | 'amount' | 'agent';
  amount: string;
};

function deductionToDraft(val: number | null | undefined): DraftValue {
  if (val === undefined) return { mode: 'inherit', amount: '' };
  if (val === null) return { mode: 'agent', amount: '' };
  return { mode: 'amount', amount: String(val) };
}

function formatDedPill(val: number | null): { text: string; className: string } {
  if (val === null) {
    return { text: 'Agent review', className: 'bg-[#EFF8FD] text-[#0F5C88]' };
  }
  if (val === 0) {
    return { text: 'No deduction', className: 'bg-[#ECFDF5] text-[#047857]' };
  }
  return { text: `-${formatAed(val)}`, className: 'bg-[#F4F8FB] text-[#0D1E2C]' };
}

export const AdminDeductionsPanel: React.FC<AdminDeductionsPanelProps> = ({
  catalog,
  onCatalogChange,
  onNotify,
}) => {
  // --- Panel 1: Global Condition Defaults ---
  const [editingGlobalId, setEditingGlobalId] = useState<ConditionId | null>(null);
  const [globalAmount, setGlobalAmount] = useState('0');
  const [globalIsAgent, setGlobalIsAgent] = useState(false);

  // --- Panel 2: Per-Phone & Per-Size Deduction Matrix ---
  const [matrixBrandId, setMatrixBrandId] = useState<string>(catalog.brands[0]?.id ?? 'apple');
  const matrixModels = useMemo(
    () => catalog.models.filter((m) => m.brandId === matrixBrandId),
    [catalog.models, matrixBrandId]
  );
  const [matrixModelId, setMatrixModelId] = useState<string>(catalog.models[0]?.id ?? '');
  const activeModel = useMemo(
    () => matrixModels.find((m) => m.id === matrixModelId) ?? matrixModels[0] ?? null,
    [matrixModels, matrixModelId]
  );
  const [matrixVariantId, setMatrixVariantId] = useState<string>(''); // '' = model-level default (all sizes)
  const activeVariant = useMemo(() => {
    if (!activeModel || !matrixVariantId) return null;
    return activeModel.variants.find((v) => v.id === matrixVariantId) ?? null;
  }, [activeModel, matrixVariantId]);

  const deductionEditableTiers = useMemo(
    () => catalog.conditionTiers.filter((t) => t.id !== 'others-agent'),
    [catalog.conditionTiers]
  );

  // Local unsaved draft map keyed by `${modelId}::${variantId || 'model'}::${conditionId}`
  const scopeKey = `${activeModel?.id ?? ''}::${activeVariant?.id ?? 'model'}`;
  const [draftEdits, setDraftEdits] = useState<Record<string, DraftValue>>({});

  const getSavedMap = (): Partial<Record<ConditionId, number | null>> => {
    if (!activeModel) return {};
    return (activeVariant ? activeVariant.conditionDeductions : activeModel.conditionDeductions) ?? {};
  };

  const getDraftForTier = (tierId: ConditionId): DraftValue => {
    const key = `${scopeKey}::${tierId}`;
    if (draftEdits[key]) return draftEdits[key];
    return deductionToDraft(getSavedMap()[tierId]);
  };

  const setDraftForTier = (tierId: ConditionId, next: DraftValue) => {
    const key = `${scopeKey}::${tierId}`;
    setDraftEdits((prev) => ({ ...prev, [key]: next }));
  };

  const hasUnsavedMatrixEdits = useMemo(
    () => Object.keys(draftEdits).some((k) => k.startsWith(`${scopeKey}::`)),
    [draftEdits, scopeKey]
  );

  const handleSaveMatrix = () => {
    if (!activeModel) return;
    const savedMap = getSavedMap();
    const merged: Partial<Record<ConditionId, number | null>> = { ...savedMap };

    for (const tier of deductionEditableTiers) {
      const draft = getDraftForTier(tier.id);
      if (draft.mode === 'inherit') {
        delete merged[tier.id];
      } else if (draft.mode === 'agent') {
        merged[tier.id] = null;
      } else {
        const num = draft.amount.trim() === '' ? NaN : Number(draft.amount);
        if (Number.isFinite(num) && num >= 0) {
          merged[tier.id] = Math.round(num);
        } else {
          delete merged[tier.id];
        }
      }
    }

    const nextCatalog = updateModelConditionDeductions(
      activeModel.id,
      merged,
      activeVariant?.id ?? null
    );
    onCatalogChange(nextCatalog);
    setDraftEdits((prev) => {
      const copy = { ...prev };
      for (const k of Object.keys(copy)) {
        if (k.startsWith(`${scopeKey}::`)) delete copy[k];
      }
      return copy;
    });
    onNotify(
      activeVariant
        ? `Saved ${activeModel.name} (${activeVariant.capacity}) deductions live`
        : `Saved ${activeModel.name} deductions live`
    );
  };

  const handleResetMatrixView = () => {
    if (!activeModel) return;
    const nextCatalog = updateModelConditionDeductions(
      activeModel.id,
      {},
      activeVariant?.id ?? null
    );
    onCatalogChange(nextCatalog);
    setDraftEdits((prev) => {
      const copy = { ...prev };
      for (const k of Object.keys(copy)) {
        if (k.startsWith(`${scopeKey}::`)) delete copy[k];
      }
      return copy;
    });
    onNotify('Cleared overrides — now inheriting defaults live');
  };

  // --- Panel 3: Scoped Custom Deduction Rules ---
  const [ruleConditionId, setRuleConditionId] = useState<ConditionId>('medium-scratch');
  const [ruleBrandId, setRuleBrandId] = useState('');
  const [ruleModelId, setRuleModelId] = useState('');
  const [ruleVariantId, setRuleVariantId] = useState('');
  const [ruleTypeId, setRuleTypeId] = useState('');
  const [ruleStyleId, setRuleStyleId] = useState('');
  const [ruleDeduction, setRuleDeduction] = useState('500');
  const [ruleIsAgent, setRuleIsAgent] = useState(false);
  const [ruleLabel, setRuleLabel] = useState('');

  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editRuleValue, setEditRuleValue] = useState('0');
  const [editRuleAgent, setEditRuleAgent] = useState(false);

  const ruleBrandModels = useMemo(
    () => (ruleBrandId ? catalog.models.filter((m) => m.brandId === ruleBrandId) : catalog.models),
    [catalog.models, ruleBrandId]
  );
  const selectedRuleModel = useMemo(
    () => (ruleModelId ? catalog.models.find((m) => m.id === ruleModelId) ?? null : null),
    [catalog.models, ruleModelId]
  );

  const handleAddConditionRule = (e: React.FormEvent) => {
    e.preventDefault();
    const dedVal = ruleIsAgent ? null : Math.max(0, Math.round(Number(ruleDeduction) || 0));
    const nextCatalog = upsertConditionRule({
      label: ruleLabel.trim() || undefined,
      conditionId: ruleConditionId,
      brandId: ruleBrandId || undefined,
      modelId: ruleModelId || undefined,
      variantId: ruleVariantId || undefined,
      typeId: ruleTypeId || undefined,
      styleId: ruleStyleId || undefined,
      deductionAed: dedVal,
      enabled: true,
    });
    onCatalogChange(nextCatalog);
    setRuleLabel('');
    onNotify('Condition deduction rule saved live');
  };

  // Count how many overrides reference each global condition tier
  const overrideCountsByTier = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of catalog.models) {
      if (m.conditionDeductions) {
        for (const k of Object.keys(m.conditionDeductions)) {
          map[k] = (map[k] ?? 0) + 1;
        }
      }
      for (const v of m.variants) {
        if (v.conditionDeductions) {
          for (const k of Object.keys(v.conditionDeductions)) {
            map[k] = (map[k] ?? 0) + 1;
          }
        }
      }
    }
    for (const r of catalog.conditionRules ?? []) {
      map[r.conditionId] = (map[r.conditionId] ?? 0) + 1;
    }
    return map;
  }, [catalog]);

  const conditionRules = catalog.conditionRules ?? [];

  return (
    <div className="space-y-5">
      {/* Live sync note */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#B5DDF4] bg-[#EFF8FD] px-4 py-3 text-xs font-medium text-[#0F5C88]">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 shrink-0" />
          <span>
            Every change recalculates customer final AED prices{' '}
            <strong className="font-bold">in real time</strong> (deductions are hidden from customers). Priority: Size/Rule &gt; Model &gt; Brand rule &gt; Global default.
          </span>
        </div>
      </div>

      {/* ================= PANEL 1: GLOBAL CONDITION DEFAULTS ================= */}
      <section className="rounded-xl border border-[#DCE7EE] bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#08141E]">
              1. Global condition defaults (all phones)
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#567185]">
              Fallback deduction when a phone or size does not have its own custom override.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {catalog.conditionTiers.map((tier) => {
            const isEditing = editingGlobalId === tier.id;
            const customCount = overrideCountsByTier[tier.id] ?? 0;
            const pill = formatDedPill(tier.deductionAed);
            return (
              <div
                key={tier.id}
                className="rounded-xl border border-[#DCE7EE] bg-[#F4F8FB] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5 font-bold text-[#0D1E2C]">
                    <span
                      style={{ backgroundColor: tier.indicatorHex }}
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                    />
                    <span className="truncate">{tier.shortLabel || tier.title}</span>
                  </span>
                  <label className="flex shrink-0 cursor-pointer items-center gap-1 text-[11px] font-medium text-[#3D586D]">
                    <input
                      type="checkbox"
                      checked={tier.enabled}
                      onChange={(e) => {
                        onCatalogChange(
                          updateConditionTier(tier.id, { enabled: e.target.checked })
                        );
                        onNotify(`${tier.title} ${e.target.checked ? 'enabled' : 'hidden'}`);
                      }}
                      className="h-3.5 w-3.5 cursor-pointer accent-[#2095D3]"
                    />
                    <span>On</span>
                  </label>
                </div>

                {tier.id === 'others-agent' ? (
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 text-[11px] font-bold text-[#7E22CE]">
                      Contact Agent
                    </span>
                  </div>
                ) : isEditing ? (
                  <div className="mt-2.5 space-y-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        step={10}
                        disabled={globalIsAgent}
                        value={globalIsAgent ? '' : globalAmount}
                        onChange={(e) => setGlobalAmount(e.target.value)}
                        placeholder={globalIsAgent ? 'Agent' : 'AED'}
                        className="h-8 w-full rounded-lg border border-[#2095D3] bg-white px-2 font-mono text-xs font-semibold disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onCatalogChange(
                            updateConditionTier(tier.id, {
                              deductionAed: globalIsAgent
                                ? null
                                : Math.max(0, Math.round(Number(globalAmount) || 0)),
                            })
                          );
                          setEditingGlobalId(null);
                          onNotify(`${tier.title} global default updated live`);
                        }}
                        aria-label="Save default"
                        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#2095D3] text-white"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingGlobalId(null)}
                        aria-label="Cancel"
                        className="flex h-8 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#DCE7EE] bg-white text-[#567185]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#3D586D]">
                      <input
                        type="checkbox"
                        checked={globalIsAgent}
                        onChange={(e) => setGlobalIsAgent(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#2095D3]"
                      />
                      <span>Set as Agent review</span>
                    </label>
                  </div>
                ) : (
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <span
                      dir="ltr"
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${pill.className}`}
                    >
                      {pill.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingGlobalId(tier.id);
                        setGlobalIsAgent(tier.deductionAed === null);
                        setGlobalAmount(String(tier.deductionAed ?? 0));
                      }}
                      className="cursor-pointer whitespace-nowrap rounded-lg border border-[#DCE7EE] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0D1E2C] hover:border-[#2095D3]"
                    >
                      Edit
                    </button>
                  </div>
                )}

                <p className="mt-2 truncate text-[11px] font-medium text-[#567185]">
                  {customCount > 0 ? `${customCount} custom override${customCount > 1 ? 's' : ''}` : tier.summary}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ================= PANEL 2: PER-PHONE & PER-SIZE DEDUCTION MATRIX ================= */}
      <section className="overflow-hidden rounded-xl border border-[#DCE7EE] bg-white">
        <div className="border-b border-[#DCE7EE] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#08141E]">
                2. Per-phone &amp; per-size deduction matrix
              </h2>
              <p className="mt-0.5 text-xs font-medium text-[#567185]">
                Pick a phone (and optional storage size) to customize exact AED deductions and preview the live customer payout.
              </p>
            </div>
            {activeModel && (
              <span
                dir="ltr"
                className="whitespace-nowrap rounded-full border border-[#DCE7EE] bg-[#F4F8FB] px-3 py-1 font-mono text-xs font-semibold text-[#0D1E2C]"
              >
                Base:{' '}
                {formatAed(
                  activeVariant
                    ? getVariantBasePriceAed(activeModel, activeVariant)
                    : activeModel.basePriceAed
                )}
              </span>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Select brand for deductions"
              value={matrixBrandId}
              onChange={(e) => {
                const nb = e.target.value;
                setMatrixBrandId(nb);
                const first = catalog.models.find((m) => m.brandId === nb);
                setMatrixModelId(first?.id ?? '');
                setMatrixVariantId('');
              }}
              className="h-9 cursor-pointer rounded-lg border border-[#C5D5E0] bg-white px-3 text-xs font-semibold text-[#0D1E2C]"
            >
              {catalog.brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Select model for deductions"
              value={activeModel?.id ?? ''}
              onChange={(e) => {
                setMatrixModelId(e.target.value);
                setMatrixVariantId('');
              }}
              className="h-9 min-w-[180px] cursor-pointer rounded-lg border border-[#C5D5E0] bg-white px-3 text-xs font-semibold text-[#0D1E2C]"
            >
              {matrixModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>

            {activeModel && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMatrixVariantId('')}
                  className={`btn-press cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold ${
                    !activeVariant
                      ? 'border-[#08141E] bg-[#08141E] text-white'
                      : 'border-[#DCE7EE] bg-[#F4F8FB] text-[#3D586D] hover:border-[#2095D3]'
                  }`}
                >
                  All sizes (Model)
                </button>
                {activeModel.variants.map((v) => {
                  const hasVarOv =
                    v.conditionDeductions && Object.keys(v.conditionDeductions).length > 0;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setMatrixVariantId(v.id)}
                      className={`btn-press cursor-pointer rounded-full border px-3 py-1 font-mono text-xs font-semibold ${
                        activeVariant?.id === v.id
                          ? 'border-[#2095D3] bg-[#2095D3] text-white'
                          : 'border-[#DCE7EE] bg-[#F4F8FB] text-[#3D586D] hover:border-[#2095D3]'
                      }`}
                    >
                      {v.capacity}
                      {hasVarOv ? ' •' : ''}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {activeModel ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DCE7EE] bg-[#F4F8FB] font-semibold text-[#567185]">
                    <th className="px-5 py-3">Condition</th>
                    <th className="px-4 py-3">Inherited</th>
                    <th className="px-4 py-3">Override (AED)</th>
                    <th className="px-5 py-3 text-right">Live payout preview</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF3F7]">
                  {deductionEditableTiers.map((tier) => {
                    const draft = getDraftForTier(tier.id);

                    // Compute what value would apply without the override at THIS level
                    const syntheticCatalog: CatalogState = {
                      ...catalog,
                      models: catalog.models.map((m) => {
                        if (m.id !== activeModel.id) return m;
                        if (activeVariant) {
                          return {
                            ...m,
                            variants: m.variants.map((v) =>
                              v.id === activeVariant.id
                                ? {
                                    ...v,
                                    conditionDeductions: {
                                      ...v.conditionDeductions,
                                      [tier.id]: undefined,
                                    },
                                  }
                                : v
                            ),
                          };
                        }
                        return {
                          ...m,
                          conditionDeductions: {
                            ...m.conditionDeductions,
                            [tier.id]: undefined,
                          },
                        };
                      }),
                    };

                    const inherited = resolveConditionDeduction({
                      catalog: syntheticCatalog,
                      model: syntheticCatalog.models.find((m) => m.id === activeModel.id) ?? null,
                      variantIdOrCapacity: activeVariant?.id ?? null,
                      conditionId: tier.id,
                    });

                    // Effective preview deduction using live draft state
                    const effectiveDeduction: number | null =
                      draft.mode === 'agent'
                        ? null
                        : draft.mode === 'amount' && draft.amount.trim() !== ''
                          ? Math.max(0, Math.round(Number(draft.amount) || 0))
                          : inherited.deductionAed;

                    const previewCatalog: CatalogState = {
                      ...syntheticCatalog,
                      models: syntheticCatalog.models.map((m) => {
                        if (m.id !== activeModel.id) return m;
                        const val =
                          draft.mode === 'inherit'
                            ? undefined
                            : draft.mode === 'agent'
                              ? null
                              : draft.amount.trim() === ''
                                ? undefined
                                : Math.max(0, Math.round(Number(draft.amount) || 0));
                        if (activeVariant) {
                          return {
                            ...m,
                            variants: m.variants.map((v) =>
                              v.id === activeVariant.id
                                ? {
                                    ...v,
                                    conditionDeductions: {
                                      ...v.conditionDeductions,
                                      [tier.id]: val,
                                    },
                                  }
                                : v
                            ),
                          };
                        }
                        return {
                          ...m,
                          conditionDeductions: {
                            ...m.conditionDeductions,
                            [tier.id]: val,
                          },
                        };
                      }),
                    };

                    const previewVal = calculateCatalogValuation({
                      catalog: previewCatalog,
                      model: previewCatalog.models.find((m) => m.id === activeModel.id) ?? null,
                      variantIdOrCapacity: activeVariant?.id ?? null,
                      conditionId: tier.id,
                      quantity: 1,
                    });

                    const inheritedPill = formatDedPill(inherited.deductionAed);
                    const effPillText =
                      effectiveDeduction === null
                        ? 'Agent review'
                        : effectiveDeduction === 0
                          ? 'No deduction'
                          : `-${formatAed(effectiveDeduction)}`;

                    return (
                      <tr key={tier.id} className="hover:bg-[#F4F8FB]/60">
                        <td className="px-5 py-3.5 align-middle">
                          <div className="flex items-center gap-2">
                            <span
                              style={{ backgroundColor: tier.indicatorHex }}
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                            />
                            <div>
                              <p className="font-bold text-[#0D1E2C]">{tier.title}</p>
                              <p className="text-[11px] font-medium text-[#567185]">{tier.summary}</p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 align-middle">
                          <span
                            dir="ltr"
                            className={`inline-block rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${inheritedPill.className}`}
                          >
                            {inheritedPill.text}
                          </span>
                          <p className="mt-0.5 text-[10.5px] font-medium text-[#7E97AA]">
                            {inherited.sourceLabel}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              step={10}
                              disabled={draft.mode === 'agent'}
                              value={draft.mode === 'amount' ? draft.amount : ''}
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (raw.trim() === '') {
                                  setDraftForTier(tier.id, { mode: 'inherit', amount: '' });
                                } else {
                                  setDraftForTier(tier.id, { mode: 'amount', amount: raw });
                                }
                              }}
                              placeholder={
                                draft.mode === 'agent'
                                  ? 'Agent review'
                                  : inherited.deductionAed === null
                                    ? 'Agent'
                                    : String(inherited.deductionAed)
                              }
                              aria-label={`${tier.title} deduction AED`}
                              className="h-8.5 w-28 rounded-lg border border-[#C5D5E0] bg-white px-2.5 font-mono text-xs font-semibold text-[#0D1E2C] placeholder:font-medium placeholder:text-[#7E97AA] focus:border-[#2095D3] disabled:bg-[#F4F8FB] disabled:opacity-60"
                            />
                            <label className="flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#3D586D]">
                              <input
                                type="checkbox"
                                checked={draft.mode === 'agent'}
                                onChange={(e) =>
                                  setDraftForTier(
                                    tier.id,
                                    e.target.checked
                                      ? { mode: 'agent', amount: '' }
                                      : { mode: 'inherit', amount: '' }
                                  )
                                }
                                className="h-3.5 w-3.5 cursor-pointer accent-[#2095D3]"
                              />
                              <span>Agent</span>
                            </label>
                            {draft.mode !== 'inherit' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftForTier(tier.id, { mode: 'inherit', amount: '' })
                                }
                                className="cursor-pointer whitespace-nowrap text-[11px] font-semibold text-[#2095D3] hover:underline"
                              >
                                Reset
                              </button>
                            )}
                          </div>
                        </td>

                        <td className="px-5 py-3.5 text-right align-middle font-mono tabular-nums">
                          {previewVal.isAgentQuote ? (
                            <span className="font-semibold text-[#0F5C88]">Agent review</span>
                          ) : (
                            <>
                              <p className="text-sm font-bold text-[#08141E]" dir="ltr">
                                {formatAed(previewVal.finalEstimateAed)}
                              </p>
                              <p
                                dir="ltr"
                                className="mt-0.5 text-[10.5px] font-medium text-[#567185]"
                              >
                                {effectiveDeduction && effectiveDeduction > 0
                                  ? `${formatAed(previewVal.regularUnitPriceAed)} − ${formatAed(effectiveDeduction)}`
                                  : effPillText}
                              </p>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DCE7EE] bg-[#F4F8FB] px-5 py-3.5">
              <button
                type="button"
                onClick={handleResetMatrixView}
                className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#C5D5E0] bg-white px-3.5 text-xs font-semibold text-[#3D586D] hover:border-[#2095D3] hover:text-[#0D1E2C]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset overrides for {activeVariant ? activeVariant.capacity : activeModel.name}</span>
              </button>

              <button
                type="button"
                onClick={handleSaveMatrix}
                className={`btn-press inline-flex h-9.5 cursor-pointer items-center gap-1.5 rounded-lg px-5 text-xs font-bold text-white ${
                  hasUnsavedMatrixEdits
                    ? 'bg-[#2095D3] hover:bg-[#187BB2]'
                    : 'bg-[#08141E] hover:bg-[#2095D3]'
                }`}
              >
                <Check className="h-4 w-4" />
                <span>
                  {hasUnsavedMatrixEdits ? 'Save deductions live' : 'Save deductions live'}
                </span>
              </button>
            </div>
          </>
        ) : (
          <p className="p-8 text-center text-xs font-medium text-[#567185]">
            No models available for this brand.
          </p>
        )}
      </section>

      {/* ================= PANEL 3: SCOPED CUSTOM DEDUCTION RULES ================= */}
      <section className="rounded-xl border border-[#DCE7EE] bg-white p-5 space-y-4">
        <div>
          <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#08141E]">
            3. Scoped deduction rules (Brand · Model · Size · Type · Style)
          </h2>
          <p className="mt-0.5 text-xs font-medium text-[#567185]">
            Set one rule for an entire brand (e.g. all Apple phones in Fair condition = -AED 500) or any exact combination.
          </p>
        </div>

        <form onSubmit={handleAddConditionRule} className="space-y-3 rounded-xl border border-[#DCE7EE] bg-[#F4F8FB] p-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <select
              aria-label="Rule condition"
              value={ruleConditionId}
              onChange={(e) => setRuleConditionId(e.target.value as ConditionId)}
              className="h-9 rounded-lg border border-[#C5D5E0] bg-white px-2.5 text-xs font-semibold text-[#0D1E2C]"
            >
              {deductionEditableTiers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>

            <select
              aria-label="Rule brand"
              value={ruleBrandId}
              onChange={(e) => {
                setRuleBrandId(e.target.value);
                setRuleModelId('');
                setRuleVariantId('');
              }}
              className="h-9 rounded-lg border border-[#C5D5E0] bg-white px-2.5 text-xs font-medium text-[#0D1E2C]"
            >
              <option value="">All brands</option>
              {catalog.brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Rule model"
              value={ruleModelId}
              onChange={(e) => {
                setRuleModelId(e.target.value);
                setRuleVariantId('');
              }}
              className="h-9 rounded-lg border border-[#C5D5E0] bg-white px-2.5 text-xs font-medium text-[#0D1E2C]"
            >
              <option value="">All models</option>
              {ruleBrandModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Rule storage size"
              value={ruleVariantId}
              onChange={(e) => setRuleVariantId(e.target.value)}
              className="h-9 rounded-lg border border-[#C5D5E0] bg-white px-2.5 text-xs font-medium text-[#0D1E2C]"
            >
              <option value="">All sizes</option>
              {(selectedRuleModel?.variants ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.capacity}
                </option>
              ))}
            </select>

            <select
              aria-label="Rule phone type"
              value={ruleTypeId}
              onChange={(e) => setRuleTypeId(e.target.value)}
              className="h-9 rounded-lg border border-[#C5D5E0] bg-white px-2.5 text-xs font-medium text-[#0D1E2C]"
            >
              <option value="">All types</option>
              {catalog.phoneTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Rule phone style"
              value={ruleStyleId}
              onChange={(e) => setRuleStyleId(e.target.value)}
              className="h-9 rounded-lg border border-[#C5D5E0] bg-white px-2.5 text-xs font-medium text-[#0D1E2C]"
            >
              <option value="">All styles</option>
              {catalog.phoneStyles.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={ruleLabel}
              onChange={(e) => setRuleLabel(e.target.value)}
              placeholder="Rule note / label (optional)"
              className="h-9 min-w-[180px] flex-1 rounded-lg border border-[#C5D5E0] bg-white px-3 text-xs font-medium text-[#0D1E2C]"
            />

            <input
              type="number"
              min={0}
              step={10}
              disabled={ruleIsAgent}
              value={ruleIsAgent ? '' : ruleDeduction}
              onChange={(e) => setRuleDeduction(e.target.value)}
              placeholder={ruleIsAgent ? 'Agent review' : 'Deduction AED'}
              aria-label="Deduction amount AED"
              className="h-9 w-36 rounded-lg border border-[#C5D5E0] bg-white px-3 font-mono text-xs font-semibold text-[#0D1E2C] disabled:opacity-50"
            />

            <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#3D586D]">
              <input
                type="checkbox"
                checked={ruleIsAgent}
                onChange={(e) => setRuleIsAgent(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-[#2095D3]"
              />
              <span>Agent review</span>
            </label>

            <button
              type="submit"
              className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#2095D3] px-4 text-xs font-bold text-white hover:bg-[#187BB2]"
            >
              <Plus className="h-4 w-4" />
              <span>Save rule</span>
            </button>
          </div>
        </form>

        {conditionRules.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#DCE7EE] p-6 text-center text-xs font-medium text-[#567185]">
            No custom deduction rules yet. Add one above or edit a phone directly in the matrix above.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#DCE7EE]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCE7EE] bg-[#F4F8FB] font-semibold text-[#567185]">
                  <th className="px-4 py-2.5">Condition</th>
                  <th className="px-4 py-2.5">Applies to</th>
                  <th className="px-4 py-2.5">Deduction</th>
                  <th className="px-4 py-2.5">Active</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF3F7]">
                {conditionRules.map((rule) => {
                  const tier = catalog.conditionTiers.find((t) => t.id === rule.conditionId);
                  const bName = rule.brandId
                    ? catalog.brands.find((b) => b.id === rule.brandId)?.name ?? rule.brandId
                    : null;
                  const mObj = rule.modelId
                    ? catalog.models.find((m) => m.id === rule.modelId) ?? null
                    : null;
                  const vName =
                    rule.variantId && mObj
                      ? mObj.variants.find((v) => v.id === rule.variantId)?.capacity ?? rule.variantId
                      : null;
                  const tName = rule.typeId
                    ? catalog.phoneTypes.find((t) => t.id === rule.typeId)?.name ?? rule.typeId
                    : null;
                  const sName = rule.styleId
                    ? catalog.phoneStyles.find((s) => s.id === rule.styleId)?.name ?? rule.styleId
                    : null;
                  const scopeLabel = [bName, mObj?.name, vName, tName, sName]
                    .filter(Boolean)
                    .join(' · ') || 'All phones';
                  const pill = formatDedPill(rule.deductionAed);
                  const isEditing = editingRuleId === rule.id;

                  return (
                    <tr key={rule.id} className="hover:bg-[#F4F8FB]/60">
                      <td className="px-4 py-3 font-semibold text-[#0D1E2C]">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            style={{ backgroundColor: tier?.indicatorHex ?? '#567185' }}
                            className="h-2 w-2 rounded-full"
                          />
                          {tier?.title ?? rule.conditionId}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#0D1E2C]">{rule.label || scopeLabel}</p>
                        {rule.label && (
                          <p className="text-[11px] font-medium text-[#567185]">{scopeLabel}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              step={10}
                              disabled={editRuleAgent}
                              value={editRuleAgent ? '' : editRuleValue}
                              onChange={(e) => setEditRuleValue(e.target.value)}
                              className="h-7.5 w-24 rounded-lg border border-[#2095D3] bg-white px-2 font-mono text-xs"
                            />
                            <label className="flex cursor-pointer items-center gap-1 text-[11px]">
                              <input
                                type="checkbox"
                                checked={editRuleAgent}
                                onChange={(e) => setEditRuleAgent(e.target.checked)}
                                className="h-3.5 w-3.5 accent-[#2095D3]"
                              />
                              <span>Agent</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                onCatalogChange(
                                  upsertConditionRule({
                                    ...rule,
                                    deductionAed: editRuleAgent
                                      ? null
                                      : Math.max(0, Math.round(Number(editRuleValue) || 0)),
                                  })
                                );
                                setEditingRuleId(null);
                                onNotify('Deduction rule updated live');
                              }}
                              className="h-7.5 cursor-pointer rounded-lg bg-[#2095D3] px-2.5 text-[11px] font-semibold text-white"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRuleId(null)}
                              className="h-7.5 cursor-pointer rounded-lg border border-[#DCE7EE] bg-white px-2 text-[11px]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <span
                            dir="ltr"
                            className={`inline-block rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${pill.className}`}
                          >
                            {pill.text}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={(e) =>
                            onCatalogChange(
                              upsertConditionRule({ ...rule, enabled: e.target.checked })
                            )
                          }
                          className="h-4 w-4 cursor-pointer accent-[#2095D3]"
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRuleId(rule.id);
                              setEditRuleAgent(rule.deductionAed === null);
                              setEditRuleValue(String(rule.deductionAed ?? 0));
                            }}
                            className="cursor-pointer rounded-lg border border-[#DCE7EE] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0D1E2C] hover:border-[#2095D3]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onCatalogChange(deleteConditionRule(rule.id));
                              onNotify('Deduction rule removed');
                            }}
                            aria-label="Delete condition rule"
                            className="cursor-pointer rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] p-1.5 text-[#B91C1C]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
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
  );
};
