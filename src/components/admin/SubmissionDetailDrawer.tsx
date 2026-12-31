import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  IdCard,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Phone,
  Printer,
  ShieldCheck,
  Smartphone,
  Store,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  DEFAULT_COUNTRY,
  DEFAULT_DUBAI_AREA,
  SHIPPING_COUNTRIES,
  type DubaiArea,
} from '../../data/dubaiAreas';
import {
  buildWhatsAppUrl,
  formatDateTime,
  formatOrderSlot,
  getModelImage,
  STATUS_META,
  SUBMISSION_STATUS_ORDER,
} from '../../lib/adminMetadata';
import { formatUaeMobile } from '../../lib/phone';
import { formatAed } from '../../lib/valuationEngine';
import {
  getCustomerHistoryStats,
  getEffectiveOfferAed,
  getPayoutLabel,
} from '../../services/submissionService';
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
import { HandoverReceiptModal } from './HandoverReceiptModal';

interface SubmissionDetailDrawerProps {
  record: SellSubmissionRecord | null;
  allSubmissions?: SellSubmissionRecord[];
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

const SubmissionDetailDrawerContent: React.FC<
  Omit<SubmissionDetailDrawerProps, 'record'> & { record: SellSubmissionRecord }
> = ({ record, allSubmissions = [], knownCouriers = [], onClose, onSave, onDelete, onViewCustomer, onNotify }) => {
  const [status, setStatus] = useState<SubmissionStatus>(record.status);
  const [adminOfferInput, setAdminOfferInput] = useState(
    typeof record.adminFinalOfferAed === 'number' ? String(record.adminFinalOfferAed) : ''
  );
  const [expectedResaleInput, setExpectedResaleInput] = useState(
    typeof record.expectedResaleAed === 'number' ? String(record.expectedResaleAed) : ''
  );
  const [assignedCourier, setAssignedCourier] = useState(record.assignedCourier ?? '');
  const [payoutStatus, setPayoutStatus] = useState<PayoutStatus>(record.payoutStatus ?? 'unpaid');
  const [payoutReference, setPayoutReference] = useState(record.payoutReference ?? '');
  const [idVerified, setIdVerified] = useState(Boolean(record.idVerified));
  const [activationLockOff, setActivationLockOff] = useState(Boolean(record.activationLockOff));
  const [dataErased, setDataErased] = useState(Boolean(record.dataErased));
  const [internalNotes, setInternalNotes] = useState(record.internalNotes ?? '');

  // Editable collection details (so admin can also record them after calling the customer)
  const [editingCollection, setEditingCollection] = useState(false);
  const [shopNumber, setShopNumber] = useState(record.collectionDetails?.shopNumber ?? '');
  const [area, setArea] = useState<DubaiArea>(record.collectionDetails?.area ?? record.seller.address.area ?? DEFAULT_DUBAI_AREA);
  const [country, setCountry] = useState<string>(
    record.collectionDetails?.country ?? record.seller.address.country ?? DEFAULT_COUNTRY
  );
  const [address, setAddress] = useState(record.collectionDetails?.address ?? '');
  const [landmark, setLandmark] = useState(record.collectionDetails?.landmark ?? '');
  const [mapsUrl, setMapsUrl] = useState(record.collectionDetails?.mapsUrl ?? '');

  const [receiptOpen, setReceiptOpen] = useState(false);
  const [zoomPhoto, setZoomPhoto] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const historyStats = getCustomerHistoryStats(allSubmissions, record.userId);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const modelImage = getModelImage(record.modelId);
  const contactName = record.contactName || record.seller.fullName;
  const contactPhone = record.contactPhone || record.seller.phoneE164;
  const effOffer = getEffectiveOfferAed(record);
  const cd = record.collectionDetails;

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      onNotify(`${label} copied`);
      window.setTimeout(() => setCopiedField(null), 1500);
    } catch {
      onNotify(`${label}: ${value}`);
    }
  };

  const whatsappMessage =
    effOffer > 0
      ? `Hello ${contactName}, regarding your phone inquiry ${record.referenceCode} (${record.modelName} · ${record.storage}): your applicable price is ${formatAed(effOffer)}. Please let us know when is convenient to arrange pickup or shipping.`
      : `Hello ${contactName}, regarding your phone inquiry ${record.referenceCode} (${record.modelName}). Let's coordinate pricing and pickup or shipping.`;

  const whatsappUrl = contactPhone ? buildWhatsAppUrl(contactPhone, whatsappMessage) : '#';

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedOffer =
      adminOfferInput.trim() === '' ? undefined : Math.max(0, Math.round(Number(adminOfferInput)));
    const parsedResale =
      expectedResaleInput.trim() === ''
        ? undefined
        : Math.max(0, Math.round(Number(expectedResaleInput)));

    const note =
      status !== record.status
        ? `Status updated to ${STATUS_META[status].label}`
        : parsedOffer !== record.adminFinalOfferAed
          ? `Final offer updated to ${parsedOffer !== undefined ? formatAed(parsedOffer) : 'default'}`
          : 'Inquiry details updated by administrator';

    onSave(
      record.referenceCode,
      {
        status,
        adminFinalOfferAed: parsedOffer,
        expectedResaleAed: parsedResale,
        assignedCourier: assignedCourier.trim() || undefined,
        payoutStatus,
        payoutReference: payoutReference.trim() || undefined,
        idVerified,
        activationLockOff,
        dataErased,
        internalNotes: internalNotes.trim() || undefined,
      },
      note
    );
  };

  const handleSaveCollection = () => {
    if (!address.trim()) return;
    const nowIso = new Date().toISOString();
    onSave(
      record.referenceCode,
      {
        collectionSubmitted: true,
        collectionDetails: {
          shopNumber: shopNumber.trim(),
          area,
          city: area,
          country: country.trim() || DEFAULT_COUNTRY,
          address: address.trim(),
          landmark: landmark.trim() || undefined,
          mapsUrl: mapsUrl.trim() || undefined,
          coordinates: cd?.coordinates,
          preferredDate: cd?.preferredDate,
          preferredWindow: cd?.preferredWindow,
          notes: cd?.notes,
          submittedAtIso: cd?.submittedAtIso || nowIso,
        },
        seller: {
          ...record.seller,
          address: {
            shopNumber: shopNumber.trim() || undefined,
            area,
            country: country.trim() || DEFAULT_COUNTRY,
            building: address.trim(),
            landmark: landmark.trim() || undefined,
          },
        },
        saleDetails: {
          ...record.saleDetails,
          shopNumber: shopNumber.trim() || undefined,
        },
      },
      `Collection details updated (Shop ${shopNumber.trim() || '—'}, ${area}, ${country.trim() || DEFAULT_COUNTRY})`
    );
    setEditingCollection(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Inquiry ${record.referenceCode}`}
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div
        onClick={onClose}
        className="backdrop-fade fixed inset-0 bg-[#07121B]/50 backdrop-blur-[1px]"
      />

      <div className="sheet-enter fade-group relative z-10 flex h-full w-full max-w-2xl flex-col bg-[#F4F8FB] shadow-ds-modal sm:rounded-l-2xl">
        {/* Header */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E4E7EC] bg-white px-6 py-4 sm:rounded-tl-2xl">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <OrderSerialStrip record={record} />
              <SubmissionStatusBadge status={record.status} compact />
            </div>
            <p className="mt-1 text-xs text-[#6B7280]">
              Received {formatDateTime(record.createdAtIso)}
            </p>
          </div>
          <div className="no-print flex items-center gap-2">
            <button
              type="button"
              onClick={() => setReceiptOpen(true)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
            >
              <FileText className="h-3.5 w-3.5 text-[#0E74B0]" />
              <span className="hidden sm:inline">Receipt</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              aria-label="Print inquiry"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#4B5563] hover:text-[#111827]"
            >
              <Printer className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#4B5563] hover:text-[#111827]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {/* 1. Direct Contact Card */}
          <section className="rounded-xl border border-[#BAE0F5] bg-[#F0F8FD] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold tracking-wider text-[#0B6499] uppercase">
                  Customer contact
                </p>
                <h2 className="mt-1 font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#0F172A]">
                  {contactName}
                </h2>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A]" dir="ltr">
                  {contactPhone ? formatUaeMobile(contactPhone) : 'No phone provided'}
                </p>
                <p className="mt-1 text-[11px] font-medium text-[#0B6499]">
                  {historyStats.totalInquiries > 1
                    ? `Repeat customer · ${historyStats.completedCount} completed · ${formatAed(historyStats.lifetimeAed)} total`
                    : 'First-time customer'}
                </p>
              </div>
              {onViewCustomer && record.userId && (
                <button
                  type="button"
                  onClick={() => onViewCustomer(record.userId)}
                  className="no-print cursor-pointer rounded-lg border border-[#BAE0F5] bg-white px-3 py-1.5 text-xs font-medium text-[#0B6499]"
                >
                  View account
                </button>
              )}
            </div>

            {contactPhone && (
              <div className="no-print mt-4 flex flex-wrap gap-2">
                <a
                  href={`tel:${contactPhone}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#090D16] px-4 text-xs font-semibold text-white hover:bg-[#0E74B0]"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>Call customer</span>
                </a>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#047857] px-4 text-xs font-semibold text-white hover:bg-[#065F46]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp customer</span>
                </a>
                <button
                  type="button"
                  onClick={() => copyText('Phone', contactPhone)}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-medium text-[#0F172A]"
                >
                  {copiedField === 'Phone' ? (
                    <Check className="h-3.5 w-3.5 text-[#047857]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>Copy</span>
                </button>
              </div>
            )}

            {/* 1-Tap Quick WhatsApp Templates */}
            {contactPhone && (
              <div className="no-print mt-2.5 flex flex-wrap gap-1.5 border-t border-[#BAE0F5]/60 pt-2.5">
                <a
                  href={buildWhatsAppUrl(
                    contactPhone,
                    `Hello ${contactName}, we confirm your price of ${effOffer > 0 ? formatAed(effOffer) : 'review'} for ${record.modelName} (${record.referenceCode}). Reply to schedule pickup or shipping.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md border border-[#BAE0F5] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0B6499] hover:bg-[#EFF7FC]"
                >
                  Template: Confirm price
                </a>
                <a
                  href={buildWhatsAppUrl(
                    contactPhone,
                    `Hello ${contactName}, our arsouq courier is on the way for ${record.referenceCode}${cd?.shopNumber ? ` at Shop ${cd.shopNumber}` : ''}.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md border border-[#BAE0F5] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0B6499] hover:bg-[#EFF7FC]"
                >
                  Template: Courier on way
                </a>
                <a
                  href={buildWhatsAppUrl(
                    contactPhone,
                    `Thank you ${contactName}! Order ${record.referenceCode} is completed. Pleasure doing business with arsouq.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md border border-[#BAE0F5] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0B6499] hover:bg-[#EFF7FC]"
                >
                  Template: Completed
                </a>
              </div>
            )}
          </section>

          {/* Multi-Phone Lot Breakdown & Device Photos */}
          {record.items && record.items.length > 1 && (
            <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Multi-phone lot ({record.items.length} models · {record.valuation.quantity} units)
              </h3>
              <ul className="mt-3 divide-y divide-[#E4E7EC] text-xs">
                {record.items.map((it) => (
                  <li key={it.id} className="flex items-center justify-between gap-2 py-2">
                    <div>
                      <p className="font-semibold text-[#111827]">
                        {it.quantity}× {it.brandName} {it.modelName} ({it.storage})
                      </p>
                      <p className="text-[11px] text-[#6B7280]">
                        {[it.phoneTypeName, it.phoneStyleName, it.conditionTitle].filter(Boolean).join(' · ')}
                      </p>
                      {it.inspectionRemarks && (
                        <p className="mt-1 inline-flex items-start gap-1 rounded border border-[#F3D9B1] bg-[#FEF9F2] px-1.5 py-0.5 text-[11px] text-[#92400E] whitespace-pre-wrap">
                          <MessageSquareText className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>{it.inspectionRemarks}</span>
                        </p>
                      )}
                    </div>
                    <span className="font-mono font-semibold text-[#111827]" dir="ltr">
                      {it.valuation.isAgentQuote ? 'Review' : formatAed(it.valuation.finalEstimateAed)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {record.devicePhotos && record.devicePhotos.length > 0 && (
            <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Customer device photos ({record.devicePhotos.length})
              </h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {record.devicePhotos.map((src, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setZoomPhoto(src)}
                    className="cursor-zoom-in overflow-hidden rounded-lg border border-[#E4E7EC]"
                  >
                    <img src={src} alt={`Device photo ${i + 1}`} className="h-20 w-20 object-cover" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Customer Inspection Remarks */}
          {record.inspectionRemarks && (
            <section className="rounded-xl border border-[#F3D9B1] bg-[#FEF9F2] p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#B45309] border border-[#F3D9B1]">
                  <MessageSquareText className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold tracking-wider text-[#B45309] uppercase">
                    Customer inspection remarks
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm font-medium text-[#0F172A]">
                    {record.inspectionRemarks}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* 2. Selected Phone & Applicable Pricing */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex items-start gap-4">
              <div className="flex h-15 w-15 shrink-0 items-center justify-center rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-1.5">
                {modelImage ? (
                  <img
                    src={modelImage}
                    alt={record.modelName}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Smartphone className="h-5 w-5 text-[#6B7280]" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#6B7280]">{record.brandName}</p>
                  <ConditionPill conditionId={record.conditionId} title={record.conditionTitle} />
                </div>
                <h3 className="mt-0.5 font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#111827]">
                  {record.modelName}
                </h3>
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5">
                    {record.storage}
                  </span>
                  {record.phoneTypeName && (
                    <span className="rounded border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5">
                      {record.phoneTypeName}
                    </span>
                  )}
                  {record.phoneStyleName && (
                    <span className="rounded border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5">
                      {record.phoneStyleName}
                    </span>
                  )}
                  {record.colorName && record.colorName !== 'Standard' && (
                    <span className="rounded border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5">
                      {record.colorName}
                    </span>
                  )}
                  <span className="rounded border border-[#BAE0F5] bg-[#EFF7FC] px-2 py-0.5 font-mono font-medium text-[#0B6499]">
                    Qty {record.saleDetails.quantity}
                  </span>
                </div>
              </div>
            </div>

            {record.valuation.lineItems.length > 0 && (
              <dl className="mt-4 divide-y divide-[#E4E7EC] border-t border-[#E4E7EC] pt-2 text-xs">
                {record.valuation.lineItems.map((line) => (
                  <div key={line.id} className="flex items-center justify-between gap-2 py-2">
                    <dt className="text-[#4B5563]">{line.label}</dt>
                    <dd
                      className={`font-mono font-medium tabular-nums ${
                        line.kind === 'deduction'
                          ? 'text-[#B91C1C]'
                          : 'text-[#111827]'
                      }`}
                    >
                      {line.amountAed < 0
                        ? `-${formatAed(Math.abs(line.amountAed))}`
                        : line.kind === 'adjustment' && line.amountAed > 0
                          ? `+${formatAed(line.amountAed)}`
                          : formatAed(line.amountAed)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-4 py-3">
              <div>
                <span className="text-xs font-medium text-[#4B5563]">Final payout price</span>
                {typeof record.adminFinalOfferAed === 'number' && record.offerResponse?.status && (
                  <p
                    className={`mt-0.5 text-[11px] font-semibold ${
                      record.offerResponse.status === 'accepted'
                        ? 'text-[#047857]'
                        : record.offerResponse.status === 'declined'
                          ? 'text-[#B91C1C]'
                          : 'text-[#0B6499]'
                    }`}
                  >
                    Counter-offer status: {record.offerResponse.status}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <PayoutStatusBadge status={record.payoutStatus} />
                <span className="font-mono text-lg font-bold text-[#111827] tabular-nums">
                  {!(record.valuation.isAgentQuote && typeof record.adminFinalOfferAed !== 'number')
                    ? formatAed(effOffer)
                    : 'Agent review'}
                </span>
              </div>
            </div>

            {!record.inspectionRemarks && (
              <p className="mt-3 text-[11px] text-[#6B7280]">
                <span className="font-medium text-[#4B5563]">Inspection remarks:</span> None provided
              </p>
            )}
          </section>

          {/* 3. Collection Details Card (NO IMEI!) */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Pickup / shipping details
              </h3>
              <button
                type="button"
                onClick={() => setEditingCollection((v) => !v)}
                className="no-print cursor-pointer text-xs font-medium text-[#0B6499] hover:underline"
              >
                {editingCollection ? 'Cancel' : cd ? 'Edit details' : 'Add details'}
              </button>
            </div>

            {editingCollection ? (
              <div className="mt-3 space-y-2.5 text-xs">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <input
                    value={shopNumber}
                    onChange={(e) => setShopNumber(e.target.value)}
                    placeholder="Shop number (e.g. Shop 14)"
                    className="h-9 rounded-lg border border-[#E4E7EC] px-3"
                  />
                  <select
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    aria-label="Country"
                    className="h-9 rounded-lg border border-[#E4E7EC] px-2.5"
                  >
                    {SHIPPING_COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    placeholder="City / area"
                    className="h-9 rounded-lg border border-[#E4E7EC] px-3"
                  />
                </div>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Pickup or shipping address"
                  className="h-9 w-full rounded-lg border border-[#E4E7EC] px-3"
                />
                <input
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="Landmark (optional)"
                  className="h-9 w-full rounded-lg border border-[#E4E7EC] px-3"
                />
                <input
                  value={mapsUrl}
                  onChange={(e) => setMapsUrl(e.target.value)}
                  placeholder="Google Maps link (optional)"
                  dir="ltr"
                  className="h-9 w-full rounded-lg border border-[#E4E7EC] px-3 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={handleSaveCollection}
                  className="h-8 cursor-pointer rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white"
                >
                  Save collection details
                </button>
              </div>
            ) : record.collectionSubmitted && cd ? (
              <div className="mt-3 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                <div className="flex items-start gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3">
                  <Store className="mt-0.5 h-4 w-4 text-[#6B7280]" />
                  <div>
                    <p className="text-[#6B7280]">Shop number</p>
                    <p className="font-semibold text-[#111827]">{cd.shopNumber || '—'}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3">
                  <MapPin className="mt-0.5 h-4 w-4 text-[#6B7280]" />
                  <div>
                    <p className="text-[#6B7280]">Location</p>
                    <p className="font-semibold text-[#111827]">
                      {cd.area}{cd.country ? `, ${cd.country}` : ''}
                    </p>
                  </div>
                </div>
                <div className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3 sm:col-span-2">
                  <p className="text-[#6B7280]">Collection address</p>
                  <p className="mt-0.5 font-medium text-[#111827]">{cd.address}</p>
                  {cd.landmark && <p className="text-[#6B7280]">Landmark: {cd.landmark}</p>}
                  {cd.notes && <p className="mt-1 text-[#4B5563]">Notes: {cd.notes}</p>}
                  {cd.mapsUrl && (
                    <a
                      href={cd.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="no-print mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#0B6499] hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open in Google Maps
                    </a>
                  )}
                </div>
                <div className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3">
                  <p className="text-[#6B7280]">Preferred slot</p>
                  <p className="font-medium text-[#111827]">{formatOrderSlot(record)}</p>
                </div>
                <div className="flex items-start gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3">
                  <CreditCard className="mt-0.5 h-4 w-4 text-[#6B7280]" />
                  <div>
                    <p className="text-[#6B7280]">Payout</p>
                    <p className="font-mono font-medium text-[#111827]">
                      {getPayoutLabel(record.payout)}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-3 rounded-lg border border-[#F3D9B1] bg-[#FEF9F2] px-4 py-3 text-xs text-[#B45309]">
                Customer has viewed the price but hasn&apos;t submitted pickup / shipping details yet. You can call or WhatsApp them directly, or click &ldquo;Add details&rdquo; above.
              </div>
            )}
          </section>

          {/* 4. Status & Coordination Form (NO IMEI checkbox!) */}
          <form
            onSubmit={handleSave}
            className="rounded-xl border border-[#E4E7EC] bg-white p-5 space-y-4"
          >
            <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Inquiry status &amp; coordination
            </h3>

            <div className="flex flex-wrap gap-2">
              {SUBMISSION_STATUS_ORDER.map((s) => {
                const active = status === s;
                const meta = STATUS_META[s];
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatus(s)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                      active
                        ? 'border-[#0E74B0] bg-[#0E74B0] text-white'
                        : 'border-[#E4E7EC] bg-[#F8F9FA] text-[#4B5563] hover:border-[#0E74B0]'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: active ? '#FFFFFF' : meta.dotHex }}
                      className="h-1.5 w-1.5 rounded-full"
                    />
                    {meta.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="adm-final-offer" className="block text-xs font-medium text-[#4B5563]">
                  Final agreed price (AED)
                </label>
                <input
                  id="adm-final-offer"
                  type="number"
                  min={0}
                  step={10}
                  value={adminOfferInput}
                  onChange={(e) => setAdminOfferInput(e.target.value)}
                  placeholder={String(record.valuation.finalEstimateAed || '')}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] px-3 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="adm-resale" className="block text-xs font-medium text-[#4B5563]">
                  Expected resale (AED)
                </label>
                <input
                  id="adm-resale"
                  type="number"
                  min={0}
                  step={10}
                  value={expectedResaleInput}
                  onChange={(e) => setExpectedResaleInput(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] px-3 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="adm-courier" className="block text-xs font-medium text-[#4B5563]">
                  Assigned courier
                </label>
                <div className="relative mt-1">
                  <Truck className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
                  <input
                    id="adm-courier"
                    value={assignedCourier}
                    onChange={(e) => setAssignedCourier(e.target.value)}
                    list="drawer-couriers"
                    placeholder="Driver name or route"
                    className="h-9 w-full rounded-lg border border-[#E4E7EC] pr-3 pl-9 text-sm"
                  />
                  <datalist id="drawer-couriers">
                    {knownCouriers.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>
              <div>
                <label htmlFor="adm-payout-status" className="block text-xs font-medium text-[#4B5563]">
                  Payout status
                </label>
                <select
                  id="adm-payout-status"
                  value={payoutStatus}
                  onChange={(e) => setPayoutStatus(e.target.value as PayoutStatus)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] px-3 text-sm"
                >
                  <option value="unpaid">Unpaid</option>
                  <option value="processing">Processing</option>
                  <option value="paid">Paid</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="adm-payout-ref" className="block text-xs font-medium text-[#4B5563]">
                  Payout reference (optional)
                </label>
                <input
                  id="adm-payout-ref"
                  value={payoutReference}
                  onChange={(e) => setPayoutReference(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E7EC] px-3 font-mono text-sm"
                />
              </div>
            </div>

            {/* 3-point handover checklist (ZERO IMEI!) */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={idVerified}
                  onChange={(e) => setIdVerified(e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                />
                <IdCard className="h-4 w-4 text-[#6B7280]" />
                <span>ID verified</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={activationLockOff}
                  onChange={(e) => setActivationLockOff(e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                />
                <ShieldCheck className="h-4 w-4 text-[#6B7280]" />
                <span>Lock off</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={dataErased}
                  onChange={(e) => setDataErased(e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-[#0E74B0]"
                />
                <span>Data erased</span>
              </label>
            </div>

            <div>
              <label htmlFor="adm-notes" className="block text-xs font-medium text-[#4B5563]">
                Internal admin notes
              </label>
              <textarea
                id="adm-notes"
                rows={2}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Call notes, agreed collection time, etc."
                className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 text-sm"
              />
            </div>

            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7EC] pt-4">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] px-3 text-xs font-medium text-[#B91C1C]"
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </button>
              ) : (
                <div className="flex gap-2">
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
                    className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] px-3 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              )}
              <button
                type="submit"
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white hover:bg-[#0B5E90]"
              >
                <Check className="h-4 w-4" /> Save changes
              </button>
            </div>
          </form>

          {/* Status Timeline */}
          {record.statusHistory && record.statusHistory.length > 0 && (
            <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Activity timeline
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
                        <Clock className="h-3 w-3" />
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

      {/* Printable Handover Receipt Modal */}
      <HandoverReceiptModal
        record={receiptOpen ? record : null}
        onClose={() => setReceiptOpen(false)}
      />

      {/* Device Photo Lightbox */}
      {zoomPhoto && (
        <div
          onClick={() => setZoomPhoto(null)}
          className="fixed inset-0 z-[70] flex cursor-zoom-out items-center justify-center bg-black/80 p-4"
        >
          <img src={zoomPhoto} alt="Zoomed device photo" className="max-h-[85svh] max-w-[90vw] rounded-xl object-contain" />
        </div>
      )}
    </div>
  );
};
