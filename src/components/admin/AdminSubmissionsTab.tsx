import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Clock,
  Download,
  Eye,
  MessageCircle,
  MessageSquareText,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildWhatsAppUrl,
  formatDateTime,
  getModelImage,
  STATUS_META,
  SUBMISSION_STATUS_ORDER,
} from '../../lib/adminMetadata';
import { formatUaeMobile } from '../../lib/phone';
import { formatAed } from '../../lib/valuationEngine';
import { getEffectiveOfferAed } from '../../services/submissionService';
import type { SellSubmissionRecord, SubmissionStatus } from '../../types/buyback';
import {
  ConditionPill,
  OrderSerialStrip,
  SubmissionStatusBadge,
} from './AdminStatusBadge';

export type SubmissionsQuickFilter =
  | SubmissionStatus
  | 'all'
  | 'awaiting_collection'
  | 'collection_ready';

type SortOption = 'newest' | 'oldest' | 'highest_aed' | 'lowest_aed';

interface AdminSubmissionsTabProps {
  submissions: SellSubmissionRecord[];
  quickFilter: SubmissionsQuickFilter;
  onQuickFilterChange: (next: SubmissionsQuickFilter) => void;
  customerFilterUserId: string | null;
  customerFilterLabel?: string | null;
  onClearCustomerFilter: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onInspect: (record: SellSubmissionRecord) => void;
  onOpenNewOrder: () => void;
  onBulkStatusUpdate: (refs: string[], status: SubmissionStatus) => void;
  onBulkDelete: (refs: string[]) => void;
  onQuickStatusChange?: (
    referenceCode: string,
    nextStatus: SubmissionStatus,
    note: string
  ) => void;
  onExportCsv: (records: SellSubmissionRecord[], filenameSuffix?: string) => void;
  onNotify: (message: string) => void;
}

export const AdminSubmissionsTab: React.FC<AdminSubmissionsTabProps> = ({
  submissions,
  quickFilter,
  onQuickFilterChange,
  customerFilterUserId,
  customerFilterLabel,
  onClearCustomerFilter,
  searchInputRef,
  onInspect,
  onOpenNewOrder,
  onBulkStatusUpdate,
  onBulkDelete,
  onQuickStatusChange,
  onExportCsv,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [selectedRefs, setSelectedRefs] = useState<string[]>([]);
  const [bulkTargetStatus, setBulkTargetStatus] = useState<SubmissionStatus>('contacted');
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const getSlaBadge = (
    record: SellSubmissionRecord
  ): { label: string; className: string; urgent: boolean } | null => {
    if (record.status !== 'new_inquiry') return null;
    const mins = Math.max(1, Math.floor((nowMs - new Date(record.createdAtIso).getTime()) / 60_000));
    const timeText = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
    if (mins > 30) {
      return {
        label: `Overdue · Call now (${timeText})`,
        className: 'border-[#F3C5C5] bg-[#FEF2F2] text-[#991B1B]',
        urgent: true,
      };
    }
    if (mins >= 10) {
      return {
        label: `Follow up soon · ${timeText}`,
        className: 'border-[#F3D9B1] bg-[#FEF9F2] text-[#92400E]',
        urgent: false,
      };
    }
    return {
      label: `New · ${timeText}`,
      className: 'border-[#DCE7EE] bg-[#F4F8FB] text-[#3D586D]',
      urgent: false,
    };
  };

  const counts = useMemo(() => {
    const res = {
      all: submissions.length,
      new_inquiry: 0,
      contacted: 0,
      collection_arranged: 0,
      completed: 0,
      cancelled: 0,
      awaiting_collection: 0,
      collection_ready: 0,
    };
    for (const s of submissions) {
      res[s.status] = (res[s.status] ?? 0) + 1;
      if (s.collectionSubmitted) res.collection_ready += 1;
      else res.awaiting_collection += 1;
    }
    return res;
  }, [submissions]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = submissions.filter((item) => {
      if (customerFilterUserId && item.userId !== customerFilterUserId) return false;
      if (quickFilter === 'awaiting_collection') {
        if (item.collectionSubmitted) return false;
      } else if (quickFilter === 'collection_ready') {
        if (!item.collectionSubmitted) return false;
      } else if (quickFilter !== 'all' && item.status !== quickFilter) {
        return false;
      }

      if (q) {
        const hay = [
          item.referenceCode,
          item.contactName,
          item.contactPhone,
          formatUaeMobile(item.contactPhone || item.seller.phoneE164),
          item.seller.fullName,
          item.brandName,
          item.modelName,
          item.storage,
          item.phoneTypeName ?? '',
          item.phoneStyleName ?? '',
          item.collectionDetails?.shopNumber ?? '',
          item.collectionDetails?.area ?? item.seller.address.area,
          item.collectionDetails?.address ?? '',
          item.inspectionRemarks ?? '',
          ...(item.items ?? []).map((it) => it.inspectionRemarks ?? ''),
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
        return new Date(a.createdAtIso).getTime() - new Date(b.createdAtIso).getTime();
      }
      if (sortBy === 'highest_aed') {
        return getEffectiveOfferAed(b) - getEffectiveOfferAed(a);
      }
      if (sortBy === 'lowest_aed') {
        return getEffectiveOfferAed(a) - getEffectiveOfferAed(b);
      }
      return new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime();
    });
    return sorted;
  }, [submissions, customerFilterUserId, quickFilter, searchQuery, sortBy]);

  const visibleRefSet = useMemo(
    () => new Set(filteredRecords.map((r) => r.referenceCode)),
    [filteredRecords]
  );
  const activeSelectedRefs = selectedRefs.filter((ref) => visibleRefSet.has(ref));
  const allVisibleSelected =
    filteredRecords.length > 0 && activeSelectedRefs.length === filteredRecords.length;

  const toggleSelectAll = () => {
    setSelectedRefs(allVisibleSelected ? [] : filteredRecords.map((r) => r.referenceCode));
  };

  const toggleRow = (ref: string) => {
    setSelectedRefs((prev) =>
      prev.includes(ref) ? prev.filter((x) => x !== ref) : [...prev, ref]
    );
  };

  const resetFilters = () => {
    setSearchQuery('');
    onQuickFilterChange('all');
    onClearCustomerFilter();
    setSortBy('newest');
  };

  const quickTabs: { id: SubmissionsQuickFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'new_inquiry', label: 'New Inquiry', count: counts.new_inquiry },
    { id: 'contacted', label: 'Contacted', count: counts.contacted },
    { id: 'collection_arranged', label: 'Collection Arranged', count: counts.collection_arranged },
    { id: 'completed', label: 'Completed', count: counts.completed },
    { id: 'cancelled', label: 'Cancelled', count: counts.cancelled },
    { id: 'awaiting_collection', label: 'Collection pending', count: counts.awaiting_collection },
    { id: 'collection_ready', label: 'Collection submitted', count: counts.collection_ready },
  ];

  const hasFilters =
    searchQuery.trim() !== '' ||
    quickFilter !== 'all' ||
    Boolean(customerFilterUserId) ||
    sortBy !== 'newest';

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="no-print space-y-3 rounded-xl border border-[#E4E7EC] bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <label htmlFor="admin-inquiries-search" className="sr-only">
              Search inquiries
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
              strokeWidth={1.5}
            />
            <input
              ref={searchInputRef}
              id="admin-inquiries-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ref, customer name, phone, model, shop number, or location"
              className="h-9 w-full rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] pr-9 pl-9 text-sm text-[#111827] placeholder:text-[#6B7280] focus:border-[#0E74B0] focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#6B7280] hover:bg-[#E4E7EC]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Sort inquiries"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 text-xs font-medium text-[#111827]"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="highest_aed">Highest AED</option>
              <option value="lowest_aed">Lowest AED</option>
            </select>

            <button
              type="button"
              onClick={() => onExportCsv(filteredRecords, 'inquiries')}
              disabled={filteredRecords.length === 0}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0] disabled:opacity-50"
            >
              <Download className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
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
              <span>Log inquiry</span>
            </button>
          </div>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {quickTabs.map((tab) => {
            const active = quickFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onQuickFilterChange(tab.id)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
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

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7EC] pt-3 text-xs">
          <span className="font-mono text-[#4B5563] tabular-nums">
            Showing {filteredRecords.length} of {submissions.length} inquir
            {submissions.length === 1 ? 'y' : 'ies'}
          </span>

          <div className="flex items-center gap-3">
            {customerFilterUserId && (
              <button
                type="button"
                onClick={onClearCustomerFilter}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#BAE0F5] bg-[#EFF7FC] px-2 py-0.5 text-[11px] font-medium text-[#0B6499]"
              >
                <span>Customer: {customerFilterLabel || customerFilterUserId}</span>
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#0B6499] hover:underline"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bulk actions */}
      {activeSelectedRefs.length > 0 && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#BAE0F5] bg-[#EFF7FC] px-4 py-3">
          <span className="font-mono text-xs font-medium text-[#111827]">
            {activeSelectedRefs.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk status target"
              value={bulkTargetStatus}
              onChange={(e) => setBulkTargetStatus(e.target.value as SubmissionStatus)}
              className="h-8 rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs font-medium"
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
              className="h-8 cursor-pointer rounded-lg bg-[#111827] px-3 text-xs font-medium text-white hover:bg-[#0E74B0]"
            >
              Update status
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
                    onBulkDelete(activeSelectedRefs);
                    setSelectedRefs([]);
                    setConfirmBulkDelete(false);
                  }}
                  className="h-8 cursor-pointer rounded-lg bg-[#B91C1C] px-3 text-xs font-medium text-white"
                >
                  Confirm ({activeSelectedRefs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(false)}
                  className="h-8 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs"
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Empty state */}
      {filteredRecords.length === 0 ? (
        <div className="rounded-xl border border-[#E4E7EC] bg-white p-10 text-center">
          <p className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
            No customer inquiries match these filters
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset filters
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-xl border border-[#E4E7EC] bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] font-medium text-[#6B7280]">
                    <th className="no-print w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAll}
                        aria-label="Select all inquiries"
                        className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                      />
                    </th>
                    <th className="px-4 py-3">Inquiry &amp; Time</th>
                    <th className="px-4 py-3">Customer &amp; Contact</th>
                    <th className="px-4 py-3">Phone Selected</th>
                    <th className="px-4 py-3 text-right">Price &amp; Reduction</th>
                    <th className="px-4 py-3">Collection Details</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="no-print px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {filteredRecords.map((item) => {
                    const img = getModelImage(item.modelId);
                    const effAed = getEffectiveOfferAed(item);
                    const cName = item.contactName || item.seller.fullName;
                    const cPhone = item.contactPhone || item.seller.phoneE164;
                    const cd = item.collectionDetails;
                    const isChecked = activeSelectedRefs.includes(item.referenceCode);

                    const waUrl = cPhone
                      ? buildWhatsAppUrl(
                          cPhone,
                          `Hello ${cName}, regarding your phone inquiry ${item.referenceCode} (${item.modelName}${effAed > 0 ? ` — ${formatAed(effAed)}` : ''}).`
                        )
                      : '#';

                    return (
                      <tr
                        key={item.referenceCode}
                        onClick={() => onInspect(item)}
                        className={`cursor-pointer transition-colors ${
                          isChecked ? 'bg-[#EFF7FC]' : 'hover:bg-[#F8F9FA]'
                        }`}
                      >
                        <td
                          className="no-print px-4 py-3 align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleRow(item.referenceCode)}
                            aria-label={`Select ${item.referenceCode}`}
                            className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                          />
                        </td>

                        <td className="px-4 py-3 align-top">
                          <OrderSerialStrip record={item} />
                          <p className="mt-1 text-[11px] text-[#6B7280]">
                            {formatDateTime(item.createdAtIso)}
                            {item.isDemo ? ' · Sample' : ''}
                          </p>
                          {(() => {
                            const sla = getSlaBadge(item);
                            if (!sla) return null;
                            return (
                              <span
                                className={`mt-1 inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${sla.className}`}
                              >
                                {sla.urgent ? (
                                  <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                                ) : (
                                  <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                                )}
                                {sla.label}
                              </span>
                            );
                          })()}
                        </td>

                        <td
                          className="px-4 py-3 align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <p className="font-semibold text-[#111827]">{cName}</p>
                          {cPhone ? (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[11px] text-[#4B5563]">
                                {formatUaeMobile(cPhone)}
                              </span>
                              <a
                                href={`tel:${cPhone}`}
                                title="Call customer"
                                className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#E4E7EC] bg-white text-[#111827] hover:border-[#0E74B0]"
                              >
                                <Phone className="h-3 w-3" />
                              </a>
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="WhatsApp customer"
                                className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#BCE3D4] bg-[#F2FBF7] text-[#047857]"
                              >
                                <MessageCircle className="h-3 w-3" />
                              </a>
                            </div>
                          ) : (
                            <p className="text-[11px] text-[#9CA3AF]">No phone</p>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top">
                          <div className="flex items-start gap-2.5">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-0.5">
                              {img ? (
                                <img
                                  src={img}
                                  alt={item.modelName}
                                  className="h-full w-full object-contain"
                                />
                              ) : (
                                <span className="font-mono text-[10px] text-[#6B7280]">
                                  {item.brandName.slice(0, 2)}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-[#111827]">
                                {item.brandName} · {item.modelName}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#6B7280]">
                                {item.storage}
                                {item.phoneTypeName ? ` · ${item.phoneTypeName}` : ''}
                                {item.phoneStyleName ? ` · ${item.phoneStyleName}` : ''}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-1">
                                <ConditionPill
                                  conditionId={item.conditionId}
                                  title={item.conditionTitle}
                                />
                                {item.items && item.items.length > 1 && (
                                  <span className="rounded border border-[#BAE0F5] bg-[#EFF7FC] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#0B6499]">
                                    +{item.items.length - 1} more
                                  </span>
                                )}
                                {item.devicePhotos && item.devicePhotos.length > 0 && (
                                  <span className="inline-flex items-center gap-0.5 rounded border border-[#E4E7EC] bg-[#F8F9FA] px-1.5 py-0.5 text-[10px] text-[#4B5563]">
                                    <Camera className="h-2.5 w-2.5" />
                                    {item.devicePhotos.length}
                                  </span>
                                )}
                              </div>
                              {(() => {
                                const remark =
                                  item.inspectionRemarks ||
                                  item.items?.find((it) => it.inspectionRemarks)?.inspectionRemarks;
                                if (!remark) return null;
                                return (
                                  <div
                                    title={remark}
                                    className="mt-1.5 inline-flex max-w-[260px] items-start gap-1 rounded-md border border-[#F3D9B1] bg-[#FEF9F2] px-2 py-1 text-[11px] leading-snug text-[#92400E]"
                                  >
                                    <MessageSquareText className="mt-0.5 h-3 w-3 shrink-0" />
                                    <span className="line-clamp-2">{remark}</span>
                                  </div>
                                );
                              })()}
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3 text-right align-top font-mono tabular-nums">
                          <p className="font-semibold text-[#111827]">
                            {!(item.valuation.isAgentQuote && typeof item.adminFinalOfferAed !== 'number')
                              ? formatAed(effAed)
                              : 'Agent review'}
                          </p>
                          {typeof item.adminFinalOfferAed === 'number' &&
                            item.offerResponse?.status && (
                              <p
                                className={`mt-0.5 text-[10px] font-medium ${
                                  item.offerResponse.status === 'accepted'
                                    ? 'text-[#047857]'
                                    : item.offerResponse.status === 'declined'
                                      ? 'text-[#B91C1C]'
                                      : 'text-[#0B6499]'
                                }`}
                              >
                                Offer {item.offerResponse.status}
                              </p>
                            )}
                        </td>

                        <td className="px-4 py-3 align-top">
                          {item.collectionSubmitted && cd ? (
                            <div className="max-w-[190px]">
                              <p className="font-medium text-[#111827]">
                                {cd.shopNumber ? `Shop ${cd.shopNumber.replace(/^shop\s*/i, '')}` : cd.area}
                              </p>
                              <p className="truncate text-[11px] text-[#6B7280]">
                                {cd.area}{cd.country ? `, ${cd.country}` : ''}
                              </p>
                              <p className="truncate text-[11px] text-[#9CA3AF]">{cd.address}</p>
                            </div>
                          ) : (
                            <span className="inline-flex rounded-md border border-[#F3D9B1] bg-[#FEF9F2] px-2 py-0.5 text-[11px] font-medium text-[#B45309]">
                              Pending details
                            </span>
                          )}
                        </td>

                        <td
                          className="px-4 py-3 align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {onQuickStatusChange ? (
                            <select
                              aria-label={`Status for ${item.referenceCode}`}
                              value={item.status}
                              onChange={(e) =>
                                onQuickStatusChange(
                                  item.referenceCode,
                                  e.target.value as SubmissionStatus,
                                  `Status updated to ${STATUS_META[e.target.value as SubmissionStatus].label}`
                                )
                              }
                              className="h-8 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-2 text-xs font-medium text-[#111827]"
                            >
                              {SUBMISSION_STATUS_ORDER.map((s) => (
                                <option key={s} value={s}>
                                  {STATUS_META[s].label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <SubmissionStatusBadge status={item.status} compact />
                          )}
                        </td>

                        <td
                          className="no-print px-4 py-3 text-right align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => onInspect(item)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                          >
                            <Eye className="h-3.5 w-3.5" /> Open
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card View */}
          <div className="space-y-3 md:hidden">
            {filteredRecords.map((item) => {
              const effAed = getEffectiveOfferAed(item);
              const cName = item.contactName || item.seller.fullName;
              const cPhone = item.contactPhone || item.seller.phoneE164;
              return (
                <div
                  key={item.referenceCode}
                  onClick={() => onInspect(item)}
                  className="cursor-pointer rounded-xl border border-[#E4E7EC] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <OrderSerialStrip record={item} />
                    <SubmissionStatusBadge status={item.status} compact />
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#111827]">
                    {cName} ·{' '}
                    <span className="font-mono text-xs font-normal text-[#4B5563]">
                      {cPhone ? formatUaeMobile(cPhone) : ''}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-[#4B5563]">
                    {item.brandName} · {item.modelName} ({item.storage})
                  </p>
                  {(() => {
                    const remark =
                      item.inspectionRemarks ||
                      item.items?.find((it) => it.inspectionRemarks)?.inspectionRemarks;
                    if (!remark) return null;
                    return (
                      <div
                        title={remark}
                        className="mt-2 flex items-start gap-1.5 rounded-md border border-[#F3D9B1] bg-[#FEF9F2] px-2 py-1 text-[11px] leading-snug text-[#92400E]"
                      >
                        <MessageSquareText className="mt-0.5 h-3 w-3 shrink-0" />
                        <span className="line-clamp-2">{remark}</span>
                      </div>
                    );
                  })()}
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="text-[#6B7280]">
                      {item.collectionSubmitted && item.collectionDetails
                        ? `Shop ${item.collectionDetails.shopNumber}, ${item.collectionDetails.area}`
                        : 'Collection details pending'}
                    </span>
                    <span className="font-mono font-semibold text-[#111827]">
                      {!(item.valuation.isAgentQuote && typeof item.adminFinalOfferAed !== 'number')
                        ? formatAed(effAed)
                        : 'Review'}
                    </span>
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
