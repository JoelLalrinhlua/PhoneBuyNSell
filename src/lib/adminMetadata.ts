import { CONDITION_TIERS, PHONE_MODELS } from '../data/catalog';
import { getEffectiveOfferAed } from '../services/submissionService';
import { formatPickupSlot, PICKUP_WINDOW_META } from './pickupSlots';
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
  agent_quote_pending: {
    label: 'Needs quote',
    shortLabel: 'Needs quote',
    badgeClass: 'border-[#F3D9B1] bg-[#FEF9F2] text-[#B45309]',
    dotHex: '#B45309',
    description: 'Unlisted device or custom case awaiting manual AED offer',
  },
  pending_pickup: {
    label: 'Pending pickup',
    shortLabel: 'Pickup',
    badgeClass: 'border-[#BAE0F5] bg-[#EFF7FC] text-[#0B6499]',
    dotHex: '#0E74B0',
    description: 'Courier collection scheduled for the selected UAE slot',
  },
  inspecting: {
    label: 'QC inspecting',
    shortLabel: 'Inspecting',
    badgeClass: 'border-[#E4E7EC] bg-[#F4F6F8] text-[#111827]',
    dotHex: '#374151',
    description: 'Device collected and undergoing physical & IMEI verification',
  },
  completed: {
    label: 'Completed',
    shortLabel: 'Completed',
    badgeClass: 'border-[#BCE3D4] bg-[#F2FBF7] text-[#047857]',
    dotHex: '#047857',
    description: 'Inspection passed, data erased, and order finalized',
  },
  cancelled: {
    label: 'Cancelled',
    shortLabel: 'Cancelled',
    badgeClass: 'border-[#E4E7EC] bg-[#F8F9FA] text-[#6B7280]',
    dotHex: '#9CA3AF',
    description: 'Order withdrawn by seller or declined after inspection',
  },
};

export const SUBMISSION_STATUS_ORDER: SubmissionStatus[] = [
  'agent_quote_pending',
  'pending_pickup',
  'inspecting',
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
  return formatPickupSlot(record.saleDetails.pickupDate, record.saleDetails.pickupWindow);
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
  if (record.status === 'completed' && (record.payoutStatus ?? 'unpaid') === 'paid') {
    return { completedSteps: 4, isCancelled: false, label: 'Settled (4/4)' };
  }
  if (record.status === 'completed') {
    return { completedSteps: 3, isCancelled: false, label: 'QC passed · Awaiting settlement (3/4)' };
  }
  if (record.status === 'inspecting') {
    return { completedSteps: 3, isCancelled: false, label: 'QC inspection (3/4)' };
  }
  if (record.status === 'pending_pickup') {
    return { completedSteps: 2, isCancelled: false, label: 'Scheduled pickup (2/4)' };
  }
  return { completedSteps: 1, isCancelled: false, label: 'Quote requested (1/4)' };
}

export function getModelImage(modelId: string): string | null {
  return PHONE_MODELS.find((m) => m.id === modelId)?.image ?? null;
}

export function getConditionTierMeta(conditionId: ConditionId): ConditionTier | null {
  return CONDITION_TIERS.find((t) => t.id === conditionId) ?? null;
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
