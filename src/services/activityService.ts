import { randomId, readJson, writeJson } from '../lib/storage';
import { calculateCatalogValuation, formatAed, resolveConditionDeduction } from '../lib/valuationEngine';
import { assertAdminSession } from './authGuard';
import { getAdminCatalog } from './catalogService';
import type { ConditionId } from '../types/buyback';

export const ACTIVITY_STORAGE_KEY = 'arsouq_seller_activity_v1';
export const ACTIVITY_SESSION_ID_KEY = 'arsouq_activity_session_id_v1';

export const MAX_STORED_SESSIONS = 2000;
export const MAX_EVENTS_PER_SESSION = 60;
export const SESSION_IDLE_SPLIT_MS = 2 * 3_600_000; // 2 hours
export const LIVE_ACTIVE_WINDOW_MS = 15 * 60_000; // 15 minutes
const DOUBLE_CLICK_DEDUPE_MS = 1000;

export type SellerActivityStep = 1 | 2 | 3 | 4 | 5 | 6;

export type SellerActivityEventType =
  | 'brand_selected'
  | 'custom_device_selected'
  | 'model_searched'
  | 'series_filtered'
  | 'model_selected'
  | 'storage_selected'
  | 'color_selected'
  | 'phone_type_selected'
  | 'phone_style_selected'
  | 'storage_confirmed'
  | 'condition_inspected'
  | 'condition_confirmed'
  | 'video_chapter_clicked'
  | 'photos_added'
  | 'inspection_remark_added'
  | 'lot_item_added'
  | 'offer_step_reached'
  | 'offer_unlocked'
  | 'quantity_changed'
  | 'collection_submitted';

export type SellerActivityEventCategory =
  | 'all'
  | 'brand'
  | 'model'
  | 'storage'
  | 'condition'
  | 'video'
  | 'offer';

export type SellerJourneyOutcome = 'browsing' | 'dropped_off' | 'offer_viewed' | 'completed';

export type SellerLeadFollowUpStatus = 'new' | 'reviewed' | 'contacted' | 'ignored';

export interface ConditionCheckSnapshot {
  conditionId: ConditionId;
  conditionTitle: string;
  deductionAed: number | null; // 0 = No deduction, >0 = -AED X, null = Agent review
  deductionSourceLabel?: string;
  action: 'inspected' | 'confirmed';
  atIso: string;
}

export interface SellerActivityEvent {
  id: string;
  sessionId: string;
  atIso: string;
  step: SellerActivityStep;
  type: SellerActivityEventType;
  label: string;
  brandId?: string;
  brandName?: string;
  modelId?: string;
  modelName?: string;
  variantId?: string;
  storage?: string;
  colorName?: string;
  phoneTypeId?: string;
  phoneTypeName?: string;
  phoneStyleId?: string;
  phoneStyleName?: string;
  conditionId?: ConditionId;
  conditionTitle?: string;
  deductionAed?: number | null;
  deductionSourceLabel?: string;
  estimatedPriceAed?: number | null;
  searchQuery?: string;
  inquiryRef?: string;
  quantity?: number;
  inspectionRemarks?: string;
}

export interface SellerActivitySession {
  id: string;
  userId: string;
  userName: string;
  userPhoneE164: string;
  userArea?: string;
  startedAtIso: string;
  lastEventAtIso: string;
  furthestStep: SellerActivityStep;
  lastStep: SellerActivityStep;
  brandId?: string;
  brandName?: string;
  modelId?: string;
  modelName?: string;
  storage?: string;
  colorName?: string;
  phoneTypeName?: string;
  phoneStyleName?: string;
  conditionId?: ConditionId;
  conditionTitle?: string;
  lastDeductionAed?: number | null;
  lastDeductionSource?: string;
  estimatedOfferAed?: number | null;
  quantity?: number;
  inspectionRemarks?: string;
  isCustomDevice?: boolean;
  brandsExplored: string[];
  modelsExplored: string[];
  storagesExplored: string[];
  conditionsChecked: ConditionCheckSnapshot[];
  hasUnlockedOffer: boolean;
  hasCompletedSale: boolean;
  inquiryRef?: string;
  followUpStatus: SellerLeadFollowUpStatus;
  adminNote?: string;
  tags?: string[];
  totalClicks: number;
  events: SellerActivityEvent[];
  isDemo?: boolean;
}

export interface SellerActivityPersonSummary {
  userId: string;
  userName: string;
  userPhoneE164: string;
  userArea?: string;
  sessionCount: number;
  totalClicks: number;
  completedCount: number;
  offerViewedCount: number;
  droppedCount: number;
  liveCount: number;
  furthestStep: SellerActivityStep;
  lastEventAtIso: string;
  brandsExplored: string[];
  modelsExplored: string[];
  storagesExplored: string[];
  conditionsChecked: ConditionCheckSnapshot[];
  highestEstOfferAed: number | null;
  latestSession: SellerActivitySession;
  sessions: SellerActivitySession[];
}

export interface SellerActivityAnalytics {
  totalSessions: number;
  liveCount: number;
  droppedCount: number;
  offerViewedCount: number;
  completedCount: number;
  checkedDeductionsCount: number;
  totalClicks: number;
  conversionPct: number;
  funnel: {
    step: number;
    label: string;
    count: number;
    pctOfTotal: number;
    dropOffFromPrev: number;
  }[];
  topBrands: {
    name: string;
    sessions: number;
    dropped: number;
    dropOffPct: number;
  }[];
  topModels: {
    name: string;
    brandName: string;
    modelId?: string;
    sessions: number;
    dropped: number;
    dropOffPct: number;
  }[];
  topConditions: {
    conditionId: ConditionId;
    title: string;
    inspectedCount: number;
    confirmedCount: number;
    avgDeductionAed: number | null;
    hasAgentReview: boolean;
  }[];
  topStorages: {
    capacity: string;
    sessions: number;
  }[];
}

export interface TrackSellerClickInput {
  sessionId: string;
  user: {
    id: string;
    fullName: string;
    phoneE164: string;
    area?: string;
  };
  step: SellerActivityStep;
  type: SellerActivityEventType;
  label: string;
  brandId?: string;
  brandName?: string;
  modelId?: string;
  modelName?: string;
  variantId?: string;
  storage?: string;
  colorName?: string;
  phoneTypeId?: string;
  phoneTypeName?: string;
  phoneStyleId?: string;
  phoneStyleName?: string;
  conditionId?: ConditionId;
  conditionTitle?: string;
  deductionAed?: number | null;
  deductionSourceLabel?: string;
  estimatedPriceAed?: number | null;
  searchQuery?: string;
  inquiryRef?: string;
  quantity?: number;
  inspectionRemarks?: string;
  isCustomDevice?: boolean;
  hasUnlockedOffer?: boolean;
  hasCompletedSale?: boolean;
}

// ---------------------------------------------------------------------------
// Database-Ready Storage Adapter (swap to Supabase/Firebase/Postgres later)
// ---------------------------------------------------------------------------

export interface ActivityStorageAdapter {
  readonly kind: 'localStorage' | 'remote';
  loadSessions(): SellerActivitySession[];
  saveSessions(sessions: SellerActivitySession[]): boolean;
}

const localStorageAdapter: ActivityStorageAdapter = {
  kind: 'localStorage',
  loadSessions(): SellerActivitySession[] {
    const raw = readJson<unknown>(localStorage, ACTIVITY_STORAGE_KEY, []);
    return Array.isArray(raw) ? (raw as SellerActivitySession[]) : [];
  },
  saveSessions(sessions: SellerActivitySession[]): boolean {
    return writeJson(localStorage, ACTIVITY_STORAGE_KEY, sessions);
  },
};

let activeAdapter: ActivityStorageAdapter = localStorageAdapter;

export function setActivityStorageAdapter(adapter: ActivityStorageAdapter): void {
  activeAdapter = adapter;
}

export function getActivityStorageAdapterKind(): 'localStorage' | 'remote' {
  return activeAdapter.kind;
}

// ---------------------------------------------------------------------------
// Normalization & Persistence Helpers
// ---------------------------------------------------------------------------

function clampStep(step: unknown): SellerActivityStep {
  const num = typeof step === 'number' ? Math.round(step) : 1;
  if (num <= 1) return 1;
  if (num === 2) return 2;
  if (num === 3) return 3;
  if (num === 4) return 4;
  if (num === 5) return 5;
  return 6;
}

function appendUnique(list: string[], value: string | undefined): string[] {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return list;
  if (list.includes(trimmed)) return list;
  return [...list, trimmed];
}

function normalizeFollowUpStatus(status: unknown): SellerLeadFollowUpStatus {
  if (
    status === 'new' ||
    status === 'reviewed' ||
    status === 'contacted' ||
    status === 'ignored'
  ) {
    return status;
  }
  return 'new';
}

function normalizeSession(raw: SellerActivitySession): SellerActivitySession {
  const events = Array.isArray(raw.events) ? raw.events : [];
  const conditionsChecked = Array.isArray(raw.conditionsChecked) ? raw.conditionsChecked : [];
  return {
    ...raw,
    furthestStep: clampStep(raw.furthestStep),
    lastStep: clampStep(raw.lastStep),
    brandsExplored: Array.isArray(raw.brandsExplored) ? raw.brandsExplored : [],
    modelsExplored: Array.isArray(raw.modelsExplored) ? raw.modelsExplored : [],
    storagesExplored: Array.isArray(raw.storagesExplored) ? raw.storagesExplored : [],
    conditionsChecked,
    hasUnlockedOffer: Boolean(raw.hasUnlockedOffer),
    hasCompletedSale: Boolean(raw.hasCompletedSale),
    followUpStatus: normalizeFollowUpStatus(raw.followUpStatus),
    tags: Array.isArray(raw.tags) ? raw.tags : undefined,
    totalClicks: typeof raw.totalClicks === 'number' ? raw.totalClicks : events.length,
    events,
  };
}

function sortSessionsNewestFirst(sessions: SellerActivitySession[]): SellerActivitySession[] {
  return [...sessions].sort(
    (a, b) => new Date(b.lastEventAtIso).getTime() - new Date(a.lastEventAtIso).getTime()
  );
}

/**
 * Quota-safe persistence: trims to MAX_STORED_SESSIONS and progressively compacts
 * oldest sessions if browser storage quota is full so seller clicks never throw.
 */
function persistSessions(sessions: SellerActivitySession[]): void {
  const ordered = sortSessionsNewestFirst(sessions).slice(0, MAX_STORED_SESSIONS);
  if (activeAdapter.saveSessions(ordered)) return;

  const half = ordered.slice(0, Math.max(200, Math.floor(ordered.length / 2)));
  if (activeAdapter.saveSessions(half)) return;

  activeAdapter.saveSessions(ordered.slice(0, 200));
}

// ---------------------------------------------------------------------------
// Session ID Lifecycle (sessionStorage)
// ---------------------------------------------------------------------------

interface StoredActivitySessionPointer {
  sessionId: string;
  userId: string;
  lastTouchMs: number;
}

export function getOrCreateSellActivitySessionId(userId: string): string {
  const now = Date.now();
  try {
    const raw = sessionStorage.getItem(ACTIVITY_SESSION_ID_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredActivitySessionPointer>;
      if (
        typeof parsed.sessionId === 'string' &&
        parsed.sessionId.length > 0 &&
        parsed.userId === userId &&
        typeof parsed.lastTouchMs === 'number' &&
        now - parsed.lastTouchMs < SESSION_IDLE_SPLIT_MS
      ) {
        const refreshed: StoredActivitySessionPointer = {
          sessionId: parsed.sessionId,
          userId,
          lastTouchMs: now,
        };
        sessionStorage.setItem(ACTIVITY_SESSION_ID_KEY, JSON.stringify(refreshed));
        return parsed.sessionId;
      }
    }
    const newSessionId = randomId('act_', 8);
    const pointer: StoredActivitySessionPointer = {
      sessionId: newSessionId,
      userId,
      lastTouchMs: now,
    };
    sessionStorage.setItem(ACTIVITY_SESSION_ID_KEY, JSON.stringify(pointer));
    return newSessionId;
  } catch {
    return randomId('act_', 8);
  }
}

export function resetSellActivitySessionId(): void {
  try {
    sessionStorage.removeItem(ACTIVITY_SESSION_ID_KEY);
  } catch {
    // Ignore storage errors
  }
}

// ---------------------------------------------------------------------------
// Read & Tracking Functions
// ---------------------------------------------------------------------------

export function listActivitySessions(): SellerActivitySession[] {
  const loaded = activeAdapter.loadSessions();
  const valid = loaded.filter(
    (s) => s && typeof s.id === 'string' && typeof s.userId === 'string'
  );
  return sortSessionsNewestFirst(valid.map(normalizeSession));
}

export function getActivitySession(sessionId: string): SellerActivitySession | null {
  return listActivitySessions().find((s) => s.id === sessionId) ?? null;
}

export function trackSellerClick(input: TrackSellerClickInput): SellerActivitySession | null {
  try {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const sessions = listActivitySessions();
    const idx = sessions.findIndex((s) => s.id === input.sessionId);

    const existing = idx >= 0 ? sessions[idx] : null;

    // Deduplicate accidental double-clicks (same type + label within 1000ms)
    if (existing && existing.events.length > 0) {
      const lastEvent = existing.events[existing.events.length - 1];
      const deltaMs = nowMs - new Date(lastEvent.atIso).getTime();
      if (
        lastEvent.type === input.type &&
        lastEvent.label === input.label &&
        deltaMs >= 0 &&
        deltaMs < DOUBLE_CLICK_DEDUPE_MS
      ) {
        return existing;
      }
    }

    const newEvent: SellerActivityEvent = {
      id: randomId('evt_', 8),
      sessionId: input.sessionId,
      atIso: nowIso,
      step: input.step,
      type: input.type,
      label: input.label,
      brandId: input.brandId,
      brandName: input.brandName,
      modelId: input.modelId,
      modelName: input.modelName,
      variantId: input.variantId,
      storage: input.storage,
      colorName: input.colorName,
      phoneTypeId: input.phoneTypeId,
      phoneTypeName: input.phoneTypeName,
      phoneStyleId: input.phoneStyleId,
      phoneStyleName: input.phoneStyleName,
      conditionId: input.conditionId,
      conditionTitle: input.conditionTitle,
      deductionAed: input.deductionAed,
      deductionSourceLabel: input.deductionSourceLabel,
      estimatedPriceAed: input.estimatedPriceAed,
      searchQuery: input.searchQuery,
      inquiryRef: input.inquiryRef,
      quantity: input.quantity,
      inspectionRemarks: input.inspectionRemarks?.trim() || undefined,
    };

    let nextSession: SellerActivitySession;

    if (!existing) {
      const conditionsChecked: ConditionCheckSnapshot[] =
        (input.type === 'condition_inspected' || input.type === 'condition_confirmed') &&
        input.conditionId &&
        input.conditionTitle
          ? [
              {
                conditionId: input.conditionId,
                conditionTitle: input.conditionTitle,
                deductionAed: input.deductionAed ?? null,
                deductionSourceLabel: input.deductionSourceLabel,
                action: input.type === 'condition_confirmed' ? 'confirmed' : 'inspected',
                atIso: nowIso,
              },
            ]
          : [];

      nextSession = normalizeSession({
        id: input.sessionId,
        userId: input.user.id,
        userName: input.user.fullName.trim() || 'Seller',
        userPhoneE164: input.user.phoneE164.trim(),
        userArea: input.user.area?.trim() || undefined,
        startedAtIso: nowIso,
        lastEventAtIso: nowIso,
        furthestStep: input.step,
        lastStep: input.step,
        brandId: input.brandId,
        brandName: input.brandName,
        modelId: input.modelId,
        modelName: input.modelName,
        storage: input.storage,
        colorName: input.colorName,
        phoneTypeName: input.phoneTypeName,
        phoneStyleName: input.phoneStyleName,
        conditionId: input.conditionId,
        conditionTitle: input.conditionTitle,
        lastDeductionAed: input.deductionAed,
        lastDeductionSource: input.deductionSourceLabel,
        estimatedOfferAed: input.estimatedPriceAed,
        quantity: input.quantity,
        inspectionRemarks: input.inspectionRemarks?.trim() || undefined,
        isCustomDevice: input.isCustomDevice,
        brandsExplored: appendUnique([], input.brandName),
        modelsExplored: appendUnique([], input.modelName),
        storagesExplored: appendUnique([], input.storage),
        conditionsChecked,
        hasUnlockedOffer: Boolean(input.hasUnlockedOffer),
        hasCompletedSale: Boolean(input.hasCompletedSale),
        inquiryRef: input.inquiryRef,
        followUpStatus: 'new',
        totalClicks: 1,
        events: [newEvent],
      });

      persistSessions([nextSession, ...sessions]);
      return nextSession;
    }

    // Update current selections, clearing stale downstream specs when brand/model changes
    const switchedBrand =
      input.type === 'brand_selected' &&
      Boolean(input.brandId) &&
      input.brandId !== existing.brandId;
    const switchedModel =
      input.type === 'model_selected' &&
      Boolean(input.modelId) &&
      input.modelId !== existing.modelId;

    let brandId = existing.brandId;
    let brandName = existing.brandName;
    let modelId = existing.modelId;
    let modelName = existing.modelName;
    let storage = existing.storage;
    let colorName = existing.colorName;
    let phoneTypeName = existing.phoneTypeName;
    let phoneStyleName = existing.phoneStyleName;
    let conditionId = existing.conditionId;
    let conditionTitle = existing.conditionTitle;
    let lastDeductionAed = existing.lastDeductionAed;
    let lastDeductionSource = existing.lastDeductionSource;
    let estimatedOfferAed = existing.estimatedOfferAed;
    let quantity = existing.quantity;
    let inspectionRemarks = existing.inspectionRemarks;
    let isCustomDevice = existing.isCustomDevice;

    if (switchedBrand) {
      modelId = undefined;
      modelName = undefined;
      storage = undefined;
      colorName = undefined;
      phoneTypeName = undefined;
      phoneStyleName = undefined;
      conditionId = undefined;
      conditionTitle = undefined;
      lastDeductionAed = undefined;
      lastDeductionSource = undefined;
      estimatedOfferAed = undefined;
      inspectionRemarks = undefined;
      isCustomDevice = false;
    } else if (switchedModel) {
      storage = undefined;
      colorName = undefined;
      phoneTypeName = undefined;
      phoneStyleName = undefined;
      conditionId = undefined;
      conditionTitle = undefined;
      lastDeductionAed = undefined;
      lastDeductionSource = undefined;
      inspectionRemarks = undefined;
      isCustomDevice = false;
    }

    if (input.brandId !== undefined) brandId = input.brandId;
    if (input.brandName !== undefined) brandName = input.brandName;
    if (input.modelId !== undefined) modelId = input.modelId;
    if (input.modelName !== undefined) modelName = input.modelName;
    if (input.storage !== undefined) storage = input.storage;
    if (input.colorName !== undefined) colorName = input.colorName;
    if (input.phoneTypeName !== undefined) phoneTypeName = input.phoneTypeName;
    if (input.phoneStyleName !== undefined) phoneStyleName = input.phoneStyleName;
    if (input.conditionId !== undefined) conditionId = input.conditionId;
    if (input.conditionTitle !== undefined) conditionTitle = input.conditionTitle;
    if (input.deductionAed !== undefined) lastDeductionAed = input.deductionAed;
    if (input.deductionSourceLabel !== undefined) lastDeductionSource = input.deductionSourceLabel;
    if (input.estimatedPriceAed !== undefined) estimatedOfferAed = input.estimatedPriceAed;
    if (input.quantity !== undefined) quantity = input.quantity;
    if (input.inspectionRemarks !== undefined) {
      inspectionRemarks = input.inspectionRemarks.trim() || undefined;
    }
    if (input.isCustomDevice !== undefined) isCustomDevice = input.isCustomDevice;

    // Update condition checks list (preserving history of all conditions inspected/confirmed)
    let conditionsChecked = existing.conditionsChecked;
    if (
      (input.type === 'condition_inspected' || input.type === 'condition_confirmed') &&
      input.conditionId &&
      input.conditionTitle
    ) {
      const incomingAction: 'inspected' | 'confirmed' =
        input.type === 'condition_confirmed' ? 'confirmed' : 'inspected';
      const existingCheckIdx = conditionsChecked.findIndex(
        (c) => c.conditionId === input.conditionId
      );
      if (existingCheckIdx >= 0) {
        const prevCheck = conditionsChecked[existingCheckIdx];
        const nextCheck: ConditionCheckSnapshot = {
          conditionId: input.conditionId,
          conditionTitle: input.conditionTitle,
          deductionAed: input.deductionAed ?? prevCheck.deductionAed,
          deductionSourceLabel: input.deductionSourceLabel ?? prevCheck.deductionSourceLabel,
          action:
            prevCheck.action === 'confirmed' || incomingAction === 'confirmed'
              ? 'confirmed'
              : 'inspected',
          atIso: nowIso,
        };
        conditionsChecked = conditionsChecked.map((c, i) =>
          i === existingCheckIdx ? nextCheck : c
        );
      } else {
        conditionsChecked = [
          ...conditionsChecked,
          {
            conditionId: input.conditionId,
            conditionTitle: input.conditionTitle,
            deductionAed: input.deductionAed ?? null,
            deductionSourceLabel: input.deductionSourceLabel,
            action: incomingAction,
            atIso: nowIso,
          },
        ];
      }
    }

    // Cap events per session while keeping the newest MAX_EVENTS_PER_SESSION
    const appendedEvents = [...existing.events, newEvent];
    const cappedEvents =
      appendedEvents.length > MAX_EVENTS_PER_SESSION
        ? appendedEvents.slice(appendedEvents.length - MAX_EVENTS_PER_SESSION)
        : appendedEvents;

    nextSession = normalizeSession({
      ...existing,
      userName: input.user.fullName.trim() || existing.userName,
      userPhoneE164: input.user.phoneE164.trim() || existing.userPhoneE164,
      userArea: input.user.area?.trim() || existing.userArea,
      lastEventAtIso: nowIso,
      furthestStep: Math.max(existing.furthestStep, input.step) as SellerActivityStep,
      lastStep: input.step,
      brandId,
      brandName,
      modelId,
      modelName,
      storage,
      colorName,
      phoneTypeName,
      phoneStyleName,
      conditionId,
      conditionTitle,
      lastDeductionAed,
      lastDeductionSource,
      estimatedOfferAed,
      quantity,
      inspectionRemarks,
      isCustomDevice,
      brandsExplored: appendUnique(existing.brandsExplored, input.brandName),
      modelsExplored: appendUnique(existing.modelsExplored, input.modelName),
      storagesExplored: appendUnique(existing.storagesExplored, input.storage),
      conditionsChecked,
      hasUnlockedOffer: existing.hasUnlockedOffer || Boolean(input.hasUnlockedOffer),
      hasCompletedSale: existing.hasCompletedSale || Boolean(input.hasCompletedSale),
      inquiryRef: input.inquiryRef ?? existing.inquiryRef,
      totalClicks: existing.totalClicks + 1,
      events: cappedEvents,
    });

    const nextList = [...sessions];
    nextList[idx] = nextSession;
    persistSessions(nextList);
    return nextSession;
  } catch {
    // Never let analytics tracking break the customer sell flow
    return null;
  }
}

// ---------------------------------------------------------------------------
// Formatting, Classification & Narrative Helpers
// ---------------------------------------------------------------------------

export function deriveSessionOutcome(
  session: SellerActivitySession,
  nowMs: number
): SellerJourneyOutcome {
  if (session.hasCompletedSale) return 'completed';
  if (session.hasUnlockedOffer) return 'offer_viewed';
  const lastMs = new Date(session.lastEventAtIso).getTime();
  if (!Number.isNaN(lastMs) && nowMs - lastMs <= LIVE_ACTIVE_WINDOW_MS) {
    return 'browsing';
  }
  return 'dropped_off';
}

export function getEventCategory(
  type: SellerActivityEventType
): Exclude<SellerActivityEventCategory, 'all'> {
  switch (type) {
    case 'brand_selected':
    case 'custom_device_selected':
      return 'brand';
    case 'model_searched':
    case 'series_filtered':
    case 'model_selected':
      return 'model';
    case 'storage_selected':
    case 'color_selected':
    case 'phone_type_selected':
    case 'phone_style_selected':
    case 'storage_confirmed':
      return 'storage';
    case 'condition_inspected':
    case 'condition_confirmed':
      return 'condition';
    case 'video_chapter_clicked':
    case 'photos_added':
    case 'inspection_remark_added':
      return 'video';
    case 'lot_item_added':
    case 'offer_step_reached':
    case 'offer_unlocked':
    case 'quantity_changed':
    case 'collection_submitted':
      return 'offer';
  }
}

export function formatDeductionShort(deductionAed: number | null | undefined): string {
  if (deductionAed === null || deductionAed === undefined) return 'Agent review';
  if (deductionAed <= 0) return 'No deduction';
  return `-${formatAed(deductionAed)}`;
}

export function getStepShortLabel(step: SellerActivityStep): string {
  switch (step) {
    case 1:
      return 'Brand';
    case 2:
      return 'Model';
    case 3:
      return 'Storage';
    case 4:
      return 'Condition';
    case 5:
      return 'Video';
    case 6:
      return 'Offer';
  }
}

export function buildSessionNarrative(session: SellerActivitySession, nowMs: number): string {
  const outcome = deriveSessionOutcome(session, nowMs);
  const parts: string[] = [];

  if (session.isCustomDevice && !session.modelName) {
    parts.push('clicked "Phone not listed" for a custom inquiry');
  } else if (session.modelName) {
    const spec = [session.storage, session.phoneTypeName, session.phoneStyleName]
      .filter(Boolean)
      .join(' ');
    parts.push(
      `selected ${session.brandName ? `${session.brandName} ` : ''}${session.modelName}${spec ? ` (${spec})` : ''}`
    );
  } else if (session.brandName) {
    parts.push(`clicked brand ${session.brandName}`);
  } else {
    parts.push('started browsing the sell flow');
  }

  if (session.conditionsChecked.length > 0) {
    const summary = session.conditionsChecked
      .slice(0, 3)
      .map((c) => `${c.conditionTitle} (${formatDeductionShort(c.deductionAed)})`)
      .join(', ');
    const extra =
      session.conditionsChecked.length > 3
        ? ` +${session.conditionsChecked.length - 3} more`
        : '';
    parts.push(`checked ${summary}${extra}`);
  }

  if (outcome === 'completed') {
    parts.push(
      session.inquiryRef
        ? `and completed booking ${session.inquiryRef}.`
        : 'and completed the sale booking.'
    );
  } else if (outcome === 'offer_viewed') {
    parts.push(
      session.inquiryRef
        ? `and unlocked offer ${session.inquiryRef} without finishing collection.`
        : 'and unlocked the offer without submitting collection details.'
    );
  } else if (outcome === 'browsing') {
    parts.push(`and is currently active on Step ${session.lastStep} (${getStepShortLabel(session.lastStep)}).`);
  } else {
    parts.push(`and left on Step ${session.lastStep} (${getStepShortLabel(session.lastStep)}) without finishing.`);
  }

  return `${session.userName} ${parts.join(', ')}`;
}

// ---------------------------------------------------------------------------
// Grouping ("By seller") & Funnel Analytics
// ---------------------------------------------------------------------------

export function aggregateActivityBySeller(
  sessions: SellerActivitySession[],
  nowMs: number
): SellerActivityPersonSummary[] {
  const byUser = new Map<string, SellerActivitySession[]>();
  for (const s of sessions) {
    const group = byUser.get(s.userId);
    if (group) group.push(s);
    else byUser.set(s.userId, [s]);
  }

  const summaries: SellerActivityPersonSummary[] = [];

  for (const [userId, userSessions] of byUser.entries()) {
    const sorted = sortSessionsNewestFirst(userSessions);
    const latest = sorted[0];

    let totalClicks = 0;
    let completedCount = 0;
    let offerViewedCount = 0;
    let droppedCount = 0;
    let liveCount = 0;
    let furthestStep: SellerActivityStep = 1;
    let highestEstOfferAed: number | null = null;
    let brandsExplored: string[] = [];
    let modelsExplored: string[] = [];
    let storagesExplored: string[] = [];
    const conditionMap = new Map<ConditionId, ConditionCheckSnapshot>();

    for (const s of sorted) {
      totalClicks += s.totalClicks;
      if (s.furthestStep > furthestStep) furthestStep = s.furthestStep;
      const outcome = deriveSessionOutcome(s, nowMs);
      if (outcome === 'completed') completedCount += 1;
      else if (outcome === 'offer_viewed') offerViewedCount += 1;
      else if (outcome === 'browsing') liveCount += 1;
      else droppedCount += 1;

      if (typeof s.estimatedOfferAed === 'number' && s.estimatedOfferAed > 0) {
        highestEstOfferAed =
          highestEstOfferAed === null
            ? s.estimatedOfferAed
            : Math.max(highestEstOfferAed, s.estimatedOfferAed);
      }

      for (const b of s.brandsExplored) brandsExplored = appendUnique(brandsExplored, b);
      for (const m of s.modelsExplored) modelsExplored = appendUnique(modelsExplored, m);
      for (const st of s.storagesExplored) storagesExplored = appendUnique(storagesExplored, st);

      for (const c of s.conditionsChecked) {
        const prev = conditionMap.get(c.conditionId);
        if (!prev) {
          conditionMap.set(c.conditionId, c);
        } else {
          const newer =
            new Date(c.atIso).getTime() >= new Date(prev.atIso).getTime() ? c : prev;
          conditionMap.set(c.conditionId, {
            ...newer,
            action:
              prev.action === 'confirmed' || c.action === 'confirmed'
                ? 'confirmed'
                : 'inspected',
          });
        }
      }
    }

    summaries.push({
      userId,
      userName: latest.userName,
      userPhoneE164: latest.userPhoneE164,
      userArea: latest.userArea,
      sessionCount: sorted.length,
      totalClicks,
      completedCount,
      offerViewedCount,
      droppedCount,
      liveCount,
      furthestStep,
      lastEventAtIso: latest.lastEventAtIso,
      brandsExplored,
      modelsExplored,
      storagesExplored,
      conditionsChecked: Array.from(conditionMap.values()),
      highestEstOfferAed,
      latestSession: latest,
      sessions: sorted,
    });
  }

  return summaries.sort(
    (a, b) => new Date(b.lastEventAtIso).getTime() - new Date(a.lastEventAtIso).getTime()
  );
}

export function computeActivityAnalytics(
  sessions: SellerActivitySession[],
  nowMs: number
): SellerActivityAnalytics {
  const totalSessions = sessions.length;
  let liveCount = 0;
  let droppedCount = 0;
  let offerViewedCount = 0;
  let completedCount = 0;
  let checkedDeductionsCount = 0;
  let totalClicks = 0;

  const stepCounts = [0, 0, 0, 0, 0, 0, 0]; // 1..6 + 7 (completed)
  const brandStats = new Map<string, { sessions: number; dropped: number }>();
  const modelStats = new Map<
    string,
    { name: string; brandName: string; modelId?: string; sessions: number; dropped: number }
  >();
  const storageStats = new Map<string, number>();
  const condStats = new Map<
    ConditionId,
    {
      conditionId: ConditionId;
      title: string;
      inspectedCount: number;
      confirmedCount: number;
      deductionSum: number;
      deductionCount: number;
      hasAgentReview: boolean;
    }
  >();

  for (const s of sessions) {
    totalClicks += s.totalClicks;
    const outcome = deriveSessionOutcome(s, nowMs);
    const isDropped = outcome === 'dropped_off';

    if (outcome === 'browsing') liveCount += 1;
    else if (outcome === 'dropped_off') droppedCount += 1;
    else if (outcome === 'offer_viewed') offerViewedCount += 1;
    else if (outcome === 'completed') completedCount += 1;

    if (s.conditionsChecked.length > 0) checkedDeductionsCount += 1;

    for (let st = 1; st <= 6; st += 1) {
      if (s.furthestStep >= st) stepCounts[st - 1] += 1;
    }
    if (s.hasCompletedSale) stepCounts[6] += 1;

    for (const b of s.brandsExplored) {
      const prev = brandStats.get(b) ?? { sessions: 0, dropped: 0 };
      prev.sessions += 1;
      if (isDropped) prev.dropped += 1;
      brandStats.set(b, prev);
    }

    for (const mName of s.modelsExplored) {
      const prev = modelStats.get(mName) ?? {
        name: mName,
        brandName: s.brandName ?? '',
        modelId: s.modelName === mName ? s.modelId : undefined,
        sessions: 0,
        dropped: 0,
      };
      prev.sessions += 1;
      if (isDropped) prev.dropped += 1;
      if (!prev.modelId && s.modelName === mName && s.modelId) prev.modelId = s.modelId;
      modelStats.set(mName, prev);
    }

    for (const cap of s.storagesExplored) {
      storageStats.set(cap, (storageStats.get(cap) ?? 0) + 1);
    }

    for (const c of s.conditionsChecked) {
      const prev = condStats.get(c.conditionId) ?? {
        conditionId: c.conditionId,
        title: c.conditionTitle,
        inspectedCount: 0,
        confirmedCount: 0,
        deductionSum: 0,
        deductionCount: 0,
        hasAgentReview: false,
      };
      prev.inspectedCount += 1;
      if (c.action === 'confirmed') prev.confirmedCount += 1;
      if (c.deductionAed === null) {
        prev.hasAgentReview = true;
      } else if (typeof c.deductionAed === 'number') {
        prev.deductionSum += c.deductionAed;
        prev.deductionCount += 1;
      }
      condStats.set(c.conditionId, prev);
    }
  }

  const funnelLabels = [
    'Step 1 · Brand',
    'Step 2 · Model',
    'Step 3 · Storage',
    'Step 4 · Condition',
    'Step 5 · Video',
    'Step 6 · Offer',
    'Completed booking',
  ];

  const funnel = funnelLabels.map((label, idx) => {
    const count = stepCounts[idx];
    const prevCount = idx === 0 ? count : stepCounts[idx - 1];
    return {
      step: idx + 1,
      label,
      count,
      pctOfTotal: totalSessions > 0 ? Math.round((count / totalSessions) * 100) : 0,
      dropOffFromPrev: idx === 0 ? 0 : Math.max(0, prevCount - count),
    };
  });

  const topBrands = Array.from(brandStats.entries())
    .map(([name, val]) => ({
      name,
      sessions: val.sessions,
      dropped: val.dropped,
      dropOffPct: val.sessions > 0 ? Math.round((val.dropped / val.sessions) * 100) : 0,
    }))
    .sort((a, b) => b.sessions - a.sessions)
    .slice(0, 10);

  const topModels = Array.from(modelStats.values())
    .map((val) => ({
      name: val.name,
      brandName: val.brandName,
      modelId: val.modelId,
      sessions: val.sessions,
      dropped: val.dropped,
      dropOffPct: val.sessions > 0 ? Math.round((val.dropped / val.sessions) * 100) : 0,
    }))
    .sort((a, b) => b.sessions - a.sessions)
    .slice(0, 10);

  const topConditions = Array.from(condStats.values())
    .map((c) => ({
      conditionId: c.conditionId,
      title: c.title,
      inspectedCount: c.inspectedCount,
      confirmedCount: c.confirmedCount,
      avgDeductionAed:
        c.deductionCount > 0 ? Math.round(c.deductionSum / c.deductionCount) : null,
      hasAgentReview: c.hasAgentReview,
    }))
    .sort((a, b) => b.inspectedCount - a.inspectedCount);

  const topStorages = Array.from(storageStats.entries())
    .map(([capacity, count]) => ({ capacity, sessions: count }))
    .sort((a, b) => b.sessions - a.sessions)
    .slice(0, 8);

  return {
    totalSessions,
    liveCount,
    droppedCount,
    offerViewedCount,
    completedCount,
    checkedDeductionsCount,
    totalClicks,
    conversionPct:
      totalSessions > 0 ? Math.round(((offerViewedCount + completedCount) / totalSessions) * 100) : 0,
    funnel,
    topBrands,
    topModels,
    topConditions,
    topStorages,
  };
}

// ---------------------------------------------------------------------------
// Admin Triage & Cleanup Mutations (guarded)
// ---------------------------------------------------------------------------

export function updateActivitySessionTriage(
  sessionId: string,
  patch: {
    followUpStatus?: SellerLeadFollowUpStatus;
    adminNote?: string;
    tags?: string[];
  }
): SellerActivitySession | null {
  assertAdminSession();
  const sessions = listActivitySessions();
  const idx = sessions.findIndex((s) => s.id === sessionId);
  if (idx === -1) return null;

  const prev = sessions[idx];
  const updated: SellerActivitySession = {
    ...prev,
    ...(patch.followUpStatus !== undefined ? { followUpStatus: patch.followUpStatus } : {}),
    ...(patch.adminNote !== undefined ? { adminNote: patch.adminNote.trim() || undefined } : {}),
    ...(patch.tags !== undefined ? { tags: patch.tags.length > 0 ? patch.tags : undefined } : {}),
  };

  const next = [...sessions];
  next[idx] = updated;
  persistSessions(next);
  return updated;
}

export function bulkUpdateActivityTriage(
  sessionIds: string[],
  followUpStatus: SellerLeadFollowUpStatus
): void {
  assertAdminSession();
  const idSet = new Set(sessionIds);
  const next = listActivitySessions().map((s) =>
    idSet.has(s.id) ? { ...s, followUpStatus } : s
  );
  persistSessions(next);
}

export function deleteActivitySession(sessionId: string): void {
  assertAdminSession();
  persistSessions(listActivitySessions().filter((s) => s.id !== sessionId));
}

export function deleteActivitySessionsBulk(sessionIds: string[]): void {
  assertAdminSession();
  const idSet = new Set(sessionIds);
  persistSessions(listActivitySessions().filter((s) => !idSet.has(s.id)));
}

export function clearAllActivitySessions(): void {
  assertAdminSession();
  persistSessions([]);
}

// ---------------------------------------------------------------------------
// Sample / Demo Activity Sessions (12 rich realistic journeys)
// ---------------------------------------------------------------------------

export function seedDemoActivitySessions(): SellerActivitySession[] {
  assertAdminSession();
  const catalog = getAdminCatalog();
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();

  const findModel = (id: string) =>
    catalog.models.find((m) => m.id === id) ?? catalog.models[0];
  const getBrandName = (id: string) =>
    catalog.brands.find((b) => b.id === id)?.name ?? id;
  const getTierTitle = (id: ConditionId) =>
    catalog.conditionTiers.find((t) => t.id === id)?.title ?? id;

  const getDed = (modelId: string, storage: string | undefined, conditionId: ConditionId) => {
    const model = findModel(modelId);
    const resolved = resolveConditionDeduction({
      catalog,
      model,
      variantIdOrCapacity: storage ?? null,
      conditionId,
    });
    const val = calculateCatalogValuation({
      catalog,
      model,
      variantIdOrCapacity: storage ?? null,
      conditionId,
      quantity: 1,
    });
    return {
      deductionAed: resolved.deductionAed,
      sourceLabel: resolved.sourceLabel,
      estAed: val.isAgentQuote ? null : val.unitEstimateAed,
    };
  };

  const mkEvent = (
    sessionId: string,
    idx: number,
    mAgo: number,
    step: SellerActivityStep,
    type: SellerActivityEventType,
    label: string,
    extra: Partial<SellerActivityEvent> = {}
  ): SellerActivityEvent => ({
    id: `${sessionId}_e${idx}`,
    sessionId,
    atIso: minsAgo(mAgo),
    step,
    type,
    label,
    ...extra,
  });

  const ip17pm = findModel('iphone-17-pro-max');
  const ip16pm = findModel('iphone-16-pro-max');
  const ip16p = findModel('iphone-16-pro');
  const ip15pm = findModel('iphone-15-pro-max');
  const s25u = findModel('galaxy-s25-ultra');
  const s24u = findModel('galaxy-s24-ultra');
  const pixel9 = findModel('pixel-9-pro-xl');
  const oneplus13 = findModel('oneplus-13');

  const d17Good = getDed(ip17pm.id, '512 GB', 'small-scratch');
  const d17Fair = getDed(ip17pm.id, '512 GB', 'medium-scratch');
  const d16Flaw = getDed(ip16pm.id, '256 GB', 'zero-scratch');
  const d16Good = getDed(ip16pm.id, '256 GB', 'small-scratch');
  const d16Fair = getDed(ip16pm.id, '256 GB', 'medium-scratch');
  const d16Dmg = getDed(ip16pm.id, '256 GB', 'more-scratch-broken');
  const d24Fair = getDed(s24u.id, '512 GB', 'medium-scratch');
  const d24Good = getDed(s24u.id, '512 GB', 'small-scratch');
  const dOpGood = getDed(oneplus13.id, '512 GB', 'small-scratch');
  const d16Offer = getDed(ip16pm.id, '256 GB', 'zero-scratch');

  const demoSessions: SellerActivitySession[] = [
    // 1. LIVE NOW (2m ago) — checking deductions on iPhone 17 Pro Max 512 GB
    {
      id: 'act_demo_live_1',
      userId: 'usr_demo_rashid',
      userName: 'Rashid Al Suwaidi',
      userPhoneE164: '+971502221101',
      userArea: 'Deira',
      startedAtIso: minsAgo(6),
      lastEventAtIso: minsAgo(2),
      furthestStep: 4,
      lastStep: 4,
      brandId: ip17pm.brandId,
      brandName: getBrandName(ip17pm.brandId),
      modelId: ip17pm.id,
      modelName: ip17pm.name,
      storage: '512 GB',
      colorName: 'Silver',
      phoneTypeName: 'UAE / TDRA Spec',
      conditionId: 'medium-scratch',
      conditionTitle: getTierTitle('medium-scratch'),
      lastDeductionAed: d17Fair.deductionAed,
      lastDeductionSource: d17Fair.sourceLabel,
      estimatedOfferAed: d17Fair.estAed,
      brandsExplored: [getBrandName(ip17pm.brandId)],
      modelsExplored: [ip17pm.name],
      storagesExplored: ['512 GB'],
      conditionsChecked: [
        {
          conditionId: 'small-scratch',
          conditionTitle: getTierTitle('small-scratch'),
          deductionAed: d17Good.deductionAed,
          deductionSourceLabel: d17Good.sourceLabel,
          action: 'inspected',
          atIso: minsAgo(3),
        },
        {
          conditionId: 'medium-scratch',
          conditionTitle: getTierTitle('medium-scratch'),
          deductionAed: d17Fair.deductionAed,
          deductionSourceLabel: d17Fair.sourceLabel,
          action: 'inspected',
          atIso: minsAgo(2),
        },
      ],
      hasUnlockedOffer: false,
      hasCompletedSale: false,
      followUpStatus: 'new',
      tags: ['High value'],
      totalClicks: 7,
      isDemo: true,
      events: [
        mkEvent('act_demo_live_1', 1, 6, 1, 'brand_selected', `Clicked brand: ${getBrandName(ip17pm.brandId)}`, { brandId: ip17pm.brandId, brandName: getBrandName(ip17pm.brandId) }),
        mkEvent('act_demo_live_1', 2, 5.5, 2, 'model_selected', `Clicked phone: ${ip17pm.name}`, { brandId: ip17pm.brandId, brandName: getBrandName(ip17pm.brandId), modelId: ip17pm.id, modelName: ip17pm.name }),
        mkEvent('act_demo_live_1', 3, 4.8, 3, 'storage_selected', 'Selected storage: 512 GB', { storage: '512 GB', modelName: ip17pm.name }),
        mkEvent('act_demo_live_1', 4, 4.4, 3, 'color_selected', 'Selected color: Silver', { colorName: 'Silver', modelName: ip17pm.name, storage: '512 GB' }),
        mkEvent('act_demo_live_1', 5, 4.1, 3, 'phone_type_selected', 'Selected phone type: UAE / TDRA Spec', { phoneTypeName: 'UAE / TDRA Spec', modelName: ip17pm.name, storage: '512 GB' }),
        mkEvent('act_demo_live_1', 6, 3.8, 3, 'storage_confirmed', 'Confirmed 512 GB & continued to Condition', { storage: '512 GB', modelName: ip17pm.name }),
        mkEvent('act_demo_live_1', 7, 3, 4, 'condition_inspected', `Checked ${getTierTitle('small-scratch')} condition (${formatDeductionShort(d17Good.deductionAed)})`, { conditionId: 'small-scratch', conditionTitle: getTierTitle('small-scratch'), deductionAed: d17Good.deductionAed, deductionSourceLabel: d17Good.sourceLabel, estimatedPriceAed: d17Good.estAed }),
        mkEvent('act_demo_live_1', 8, 2, 4, 'condition_inspected', `Checked ${getTierTitle('medium-scratch')} condition (${formatDeductionShort(d17Fair.deductionAed)})`, { conditionId: 'medium-scratch', conditionTitle: getTierTitle('medium-scratch'), deductionAed: d17Fair.deductionAed, deductionSourceLabel: d17Fair.sourceLabel, estimatedPriceAed: d17Fair.estAed }),
      ],
    },

    // 2. LIVE NOW (6m ago) — browsing Samsung Galaxy S25 Ultra 256 GB
    {
      id: 'act_demo_live_2',
      userId: 'usr_demo_amina',
      userName: 'Amina Farooq',
      userPhoneE164: '+971552221102',
      userArea: 'Al Barsha',
      startedAtIso: minsAgo(9),
      lastEventAtIso: minsAgo(6),
      furthestStep: 3,
      lastStep: 3,
      brandId: s25u.brandId,
      brandName: getBrandName(s25u.brandId),
      modelId: s25u.id,
      modelName: s25u.name,
      storage: '256 GB',
      brandsExplored: [getBrandName(s25u.brandId)],
      modelsExplored: [s25u.name],
      storagesExplored: ['256 GB'],
      conditionsChecked: [],
      hasUnlockedOffer: false,
      hasCompletedSale: false,
      followUpStatus: 'new',
      totalClicks: 3,
      isDemo: true,
      events: [
        mkEvent('act_demo_live_2', 1, 9, 1, 'brand_selected', `Clicked brand: ${getBrandName(s25u.brandId)}`, { brandId: s25u.brandId, brandName: getBrandName(s25u.brandId) }),
        mkEvent('act_demo_live_2', 2, 7.5, 2, 'model_selected', `Clicked phone: ${s25u.name}`, { brandName: getBrandName(s25u.brandId), modelId: s25u.id, modelName: s25u.name }),
        mkEvent('act_demo_live_2', 3, 6, 3, 'storage_selected', 'Selected storage: 256 GB', { modelName: s25u.name, storage: '256 GB' }),
      ],
    },

    // 3. DROPPED AT STEP 4 — checked ALL 4 condition deductions & left!
    {
      id: 'act_demo_drop_cond_all',
      userId: 'usr_demo_yousef',
      userName: 'Yousef Mansoor',
      userPhoneE164: '+971522221103',
      userArea: 'Bur Dubai',
      startedAtIso: minsAgo(75),
      lastEventAtIso: minsAgo(68),
      furthestStep: 4,
      lastStep: 4,
      brandId: ip16pm.brandId,
      brandName: getBrandName(ip16pm.brandId),
      modelId: ip16pm.id,
      modelName: ip16pm.name,
      storage: '256 GB',
      conditionId: 'more-scratch-broken',
      conditionTitle: getTierTitle('more-scratch-broken'),
      lastDeductionAed: d16Dmg.deductionAed,
      lastDeductionSource: d16Dmg.sourceLabel,
      estimatedOfferAed: d16Dmg.estAed,
      brandsExplored: [getBrandName(ip16pm.brandId)],
      modelsExplored: [ip16pm.name],
      storagesExplored: ['256 GB'],
      conditionsChecked: [
        { conditionId: 'zero-scratch', conditionTitle: getTierTitle('zero-scratch'), deductionAed: d16Flaw.deductionAed, deductionSourceLabel: d16Flaw.sourceLabel, action: 'inspected', atIso: minsAgo(71) },
        { conditionId: 'small-scratch', conditionTitle: getTierTitle('small-scratch'), deductionAed: d16Good.deductionAed, deductionSourceLabel: d16Good.sourceLabel, action: 'inspected', atIso: minsAgo(70) },
        { conditionId: 'medium-scratch', conditionTitle: getTierTitle('medium-scratch'), deductionAed: d16Fair.deductionAed, deductionSourceLabel: d16Fair.sourceLabel, action: 'inspected', atIso: minsAgo(69) },
        { conditionId: 'more-scratch-broken', conditionTitle: getTierTitle('more-scratch-broken'), deductionAed: d16Dmg.deductionAed, deductionSourceLabel: d16Dmg.sourceLabel, action: 'inspected', atIso: minsAgo(68) },
      ],
      hasUnlockedOffer: false,
      hasCompletedSale: false,
      followUpStatus: 'new',
      tags: ['Callback'],
      totalClicks: 8,
      isDemo: true,
      events: [
        mkEvent('act_demo_drop_cond_all', 1, 75, 1, 'brand_selected', `Clicked brand: ${getBrandName(ip16pm.brandId)}`, { brandName: getBrandName(ip16pm.brandId) }),
        mkEvent('act_demo_drop_cond_all', 2, 74, 2, 'model_selected', `Clicked phone: ${ip16pm.name}`, { brandName: getBrandName(ip16pm.brandId), modelId: ip16pm.id, modelName: ip16pm.name }),
        mkEvent('act_demo_drop_cond_all', 3, 73, 3, 'storage_selected', 'Selected storage: 256 GB', { modelName: ip16pm.name, storage: '256 GB' }),
        mkEvent('act_demo_drop_cond_all', 4, 72, 3, 'storage_confirmed', 'Confirmed 256 GB & continued to Condition', { modelName: ip16pm.name, storage: '256 GB' }),
        mkEvent('act_demo_drop_cond_all', 5, 71, 4, 'condition_inspected', `Checked ${getTierTitle('zero-scratch')} condition (${formatDeductionShort(d16Flaw.deductionAed)})`, { conditionId: 'zero-scratch', conditionTitle: getTierTitle('zero-scratch'), deductionAed: d16Flaw.deductionAed, estimatedPriceAed: d16Flaw.estAed }),
        mkEvent('act_demo_drop_cond_all', 6, 70, 4, 'condition_inspected', `Checked ${getTierTitle('small-scratch')} condition (${formatDeductionShort(d16Good.deductionAed)})`, { conditionId: 'small-scratch', conditionTitle: getTierTitle('small-scratch'), deductionAed: d16Good.deductionAed, estimatedPriceAed: d16Good.estAed }),
        mkEvent('act_demo_drop_cond_all', 7, 69, 4, 'condition_inspected', `Checked ${getTierTitle('medium-scratch')} condition (${formatDeductionShort(d16Fair.deductionAed)})`, { conditionId: 'medium-scratch', conditionTitle: getTierTitle('medium-scratch'), deductionAed: d16Fair.deductionAed, estimatedPriceAed: d16Fair.estAed }),
        mkEvent('act_demo_drop_cond_all', 8, 68, 4, 'condition_inspected', `Checked ${getTierTitle('more-scratch-broken')} condition (${formatDeductionShort(d16Dmg.deductionAed)})`, { conditionId: 'more-scratch-broken', conditionTitle: getTierTitle('more-scratch-broken'), deductionAed: d16Dmg.deductionAed, estimatedPriceAed: d16Dmg.estAed }),
      ],
    },

    // 4. DROPPED AT STEP 4 — compared TWO phones in one session (Apple + Samsung)
    {
      id: 'act_demo_compare_2',
      userId: 'usr_demo_bilal',
      userName: 'Bilal Traders (Shop 9)',
      userPhoneE164: '+971542221104',
      userArea: 'Deira',
      startedAtIso: minsAgo(160),
      lastEventAtIso: minsAgo(148),
      furthestStep: 4,
      lastStep: 4,
      brandId: s24u.brandId,
      brandName: getBrandName(s24u.brandId),
      modelId: s24u.id,
      modelName: s24u.name,
      storage: '512 GB',
      conditionId: 'medium-scratch',
      conditionTitle: getTierTitle('medium-scratch'),
      lastDeductionAed: d24Fair.deductionAed,
      lastDeductionSource: d24Fair.sourceLabel,
      estimatedOfferAed: d24Fair.estAed,
      brandsExplored: [getBrandName(ip15pm.brandId), getBrandName(s24u.brandId)],
      modelsExplored: [ip15pm.name, s24u.name],
      storagesExplored: ['256 GB', '512 GB'],
      conditionsChecked: [
        { conditionId: 'medium-scratch', conditionTitle: getTierTitle('medium-scratch'), deductionAed: d24Fair.deductionAed, deductionSourceLabel: d24Fair.sourceLabel, action: 'inspected', atIso: minsAgo(148) },
      ],
      hasUnlockedOffer: false,
      hasCompletedSale: false,
      followUpStatus: 'reviewed',
      tags: ['Shop / Bulk', 'Price checker'],
      adminNote: 'Compared iPhone 15 PM and S24 Ultra — call for wholesale quote.',
      totalClicks: 7,
      isDemo: true,
      events: [
        mkEvent('act_demo_compare_2', 1, 160, 1, 'brand_selected', `Clicked brand: ${getBrandName(ip15pm.brandId)}`, { brandName: getBrandName(ip15pm.brandId) }),
        mkEvent('act_demo_compare_2', 2, 158, 2, 'model_selected', `Clicked phone: ${ip15pm.name}`, { brandName: getBrandName(ip15pm.brandId), modelId: ip15pm.id, modelName: ip15pm.name }),
        mkEvent('act_demo_compare_2', 3, 156, 3, 'storage_selected', 'Selected storage: 256 GB', { modelName: ip15pm.name, storage: '256 GB' }),
        mkEvent('act_demo_compare_2', 4, 152, 1, 'brand_selected', `Clicked brand: ${getBrandName(s24u.brandId)}`, { brandName: getBrandName(s24u.brandId) }),
        mkEvent('act_demo_compare_2', 5, 151, 2, 'model_selected', `Clicked phone: ${s24u.name}`, { brandName: getBrandName(s24u.brandId), modelId: s24u.id, modelName: s24u.name }),
        mkEvent('act_demo_compare_2', 6, 149.5, 3, 'storage_selected', 'Selected storage: 512 GB', { modelName: s24u.name, storage: '512 GB' }),
        mkEvent('act_demo_compare_2', 7, 148, 4, 'condition_inspected', `Checked ${getTierTitle('medium-scratch')} condition (${formatDeductionShort(d24Fair.deductionAed)})`, { conditionId: 'medium-scratch', conditionTitle: getTierTitle('medium-scratch'), deductionAed: d24Fair.deductionAed, estimatedPriceAed: d24Fair.estAed }),
      ],
    },

    // 5. DROPPED AT STEP 3 — toggled storage 128 GB & 256 GB + UAE / TDRA Spec
    {
      id: 'act_demo_drop_storage',
      userId: 'usr_demo_sara',
      userName: 'Sara Al Maktoum',
      userPhoneE164: '+971562221105',
      userArea: 'Dubai Marina',
      startedAtIso: minsAgo(240),
      lastEventAtIso: minsAgo(236),
      furthestStep: 3,
      lastStep: 3,
      brandId: ip16p.brandId,
      brandName: getBrandName(ip16p.brandId),
      modelId: ip16p.id,
      modelName: ip16p.name,
      storage: '256 GB',
      phoneTypeName: 'UAE / TDRA Spec',
      brandsExplored: [getBrandName(ip16p.brandId)],
      modelsExplored: [ip16p.name],
      storagesExplored: ['128 GB', '256 GB'],
      conditionsChecked: [],
      hasUnlockedOffer: false,
      hasCompletedSale: false,
      followUpStatus: 'new',
      totalClicks: 5,
      isDemo: true,
      events: [
        mkEvent('act_demo_drop_storage', 1, 240, 1, 'brand_selected', `Clicked brand: ${getBrandName(ip16p.brandId)}`, { brandName: getBrandName(ip16p.brandId) }),
        mkEvent('act_demo_drop_storage', 2, 239, 2, 'model_selected', `Clicked phone: ${ip16p.name}`, { brandName: getBrandName(ip16p.brandId), modelId: ip16p.id, modelName: ip16p.name }),
        mkEvent('act_demo_drop_storage', 3, 238, 3, 'storage_selected', 'Selected storage: 128 GB', { modelName: ip16p.name, storage: '128 GB' }),
        mkEvent('act_demo_drop_storage', 4, 237, 3, 'storage_selected', 'Selected storage: 256 GB', { modelName: ip16p.name, storage: '256 GB' }),
        mkEvent('act_demo_drop_storage', 5, 236, 3, 'phone_type_selected', 'Selected phone type: UAE / TDRA Spec', { phoneTypeName: 'UAE / TDRA Spec', modelName: ip16p.name, storage: '256 GB' }),
      ],
    },

    // 6. DROPPED AT STEP 2 — searched "pixel 9", clicked Pixel 9 Pro XL
    {
      id: 'act_demo_drop_model',
      userId: 'usr_demo_fahad',
      userName: 'Fahad Qureshi',
      userPhoneE164: '+971582221106',
      userArea: 'Sharjah',
      startedAtIso: minsAgo(360),
      lastEventAtIso: minsAgo(355),
      furthestStep: 2,
      lastStep: 2,
      brandId: pixel9.brandId,
      brandName: getBrandName(pixel9.brandId),
      modelId: pixel9.id,
      modelName: pixel9.name,
      brandsExplored: [getBrandName(pixel9.brandId)],
      modelsExplored: [pixel9.name],
      storagesExplored: [],
      conditionsChecked: [],
      hasUnlockedOffer: false,
      hasCompletedSale: false,
      followUpStatus: 'new',
      totalClicks: 3,
      isDemo: true,
      events: [
        mkEvent('act_demo_drop_model', 1, 360, 1, 'brand_selected', `Clicked brand: ${getBrandName(pixel9.brandId)}`, { brandName: getBrandName(pixel9.brandId) }),
        mkEvent('act_demo_drop_model', 2, 357, 2, 'model_searched', 'Searched "pixel 9"', { brandName: getBrandName(pixel9.brandId), searchQuery: 'pixel 9' }),
        mkEvent('act_demo_drop_model', 3, 355, 2, 'model_selected', `Clicked phone: ${pixel9.name}`, { brandName: getBrandName(pixel9.brandId), modelId: pixel9.id, modelName: pixel9.name }),
      ],
    },

    // 7. DROPPED AT STEP 1 — clicked Xiaomi and left
    {
      id: 'act_demo_drop_brand',
      userId: 'usr_demo_nadeem',
      userName: 'Nadeem Khan',
      userPhoneE164: '+971502221107',
      userArea: 'Ajman',
      startedAtIso: minsAgo(480),
      lastEventAtIso: minsAgo(479),
      furthestStep: 1,
      lastStep: 1,
      brandId: 'xiaomi',
      brandName: 'Xiaomi',
      brandsExplored: ['Xiaomi'],
      modelsExplored: [],
      storagesExplored: [],
      conditionsChecked: [],
      hasUnlockedOffer: false,
      hasCompletedSale: false,
      followUpStatus: 'ignored',
      totalClicks: 1,
      isDemo: true,
      events: [
        mkEvent('act_demo_drop_brand', 1, 479, 1, 'brand_selected', 'Clicked brand: Xiaomi', { brandId: 'xiaomi', brandName: 'Xiaomi' }),
      ],
    },

    // 8. DROPPED AT STEP 5 — confirmed Good condition on OnePlus 13, stopped on video
    {
      id: 'act_demo_drop_video',
      userId: 'usr_demo_meera',
      userName: 'Meera Menon',
      userPhoneE164: '+971552221108',
      userArea: 'Business Bay',
      startedAtIso: minsAgo(900),
      lastEventAtIso: minsAgo(890),
      furthestStep: 5,
      lastStep: 5,
      brandId: oneplus13.brandId,
      brandName: getBrandName(oneplus13.brandId),
      modelId: oneplus13.id,
      modelName: oneplus13.name,
      storage: '512 GB',
      conditionId: 'small-scratch',
      conditionTitle: getTierTitle('small-scratch'),
      lastDeductionAed: dOpGood.deductionAed,
      lastDeductionSource: dOpGood.sourceLabel,
      estimatedOfferAed: dOpGood.estAed,
      brandsExplored: [getBrandName(oneplus13.brandId)],
      modelsExplored: [oneplus13.name],
      storagesExplored: ['512 GB'],
      conditionsChecked: [
        { conditionId: 'small-scratch', conditionTitle: getTierTitle('small-scratch'), deductionAed: dOpGood.deductionAed, deductionSourceLabel: dOpGood.sourceLabel, action: 'confirmed', atIso: minsAgo(893) },
      ],
      hasUnlockedOffer: false,
      hasCompletedSale: false,
      followUpStatus: 'contacted',
      adminNote: 'Messaged on WhatsApp — asked for pickup tomorrow.',
      totalClicks: 6,
      isDemo: true,
      events: [
        mkEvent('act_demo_drop_video', 1, 900, 1, 'brand_selected', `Clicked brand: ${getBrandName(oneplus13.brandId)}`, { brandName: getBrandName(oneplus13.brandId) }),
        mkEvent('act_demo_drop_video', 2, 898, 2, 'model_selected', `Clicked phone: ${oneplus13.name}`, { brandName: getBrandName(oneplus13.brandId), modelId: oneplus13.id, modelName: oneplus13.name }),
        mkEvent('act_demo_drop_video', 3, 896, 3, 'storage_selected', 'Selected storage: 512 GB', { modelName: oneplus13.name, storage: '512 GB' }),
        mkEvent('act_demo_drop_video', 4, 894, 4, 'condition_inspected', `Checked ${getTierTitle('small-scratch')} condition (${formatDeductionShort(dOpGood.deductionAed)})`, { conditionId: 'small-scratch', conditionTitle: getTierTitle('small-scratch'), deductionAed: dOpGood.deductionAed, estimatedPriceAed: dOpGood.estAed }),
        mkEvent('act_demo_drop_video', 5, 893, 4, 'condition_confirmed', `Selected ${getTierTitle('small-scratch')} condition (${formatDeductionShort(dOpGood.deductionAed)})`, { conditionId: 'small-scratch', conditionTitle: getTierTitle('small-scratch'), deductionAed: dOpGood.deductionAed, estimatedPriceAed: dOpGood.estAed }),
        mkEvent('act_demo_drop_video', 6, 890, 5, 'video_chapter_clicked', 'Clicked inspection chapter: Battery Health', { modelName: oneplus13.name }),
      ],
    },

    // 9. REPEAT SELLER (visit 1 of 2 for Rashid — demonstrates "By seller" grouping!)
    {
      id: 'act_demo_repeat_rashid',
      userId: 'usr_demo_rashid',
      userName: 'Rashid Al Suwaidi',
      userPhoneE164: '+971502221101',
      userArea: 'Deira',
      startedAtIso: minsAgo(2100),
      lastEventAtIso: minsAgo(2095),
      furthestStep: 3,
      lastStep: 3,
      brandId: ip16pm.brandId,
      brandName: getBrandName(ip16pm.brandId),
      modelId: ip16pm.id,
      modelName: ip16pm.name,
      storage: '256 GB',
      brandsExplored: [getBrandName(ip16pm.brandId)],
      modelsExplored: [ip16pm.name],
      storagesExplored: ['256 GB'],
      conditionsChecked: [],
      hasUnlockedOffer: false,
      hasCompletedSale: false,
      followUpStatus: 'reviewed',
      totalClicks: 3,
      isDemo: true,
      events: [
        mkEvent('act_demo_repeat_rashid', 1, 2100, 1, 'brand_selected', `Clicked brand: ${getBrandName(ip16pm.brandId)}`, { brandName: getBrandName(ip16pm.brandId) }),
        mkEvent('act_demo_repeat_rashid', 2, 2097, 2, 'model_selected', `Clicked phone: ${ip16pm.name}`, { brandName: getBrandName(ip16pm.brandId), modelId: ip16pm.id, modelName: ip16pm.name }),
        mkEvent('act_demo_repeat_rashid', 3, 2095, 3, 'storage_selected', 'Selected storage: 256 GB', { modelName: ip16pm.name, storage: '256 GB' }),
      ],
    },

    // 10. OFFER VIEWED (unlocked INQ-900425, didn't submit collection yet)
    {
      id: 'act_demo_offer_viewed',
      userId: 'usr_demo_kevin',
      userName: 'Kevin L.',
      userPhoneE164: '+971581110005',
      userArea: 'Deira',
      startedAtIso: minsAgo(45),
      lastEventAtIso: minsAgo(36),
      furthestStep: 6,
      lastStep: 6,
      brandId: ip16pm.brandId,
      brandName: getBrandName(ip16pm.brandId),
      modelId: ip16pm.id,
      modelName: ip16pm.name,
      storage: '256 GB',
      conditionId: 'zero-scratch',
      conditionTitle: getTierTitle('zero-scratch'),
      lastDeductionAed: d16Offer.deductionAed,
      lastDeductionSource: d16Offer.sourceLabel,
      estimatedOfferAed: d16Offer.estAed,
      brandsExplored: [getBrandName(ip16pm.brandId)],
      modelsExplored: [ip16pm.name],
      storagesExplored: ['256 GB'],
      conditionsChecked: [
        { conditionId: 'zero-scratch', conditionTitle: getTierTitle('zero-scratch'), deductionAed: d16Offer.deductionAed, deductionSourceLabel: d16Offer.sourceLabel, action: 'confirmed', atIso: minsAgo(39) },
      ],
      hasUnlockedOffer: true,
      hasCompletedSale: false,
      inquiryRef: 'INQ-900425',
      followUpStatus: 'new',
      totalClicks: 6,
      isDemo: true,
      events: [
        mkEvent('act_demo_offer_viewed', 1, 45, 1, 'brand_selected', `Clicked brand: ${getBrandName(ip16pm.brandId)}`, { brandName: getBrandName(ip16pm.brandId) }),
        mkEvent('act_demo_offer_viewed', 2, 43, 2, 'model_selected', `Clicked phone: ${ip16pm.name}`, { brandName: getBrandName(ip16pm.brandId), modelId: ip16pm.id, modelName: ip16pm.name }),
        mkEvent('act_demo_offer_viewed', 3, 41, 3, 'storage_selected', 'Selected storage: 256 GB', { modelName: ip16pm.name, storage: '256 GB' }),
        mkEvent('act_demo_offer_viewed', 4, 39, 4, 'condition_confirmed', `Selected ${getTierTitle('zero-scratch')} condition (${formatDeductionShort(d16Offer.deductionAed)})`, { conditionId: 'zero-scratch', conditionTitle: getTierTitle('zero-scratch'), deductionAed: d16Offer.deductionAed, estimatedPriceAed: d16Offer.estAed }),
        mkEvent('act_demo_offer_viewed', 5, 37, 6, 'offer_step_reached', 'Continued to Offer contact gate'),
        mkEvent('act_demo_offer_viewed', 6, 36, 6, 'offer_unlocked', `Unlocked offer INQ-900425 (${d16Offer.estAed ? formatAed(d16Offer.estAed) : 'Agent Quote'})`, { inquiryRef: 'INQ-900425', estimatedPriceAed: d16Offer.estAed }),
      ],
    },

    // 11. COMPLETED SALE (INQ-900412)
    {
      id: 'act_demo_completed_1',
      userId: 'usr_demo_omar',
      userName: 'Omar Al Hashimi',
      userPhoneE164: '+971501110001',
      userArea: 'Dubai Marina',
      startedAtIso: minsAgo(200),
      lastEventAtIso: minsAgo(182),
      furthestStep: 6,
      lastStep: 6,
      brandId: ip16pm.brandId,
      brandName: getBrandName(ip16pm.brandId),
      modelId: ip16pm.id,
      modelName: ip16pm.name,
      storage: '256 GB',
      colorName: 'Desert Titanium',
      phoneTypeName: 'UAE / TDRA Spec',
      conditionId: 'zero-scratch',
      conditionTitle: getTierTitle('zero-scratch'),
      lastDeductionAed: d16Offer.deductionAed,
      lastDeductionSource: d16Offer.sourceLabel,
      estimatedOfferAed: d16Offer.estAed,
      brandsExplored: [getBrandName(ip16pm.brandId)],
      modelsExplored: [ip16pm.name],
      storagesExplored: ['256 GB'],
      conditionsChecked: [
        { conditionId: 'zero-scratch', conditionTitle: getTierTitle('zero-scratch'), deductionAed: d16Offer.deductionAed, deductionSourceLabel: d16Offer.sourceLabel, action: 'confirmed', atIso: minsAgo(190) },
      ],
      hasUnlockedOffer: true,
      hasCompletedSale: true,
      inquiryRef: 'INQ-900412',
      followUpStatus: 'reviewed',
      totalClicks: 7,
      isDemo: true,
      events: [
        mkEvent('act_demo_completed_1', 1, 200, 1, 'brand_selected', `Clicked brand: ${getBrandName(ip16pm.brandId)}`, { brandName: getBrandName(ip16pm.brandId) }),
        mkEvent('act_demo_completed_1', 2, 198, 2, 'model_selected', `Clicked phone: ${ip16pm.name}`, { brandName: getBrandName(ip16pm.brandId), modelId: ip16pm.id, modelName: ip16pm.name }),
        mkEvent('act_demo_completed_1', 3, 195, 3, 'storage_selected', 'Selected storage: 256 GB', { modelName: ip16pm.name, storage: '256 GB' }),
        mkEvent('act_demo_completed_1', 4, 193, 3, 'phone_type_selected', 'Selected phone type: UAE / TDRA Spec', { phoneTypeName: 'UAE / TDRA Spec' }),
        mkEvent('act_demo_completed_1', 5, 190, 4, 'condition_confirmed', `Selected ${getTierTitle('zero-scratch')} condition (${formatDeductionShort(d16Offer.deductionAed)})`, { conditionId: 'zero-scratch', conditionTitle: getTierTitle('zero-scratch'), deductionAed: d16Offer.deductionAed, estimatedPriceAed: d16Offer.estAed }),
        mkEvent('act_demo_completed_1', 6, 185, 6, 'offer_unlocked', `Unlocked offer INQ-900412 (${d16Offer.estAed ? formatAed(d16Offer.estAed) : 'Agent Quote'})`, { inquiryRef: 'INQ-900412', estimatedPriceAed: d16Offer.estAed }),
        mkEvent('act_demo_completed_1', 7, 182, 6, 'collection_submitted', 'Completed collection booking (INQ-900412)', { inquiryRef: 'INQ-900412', estimatedPriceAed: d16Offer.estAed }),
      ],
    },

    // 12. COMPLETED SALE (INQ-900398)
    {
      id: 'act_demo_completed_2',
      userId: 'usr_demo_priya',
      userName: 'Priya Nair',
      userPhoneE164: '+971551110002',
      userArea: 'Abu Dhabi',
      startedAtIso: minsAgo(1240),
      lastEventAtIso: minsAgo(1220),
      furthestStep: 6,
      lastStep: 6,
      brandId: s24u.brandId,
      brandName: getBrandName(s24u.brandId),
      modelId: s24u.id,
      modelName: s24u.name,
      storage: '512 GB',
      conditionId: 'small-scratch',
      conditionTitle: getTierTitle('small-scratch'),
      lastDeductionAed: d24Good.deductionAed,
      lastDeductionSource: d24Good.sourceLabel,
      estimatedOfferAed: d24Good.estAed,
      brandsExplored: [getBrandName(s24u.brandId)],
      modelsExplored: [s24u.name],
      storagesExplored: ['512 GB'],
      conditionsChecked: [
        { conditionId: 'small-scratch', conditionTitle: getTierTitle('small-scratch'), deductionAed: d24Good.deductionAed, deductionSourceLabel: d24Good.sourceLabel, action: 'confirmed', atIso: minsAgo(1230) },
      ],
      hasUnlockedOffer: true,
      hasCompletedSale: true,
      inquiryRef: 'INQ-900398',
      followUpStatus: 'reviewed',
      totalClicks: 6,
      isDemo: true,
      events: [
        mkEvent('act_demo_completed_2', 1, 1240, 1, 'brand_selected', `Clicked brand: ${getBrandName(s24u.brandId)}`, { brandName: getBrandName(s24u.brandId) }),
        mkEvent('act_demo_completed_2', 2, 1236, 2, 'model_selected', `Clicked phone: ${s24u.name}`, { brandName: getBrandName(s24u.brandId), modelId: s24u.id, modelName: s24u.name }),
        mkEvent('act_demo_completed_2', 3, 1233, 3, 'storage_selected', 'Selected storage: 512 GB', { modelName: s24u.name, storage: '512 GB' }),
        mkEvent('act_demo_completed_2', 4, 1230, 4, 'condition_confirmed', `Selected ${getTierTitle('small-scratch')} condition (${formatDeductionShort(d24Good.deductionAed)})`, { conditionId: 'small-scratch', conditionTitle: getTierTitle('small-scratch'), deductionAed: d24Good.deductionAed, estimatedPriceAed: d24Good.estAed }),
        mkEvent('act_demo_completed_2', 5, 1225, 6, 'offer_unlocked', `Unlocked offer INQ-900398 (${d24Good.estAed ? formatAed(d24Good.estAed) : 'Agent Quote'})`, { inquiryRef: 'INQ-900398', estimatedPriceAed: d24Good.estAed }),
        mkEvent('act_demo_completed_2', 6, 1220, 6, 'collection_submitted', 'Completed collection booking (INQ-900398)', { inquiryRef: 'INQ-900398', estimatedPriceAed: d24Good.estAed }),
      ],
    },
  ];

  const existing = listActivitySessions();
  const existingIds = new Set(existing.map((s) => s.id));
  const merged = [
    ...demoSessions.filter((d) => !existingIds.has(d.id)),
    ...existing,
  ];
  persistSessions(merged);
  return listActivitySessions();
}

export function clearDemoActivitySessions(): SellerActivitySession[] {
  assertAdminSession();
  const next = listActivitySessions().filter((s) => !s.isDemo);
  persistSessions(next);
  return next;
}

// ---------------------------------------------------------------------------
// CSV & JSON Exporters (UTF-8 BOM for clean Excel compatibility)
// ---------------------------------------------------------------------------

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${lines.join('\r\n')}`;
}

export function exportActivitySessionsToCsv(
  sessions: SellerActivitySession[],
  nowMs: number
): string {
  const headers = [
    'Session ID',
    'Started At',
    'Last Activity',
    'Outcome',
    'Stopped At Step',
    'Seller Name',
    'Phone',
    'Area',
    'Brand',
    'Model',
    'Storage',
    'Color',
    'Phone Type',
    'Phone Style',
    'Conditions & Deductions Checked',
    'Brands Explored',
    'Models Explored',
    'Total Clicks',
    'Admin Est AED',
    'Inquiry Ref',
    'Inspection Remarks',
    'Follow-up Status',
    'Tags',
    'Admin Note',
    'Summary',
  ];

  const rows = sessions.map((s) => {
    const outcome = deriveSessionOutcome(s, nowMs);
    const condText = s.conditionsChecked
      .map((c) => `${c.conditionTitle} (${formatDeductionShort(c.deductionAed)}, ${c.action})`)
      .join(' | ');
    return [
      s.id,
      s.startedAtIso,
      s.lastEventAtIso,
      outcome,
      `Step ${s.lastStep} (${getStepShortLabel(s.lastStep)})`,
      s.userName,
      s.userPhoneE164,
      s.userArea ?? '',
      s.brandName ?? '',
      s.modelName ?? '',
      s.storage ?? '',
      s.colorName ?? '',
      s.phoneTypeName ?? '',
      s.phoneStyleName ?? '',
      condText,
      s.brandsExplored.join(' | '),
      s.modelsExplored.join(' | '),
      s.totalClicks,
      s.estimatedOfferAed ?? '',
      s.inquiryRef ?? '',
      s.inspectionRemarks ?? '',
      s.followUpStatus,
      (s.tags ?? []).join(' | '),
      s.adminNote ?? '',
      buildSessionNarrative(s, nowMs),
    ];
  });

  return toCsv(headers, rows);
}

export function exportActivityEventsToCsv(sessions: SellerActivitySession[]): string {
  const headers = [
    'Timestamp',
    'Session ID',
    'Seller Name',
    'Phone',
    'Step',
    'Category',
    'Event Type',
    'Action Label',
    'Brand',
    'Model',
    'Storage',
    'Color',
    'Phone Type',
    'Phone Style',
    'Condition',
    'Deduction',
    'Admin Est AED',
    'Search Query',
    'Inquiry Ref',
    'Inspection Remarks',
  ];

  const rows: unknown[][] = [];
  for (const s of sessions) {
    for (const ev of s.events) {
      rows.push([
        ev.atIso,
        s.id,
        s.userName,
        s.userPhoneE164,
        `Step ${ev.step} (${getStepShortLabel(ev.step)})`,
        getEventCategory(ev.type),
        ev.type,
        ev.label,
        ev.brandName ?? '',
        ev.modelName ?? '',
        ev.storage ?? '',
        ev.colorName ?? '',
        ev.phoneTypeName ?? '',
        ev.phoneStyleName ?? '',
        ev.conditionTitle ?? '',
        ev.deductionAed !== undefined ? formatDeductionShort(ev.deductionAed) : '',
        ev.estimatedPriceAed ?? '',
        ev.searchQuery ?? '',
        ev.inquiryRef ?? '',
        ev.inspectionRemarks ?? '',
      ]);
    }
  }

  return toCsv(headers, rows);
}

export function exportActivityToJson(sessions: SellerActivitySession[]): string {
  return JSON.stringify(sessions, null, 2);
}
