import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Database,
  Download,
  ExternalLink,
  Eye,
  List,
  MessageCircle,
  MessageSquareText,
  MousePointerClick,
  Phone,
  RotateCcw,
  Search,
  Smartphone,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  buildWhatsAppUrl,
  formatDateShort,
  getConditionTierMeta,
  getModelImage,
} from '../../lib/adminMetadata';
import { formatUaeMobile } from '../../lib/phone';
import { formatAed } from '../../lib/valuationEngine';
import {
  aggregateActivityBySeller,
  buildSessionNarrative,
  computeActivityAnalytics,
  deriveSessionOutcome,
  formatDeductionShort,
  getActivityStorageAdapterKind,
  getEventCategory,
  getStepShortLabel,
  type SellerActivityEvent,
  type SellerActivityEventCategory,
  type SellerActivitySession,
  type SellerActivityStep,
  type SellerJourneyOutcome,
  type SellerLeadFollowUpStatus,
} from '../../services/activityService';

export type ActivityOutcomeFilter =
  | 'all'
  | 'browsing'
  | 'dropped_off'
  | 'checked_deductions'
  | 'offer_viewed'
  | 'completed'
  | 'converted';

type ActivityViewMode = 'sessions' | 'by_seller' | 'click_feed' | 'insights';
type ActivityDateRange = 'all' | 'today' | 'yesterday' | '7d' | '30d';
type ActivitySort = 'recent' | 'clicks' | 'furthest' | 'highest_aed' | 'oldest';
type PageSize = 25 | 50 | 100;

interface AdminActivityTabProps {
  sessions: SellerActivitySession[];
  nowMs: number;
  outcomeFilter: ActivityOutcomeFilter;
  onOutcomeFilterChange: (next: ActivityOutcomeFilter) => void;
  customerFilterUserId: string | null;
  customerFilterLabel?: string | null;
  onClearCustomerFilter: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onInspectSession: (session: SellerActivitySession) => void;
  onUpdateTriage: (
    sessionId: string,
    patch: { followUpStatus?: SellerLeadFollowUpStatus }
  ) => void;
  onBulkUpdateTriage: (sessionIds: string[], status: SellerLeadFollowUpStatus) => void;
  onBulkDelete: (sessionIds: string[]) => void;
  onClearAll: () => void;
  onSeedDemo: () => void;
  onExportSessionsCsv: (sessions: SellerActivitySession[]) => void;
  onExportEventsCsv: (sessions: SellerActivitySession[]) => void;
}

const OUTCOME_PILLS: Record<
  SellerJourneyOutcome,
  { label: string; className: string; dotClass: string }
> = {
  browsing: {
    label: 'Live now',
    className: 'border-[#BCE3D4] bg-[#F2FBF7] text-[#047857]',
    dotClass: 'bg-[#059669] animate-pulse',
  },
  dropped_off: {
    label: 'Dropped off',
    className: 'border-[#F3D9B1] bg-[#FEF9F2] text-[#B45309]',
    dotClass: 'bg-[#B45309]',
  },
  offer_viewed: {
    label: 'Offer viewed',
    className: 'border-[#BAE0F5] bg-[#EFF7FC] text-[#0B6499]',
    dotClass: 'bg-[#0E74B0]',
  },
  completed: {
    label: 'Completed',
    className: 'border-[#BCE3D4] bg-[#F2FBF7] text-[#047857]',
    dotClass: 'bg-[#047857]',
  },
};

const FEED_CATEGORIES: { id: SellerActivityEventCategory; label: string }[] = [
  { id: 'all', label: 'All clicks' },
  { id: 'brand', label: 'Brands' },
  { id: 'model', label: 'Models & search' },
  { id: 'storage', label: 'Storage & specs' },
  { id: 'condition', label: 'Conditions & deductions' },
  { id: 'video', label: 'Video & photos' },
  { id: 'offer', label: 'Offer & sale' },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function isSameLocalDay(aMs: number, bMs: number): boolean {
  const a = new Date(aMs);
  const b = new Date(bMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatRelative(iso: string, nowMs: number): string {
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return formatDateShort(iso);
}

function formatTimeWithSeconds(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('en-AE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function matchesDateRange(iso: string, range: ActivityDateRange, nowMs: number): boolean {
  if (range === 'all') return true;
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return false;
  if (range === 'today') return isSameLocalDay(ms, nowMs);
  if (range === 'yesterday') {
    const yesterday = new Date(nowMs);
    yesterday.setDate(yesterday.getDate() - 1);
    return isSameLocalDay(ms, yesterday.getTime());
  }
  const days = range === '7d' ? 7 : 30;
  return nowMs - ms <= days * 86_400_000;
}

const MiniStepStrip: React.FC<{ session: SellerActivitySession; outcome: SellerJourneyOutcome }> = ({
  session,
  outcome,
}) => {
  const steps: SellerActivityStep[] = [1, 2, 3, 4, 5, 6];
  return (
    <span
      className="inline-flex items-center gap-0.5"
      title={`Step ${session.lastStep} of 6 (${getStepShortLabel(session.lastStep)})`}
    >
      {steps.map((st) => {
        const done = session.hasCompletedSale || st < session.furthestStep;
        const current = !session.hasCompletedSale && st === session.lastStep;
        const color = done
          ? 'bg-[#0E74B0]'
          : current
            ? outcome === 'browsing'
              ? 'bg-[#059669]'
              : outcome === 'offer_viewed'
                ? 'bg-[#0E74B0]'
                : 'bg-[#D97706]'
            : 'bg-[#E4E7EC]';
        return <span key={st} className={`h-1.5 w-3 rounded-[2px] ${color}`} />;
      })}
    </span>
  );
};

export const AdminActivityTab: React.FC<AdminActivityTabProps> = ({
  sessions,
  nowMs,
  outcomeFilter,
  onOutcomeFilterChange,
  customerFilterUserId,
  customerFilterLabel,
  onClearCustomerFilter,
  searchInputRef,
  onInspectSession,
  onUpdateTriage,
  onBulkUpdateTriage,
  onBulkDelete,
  onClearAll,
  onSeedDemo,
  onExportSessionsCsv,
  onExportEventsCsv,
}) => {
  const [viewMode, setViewMode] = useState<ActivityViewMode>('sessions');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState<ActivityDateRange>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [modelFilter, setModelFilter] = useState<string>('all');
  const [stepFilter, setStepFilter] = useState<string>('all');
  const [conditionFilter, setConditionFilter] = useState<string>('all');
  const [triageFilter, setTriageFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<ActivitySort>('recent');
  const [feedCategory, setFeedCategory] = useState<SellerActivityEventCategory>('all');

  const [pageSize, setPageSize] = useState<PageSize>(25);
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTriageTarget, setBulkTriageTarget] = useState<SellerLeadFollowUpStatus>('reviewed');
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [expandedUserIds, setExpandedUserIds] = useState<string[]>([]);

  const setOutcomeFilter = (next: ActivityOutcomeFilter) => {
    onOutcomeFilterChange(next);
  };

  useEffect(() => {
    if (!confirmClearAll) return;
    const timer = window.setTimeout(() => setConfirmClearAll(false), 5000);
    return () => window.clearTimeout(timer);
  }, [confirmClearAll]);

  useEffect(() => {
    if (!confirmBulkDelete) return;
    const timer = window.setTimeout(() => setConfirmBulkDelete(false), 5000);
    return () => window.clearTimeout(timer);
  }, [confirmBulkDelete]);

  // Reset to page 1 when filters or view change
  const resetPage = () => setPage(1);

  // Date-range + customer base slice (powers KPI cards & dynamic filter options)
  const scopedSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (customerFilterUserId && s.userId !== customerFilterUserId) return false;
      if (!matchesDateRange(s.lastEventAtIso, dateRange, nowMs)) return false;
      return true;
    });
  }, [sessions, customerFilterUserId, dateRange, nowMs]);

  const counts = useMemo(() => {
    let browsing = 0;
    let dropped_off = 0;
    let offer_viewed = 0;
    let completed = 0;
    let checked_deductions = 0;
    let totalClicks = 0;

    for (const s of scopedSessions) {
      totalClicks += s.totalClicks;
      const out = deriveSessionOutcome(s, nowMs);
      if (out === 'browsing') browsing += 1;
      else if (out === 'dropped_off') dropped_off += 1;
      else if (out === 'offer_viewed') offer_viewed += 1;
      else if (out === 'completed') completed += 1;
      if (s.conditionsChecked.length > 0) checked_deductions += 1;
    }

    const converted = offer_viewed + completed;
    const total = scopedSessions.length;

    return {
      all: total,
      browsing,
      dropped_off,
      checked_deductions,
      offer_viewed,
      completed,
      converted,
      totalClicks,
      dropOffPct: total > 0 ? Math.round((dropped_off / total) * 100) : 0,
      conversionPct: total > 0 ? Math.round((converted / total) * 100) : 0,
    };
  }, [scopedSessions, nowMs]);

  // Dynamic dropdown options built from scopedSessions
  const brandOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of scopedSessions) {
      for (const b of s.brandsExplored) set.add(b);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [scopedSessions]);

  const modelOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of scopedSessions) {
      if (brandFilter !== 'all' && !s.brandsExplored.includes(brandFilter)) continue;
      for (const m of s.modelsExplored) set.add(m);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [scopedSessions, brandFilter]);

  const conditionOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of scopedSessions) {
      for (const c of s.conditionsChecked) {
        map.set(c.conditionId, c.conditionTitle);
      }
    }
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [scopedSessions]);

  // Filtered + sorted sessions
  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = scopedSessions.filter((s) => {
      const outcome = deriveSessionOutcome(s, nowMs);

      if (outcomeFilter === 'browsing' && outcome !== 'browsing') return false;
      if (outcomeFilter === 'dropped_off' && outcome !== 'dropped_off') return false;
      if (outcomeFilter === 'checked_deductions' && s.conditionsChecked.length === 0) return false;
      if (outcomeFilter === 'offer_viewed' && outcome !== 'offer_viewed') return false;
      if (outcomeFilter === 'completed' && outcome !== 'completed') return false;
      if (outcomeFilter === 'converted' && outcome !== 'offer_viewed' && outcome !== 'completed') {
        return false;
      }

      if (brandFilter !== 'all' && !s.brandsExplored.includes(brandFilter)) return false;
      if (modelFilter !== 'all' && !s.modelsExplored.includes(modelFilter)) return false;
      if (stepFilter !== 'all' && String(s.lastStep) !== stepFilter) return false;
      if (conditionFilter === 'none' && s.conditionsChecked.length > 0) return false;
      if (
        conditionFilter !== 'all' &&
        conditionFilter !== 'none' &&
        !s.conditionsChecked.some((c) => c.conditionId === conditionFilter)
      ) {
        return false;
      }
      if (triageFilter !== 'all' && s.followUpStatus !== triageFilter) return false;

      if (q) {
        const hay = [
          s.id,
          s.userName,
          s.userPhoneE164,
          s.userPhoneE164 ? formatUaeMobile(s.userPhoneE164) : '',
          s.userArea ?? '',
          s.brandName ?? '',
          s.modelName ?? '',
          s.storage ?? '',
          s.colorName ?? '',
          s.phoneTypeName ?? '',
          s.phoneStyleName ?? '',
          s.inquiryRef ?? '',
          ...s.brandsExplored,
          ...s.modelsExplored,
          ...s.storagesExplored,
          ...s.conditionsChecked.map((c) => `${c.conditionTitle} ${formatDeductionShort(c.deductionAed)}`),
          ...(s.tags ?? []),
          s.inspectionRemarks ?? '',
          s.adminNote ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'oldest') {
        return new Date(a.lastEventAtIso).getTime() - new Date(b.lastEventAtIso).getTime();
      }
      if (sortBy === 'clicks') return b.totalClicks - a.totalClicks;
      if (sortBy === 'furthest') return b.furthestStep - a.furthestStep;
      if (sortBy === 'highest_aed') {
        return (b.estimatedOfferAed ?? 0) - (a.estimatedOfferAed ?? 0);
      }
      return new Date(b.lastEventAtIso).getTime() - new Date(a.lastEventAtIso).getTime();
    });
    return sorted;
  }, [
    scopedSessions,
    nowMs,
    outcomeFilter,
    brandFilter,
    modelFilter,
    stepFilter,
    conditionFilter,
    triageFilter,
    searchQuery,
    sortBy,
  ]);

  // Grouped sellers for "By seller" view
  const groupedSellers = useMemo(
    () => aggregateActivityBySeller(filteredSessions, nowMs),
    [filteredSessions, nowMs]
  );

  // Flattened click events for "Click feed" view
  const flatEvents = useMemo(() => {
    const list: { session: SellerActivitySession; event: SellerActivityEvent }[] = [];
    for (const s of filteredSessions) {
      for (const ev of s.events) {
        if (feedCategory !== 'all' && getEventCategory(ev.type) !== feedCategory) continue;
        list.push({ session: s, event: ev });
      }
    }
    list.sort(
      (a, b) => new Date(b.event.atIso).getTime() - new Date(a.event.atIso).getTime()
    );
    return list;
  }, [filteredSessions, feedCategory]);

  // Analytics for "Funnel & insights" view
  const analytics = useMemo(
    () => computeActivityAnalytics(filteredSessions, nowMs),
    [filteredSessions, nowMs]
  );

  // Pagination calculation for active view
  const activeTotalCount =
    viewMode === 'sessions'
      ? filteredSessions.length
      : viewMode === 'by_seller'
        ? groupedSellers.length
        : viewMode === 'click_feed'
          ? flatEvents.length
          : 0;
  const totalPages = Math.max(1, Math.ceil(activeTotalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const endIdx = Math.min(activeTotalCount, startIdx + pageSize);

  const pagedSessions = useMemo(
    () => filteredSessions.slice(startIdx, endIdx),
    [filteredSessions, startIdx, endIdx]
  );
  const pagedSellers = useMemo(
    () => groupedSellers.slice(startIdx, endIdx),
    [groupedSellers, startIdx, endIdx]
  );
  const pagedEvents = useMemo(
    () => flatEvents.slice(startIdx, endIdx),
    [flatEvents, startIdx, endIdx]
  );

  // Bulk selection scoped to current page
  const visiblePageIds = useMemo(() => new Set(pagedSessions.map((s) => s.id)), [pagedSessions]);
  const activeSelectedIds = selectedIds.filter((id) => visiblePageIds.has(id));
  const allPageSelected =
    pagedSessions.length > 0 && activeSelectedIds.length === pagedSessions.length;

  const toggleSelectAllPage = () => {
    setSelectedIds(allPageSelected ? [] : pagedSessions.map((s) => s.id));
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleExpandedUser = (userId: string) => {
    setExpandedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((x) => x !== userId) : [...prev, userId]
    );
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    outcomeFilter !== 'all' ||
    dateRange !== 'all' ||
    brandFilter !== 'all' ||
    modelFilter !== 'all' ||
    stepFilter !== 'all' ||
    conditionFilter !== 'all' ||
    triageFilter !== 'all' ||
    Boolean(customerFilterUserId);

  const resetFilters = () => {
    setSearchQuery('');
    setOutcomeFilter('all');
    setDateRange('all');
    setBrandFilter('all');
    setModelFilter('all');
    setStepFilter('all');
    setConditionFilter('all');
    setTriageFilter('all');
    setSortBy('recent');
    setFeedCategory('all');
    onClearCustomerFilter();
    setPage(1);
  };

  const handleClearAllClick = () => {
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      return;
    }
    setConfirmClearAll(false);
    setSelectedIds([]);
    onClearAll();
  };

  const adapterKind = getActivityStorageAdapterKind();

  const renderPagination = () => {
    if (activeTotalCount === 0) return null;
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E7EC] bg-[#F8F9FA] px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-[#6B7280]">
          <span>Rows per page</span>
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value) as PageSize);
              setPage(1);
            }}
            className="h-7 cursor-pointer rounded-md border border-[#E4E7EC] bg-white px-2 text-xs font-medium text-[#111827]"
          >
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
          <span className="ml-2 font-mono tabular-nums">
            Showing {startIdx + 1}–{endIdx} of {activeTotalCount}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[#E4E7EC] bg-white px-2.5 font-medium text-[#111827] hover:border-[#0E74B0] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Prev</span>
          </button>
          <span className="px-2 font-mono text-[#4B5563] tabular-nums">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[#E4E7EC] bg-white px-2.5 font-medium text-[#111827] hover:border-[#0E74B0] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* 1. Four Clickable KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setOutcomeFilter('all');
            setViewMode('sessions');
            resetPage();
          }}
          className="cursor-pointer rounded-xl border border-[#E4E7EC] bg-white p-4 text-left transition-colors hover:border-[#0E74B0] sm:p-5"
        >
          <p className="text-xs font-medium text-[#6B7280]">Total visits</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#111827] tabular-nums sm:text-3xl">
            {counts.all}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-[#6B7280] tabular-nums">
            {counts.browsing > 0 && (
              <span className="inline-block h-2 w-2 rounded-full bg-[#059669] animate-pulse" />
            )}
            <span>
              {counts.browsing} live now · {counts.totalClicks} clicks
            </span>
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setOutcomeFilter('dropped_off');
            setViewMode('sessions');
            resetPage();
          }}
          className="cursor-pointer rounded-xl border border-[#E4E7EC] bg-white p-4 text-left transition-colors hover:border-[#B45309]/50 sm:p-5"
        >
          <p className="text-xs font-medium text-[#6B7280]">Incomplete / dropped off</p>
          <p
            className={`mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] tabular-nums sm:text-3xl ${
              counts.dropped_off > 0 ? 'text-[#B45309]' : 'text-[#111827]'
            }`}
          >
            {counts.dropped_off}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] tabular-nums">
            {counts.dropOffPct}% left without finishing
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setOutcomeFilter('checked_deductions');
            setViewMode('sessions');
            resetPage();
          }}
          className="cursor-pointer rounded-xl border border-[#E4E7EC] bg-white p-4 text-left transition-colors hover:border-[#0E74B0] sm:p-5"
        >
          <p className="text-xs font-medium text-[#6B7280]">Checked deductions</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#0B6499] tabular-nums sm:text-3xl">
            {counts.checked_deductions}
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">
            Opened Step 4 condition rows
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setOutcomeFilter('converted');
            setViewMode('sessions');
            resetPage();
          }}
          className="cursor-pointer rounded-xl border border-[#E4E7EC] bg-white p-4 text-left transition-colors hover:border-[#047857]/50 sm:p-5"
        >
          <p className="text-xs font-medium text-[#6B7280]">Converted (offer / sold)</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#047857] tabular-nums sm:text-3xl">
            {counts.converted}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] tabular-nums">
            {counts.conversionPct}% conversion · {counts.completed} booked
          </p>
        </button>
      </div>

      {/* 2. Main Organized Workspace Card */}
      <section className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
        {/* Top Header */}
        <div className="flex flex-col gap-4 border-b border-[#E4E7EC] p-4 sm:p-5">
          <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EFF7FC] text-[#0E74B0]">
                <MousePointerClick className="h-4.5 w-4.5" strokeWidth={1.5} />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                    Seller activity &amp; click tracker
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 text-[10px] font-medium text-[#6B7280]">
                    <Database className="h-3 w-3" />
                    {adapterKind === 'remote' ? 'Connected DB' : 'Local storage · DB-ready'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  See every brand, phone, storage, and condition deduction clicked — even when sellers don&apos;t finish.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={
                  viewMode === 'click_feed'
                    ? flatEvents.length === 0
                    : filteredSessions.length === 0
                }
                onClick={() =>
                  viewMode === 'click_feed'
                    ? onExportEventsCsv(filteredSessions)
                    : onExportSessionsCsv(filteredSessions)
                }
                className="btn-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Download className="h-3.5 w-3.5 text-[#4B5563]" />
                <span>{viewMode === 'click_feed' ? 'Export clicks CSV' : 'Export CSV'}</span>
              </button>

              <button
                type="button"
                onClick={onSeedDemo}
                className="btn-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#BAE0F5] bg-[#EFF7FC] px-3 text-xs font-medium text-[#0B6499] hover:bg-[#DCEFFA]"
              >
                <Activity className="h-3.5 w-3.5" />
                <span>Load sample</span>
              </button>

              <button
                type="button"
                disabled={sessions.length === 0}
                onClick={handleClearAllClick}
                className={`btn-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                  confirmClearAll
                    ? 'border-[#DC2626] bg-[#DC2626] text-white'
                    : 'border-[#E4E7EC] bg-white text-[#B91C1C] hover:border-[#F3C5C5] hover:bg-[#FEF2F2]'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{confirmClearAll ? 'Confirm clear' : 'Clear all'}</span>
              </button>
            </div>
          </div>

          {/* 4-Mode View Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Seller activity view mode"
              className="inline-flex flex-wrap rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-0.5"
            >
              {(
                [
                  { id: 'sessions', label: 'Sessions', icon: List, count: filteredSessions.length },
                  { id: 'by_seller', label: 'By seller', icon: Users, count: groupedSellers.length },
                  { id: 'click_feed', label: 'Click feed', icon: MousePointerClick, count: flatEvents.length },
                  { id: 'insights', label: 'Funnel & insights', icon: BarChart3, count: null },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = viewMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setViewMode(tab.id);
                      resetPage();
                    }}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-white text-[#111827] shadow-2xs'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>{tab.label}</span>
                    {tab.count !== null && (
                      <span className="font-mono text-[10px] text-[#6B7280] tabular-nums">
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <span className="font-mono text-[11px] text-[#6B7280] tabular-nums">
              Showing {filteredSessions.length} of {sessions.length} visit
              {sessions.length === 1 ? '' : 's'}
            </span>
          </div>

          {/* High-Volume Organization Toolbar */}
          <div className="space-y-3 border-t border-[#E4E7EC] pt-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
                  strokeWidth={1.5}
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    resetPage();
                  }}
                  placeholder="Search seller name, phone, brand, model, storage, condition, or ref..."
                  className="h-9 w-full rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] pr-9 pl-9 text-xs text-[#111827] placeholder:text-[#6B7280] focus:border-[#0E74B0] focus:bg-white"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      resetPage();
                    }}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-[#6B7280] hover:bg-[#E4E7EC]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by date range"
                  value={dateRange}
                  onChange={(e) => {
                    setDateRange(e.target.value as ActivityDateRange);
                    resetPage();
                  }}
                  className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827]"
                >
                  <option value="all">All time</option>
                  <option value="today">Today</option>
                  <option value="yesterday">Yesterday</option>
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                </select>

                <select
                  aria-label="Filter by brand"
                  value={brandFilter}
                  onChange={(e) => {
                    setBrandFilter(e.target.value);
                    setModelFilter('all');
                    resetPage();
                  }}
                  className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827]"
                >
                  <option value="all">All brands</option>
                  {brandOptions.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by model"
                  value={modelFilter}
                  onChange={(e) => {
                    setModelFilter(e.target.value);
                    resetPage();
                  }}
                  className="h-9 max-w-[180px] cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827]"
                >
                  <option value="all">All models</option>
                  {modelOptions.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by stopped step"
                  value={stepFilter}
                  onChange={(e) => {
                    setStepFilter(e.target.value);
                    resetPage();
                  }}
                  className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827]"
                >
                  <option value="all">Any step</option>
                  <option value="1">Step 1: Brand</option>
                  <option value="2">Step 2: Model</option>
                  <option value="3">Step 3: Storage</option>
                  <option value="4">Step 4: Condition</option>
                  <option value="5">Step 5: Video</option>
                  <option value="6">Step 6: Offer</option>
                </select>

                <select
                  aria-label="Filter by condition checked"
                  value={conditionFilter}
                  onChange={(e) => {
                    setConditionFilter(e.target.value);
                    resetPage();
                  }}
                  className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827]"
                >
                  <option value="all">Any condition</option>
                  <option value="none">Not checked yet</option>
                  {conditionOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by follow-up status"
                  value={triageFilter}
                  onChange={(e) => {
                    setTriageFilter(e.target.value);
                    resetPage();
                  }}
                  className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827]"
                >
                  <option value="all">All triage</option>
                  <option value="new">New</option>
                  <option value="reviewed">Reviewed</option>
                  <option value="contacted">Contacted</option>
                  <option value="ignored">Ignored</option>
                </select>

                {viewMode === 'sessions' && (
                  <select
                    aria-label="Sort sessions"
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value as ActivitySort);
                      resetPage();
                    }}
                    className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827]"
                  >
                    <option value="recent">Most recent</option>
                    <option value="clicks">Most clicks</option>
                    <option value="furthest">Furthest step</option>
                    <option value="highest_aed">Highest est. AED</option>
                    <option value="oldest">Oldest first</option>
                  </select>
                )}
              </div>
            </div>

            {/* Outcome Quick Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {(
                  [
                    { id: 'all', label: 'All', count: counts.all },
                    { id: 'browsing', label: 'Live now', count: counts.browsing },
                    { id: 'dropped_off', label: 'Dropped off', count: counts.dropped_off },
                    {
                      id: 'checked_deductions',
                      label: 'Checked deductions',
                      count: counts.checked_deductions,
                    },
                    { id: 'offer_viewed', label: 'Offer viewed', count: counts.offer_viewed },
                    { id: 'completed', label: 'Completed', count: counts.completed },
                  ] as const
                ).map((pill) => {
                  const active = outcomeFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => {
                        setOutcomeFilter(pill.id);
                        resetPage();
                      }}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#111827] bg-[#111827] text-white'
                          : 'border-[#E4E7EC] bg-[#F8F9FA] text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      <span>{pill.label}</span>
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          active ? 'text-[#D1D5DB]' : 'text-[#6B7280]'
                        }`}
                      >
                        {pill.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-xs">
                {customerFilterUserId && (
                  <button
                    type="button"
                    onClick={onClearCustomerFilter}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#BAE0F5] bg-[#EFF7FC] px-2 py-0.5 text-[11px] font-medium text-[#0B6499]"
                  >
                    <span>Seller: {customerFilterLabel || customerFilterUserId}</span>
                    <X className="h-3 w-3" />
                  </button>
                )}
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#0B6499] hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset filters
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bulk Triage Bar (Sessions view) */}
        {viewMode === 'sessions' && activeSelectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#BAE0F5] bg-[#EFF7FC] px-4 py-2.5">
            <span className="font-mono text-xs font-medium text-[#111827]">
              {activeSelectedIds.length} selected on this page
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Bulk triage target"
                value={bulkTriageTarget}
                onChange={(e) => setBulkTriageTarget(e.target.value as SellerLeadFollowUpStatus)}
                className="h-8 rounded-lg border border-[#E4E7EC] bg-white px-2 text-xs font-medium"
              >
                <option value="reviewed">Mark Reviewed</option>
                <option value="contacted">Mark Contacted</option>
                <option value="ignored">Mark Ignored</option>
                <option value="new">Mark New</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  onBulkUpdateTriage(activeSelectedIds, bulkTriageTarget);
                  setSelectedIds([]);
                }}
                className="h-8 cursor-pointer rounded-lg bg-[#111827] px-3 text-xs font-medium text-white hover:bg-[#0E74B0]"
              >
                Apply
              </button>
              {!confirmBulkDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(true)}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] px-3 text-xs font-medium text-[#B91C1C]"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onBulkDelete(activeSelectedIds);
                      setSelectedIds([]);
                      setConfirmBulkDelete(false);
                    }}
                    className="h-8 cursor-pointer rounded-lg bg-[#DC2626] px-3 text-xs font-medium text-white"
                  >
                    Confirm ({activeSelectedIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmBulkDelete(false)}
                    className="h-8 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-2 text-xs"
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Empty State (No data at all) */}
        {sessions.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF7FC] text-[#0E74B0]">
              <MousePointerClick className="h-6 w-6" strokeWidth={1.5} />
            </span>
            <p className="mt-4 font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              No seller clicks recorded yet
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#6B7280]">
              As soon as a seller clicks a brand, phone model, storage size, or condition deduction on the sell page — even if they leave without finishing — it appears here automatically.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onSeedDemo}
                className="btn-press h-9 cursor-pointer rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white hover:bg-[#0B5E90]"
              >
                Load sample activity
              </button>
              <a
                href="/sell"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-4 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
              >
                <span>Open sell flow</span>
                <ExternalLink className="h-3.5 w-3.5 text-[#6B7280]" />
              </a>
            </div>
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-[#111827]">No matching seller activity</p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Try adjusting your search query, date range, or dropdown filters.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset filters
              </button>
            )}
          </div>
        ) : viewMode === 'sessions' ? (
          /* ================= VIEW 1: SESSIONS ================= */
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[11px] font-medium text-[#6B7280]">
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={toggleSelectAllPage}
                        aria-label="Select all sessions on page"
                        className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                      />
                    </th>
                    <th className="px-3 py-3">Seller &amp; Time</th>
                    <th className="px-3 py-3">Clicked Phone Path</th>
                    <th className="px-3 py-3">Conditions &amp; Deductions Checked</th>
                    <th className="px-3 py-3">Progress &amp; Outcome</th>
                    <th className="px-3 py-3">Triage</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {pagedSessions.map((s) => {
                    const outcome = deriveSessionOutcome(s, nowMs);
                    const pill = OUTCOME_PILLS[outcome];
                    const img = s.modelId ? getModelImage(s.modelId) : null;
                    const checked = activeSelectedIds.includes(s.id);
                    const waUrl = s.userPhoneE164
                      ? buildWhatsAppUrl(
                          s.userPhoneE164,
                          s.modelName
                            ? `Hello ${s.userName}, noticed you checked ${s.brandName ? `${s.brandName} ` : ''}${s.modelName}${s.storage ? ` (${s.storage})` : ''} on arsouq. Need help getting your final offer?`
                            : `Hello ${s.userName}, reaching out from arsouq regarding your phone inquiry.`
                        )
                      : '#';

                    return (
                      <tr
                        key={s.id}
                        onClick={() => onInspectSession(s)}
                        className={`cursor-pointer transition-colors ${
                          checked ? 'bg-[#EFF7FC]' : 'hover:bg-[#F8F9FA]'
                        }`}
                      >
                        <td
                          className="px-4 py-3 align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRow(s.id)}
                            aria-label={`Select session ${s.id}`}
                            className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                          />
                        </td>

                        <td
                          className="px-3 py-3 align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-start gap-2.5">
                            <span
                              aria-hidden="true"
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                                outcome === 'browsing'
                                  ? 'bg-[#E6F7F0] text-[#047857]'
                                  : 'bg-[#EFF7FC] text-[#0B6499]'
                              }`}
                            >
                              {getInitials(s.userName)}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onInspectSession(s)}
                                  className="cursor-pointer truncate font-semibold text-[#111827] hover:text-[#0B6499]"
                                >
                                  {s.userName}
                                </button>
                                {s.isDemo && (
                                  <span className="rounded bg-[#F1F3F5] px-1 py-0.5 text-[9px] font-medium text-[#6B7280]">
                                    Sample
                                  </span>
                                )}
                              </div>
                              {s.userPhoneE164 && (
                                <div className="mt-1 flex flex-wrap items-center gap-1">
                                  <span className="font-mono text-[11px] text-[#4B5563]">
                                    {formatUaeMobile(s.userPhoneE164)}
                                  </span>
                                  <a
                                    href={`tel:${s.userPhoneE164}`}
                                    title="Call seller"
                                    className="inline-flex h-5 w-5 items-center justify-center rounded border border-[#E4E7EC] bg-white text-[#111827] hover:border-[#0E74B0]"
                                  >
                                    <Phone className="h-2.5 w-2.5" />
                                  </a>
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="WhatsApp seller"
                                    className="inline-flex h-5 w-5 items-center justify-center rounded border border-[#BCE3D4] bg-[#F2FBF7] text-[#047857]"
                                  >
                                    <MessageCircle className="h-2.5 w-2.5" />
                                  </a>
                                </div>
                              )}
                              <p className="mt-1 text-[11px] text-[#6B7280] tabular-nums">
                                {outcome === 'browsing' ? (
                                  <span className="font-medium text-[#047857]">
                                    Active · {formatRelative(s.lastEventAtIso, nowMs)}
                                  </span>
                                ) : (
                                  formatRelative(s.lastEventAtIso, nowMs)
                                )}
                                {s.userArea ? ` · ${s.userArea}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3 align-top">
                          <div className="flex items-start gap-2.5">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-0.5">
                              {img ? (
                                <img
                                  src={img}
                                  alt={s.modelName ?? 'Phone'}
                                  className="h-full w-full object-contain"
                                />
                              ) : (
                                <Smartphone className="h-4 w-4 text-[#9CA3AF]" strokeWidth={1.5} />
                              )}
                            </div>
                            <div className="max-w-[260px] min-w-0">
                              <p className="truncate font-medium text-[#111827]">
                                {s.brandName && s.modelName
                                  ? `${s.brandName} → ${s.modelName}`
                                  : s.modelName || s.brandName || 'Browsing sell flow'}
                              </p>
                              <div className="mt-1 flex flex-wrap gap-1 text-[10px]">
                                {s.storage && (
                                  <span className="rounded border border-[#E4E7EC] bg-[#F8F9FA] px-1.5 py-0.5 font-mono font-medium text-[#111827]">
                                    {s.storage}
                                  </span>
                                )}
                                {s.colorName && (
                                  <span className="rounded border border-[#E4E7EC] bg-white px-1.5 py-0.5 text-[#4B5563]">
                                    {s.colorName}
                                  </span>
                                )}
                                {s.phoneTypeName && (
                                  <span className="rounded border border-[#E4E7EC] bg-white px-1.5 py-0.5 text-[#4B5563]">
                                    {s.phoneTypeName}
                                  </span>
                                )}
                                {s.phoneStyleName && (
                                  <span className="rounded border border-[#E4E7EC] bg-white px-1.5 py-0.5 text-[#4B5563]">
                                    {s.phoneStyleName}
                                  </span>
                                )}
                                {s.modelsExplored.length > 1 && (
                                  <span className="rounded border border-[#BAE0F5] bg-[#EFF7FC] px-1.5 py-0.5 font-mono font-medium text-[#0B6499]">
                                    +{s.modelsExplored.length - 1} phone
                                    {s.modelsExplored.length - 1 === 1 ? '' : 's'}
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 line-clamp-1 text-[11px] text-[#6B7280]">
                                {buildSessionNarrative(s, nowMs)}
                              </p>
                              {s.inspectionRemarks && (
                                <p
                                  title={s.inspectionRemarks}
                                  className="mt-1 inline-flex max-w-full items-start gap-1 rounded-md border border-[#F3D9B1] bg-[#FEF9F2] px-2 py-0.5 text-[10.5px] leading-snug text-[#92400E]"
                                >
                                  <MessageSquareText className="mt-0.5 h-3 w-3 shrink-0" />
                                  <span className="line-clamp-2">{s.inspectionRemarks}</span>
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3 align-top">
                          {s.conditionsChecked.length === 0 ? (
                            <span className="text-[11px] text-[#9CA3AF]">Not reached yet</span>
                          ) : (
                            <div className="flex max-w-[240px] flex-wrap gap-1">
                              {s.conditionsChecked.map((c) => {
                                const tierMeta = getConditionTierMeta(c.conditionId);
                                return (
                                  <span
                                    key={c.conditionId}
                                    className="inline-flex items-center gap-1 rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 text-[10px] font-medium text-[#111827] whitespace-nowrap"
                                  >
                                    <span
                                      style={{
                                        backgroundColor: tierMeta?.indicatorHex ?? '#6B7280',
                                      }}
                                      className="h-1.5 w-1.5 rounded-full"
                                    />
                                    <span>{c.conditionTitle}</span>
                                    <span
                                      className={`font-mono font-semibold ${
                                        c.deductionAed === null
                                          ? 'text-[#0B6499]'
                                          : c.deductionAed === 0
                                            ? 'text-[#047857]'
                                            : 'text-[#B45309]'
                                      }`}
                                    >
                                      {formatDeductionShort(c.deductionAed)}
                                    </span>
                                    {c.action === 'confirmed' && (
                                      <span className="text-[#047857]" title="Confirmed">
                                        ✓
                                      </span>
                                    )}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-3 align-top">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${pill.className}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${pill.dotClass}`} />
                              <span>
                                {outcome === 'dropped_off'
                                  ? `Dropped at ${getStepShortLabel(s.lastStep)}`
                                  : pill.label}
                              </span>
                            </span>
                            <div className="flex items-center gap-2">
                              <MiniStepStrip session={s} outcome={outcome} />
                              <span className="font-mono text-[10px] text-[#6B7280] tabular-nums">
                                {s.totalClicks} click{s.totalClicks === 1 ? '' : 's'}
                              </span>
                            </div>
                            {typeof s.estimatedOfferAed === 'number' && s.estimatedOfferAed > 0 && (
                              <span className="font-mono text-[11px] font-semibold text-[#111827] tabular-nums">
                                Est. {formatAed(s.estimatedOfferAed)}
                              </span>
                            )}
                          </div>
                        </td>

                        <td
                          className="px-3 py-3 align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <select
                            aria-label={`Triage status for ${s.userName}`}
                            value={s.followUpStatus}
                            onChange={(e) =>
                              onUpdateTriage(s.id, {
                                followUpStatus: e.target.value as SellerLeadFollowUpStatus,
                              })
                            }
                            className="h-8 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-2 text-xs font-medium text-[#111827]"
                          >
                            <option value="new">New</option>
                            <option value="reviewed">Reviewed</option>
                            <option value="contacted">Contacted</option>
                            <option value="ignored">Ignored</option>
                          </select>
                        </td>

                        <td
                          className="px-4 py-3 text-right align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => onInspectSession(s)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                          >
                            <Eye className="h-3.5 w-3.5" /> Inspect
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="divide-y divide-[#E4E7EC] md:hidden">
              {pagedSessions.map((s) => {
                const outcome = deriveSessionOutcome(s, nowMs);
                const pill = OUTCOME_PILLS[outcome];
                return (
                  <div
                    key={s.id}
                    onClick={() => onInspectSession(s)}
                    className="cursor-pointer space-y-2 p-4 hover:bg-[#F8F9FA]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#111827]">{s.userName}</p>
                        <p className="font-mono text-[11px] text-[#6B7280]">
                          {s.userPhoneE164 ? formatUaeMobile(s.userPhoneE164) : ''} ·{' '}
                          {formatRelative(s.lastEventAtIso, nowMs)}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium ${pill.className}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${pill.dotClass}`} />
                        <span>
                          {outcome === 'dropped_off'
                            ? `Dropped (${getStepShortLabel(s.lastStep)})`
                            : pill.label}
                        </span>
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[#111827]">
                      {s.brandName && s.modelName
                        ? `${s.brandName} → ${s.modelName}`
                        : s.modelName || s.brandName || 'Browsing sell flow'}
                      {s.storage ? ` · ${s.storage}` : ''}
                    </p>
                    {s.conditionsChecked.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {s.conditionsChecked.map((c) => (
                          <span
                            key={c.conditionId}
                            className="rounded border border-[#E4E7EC] bg-[#F8F9FA] px-1.5 py-0.5 text-[10px] font-medium text-[#111827]"
                          >
                            {c.conditionTitle}:{' '}
                            <span className="font-mono font-semibold text-[#B45309]">
                              {formatDeductionShort(c.deductionAed)}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                    {s.inspectionRemarks && (
                      <div
                        title={s.inspectionRemarks}
                        className="flex items-start gap-1.5 rounded-md border border-[#F3D9B1] bg-[#FEF9F2] px-2 py-1 text-[11px] leading-snug text-[#92400E]"
                      >
                        <MessageSquareText className="mt-0.5 h-3 w-3 shrink-0" />
                        <span className="line-clamp-2">{s.inspectionRemarks}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                      <span>{s.totalClicks} clicks</span>
                      <span className="font-medium text-[#0B6499]">Inspect →</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {renderPagination()}
          </>
        ) : viewMode === 'by_seller' ? (
          /* ================= VIEW 2: BY SELLER ================= */
          <>
            <div className="divide-y divide-[#E4E7EC]">
              {pagedSellers.map((person) => {
                const isExpanded = expandedUserIds.includes(person.userId);
                const waUrl = person.userPhoneE164
                  ? buildWhatsAppUrl(
                      person.userPhoneE164,
                      `Hello ${person.userName}, noticed you checked ${person.modelsExplored[0] ?? 'phones'} on arsouq. Happy to help with a quick quote.`
                    )
                  : '#';

                return (
                  <div key={person.userId} className="bg-white">
                    <div className="flex flex-col gap-3 p-4 hover:bg-[#F8F9FA] lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          aria-hidden="true"
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                            person.liveCount > 0
                              ? 'bg-[#E6F7F0] text-[#047857]'
                              : 'bg-[#EFF7FC] text-[#0B6499]'
                          }`}
                        >
                          {getInitials(person.userName)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[#111827]">
                              {person.userName}
                            </span>
                            <span className="rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 font-mono text-[10px] font-medium text-[#4B5563]">
                              {person.sessionCount} visit{person.sessionCount === 1 ? '' : 's'} ·{' '}
                              {person.totalClicks} clicks
                            </span>
                            {person.liveCount > 0 && (
                              <span className="rounded-md border border-[#BCE3D4] bg-[#F2FBF7] px-2 py-0.5 text-[10px] font-medium text-[#047857]">
                                Live now
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#6B7280]">
                            <span className="font-mono">
                              {person.userPhoneE164 ? formatUaeMobile(person.userPhoneE164) : '—'}
                            </span>
                            {person.userArea && <span>· {person.userArea}</span>}
                            <span>· Last seen {formatRelative(person.lastEventAtIso, nowMs)}</span>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
                            {person.modelsExplored.slice(0, 4).map((m) => (
                              <span
                                key={m}
                                className="rounded border border-[#BAE0F5] bg-[#EFF7FC] px-2 py-0.5 font-medium text-[#0B6499]"
                              >
                                {m}
                              </span>
                            ))}
                            {person.modelsExplored.length > 4 && (
                              <span className="rounded border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 text-[#6B7280]">
                                +{person.modelsExplored.length - 4} more
                              </span>
                            )}
                            {person.conditionsChecked.map((c) => (
                              <span
                                key={c.conditionId}
                                className="rounded border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 font-medium text-[#111827]"
                              >
                                {c.conditionTitle} ({formatDeductionShort(c.deductionAed)})
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                        <div className="mr-2 flex items-center gap-1.5 text-[11px]">
                          {person.droppedCount > 0 && (
                            <span className="rounded bg-[#FEF9F2] px-2 py-0.5 font-medium text-[#B45309]">
                              {person.droppedCount} dropped
                            </span>
                          )}
                          {person.completedCount > 0 && (
                            <span className="rounded bg-[#F2FBF7] px-2 py-0.5 font-medium text-[#047857]">
                              {person.completedCount} sold
                            </span>
                          )}
                        </div>
                        {person.userPhoneE164 && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#BCE3D4] bg-[#F2FBF7] px-2.5 text-xs font-medium text-[#047857]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleExpandedUser(person.userId)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                        >
                          <span>{isExpanded ? 'Hide visits' : 'Show visits'}</span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-[#E4E7EC] bg-[#F8F9FA] px-4 py-3 sm:px-6">
                        <div className="space-y-2">
                          {person.sessions.map((s) => {
                            const out = deriveSessionOutcome(s, nowMs);
                            const p = OUTCOME_PILLS[out];
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => onInspectSession(s)}
                                className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-left text-xs hover:border-[#0E74B0]"
                              >
                                <div className="min-w-0">
                                  <span className="font-medium text-[#111827]">
                                    {s.modelName || s.brandName || 'Browsing sell flow'}
                                    {s.storage ? ` (${s.storage})` : ''}
                                  </span>
                                  <p className="mt-0.5 text-[11px] text-[#6B7280]">
                                    {buildSessionNarrative(s, nowMs)}
                                  </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium ${p.className}`}
                                  >
                                    <span className={`h-1.5 w-1.5 rounded-full ${p.dotClass}`} />
                                    {out === 'dropped_off'
                                      ? `Dropped (${getStepShortLabel(s.lastStep)})`
                                      : p.label}
                                  </span>
                                  <span className="font-mono text-[10px] text-[#6B7280]">
                                    {formatRelative(s.lastEventAtIso, nowMs)}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {renderPagination()}
          </>
        ) : viewMode === 'click_feed' ? (
          /* ================= VIEW 3: LIVE CLICK FEED ================= */
          <>
            <div className="flex gap-1.5 overflow-x-auto border-b border-[#E4E7EC] bg-[#F8F9FA] px-4 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {FEED_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setFeedCategory(cat.id);
                    resetPage();
                  }}
                  className={`shrink-0 cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    feedCategory === cat.id
                      ? 'border-[#0E74B0] bg-[#EFF7FC] text-[#0B6499]'
                      : 'border-[#E4E7EC] bg-white text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {pagedEvents.length === 0 ? (
              <p className="px-6 py-10 text-center text-xs text-[#6B7280]">
                No click events in this category.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[11px] font-medium text-[#6B7280]">
                      <th className="px-4 py-3">Time</th>
                      <th className="px-3 py-3">Seller</th>
                      <th className="px-3 py-3">Step</th>
                      <th className="px-3 py-3">Click Action</th>
                      <th className="px-3 py-3">Device Context</th>
                      <th className="px-3 py-3 text-right">Deduction / Est.</th>
                      <th className="px-4 py-3 text-right">Session</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {pagedEvents.map(({ session, event }) => (
                      <tr key={event.id} className="hover:bg-[#F8F9FA]">
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <p className="font-mono font-medium text-[#111827] tabular-nums">
                            {formatTimeWithSeconds(event.atIso)}
                          </p>
                          <p className="text-[10px] text-[#6B7280]">
                            {formatDateShort(event.atIso)}
                          </p>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-[#111827]">{session.userName}</p>
                          <p className="font-mono text-[10px] text-[#6B7280]">
                            {session.userPhoneE164 ? formatUaeMobile(session.userPhoneE164) : ''}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="rounded bg-[#F1F3F5] px-2 py-0.5 font-mono text-[10px] font-medium text-[#4B5563]">
                            {event.step} · {getStepShortLabel(event.step)}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-medium text-[#111827]">{event.label}</td>
                        <td className="px-3 py-2.5 text-[11px] text-[#6B7280]">
                          {[event.brandName, event.modelName, event.storage]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap font-mono tabular-nums">
                          {event.deductionAed !== undefined && (
                            <span
                              className={`mr-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                event.deductionAed === null
                                  ? 'bg-[#EFF7FC] text-[#0B6499]'
                                  : event.deductionAed === 0
                                    ? 'bg-[#E6F7F0] text-[#047857]'
                                    : 'bg-[#FEF9F2] text-[#B45309]'
                              }`}
                            >
                              {formatDeductionShort(event.deductionAed)}
                            </span>
                          )}
                          {typeof event.estimatedPriceAed === 'number' &&
                            event.estimatedPriceAed > 0 && (
                              <span className="text-[11px] text-[#111827]">
                                {formatAed(event.estimatedPriceAed)}
                              </span>
                            )}
                          {event.deductionAed === undefined &&
                            !(
                              typeof event.estimatedPriceAed === 'number' &&
                              event.estimatedPriceAed > 0
                            ) && <span className="text-[#9CA3AF]">—</span>}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onInspectSession(session)}
                            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[#E4E7EC] bg-white px-2 text-[11px] font-medium text-[#111827] hover:border-[#0E74B0]"
                          >
                            <Eye className="h-3 w-3" /> Open
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {renderPagination()}
          </>
        ) : (
          /* ================= VIEW 4: FUNNEL & INSIGHTS ================= */
          <div className="space-y-6 p-5">
            {/* 6-Step Conversion & Drop-Off Funnel */}
            <div className="rounded-xl border border-[#E4E7EC] bg-[#F8F9FA] p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                    6-step conversion &amp; drop-off funnel
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    Spot the exact step where sellers stop so you can adjust pricing or follow up quickly.
                  </p>
                </div>
                <span className="font-mono text-xs font-medium text-[#0B6499] tabular-nums">
                  {analytics.conversionPct}% reached Offer / Sold
                </span>
              </div>

              <div className="space-y-2.5">
                {analytics.funnel.map((row) => (
                  <div key={row.step} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-12">
                    <div className="flex items-center justify-between text-xs sm:col-span-3">
                      <span className="font-medium text-[#111827]">{row.label}</span>
                    </div>
                    <div className="sm:col-span-6">
                      <div className="h-5 w-full overflow-hidden rounded-md bg-white border border-[#E4E7EC]">
                        <div
                          style={{ width: `${Math.max(row.count > 0 ? 4 : 0, row.pctOfTotal)}%` }}
                          className={`h-full rounded-r-md transition-all ${
                            row.step === 7 ? 'bg-[#047857]' : 'bg-[#0E74B0]'
                          }`}
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs sm:col-span-3 sm:justify-end">
                      <span className="font-mono font-semibold text-[#111827] tabular-nums">
                        {row.count} ({row.pctOfTotal}%)
                      </span>
                      {row.dropOffFromPrev > 0 && (
                        <span className="rounded bg-[#FEF9F2] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#B45309] tabular-nums">
                          -{row.dropOffFromPrev} left
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 2-Column Insights Grid */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Top Brands */}
              <div className="rounded-xl border border-[#E4E7EC] bg-white p-4">
                <h3 className="text-xs font-semibold text-[#111827]">
                  Most clicked brands <span className="font-normal text-[#6B7280]">(click to filter)</span>
                </h3>
                <div className="mt-3 space-y-2">
                  {analytics.topBrands.length === 0 ? (
                    <p className="text-xs text-[#9CA3AF]">No brand clicks yet.</p>
                  ) : (
                    analytics.topBrands.map((b) => {
                      const pct =
                        analytics.totalSessions > 0
                          ? Math.round((b.sessions / analytics.totalSessions) * 100)
                          : 0;
                      return (
                        <button
                          key={b.name}
                          type="button"
                          onClick={() => {
                            setBrandFilter(b.name);
                            setModelFilter('all');
                            setViewMode('sessions');
                            resetPage();
                          }}
                          className="w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-left transition-colors hover:border-[#0E74B0] hover:bg-[#EFF7FC]/50"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[#111827]">{b.name}</span>
                            <span className="font-mono text-[11px] text-[#4B5563] tabular-nums">
                              {b.sessions} visit{b.sessions === 1 ? '' : 's'} ·{' '}
                              <span className="text-[#B45309]">{b.dropOffPct}% dropped</span>
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white">
                            <div
                              style={{ width: `${Math.max(4, pct)}%` }}
                              className="h-full rounded-full bg-[#0E74B0]"
                            />
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Top Models */}
              <div className="rounded-xl border border-[#E4E7EC] bg-white p-4">
                <h3 className="text-xs font-semibold text-[#111827]">
                  Most clicked models <span className="font-normal text-[#6B7280]">(click to filter)</span>
                </h3>
                <div className="mt-3 space-y-2">
                  {analytics.topModels.length === 0 ? (
                    <p className="text-xs text-[#9CA3AF]">No model clicks yet.</p>
                  ) : (
                    analytics.topModels.map((m) => {
                      const img = m.modelId ? getModelImage(m.modelId) : null;
                      return (
                        <button
                          key={m.name}
                          type="button"
                          onClick={() => {
                            setModelFilter(m.name);
                            setViewMode('sessions');
                            resetPage();
                          }}
                          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-left transition-colors hover:border-[#0E74B0] hover:bg-[#EFF7FC]/50"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            {img ? (
                              <img
                                src={img}
                                alt={m.name}
                                className="h-7 w-7 shrink-0 rounded border border-[#E4E7EC] bg-white object-contain p-0.5"
                              />
                            ) : (
                              <Smartphone className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
                            )}
                            <span className="truncate text-xs font-medium text-[#111827]">
                              {m.name}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-[#4B5563] tabular-nums">
                            {m.sessions} ·{' '}
                            <span className="text-[#B45309]">{m.dropOffPct}% dropped</span>
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Conditions & Deductions Checked */}
              <div className="rounded-xl border border-[#E4E7EC] bg-white p-4">
                <h3 className="text-xs font-semibold text-[#111827]">
                  Conditions &amp; deductions inspected{' '}
                  <span className="font-normal text-[#6B7280]">(click to filter)</span>
                </h3>
                <div className="mt-3 space-y-2">
                  {analytics.topConditions.length === 0 ? (
                    <p className="text-xs text-[#9CA3AF]">No conditions checked yet.</p>
                  ) : (
                    analytics.topConditions.map((c) => {
                      const meta = getConditionTierMeta(c.conditionId);
                      return (
                        <button
                          key={c.conditionId}
                          type="button"
                          onClick={() => {
                            setConditionFilter(c.conditionId);
                            setViewMode('sessions');
                            resetPage();
                          }}
                          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-left transition-colors hover:border-[#0E74B0] hover:bg-[#EFF7FC]/50"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              style={{ backgroundColor: meta?.indicatorHex ?? '#6B7280' }}
                              className="h-2.5 w-2.5 rounded-full"
                            />
                            <div>
                              <p className="text-xs font-medium text-[#111827]">{c.title}</p>
                              <p className="text-[10px] text-[#6B7280]">
                                {c.confirmedCount} confirmed ·{' '}
                                {Math.max(0, c.inspectedCount - c.confirmedCount)} viewed only
                              </p>
                            </div>
                          </div>
                          <div className="text-right font-mono text-[11px] tabular-nums">
                            <p className="font-semibold text-[#111827]">
                              {c.inspectedCount} check{c.inspectedCount === 1 ? '' : 's'}
                            </p>
                            <p className="text-[10px] text-[#B45309]">
                              {c.hasAgentReview && c.avgDeductionAed === null
                                ? 'Agent review'
                                : formatDeductionShort(c.avgDeductionAed)}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Top Storage Capacities */}
              <div className="rounded-xl border border-[#E4E7EC] bg-white p-4">
                <h3 className="text-xs font-semibold text-[#111827]">
                  Most clicked storage capacities
                </h3>
                <div className="mt-3 space-y-2">
                  {analytics.topStorages.length === 0 ? (
                    <p className="text-xs text-[#9CA3AF]">No storage clicks yet.</p>
                  ) : (
                    analytics.topStorages.map((st) => {
                      const pct =
                        analytics.totalSessions > 0
                          ? Math.round((st.sessions / analytics.totalSessions) * 100)
                          : 0;
                      return (
                        <div
                          key={st.capacity}
                          className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono font-medium text-[#111827]">
                              {st.capacity}
                            </span>
                            <span className="font-mono text-[11px] text-[#4B5563] tabular-nums">
                              {st.sessions} visit{st.sessions === 1 ? '' : 's'} ({pct}%)
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white">
                            <div
                              style={{ width: `${Math.max(4, pct)}%` }}
                              className="h-full rounded-full bg-[#4338CA]"
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
