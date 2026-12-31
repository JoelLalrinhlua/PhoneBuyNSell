import React, { useEffect } from 'react';
import { MessageCircle, Printer, X } from 'lucide-react';
import { buildWhatsAppUrl, formatDateTime } from '../../lib/adminMetadata';
import { formatUaeMobile } from '../../lib/phone';
import { formatAed } from '../../lib/valuationEngine';
import { getEffectiveOfferAed, getPayoutLabel } from '../../services/submissionService';
import type { SellSubmissionRecord } from '../../types/buyback';

interface HandoverReceiptModalProps {
  record: SellSubmissionRecord | null;
  onClose: () => void;
}

export const HandoverReceiptModal: React.FC<HandoverReceiptModalProps> = ({
  record,
  onClose,
}) => {
  useEffect(() => {
    if (!record) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [record, onClose]);

  if (!record) return null;

  const contactName = record.contactName || record.seller.fullName;
  const contactPhone = record.contactPhone || record.seller.phoneE164;
  const effTotal = getEffectiveOfferAed(record);
  const cd = record.collectionDetails;
  const items =
    record.items && record.items.length > 0
      ? record.items
      : [
          {
            id: record.referenceCode,
            brandId: record.brandId,
            brandName: record.brandName,
            modelId: record.modelId,
            modelName: record.modelName,
            storage: record.storage,
            colorName: record.colorName,
            phoneTypeName: record.phoneTypeName,
            phoneStyleName: record.phoneStyleName,
            conditionId: record.conditionId,
            conditionTitle: record.conditionTitle,
            quantity: record.saleDetails.quantity || 1,
            valuation: record.valuation,
          },
        ];

  const shareText = [
    `arsouq Handover Receipt`,
    `Ref: ${record.referenceCode}`,
    `Customer: ${contactName} (${formatUaeMobile(contactPhone)})`,
    cd
      ? `Shop/Location: Shop ${cd.shopNumber || '—'}, ${cd.area}${cd.country ? `, ${cd.country}` : ''}`
      : 'Location: Pending',
    ...items.map(
      (it) =>
        `• ${it.quantity}× ${it.modelName} (${it.storage}) — ${it.conditionTitle}`
    ),
    `Agreed Total: ${!(record.valuation.isAgentQuote && typeof record.adminFinalOfferAed !== 'number') ? formatAed(effTotal) : 'Pending'}`,
    `Payout: ${getPayoutLabel(record.payout)}`,
    ...(record.inspectionRemarks ? [`Remark: ${record.inspectionRemarks}`] : []),
  ].join('\n');

  const waUrl = contactPhone ? buildWhatsAppUrl(contactPhone, shareText) : '#';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Handover receipt ${record.referenceCode}`}
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
    >
      <div
        onClick={onClose}
        className="no-print fixed inset-0 bg-[#08141E]/60 backdrop-blur-[2px]"
      />

      <div className="print-receipt-only fade-group relative z-10 flex max-h-[90svh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#DCE7EE] bg-white shadow-ds-modal">
        {/* Actions Bar */}
        <div className="no-print flex items-center justify-between border-b border-[#E4E7EC] bg-[#F8F9FA] px-5 py-3">
          <p className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
            Handover receipt preview
          </p>
          <div className="flex items-center gap-2">
            {contactPhone && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#047857] px-3 text-xs font-medium text-white"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Share WhatsApp</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E74B0] px-3 text-xs font-medium text-white"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#4B5563]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document */}
        <div className="overflow-y-auto p-6 sm:p-8 text-[#111827]">
          <div className="flex items-start justify-between gap-4 border-b-2 border-[#111827] pb-5">
            <div>
              <img
                src="/images/arsouq-logo-nav.png"
                alt="arsouq.com"
                className="h-8 w-auto object-contain"
              />
              <p className="mt-1 text-xs text-[#6B7280]">
                Device Collection &amp; Handover Receipt
              </p>
            </div>
            <div className="text-right font-mono text-xs">
              <p className="font-bold text-[#111827]" dir="ltr">
                {record.referenceCode}
              </p>
              <p className="mt-0.5 text-[#6B7280]">{formatDateTime(record.createdAtIso)}</p>
            </div>
          </div>

          {/* Parties */}
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
            <div className="rounded-lg border border-[#E4E7EC] p-3.5">
              <p className="text-[10px] font-semibold tracking-wider text-[#6B7280] uppercase">
                Customer / Seller
              </p>
              <p className="mt-1 text-sm font-bold text-[#111827]">{contactName}</p>
              <p className="font-mono text-[#4B5563]" dir="ltr">
                {contactPhone ? formatUaeMobile(contactPhone) : '—'}
              </p>
            </div>
            <div className="rounded-lg border border-[#E4E7EC] p-3.5">
              <p className="text-[10px] font-semibold tracking-wider text-[#6B7280] uppercase">
                Pickup / Shipping Location
              </p>
              <p className="mt-1 text-sm font-bold text-[#111827]">
                {cd?.shopNumber ? `Shop ${cd.shopNumber}` : 'Shop —'} · {cd?.area || record.seller.address.area}
              </p>
              <p className="text-[#4B5563]">
                {cd?.address || record.seller.address.building || cd?.country || record.seller.address.country || '—'}
              </p>
            </div>
          </div>

          {/* Phones Table */}
          <div className="mt-5 overflow-hidden rounded-lg border border-[#E4E7EC]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] font-semibold text-[#4B5563]">
                  <th className="px-3.5 py-2.5">Device</th>
                  <th className="px-3.5 py-2.5">Specs</th>
                  <th className="px-3.5 py-2.5 text-center">Qty</th>
                  <th className="px-3.5 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className="px-3.5 py-2.5 font-semibold text-[#111827]">
                      {it.brandName} {it.modelName}
                    </td>
                    <td className="px-3.5 py-2.5 text-[#4B5563]">
                      {[it.storage, it.phoneTypeName, it.phoneStyleName, it.conditionTitle]
                        .filter(Boolean)
                        .join(' · ')}
                    </td>
                    <td className="px-3.5 py-2.5 text-center font-mono">{it.quantity}</td>
                    <td className="px-3.5 py-2.5 text-right font-mono font-medium" dir="ltr">
                      {it.valuation.isAgentQuote
                        ? 'TBD'
                        : formatAed(it.valuation.finalEstimateAed)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Customer Inspection Remarks */}
          {record.inspectionRemarks && (
            <div className="mt-4 rounded-lg border border-[#F3D9B1] bg-[#FEF9F2] px-4 py-3 text-xs">
              <p className="text-[10px] font-semibold tracking-wider text-[#B45309] uppercase">
                Customer Inspection Remarks
              </p>
              <p className="mt-1 whitespace-pre-wrap font-medium text-[#111827]">
                {record.inspectionRemarks}
              </p>
            </div>
          )}

          {/* Total & Payout */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F8F9FA] px-4 py-3.5">
            <div className="text-xs">
              <p className="text-[#6B7280]">Payout method</p>
              <p className="font-mono font-semibold text-[#111827]">
                {getPayoutLabel(record.payout)}
              </p>
              {record.payoutReference && (
                <p className="font-mono text-[11px] text-[#047857]">Ref: {record.payoutReference}</p>
              )}
            </div>
            <div className="text-right">
              <p className="text-xs text-[#6B7280]">Total agreed payout</p>
              <p className="font-['Plus_Jakarta_Sans'] text-2xl font-extrabold text-[#111827]" dir="ltr">
                {!(record.valuation.isAgentQuote && typeof record.adminFinalOfferAed !== 'number')
                  ? formatAed(effTotal)
                  : 'Pending'}
              </p>
            </div>
          </div>

          {/* Verification Checklist (NO IMEI!) */}
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-[#4B5563]">
            <span>{record.idVerified ? '☑' : '☐'} ID verified</span>
            <span>{record.activationLockOff ? '☑' : '☐'} Activation lock off</span>
            <span>{record.dataErased ? '☑' : '☐'} Data erased</span>
          </div>

          {/* Signatures */}
          <div className="mt-10 grid grid-cols-2 gap-8 pt-4 text-xs">
            <div>
              <div className="h-12 border-b border-[#9CA3AF]" />
              <p className="mt-1.5 font-semibold text-[#111827]">Seller / Shop Signature</p>
              <p className="text-[#6B7280]">{contactName}</p>
            </div>
            <div>
              <div className="h-12 border-b border-[#9CA3AF]" />
              <p className="mt-1.5 font-semibold text-[#111827]">arsouq Representative</p>
              <p className="text-[#6B7280]">{record.assignedCourier || 'arsouq Operations Team'}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
