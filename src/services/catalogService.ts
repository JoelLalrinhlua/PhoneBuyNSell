import { BRANDS, CONDITION_TIERS, PHONE_MODELS } from '../data/catalog';
import { getCatalogOverrides } from '../lib/catalogOverrides';
import { randomId, readJson, writeJson } from '../lib/storage';
import { assertAdminSession, assertCustomerSession } from './authGuard';
import type {
  CatalogBrand,
  CatalogConditionRule,
  CatalogConditionTier,
  CatalogPhoneModel,
  CatalogPhoneStyle,
  CatalogPhoneType,
  CatalogPriceRule,
  CatalogState,
  ConditionId,
  ModelVariant,
} from '../types/buyback';

export const CATALOG_STORAGE_KEY = 'arsouq_catalog_v1';

export const DEFAULT_PHONE_TYPES: CatalogPhoneType[] = [
  {
    id: 'type-standard',
    name: 'Standard (Unlocked)',
    description: 'Factory unlocked smartphone',
    priceAdjustmentAed: 0,
    enabled: true,
    sortOrder: 0,
  },
  {
    id: 'type-uae-tdra',
    name: 'UAE / TDRA Spec',
    description: 'Official UAE region with FaceTime / TDRA',
    priceAdjustmentAed: 100,
    enabled: true,
    sortOrder: 1,
  },
  {
    id: 'type-dual-sim',
    name: 'Dual Physical SIM',
    description: 'Dual SIM tray edition',
    priceAdjustmentAed: 50,
    enabled: true,
    sortOrder: 2,
  },
  {
    id: 'type-esim-intl',
    name: 'International / eSIM Only',
    description: 'US or international eSIM-only edition',
    priceAdjustmentAed: -100,
    enabled: true,
    sortOrder: 3,
  },
];

export const DEFAULT_PHONE_STYLES: CatalogPhoneStyle[] = [
  {
    id: 'style-classic',
    name: 'Standard Finish',
    description: 'Original factory finish and build',
    priceAdjustmentAed: 0,
    enabled: true,
    sortOrder: 0,
  },
  {
    id: 'style-pro',
    name: 'Pro / Titanium Edition',
    description: 'Premium titanium or pro-grade chassis',
    priceAdjustmentAed: 120,
    enabled: true,
    sortOrder: 1,
  },
  {
    id: 'style-foldable',
    name: 'Foldable / Flip',
    description: 'Folding screen form factor',
    priceAdjustmentAed: 150,
    enabled: true,
    sortOrder: 2,
  },
  {
    id: 'style-special',
    name: 'Limited Edition',
    description: 'Limited colourway or collector edition',
    priceAdjustmentAed: 200,
    enabled: true,
    sortOrder: 3,
  },
];

export function slugifyCatalogId(input: string, prefix = ''): string {
  const slug = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  if (slug) return prefix ? `${prefix}-${slug}` : slug;
  return randomId(prefix ? `${prefix}-` : 'cat_', 6);
}

function cleanConditionDeductions(
  raw?: Partial<Record<ConditionId, number | null>>
): Partial<Record<ConditionId, number | null>> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const cleaned: Partial<Record<ConditionId, number | null>> = {};
  let hasAny = false;
  for (const [k, v] of Object.entries(raw)) {
    if (v === null) {
      cleaned[k as ConditionId] = null;
      hasAny = true;
    } else if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      cleaned[k as ConditionId] = Math.round(v);
      hasAny = true;
    }
  }
  return hasAny ? cleaned : undefined;
}

function makeVariantId(modelId: string, capacity: string): string {
  const capSlug = capacity
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${modelId}__${capSlug || randomId('v', 4)}`;
}

function buildInitialCatalog(): CatalogState {
  const overrides = getCatalogOverrides();

  const brands: CatalogBrand[] = BRANDS.map((b, idx) => ({
    id: b.id,
    name: b.name,
    enabled: true,
    sortOrder: idx,
  }));

  const models: CatalogPhoneModel[] = PHONE_MODELS.map((m) => {
    const overrideBase = overrides.modelBaseAed[m.id];
    const basePriceAed =
      typeof overrideBase === 'number' && Number.isFinite(overrideBase) && overrideBase >= 100
        ? Math.round(overrideBase)
        : m.basePriceAed;

    const variants: ModelVariant[] = m.storageOptions.map((opt) => ({
      id: makeVariantId(m.id, opt.capacity),
      capacity: opt.capacity,
      priceAed: Math.max(0, Math.round(basePriceAed + opt.priceDeltaAed)),
      priceDeltaAed: opt.priceDeltaAed,
      enabled: true,
    }));

    return {
      ...m,
      basePriceAed,
      enabled: true,
      variants,
      storageOptions: variants.map((v) => ({
        capacity: v.capacity,
        priceDeltaAed: v.priceDeltaAed,
      })),
    };
  });

  const conditionTiers: CatalogConditionTier[] = CONDITION_TIERS.map((tier) => {
    const overrideDed = overrides.tierDeductionAed[tier.id];
    const deductionAed =
      tier.deductionAed === null
        ? null
        : typeof overrideDed === 'number' && Number.isFinite(overrideDed) && overrideDed >= 0
          ? Math.round(overrideDed)
          : tier.deductionAed;

    return {
      ...tier,
      deductionAed,
      enabled: true,
    };
  });

  return {
    version: 1,
    brands,
    models,
    phoneTypes: DEFAULT_PHONE_TYPES.map((t) => ({ ...t })),
    phoneStyles: DEFAULT_PHONE_STYLES.map((s) => ({ ...s })),
    conditionTiers,
    priceRules: [],
    conditionRules: [],
    updatedAtIso: new Date().toISOString(),
  };
}

function normalizeModel(model: CatalogPhoneModel): CatalogPhoneModel {
  const basePriceAed = Math.max(1, Math.round(Number(model.basePriceAed) || 500));

  const variants: ModelVariant[] =
    Array.isArray(model.variants) && model.variants.length > 0
      ? model.variants.map((v, i) => {
          const priceAed =
            typeof v.priceAed === 'number' && Number.isFinite(v.priceAed) && v.priceAed >= 0
              ? Math.round(v.priceAed)
              : Math.max(
                  0,
                  Math.round(basePriceAed + (Number.isFinite(v.priceDeltaAed) ? v.priceDeltaAed : 0))
                );
          return {
            id: v.id || `${model.id}__v${i}`,
            capacity: v.capacity.trim() || '128 GB',
            priceAed,
            priceDeltaAed: priceAed - basePriceAed,
            enabled: v.enabled !== false,
            conditionDeductions: cleanConditionDeductions(v.conditionDeductions),
          };
        })
      : (Array.isArray(model.storageOptions) ? model.storageOptions : []).map((opt) => {
          const delta = Number.isFinite(opt.priceDeltaAed) ? Math.round(opt.priceDeltaAed) : 0;
          const priceAed = Math.max(0, basePriceAed + delta);
          return {
            id: makeVariantId(model.id, opt.capacity),
            capacity: opt.capacity,
            priceAed,
            priceDeltaAed: priceAed - basePriceAed,
            enabled: true,
          };
        });

  if (variants.length === 0) {
    variants.push({
      id: makeVariantId(model.id, '128 GB'),
      capacity: '128 GB',
      priceAed: basePriceAed,
      priceDeltaAed: 0,
      enabled: true,
    });
  }

  return {
    id: model.id,
    brandId: model.brandId,
    name: model.name,
    series: model.series,
    releaseYear: model.releaseYear,
    image: model.image,
    basePriceAed,
    popular: model.popular,
    specBadge: model.specBadge,
    enabled: model.enabled !== false,
    variants,
    storageOptions: variants.map((v) => ({
      capacity: v.capacity,
      priceDeltaAed: v.priceDeltaAed,
    })),
    colors: Array.isArray(model.colors) ? model.colors : [],
    availableTypeIds: model.availableTypeIds,
    availableStyleIds: model.availableStyleIds,
    conditionDeductions: cleanConditionDeductions(model.conditionDeductions),
  };
}

function normalizeCatalog(raw: CatalogState): CatalogState {
  const brands = Array.isArray(raw.brands)
    ? [...raw.brands]
        .map((b, i) => ({
          id: b.id,
          name: b.name.trim() || b.id,
          enabled: b.enabled !== false,
          sortOrder: typeof b.sortOrder === 'number' ? b.sortOrder : i,
          logoUrl: b.logoUrl?.trim() || undefined,
        }))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    : [];

  const models = Array.isArray(raw.models) ? raw.models.map(normalizeModel) : [];

  const phoneTypes = Array.isArray(raw.phoneTypes)
    ? [...raw.phoneTypes]
        .map((t, i) => ({
          id: t.id,
          name: t.name.trim(),
          description: t.description?.trim() ?? '',
          priceAdjustmentAed: Number.isFinite(t.priceAdjustmentAed)
            ? Math.round(t.priceAdjustmentAed)
            : 0,
          enabled: t.enabled !== false,
          sortOrder: typeof t.sortOrder === 'number' ? t.sortOrder : i,
        }))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    : DEFAULT_PHONE_TYPES.map((t) => ({ ...t }));

  const phoneStyles = Array.isArray(raw.phoneStyles)
    ? [...raw.phoneStyles]
        .map((s, i) => ({
          id: s.id,
          name: s.name.trim(),
          description: s.description?.trim() ?? '',
          priceAdjustmentAed: Number.isFinite(s.priceAdjustmentAed)
            ? Math.round(s.priceAdjustmentAed)
            : 0,
          enabled: s.enabled !== false,
          sortOrder: typeof s.sortOrder === 'number' ? s.sortOrder : i,
        }))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    : DEFAULT_PHONE_STYLES.map((s) => ({ ...s }));

  const LEGACY_CONDITION_TITLES: Partial<Record<ConditionId, string>> = {
    'zero-scratch': 'Flawless',
    'small-scratch': 'Good',
    'medium-scratch': 'Fair',
    'more-scratch-broken': 'Damaged',
  };

  const LEGACY_VERBOSE_SUMMARIES: Partial<Record<ConditionId, string>> = {
    'zero-scratch': 'No scratches, dents, or faults. Original factory parts.',
    'medium-scratch': 'Visible scratches or genuine parts replaced by official service.',
    'more-scratch-broken': 'Cracked glass, heavy wear, or third-party replacement parts.',
  };

  const hasBatteryHealthFirst = (criteria?: string[]) =>
    Array.isArray(criteria) &&
    criteria.length > 0 &&
    criteria[0].toLowerCase().includes('battery health');

  let conditionTiers: CatalogConditionTier[] =
    Array.isArray(raw.conditionTiers) && raw.conditionTiers.length > 0
      ? raw.conditionTiers.map((c) => {
          const defaultTier = CONDITION_TIERS.find((t) => t.id === c.id);
          const legacyTitle = LEGACY_CONDITION_TITLES[c.id];
          const shouldMigrateCopy = Boolean(defaultTier && legacyTitle && c.title === legacyTitle);
          const shouldMigrateCriteria = Boolean(
            defaultTier &&
              c.id !== 'others-agent' &&
              !hasBatteryHealthFirst(c.criteria)
          );
          const base: CatalogConditionTier = shouldMigrateCopy && defaultTier
            ? {
                ...defaultTier,
                deductionAed: c.id === 'others-agent' ? null : c.deductionAed,
                enabled: c.enabled !== false,
              }
            : {
                ...c,
                summary:
                  defaultTier &&
                  LEGACY_VERBOSE_SUMMARIES[c.id] &&
                  c.summary === LEGACY_VERBOSE_SUMMARIES[c.id]
                    ? defaultTier.summary
                    : c.summary,
                criteria:
                  shouldMigrateCriteria && defaultTier
                    ? [...defaultTier.criteria]
                    : c.criteria,
                deductionAed: c.id === 'others-agent' ? null : c.deductionAed,
                enabled: c.enabled !== false,
              };
          return base;
        })
      : CONDITION_TIERS.map((c) => ({ ...c, enabled: true }));

  if (!conditionTiers.some((t) => t.id === 'others-agent')) {
    const defaultOthers = CONDITION_TIERS.find((t) => t.id === 'others-agent');
    if (defaultOthers) {
      conditionTiers = [...conditionTiers, { ...defaultOthers, enabled: true }];
    }
  }

  const priceRules: CatalogPriceRule[] = Array.isArray(raw.priceRules)
    ? raw.priceRules
        .filter((r) => r && r.id && r.brandId)
        .map((r) => ({
          id: r.id,
          label: r.label?.trim() || undefined,
          brandId: r.brandId,
          modelId: r.modelId || undefined,
          variantId: r.variantId || undefined,
          typeId: r.typeId || undefined,
          styleId: r.styleId || undefined,
          regularPriceAed:
            typeof r.regularPriceAed === 'number' &&
            Number.isFinite(r.regularPriceAed) &&
            r.regularPriceAed >= 1
              ? Math.round(r.regularPriceAed)
              : null,
          priceAdjustmentAed:
            typeof r.priceAdjustmentAed === 'number' && Number.isFinite(r.priceAdjustmentAed)
              ? Math.round(r.priceAdjustmentAed)
              : 0,
          enabled: r.enabled !== false,
        }))
    : [];

  const conditionRules: CatalogConditionRule[] = Array.isArray(raw.conditionRules)
    ? raw.conditionRules
        .filter((r) => r && r.id && r.conditionId)
        .map((r) => ({
          id: r.id,
          label: r.label?.trim() || undefined,
          conditionId: r.conditionId,
          brandId: r.brandId?.trim() || undefined,
          modelId: r.modelId?.trim() || undefined,
          variantId: r.variantId?.trim() || undefined,
          typeId: r.typeId?.trim() || undefined,
          styleId: r.styleId?.trim() || undefined,
          deductionAed:
            r.deductionAed === null
              ? null
              : typeof r.deductionAed === 'number' && Number.isFinite(r.deductionAed)
                ? Math.max(0, Math.round(r.deductionAed))
                : 0,
          enabled: r.enabled !== false,
        }))
    : [];

  return {
    version: 1,
    brands,
    models,
    phoneTypes,
    phoneStyles,
    conditionTiers,
    priceRules,
    conditionRules,
    updatedAtIso: raw.updatedAtIso || new Date().toISOString(),
  };
}

/** Internal raw reader (auto-seeds & migrates legacy overrides on first access). */
function loadCatalogRaw(): CatalogState {
  const existing = readJson<CatalogState | null>(localStorage, CATALOG_STORAGE_KEY, null);
  if (existing && existing.version === 1 && Array.isArray(existing.brands) && Array.isArray(existing.models)) {
    return normalizeCatalog(existing);
  }
  const seeded = buildInitialCatalog();
  writeJson(localStorage, CATALOG_STORAGE_KEY, seeded);
  return seeded;
}

function saveCatalogRaw(state: CatalogState): CatalogState {
  const next = normalizeCatalog({
    ...state,
    version: 1,
    updatedAtIso: new Date().toISOString(),
  });
  writeJson(localStorage, CATALOG_STORAGE_KEY, next);
  return next;
}

/**
 * Safe non-sensitive helper for rendering thumbnails on existing inquiries/orders.
 */
export function getModelImageFromCatalog(modelId: string): string | null {
  try {
    const existing = readJson<CatalogState | null>(localStorage, CATALOG_STORAGE_KEY, null);
    if (existing && Array.isArray(existing.models)) {
      const hit = existing.models.find((m) => m.id === modelId);
      if (hit?.image) return hit.image;
    }
  } catch {
    // Fall back to static catalog
  }
  return PHONE_MODELS.find((m) => m.id === modelId)?.image ?? null;
}

/**
 * Safe non-sensitive helper for rendering condition pills on existing inquiries/orders.
 */
export function getConditionTierFromCatalog(conditionId: ConditionId): CatalogConditionTier | null {
  try {
    const existing = readJson<CatalogState | null>(localStorage, CATALOG_STORAGE_KEY, null);
    if (existing && Array.isArray(existing.conditionTiers)) {
      const hit = existing.conditionTiers.find((t) => t.id === conditionId);
      if (hit) return hit;
    }
  } catch {
    // Fall back to static catalog
  }
  const fallback = CONDITION_TIERS.find((t) => t.id === conditionId);
  return fallback ? { ...fallback, enabled: true } : null;
}

/**
 * Internal helper used by valuationEngine legacy wrapper; prefer guarded functions below.
 */
export function getCatalogSnapshotInternal(): CatalogState {
  return loadCatalogRaw();
}

// ===========================================================================
// CUSTOMER-GUARDED READ API (returns ONLY enabled catalogue items)
// ===========================================================================

export function getCustomerCatalog(): CatalogState {
  assertCustomerSession();
  const raw = loadCatalogRaw();

  const brands = raw.brands.filter((b) => b.enabled);
  const enabledBrandIds = new Set(brands.map((b) => b.id));

  const models = raw.models
    .filter((m) => m.enabled && enabledBrandIds.has(m.brandId))
    .map((m) => {
      const enabledVariants = m.variants.filter((v) => v.enabled);
      return {
        ...m,
        variants: enabledVariants,
        storageOptions: enabledVariants.map((v) => ({
          capacity: v.capacity,
          priceDeltaAed: v.priceDeltaAed,
        })),
      };
    })
    .filter((m) => m.variants.length > 0);

  return {
    ...raw,
    brands,
    models,
    phoneTypes: raw.phoneTypes.filter((t) => t.enabled),
    phoneStyles: raw.phoneStyles.filter((s) => s.enabled),
    conditionTiers: raw.conditionTiers.filter((c) => c.enabled),
    priceRules: raw.priceRules.filter((r) => r.enabled),
    conditionRules: (raw.conditionRules ?? []).filter((r) => r.enabled),
  };
}

export function getCustomerBrands(): CatalogBrand[] {
  return getCustomerCatalog().brands;
}

export function getCustomerModelsForBrand(brandId: string): CatalogPhoneModel[] {
  return getCustomerCatalog().models.filter((m) => m.brandId === brandId);
}

export function getCustomerModelById(modelId: string): CatalogPhoneModel | null {
  return getCustomerCatalog().models.find((m) => m.id === modelId) ?? null;
}

export function getCustomerOptionsForModel(modelId: string): {
  model: CatalogPhoneModel | null;
  variants: ModelVariant[];
  phoneTypes: CatalogPhoneType[];
  phoneStyles: CatalogPhoneStyle[];
  conditionTiers: CatalogConditionTier[];
} {
  const catalog = getCustomerCatalog();
  const model = catalog.models.find((m) => m.id === modelId) ?? null;
  if (!model) {
    return {
      model: null,
      variants: [],
      phoneTypes: [],
      phoneStyles: [],
      conditionTiers: [],
    };
  }

  const phoneTypes =
    Array.isArray(model.availableTypeIds) && model.availableTypeIds.length > 0
      ? catalog.phoneTypes.filter((t) => model.availableTypeIds!.includes(t.id))
      : catalog.phoneTypes;

  const phoneStyles =
    Array.isArray(model.availableStyleIds) && model.availableStyleIds.length > 0
      ? catalog.phoneStyles.filter((s) => model.availableStyleIds!.includes(s.id))
      : catalog.phoneStyles;

  return {
    model,
    variants: model.variants,
    phoneTypes: phoneTypes.length > 0 ? phoneTypes : catalog.phoneTypes,
    phoneStyles: phoneStyles.length > 0 ? phoneStyles : catalog.phoneStyles,
    conditionTiers: catalog.conditionTiers,
  };
}

// ===========================================================================
// ADMIN-GUARDED READ & CRUD API
// ===========================================================================

export function getAdminCatalog(): CatalogState {
  assertAdminSession();
  return loadCatalogRaw();
}

export function upsertBrand(input: {
  id?: string;
  name: string;
  enabled?: boolean;
  sortOrder?: number;
  logoUrl?: string;
}): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  const trimmedName = input.name.trim();
  if (!trimmedName) throw new Error('Brand name is required.');

  const existingIdx = input.id ? state.brands.findIndex((b) => b.id === input.id) : -1;
  let nextBrands: CatalogBrand[];

  if (existingIdx >= 0) {
    nextBrands = state.brands.map((b, i) =>
      i === existingIdx
        ? {
            ...b,
            name: trimmedName,
            enabled: input.enabled ?? b.enabled,
            sortOrder: input.sortOrder ?? b.sortOrder,
            logoUrl: input.logoUrl?.trim() || undefined,
          }
        : b
    );
  } else {
    let newId = input.id?.trim() || slugifyCatalogId(trimmedName);
    const taken = new Set(state.brands.map((b) => b.id));
    while (taken.has(newId)) {
      newId = `${slugifyCatalogId(trimmedName)}-${randomId('', 3)}`;
    }
    const maxSort = state.brands.reduce((max, b) => Math.max(max, b.sortOrder), -1);
    nextBrands = [
      ...state.brands,
      {
        id: newId,
        name: trimmedName,
        enabled: input.enabled ?? true,
        sortOrder: input.sortOrder ?? maxSort + 1,
        logoUrl: input.logoUrl?.trim() || undefined,
      },
    ];
  }

  return saveCatalogRaw({ ...state, brands: nextBrands });
}

export function toggleBrandEnabled(brandId: string, enabled: boolean): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  return saveCatalogRaw({
    ...state,
    brands: state.brands.map((b) => (b.id === brandId ? { ...b, enabled } : b)),
  });
}

export function deleteBrand(brandId: string, deleteModels = false): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  const nextBrands = state.brands.filter((b) => b.id !== brandId);
  const nextModels = deleteModels
    ? state.models.filter((m) => m.brandId !== brandId)
    : state.models.map((m) => (m.brandId === brandId ? { ...m, enabled: false } : m));
  const nextRules = deleteModels
    ? state.priceRules.filter((r) => r.brandId !== brandId)
    : state.priceRules;
  const nextCondRules = deleteModels
    ? (state.conditionRules ?? []).filter((r) => r.brandId !== brandId)
    : state.conditionRules ?? [];

  return saveCatalogRaw({
    ...state,
    brands: nextBrands,
    models: nextModels,
    priceRules: nextRules,
    conditionRules: nextCondRules,
  });
}

export function upsertModel(
  input: Omit<CatalogPhoneModel, 'id' | 'storageOptions'> & { id?: string }
): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  const trimmedName = input.name.trim();
  if (!trimmedName) throw new Error('Model name is required.');

  const existingIdx = input.id ? state.models.findIndex((m) => m.id === input.id) : -1;
  let modelId = input.id?.trim() || '';

  if (existingIdx < 0) {
    modelId = modelId || slugifyCatalogId(trimmedName);
    const taken = new Set(state.models.map((m) => m.id));
    while (taken.has(modelId)) {
      modelId = `${slugifyCatalogId(trimmedName)}-${randomId('', 3)}`;
    }
  }

  const fallbackBase = Math.max(1, Math.round(Number(input.basePriceAed) || 500));
  const preparedVariants =
    input.variants.length > 0
      ? input.variants.map((v, i) => ({
          ...v,
          id: v.id || `${modelId}__v${i}-${randomId('', 3)}`,
        }))
      : [
          {
            id: makeVariantId(modelId, '128 GB'),
            capacity: '128 GB',
            priceAed: fallbackBase,
            priceDeltaAed: 0,
            enabled: true,
          },
        ];

  const normalized = normalizeModel({
    ...input,
    id: modelId,
    name: trimmedName,
    series: input.series.trim() || 'General',
    releaseYear: Number(input.releaseYear) || new Date().getFullYear(),
    image: input.image.trim() || '/images/phone-ultra-slate.jpg',
    variants: preparedVariants,
    storageOptions: preparedVariants.map((v) => ({
      capacity: v.capacity,
      priceDeltaAed: v.priceDeltaAed,
    })),
  });

  const nextModels =
    existingIdx >= 0
      ? state.models.map((m, i) => (i === existingIdx ? normalized : m))
      : [normalized, ...state.models];

  return saveCatalogRaw({ ...state, models: nextModels });
}

export function toggleModelEnabled(modelId: string, enabled: boolean): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  return saveCatalogRaw({
    ...state,
    models: state.models.map((m) => (m.id === modelId ? { ...m, enabled } : m)),
  });
}

export function deleteModel(modelId: string): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  return saveCatalogRaw({
    ...state,
    models: state.models.filter((m) => m.id !== modelId),
    priceRules: state.priceRules.filter((r) => r.modelId !== modelId),
    conditionRules: (state.conditionRules ?? []).filter((r) => r.modelId !== modelId),
  });
}

export function upsertPhoneType(input: {
  id?: string;
  name: string;
  description?: string;
  priceAdjustmentAed: number;
  enabled?: boolean;
  sortOrder?: number;
}): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  const trimmedName = input.name.trim();
  if (!trimmedName) throw new Error('Phone type name is required.');

  const existingIdx = input.id ? state.phoneTypes.findIndex((t) => t.id === input.id) : -1;
  let nextTypes: CatalogPhoneType[];

  if (existingIdx >= 0) {
    nextTypes = state.phoneTypes.map((t, i) =>
      i === existingIdx
        ? {
            ...t,
            name: trimmedName,
            description: input.description?.trim() ?? t.description,
            priceAdjustmentAed: Math.round(Number(input.priceAdjustmentAed) || 0),
            enabled: input.enabled ?? t.enabled,
            sortOrder: input.sortOrder ?? t.sortOrder,
          }
        : t
    );
  } else {
    const newId = slugifyCatalogId(trimmedName, 'type');
    const maxSort = state.phoneTypes.reduce((max, t) => Math.max(max, t.sortOrder), -1);
    nextTypes = [
      ...state.phoneTypes,
      {
        id: state.phoneTypes.some((t) => t.id === newId) ? `${newId}-${randomId('', 3)}` : newId,
        name: trimmedName,
        description: input.description?.trim() ?? '',
        priceAdjustmentAed: Math.round(Number(input.priceAdjustmentAed) || 0),
        enabled: input.enabled ?? true,
        sortOrder: input.sortOrder ?? maxSort + 1,
      },
    ];
  }

  return saveCatalogRaw({ ...state, phoneTypes: nextTypes });
}

export function deletePhoneType(typeId: string): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  return saveCatalogRaw({
    ...state,
    phoneTypes: state.phoneTypes.filter((t) => t.id !== typeId),
    models: state.models.map((m) =>
      m.availableTypeIds
        ? { ...m, availableTypeIds: m.availableTypeIds.filter((id) => id !== typeId) }
        : m
    ),
    priceRules: state.priceRules.filter((r) => r.typeId !== typeId),
    conditionRules: (state.conditionRules ?? []).filter((r) => r.typeId !== typeId),
  });
}

export function upsertPhoneStyle(input: {
  id?: string;
  name: string;
  description?: string;
  priceAdjustmentAed: number;
  enabled?: boolean;
  sortOrder?: number;
}): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  const trimmedName = input.name.trim();
  if (!trimmedName) throw new Error('Phone style name is required.');

  const existingIdx = input.id ? state.phoneStyles.findIndex((s) => s.id === input.id) : -1;
  let nextStyles: CatalogPhoneStyle[];

  if (existingIdx >= 0) {
    nextStyles = state.phoneStyles.map((s, i) =>
      i === existingIdx
        ? {
            ...s,
            name: trimmedName,
            description: input.description?.trim() ?? s.description,
            priceAdjustmentAed: Math.round(Number(input.priceAdjustmentAed) || 0),
            enabled: input.enabled ?? s.enabled,
            sortOrder: input.sortOrder ?? s.sortOrder,
          }
        : s
    );
  } else {
    const newId = slugifyCatalogId(trimmedName, 'style');
    const maxSort = state.phoneStyles.reduce((max, s) => Math.max(max, s.sortOrder), -1);
    nextStyles = [
      ...state.phoneStyles,
      {
        id: state.phoneStyles.some((s) => s.id === newId) ? `${newId}-${randomId('', 3)}` : newId,
        name: trimmedName,
        description: input.description?.trim() ?? '',
        priceAdjustmentAed: Math.round(Number(input.priceAdjustmentAed) || 0),
        enabled: input.enabled ?? true,
        sortOrder: input.sortOrder ?? maxSort + 1,
      },
    ];
  }

  return saveCatalogRaw({ ...state, phoneStyles: nextStyles });
}

export function deletePhoneStyle(styleId: string): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  return saveCatalogRaw({
    ...state,
    phoneStyles: state.phoneStyles.filter((s) => s.id !== styleId),
    models: state.models.map((m) =>
      m.availableStyleIds
        ? { ...m, availableStyleIds: m.availableStyleIds.filter((id) => id !== styleId) }
        : m
    ),
    priceRules: state.priceRules.filter((r) => r.styleId !== styleId),
    conditionRules: (state.conditionRules ?? []).filter((r) => r.styleId !== styleId),
  });
}

export function updateConditionTier(
  tierId: ConditionId,
  patch: Partial<Pick<CatalogConditionTier, 'title' | 'shortLabel' | 'deductionAed' | 'summary' | 'enabled'>>
): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  return saveCatalogRaw({
    ...state,
    conditionTiers: state.conditionTiers.map((tier) =>
      tier.id === tierId
        ? {
            ...tier,
            ...patch,
            deductionAed:
              patch.deductionAed === undefined
                ? tier.deductionAed
                : patch.deductionAed === null
                  ? null
                  : Math.max(0, Math.round(patch.deductionAed)),
          }
        : tier
    ),
  });
}

export function upsertPriceRule(
  input: Omit<CatalogPriceRule, 'id'> & { id?: string }
): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  const existingIdx = input.id ? state.priceRules.findIndex((r) => r.id === input.id) : -1;

  const cleanRule: CatalogPriceRule = {
    id: input.id || randomId('rule_', 8),
    label: input.label?.trim() || undefined,
    brandId: input.brandId,
    modelId: input.modelId || undefined,
    variantId: input.variantId || undefined,
    typeId: input.typeId || undefined,
    styleId: input.styleId || undefined,
    regularPriceAed:
      typeof input.regularPriceAed === 'number' &&
      Number.isFinite(input.regularPriceAed) &&
      input.regularPriceAed >= 1
        ? Math.round(input.regularPriceAed)
        : null,
    priceAdjustmentAed:
      typeof input.priceAdjustmentAed === 'number' && Number.isFinite(input.priceAdjustmentAed)
        ? Math.round(input.priceAdjustmentAed)
        : 0,
    enabled: input.enabled !== false,
  };

  const nextRules =
    existingIdx >= 0
      ? state.priceRules.map((r, i) => (i === existingIdx ? cleanRule : r))
      : [cleanRule, ...state.priceRules];

  return saveCatalogRaw({ ...state, priceRules: nextRules });
}

export function deletePriceRule(ruleId: string): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  return saveCatalogRaw({
    ...state,
    priceRules: state.priceRules.filter((r) => r.id !== ruleId),
  });
}

/**
 * Sets or clears per-condition deduction overrides on a specific model
 * or (when `variantId` is provided) a specific storage/size variant.
 * Pass `undefined` for a condition key to clear the override and inherit.
 * Pass `null` to set Agent review. Pass `0` for No deduction.
 */
export function updateModelConditionDeductions(
  modelId: string,
  deductions: Partial<Record<ConditionId, number | null>>,
  variantId?: string | null
): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  const cleaned = cleanConditionDeductions(deductions);

  return saveCatalogRaw({
    ...state,
    models: state.models.map((m) => {
      if (m.id !== modelId) return m;
      if (variantId) {
        return {
          ...m,
          variants: m.variants.map((v) =>
            v.id === variantId ? { ...v, conditionDeductions: cleaned } : v
          ),
        };
      }
      return { ...m, conditionDeductions: cleaned };
    }),
  });
}

export function upsertConditionRule(
  input: Omit<CatalogConditionRule, 'id'> & { id?: string }
): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  const existingRules = state.conditionRules ?? [];
  const existingIdx = input.id ? existingRules.findIndex((r) => r.id === input.id) : -1;

  const cleanRule: CatalogConditionRule = {
    id: input.id || randomId('crule_', 8),
    label: input.label?.trim() || undefined,
    conditionId: input.conditionId,
    brandId: input.brandId?.trim() || undefined,
    modelId: input.modelId?.trim() || undefined,
    variantId: input.variantId?.trim() || undefined,
    typeId: input.typeId?.trim() || undefined,
    styleId: input.styleId?.trim() || undefined,
    deductionAed:
      input.deductionAed === null
        ? null
        : Math.max(0, Math.round(Number(input.deductionAed) || 0)),
    enabled: input.enabled !== false,
  };

  const nextRules =
    existingIdx >= 0
      ? existingRules.map((r, i) => (i === existingIdx ? cleanRule : r))
      : [cleanRule, ...existingRules];

  return saveCatalogRaw({ ...state, conditionRules: nextRules });
}

export function deleteConditionRule(ruleId: string): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  return saveCatalogRaw({
    ...state,
    conditionRules: (state.conditionRules ?? []).filter((r) => r.id !== ruleId),
  });
}

export function resetCatalogToDefault(): CatalogState {
  assertAdminSession();
  const seeded = buildInitialCatalog();
  return saveCatalogRaw(seeded);
}

/** Fast inline base price edit on a model row; shifts variant prices by the same delta. */
export function quickUpdateModelPricing(
  modelId: string,
  patch: {
    basePriceAed: number;
  }
): CatalogState {
  assertAdminSession();
  const state = loadCatalogRaw();
  return saveCatalogRaw({
    ...state,
    models: state.models.map((m) => {
      if (m.id !== modelId) return m;
      const nextBase = Number.isFinite(patch.basePriceAed)
        ? Math.max(1, Math.round(patch.basePriceAed))
        : m.basePriceAed;
      const shift = nextBase - m.basePriceAed;
      const nextVariants = m.variants.map((v) => {
        const curPrice =
          typeof v.priceAed === 'number' && Number.isFinite(v.priceAed)
            ? v.priceAed
            : Math.max(0, m.basePriceAed + v.priceDeltaAed);
        const nextPriceAed = Math.max(0, Math.round(curPrice + shift));
        return {
          ...v,
          priceAed: nextPriceAed,
          priceDeltaAed: nextPriceAed - nextBase,
        };
      });
      return {
        ...m,
        basePriceAed: nextBase,
        variants: nextVariants,
        storageOptions: nextVariants.map((v) => ({
          capacity: v.capacity,
          priceDeltaAed: v.priceDeltaAed,
        })),
      };
    }),
  });
}

export interface BulkAdjustInput {
  brandId: string | 'all';
  mode: 'fixed_aed' | 'percent';
  value: number;
}

/** Adjusts regular base price and all variant prices across a brand or entire catalog. */
export function bulkAdjustCatalogPrices(input: BulkAdjustInput): {
  state: CatalogState;
  updatedCount: number;
} {
  assertAdminSession();
  const state = loadCatalogRaw();
  let updatedCount = 0;

  const applyDelta = (base: number, minVal: number): number => {
    const next =
      input.mode === 'percent'
        ? base * (1 + input.value / 100)
        : base + input.value;
    return Math.max(minVal, Math.round(next / 5) * 5);
  };

  const nextModels = state.models.map((m) => {
    if (input.brandId !== 'all' && m.brandId !== input.brandId) return m;
    updatedCount += 1;
    const nextBase = applyDelta(m.basePriceAed, 1);
    const nextVariants = m.variants.map((v) => {
      const curPrice =
        typeof v.priceAed === 'number' && Number.isFinite(v.priceAed)
          ? v.priceAed
          : Math.max(0, m.basePriceAed + v.priceDeltaAed);
      const nextPriceAed = applyDelta(curPrice, 0);
      return {
        ...v,
        priceAed: nextPriceAed,
        priceDeltaAed: nextPriceAed - nextBase,
      };
    });
    return {
      ...m,
      basePriceAed: nextBase,
      variants: nextVariants,
      storageOptions: nextVariants.map((v) => ({
        capacity: v.capacity,
        priceDeltaAed: v.priceDeltaAed,
      })),
    };
  });

  const saved = saveCatalogRaw({ ...state, models: nextModels });
  return { state: saved, updatedCount };
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function exportCatalogPricesCsv(): string {
  assertAdminSession();
  const state = loadCatalogRaw();
  const headers = [
    'Model ID',
    'Brand',
    'Model',
    'Enabled',
    'Base Price AED',
  ];
  const rows = state.models.map((m) => {
    const brandName = state.brands.find((b) => b.id === m.brandId)?.name ?? m.brandId;
    return [
      m.id,
      brandName,
      m.name,
      m.enabled ? 'Yes' : 'No',
      m.basePriceAed,
    ];
  });
  return `\uFEFF${[headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n')}`;
}

export function importCatalogPricesCsv(csvText: string): {
  state: CatalogState;
  updated: number;
  skipped: number;
} {
  assertAdminSession();
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    throw new Error('CSV file must include a header row and at least one model row.');
  }

  const state = loadCatalogRaw();
  const models = [...state.models];
  let updated = 0;
  let skipped = 0;

  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const modelId = (cols[0] ?? '').trim();
    const modelName = (cols[2] ?? '').trim().toLowerCase();
    const enabledRaw = (cols[3] ?? '').trim().toLowerCase();
    const baseNum = Number((cols[4] ?? '').trim());

    const idx = models.findIndex(
      (m) => (modelId && m.id === modelId) || (modelName && m.name.toLowerCase() === modelName)
    );
    if (idx === -1 || !Number.isFinite(baseNum) || baseNum < 1) {
      skipped += 1;
      continue;
    }

    const prev = models[idx];
    const nextBase = Math.round(baseNum);
    const shift = nextBase - prev.basePriceAed;
    const nextVariants = prev.variants.map((v) => {
      const curPrice =
        typeof v.priceAed === 'number' && Number.isFinite(v.priceAed)
          ? v.priceAed
          : Math.max(0, prev.basePriceAed + v.priceDeltaAed);
      const nextPriceAed = Math.max(0, Math.round(curPrice + shift));
      return {
        ...v,
        priceAed: nextPriceAed,
        priceDeltaAed: nextPriceAed - nextBase,
      };
    });

    models[idx] = {
      ...prev,
      enabled:
        enabledRaw === 'no' || enabledRaw === 'false' || enabledRaw === '0'
          ? false
          : enabledRaw === 'yes' || enabledRaw === 'true' || enabledRaw === '1'
            ? true
            : prev.enabled,
      basePriceAed: nextBase,
      variants: nextVariants,
      storageOptions: nextVariants.map((v) => ({
        capacity: v.capacity,
        priceDeltaAed: v.priceDeltaAed,
      })),
    };
    updated += 1;
  }

  const saved = saveCatalogRaw({ ...state, models });
  return { state: saved, updated, skipped };
}
