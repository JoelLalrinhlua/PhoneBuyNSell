import React, { useMemo, useState } from 'react';
import { ArrowUpRight, ExternalLink } from 'lucide-react';
import {
  buildDailyIntakeSeries,
  formatOrderSlot,
  formatRelativeTime,
  getModelImage,
  STATUS_META,
  SUBMISSION_STATUS_ORDER,
} from '../../lib/adminMetadata';
import { formatAed } from '../../lib/valuationEngine';
import { getQuoteStats } from '../../services/quoteService';
import { getEffectiveOfferAed, type CustomerSummary } from '../../services/submissionService';
import type { QuoteRecord, SellSubmissionRecord, SubmissionStatus } from '../../types/buyback';
import { OrderSerialStrip, SubmissionStatusBadge } from './AdminStatusBadge';
import { IntakeLedgerChart } from './IntakeLedgerChart';

type OverviewPeriod = '7d' | '30d' | 'all';

interface AdminOverviewTabProps {
  submissions: SellSubmissionRecord[];
  customers: CustomerSummary[];
  quotes: QuoteRecord[];
  onInspect: (record: SellSubmissionRecord) => void;
  onFilterByStatus: (status: SubmissionStatus) => void;
  onOpenCustomers: () => void;
  onSeedDemo: () => void;
  onOpenNewOrder: () => void;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  submissions,
  customers,
  quotes,
  onInspect,
  onFilterByStatus,
  onOpenCustomers,
  onSeedDemo,
  onOpenNewOrder,
}) => {
  const [period, setPeriod] = useState<OverviewPeriod>('7d');
  const [nowMs] = useState(() => Date.now());

  const analytics = useMemo(() => {
    const dayMs = 86_400_000;
    const windowDays = period === '7d' ? 7 : period === '30d' ? 30 : null;
    const cutoffMs = windowDays !== null ? nowMs - windowDays * dayMs : 0;
    const prevCutoffMs = windowDays !== null ? cutoffMs - windowDays * dayMs : 0;

    const currentRecords = windowDays
      ? submissions.filter((s) => new Date(s.createdAtIso).getTime() >= cutoffMs)
      : submissions;

    const priorRecords = windowDays
      ? submissions.filter((s) => {
          const t = new Date(s.createdAtIso).getTime();
          return t >= prevCutoffMs && t < cutoffMs;
        })
      : [];

    let intakeAed = 0;
    let totalUnits = 0;
    let settledAed = 0;
    let settledCount = 0;
    let pendingLiabilityAed = 0;
    let pendingLiabilityCount = 0;

    for (const item of currentRecords) {
      if (item.status === 'cancelled') continue;
      const qty = item.saleDetails.quantity || 1;
      const offer = getEffectiveOfferAed(item);
      intakeAed += offer;
      totalUnits += qty;
      if ((item.payoutStatus ?? 'unpaid') === 'paid') {
        settledAed += offer;
        settledCount += 1;
      } else {
        pendingLiabilityAed += offer;
        pendingLiabilityCount += 1;
      }
    }

    let priorIntakeAed = 0;
    let priorSettledAed = 0;
    for (const item of priorRecords) {
      if (item.status === 'cancelled') continue;
      const offer = getEffectiveOfferAed(item);
      priorIntakeAed += offer;
      if ((item.payoutStatus ?? 'unpaid') === 'paid') {
        priorSettledAed += offer;
      }
    }

    // Current live queue & bottlenecks across all active inquiries
    const unquotedOrders = submissions.filter(
      (s) => s.status === 'new_inquiry'
    );
    const unassignedPickups = submissions.filter(
      (s) =>
        s.collectionSubmitted &&
        s.status === 'collection_arranged' &&
        !(s.assignedCourier ?? '').trim()
    );
    const completedUnpaid = submissions.filter(
      (s) => s.status === 'completed' && (s.payoutStatus ?? 'unpaid') !== 'paid'
    );
    const openQueueCount = submissions.filter(
      (s) =>
        s.status === 'new_inquiry' ||
        s.status === 'contacted' ||
        s.status === 'collection_arranged'
    ).length;

    const statusPipeline: Record<SubmissionStatus, { count: number; aed: number }> = {
      new_inquiry: { count: 0, aed: 0 },
      contacted: { count: 0, aed: 0 },
      collection_arranged: { count: 0, aed: 0 },
      completed: { count: 0, aed: 0 },
      cancelled: { count: 0, aed: 0 },
    };

    const brandMap = new Map<string, { name: string; units: number; aed: number }>();
    const areaMap = new Map<string, { name: string; orders: number; units: number }>();

    for (const item of submissions) {
      const offer = getEffectiveOfferAed(item);
      const qty = item.saleDetails.quantity || 1;
      statusPipeline[item.status].count += 1;
      statusPipeline[item.status].aed += offer;

      if (item.status === 'cancelled') continue;

      const prevBrand = brandMap.get(item.brandName) ?? {
        name: item.brandName,
        units: 0,
        aed: 0,
      };
      brandMap.set(item.brandName, {
        name: item.brandName,
        units: prevBrand.units + qty,
        aed: prevBrand.aed + offer,
      });

      const loc = item.seller.address.area;
      const prevArea = areaMap.get(loc) ?? { name: loc, orders: 0, units: 0 };
      areaMap.set(loc, {
        name: loc,
        orders: prevArea.orders + 1,
        units: prevArea.units + qty,
      });
    }

    const intakeDeltaLabel =
      windowDays === null
        ? `${totalUnits} unit${totalUnits === 1 ? '' : 's'} active`
        : priorIntakeAed > 0
          ? `${intakeAed >= priorIntakeAed ? '+' : ''}${Math.round(((intakeAed - priorIntakeAed) / priorIntakeAed) * 100)}% vs prior ${windowDays}d`
          : `${currentRecords.filter((r) => r.status !== 'cancelled').length} order${currentRecords.length === 1 ? '' : 's'} in ${windowDays}d`;

    const settledDeltaLabel =
      windowDays === null
        ? `${intakeAed > 0 ? Math.round((settledAed / intakeAed) * 100) : 0}% of intake settled`
        : priorSettledAed > 0
          ? `${settledAed >= priorSettledAed ? '+' : ''}${Math.round(((settledAed - priorSettledAed) / priorSettledAed) * 100)}% vs prior ${windowDays}d`
          : `${settledCount} order${settledCount === 1 ? '' : 's'} paid`;

    return {
      intakeAed,
      intakeDeltaLabel,
      pendingLiabilityAed,
      pendingLiabilityCount,
      settledAed,
      settledDeltaLabel,
      openQueueCount,
      unquotedOrders,
      unassignedPickups,
      completedUnpaid,
      statusPipeline,
      topBrands: Array.from(brandMap.values())
        .sort((a, b) => b.aed - a.aed || b.units - a.units)
        .slice(0, 5),
      topAreas: Array.from(areaMap.values())
        .sort((a, b) => b.orders - a.orders)
        .slice(0, 4),
    };
  }, [submissions, period, nowMs]);

  const quoteStats = useMemo(() => getQuoteStats(quotes), [quotes]);
  const priceCheckerCount = useMemo(
    () => customers.filter((c) => c.isPriceChecker).length,
    [customers]
  );
  const blockedCount = useMemo(
    () => customers.filter((c) => c.user?.status === 'blocked').length,
    [customers]
  );

  const ledgerSeries = useMemo(
    () => buildDailyIntakeSeries(submissions, period === '30d' ? 14 : 10),
    [submissions, period]
  );

  const recentSubmissions = useMemo(() => submissions.slice(0, 6), [submissions]);

  if (submissions.length === 0) {
    return (
      <div className="rounded-xl border border-[#E4E7EC] bg-white p-8 text-center sm:p-12">
        <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#111827]">
          No phone submissions yet
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm font-normal text-[#6B7280]">
          Customer evaluations from the public sell flow appear here automatically. You can also
          log a walk-in order or load sample Dubai customers, quotes, and orders.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onSeedDemo}
            className="btn-press h-9 cursor-pointer rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white hover:bg-[#0B5E90]"
          >
            Load sample Dubai data
          </button>
          <button
            type="button"
            onClick={onOpenNewOrder}
            className="btn-press h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-4 text-xs font-medium text-[#111827] hover:bg-[#F4F6F8]"
          >
            Log manual order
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

  const maxBrandAed = Math.max(...analytics.topBrands.map((b) => b.aed), 1);
  const hasAttentionItems =
    analytics.unquotedOrders.length > 0 ||
    analytics.unassignedPickups.length > 0 ||
    analytics.completedUnpaid.length > 0;

  return (
    <div className="space-y-6">
      {/* Period Selector Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-normal text-[#6B7280]">
          Active buyback ledger and settlement overview
        </p>

        <div
          role="group"
          aria-label="Overview timeframe"
          className="inline-flex rounded-lg border border-[#E4E7EC] bg-white p-0.5"
        >
          {(
            [
              { id: '7d', label: '7 days' },
              { id: '30d', label: '30 days' },
              { id: 'all', label: 'All time' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriod(opt.id)}
              className={`cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition-colors duration-150 ${
                period === opt.id
                  ? 'bg-[#111827] text-white'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Pure Stat Cards (No Decorative Icons) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B7280]">Intake value</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#111827] tabular-nums">
            {formatAed(analytics.intakeAed)}
          </p>
          <p className="mt-1 font-mono text-xs font-normal text-[#6B7280] tabular-nums">
            {analytics.intakeDeltaLabel}
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B7280]">Pending payouts</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#111827] tabular-nums">
            {formatAed(analytics.pendingLiabilityAed)}
          </p>
          <p className="mt-1 font-mono text-xs font-normal text-[#6B7280] tabular-nums">
            {analytics.pendingLiabilityCount} unsettled order
            {analytics.pendingLiabilityCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B7280]">Settled payouts</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#0B6499] tabular-nums">
            {formatAed(analytics.settledAed)}
          </p>
          <p className="mt-1 font-mono text-xs font-normal text-[#6B7280] tabular-nums">
            {analytics.settledDeltaLabel}
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B7280]">Open queue</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#111827] tabular-nums">
            {analytics.openQueueCount}
          </p>
          <p className="mt-1 font-mono text-xs font-normal text-[#6B7280] tabular-nums">
            {analytics.unquotedOrders.length} awaiting quote ·{' '}
            {analytics.unassignedPickups.length} unassigned
          </p>
        </div>
      </div>

      {/* Customer & Quote Insights Row */}
      <button
        type="button"
        onClick={onOpenCustomers}
        className="grid w-full cursor-pointer grid-cols-2 gap-4 rounded-xl border border-[#E4E7EC] bg-white p-4 text-left transition-colors hover:border-[#0E74B0] sm:grid-cols-4"
      >
        <div>
          <p className="text-xs text-[#6B7280]">Verified customers</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#111827] tabular-nums">
            {customers.filter((c) => c.user).length}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#6B7280]">Quotes (24h)</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#111827] tabular-nums">
            {quoteStats.last24h}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#6B7280]">Quote → order conv.</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#0B6499] tabular-nums">
            {quoteStats.conversionPct}%
          </p>
        </div>
        <div>
          <p className="text-xs text-[#6B7280]">Price checkers / blocked</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#B45309] tabular-nums">
            {priceCheckerCount} / {blockedCount}
          </p>
        </div>
      </button>

      {/* Quiet Conditional Attention Strip */}
      {hasAttentionItems && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E7EC] bg-white px-5 py-3">
          <div className="flex flex-wrap items-center gap-4 text-xs font-normal text-[#4B5563]">
            <span className="font-medium text-[#111827]">Action needed</span>

            {analytics.unquotedOrders.length > 0 && (
              <button
                type="button"
                onClick={() => onInspect(analytics.unquotedOrders[0])}
                className="inline-flex cursor-pointer items-center gap-1.5 text-[#B45309] hover:underline"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#B45309]" />
                <span>
                  {analytics.unquotedOrders.length} new inquir
                  {analytics.unquotedOrders.length === 1 ? 'y' : 'ies'} awaiting contact
                </span>
              </button>
            )}

            {analytics.unassignedPickups.length > 0 && (
              <button
                type="button"
                onClick={() => onFilterByStatus('collection_arranged')}
                className="inline-flex cursor-pointer items-center gap-1.5 text-[#0B6499] hover:underline"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#0E74B0]" />
                <span>
                  {analytics.unassignedPickups.length} collection
                  {analytics.unassignedPickups.length === 1 ? '' : 's'} without courier
                </span>
              </button>
            )}

            {analytics.completedUnpaid.length > 0 && (
              <button
                type="button"
                onClick={() => onInspect(analytics.completedUnpaid[0])}
                className="inline-flex cursor-pointer items-center gap-1.5 text-[#047857] hover:underline"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#047857]" />
                <span>
                  {analytics.completedUnpaid.length} completed order
                  {analytics.completedUnpaid.length === 1 ? '' : 's'} awaiting payout
                </span>
              </button>
            )}
          </div>

          {analytics.unquotedOrders.length > 0 && (
            <button
              type="button"
              onClick={() => onInspect(analytics.unquotedOrders[0])}
              className="btn-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0] hover:text-[#0B6499]"
            >
              <span>Review quote</span>
              <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} />
            </button>
          )}
        </div>
      )}

      {/* Primary Asymmetric Row: 8-col Hero Chart + 4-col Pipeline List */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <IntakeLedgerChart
            series={ledgerSeries}
            periodLabel={period === '30d' ? 'Last 14 days' : 'Last 10 days'}
          />
        </div>

        <section className="rounded-xl border border-[#E4E7EC] bg-white p-5 lg:col-span-4">
          <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
            Pipeline by stage
          </h2>
          <p className="mt-1 text-xs font-normal text-[#6B7280]">
            Select any stage to filter orders
          </p>

          <div className="mt-4 space-y-3">
            {SUBMISSION_STATUS_ORDER.map((status) => {
              const bucket = analytics.statusPipeline[status];
              const pct =
                submissions.length > 0
                  ? Math.round((bucket.count / submissions.length) * 100)
                  : 0;
              const meta = STATUS_META[status];

              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => onFilterByStatus(status)}
                  className="block w-full cursor-pointer rounded-lg p-1.5 text-left transition-colors duration-150 hover:bg-[#F4F6F8]"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 font-medium text-[#111827]">
                      <span
                        style={{ backgroundColor: meta.dotHex }}
                        className="h-1.5 w-1.5 rounded-full"
                      />
                      <span>{meta.label}</span>
                    </span>
                    <span className="font-mono font-normal text-[#4B5563] tabular-nums">
                      {bucket.count} · {formatAed(bucket.aed)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#F1F3F5]">
                    <div
                      style={{ width: `${pct}%`, backgroundColor: meta.dotHex }}
                      className="h-full rounded-full"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Secondary Asymmetric Row: 7-col Recent Orders + 5-col Brand & Dubai Area Mix */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
            <div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Recent orders
              </h2>
              <p className="mt-0.5 text-xs font-normal text-[#6B7280]">
                Latest {recentSubmissions.length} of {submissions.length} orders
              </p>
            </div>
          </div>

          <div className="divide-y divide-[#E4E7EC]">
            {recentSubmissions.map((item) => {
              const img = getModelImage(item.modelId);
              const effAed = getEffectiveOfferAed(item);
              const loc = item.seller.address.area;
              const slotText = formatOrderSlot(item);

              return (
                <button
                  key={item.referenceCode}
                  type="button"
                  onClick={() => onInspect(item)}
                  className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-3 text-left transition-colors duration-150 hover:bg-[#F8F9FA] sm:flex-nowrap"
                >
                  <div className="flex min-w-0 items-center gap-3">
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
                      <p className="mt-0.5 truncate text-xs font-normal text-[#6B7280]">
                        {item.seller.fullName} · {loc} · {slotText} ·{' '}
                        {formatRelativeTime(item.createdAtIso)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <SubmissionStatusBadge status={item.status} compact />
                    <span className="min-w-[84px] text-right font-mono text-xs font-medium text-[#111827] tabular-nums">
                      {effAed > 0 ? formatAed(effAed) : 'Quote'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-[#E4E7EC] bg-white p-5 lg:col-span-5">
          <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
            Brand and Dubai area mix
          </h2>
          <p className="mt-1 text-xs font-normal text-[#6B7280]">
            Active intake ranked by payout value
          </p>

          <div className="mt-4 space-y-3">
            {analytics.topBrands.map((b) => {
              const widthPct = Math.max(4, Math.round((b.aed / maxBrandAed) * 100));
              return (
                <div key={b.name}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-[#111827]">
                      {b.name}{' '}
                      <span className="font-mono font-normal text-[#6B7280]">
                        ({b.units} unit{b.units === 1 ? '' : 's'})
                      </span>
                    </span>
                    <span className="shrink-0 font-mono font-medium text-[#111827] tabular-nums">
                      {b.aed > 0 ? formatAed(b.aed) : 'Quote'}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#F1F3F5]">
                    <div
                      style={{ width: `${widthPct}%` }}
                      className="h-full rounded-full bg-[#0E74B0]"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 border-t border-[#E4E7EC] pt-4">
            <p className="text-xs font-medium text-[#6B7280]">Top Dubai areas</p>
            <ul className="mt-2 space-y-2">
              {analytics.topAreas.map((em) => (
                <li
                  key={em.name}
                  className="flex items-center justify-between text-xs text-[#4B5563]"
                >
                  <span className="font-medium text-[#111827]">{em.name}</span>
                  <span className="font-mono font-normal text-[#6B7280] tabular-nums">
                    {em.orders} order{em.orders === 1 ? '' : 's'} · {em.units} unit
                    {em.units === 1 ? '' : 's'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
};
