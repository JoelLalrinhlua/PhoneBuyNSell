import {
  getConditionTierFromCatalog,
  getModelImageFromCatalog,
} from '../services/catalogService';
import { getEffectiveOfferAed } from '../services/submissionService';
import { formatPickupDate, formatPickupSlot, PICKUP_WINDOW_META } from './pickupSlots';
import type {
  ConditionId,
  ConditionTier,
  PayoutStatus,
  PickupWindow,
  SellSubmissionRecord,
  SubmissionStatus,
} from '../types/buyback';

export const STATUS_META: Record<
  SubmissionStatus,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    dotHex: string;
    description: string;
  }
> = {
  new_inquiry: {
    label: 'New Inquiry',
    shortLabel: 'New Inquiry',
    badgeClass: 'border-[#F3D9B1] bg-[#FEF9F2] text-[#B45309]',
    dotHex: '#B45309',
    description: 'Customer submitted contact details to view pricing',
  },
  contacted: {
    label: 'Contacted',
    shortLabel: 'Contacted',
    badgeClass: 'border-[#BAE0F5] bg-[#EFF7FC] text-[#0B6499]',
    dotHex: '#0E74B0',
    description: 'Administrator reached out to discuss pricing and collection',
  },
  collection_arranged: {
    label: 'Collection Arranged',
    shortLabel: 'Collection Arranged',
    badgeClass: 'border-[#C7D2FE] bg-[#EEF2FF] text-[#3730A3]',
    dotHex: '#4338CA',
    description: 'Phone collection confirmed for the Dubai location',
  },
  completed: {
    label: 'Completed',
    shortLabel: 'Completed',
    badgeClass: 'border-[#BCE3D4] bg-[#F2FBF7] text-[#047857]',
    dotHex: '#047857',
    description: 'Phone collected and inquiry completed',
  },
  cancelled: {
    label: 'Cancelled',
    shortLabel: 'Cancelled',
    badgeClass: 'border-[#E4E7EC] bg-[#F8F9FA] text-[#6B7280]',
    dotHex: '#9CA3AF',
    description: 'Inquiry cancelled by customer or administrator',
  },
};

export const SUBMISSION_STATUS_ORDER: SubmissionStatus[] = [
  'new_inquiry',
  'contacted',
  'collection_arranged',
  'completed',
  'cancelled',
];

export const PAYOUT_META: Record<PayoutStatus, { label: string; badgeClass: string }> = {
  unpaid: {
    label: 'Unpaid',
    badgeClass: 'border-[#E4E7EC] bg-[#F8F9FA] text-[#4B5563]',
  },
  processing: {
    label: 'Processing',
    badgeClass: 'border-[#F3D9B1] bg-[#FEF9F2] text-[#B45309]',
  },
  paid: {
    label: 'Paid',
    badgeClass: 'border-[#BCE3D4] bg-[#F2FBF7] text-[#047857]',
  },
};

export function formatOrderSlot(record: SellSubmissionRecord): string {
  const date = record.collectionDetails?.preferredDate || record.saleDetails.pickupDate;
  const win = record.collectionDetails?.preferredWindow || record.saleDetails.pickupWindow;
  if (!date) {
    return record.collectionSubmitted ? 'Date flexible' : 'Collection pending';
  }
  if (!win) {
    return formatPickupDate(date);
  }
  return formatPickupSlot(date, win);
}

export function formatWindowShort(window: PickupWindow): string {
  return window === 'morning' ? 'AM · 10–1' : 'PM · 5–9';
}

export function getWindowHours(window: PickupWindow): string {
  return PICKUP_WINDOW_META[window].hours;
}

export function getLifecycleStage(record: SellSubmissionRecord): {
  completedSteps: number;
  isCancelled: boolean;
  label: string;
} {
  if (record.status === 'cancelled') {
    return { completedSteps: 0, isCancelled: true, label: 'Cancelled' };
  }
  if (record.status === 'completed') {
    return { completedSteps: 4, isCancelled: false, label: 'Completed (4/4)' };
  }
  if (record.status === 'collection_arranged') {
    return { completedSteps: 3, isCancelled: false, label: 'Collection Arranged (3/4)' };
  }
  if (record.status === 'contacted') {
    return { completedSteps: 2, isCancelled: false, label: 'Contacted (2/4)' };
  }
  return { completedSteps: 1, isCancelled: false, label: 'New Inquiry (1/4)' };
}

export function getModelImage(modelId: string): string | null {
  return getModelImageFromCatalog(modelId);
}

export function getConditionTierMeta(conditionId: ConditionId): ConditionTier | null {
  return getConditionTierFromCatalog(conditionId);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-AE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-AE', {
    day: '2-digit',
    month: 'short',
  });
}

export function formatRelativeTime(iso: string): string {
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return '';
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString('en-AE', { day: '2-digit', month: 'short' });
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function triggerFileDownload(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface DailyIntakePoint {
  dateKey: string;
  shortLabel: string;
  fullLabel: string;
  orders: number;
  units: number;
  settledAed: number;
  pipelineAed: number;
  totalAed: number;
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildDailyIntakeSeries(
  records: SellSubmissionRecord[],
  days: number
): DailyIntakePoint[] {
  const safeDays = Math.max(7, Math.min(30, days));
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const buckets = new Map<string, DailyIntakePoint>();
  const orderedKeys: string[] = [];

  for (let offset = safeDays - 1; offset >= 0; offset -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = toLocalDateKey(d);
    orderedKeys.push(key);
    buckets.set(key, {
      dateKey: key,
      shortLabel: d.toLocaleDateString('en-AE', { day: '2-digit', month: 'short' }),
      fullLabel: d.toLocaleDateString('en-AE', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
      }),
      orders: 0,
      units: 0,
      settledAed: 0,
      pipelineAed: 0,
      totalAed: 0,
    });
  }

  for (const rec of records) {
    if (rec.status === 'cancelled') continue;
    const created = new Date(rec.createdAtIso);
    if (Number.isNaN(created.getTime())) continue;
    const key = toLocalDateKey(created);
    const bucket = buckets.get(key);
    if (!bucket) continue;

    const qty = rec.saleDetails.quantity || 1;
    const offer = getEffectiveOfferAed(rec);
    bucket.orders += 1;
    bucket.units += qty;
    if ((rec.payoutStatus ?? 'unpaid') === 'paid') {
      bucket.settledAed += offer;
    } else {
      bucket.pipelineAed += offer;
    }
    bucket.totalAed += offer;
  }

  return orderedKeys.map((k) => buckets.get(k)!);
}
