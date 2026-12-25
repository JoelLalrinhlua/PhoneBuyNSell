import { SECURITY_RULES } from '../config/security';
import { randomDigits, readJson, writeJson } from '../lib/storage';
import type { PhoneModel, QuoteRecord, StorageCapacity, ValuationBreakdown } from '../types/buyback';

export const QUOTES_STORAGE_KEY = 'arsouq_quotes_v1';

export function listAllQuotes(): QuoteRecord[] {
  const parsed = readJson<QuoteRecord[]>(localStorage, QUOTES_STORAGE_KEY, []);
  return Array.isArray(parsed) ? parsed : [];
}

function persistQuotes(quotes: QuoteRecord[]): void {
  writeJson(localStorage, QUOTES_STORAGE_KEY, quotes);
}

export function listQuotesForUser(userId: string): QuoteRecord[] {
  return listAllQuotes()
    .filter((q) => q.userId === userId)
    .sort((a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime());
}

export function getQuote(quoteRef: string): QuoteRecord | null {
  return listAllQuotes().find((q) => q.quoteRef === quoteRef) ?? null;
}

export function isQuoteExpired(quote: QuoteRecord, now = Date.now()): boolean {
  return new Date(quote.expiresAtIso).getTime() <= now;
}

export interface QuoteInput {
  userId: string;
  model: PhoneModel;
  brandName: string;
  storage: StorageCapacity;
  colorName: string;
  valuation: ValuationBreakdown;
}

/**
 * Logs a quote whenever a verified user sees a price. If an identical, still-valid,
 * unconverted quote exists for this user, it is reused (same price, same expiry).
 */
export function createOrReuseQuote(input: QuoteInput): QuoteRecord {
  const now = Date.now();
  const quotes = listAllQuotes();
  const existing = quotes.find(
    (q) =>
      q.userId === input.userId &&
      q.modelId === input.model.id &&
      q.storage === input.storage &&
      q.conditionId === input.valuation.appliedTierId &&
      q.quantity === input.valuation.quantity &&
      q.unitEstimateAed === input.valuation.unitEstimateAed &&
      !q.convertedToOrderRef &&
      !isQuoteExpired(q, now)
  );
  if (existing) {
    if (existing.colorName !== input.colorName) {
      const updated = { ...existing, colorName: input.colorName };
      persistQuotes(quotes.map((q) => (q.quoteRef === existing.quoteRef ? updated : q)));
      return updated;
    }
    return existing;
  }

  const quote: QuoteRecord = {
    quoteRef: `ARS-Q-${randomDigits(6)}`,
    userId: input.userId,
    brandId: input.model.brandId,
    brandName: input.brandName,
    modelId: input.model.id,
    modelName: input.model.name,
    storage: input.storage,
    colorName: input.colorName,
    conditionId: input.valuation.appliedTierId,
    conditionTitle: input.valuation.appliedTierTitle,
    quantity: input.valuation.quantity,
    unitEstimateAed: input.valuation.unitEstimateAed,
    finalEstimateAed: input.valuation.finalEstimateAed,
    createdAtIso: new Date(now).toISOString(),
    expiresAtIso: new Date(now + SECURITY_RULES.quotes.validityMs).toISOString(),
  };
  persistQuotes([quote, ...quotes]);
  return quote;
}

export function markQuoteConverted(quoteRef: string, orderRef: string): void {
  const quotes = listAllQuotes();
  persistQuotes(
    quotes.map((q) => (q.quoteRef === quoteRef ? { ...q, convertedToOrderRef: orderRef } : q))
  );
}

export function deleteQuotesForUser(userId: string): void {
  persistQuotes(listAllQuotes().filter((q) => q.userId !== userId));
}

export function insertQuotes(newQuotes: QuoteRecord[]): void {
  const quotes = listAllQuotes();
  const refs = new Set(quotes.map((q) => q.quoteRef));
  persistQuotes([...newQuotes.filter((q) => !refs.has(q.quoteRef)), ...quotes]);
}

export function removeDemoQuotes(): void {
  persistQuotes(listAllQuotes().filter((q) => !q.isDemo));
}

export interface QuoteStats {
  total: number;
  last24h: number;
  converted: number;
  conversionPct: number;
}

export function getQuoteStats(quotes: QuoteRecord[], now = Date.now()): QuoteStats {
  const total = quotes.length;
  const last24h = quotes.filter((q) => now - new Date(q.createdAtIso).getTime() < 86_400_000).length;
  const converted = quotes.filter((q) => q.convertedToOrderRef).length;
  return { total, last24h, converted, conversionPct: total > 0 ? Math.round((converted / total) * 100) : 0 };
}

export function formatQuoteExpiry(quote: QuoteRecord, now = Date.now()): string {
  const ms = new Date(quote.expiresAtIso).getTime() - now;
  if (ms <= 0) return 'Expired';
  const hours = Math.floor(ms / 3_600_000);
  const mins = Math.floor((ms % 3_600_000) / 60_000);
  if (hours >= 1) return `${hours}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
}
