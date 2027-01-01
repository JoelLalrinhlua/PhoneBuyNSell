import type { PickupWindow } from '../types/buyback';

export const PICKUP_WINDOW_META: Record<PickupWindow, { label: string; hours: string; startHour: number }> = {
  morning: { label: 'Morning', hours: '10 AM – 1 PM', startHour: 10 },
  evening: { label: 'Evening', hours: '5 PM – 9 PM', startHour: 17 },
};

/** Bookings close this many hours before a window starts. */
const BOOKING_CUTOFF_HOURS = 2;
const DAYS_AHEAD = 3;

export interface PickupSlotOption {
  dateKey: string; // YYYY-MM-DD (local)
  window: PickupWindow;
  dayLabel: string; // Today / Tomorrow / Fri 26 Dec
  dateLabel: string; // 24 Dec
  hours: string;
}

export interface PickupDateOption {
  dateKey: string; // YYYY-MM-DD (local)
  dayTag: string; // Today / Tomorrow / Sat / Sun ...
  dayNumber: string; // 31 / 01 / 02 ...
  monthLabel: string; // Dec / Jan ...
  fullLabel: string; // Tomorrow · Fri, 01 Jan
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getDayLabel(dateKey: string, now = new Date()): string {
  const today = toLocalDateKey(now);
  const tomorrowDate = new Date(now);
  tomorrowDate.setDate(now.getDate() + 1);
  if (dateKey === today) return 'Today';
  if (dateKey === toLocalDateKey(tomorrowDate)) return 'Tomorrow';
  return parseDateKey(dateKey).toLocaleDateString('en-AE', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

export function getAvailablePickupSlots(now = new Date()): PickupSlotOption[] {
  const slots: PickupSlotOption[] = [];
  for (let offset = 0; offset <= DAYS_AHEAD; offset += 1) {
    const day = new Date(now);
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() + offset);
    const dateKey = toLocalDateKey(day);

    (['morning', 'evening'] as const).forEach((window) => {
      const meta = PICKUP_WINDOW_META[window];
      const start = new Date(day);
      start.setHours(meta.startHour, 0, 0, 0);
      if (start.getTime() - now.getTime() < BOOKING_CUTOFF_HOURS * 3_600_000) return;
      slots.push({
        dateKey,
        window,
        dayLabel: getDayLabel(dateKey, now),
        dateLabel: day.toLocaleDateString('en-AE', { day: '2-digit', month: 'short' }),
        hours: meta.hours,
      });
    });
  }
  return slots.slice(0, 6);
}

export function getAvailablePickupDates(
  daysCount = 4,
  now = new Date(),
  startOffsetDays = 1
): PickupDateOption[] {
  const dates: PickupDateOption[] = [];
  for (let i = 0; i < daysCount; i += 1) {
    const offset = startOffsetDays + i;
    const day = new Date(now);
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() + offset);
    const dateKey = toLocalDateKey(day);
    const weekdayShort = day.toLocaleDateString('en-AE', { weekday: 'short' });
    const dayNumber = day.toLocaleDateString('en-AE', { day: '2-digit' });
    const monthLabel = day.toLocaleDateString('en-AE', { month: 'short' });
    const dayTag = offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : weekdayShort;
    const fullLabel =
      offset === 0
        ? `Today · ${weekdayShort}, ${dayNumber} ${monthLabel}`
        : offset === 1
          ? `Tomorrow · ${weekdayShort}, ${dayNumber} ${monthLabel}`
          : `${weekdayShort}, ${dayNumber} ${monthLabel}`;

    dates.push({
      dateKey,
      dayTag,
      dayNumber,
      monthLabel,
      fullLabel,
    });
  }
  return dates;
}

export function getPickupDateBounds(
  maxDaysAhead = 30,
  now = new Date(),
  startOffsetDays = 1
): { minDateKey: string; maxDateKey: string } {
  const minDate = new Date(now);
  minDate.setHours(0, 0, 0, 0);
  minDate.setDate(minDate.getDate() + startOffsetDays);
  const maxDate = new Date(minDate);
  maxDate.setDate(maxDate.getDate() + maxDaysAhead);
  return {
    minDateKey: toLocalDateKey(minDate),
    maxDateKey: toLocalDateKey(maxDate),
  };
}

export function formatPickupDate(dateKey: string, now = new Date()): string {
  const date = parseDateKey(dateKey);
  const formatted = date.toLocaleDateString('en-AE', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
  const today = toLocalDateKey(now);
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (dateKey === today) return `Today · ${formatted}`;
  if (dateKey === toLocalDateKey(tomorrow)) return `Tomorrow · ${formatted}`;
  return formatted;
}

export function formatPickupSlot(dateKey: string, window: PickupWindow, now = new Date()): string {
  return `${getDayLabel(dateKey, now)} · ${PICKUP_WINDOW_META[window].hours}`;
}

export function isPickupDateInFuture(dateKey: string, now = new Date()): boolean {
  const selected = parseDateKey(dateKey);
  selected.setHours(0, 0, 0, 0);
  const tomorrow = new Date(now);
  tomorrow.setHours(0, 0, 0, 0);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return selected.getTime() >= tomorrow.getTime();
}

export function isPickupSlotInFuture(dateKey: string, window: PickupWindow, now = new Date()): boolean {
  const start = parseDateKey(dateKey);
  start.setHours(PICKUP_WINDOW_META[window].startHour, 0, 0, 0);
  return start.getTime() > now.getTime();
}
