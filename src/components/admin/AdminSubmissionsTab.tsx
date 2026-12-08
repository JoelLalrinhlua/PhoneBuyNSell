import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  Plus,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { BRANDS, CONDITION_TIERS, UAE_EMIRATES } from '../../data/catalog';
import {
  formatDateTime,
  getModelImage,
  PICKUP_SLOT_LABELS,
  STATUS_META,
  SUBMISSION_STATUS_ORDER,
} from '../../lib/adminMetadata';
import { formatAed } from '../../lib/valuationEngine';
import { getEffectiveOfferAed } from '../../services/submissionService';
import type {
  PickupSlot,
  SellSubmissionRecord,
  SubmissionStatus,
} from '../../types/buyback';
import {
  ConditionPill,
  OrderSerialStrip,
  PayoutStatusBadge,
  SubmissionStatusBadge,
} from './AdminStatusBadge';

export type SubmissionsQuickFilter =
  | SubmissionStatus
  | 'all'
  | 'unassigned'
  | 'unpaid';

type SortOption = 'newest' | 'oldest' | 'highest_aed' | 'lowest_aed' | 'highest_qty';

interface AdminSubmissionsTabProps {
  submissions: SellSubmissionRecord[];
  quickFilter: SubmissionsQuickFilter;
  onQuickFilterChange: (next: SubmissionsQuickFilter) => void;
  partnerFilterCode: string | null;
  onClearPartnerFilter: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onInspect: (record: SellSubmissionRecord) => void;
  onOpenNewOrder: () => void;
  onBulkStatusUpdate: (refs: string[], status: SubmissionStatus) => void;
  onBulkDelete: (refs: string[]) => void;
  onExportCsv: (records: SellSubmissionRecord[], filenameSuffix?: string) => void;
  onNotify: (message: string) => void;
}

export const AdminSubmissionsTab: React.FC<AdminSubmissionsTabProps> = ({
  submissions,
  quickFilter,
  onQuickFilterChange,
  partnerFilterCode,
  onClearPartnerFilter,
  searchInputRef,
  onInspect,
  onOpenNewOrder,
  onBulkStatusUpdate,
  onBulkDelete,
  onExportCsv,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [conditionFilter, setConditionFilter] = useState<string>('all');
  const [emirateFilter, setEmirateFilter] = useState<string>('all');
  const [slotFilter, setSlotFilter] = useState<PickupSlot | 'all'>('all');
  const [regionFilter, setRegionFilter] = useState<'all' | 'UAE TDRA' | 'International'>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const [selectedRefs, setSelectedRefs] = useState<string[]>([]);
  const [bulkTargetStatus, setBulkTargetStatus] = useState<SubmissionStatus>('inspecting');
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [copiedImei, setCopiedImei] = useState<string | null>(null);

  const counts = useMemo(() => {
    const res = {
      all: submissions.length,
      agent_quote_pending: 0,
      pending_pickup: 0,
      unassigned: 0,
      inspecting: 0,
      unpaid: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const s of submissions) {
      res[s.status] += 1;
      if (s.status === 'pending_pickup' && !(s.assignedCourier ?? '').trim()) {
        res.unassigned += 1;
      }
      if (s.status !== 'cancelled' && (s.payoutStatus ?? 'unpaid') !== 'paid') {
        res.unpaid += 1;
      }
    }
    return res;
  }, [submissions]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matches = submissions.filter((item) => {
      if (partnerFilterCode && item.account.accountCode !== partnerFilterCode) return false;

      if (quickFilter === 'unassigned') {
        if (item.status !== 'pending_pickup' || (item.assignedCourier ?? '').trim() !== '') {
          return false;
        }
      } else if (quickFilter === 'unpaid') {
        if (item.status === 'cancelled' || (item.payoutStatus ?? 'unpaid') === 'paid') {
          return false;
        }
      } else if (quickFilter !== 'all' && item.status !== quickFilter) {
        return false;
      }

      if (brandFilter !== 'all' && item.brandId !== brandFilter) return false;
      if (conditionFilter !== 'all' && item.conditionId !== conditionFilter) return false;
      const loc = item.saleDetails.emirate ?? item.account.tradeLicenseEmirate;
      if (emirateFilter !== 'all' && loc !== emirateFilter) return false;
      if (slotFilter !== 'all' && item.saleDetails.pickupSlot !== slotFilter) return false;
      if (regionFilter !== 'all' && item.saleDetails.deviceSpecRegion !== regionFilter) return false;

      if (q) {
        const haystack = [
          item.referenceCode,
          item.modelName,
          item.brandName,
          item.storage,
          item.colorName,
          item.saleDetails.imeiOrBatchRef,
          item.account.contactPerson,
          item.account.companyName,
          item.account.accountCode,
          item.account.contactPhone,
          loc,
          item.assignedCourier ?? '',
          item.saleDetails.notes ?? '',
          item.internalNotes ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    const sorted = [...matches];
    sorted.sort((a, b) => {
      if (sortBy === 'oldest') {
        return new Date(a.createdAtIso).getTime() - new Date(b.createdAtIso).getTime();
      }
      if (sortBy === 'highest_aed') {
        return getEffectiveOfferAed(b) - getEffectiveOfferAed(a);
      }
      if (sortBy === 'lowest_aed') {
        return getEffectiveOfferAed(a) - getEffectiveOfferAed(b);
      }
      if (sortBy === 'highest_qty') {
        return (b.saleDetails.quantity || 1) - (a.saleDetails.quantity || 1);
      }
      return new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime();
    });

    return sorted;
  }, [
    submissions,
    partnerFilterCode,
    quickFilter,
    searchQuery,
    brandFilter,
    conditionFilter,
    emirateFilter,
    slotFilter,
    regionFilter,
    sortBy,
  ]);

  const summaryStats = useMemo(() => {
    let units = 0;
    let totalAed = 0;
    let unpaidAed = 0;
    for (const r of filteredRecords) {
      units += r.saleDetails.quantity || 1;
      const offer = getEffectiveOfferAed(r);
      totalAed += offer;
      if (r.status !== 'cancelled' && (r.payoutStatus ?? 'unpaid') !== 'paid') {
        unpaidAed += offer;
      }
    }
    return { units, totalAed, unpaidAed };
  }, [filteredRecords]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    quickFilter !== 'all' ||
    Boolean(partnerFilterCode) ||
    brandFilter !== 'all' ||
    conditionFilter !== 'all' ||
    emirateFilter !== 'all' ||
    slotFilter !== 'all' ||
    regionFilter !== 'all' ||
    sortBy !== 'newest';

  const resetFilters = () => {
    setSearchQuery('');
    onQuickFilterChange('all');
    onClearPartnerFilter();
    setBrandFilter('all');
    setConditionFilter('all');
    setEmirateFilter('all');
    setSlotFilter('all');
    setRegionFilter('all');
    setSortBy('newest');
  };

  const visibleRefSet = useMemo(
    () => new Set(filteredRecords.map((r) => r.referenceCode)),
    [filteredRecords]
  );
  const activeSelectedRefs = selectedRefs.filter((ref) => visibleRefSet.has(ref));
  const allVisibleSelected =
    filteredRecords.length > 0 && activeSelectedRefs.length === filteredRecords.length;

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedRefs([]);
    } else {
      setSelectedRefs(filteredRecords.map((r) => r.referenceCode));
    }
  };

  const toggleRowSelect = (ref: string) => {
    setSelectedRefs((prev) =>
      prev.includes(ref) ? prev.filter((item) => item !== ref) : [...prev, ref]
    );
  };

  const copyImei = async (e: React.MouseEvent, imei: string) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(imei);
      setCopiedImei(imei);
      onNotify(`IMEI ${imei} copied`);
      window.setTimeout(() => setCopiedImei(null), 1500);
    } catch {
      onNotify(`IMEI: ${imei}`);
    }
  };

  const quickTabs: { id: SubmissionsQuickFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'agent_quote_pending', label: 'Needs quote', count: counts.agent_quote_pending },
    { id: 'pending_pickup', label: 'Pending pickup', count: counts.pending_pickup },
    { id: 'unassigned', label: 'Unassigned courier', count: counts.unassigned },
    { id: 'inspecting', label: 'In QC', count: counts.inspecting },
    { id: 'unpaid', label: 'Unpaid', count: counts.unpaid },
    { id: 'completed', label: 'Completed', count: counts.completed },
    { id: 'cancelled', label: 'Cancelled', count: counts.cancelled },
  ];

  return (
    <div className="space-y-4">
      {/* Search, Actions & Quick Filter Bar */}
      <div className="no-print space-y-3 rounded-xl border border-[#E4E7EC] bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <label htmlFor="admin-submissions-search" className="sr-only">
              Search submissions
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
              strokeWidth={1.5}
            />
            <input
              ref={searchInputRef}
              id="admin-submissions-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search reference, model, IMEI, partner, or emirate"
              className="h-9 w-full rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] pr-9 pl-9 text-sm text-[#111827] placeholder:text-[#6B7280] focus:border-[#0E74B0] focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#6B7280] hover:bg-[#E4E7EC]"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className={`btn-press inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors duration-150 ${
                showFilters
                  ? 'border-[#0E74B0] bg-[#EFF7FC] text-[#0B6499]'
                  : 'border-[#E4E7EC] bg-white text-[#111827] hover:bg-[#F4F6F8]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" strokeWidth={1.5} />
              <span>Filters</span>
            </button>

            <button
              type="button"
              onClick={() => onExportCsv(filteredRecords, 'filtered')}
              disabled={filteredRecords.length === 0}
              className="btn-press inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="btn-press inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
            >
              <Printer className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={onOpenNewOrder}
              className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E74B0] px-3 text-xs font-medium text-white hover:bg-[#0B5E90]"
            >
              <Plus className="h-4 w-4" strokeWidth={1.5} />
              <span>Log order</span>
            </button>
          </div>
        </div>

        {/* Quick Filter Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {quickTabs.map((tab) => {
            const active = quickFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onQuickFilterChange(tab.id)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                  active
                    ? 'border-[#111827] bg-[#111827] text-white'
                    : 'border-[#E4E7EC] bg-[#F8F9FA] text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-[#D1D5DB]' : 'text-[#6B7280]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Collapsible Secondary Filters */}
        {showFilters && (
          <div className="grid grid-cols-2 gap-2 border-t border-[#E4E7EC] pt-3 sm:grid-cols-3 lg:grid-cols-6">
            <select
              aria-label="Filter by brand"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827] focus:border-[#0E74B0] focus:outline-none"
            >
              <option value="all">All brands</option>
              {BRANDS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
              <option value="other">Other / Unlisted</option>
            </select>

            <select
              aria-label="Filter by condition"
              value={conditionFilter}
              onChange={(e) => setConditionFilter(e.target.value)}
              className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827] focus:border-[#0E74B0] focus:outline-none"
            >
              <option value="all">All conditions</option>
              {CONDITION_TIERS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
              <option value="others-agent">Agent quote</option>
            </select>

            <select
              aria-label="Filter by emirate"
              value={emirateFilter}
              onChange={(e) => setEmirateFilter(e.target.value)}
              className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827] focus:border-[#0E74B0] focus:outline-none"
            >
              <option value="all">All emirates</option>
              {UAE_EMIRATES.map((em) => (
                <option key={em} value={em}>
                  {em}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by pickup slot"
              value={slotFilter}
              onChange={(e) => setSlotFilter(e.target.value as PickupSlot | 'all')}
              className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827] focus:border-[#0E74B0] focus:outline-none"
            >
              <option value="all">All slots</option>
              <option value="today-evening">Today · 6–9 PM</option>
              <option value="tomorrow-morning">Tomorrow · 10–1 PM</option>
              <option value="tomorrow-evening">Tomorrow · 5–9 PM</option>
            </select>

            <select
              aria-label="Filter by device region"
              value={regionFilter}
              onChange={(e) =>
                setRegionFilter(e.target.value as 'all' | 'UAE TDRA' | 'International')
              }
              className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827] focus:border-[#0E74B0] focus:outline-none"
            >
              <option value="all">All regions</option>
              <option value="UAE TDRA">UAE TDRA</option>
              <option value="International">International</option>
            </select>

            <select
              aria-label="Sort orders"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827] focus:border-[#0E74B0] focus:outline-none"
            >
              <option value="newest">Sort: Newest</option>
              <option value="oldest">Sort: Oldest</option>
              <option value="highest_aed">Sort: Highest AED</option>
              <option value="lowest_aed">Sort: Lowest AED</option>
              <option value="highest_qty">Sort: Highest qty</option>
            </select>
          </div>
        )}

        {/* Live Summary Strip & Partner Chip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7EC] pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 font-mono text-[#4B5563] tabular-nums">
            <span>
              {filteredRecords.length} order{filteredRecords.length === 1 ? '' : 's'} ·{' '}
              {summaryStats.units} unit{summaryStats.units === 1 ? '' : 's'}
            </span>
            <span>·</span>
            <span className="text-[#111827]">{formatAed(summaryStats.totalAed)} total</span>
            {summaryStats.unpaidAed > 0 && (
              <>
                <span>·</span>
                <span className="text-[#B45309]">{formatAed(summaryStats.unpaidAed)} unpaid</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            {partnerFilterCode && (
              <button
                type="button"
                onClick={onClearPartnerFilter}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#BAE0F5] bg-[#EFF7FC] px-2 py-0.5 font-mono text-[11px] font-medium text-[#0B6499]"
              >
                <span>Partner: {partnerFilterCode}</span>
                <X className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#0B6499] hover:underline"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {activeSelectedRefs.length > 0 && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#BAE0F5] bg-[#EFF7FC] px-4 py-3">
          <span className="font-mono text-xs font-medium text-[#111827] tabular-nums">
            {activeSelectedRefs.length} order{activeSelectedRefs.length === 1 ? '' : 's'} selected
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk status target"
              value={bulkTargetStatus}
              onChange={(e) => setBulkTargetStatus(e.target.value as SubmissionStatus)}
              className="h-8 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs font-medium text-[#111827]"
            >
              {SUBMISSION_STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {STATUS_META[s].label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                onBulkStatusUpdate(activeSelectedRefs, bulkTargetStatus);
                setSelectedRefs([]);
              }}
              className="btn-press h-8 cursor-pointer rounded-lg bg-[#111827] px-3 text-xs font-medium text-white hover:bg-[#0E74B0]"
            >
              Apply status
            </button>

            <button
              type="button"
              onClick={() => {
                const chosen = filteredRecords.filter((r) =>
                  activeSelectedRefs.includes(r.referenceCode)
                );
                onExportCsv(chosen, 'selected');
              }}
              className="btn-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827]"
            >
              <Download className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
              <span>Export</span>
            </button>

            {!confirmBulkDelete ? (
              <button
                type="button"
                onClick={() => setConfirmBulkDelete(true)}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] px-3 text-xs font-medium text-[#B91C1C]"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                <span>Delete</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onBulkDelete(activeSelectedRefs);
                    setSelectedRefs([]);
                    setConfirmBulkDelete(false);
                  }}
                  className="h-8 cursor-pointer rounded-lg bg-[#B91C1C] px-3 text-xs font-medium text-white"
                >
                  Confirm delete ({activeSelectedRefs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(false)}
                  className="h-8 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#4B5563]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Empty Results */}
      {filteredRecords.length === 0 ? (
        <div className="rounded-xl border border-[#E4E7EC] bg-white p-10 text-center">
          <p className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
            No submissions match these filters
          </p>
          <p className="mt-1 text-xs font-normal text-[#6B7280]">
            Clear search terms or switch the status filter
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="btn-press mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={1.5} />
              <span>Reset filters</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Data Table */}
          <div className="hidden overflow-hidden rounded-xl border border-[#E4E7EC] bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-xs font-medium text-[#6B7280]">
                    <th className="no-print w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label="Select all visible orders"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAll}
                        className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                      />
                    </th>
                    <th className="px-4 py-3">Consignment</th>
                    <th className="px-4 py-3">Device &amp; specs</th>
                    <th className="px-4 py-3">Condition</th>
                    <th className="px-4 py-3">IMEI / batch</th>
                    <th className="px-4 py-3">Partner &amp; pickup</th>
                    <th className="px-4 py-3 text-right">Payout</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="no-print px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC] text-xs">
                  {filteredRecords.map((item) => {
                    const img = getModelImage(item.modelId);
                    const effAed = getEffectiveOfferAed(item);
                    const loc = item.saleDetails.emirate ?? item.account.tradeLicenseEmirate;
                    const slotShort = PICKUP_SLOT_LABELS[item.saleDetails.pickupSlot]?.short ?? '';
                    const isChecked = activeSelectedRefs.includes(item.referenceCode);

                    return (
                      <tr
                        key={item.referenceCode}
                        tabIndex={0}
                        onClick={() => onInspect(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onInspect(item);
                          }
                        }}
                        className={`cursor-pointer transition-colors duration-150 focus-visible:bg-[#EFF7FC] focus-visible:outline-none ${
                          isChecked ? 'bg-[#EFF7FC]' : 'hover:bg-[#F8F9FA]'
                        }`}
                      >
                        <td
                          className="no-print px-4 py-3 align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Select ${item.referenceCode}`}
                            checked={isChecked}
                            onChange={() => toggleRowSelect(item.referenceCode)}
                            className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                          />
                        </td>

                        <td className="px-4 py-3 align-top">
                          <OrderSerialStrip record={item} />
                          <p className="mt-1 text-[11px] text-[#6B7280]">
                            {formatDateTime(item.createdAtIso)}
                            {item.isDemo ? ' · Sample' : ''}
                          </p>
                        </td>

                        <td className="px-4 py-3 align-top">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-1">
                              {img ? (
                                <img
                                  src={img}
                                  alt={item.modelName}
                                  width={36}
                                  height={36}
                                  className="h-full w-full object-contain"
                                />
                              ) : (
                                <span className="font-mono text-[11px] font-medium text-[#6B7280]">
                                  {item.brandName.slice(0, 2)}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-[#111827]">
                                {item.brandName} · {item.modelName}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#6B7280]">
                                {item.storage} · {item.colorName} ·{' '}
                                <span className="font-mono text-[#111827] tabular-nums">
                                  Qty {item.saleDetails.quantity}
                                </span>{' '}
                                · {item.saleDetails.deviceSpecRegion}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3 align-top">
                          <ConditionPill
                            conditionId={item.conditionId}
                            title={item.conditionTitle}
                          />
                        </td>

                        <td className="px-4 py-3 align-top">
                          <button
                            type="button"
                            onClick={(e) => copyImei(e, item.saleDetails.imeiOrBatchRef)}
                            className="inline-flex max-w-[144px] cursor-pointer items-center gap-1 rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-1 font-mono text-[11px] font-medium text-[#111827] hover:border-[#0E74B0]"
                            title="Copy IMEI / Batch Ref"
                          >
                            <span className="truncate">{item.saleDetails.imeiOrBatchRef}</span>
                            {copiedImei === item.saleDetails.imeiOrBatchRef ? (
                              <Check className="h-3.5 w-3.5 shrink-0 text-[#047857]" strokeWidth={1.5} />
                            ) : (
                              <Copy className="h-3.5 w-3.5 shrink-0 text-[#6B7280]" strokeWidth={1.5} />
                            )}
                          </button>
                        </td>

                        <td className="px-4 py-3 align-top">
                          <p className="font-medium text-[#111827]">{item.account.companyName}</p>
                          <p className="mt-0.5 text-[11px] text-[#6B7280]">
                            {loc} · {slotShort}
                            {item.assignedCourier ? ` · ${item.assignedCourier}` : ''}
                          </p>
                        </td>

                        <td className="px-4 py-3 text-right align-top">
                          <p className="font-mono font-medium text-[#111827] tabular-nums">
                            {effAed > 0 ? formatAed(effAed) : 'Quote'}
                          </p>
                          <div className="mt-1 flex justify-end">
                            <PayoutStatusBadge status={item.payoutStatus} />
                          </div>
                        </td>

                        <td className="px-4 py-3 align-top">
                          <SubmissionStatusBadge status={item.status} compact />
                        </td>

                        <td
                          className="no-print px-4 py-3 text-right align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => onInspect(item)}
                            className="btn-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs font-medium text-[#111827] hover:border-[#0E74B0] hover:text-[#0B6499]"
                          >
                            <Eye className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card List (< md) */}
          <div className="space-y-3 md:hidden">
            {filteredRecords.map((item) => {
              const effAed = getEffectiveOfferAed(item);
              const loc = item.saleDetails.emirate ?? item.account.tradeLicenseEmirate;
              const slotShort = PICKUP_SLOT_LABELS[item.saleDetails.pickupSlot]?.short ?? '';
              const isChecked = activeSelectedRefs.includes(item.referenceCode);

              return (
                <div
                  key={item.referenceCode}
                  onClick={() => onInspect(item)}
                  className="cursor-pointer rounded-xl border border-[#E4E7EC] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${item.referenceCode}`}
                        checked={isChecked}
                        onChange={() => toggleRowSelect(item.referenceCode)}
                        className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                      />
                      <OrderSerialStrip record={item} />
                    </div>
                    <SubmissionStatusBadge status={item.status} compact />
                  </div>

                  <p className="mt-2 text-sm font-medium text-[#111827]">
                    {item.saleDetails.quantity > 1 ? `${item.saleDetails.quantity}× ` : ''}
                    {item.brandName} · {item.modelName}
                  </p>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    {item.storage} · {item.colorName} · {item.saleDetails.deviceSpecRegion}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7EC] pt-3">
                    <div>
                      <p className="text-xs font-medium text-[#111827]">
                        {item.account.companyName}
                      </p>
                      <p className="text-[11px] text-[#6B7280]">
                        {loc} · {slotShort} · {item.saleDetails.imeiOrBatchRef}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-sm font-semibold text-[#111827] tabular-nums">
                        {effAed > 0 ? formatAed(effAed) : 'Quote'}
                      </p>
                      <PayoutStatusBadge status={item.payoutStatus} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
