import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, ChevronRight, CreditCard, MapPin, Smartphone } from 'lucide-react';
import { SubmissionStatusBadge } from '../admin/AdminStatusBadge';
import { formatDateShort, formatOrderSlot, getModelImage } from '../../lib/adminMetadata';
import { formatAed } from '../../lib/valuationEngine';
import { getEffectiveOfferAed, getPayoutLabel } from '../../services/submissionService';
import type { SellSubmissionRecord } from '../../types/buyback';

interface InquiryCardProps {
  order: SellSubmissionRecord;
}

export const InquiryCard: React.FC<InquiryCardProps> = ({ order }) => {
  const img = getModelImage(order.modelId);
  const effAed = getEffectiveOfferAed(order);
  const itemCount = order.items?.length ?? 1;
  const hasPendingOffer =
    typeof order.adminFinalOfferAed === 'number' && order.offerResponse?.status === 'pending';
  const showPrice =
    !(order.valuation.isAgentQuote && typeof order.adminFinalOfferAed !== 'number');
  const locationLabel = order.collectionDetails?.area || order.seller.address.area;

  const title =
    itemCount > 1
      ? `${itemCount} phone models (${order.valuation.quantity} units)`
      : `${order.saleDetails.quantity > 1 ? `${order.saleDetails.quantity}× ` : ''}${order.modelName}${order.storage !== 'Custom' ? ` · ${order.storage}` : ''}`;

  return (
    <Link
      to={`/account/orders/${order.referenceCode}`}
      className="card-lift block overflow-hidden rounded-2xl border border-[#DCE7EE] bg-white hover:border-[#2095D3]"
    >
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F5F8] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-xs font-bold text-[#0D1E2C]" dir="ltr">
            {order.referenceCode}
          </span>
          <span className="text-[11px] font-medium text-[#7E97AA]">
            · {formatDateShort(order.createdAtIso)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {hasPendingOffer && (
            <span className="inline-flex items-center rounded-full border border-[#B5DDF4] bg-[#EFF8FD] px-2.5 py-0.5 text-[11px] font-bold text-[#0F5C88]">
              Admin offer
            </span>
          )}
          <SubmissionStatusBadge status={order.status} compact />
        </div>
      </div>

      {/* Main body */}
      <div className="flex items-center justify-between gap-3.5 px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#EDF3F7] bg-[#F4F8FB] p-1.5">
            {img ? (
              <img
                src={img}
                alt={order.modelName}
                width={48}
                height={48}
                className="h-full w-full object-contain"
              />
            ) : (
              <Smartphone className="h-5 w-5 text-[#7E97AA]" />
            )}
          </div>

          <div className="min-w-0">
            <p className="truncate font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#08141E]">
              {title}
            </p>
            <p className="mt-0.5 truncate text-xs font-medium text-[#567185]">
              {itemCount > 1 ? 'Multi-phone lot inquiry' : order.conditionTitle}
            </p>
          </div>
        </div>

        <p
          className="shrink-0 font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#08141E] tabular-nums sm:text-base"
          dir="ltr"
        >
          {showPrice ? formatAed(effAed) : 'Agent Quote'}
        </p>
      </div>

      {/* Footer strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F0F5F8] bg-[#FAFDFE] px-4 py-2 text-[11.5px] font-medium text-[#567185]">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-[#7E97AA]" />
            <span>{formatOrderSlot(order)}</span>
          </span>
          {locationLabel && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#7E97AA]" />
              <span>{locationLabel}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <CreditCard className="h-3.5 w-3.5 shrink-0 text-[#7E97AA]" />
            <span>{getPayoutLabel(order.payout)}</span>
          </span>
        </div>

        <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[#2095D3]">
          <span>Track inquiry</span>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        </span>
      </div>
    </Link>
  );
};
