import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  IdCard,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Printer,
  ShieldCheck,
  Smartphone,
  Trash2,
  Truck,
  User,
  X,
} from 'lucide-react';
import {
  buildWhatsAppUrl,
  formatDateTime,
  formatOrderSlot,
  getConditionTierMeta,
  getModelImage,
  STATUS_META,
  SUBMISSION_STATUS_ORDER,
} from '../../lib/adminMetadata';
import { formatUaeMobile } from '../../lib/phone';
import { formatAed } from '../../lib/valuationEngine';
import { getEffectiveOfferAed, getPayoutLabel } from '../../services/submissionService';
import { formatAddress } from '../../services/userService';
import type {
  PayoutStatus,
  SellSubmissionRecord,
  SubmissionStatus,
} from '../../types/buyback';
import {
  ConditionPill,
  OrderSerialStrip,
  PayoutStatusBadge,
  SubmissionStatusBadge,
} from './AdminStatusBadge';

interface SubmissionDetailDrawerProps {
  record: SellSubmissionRecord | null;
  knownCouriers?: string[];
  onClose: () => void;
  onSave: (
    referenceCode: string,
    patch: Partial<SellSubmissionRecord>,
    historyNote?: string
  ) => void;
  onDelete: (referenceCode: string) => void;
  onViewCustomer?: (userId: string) => void;
  onNotify: (message: string) => void;
}

export const SubmissionDetailDrawer: React.FC<SubmissionDetailDrawerProps> = (props) => {
  if (!props.record) return null;
  return (
    <SubmissionDetailDrawerContent
      key={`${props.record.referenceCode}-${props.record.updatedAtIso ?? ''}`}
      {...props}
      record={props.record}
    />
  );
};

interface SubmissionDetailDrawerContentProps
  extends Omit<SubmissionDetailDrawerProps, 'record'> {
  record: SellSubmissionRecord;
}

const SubmissionDetailDrawerContent: React.FC<SubmissionDetailDrawerContentProps> = ({
  record,
  knownCouriers = [],
  onClose,
  onSave,
  onDelete,
  onViewCustomer,
  onNotify,
}) => {
  const [status, setStatus] = useState<SubmissionStatus>(record.status);
  const [adminOfferInput, setAdminOfferInput] = useState<string>(
    typeof record.adminFinalOfferAed === 'number' ? String(record.adminFinalOfferAed) : ''
  );
  const [expectedResaleInput, setExpectedResaleInput] = useState<string>(
    typeof record.expectedResaleAed === 'number' ? String(record.expectedResaleAed) : ''
  );
  const [assignedCourier, setAssignedCourier] = useState<string>(record.assignedCourier ?? '');
  const [payoutStatus, setPayoutStatus] = useState<PayoutStatus>(record.payoutStatus ?? 'unpaid');
  const [payoutReference, setPayoutReference] = useState<string>(record.payoutReference ?? '');
  const [idVerified, setIdVerified] = useState<boolean>(Boolean(record.idVerified));
  const [imeiVerified, setImeiVerified] = useState<boolean>(Boolean(record.imeiVerified));
  const [activationLockOff, setActivationLockOff] = useState<boolean>(
    Boolean(record.activationLockOff)
  );
  const [dataErased, setDataErased] = useState<boolean>(Boolean(record.dataErased));
  const [internalNotes, setInternalNotes] = useState<string>(record.internalNotes ?? '');
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const modelImage = getModelImage(record.modelId);
  const tierMeta = getConditionTierMeta(record.conditionId);
  const pickupLocation = record.seller.address.area;
  const slotText = formatOrderSlot(record);

  const parsedOfferNum =
    adminOfferInput.trim() === '' ? undefined : Math.max(0, Math.round(Number(adminOfferInput)));
  const isOfferValid =
    adminOfferInput.trim() === '' ||
    (!Number.isNaN(Number(adminOfferInput)) && Number(adminOfferInput) >= 0);

  const parsedResaleNum =
    expectedResaleInput.trim() === ''
      ? undefined
      : Math.max(0, Math.round(Number(expectedResaleInput)));
  const isResaleValid =
    expectedResaleInput.trim() === '' ||
    (!Number.isNaN(Number(expectedResaleInput)) && Number(expectedResaleInput) >= 0);

  const isDirty =
    status !== record.status ||
    parsedOfferNum !== record.adminFinalOfferAed ||
    parsedResaleNum !== record.expectedResaleAed ||
    assignedCourier !== (record.assignedCourier ?? '') ||
    payoutStatus !== (record.payoutStatus ?? 'unpaid') ||
    payoutReference !== (record.payoutReference ?? '') ||
    idVerified !== Boolean(record.idVerified) ||
    imeiVerified !== Boolean(record.imeiVerified) ||
    activationLockOff !== Boolean(record.activationLockOff) ||
    dataErased !== Boolean(record.dataErased) ||
    internalNotes !== (record.internalNotes ?? '');

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      onNotify(`${label} copied`);
      window.setTimeout(() => setCopiedField(null), 1600);
    } catch {
      onNotify(`Copy failed — ${value}`);
    }
  };

  const handleSaveChanges = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOfferValid || !isResaleValid) return;

    const notesChanged = internalNotes !== (record.internalNotes ?? '');
    const offerChanged = parsedOfferNum !== record.adminFinalOfferAed;

    let noteSummary: string | undefined;
    if (status !== record.status) {
      noteSummary = `Status updated to ${STATUS_META[status].label}`;
    } else if (offerChanged && typeof parsedOfferNum === 'number') {
      noteSummary = `Admin final offer set to ${formatAed(parsedOfferNum)}`;
    } else if (notesChanged) {
      noteSummary = 'Internal QC notes updated';
    }

    onSave(
      record.referenceCode,
      {
        status,
        adminFinalOfferAed: parsedOfferNum,
        expectedResaleAed: parsedResaleNum,
        assignedCourier: assignedCourier.trim() || undefined,
        payoutStatus,
        payoutReference: payoutReference.trim() || undefined,
        idVerified,
        imeiVerified,
        activationLockOff,
        dataErased,
        internalNotes: internalNotes.trim() || undefined,
      },
      noteSummary
    );
  };

  const estimateTotal = record.valuation.finalEstimateAed;
  const effectiveOfferPreview =
    typeof parsedOfferNum === 'number' && !Number.isNaN(parsedOfferNum)
      ? parsedOfferNum
      : estimateTotal;
  const offerDelta =
    typeof parsedOfferNum === 'number' && !record.valuation.isAgentQuote
      ? parsedOfferNum - estimateTotal
      : null;

  const projectedMarginAed =
    typeof parsedResaleNum === 'number' &&
    !Number.isNaN(parsedResaleNum) &&
    effectiveOfferPreview > 0
      ? parsedResaleNum - effectiveOfferPreview
      : null;
  const projectedMarginPct =
    projectedMarginAed !== null && parsedResaleNum && parsedResaleNum > 0
      ? Math.round((projectedMarginAed / parsedResaleNum) * 100)
      : null;

  const quotedAmountForWhatsapp =
    effectiveOfferPreview > 0 ? formatAed(effectiveOfferPreview) : null;
  const whatsappMessage = quotedAmountForWhatsapp
    ? `Hello ${record.seller.fullName}, regarding your arsouq order ${record.referenceCode} (${record.modelName}): our valuation offer is ${quotedAmountForWhatsapp}. Reply to confirm pickup in ${pickupLocation}, Dubai.`
    : `Hello ${record.seller.fullName}, regarding your arsouq order ${record.referenceCode} (${record.modelName}).`;

  const whatsappUrl = record.seller.phoneE164
    ? buildWhatsAppUrl(record.seller.phoneE164, whatsappMessage)
    : '#';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect submission ${record.referenceCode}`}
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div
        onClick={onClose}
        className="backdrop-fade fixed inset-0 bg-[#111317]/50 backdrop-blur-[1px]"
      />

      <div className="sheet-enter relative z-10 flex h-full w-full max-w-2xl flex-col bg-[#F8F9FA] shadow-xl sm:rounded-l-2xl">
        {/* Clean Settlement Slip Header */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E4E7EC] bg-white px-6 py-4 sm:rounded-tl-2xl">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <OrderSerialStrip record={record} />
              <button
                type="button"
                onClick={() => copyText('Reference code', record.referenceCode)}
                aria-label="Copy reference code"
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 text-xs font-medium text-[#4B5563] hover:text-[#111827]"
              >
                {copiedField === 'Reference code' ? (
                  <Check className="h-3.5 w-3.5 text-[#047857]" strokeWidth={1.5} />
                ) : (
                  <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                )}
              </button>
              <SubmissionStatusBadge status={record.status} compact />
              {record.isDemo && (
                <span className="font-mono text-[11px] font-normal text-[#6B7280]">Sample</span>
              )}
            </div>
            <p className="mt-1 text-xs font-normal text-[#6B7280]">
              Submitted {formatDateTime(record.createdAtIso)}
              {record.updatedAtIso && record.updatedAtIso !== record.createdAtIso
                ? ` · Updated ${formatDateTime(record.updatedAtIso)}`
                : ''}
            </p>
          </div>

          <div className="no-print flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              aria-label="Print order sheet"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#4B5563] transition-colors duration-150 hover:bg-[#F4F6F8] hover:text-[#111827]"
            >
              <Printer className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspection drawer"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#4B5563] transition-colors duration-150 hover:bg-[#F4F6F8] hover:text-[#111827]"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {/* 1. Device & Condition Specs */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-2">
                {modelImage ? (
                  <img
                    src={modelImage}
                    alt={record.modelName}
                    width={64}
                    height={64}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Smartphone className="h-5 w-5 text-[#6B7280]" strokeWidth={1.5} />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#6B7280]">{record.brandName}</p>
                  <ConditionPill conditionId={record.conditionId} title={record.conditionTitle} />
                </div>
                <h2 className="mt-1 font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#111827]">
                  {record.modelName}
                </h2>
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 text-[#111827]">
                    {record.storage}
                  </span>
                  <span className="rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 text-[#111827]">
                    {record.colorName || 'Standard'}
                  </span>
                  {record.quoteRef && (
                    <span className="rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 font-mono text-[#6B7280]">
                      {record.quoteRef}
                    </span>
                  )}
                  <span className="rounded-md border border-[#BAE0F5] bg-[#EFF7FC] px-2 py-0.5 font-mono font-medium text-[#0B6499] tabular-nums">
                    Qty {record.saleDetails.quantity}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#E4E7EC] pt-4 sm:grid-cols-2">
              <div className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3">
                <p className="text-xs font-normal text-[#6B7280]">IMEI or serial number</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs font-medium text-[#111827]">
                    {record.saleDetails.imeiOrSerial}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText('IMEI', record.saleDetails.imeiOrSerial)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#E4E7EC] bg-white px-2 py-0.5 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                  >
                    <Copy className="h-3.5 w-3.5 text-[#6B7280]" strokeWidth={1.5} />
                    <span>Copy</span>
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3">
                <p className="text-xs font-normal text-[#6B7280]">Declared condition</p>
                <p className="mt-1 text-xs font-medium text-[#111827]">{record.conditionTitle}</p>
                {tierMeta && (
                  <p className="mt-0.5 text-xs font-normal text-[#6B7280]">{tierMeta.summary}</p>
                )}
              </div>
            </div>

            {tierMeta && tierMeta.criteria.length > 0 && (
              <div className="mt-3 rounded-lg bg-[#F8F9FA] px-3 py-2.5">
                <p className="mb-1.5 text-xs font-medium text-[#6B7280]">Condition checklist</p>
                <ul className="grid grid-cols-1 gap-1 sm:grid-cols-3">
                  {tierMeta.criteria.map((item) => (
                    <li key={item} className="flex items-center gap-1.5 text-xs text-[#4B5563]">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0B6499]" strokeWidth={1.5} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* 2. Settlement & Margin Breakdown */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Settlement and margin ledger
              </h3>
              <PayoutStatusBadge status={record.payoutStatus} />
            </div>

            {record.valuation.lineItems.length > 0 ? (
              <dl className="mt-3 divide-y divide-[#E4E7EC] text-xs">
                {record.valuation.lineItems.map((line) => (
                  <div key={line.id} className="flex items-center justify-between gap-3 py-2">
                    <div>
                      <dt className="font-medium text-[#111827]">{line.label}</dt>
                      {line.detail && <dd className="text-[#6B7280]">{line.detail}</dd>}
                    </div>
                    <dd
                      className={`font-mono font-medium tabular-nums ${
                        line.kind === 'deduction' ? 'text-[#B91C1C]' : 'text-[#111827]'
                      }`}
                    >
                      {line.amountAed < 0
                        ? `-${formatAed(Math.abs(line.amountAed))}`
                        : formatAed(line.amountAed)}
                    </dd>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-[#6B7280]">
                    System estimate ({record.saleDetails.quantity} ×{' '}
                    {record.valuation.isAgentQuote
                      ? 'Agent quote'
                      : formatAed(record.valuation.unitEstimateAed)}
                    )
                  </dt>
                  <dd className="font-mono font-medium text-[#111827] tabular-nums">
                    {record.valuation.isAgentQuote
                      ? 'Quote required'
                      : formatAed(record.valuation.finalEstimateAed)}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="mt-3 rounded-lg border border-[#F3D9B1] bg-[#FEF9F2] px-3 py-2 text-xs text-[#B45309]">
                Unlisted device without automated base valuation. Set an admin offer below
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-4 py-3">
              <div>
                <span className="text-xs font-medium text-[#4B5563]">Effective payout</span>
                {projectedMarginAed !== null && (
                  <p className="mt-0.5 font-mono text-xs text-[#047857] tabular-nums">
                    Projected margin: {projectedMarginAed >= 0 ? '+' : ''}
                    {formatAed(projectedMarginAed)}
                    {projectedMarginPct !== null ? ` (${projectedMarginPct}%)` : ''}
                  </p>
                )}
              </div>
              <span className="font-mono text-lg font-semibold text-[#111827] tabular-nums">
                {getEffectiveOfferAed(record) > 0
                  ? formatAed(getEffectiveOfferAed(record))
                  : 'Quote needed'}
              </span>
            </div>
          </section>

          {/* 3. Operations & 3-Point QC Form */}
          <form
            onSubmit={handleSaveChanges}
            className="rounded-xl border border-[#E4E7EC] bg-white p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Operations and QC inspection
              </h3>
              {isDirty && (
                <span className="font-mono text-xs font-medium text-[#B45309]">
                  Unsaved changes
                </span>
              )}
            </div>

            <div className="mt-4">
              <span className="block text-xs font-medium text-[#4B5563]">Order status</span>
              <div className="mt-2 flex flex-wrap gap-2">
                {SUBMISSION_STATUS_ORDER.map((s) => {
                  const active = status === s;
                  const meta = STATUS_META[s];
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatus(s)}
                      className={`btn-press inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                        active
                          ? 'border-[#0E74B0] bg-[#0E74B0] text-white'
                          : 'border-[#E4E7EC] bg-[#F8F9FA] text-[#4B5563] hover:border-[#0E74B0] hover:text-[#111827]'
                      }`}
                    >
                      <span
                        style={{ backgroundColor: active ? '#FFFFFF' : meta.dotHex }}
                        className="h-1.5 w-1.5 rounded-full"
                      />
                      <span>{meta.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="admin-final-offer"
                    className="block text-xs font-medium text-[#4B5563]"
                  >
                    Admin final offer (AED)
                  </label>
                  {adminOfferInput !== '' && (
                    <button
                      type="button"
                      onClick={() => setAdminOfferInput('')}
                      className="cursor-pointer text-xs font-medium text-[#0B6499] hover:underline"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <input
                  id="admin-final-offer"
                  type="number"
                  min={0}
                  step={10}
                  value={adminOfferInput}
                  onChange={(e) => setAdminOfferInput(e.target.value)}
                  placeholder={
                    record.valuation.isAgentQuote
                      ? 'Enter AED quote'
                      : `Estimate: ${estimateTotal}`
                  }
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm text-[#111827] tabular-nums focus:border-[#0E74B0] focus:outline-none"
                />
                {offerDelta !== null && (
                  <p
                    className={`mt-1 font-mono text-[11px] tabular-nums ${
                      offerDelta === 0
                        ? 'text-[#6B7280]'
                        : offerDelta > 0
                          ? 'text-[#047857]'
                          : 'text-[#B45309]'
                    }`}
                  >
                    {offerDelta >= 0
                      ? `+${formatAed(offerDelta)}`
                      : `-${formatAed(Math.abs(offerDelta))}`}{' '}
                    vs system estimate
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="admin-expected-resale"
                  className="block text-xs font-medium text-[#4B5563]"
                >
                  Expected resale (AED)
                </label>
                <input
                  id="admin-expected-resale"
                  type="number"
                  min={0}
                  step={10}
                  value={expectedResaleInput}
                  onChange={(e) => setExpectedResaleInput(e.target.value)}
                  placeholder="Optional resale target"
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm text-[#111827] tabular-nums focus:border-[#0E74B0] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="assigned-courier"
                  className="block text-xs font-medium text-[#4B5563]"
                >
                  Assigned courier
                </label>
                <div className="relative mt-1.5">
                  <Truck
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
                    strokeWidth={1.5}
                  />
                  <input
                    id="assigned-courier"
                    type="text"
                    value={assignedCourier}
                    onChange={(e) => setAssignedCourier(e.target.value)}
                    list="drawer-known-couriers"
                    placeholder="Driver name or route"
                    className="h-9 w-full rounded-lg border border-[#E4E7EC] bg-white pr-3 pl-9 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                  />
                  <datalist id="drawer-known-couriers">
                    {knownCouriers.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label
                  htmlFor="payout-status-select"
                  className="block text-xs font-medium text-[#4B5563]"
                >
                  Payout status
                </label>
                <select
                  id="payout-status-select"
                  value={payoutStatus}
                  onChange={(e) => setPayoutStatus(e.target.value as PayoutStatus)}
                  className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                >
                  <option value="unpaid">Unpaid</option>
                  <option value="processing">Processing</option>
                  <option value="paid">Paid</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="payout-reference-input"
                  className="block text-xs font-medium text-[#4B5563]"
                >
                  Bank or cash payout reference
                </label>
                <input
                  id="payout-reference-input"
                  type="text"
                  value={payoutReference}
                  onChange={(e) => setPayoutReference(e.target.value)}
                  placeholder="IBAN-TXN-884120"
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                />
              </div>
            </div>

            {/* 4-Point Pickup & QC Verification */}
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-xs font-medium text-[#111827] hover:border-[#0E74B0]">
                <input
                  type="checkbox"
                  checked={idVerified}
                  onChange={(e) => setIdVerified(e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                />
                <IdCard className="h-4 w-4 shrink-0 text-[#6B7280]" strokeWidth={1.5} />
                <span>Emirates ID verified</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-xs font-medium text-[#111827] hover:border-[#0E74B0]">
                <input
                  type="checkbox"
                  checked={imeiVerified}
                  onChange={(e) => setImeiVerified(e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                />
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#6B7280]" strokeWidth={1.5} />
                <span>IMEI verified</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-xs font-medium text-[#111827] hover:border-[#0E74B0]">
                <input
                  type="checkbox"
                  checked={activationLockOff}
                  onChange={(e) => setActivationLockOff(e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                />
                <span>Activation lock off</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-xs font-medium text-[#111827] hover:border-[#0E74B0]">
                <input
                  type="checkbox"
                  checked={dataErased}
                  onChange={(e) => setDataErased(e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                />
                <span>Data erased</span>
              </label>
            </div>

            {/* Internal Ops Notes */}
            <div className="mt-4">
              <label
                htmlFor="internal-ops-notes"
                className="block text-xs font-medium text-[#4B5563]"
              >
                Internal QC notes
              </label>
              <textarea
                id="internal-ops-notes"
                rows={2}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Battery health, screen inspection, or partner terms"
                className="mt-1.5 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
              />
            </div>

            <div className="no-print mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7EC] pt-4">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] px-3 text-xs font-medium text-[#B91C1C]"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                  <span>Delete order</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onDelete(record.referenceCode)}
                    className="h-9 cursor-pointer rounded-lg bg-[#B91C1C] px-3 text-xs font-medium text-white"
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#4B5563]"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={!isOfferValid || !isResaleValid}
                className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white hover:bg-[#0B5E90] disabled:opacity-50"
              >
                <Check className="h-4 w-4" strokeWidth={1.5} />
                <span>Save changes</span>
              </button>
            </div>
          </form>

          {/* 4. Seller & Payout Information */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Seller and payout details
              </h3>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-[#6B7280]">{record.userId}</span>
                {onViewCustomer && record.userId && (
                  <button
                    type="button"
                    onClick={() => onViewCustomer(record.userId)}
                    className="no-print cursor-pointer rounded-md border border-[#BAE0F5] bg-[#EFF7FC] px-2 py-0.5 text-xs font-medium text-[#0B6499] hover:bg-[#E0F2FE]"
                  >
                    View customer
                  </button>
                )}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-start gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3">
                <User className="mt-0.5 h-4 w-4 shrink-0 text-[#6B7280]" strokeWidth={1.5} />
                <div className="min-w-0">
                  <p className="text-xs text-[#6B7280]">Seller name</p>
                  <p className="text-xs font-medium text-[#111827]">{record.seller.fullName}</p>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#6B7280]" strokeWidth={1.5} />
                <div className="min-w-0">
                  <p className="text-xs text-[#6B7280]">Email</p>
                  {record.seller.email ? (
                    <a
                      href={`mailto:${record.seller.email}`}
                      className="block truncate text-xs font-medium text-[#111827] hover:text-[#0B6499]"
                    >
                      {record.seller.email}
                    </a>
                  ) : (
                    <p className="text-xs text-[#9CA3AF]">Not provided</p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3 sm:col-span-2">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#6B7280]" strokeWidth={1.5} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-[#6B7280]">Verified mobile</p>
                  {record.seller.phoneE164 ? (
                    <>
                      <a
                        href={`tel:${record.seller.phoneE164}`}
                        className="font-mono text-xs font-medium text-[#111827] hover:text-[#0B6499]"
                      >
                        {formatUaeMobile(record.seller.phoneE164)}
                      </a>
                      <div className="no-print mt-2 flex flex-wrap gap-1.5">
                        <a
                          href={`tel:${record.seller.phoneE164}`}
                          className="rounded-md border border-[#E4E7EC] bg-white px-2 py-0.5 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                        >
                          Call
                        </a>
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-md border border-[#BCE3D4] bg-[#F2FBF7] px-2 py-0.5 text-xs font-medium text-[#047857]"
                        >
                          {quotedAmountForWhatsapp ? 'Send WhatsApp offer' : 'WhatsApp'}
                        </a>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-[#9CA3AF]">Account deleted</p>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              <div className="flex items-start justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3">
                <div className="flex min-w-0 items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#6B7280]" strokeWidth={1.5} />
                  <div className="min-w-0">
                    <p className="text-xs text-[#6B7280]">Dubai pickup address</p>
                    <p className="text-xs font-medium text-[#111827]">
                      {formatAddress(record.seller.address)}
                    </p>
                    {record.seller.address.landmark && (
                      <p className="text-[11px] text-[#6B7280]">
                        Landmark: {record.seller.address.landmark}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('Address', formatAddress(record.seller.address))}
                  className="no-print shrink-0 cursor-pointer rounded-md border border-[#E4E7EC] bg-white px-2 py-1 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                >
                  Copy
                </button>
              </div>

              <div className="flex items-start justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3">
                <div className="flex min-w-0 items-start gap-2">
                  <CreditCard
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#6B7280]"
                    strokeWidth={1.5}
                  />
                  <div className="min-w-0">
                    <p className="text-xs text-[#6B7280]">Payout method</p>
                    <p className="font-mono text-xs font-medium text-[#111827]">
                      {getPayoutLabel(record.payout)}
                    </p>
                    {record.payout.method === 'bank' && record.payout.accountName && (
                      <p className="text-[11px] text-[#6B7280]">{record.payout.accountName}</p>
                    )}
                  </div>
                </div>
                {record.payout.method === 'bank' && record.payout.iban && (
                  <button
                    type="button"
                    onClick={() => copyText('IBAN', record.payout.iban!)}
                    className="no-print shrink-0 cursor-pointer rounded-md border border-[#E4E7EC] bg-white px-2 py-1 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                  >
                    Copy
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* 5. Pickup Logistics & Seller Notes */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Pickup logistics and notes
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3">
                <p className="text-xs text-[#6B7280]">Dubai area</p>
                <p className="mt-0.5 text-xs font-medium text-[#111827]">{pickupLocation}, Dubai</p>
              </div>
              <div className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3">
                <p className="text-xs text-[#6B7280]">Pickup slot</p>
                <p className="mt-0.5 text-xs font-medium text-[#111827]">{slotText}</p>
              </div>
            </div>

            <div className="mt-3 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3">
              <div className="flex items-center gap-1.5 text-xs text-[#6B7280]">
                <MessageSquare className="h-4 w-4" strokeWidth={1.5} />
                <span>Seller note</span>
              </div>
              <p className="mt-1 text-xs text-[#111827]">
                {record.saleDetails.notes ? record.saleDetails.notes : 'No notes provided'}
              </p>
            </div>
          </section>

          {/* 6. Status Audit Timeline */}
          {record.statusHistory && record.statusHistory.length > 0 && (
            <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Status timeline
              </h3>
              <ol className="mt-3 space-y-3 border-l border-[#E4E7EC] pl-4">
                {record.statusHistory.map((entry, idx) => (
                  <li key={`${entry.atIso}-${idx}`} className="relative">
                    <span
                      style={{ backgroundColor: STATUS_META[entry.status]?.dotHex ?? '#0E74B0' }}
                      className="absolute top-1.5 -left-[21px] h-2 w-2 rounded-full ring-2 ring-white"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#111827]">
                        {STATUS_META[entry.status]?.label ?? entry.status}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#6B7280]">
                        <Clock className="h-3.5 w-3.5" strokeWidth={1.5} />
                        {formatDateTime(entry.atIso)}
                      </span>
                    </div>
                    {entry.note && <p className="mt-0.5 text-xs text-[#6B7280]">{entry.note}</p>}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
