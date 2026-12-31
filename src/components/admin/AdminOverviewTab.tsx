import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, ExternalLink, MessageSquareText } from 'lucide-react';
import {
  formatRelativeTime,
  getModelImage,
} from '../../lib/adminMetadata';
import { formatAed } from '../../lib/valuationEngine';
import { getEffectiveOfferAed, type CustomerSummary } from '../../services/submissionService';
import type { QuoteRecord, SellSubmissionRecord, SubmissionStatus } from '../../types/buyback';
import { OrderSerialStrip, SubmissionStatusBadge } from './AdminStatusBadge';

type RecentFilter = 'all' | 'open' | 'completed';

interface AdminOverviewTabProps {
  submissions: SellSubmissionRecord[];
  customers: CustomerSummary[];
  quotes: QuoteRecord[];
  droppedActivityCount?: number;
  onInspect: (record: SellSubmissionRecord) => void;
  onFilterByStatus: (status: SubmissionStatus) => void;
  onOpenCustomers: () => void;
  onOpenDroppedActivity?: () => void;
  onSeedDemo: () => void;
  onOpenNewOrder: () => void;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  submissions,
  customers,
  quotes: _quotes,
  droppedActivityCount = 0,
  onInspect,
  onFilterByStatus,
  onOpenCustomers,
  onOpenDroppedActivity,
  onSeedDemo,
  onOpenNewOrder,
}) => {
  const [recentFilter, setRecentFilter] = useState<RecentFilter>('all');

  const summary = useMemo(() => {
    const newInquiries = submissions.filter((s) => s.status === 'new_inquiry');
    const activeCollections = submissions.filter(
      (s) => s.status === 'contacted' || s.status === 'collection_arranged'
    );
    const unassignedPickups = submissions.filter(
      (s) =>
        s.collectionSubmitted &&
        s.status === 'collection_arranged' &&
        !(s.assignedCourier ?? '').trim()
    );
    const unpaidCompleted = submissions.filter(
      (s) => s.status === 'completed' && (s.payoutStatus ?? 'unpaid') !== 'paid'
    );

    let pendingPayoutAed = 0;
    let pendingPayoutCount = 0;
    let settledAed = 0;
    let settledCount = 0;

    for (const item of submissions) {
      if (item.status === 'cancelled') continue;
      const offer = getEffectiveOfferAed(item);
      if ((item.payoutStatus ?? 'unpaid') === 'paid') {
        settledAed += offer;
        settledCount += 1;
      } else {
        pendingPayoutAed += offer;
        pendingPayoutCount += 1;
      }
    }

    return {
      newInquiries,
      activeCollections,
      unassignedPickups,
      unpaidCompleted,
      pendingPayoutAed,
      pendingPayoutCount,
      settledAed,
      settledCount,
      verifiedCustomers: customers.filter((c) => c.user).length,
    };
  }, [submissions, customers]);

  const recentSubmissions = useMemo(() => {
    const filtered = submissions.filter((item) => {
      if (recentFilter === 'open') {
        return (
          item.status === 'new_inquiry' ||
          item.status === 'contacted' ||
          item.status === 'collection_arranged'
        );
      }
      if (recentFilter === 'completed') {
        return item.status === 'completed';
      }
      return true;
    });
    return filtered.slice(0, 8);
  }, [submissions, recentFilter]);

  if (submissions.length === 0) {
    return (
      <div className="rounded-xl border border-[#E4E7EC] bg-white p-8 text-center sm:p-12">
        <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#111827]">
          No inquiries yet
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#6B7280]">
          Customer inquiries from the sell flow appear here automatically. You can also log a manual
          order or load sample UAE, Oman &amp; Qatar data.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenNewOrder}
            className="btn-press h-9 cursor-pointer rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white hover:bg-[#0B5E90]"
          >
            Log manual order
          </button>
          <button
            type="button"
            onClick={onSeedDemo}
            className="btn-press h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-4 text-xs font-medium text-[#111827] hover:bg-[#F4F6F8]"
          >
            Load sample data
          </button>
          <a
            href="/sell"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E4E7EC] bg-white px-4 text-xs font-medium text-[#4B5563] hover:text-[#111827]"
          >
            <span>Open sell flow</span>
            <ExternalLink className="h-4 w-4" strokeWidth={1.5} />
          </a>
        </div>
      </div>
    );
  }

  const attentionRows: {
    id: string;
    label: string;
    detail: string;
    actionLabel: string;
    dotColor: string;
    onClick: () => void;
  }[] = [];

  if (summary.newInquiries.length > 0) {
    attentionRows.push({
      id: 'new',
      label: `${summary.newInquiries.length} new inquir${summary.newInquiries.length === 1 ? 'y' : 'ies'} awaiting reply`,
      detail: 'Contact customer and confirm pricing',
      actionLabel: 'Review',
      dotColor: '#B45309',
      onClick: () => onInspect(summary.newInquiries[0]),
    });
  }

  if (summary.unassignedPickups.length > 0) {
    attentionRows.push({
      id: 'unassigned',
      label: `${summary.unassignedPickups.length} pickup${summary.unassignedPickups.length === 1 ? '' : 's'} / shipment${summary.unassignedPickups.length === 1 ? '' : 's'} unassigned`,
      detail: 'Assign a courier or shipping partner',
      actionLabel: 'Assign',
      dotColor: '#0E74B0',
      onClick: () => onFilterByStatus('collection_arranged'),
    });
  }

  if (summary.unpaidCompleted.length > 0) {
    attentionRows.push({
      id: 'payout',
      label: `${summary.unpaidCompleted.length} completed order${summary.unpaidCompleted.length === 1 ? '' : 's'} awaiting payout`,
      detail: 'Mark cash or IBAN transfer as settled',
      actionLabel: 'Settle',
      dotColor: '#047857',
      onClick: () => onInspect(summary.unpaidCompleted[0]),
    });
  }

  if (droppedActivityCount > 0 && onOpenDroppedActivity) {
    attentionRows.push({
      id: 'dropped_activity',
      label: `${droppedActivityCount} seller${droppedActivityCount === 1 ? '' : 's'} browsed phones without finishing`,
      detail: 'Review clicked brands, storage & condition deductions',
      actionLabel: 'View activity',
      dotColor: '#0E74B0',
      onClick: onOpenDroppedActivity,
    });
  }

  return (
    <div className="space-y-6">
      {/* 1. Four Simple, Clickable Key Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onFilterByStatus('new_inquiry')}
          className="cursor-pointer rounded-xl border border-[#E4E7EC] bg-white p-4 text-left transition-colors hover:border-[#B45309]/50 sm:p-5"
        >
          <p className="text-xs font-medium text-[#6B7280]">New inquiries</p>
          <p
            className={`mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] tabular-nums sm:text-3xl ${
              summary.newInquiries.length > 0 ? 'text-[#B45309]' : 'text-[#111827]'
            }`}
          >
            {summary.newInquiries.length}
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">Awaiting contact</p>
        </button>

        <button
          type="button"
          onClick={() => onFilterByStatus('collection_arranged')}
          className="cursor-pointer rounded-xl border border-[#E4E7EC] bg-white p-4 text-left transition-colors hover:border-[#0E74B0] sm:p-5"
        >
          <p className="text-xs font-medium text-[#6B7280]">Active pickups</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#111827] tabular-nums sm:text-3xl">
            {summary.activeCollections.length}
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">
            {summary.unassignedPickups.length} unassigned
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            summary.unpaidCompleted.length > 0
              ? onInspect(summary.unpaidCompleted[0])
              : onFilterByStatus('completed')
          }
          className="cursor-pointer rounded-xl border border-[#E4E7EC] bg-white p-4 text-left transition-colors hover:border-[#0E74B0] sm:p-5"
        >
          <p className="text-xs font-medium text-[#6B7280]">Pending payouts</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-xl font-semibold tracking-[-0.02em] text-[#111827] tabular-nums sm:text-2xl">
            {formatAed(summary.pendingPayoutAed)}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] tabular-nums">
            {summary.pendingPayoutCount} unpaid order{summary.pendingPayoutCount === 1 ? '' : 's'}
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenCustomers}
          className="cursor-pointer rounded-xl border border-[#E4E7EC] bg-white p-4 text-left transition-colors hover:border-[#0E74B0] sm:p-5"
        >
          <p className="text-xs font-medium text-[#6B7280]">Total settled</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-xl font-semibold tracking-[-0.02em] text-[#0B6499] tabular-nums sm:text-2xl">
            {formatAed(summary.settledAed)}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] tabular-nums">
            {summary.settledCount} paid · {summary.verifiedCustomers} customer
            {summary.verifiedCustomers === 1 ? '' : 's'}
          </p>
        </button>
      </div>

      {/* 2. Needs Your Attention — Clear Action Queue */}
      <section className="rounded-xl border border-[#E4E7EC] bg-white">
        <div className="border-b border-[#E4E7EC] px-5 py-3.5">
          <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
            Needs your attention
          </h2>
        </div>

        {attentionRows.length === 0 ? (
          <div className="flex items-center gap-2.5 px-5 py-4 text-sm text-[#047857]">
            <CheckCircle2 className="h-4.5 w-4.5 shrink-0" strokeWidth={1.75} />
            <span className="font-medium">All caught up — no pending actions right now.</span>
          </div>
        ) : (
          <div className="divide-y divide-[#E4E7EC]">
            {attentionRows.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <span
                    style={{ backgroundColor: row.dotColor }}
                    className="h-2 w-2 shrink-0 rounded-full"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-medium text-[#111827]">{row.label}</p>
                    <p className="text-xs text-[#6B7280]">{row.detail}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={row.onClick}
                  className="btn-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0] hover:text-[#0B6499]"
                >
                  <span>{row.actionLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Recent Inquiries — Full-Width, Easy-to-Scan List */}
      <section className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E7EC] px-5 py-4">
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Recent inquiries
            </h2>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              Click any row to view details, message on WhatsApp, or update status.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Filter recent inquiries"
              className="inline-flex rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-0.5"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'open', label: 'Open' },
                  { id: 'completed', label: 'Completed' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRecentFilter(opt.id)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    recentFilter === opt.id
                      ? 'bg-white text-[#111827] shadow-2xs'
                      : 'text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {recentSubmissions.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-[#6B7280]">
            No inquiries in this view.
          </p>
        ) : (
          <div className="divide-y divide-[#E4E7EC]">
            {recentSubmissions.map((item) => {
              const img = getModelImage(item.modelId);
              const effAed = getEffectiveOfferAed(item);
              const area = item.collectionDetails?.area ?? item.seller.address.area;
              const country = item.collectionDetails?.country ?? item.seller.address.country;
              const location = [area, country && country !== area ? country : '']
                .filter(Boolean)
                .join(', ');

              return (
                <button
                  key={item.referenceCode}
                  type="button"
                  onClick={() => onInspect(item)}
                  className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-[#F8F9FA] sm:flex-nowrap"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-1">
                      {img ? (
                        <img
                          src={img}
                          alt={item.modelName}
                          width={40}
                          height={40}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <span className="font-mono text-xs font-medium text-[#6B7280]">
                          {item.brandName.slice(0, 2)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium text-[#111827]">
                          {item.saleDetails.quantity > 1 ? `${item.saleDetails.quantity}× ` : ''}
                          {item.modelName}
                        </span>
                        <OrderSerialStrip record={item} />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#6B7280]">
                        {item.seller.fullName} · {location} ·{' '}
                        {formatRelativeTime(item.createdAtIso)}
                      </p>
                      {item.inspectionRemarks && (
                        <p
                          title={item.inspectionRemarks}
                          className="mt-1 inline-flex max-w-full items-center gap-1 rounded border border-[#F3D9B1] bg-[#FEF9F2] px-1.5 py-0.5 text-[11px] font-medium text-[#92400E]"
                        >
                          <MessageSquareText className="h-3 w-3 shrink-0" />
                          <span className="line-clamp-1">{item.inspectionRemarks}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <SubmissionStatusBadge status={item.status} compact />
                    <span className="min-w-[84px] text-right font-mono text-xs font-semibold text-[#111827] tabular-nums">
                      {!(item.valuation.isAgentQuote && typeof item.adminFinalOfferAed !== 'number')
                        ? formatAed(effAed)
                        : 'Quote'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
