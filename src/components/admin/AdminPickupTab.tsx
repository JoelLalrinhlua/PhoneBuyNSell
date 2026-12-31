import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  MapPin,
  MessageSquareText,
  Phone,
  Printer,
  Truck,
} from 'lucide-react';
import { formatWindowShort } from '../../lib/adminMetadata';
import { formatUaeMobile } from '../../lib/phone';
import { getDayLabel, toLocalDateKey } from '../../lib/pickupSlots';
import { formatAed } from '../../lib/valuationEngine';
import {
  getEffectiveOfferAed,
  getKnownCouriers,
  getPayoutLabel,
} from '../../services/submissionService';
import { formatAddress } from '../../services/userService';
import type { SellSubmissionRecord, SubmissionStatus } from '../../types/buyback';
import { OrderSerialStrip, SubmissionStatusBadge } from './AdminStatusBadge';

interface AdminPickupTabProps {
  submissions: SellSubmissionRecord[];
  onInspect: (record: SellSubmissionRecord) => void;
  onAssignCourier: (referenceCode: string, courier: string) => void;
  onQuickStatusChange: (
    referenceCode: string,
    nextStatus: SubmissionStatus,
    note: string
  ) => void;
}

type DayBucket = 'today' | 'tomorrow' | 'upcoming';

const BUCKET_META: Record<DayBucket, { title: string; subtitle: string }> = {
  today: { title: 'Today', subtitle: 'Same-day pickup & shipping dispatch' },
  tomorrow: { title: 'Tomorrow', subtitle: 'Next-day route plan' },
  upcoming: { title: 'Upcoming & other', subtitle: 'Scheduled later dates' },
};

export const AdminPickupTab: React.FC<AdminPickupTabProps> = ({
  submissions,
  onInspect,
  onAssignCourier,
  onQuickStatusChange,
}) => {
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [unassignedOnly, setUnassignedOnly] = useState<boolean>(false);
  const [includeClosed, setIncludeClosed] = useState<boolean>(false);
  const [courierDrafts, setCourierDrafts] = useState<Record<string, string>>({});

  const knownCouriers = useMemo(() => getKnownCouriers(submissions), [submissions]);

  const availableLocations = useMemo(() => {
    const set = new Set<string>();
    for (const item of submissions) {
      const loc = item.collectionDetails?.area ?? item.seller.address.area;
      if (loc) set.add(loc);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [submissions]);

  const { todayKey, tomorrowKey } = useMemo(() => {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    return { todayKey: toLocalDateKey(today), tomorrowKey: toLocalDateKey(tomorrow) };
  }, []);

  const grouped = useMemo(() => {
    const map: Record<DayBucket, SellSubmissionRecord[]> = {
      today: [],
      tomorrow: [],
      upcoming: [],
    };

    for (const item of submissions) {
      if (!includeClosed && (item.status === 'completed' || item.status === 'cancelled')) {
        continue;
      }
      if (unassignedOnly && (item.assignedCourier ?? '').trim() !== '') {
        continue;
      }
      if (areaFilter !== 'all' && (item.collectionDetails?.area ?? item.seller.address.area) !== areaFilter) continue;

      const d = item.collectionDetails?.preferredDate || item.saleDetails.pickupDate || '';
      if (d === todayKey) map.today.push(item);
      else if (d === tomorrowKey) map.tomorrow.push(item);
      else map.upcoming.push(item);
    }

    const sorter = (a: SellSubmissionRecord, b: SellSubmissionRecord) => {
      const da = a.collectionDetails?.preferredDate || a.saleDetails.pickupDate || '9999-99-99';
      const db = b.collectionDetails?.preferredDate || b.saleDetails.pickupDate || '9999-99-99';
      const cmp = da.localeCompare(db);
      if (cmp !== 0) return cmp;
      const wa = a.collectionDetails?.preferredWindow || a.saleDetails.pickupWindow || 'morning';
      const wb = b.collectionDetails?.preferredWindow || b.saleDetails.pickupWindow || 'morning';
      if (wa === wb) return 0;
      return wa === 'morning' ? -1 : 1;
    };

    map.today.sort(sorter);
    map.tomorrow.sort(sorter);
    map.upcoming.sort(sorter);

    return map;
  }, [submissions, areaFilter, unassignedOnly, includeClosed, todayKey, tomorrowKey]);

  const totalVisible = grouped.today.length + grouped.tomorrow.length + grouped.upcoming.length;

  return (
    <div className="space-y-4">
      <datalist id="pickup-known-couriers">
        {knownCouriers.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      {/* Filter Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E7EC] bg-white p-4">
        <div>
          <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
            Pickup and shipping schedule
          </h2>
          <p className="mt-0.5 text-xs font-normal text-[#6B7280] tabular-nums">
            {totalVisible} scheduled pickup{totalVisible === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter pickup schedule by location"
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
            className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 text-xs font-medium text-[#111827] focus:border-[#0E74B0]"
          >
            <option value="all">All locations</option>
            {availableLocations.map((area) => (
              <option key={area} value={area}>
                {area}
              </option>
            ))}
          </select>

          <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 text-xs font-medium text-[#111827]">
            <input
              type="checkbox"
              checked={unassignedOnly}
              onChange={(e) => setUnassignedOnly(e.target.checked)}
              className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
            />
            <span>Unassigned only</span>
          </label>

          <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 text-xs font-medium text-[#111827]">
            <input
              type="checkbox"
              checked={includeClosed}
              onChange={(e) => setIncludeClosed(e.target.checked)}
              className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
            />
            <span>Include closed</span>
          </label>

          <button
            type="button"
            onClick={() => window.print()}
            className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
          >
            <Printer className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
            <span>Print manifest</span>
          </button>
        </div>
      </div>

      {/* 3 Day Columns */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {(['today', 'tomorrow', 'upcoming'] as const).map((bucket) => {
          const items = grouped[bucket];
          const meta = BUCKET_META[bucket];
          const routeUnits = items.reduce((sum, r) => sum + (r.saleDetails.quantity || 1), 0);
          const routeAed = items.reduce((sum, r) => sum + getEffectiveOfferAed(r), 0);

          return (
            <section
              key={bucket}
              className="flex flex-col rounded-xl border border-[#E4E7EC] bg-white"
            >
              <div className="flex items-start justify-between border-b border-[#E4E7EC] px-4 py-3">
                <div>
                  <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                    {meta.title}
                  </h3>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-[#6B7280]">
                    <Clock className="h-4 w-4 text-[#6B7280]" strokeWidth={1.5} />
                    <span>{meta.subtitle}</span>
                  </p>
                </div>
                <div className="text-right font-mono text-xs tabular-nums">
                  <p className="font-medium text-[#111827]">
                    {items.length} Ã‚· {routeUnits}u
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6B7280]">{formatAed(routeAed)}</p>
                </div>
              </div>

              <div className="flex-1 space-y-3 p-4">
                {items.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#E4E7EC] bg-[#F8F9FA] px-4 py-8 text-center text-xs text-[#6B7280]">
                    No pickups in this window
                  </div>
                ) : (
                  items.map((item) => {
                    const effAed = getEffectiveOfferAed(item);
                    const draftVal =
                      courierDrafts[item.referenceCode] ?? item.assignedCourier ?? '';

                    return (
                      <article
                        key={item.referenceCode}
                        className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-4 transition-colors duration-150 hover:border-[#0E74B0]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <OrderSerialStrip record={item} />
                          <SubmissionStatusBadge status={item.status} compact />
                        </div>

                        {(item.collectionDetails?.preferredDate || item.saleDetails.pickupDate) && (
                          <p className="mt-2 inline-flex items-center rounded border border-[#BAE0F5] bg-[#EFF7FC] px-2 py-0.5 font-mono text-[10.5px] font-medium text-[#0B6499]">
                            {getDayLabel(item.collectionDetails?.preferredDate || item.saleDetails.pickupDate!)}
                            {(item.collectionDetails?.preferredWindow || item.saleDetails.pickupWindow)
                              ? ` · ${formatWindowShort((item.collectionDetails?.preferredWindow || item.saleDetails.pickupWindow)!)}`
                              : ''}
                          </p>
                        )}

                        <p className="mt-2 text-sm font-medium text-[#111827]">
                          {item.items && item.items.length > 1
                            ? `${item.items.length} phone models (${item.valuation.quantity} units)`
                            : `${item.saleDetails.quantity > 1 ? `${item.saleDetails.quantity}Ãƒ— ` : ''}${item.modelName}`}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-[#6B7280]">
                          {item.storage}
                          {item.collectionDetails?.shopNumber
                            ? ` Ã‚· Shop ${item.collectionDetails.shopNumber}`
                            : ''}
                        </p>

                        {item.inspectionRemarks && (
                          <div
                            title={item.inspectionRemarks}
                            className="mt-2 flex items-start gap-1.5 rounded-md border border-[#F3D9B1] bg-[#FEF9F2] px-2.5 py-1.5 text-[11px] leading-snug text-[#92400E]"
                          >
                            <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span className="whitespace-pre-wrap">{item.inspectionRemarks}</span>
                          </div>
                        )}

                        <div className="mt-3 space-y-2 border-t border-[#E4E7EC] pt-3 text-xs">
                          <div className="flex items-start gap-2 text-[#111827]">
                            <MapPin
                              className="mt-0.5 h-4 w-4 shrink-0 text-[#6B7280]"
                              strokeWidth={1.5}
                            />
                            <div>
                              <span className="font-medium">{item.seller.address.area}</span>
                              <p className="text-[#6B7280]">{formatAddress(item.seller.address)}</p>
                              {item.collectionDetails?.mapsUrl && (
                                <a
                                  href={item.collectionDetails.mapsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="no-print mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B6499] hover:underline"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  Open in Google Maps
                                </a>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-medium text-[#111827]">{item.seller.fullName}</p>
                              <p className="text-[11px] text-[#6B7280]">
                                {getPayoutLabel(item.payout)}
                              </p>
                            </div>
                            {item.seller.phoneE164 && (
                              <a
                                href={`tel:${item.seller.phoneE164}`}
                                className="inline-flex items-center gap-1 rounded-md border border-[#E4E7EC] bg-white px-2 py-0.5 font-mono text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                                title={formatUaeMobile(item.seller.phoneE164)}
                              >
                                <Phone className="h-3.5 w-3.5 text-[#6B7280]" strokeWidth={1.5} />
                                <span>Call</span>
                              </a>
                            )}
                          </div>

                          <div className="no-print flex items-center gap-1.5 pt-1">
                            <Truck className="h-4 w-4 shrink-0 text-[#6B7280]" strokeWidth={1.5} />
                            <input
                              type="text"
                              value={draftVal}
                              onChange={(e) =>
                                setCourierDrafts((prev) => ({
                                  ...prev,
                                  [item.referenceCode]: e.target.value,
                                }))
                              }
                              list="pickup-known-couriers"
                              placeholder="Assign driver"
                              aria-label={`Assign courier for ${item.referenceCode}`}
                              className="h-8 min-w-0 flex-1 rounded-lg border border-[#E4E7EC] bg-white px-2 text-xs text-[#111827] focus:border-[#0E74B0]"
                            />
                            <button
                              type="button"
                              disabled={draftVal.trim() === (item.assignedCourier ?? '')}
                              onClick={() => onAssignCourier(item.referenceCode, draftVal.trim())}
                              className="h-8 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs font-medium text-[#111827] hover:border-[#0E74B0] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Assign
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7EC] pt-3">
                          <span className="font-mono text-xs font-semibold text-[#111827] tabular-nums">
                            {effAed > 0 ? formatAed(effAed) : 'Quote needed'}
                          </span>

                          <div className="no-print flex items-center gap-1.5">
                            {(item.status === 'new_inquiry' || item.status === 'contacted') && (
                              <button
                                type="button"
                                onClick={() =>
                                  onQuickStatusChange(
                                    item.referenceCode,
                                    'collection_arranged',
                                    'Collection arranged with customer'
                                  )
                                }
                                className="btn-press inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#0E74B0] px-2.5 text-xs font-medium text-white hover:bg-[#0B5E90]"
                              >
                                <span>Arrange</span>
                                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                              </button>
                            )}

                            {item.status === 'collection_arranged' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onQuickStatusChange(
                                    item.referenceCode,
                                    'completed',
                                    'Phone collected and inquiry completed'
                                  )
                                }
                                className="btn-press inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#047857] px-2.5 text-xs font-medium text-white hover:bg-[#065F46]"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                                <span>Complete</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onInspect(item)}
                              className="btn-press inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                            >
                              <Eye className="h-3.5 w-3.5 text-[#4B5563]" strokeWidth={1.5} />
                              <span>Inspect</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
