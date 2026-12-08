import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  MapPin,
  Phone,
  Printer,
  Truck,
} from 'lucide-react';
import { UAE_EMIRATES } from '../../data/catalog';
import { PICKUP_SLOT_LABELS } from '../../lib/adminMetadata';
import { formatAed } from '../../lib/valuationEngine';
import { getEffectiveOfferAed, getKnownCouriers } from '../../services/submissionService';
import type { PickupSlot, SellSubmissionRecord, SubmissionStatus } from '../../types/buyback';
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

const SLOT_ORDER: PickupSlot[] = ['today-evening', 'tomorrow-morning', 'tomorrow-evening'];

export const AdminPickupTab: React.FC<AdminPickupTabProps> = ({
  submissions,
  onInspect,
  onAssignCourier,
  onQuickStatusChange,
}) => {
  const [emirateFilter, setEmirateFilter] = useState<string>('all');
  const [unassignedOnly, setUnassignedOnly] = useState<boolean>(false);
  const [includeClosed, setIncludeClosed] = useState<boolean>(false);
  const [courierDrafts, setCourierDrafts] = useState<Record<string, string>>({});

  const knownCouriers = useMemo(() => getKnownCouriers(submissions), [submissions]);

  const grouped = useMemo(() => {
    const map: Record<PickupSlot, SellSubmissionRecord[]> = {
      'today-evening': [],
      'tomorrow-morning': [],
      'tomorrow-evening': [],
    };

    for (const item of submissions) {
      if (!includeClosed && (item.status === 'completed' || item.status === 'cancelled')) {
        continue;
      }
      if (unassignedOnly && (item.assignedCourier ?? '').trim() !== '') {
        continue;
      }
      const loc = item.saleDetails.emirate ?? item.account.tradeLicenseEmirate;
      if (emirateFilter !== 'all' && loc !== emirateFilter) continue;

      const slot = item.saleDetails.pickupSlot;
      if (map[slot]) {
        map[slot].push(item);
      }
    }

    return map;
  }, [submissions, emirateFilter, unassignedOnly, includeClosed]);

  const totalVisible =
    grouped['today-evening'].length +
    grouped['tomorrow-morning'].length +
    grouped['tomorrow-evening'].length;

  return (
    <div className="space-y-4">
      <datalist id="pickup-known-couriers">
        {knownCouriers.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      {/* Logistics Filter Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E7EC] bg-white p-4">
        <div>
          <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
            UAE pickup and dispatch manifest
          </h2>
          <p className="mt-0.5 text-xs font-normal text-[#6B7280] tabular-nums">
            {totalVisible} scheduled consignment{totalVisible === 1 ? '' : 's'} across 3 windows
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter pickup schedule by emirate"
            value={emirateFilter}
            onChange={(e) => setEmirateFilter(e.target.value)}
            className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 text-xs font-medium text-[#111827] focus:border-[#0E74B0] focus:outline-none"
          >
            <option value="all">All emirates</option>
            {UAE_EMIRATES.map((em) => (
              <option key={em} value={em}>
                {em}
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

      {/* 3 Slot Columns */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {SLOT_ORDER.map((slot) => {
          const items = grouped[slot];
          const meta = PICKUP_SLOT_LABELS[slot];
          const routeUnits = items.reduce((sum, r) => sum + (r.saleDetails.quantity || 1), 0);
          const routeAed = items.reduce((sum, r) => sum + getEffectiveOfferAed(r), 0);

          return (
            <section
              key={slot}
              className="flex flex-col rounded-xl border border-[#E4E7EC] bg-white"
            >
              <div className="flex items-start justify-between border-b border-[#E4E7EC] px-4 py-3">
                <div>
                  <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                    {meta.label}
                  </h3>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-[#6B7280]">
                    <Clock className="h-4 w-4 text-[#6B7280]" strokeWidth={1.5} />
                    <span>{meta.window}</span>
                  </p>
                </div>
                <div className="text-right font-mono text-xs tabular-nums">
                  <p className="font-medium text-[#111827]">
                    {items.length} · {routeUnits}u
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
                    const loc = item.saleDetails.emirate ?? item.account.tradeLicenseEmirate;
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

                        <p className="mt-2 text-sm font-medium text-[#111827]">
                          {item.saleDetails.quantity > 1 ? `${item.saleDetails.quantity}× ` : ''}
                          {item.modelName}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-[#6B7280]">
                          {item.storage} · {item.saleDetails.imeiOrBatchRef}
                        </p>

                        <div className="mt-3 space-y-2 border-t border-[#E4E7EC] pt-3 text-xs">
                          <div className="flex items-start gap-2 text-[#111827]">
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#6B7280]" strokeWidth={1.5} />
                            <div>
                              <span className="font-medium">{loc}</span>
                              <p className="text-[#6B7280]">{item.account.registeredAddress}</p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between">
                            <span className="font-medium text-[#111827]">
                              {item.account.contactPerson}
                            </span>
                            <a
                              href={`tel:${item.account.contactPhone.replace(/\s+/g, '')}`}
                              className="inline-flex items-center gap-1 rounded-md border border-[#E4E7EC] bg-white px-2 py-0.5 font-mono text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                            >
                              <Phone className="h-3.5 w-3.5 text-[#6B7280]" strokeWidth={1.5} />
                              <span>Call</span>
                            </a>
                          </div>

                          {/* Inline Courier Assignment */}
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
                              className="h-8 min-w-0 flex-1 rounded-lg border border-[#E4E7EC] bg-white px-2 text-xs text-[#111827] focus:border-[#0E74B0] focus:outline-none"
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
                            {item.status === 'pending_pickup' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onQuickStatusChange(
                                    item.referenceCode,
                                    'inspecting',
                                    'Collected by courier; moved to QC inspection'
                                  )
                                }
                                className="btn-press inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#0E74B0] px-2.5 text-xs font-medium text-white hover:bg-[#0B5E90]"
                              >
                                <span>Start QC</span>
                                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                              </button>
                            )}

                            {item.status === 'inspecting' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onQuickStatusChange(
                                    item.referenceCode,
                                    'completed',
                                    'Inspection passed and order completed'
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
