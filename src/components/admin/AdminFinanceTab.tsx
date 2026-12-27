import React, { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { formatDateShort, triggerFileDownload } from '../../lib/adminMetadata';
import { formatAed } from '../../lib/valuationEngine';
import {
  exportFinanceCsv,
  getEffectiveOfferAed,
  getOrderMarginAed,
  getPayoutLabel,
} from '../../services/submissionService';
import type { PayoutStatus, SellSubmissionRecord } from '../../types/buyback';
import { OrderSerialStrip, PayoutStatusBadge, SubmissionStatusBadge } from './AdminStatusBadge';

type FinanceFilter = 'needs_payout' | 'processing' | 'paid' | 'all_active';

interface AdminFinanceTabProps {
  submissions: SellSubmissionRecord[];
  onInspectOrder: (record: SellSubmissionRecord) => void;
  onMarkPaid: (referenceCode: string, payoutReference: string) => void;
  onNotify: (message: string) => void;
}

export const AdminFinanceTab: React.FC<AdminFinanceTabProps> = ({
  submissions,
  onInspectOrder,
  onMarkPaid,
  onNotify,
}) => {
  const [filter, setFilter] = useState<FinanceFilter>('needs_payout');
  const [payingRef, setPayingRef] = useState<string | null>(null);
  const [bankRefInput, setBankRefInput] = useState<string>('');

  const metrics = useMemo(() => {
    let settledAed = 0;
    let settledOrders = 0;
    let pendingLiabilityAed = 0;
    let pendingCount = 0;
    let totalCostAed = 0;
    let totalUnits = 0;
    let totalMarginAed = 0;
    let marginOrderCount = 0;
    let marginResaleTotal = 0;

    const brandMap = new Map<
      string,
      { brand: string; payoutAed: number; marginAed: number; marginCount: number; units: number }
    >();

    for (const rec of submissions) {
      if (rec.status === 'cancelled') continue;
      const offer = getEffectiveOfferAed(rec);
      const qty = rec.saleDetails.quantity || 1;
      const payoutStatus: PayoutStatus = rec.payoutStatus ?? 'unpaid';

      totalCostAed += offer;
      totalUnits += qty;

      if (payoutStatus === 'paid') {
        settledAed += offer;
        settledOrders += 1;
      } else {
        pendingLiabilityAed += offer;
        pendingCount += 1;
      }

      const margin = getOrderMarginAed(rec);
      if (margin !== null && typeof rec.expectedResaleAed === 'number') {
        totalMarginAed += margin;
        marginResaleTotal += rec.expectedResaleAed;
        marginOrderCount += 1;
      }

      const prev = brandMap.get(rec.brandName) ?? {
        brand: rec.brandName,
        payoutAed: 0,
        marginAed: 0,
        marginCount: 0,
        units: 0,
      };
      brandMap.set(rec.brandName, {
        brand: rec.brandName,
        payoutAed: prev.payoutAed + offer,
        marginAed: prev.marginAed + (margin ?? 0),
        marginCount: prev.marginCount + (margin !== null ? 1 : 0),
        units: prev.units + qty,
      });
    }

    const avgUnitCost = totalUnits > 0 ? Math.round(totalCostAed / totalUnits) : 0;
    const avgMarginPct =
      marginResaleTotal > 0 ? Math.round((totalMarginAed / marginResaleTotal) * 100) : 0;

    return {
      settledAed,
      settledOrders,
      pendingLiabilityAed,
      pendingCount,
      avgUnitCost,
      totalUnits,
      totalMarginAed,
      marginOrderCount,
      avgMarginPct,
      brandBreakdown: Array.from(brandMap.values()).sort((a, b) => b.payoutAed - a.payoutAed),
    };
  }, [submissions]);

  const queueRows = useMemo(() => {
    return submissions.filter((rec) => {
      if (rec.status === 'cancelled') return false;
      const pStatus = rec.payoutStatus ?? 'unpaid';
      if (filter === 'needs_payout') {
        return pStatus !== 'paid' && getEffectiveOfferAed(rec) > 0;
      }
      if (filter === 'processing') return pStatus === 'processing';
      if (filter === 'paid') return pStatus === 'paid';
      return true;
    });
  }, [submissions, filter]);

  const handleExportAccounting = () => {
    const csv = exportFinanceCsv(queueRows);
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      `arsouq-accounting-${filter}-${dateStamp}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
    onNotify(`Exported ${queueRows.length} ledger rows to CSV`);
  };

  const handleCopyIban = async (e: React.MouseEvent, iban: string) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(iban);
      onNotify('IBAN copied');
    } catch {
      onNotify(`IBAN: ${iban}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* 4 Pure Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B7280]">Settled payouts</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#047857] tabular-nums">
            {formatAed(metrics.settledAed)}
          </p>
          <p className="mt-1 font-mono text-xs text-[#6B7280] tabular-nums">
            {metrics.settledOrders} order{metrics.settledOrders === 1 ? '' : 's'} settled
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B7280]">Pending liability</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#111827] tabular-nums">
            {formatAed(metrics.pendingLiabilityAed)}
          </p>
          <p className="mt-1 font-mono text-xs text-[#6B7280] tabular-nums">
            {metrics.pendingCount} unpaid or processing
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B7280]">Average unit cost</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#111827] tabular-nums">
            {formatAed(metrics.avgUnitCost)}
          </p>
          <p className="mt-1 font-mono text-xs text-[#6B7280] tabular-nums">
            Across {metrics.totalUnits} active unit{metrics.totalUnits === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <p className="text-xs font-medium text-[#6B7280]">Tracked gross margin</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#0B6499] tabular-nums">
            {formatAed(metrics.totalMarginAed)}
          </p>
          <p className="mt-1 font-mono text-xs text-[#6B7280] tabular-nums">
            {metrics.marginOrderCount > 0
              ? `${metrics.avgMarginPct}% margin across ${metrics.marginOrderCount} orders`
              : 'Add resale target in drawer'}
          </p>
        </div>
      </div>

      {/* Settlement Queue Controls + Table */}
      <section className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E7EC] px-5 py-4">
          <div
            role="group"
            aria-label="Settlement queue filter"
            className="flex flex-wrap gap-1.5"
          >
            {(
              [
                { id: 'needs_payout', label: 'Needs payout' },
                { id: 'processing', label: 'Processing' },
                { id: 'paid', label: 'Paid' },
                { id: 'all_active', label: 'All active' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                  filter === tab.id
                    ? 'bg-[#111827] text-white'
                    : 'border border-[#E4E7EC] bg-[#F8F9FA] text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportAccounting}
            disabled={queueRows.length === 0}
            className="btn-press inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
            <span>Export accounting CSV</span>
          </button>
        </div>

        {queueRows.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#6B7280]">
            No consignments in this payout view
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-xs font-medium text-[#6B7280]">
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer &amp; payout</th>
                  <th className="px-4 py-3">Device</th>
                  <th className="px-4 py-3 text-right">Payout</th>
                  <th className="px-4 py-3 text-right">Est. margin</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Settlement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] text-xs">
                {queueRows.map((item) => {
                  const effAed = getEffectiveOfferAed(item);
                  const margin = getOrderMarginAed(item);
                  const isPayingThis = payingRef === item.referenceCode;
                  const isPaid = (item.payoutStatus ?? 'unpaid') === 'paid';

                  return (
                    <tr
                      key={item.referenceCode}
                      onClick={() => onInspectOrder(item)}
                      className="cursor-pointer transition-colors duration-150 hover:bg-[#F8F9FA]"
                    >
                      <td className="px-4 py-3 align-top">
                        <OrderSerialStrip record={item} />
                        <p className="mt-1 text-[11px] text-[#6B7280]">
                          {formatDateShort(item.createdAtIso)}
                        </p>
                      </td>

                      <td className="px-4 py-3 align-top">
                        <p className="font-medium text-[#111827]">{item.seller.fullName}</p>
                        {item.payout.method === 'bank' && item.payout.iban ? (
                          <button
                            type="button"
                            onClick={(e) => handleCopyIban(e, item.payout.iban!)}
                            className="mt-0.5 inline-flex cursor-pointer items-center gap-1 font-mono text-[11px] text-[#6B7280] hover:text-[#111827]"
                            title="Copy full IBAN"
                          >
                            <span>{getPayoutLabel(item.payout)}</span>
                            <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </button>
                        ) : (
                          <p className="mt-0.5 text-[11px] text-[#6B7280]">
                            {getPayoutLabel(item.payout)}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top">
                        <p className="font-medium text-[#111827]">
                          {item.saleDetails.quantity > 1 ? `${item.saleDetails.quantity}Ã— ` : ''}
                          {item.modelName}
                        </p>
                        <div className="mt-1">
                          <SubmissionStatusBadge status={item.status} compact />
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right align-top font-mono font-medium text-[#111827] tabular-nums">
                        {effAed > 0 ? formatAed(effAed) : 'Quote'}
                      </td>

                      <td className="px-4 py-3 text-right align-top font-mono tabular-nums">
                        {margin !== null ? (
                          <span className={margin >= 0 ? 'text-[#047857]' : 'text-[#B91C1C]'}>
                            {margin >= 0 ? `+${formatAed(margin)}` : formatAed(margin)}
                          </span>
                        ) : (
                          <span className="text-[#6B7280]">â€”</span>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top">
                        <PayoutStatusBadge status={item.payoutStatus} />
                        {item.payoutReference && (
                          <p className="mt-1 font-mono text-[11px] text-[#6B7280]">
                            {item.payoutReference}
                          </p>
                        )}
                      </td>

                      <td
                        className="px-4 py-3 text-right align-top"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isPaid ? (
                          <span className="font-mono text-xs text-[#047857]">Settled</span>
                        ) : isPayingThis ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <input
                              type="text"
                              value={bankRefInput}
                              onChange={(e) => setBankRefInput(e.target.value)}
                              placeholder="Cash receipt / Bank ref"
                              aria-label="Bank transfer reference"
                              className="h-8 w-32 rounded-lg border border-[#E4E7EC] bg-white px-2 font-mono text-xs text-[#111827] focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                onMarkPaid(item.referenceCode, bankRefInput.trim());
                                setPayingRef(null);
                                setBankRefInput('');
                              }}
                              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#047857] px-2.5 text-xs font-medium text-white hover:bg-[#065F46]"
                            >
                              <Check className="h-4 w-4" strokeWidth={1.5} />
                              <span>Confirm</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setPayingRef(null)}
                              className="h-8 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-2 text-xs text-[#6B7280]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setPayingRef(item.referenceCode);
                              setBankRefInput(item.payoutReference ?? '');
                            }}
                            className="btn-press h-8 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0] hover:text-[#0B6499]"
                          >
                            Mark paid
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Payout & Margin by Brand Summary */}
      {metrics.brandBreakdown.length > 0 && (
        <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
            Payout and margin by brand
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {metrics.brandBreakdown.map((row) => (
              <div
                key={row.brand}
                className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#111827]">{row.brand}</span>
                  <span className="font-mono text-[#6B7280] tabular-nums">
                    {row.units} unit{row.units === 1 ? '' : 's'}
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-sm font-semibold text-[#111827] tabular-nums">
                  {formatAed(row.payoutAed)}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[#047857] tabular-nums">
                  {row.marginCount > 0 ? `+${formatAed(row.marginAed)} margin` : 'No resale target'}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
