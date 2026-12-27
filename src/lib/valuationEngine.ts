import {
  getCatalogSnapshotInternal,
  getCustomerCatalog,
} from '../services/catalogService';
import type {
  CatalogPhoneModel,
  CatalogPriceRule,
  CatalogState,
  ConditionId,
  PhoneModel,
  StorageCapacity,
  ValuationBreakdown,
  ValuationLineItem,
} from '../types/buyback';

export function formatAed(amount: number): string {
  return `AED ${Math.round(amount).toLocaleString('en-US')}`;
}

export function getMaxModelPriceAed(model: PhoneModel): number {
  const maxStorageDelta = Math.max(...model.storageOptions.map((s) => s.priceDeltaAed), 0);
  return model.basePriceAed + maxStorageDelta;
}

export interface CatalogValuationParams {
  catalog: CatalogState;
  model: CatalogPhoneModel | null;
  variantIdOrCapacity: string | null;
  phoneTypeId?: string | null;
  phoneStyleId?: string | null;
  conditionId: ConditionId;
  quantity?: number;
}

function findBestPriceRule(
  rules: CatalogPriceRule[],
  brandId: string,
  modelId: string,
  variantId: string,
  phoneTypeId?: string | null,
  phoneStyleId?: string | null
): CatalogPriceRule | null {
  let best: CatalogPriceRule | null = null;
  let bestScore = -1;

  for (const rule of rules) {
    if (!rule.enabled) continue;
    if (rule.brandId !== brandId) continue;
    if (rule.modelId && rule.modelId !== modelId) continue;
    if (rule.variantId && rule.variantId !== variantId) continue;
    if (rule.typeId && rule.typeId !== phoneTypeId) continue;
    if (rule.styleId && rule.styleId !== phoneStyleId) continue;

    let score = 0;
    if (rule.modelId) score += 8;
    if (rule.variantId) score += 4;
    if (rule.typeId) score += 2;
    if (rule.styleId) score += 1;

    if (score > bestScore) {
      bestScore = score;
      best = rule;
    }
  }

  return best;
}

export interface ResolvedConditionDeduction {
  deductionAed: number | null; // 0 = No deduction, >0 = deduct AED, null = Agent review
  source: 'rule' | 'variant' | 'model' | 'default';
  sourceLabel: string;
  matchedRuleId?: string;
}

/**
 * Deterministic condition deduction precedence (highest specificity wins):
 *  - Rule matching model + variant (+ optional type/style): score 27..31
 *  - Direct Variant / Size override (variant.conditionDeductions): score 26
 *  - Rule matching model + type/style: score 11..15
 *  - Direct Model override (model.conditionDeductions): score 10
 *  - Rule matching model only: score 9
 *  - Brand / Type / Style rule: score 1..7
 *  - Global condition tier default: score 0
 */
export function resolveConditionDeduction({
  catalog,
  model,
  variantIdOrCapacity,
  phoneTypeId,
  phoneStyleId,
  conditionId,
}: {
  catalog: CatalogState;
  model: CatalogPhoneModel | null;
  variantIdOrCapacity: string | null;
  phoneTypeId?: string | null;
  phoneStyleId?: string | null;
  conditionId: ConditionId;
}): ResolvedConditionDeduction {
  const tierObj = catalog.conditionTiers.find((t) => t.id === conditionId);
  let bestScore = 0;
  let best: ResolvedConditionDeduction = {
    deductionAed: tierObj ? tierObj.deductionAed : null,
    source: 'default',
    sourceLabel: 'Global default',
  };

  if (!model) return best;

  const selectedVariant =
    model.variants.find(
      (v) => v.id === variantIdOrCapacity || v.capacity === variantIdOrCapacity
    ) ?? null;

  // Direct model override (score 10)
  const modelOv = model.conditionDeductions?.[conditionId];
  if (modelOv !== undefined) {
    bestScore = 10;
    best = {
      deductionAed: modelOv === null ? null : Math.max(0, Math.round(modelOv)),
      source: 'model',
      sourceLabel: `Model: ${model.name}`,
    };
  }

  // Direct variant / size override (score 26)
  const varOv = selectedVariant?.conditionDeductions?.[conditionId];
  if (selectedVariant && varOv !== undefined) {
    bestScore = 26;
    best = {
      deductionAed: varOv === null ? null : Math.max(0, Math.round(varOv)),
      source: 'variant',
      sourceLabel: `Size: ${selectedVariant.capacity}`,
    };
  }

  // Scoped condition deduction rules
  const rules = catalog.conditionRules ?? [];
  for (const rule of rules) {
    if (!rule.enabled) continue;
    if (rule.conditionId !== conditionId) continue;
    if (rule.brandId && rule.brandId !== model.brandId) continue;
    if (rule.modelId && rule.modelId !== model.id) continue;
    if (rule.variantId && rule.variantId !== selectedVariant?.id) continue;
    if (rule.typeId && rule.typeId !== phoneTypeId) continue;
    if (rule.styleId && rule.styleId !== phoneStyleId) continue;

    let score = 0;
    if (rule.brandId) score += 1;
    if (rule.styleId) score += 2;
    if (rule.typeId) score += 4;
    if (rule.modelId && rule.variantId) {
      score += 27;
    } else if (rule.modelId && (rule.typeId || rule.styleId)) {
      score += 11;
    } else if (rule.modelId) {
      score += 9;
    } else if (rule.variantId) {
      score += 20;
    }

    if (score >= bestScore && score > 0) {
      bestScore = score;
      const scopeParts: string[] = [];
      if (rule.label) {
        scopeParts.push(rule.label);
      } else {
        if (rule.modelId) scopeParts.push(model.name);
        else if (rule.brandId) {
          const bName = catalog.brands.find((b) => b.id === rule.brandId)?.name ?? rule.brandId;
          scopeParts.push(`${bName} rule`);
        }
        if (rule.variantId && selectedVariant) scopeParts.push(selectedVariant.capacity);
        if (rule.typeId) {
          const tName = catalog.phoneTypes.find((t) => t.id === rule.typeId)?.name ?? rule.typeId;
          scopeParts.push(tName);
        }
        if (rule.styleId) {
          const sName = catalog.phoneStyles.find((s) => s.id === rule.styleId)?.name ?? rule.styleId;
          scopeParts.push(sName);
        }
      }
      best = {
        deductionAed: rule.deductionAed === null ? null : Math.max(0, Math.round(rule.deductionAed)),
        source: 'rule',
        sourceLabel: scopeParts.length > 0 ? scopeParts.join(' · ') : 'Custom rule',
        matchedRuleId: rule.id,
      };
    }
  }

  return best;
}

/**
 * Calculates the phone valuation using the admin-configured dynamic catalogue:
 *  - Base model price + variant delta
 *  - Phone type adjustment (e.g. UAE/TDRA Spec, Dual SIM, eSIM Only)
 *  - Phone style adjustment (e.g. Pro/Titanium, Foldable, Special Edition)
 *  - Most specific matching CatalogPriceRule (brand/model/variant/type/style)
 *  - Reduced / Special Offer price (rule -> variant -> model precedence)
 *  - Condition tier deduction
 */
export function calculateCatalogValuation({
  catalog,
  model,
  variantIdOrCapacity,
  phoneTypeId,
  phoneStyleId,
  conditionId,
  quantity = 1,
}: CatalogValuationParams): ValuationBreakdown {
  const safeQty = Math.max(1, Math.floor(quantity || 1));

  if (!model || conditionId === 'others-agent') {
    const tierObj = catalog.conditionTiers.find((t) => t.id === conditionId);
    const refBase = model ? model.basePriceAed : 0;
    const lineItems: ValuationLineItem[] = model
      ? [
          {
            id: 'base',
            label: `${model.name}`,
            detail: 'Custom inquiry awaiting admin review',
            amountAed: refBase,
            kind: 'base',
          },
        ]
      : [];

    return {
      currency: 'AED',
      isAgentQuote: true,
      appliedTierId: 'others-agent',
      appliedTierTitle: tierObj?.title ?? 'Custom Inquiry — Agent Review',
      maxPossibleAed: refBase,
      storageBaseAed: refBase,
      regularUnitPriceAed: refBase,
      reducedUnitPriceAed: null,
      reductionAed: 0,
      hasSpecialOffer: false,
      deductionAed: 0,
      unitEstimateAed: 0,
      quantity: safeQty,
      finalEstimateAed: 0,
      lineItems,
    };
  }

  const variants = model.variants.length > 0 ? model.variants : [];
  const selectedVariant =
    variants.find(
      (v) => v.id === variantIdOrCapacity || v.capacity === variantIdOrCapacity
    ) ?? variants[0];

  const variantLabel = selectedVariant?.capacity ?? 'Standard';
  const variantDelta = selectedVariant?.priceDeltaAed ?? 0;
  const maxStorageDelta = Math.max(...variants.map((v) => v.priceDeltaAed), 0);

  const phoneType = phoneTypeId
    ? catalog.phoneTypes.find((t) => t.id === phoneTypeId) ?? null
    : null;
  const typeAdj = phoneType?.priceAdjustmentAed ?? 0;

  const phoneStyle = phoneStyleId
    ? catalog.phoneStyles.find((s) => s.id === phoneStyleId) ?? null
    : null;
  const styleAdj = phoneStyle?.priceAdjustmentAed ?? 0;

  const matchedRule = findBestPriceRule(
    catalog.priceRules,
    model.brandId,
    model.id,
    selectedVariant?.id ?? '',
    phoneType?.id ?? null,
    phoneStyle?.id ?? null
  );

  const storageBaseAed = model.basePriceAed + variantDelta;
  const computedRegularPreRule = storageBaseAed + typeAdj + styleAdj;
  const ruleAdj = matchedRule?.priceAdjustmentAed ?? 0;

  const regularUnitPriceAed = Math.max(
    100,
    Math.round(
      typeof matchedRule?.regularPriceAed === 'number' && matchedRule.regularPriceAed >= 50
        ? matchedRule.regularPriceAed
        : computedRegularPreRule + ruleAdj
    )
  );

  // Determine reduced / special-offer price precedence:
  // 1. Matching Price Rule reduced price
  // 2. Variant reduced price (+ type/style adjustments if non-zero)
  // 3. Model reduced price (+ variant delta + type/style adjustments)
  let rawReduced: number | null = null;
  let offerLabel: string | undefined;

  if (
    matchedRule &&
    typeof matchedRule.reducedPriceAed === 'number' &&
    matchedRule.reducedPriceAed >= 50
  ) {
    rawReduced = Math.round(matchedRule.reducedPriceAed);
    offerLabel = matchedRule.offerLabel || matchedRule.label || 'Special Offer';
  } else if (
    selectedVariant &&
    typeof selectedVariant.reducedPriceAed === 'number' &&
    selectedVariant.reducedPriceAed >= 50
  ) {
    rawReduced = Math.round(selectedVariant.reducedPriceAed + typeAdj + styleAdj);
    offerLabel = selectedVariant.offerLabel || model.offerLabel || 'Special Offer';
  } else if (typeof model.reducedPriceAed === 'number' && model.reducedPriceAed >= 50) {
    rawReduced = Math.round(model.reducedPriceAed + variantDelta + typeAdj + styleAdj);
    offerLabel = model.offerLabel || 'Reduced Price';
  }

  const reducedUnitPriceAed =
    rawReduced !== null ? Math.max(100, rawReduced) : null;
  const hasSpecialOffer =
    reducedUnitPriceAed !== null && reducedUnitPriceAed !== regularUnitPriceAed;
  const offerDirection: 'bonus' | 'reduced' | 'none' = !hasSpecialOffer
    ? 'none'
    : reducedUnitPriceAed! > regularUnitPriceAed
      ? 'bonus'
      : 'reduced';
  const bonusAed =
    offerDirection === 'bonus' ? reducedUnitPriceAed! - regularUnitPriceAed : 0;
  const reductionAed =
    offerDirection === 'reduced' ? regularUnitPriceAed - reducedUnitPriceAed! : 0;
  const preConditionUnitPrice = hasSpecialOffer
    ? reducedUnitPriceAed!
    : regularUnitPriceAed;

  const tierObj =
    catalog.conditionTiers.find((t) => t.id === conditionId) ?? catalog.conditionTiers[0];

  const resolvedDeduction = resolveConditionDeduction({
    catalog,
    model,
    variantIdOrCapacity: selectedVariant?.id ?? variantIdOrCapacity,
    phoneTypeId: phoneType?.id ?? null,
    phoneStyleId: phoneStyle?.id ?? null,
    conditionId,
  });

  if (!tierObj || resolvedDeduction.deductionAed === null) {
    return {
      currency: 'AED',
      isAgentQuote: true,
      appliedTierId: conditionId,
      appliedTierTitle: tierObj?.title ?? 'Agent Review',
      maxPossibleAed: model.basePriceAed + maxStorageDelta,
      storageBaseAed,
      regularUnitPriceAed,
      reducedUnitPriceAed: hasSpecialOffer ? reducedUnitPriceAed : null,
      reductionAed,
      bonusAed,
      offerDirection,
      hasSpecialOffer,
      offerLabel: hasSpecialOffer ? offerLabel : undefined,
      phoneTypeId: phoneType?.id,
      phoneTypeName: phoneType?.name,
      typeAdjustmentAed: typeAdj,
      phoneStyleId: phoneStyle?.id,
      phoneStyleName: phoneStyle?.name,
      styleAdjustmentAed: styleAdj,
      deductionAed: 0,
      deductionSourceLabel: resolvedDeduction.sourceLabel,
      unitEstimateAed: 0,
      quantity: safeQty,
      finalEstimateAed: 0,
      lineItems: [
        {
          id: 'base',
          label: `${model.name} (${variantLabel})`,
          detail: 'Reference value',
          amountAed: regularUnitPriceAed,
          kind: 'base',
        },
      ],
    };
  }

  const deductionAed = Math.max(0, Math.round(resolvedDeduction.deductionAed));
  const unitEstimateAed = Math.max(100, preConditionUnitPrice - deductionAed);
  const finalEstimateAed = unitEstimateAed * safeQty;

  const lineItems: ValuationLineItem[] = [
    {
      id: 'base',
      label: `${model.name} (${variantLabel})`,
      detail: 'Base model & variant price',
      amountAed: storageBaseAed,
      kind: 'base',
    },
  ];

  if (phoneType && typeAdj !== 0) {
    lineItems.push({
      id: 'phone-type',
      label: `Type: ${phoneType.name}`,
      detail: phoneType.description || undefined,
      amountAed: typeAdj,
      kind: 'adjustment',
    });
  }

  if (phoneStyle && styleAdj !== 0) {
    lineItems.push({
      id: 'phone-style',
      label: `Style: ${phoneStyle.name}`,
      detail: phoneStyle.description || undefined,
      amountAed: styleAdj,
      kind: 'adjustment',
    });
  }

  if (matchedRule && !matchedRule.regularPriceAed && ruleAdj !== 0) {
    lineItems.push({
      id: 'price-rule',
      label: matchedRule.label || 'Configured pricing adjustment',
      amountAed: ruleAdj,
      kind: 'adjustment',
    });
  }

  if (hasSpecialOffer && reducedUnitPriceAed !== null) {
    if (offerDirection === 'bonus') {
      lineItems.push({
        id: 'special-offer',
        label: offerLabel || 'Bonus Offer',
        detail: `Boosted from ${formatAed(regularUnitPriceAed)}`,
        amountAed: bonusAed,
        kind: 'offer',
      });
    } else {
      lineItems.push({
        id: 'special-offer',
        label: offerLabel || 'Updated Market Rate',
        detail: `Adjusted from ${formatAed(regularUnitPriceAed)}`,
        amountAed: -reductionAed,
        kind: 'adjustment',
      });
    }
  }

  if (deductionAed > 0) {
    lineItems.push({
      id: 'tier-deduction',
      label: `${tierObj.title} condition adjustment`,
      detail: tierObj.summary,
      amountAed: -deductionAed,
      kind: 'deduction',
    });
  }

  return {
    currency: 'AED',
    isAgentQuote: false,
    appliedTierId: tierObj.id,
    appliedTierTitle: tierObj.title,
    maxPossibleAed: model.basePriceAed + maxStorageDelta,
    storageBaseAed,
    regularUnitPriceAed,
    reducedUnitPriceAed: hasSpecialOffer ? reducedUnitPriceAed : null,
    reductionAed,
    bonusAed,
    offerDirection,
    hasSpecialOffer,
    offerLabel: hasSpecialOffer ? offerLabel : undefined,
    phoneTypeId: phoneType?.id,
    phoneTypeName: phoneType?.name,
    typeAdjustmentAed: typeAdj,
    phoneStyleId: phoneStyle?.id,
    phoneStyleName: phoneStyle?.name,
    styleAdjustmentAed: styleAdj,
    deductionAed,
    deductionSourceLabel: resolvedDeduction.sourceLabel,
    unitEstimateAed,
    quantity: safeQty,
    finalEstimateAed,
    lineItems,
  };
}

/**
 * Customer-guarded valuation wrapper enforcing verified account access.
 */
export function calculateCustomerValuation(params: {
  modelId: string | null;
  variantIdOrCapacity: string | null;
  phoneTypeId?: string | null;
  phoneStyleId?: string | null;
  conditionId: ConditionId;
  quantity?: number;
}): ValuationBreakdown {
  const catalog = getCustomerCatalog();
  const model = params.modelId
    ? catalog.models.find((m) => m.id === params.modelId) ?? null
    : null;
  return calculateCatalogValuation({
    catalog,
    model,
    variantIdOrCapacity: params.variantIdOrCapacity,
    phoneTypeId: params.phoneTypeId,
    phoneStyleId: params.phoneStyleId,
    conditionId: params.conditionId,
    quantity: params.quantity,
  });
}

/**
 * Backwards-compatible valuation wrapper delegating to the dynamic catalog engine.
 */
export function calculateValuation(
  model: PhoneModel | null,
  storageCapacity: StorageCapacity | null,
  conditionId: ConditionId,
  quantity = 1
): ValuationBreakdown {
  const catalog = getCatalogSnapshotInternal();
  const catalogModel = model
    ? catalog.models.find((m) => m.id === model.id) ?? null
    : null;
  return calculateCatalogValuation({
    catalog,
    model: catalogModel,
    variantIdOrCapacity: storageCapacity,
    conditionId,
    quantity,
  });
}
