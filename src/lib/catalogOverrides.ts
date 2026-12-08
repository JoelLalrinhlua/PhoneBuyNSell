import type { ConditionId, ConditionTier, PhoneModel } from '../types/buyback';

export const CATALOG_OVERRIDES_STORAGE_KEY = 'arsouq_catalog_overrides_v1';

export interface CatalogOverrides {
  modelBaseAed: Record<string, number>;
  tierDeductionAed: Partial<Record<ConditionId, number>>;
  updatedAtIso?: string;
}

const EMPTY_OVERRIDES: CatalogOverrides = {
  modelBaseAed: {},
  tierDeductionAed: {},
};

export function getCatalogOverrides(): CatalogOverrides {
  try {
    const raw = localStorage.getItem(CATALOG_OVERRIDES_STORAGE_KEY);
    if (!raw) return EMPTY_OVERRIDES;
    const parsed = JSON.parse(raw) as Partial<CatalogOverrides>;
    return {
      modelBaseAed:
        parsed.modelBaseAed && typeof parsed.modelBaseAed === 'object'
          ? parsed.modelBaseAed
          : {},
      tierDeductionAed:
        parsed.tierDeductionAed && typeof parsed.tierDeductionAed === 'object'
          ? parsed.tierDeductionAed
          : {},
      updatedAtIso: parsed.updatedAtIso,
    };
  } catch {
    return EMPTY_OVERRIDES;
  }
}

function saveCatalogOverrides(overrides: CatalogOverrides): CatalogOverrides {
  const next: CatalogOverrides = {
    modelBaseAed: overrides.modelBaseAed,
    tierDeductionAed: overrides.tierDeductionAed,
    updatedAtIso: new Date().toISOString(),
  };
  try {
    localStorage.setItem(CATALOG_OVERRIDES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Graceful fallback in private browsing
  }
  return next;
}

export function getEffectiveModelBasePrice(
  model: PhoneModel,
  overrides: CatalogOverrides = getCatalogOverrides()
): number {
  const override = overrides.modelBaseAed[model.id];
  if (typeof override === 'number' && Number.isFinite(override) && override >= 100) {
    return Math.round(override);
  }
  return model.basePriceAed;
}

export function getEffectiveTierDeduction(
  tier: ConditionTier,
  overrides: CatalogOverrides = getCatalogOverrides()
): number | null {
  if (tier.deductionAed === null) return null;
  const override = overrides.tierDeductionAed[tier.id];
  if (typeof override === 'number' && Number.isFinite(override) && override >= 0) {
    return Math.round(override);
  }
  return tier.deductionAed;
}

export function setModelBasePriceOverride(
  modelId: string,
  priceAed: number | null
): CatalogOverrides {
  const current = getCatalogOverrides();
  const nextModels = { ...current.modelBaseAed };
  if (priceAed === null || !Number.isFinite(priceAed)) {
    delete nextModels[modelId];
  } else {
    nextModels[modelId] = Math.max(100, Math.round(priceAed));
  }
  return saveCatalogOverrides({
    ...current,
    modelBaseAed: nextModels,
  });
}

export function setTierDeductionOverride(
  tierId: ConditionId,
  deductionAed: number | null
): CatalogOverrides {
  const current = getCatalogOverrides();
  const nextTiers = { ...current.tierDeductionAed };
  if (deductionAed === null || !Number.isFinite(deductionAed)) {
    delete nextTiers[tierId];
  } else {
    nextTiers[tierId] = Math.max(0, Math.round(deductionAed));
  }
  return saveCatalogOverrides({
    ...current,
    tierDeductionAed: nextTiers,
  });
}

export function resetAllCatalogOverrides(): CatalogOverrides {
  try {
    localStorage.removeItem(CATALOG_OVERRIDES_STORAGE_KEY);
  } catch {
    // Ignore
  }
  return EMPTY_OVERRIDES;
}

export function countActiveOverrides(
  overrides: CatalogOverrides = getCatalogOverrides()
): number {
  return (
    Object.keys(overrides.modelBaseAed).length +
    Object.keys(overrides.tierDeductionAed).length
  );
}
