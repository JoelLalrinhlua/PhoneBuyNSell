import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  CreditCard,
  ExternalLink,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Printer,
  Smartphone,
  Sparkles,
  Truck,
  XCircle,
} from 'lucide-react';
import { PayoutMethodPicker } from '../../components/account/PayoutMethodPicker';
import { PayoutStatusBadge, SubmissionStatusBadge } from '../../components/admin/AdminStatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { buildWhatsAppUrl, formatDateTime, formatOrderSlot, getModelImage, STATUS_META } from '../../lib/adminMetadata';
import { formatPickupSlot, getAvailablePickupSlots } from '../../lib/pickupSlots';
import { subscribeToDataChanges } from '../../lib/storage';
import { formatAed } from '../../lib/valuationEngine';
import {
  cancelOrderByCustomer,
  changeOrderPayout,
  CUSTOMER_EDITABLE_STATUSES,
  getEffectiveOfferAed,
  getPayoutLabel,
  getSubmissionForUser,
  rescheduleOrderPickup,
  respondToAdminOffer,
  SUBMISSIONS_STORAGE_KEY,
} from '../../services/submissionService';
import { formatAddress } from '../../services/userService';
import type { PayoutPreference } from '../../types/buyback';

const TRACKER_STEPS = ['New Inquiry', 'Contacted', 'Collection', 'Completed'] as const;

function getTrackerStep(status: string): number {
  if (status === 'completed') return 4;
  if (status === 'collection_arranged') return 3;
  if (status === 'contacted') return 2;
  if (status === 'new_inquiry') return 1;
  return 0;
}

export const AccountOrderDetailPage: React.FC = () => {
  const { ref = '' } = useParams<{ ref: string }>();
  const { user } = useAuth();
  const { t } = useI18n();
  const [tick, setTick] = useState(0);

  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [payoutDraft, setPayoutDraft] = useState<PayoutPreference>({ method: 'cash' });
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    return subscribeToDataChanges([SUBMISSIONS_STORAGE_KEY], () => setTick((t) => t + 1));
  }, []);

  const order = useMemo(
    () => (user && ref ? getSubmissionForUser(ref, user.id) : null),
    [user, ref, tick]
  );

  const slots = useMemo(() => getAvailablePickupSlots(), []);

  if (!user || !order) {
    return (
      <div className="rounded-3xl border border-[#E2E8F0] bg-white p-10 text-center">
        <p className="font-['Plus_Jakarta_Sans'] text-lg font-extrabold text-[#0F172A]">
          Order not found
        </p>
        <p className="mt-1 text-xs text-[#64748B]">
          This order doesn&apos;t exist or doesn&apos;t belong to your account.
        </p>
        <Link
          to="/account/orders"
          className="btn-press mt-5 inline-flex h-10 items-center gap-1.5 rounded-full bg-[#090D16] px-5 text-xs font-bold text-white hover:bg-[#2095D3]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to orders</span>
        </Link>
      </div>
    );
  }

  const img = getModelImage(order.modelId);
  const canEditScheduleOrCancel = CUSTOMER_EDITABLE_STATUSES.includes(order.status);
  const canChangePayout = order.status !== 'cancelled' && (order.payoutStatus ?? 'unpaid') !== 'paid';
  const trackerDone = getTrackerStep(order.status);
  const effectiveAed = getEffectiveOfferAed(order);

  const handleReschedule = (dateKey: string, window: 'morning' | 'evening') => {
    const res = rescheduleOrderPickup(order.referenceCode, user.id, dateKey, window);
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.error ?? 'Could not reschedule.' });
      return;
    }
    setRescheduleOpen(false);
    setFeedback({ kind: 'ok', text: `Pickup rescheduled to ${formatPickupSlot(dateKey, window)}.` });
  };

  const handleSavePayout = () => {
    const res = changeOrderPayout(order.referenceCode, user.id, payoutDraft);
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.error ?? 'Could not update payout.' });
      return;
    }
    setPayoutOpen(false);
    setFeedback({ kind: 'ok', text: 'Payout method updated.' });
  };

  const handleCancelOrder = () => {
    const res = cancelOrderByCustomer(order.referenceCode, user.id, cancelReason);
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.error ?? 'Could not cancel order.' });
      return;
    }
    setCancelOpen(false);
    setFeedback({ kind: 'ok', text: 'Order cancelled.' });
  };

  const handleRespondToOffer = (decision: 'accepted' | 'declined') => {
    const res = respondToAdminOffer(order.referenceCode, user.id, decision);
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.error ?? 'Could not save response.' });
      return;
    }
    setFeedback({
      kind: 'ok',
      text: decision === 'accepted' ? t('acct.offerAccepted') : t('acct.offerDeclined'),
    });
  };

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/account/orders"
          className="btn-press inline-flex h-9 items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-3.5 text-xs font-semibold text-[#0F172A] hover:border-[#2095D3]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to orders</span>
        </Link>

        <button
          type="button"
          onClick={() => window.print()}
          className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-3.5 text-xs font-semibold text-[#0F172A] hover:border-[#2095D3]"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>Print receipt</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedback.kind === 'ok'
              ? 'border-[#BCE3D4] bg-[#F2FBF7] text-[#047857]'
              : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Status & Tracker */}
      <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-semibold text-[#64748B]">{order.referenceCode}</p>
            <h2 className="mt-1 font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#0F172A]">
              {order.saleDetails.quantity > 1 ? `${order.saleDetails.quantity}× ` : ''}
              {order.modelName}
              {order.storage !== 'Custom' ? ` · ${order.storage}` : ''}
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Booked {formatDateTime(order.createdAtIso)}
            </p>
          </div>
          <SubmissionStatusBadge status={order.status} />
        </div>

        {order.status === 'cancelled' ? (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs font-medium text-[#64748B]">
            <XCircle className="h-4 w-4 shrink-0 text-[#94A3B8]" />
            <span>
              This order was cancelled
              {order.cancelledBy === 'customer' ? ' by you' : ''}.
            </span>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-4 gap-2">
            {TRACKER_STEPS.map((label, idx) => {
              const done = idx < trackerDone;
              return (
                <div key={label} className="space-y-1.5">
                  <div className={`h-1.5 rounded-full ${done ? 'bg-[#2095D3]' : 'bg-[#E2E8F0]'}`} />
                  <span
                    className={`block text-[11px] font-semibold ${
                      done ? 'text-[#0F172A]' : 'text-[#94A3B8]'
                    }`}
                  >
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Updated Offer / Counter-Offer Banner */}
      {typeof order.adminFinalOfferAed === 'number' &&
        order.status !== 'cancelled' &&
        order.status !== 'completed' && (
          <section className="rounded-3xl border border-[#BAE0F5] bg-[#F0F8FD] p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B6499]">
                  <Sparkles className="h-4 w-4" />
                  {t('acct.updatedOfferTitle')}
                </p>
                <p className="mt-1 font-['Plus_Jakarta_Sans'] text-2xl font-extrabold text-[#0F172A] tabular-nums" dir="ltr">
                  {formatAed(order.adminFinalOfferAed)}
                </p>
                {order.valuation.finalEstimateAed > 0 && (
                  <p className="mt-0.5 text-xs text-[#64748B]" dir="ltr">
                    Previous estimate: {formatAed(order.valuation.finalEstimateAed)}
                  </p>
                )}
              </div>

              {order.offerResponse?.status === 'accepted' ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BCE3D4] bg-[#F2FBF7] px-3 py-1 text-xs font-bold text-[#047857]">
                  <Check className="h-3.5 w-3.5" />
                  {t('acct.offerAccepted')}
                </span>
              ) : order.offerResponse?.status === 'declined' ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-xs font-semibold text-[#64748B]">
                  {t('acct.offerDeclined')}
                </span>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRespondToOffer('accepted')}
                    className="btn-press inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[#047857] px-5 text-xs font-bold text-white hover:bg-[#065F46]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {t('acct.acceptOffer')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRespondToOffer('declined')}
                    className="btn-press inline-flex h-10 cursor-pointer items-center rounded-full border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#475569] hover:border-[#B91C1C] hover:text-[#B91C1C]"
                  >
                    {t('acct.declineOffer')}
                  </button>
                  <a
                    href={buildWhatsAppUrl(
                      order.contactPhone || order.seller.phoneE164,
                      `Hello arsouq, regarding my updated offer of ${formatAed(order.adminFinalOfferAed)} for ${order.referenceCode}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#BCE3D4] bg-white px-4 text-xs font-semibold text-[#047857]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    {t('acct.chatWhatsapp')}
                  </a>
                </div>
              )}
            </div>
          </section>
        )}

      {/* Multi-Phone Lot Items & Photos */}
      {((order.items && order.items.length > 1) || (order.devicePhotos && order.devicePhotos.length > 0)) && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {order.items && order.items.length > 1 && (
            <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#0F172A]">
                Phones in this inquiry ({order.items.length})
              </h3>
              <ul className="mt-3 divide-y divide-[#F1F5F9] text-xs">
                {order.items.map((it) => (
                  <li key={it.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#0F172A]">
                        {it.quantity}× {it.modelName} ({it.storage})
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {[it.phoneTypeName, it.phoneStyleName, it.conditionTitle].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono font-bold text-[#0F172A]" dir="ltr">
                      {it.valuation.isAgentQuote ? 'Review' : formatAed(it.valuation.finalEstimateAed)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {order.devicePhotos && order.devicePhotos.length > 0 && (
            <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#0F172A]">
                Attached photos ({order.devicePhotos.length})
              </h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {order.devicePhotos.map((src, i) => (
                  <img
                    key={i}
                    src={src}
                    alt={`Device photo ${i + 1}`}
                    className="h-20 w-20 rounded-xl border border-[#E2E8F0] object-cover"
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Device + Price Breakdown */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5">
          <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#0F172A]">
            Device details
          </h3>
          <div className="mt-3 flex items-center gap-3.5">
            <div className="flex h-15 w-15 shrink-0 items-center justify-center rounded-2xl border border-[#F1F5F9] bg-[#F8FAFC] p-1.5">
              {img ? (
                <img
                  src={img}
                  alt={order.modelName}
                  width={60}
                  height={60}
                  className="h-full w-full object-contain"
                />
              ) : (
                <Smartphone className="h-5 w-5 text-[#94A3B8]" />
              )}
            </div>
            <dl className="min-w-0 flex-1 space-y-1 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Condition</dt>
                <dd className="font-semibold text-[#0F172A]">{order.conditionTitle}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Color</dt>
                <dd className="font-semibold text-[#0F172A]">{order.colorName || 'Standard'}</dd>
              </div>
              {order.phoneTypeName && (
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748B]">Type</dt>
                  <dd className="font-semibold text-[#0F172A]">{order.phoneTypeName}</dd>
                </div>
              )}
              {order.phoneStyleName && (
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748B]">Style</dt>
                  <dd className="font-semibold text-[#0F172A]">{order.phoneStyleName}</dd>
                </div>
              )}
              {order.quoteRef && (
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748B]">Quote ref</dt>
                  <dd className="font-mono font-semibold text-[#2095D3]">{order.quoteRef}</dd>
                </div>
              )}
            </dl>
          </div>
          {order.inspectionRemarks && (
            <div className="mt-3 flex items-start gap-2 rounded-2xl border border-[#F3D9B1] bg-[#FEF9F2] px-3.5 py-2.5 text-xs text-[#92400E]">
              <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0">
                <p className="font-bold">{t('sell.inspectionRemarksLabel')}</p>
                <p className="mt-0.5 whitespace-pre-wrap text-[#78350F]">
                  {order.inspectionRemarks}
                </p>
              </div>
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5">
          <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#0F172A]">
            Payout summary
          </h3>

          <dl className="mt-3 divide-y divide-[#F1F5F9] text-xs">
            <div className="flex items-center justify-between gap-2 py-2">
              <dt className="text-[#475569]">Device</dt>
              <dd className="font-semibold text-[#0F172A]">
                {order.modelName}
                {order.storage !== 'Custom' ? ` · ${order.storage}` : ''}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2">
              <dt className="text-[#475569]">Condition</dt>
              <dd className="font-semibold text-[#0F172A]">{order.conditionTitle}</dd>
            </div>
            {order.saleDetails.quantity > 1 && (
              <>
                {!order.valuation.isAgentQuote && (
                  <div className="flex items-center justify-between gap-2 py-2">
                    <dt className="text-[#475569]">Per device</dt>
                    <dd className="font-mono font-semibold text-[#0F172A] tabular-nums" dir="ltr">
                      {formatAed(order.valuation.unitEstimateAed)}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 py-2">
                  <dt className="text-[#475569]">Quantity</dt>
                  <dd className="font-mono font-semibold text-[#0F172A]">
                    × {order.saleDetails.quantity}
                  </dd>
                </div>
              </>
            )}
          </dl>

          {order.valuation.isAgentQuote && typeof order.adminFinalOfferAed !== 'number' && (
            <p className="mt-2 text-xs text-[#64748B]">
              Custom quote — awaiting inspection or agent offer.
            </p>
          )}

          {typeof order.adminFinalOfferAed === 'number' && (
            <div className="mt-2 rounded-xl border border-[#BAE0F5] bg-[#F0F8FD] px-3 py-2 text-xs text-[#0B6499]">
              Final agreed payout updated after review.
            </div>
          )}

          <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] pt-3">
            <span className="text-xs font-bold text-[#0F172A]">
              {typeof order.adminFinalOfferAed === 'number'
                ? 'Final agreed payout'
                : t('sell.youReceive')}
            </span>
            <span className="font-mono text-lg font-extrabold text-[#187BB2] tabular-nums" dir="ltr">
              {!(order.valuation.isAgentQuote && typeof order.adminFinalOfferAed !== 'number')
                ? formatAed(effectiveAed)
                : 'Agent Quote'}
            </span>
          </div>
        </section>
      </div>

      {/* Pickup & Payout */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#0F172A]">
              <Calendar className="h-4 w-4 text-[#2095D3]" />
              <span>Pickup details</span>
            </h3>
            {canEditScheduleOrCancel && (
              <button
                type="button"
                onClick={() => setRescheduleOpen((v) => !v)}
                className="no-print cursor-pointer text-xs font-semibold text-[#2095D3] hover:underline"
              >
                {rescheduleOpen ? 'Close' : 'Reschedule'}
              </button>
            )}
          </div>

          <div className="mt-3 space-y-2 text-xs">
            <p className="font-semibold text-[#0F172A]">{formatOrderSlot(order)}</p>
            {order.collectionSubmitted ? (
              <div className="space-y-2">
                <p className="flex items-start gap-2 text-[#475569]">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2095D3]" />
                  <span>
                    {order.collectionDetails?.shopNumber
                      ? `Shop ${order.collectionDetails.shopNumber.replace(/^shop\s*/i, '')}, `
                      : ''}
                    {order.collectionDetails?.address
                      ? `${order.collectionDetails.address}, ${order.collectionDetails.area}${order.collectionDetails.country ? `, ${order.collectionDetails.country}` : ''}`
                      : formatAddress(order.seller.address)}
                  </span>
                </p>
                {order.collectionDetails?.mapsUrl && (
                  <a
                    href={order.collectionDetails.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2095D3] hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Google Maps pin
                  </a>
                )}
              </div>
            ) : (
              <div className="space-y-2 rounded-xl border border-[#F3D9B1] bg-[#FEF9F2] p-3">
                <p className="text-xs text-[#B45309]">
                  Collection details not submitted yet.
                </p>
                {order.status !== 'cancelled' && (
                  <Link
                    to={`/sell?inquiry=${order.referenceCode}`}
                    className="btn-press inline-flex h-8 items-center rounded-full bg-[#2095D3] px-4 text-xs font-bold text-white hover:bg-[#187BB2]"
                  >
                    Complete Collection Details →
                  </Link>
                )}
              </div>
            )}
            {order.assignedCourier && (
              <p className="flex items-center gap-2 text-[#475569]">
                <Truck className="h-3.5 w-3.5 shrink-0 text-[#2095D3]" />
                <span>Courier: {order.assignedCourier}</span>
              </p>
            )}
          </div>

          {rescheduleOpen && canEditScheduleOrCancel && (
            <div className="no-print mt-4 border-t border-[#F1F5F9] pt-3">
              <p className="mb-2 text-[11px] font-semibold text-[#64748B]">Choose a new slot:</p>
              <div className="grid grid-cols-2 gap-1.5">
                {slots.map((slot) => {
                  const isCurrent =
                    (order.collectionDetails?.preferredDate || order.saleDetails.pickupDate) === slot.dateKey &&
                    (order.collectionDetails?.preferredWindow || order.saleDetails.pickupWindow) === slot.window;
                  return (
                    <button
                      key={`${slot.dateKey}-${slot.window}`}
                      type="button"
                      onClick={() => handleReschedule(slot.dateKey, slot.window)}
                      className={`cursor-pointer rounded-xl border px-2 py-2 text-center text-[11px] font-semibold ${
                        isCurrent
                          ? 'border-[#2095D3] bg-[#F0F8FD] text-[#0B6499]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#2095D3]'
                      }`}
                    >
                      <span className="block">{slot.dayLabel}</span>
                      <span className="font-mono text-[10px] text-[#64748B]">{slot.hours}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#0F172A]">
              <CreditCard className="h-4 w-4 text-[#2095D3]" />
              <span>Payout</span>
            </h3>
            <PayoutStatusBadge status={order.payoutStatus} />
          </div>

          <p className="mt-3 font-mono text-xs font-semibold text-[#0F172A]">
            {getPayoutLabel(order.payout)}
          </p>
          {order.payout.method === 'bank' && order.payout.accountName && (
            <p className="mt-0.5 text-xs text-[#64748B]">{order.payout.accountName}</p>
          )}
          {order.payoutReference && (
            <p className="mt-1 font-mono text-[11px] text-[#047857]">
              Ref: {order.payoutReference}
            </p>
          )}

          {canChangePayout && !payoutOpen && (
            <button
              type="button"
              onClick={() => {
                setPayoutDraft(order.payout);
                setPayoutOpen(true);
              }}
              className="no-print mt-3 cursor-pointer text-xs font-semibold text-[#2095D3] hover:underline"
            >
              Change payout method
            </button>
          )}

          {payoutOpen && canChangePayout && (
            <div className="no-print mt-3 space-y-3 border-t border-[#F1F5F9] pt-3">
              <PayoutMethodPicker
                value={payoutDraft}
                onChange={setPayoutDraft}
                showNote={false}
                compact
                idPrefix="order-payout"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleSavePayout}
                  className="btn-press inline-flex h-9 cursor-pointer items-center gap-1 rounded-full bg-[#2095D3] px-4 text-xs font-bold text-white hover:bg-[#187BB2]"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPayoutOpen(false)}
                  className="h-9 cursor-pointer rounded-full border border-[#CBD5E1] px-4 text-xs font-semibold text-[#475569]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Status Timeline */}
      {order.statusHistory && order.statusHistory.length > 0 && (
        <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
          <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#0F172A]">
            Status timeline
          </h3>
          <ol className="mt-4 space-y-3 border-l-2 border-[#E2E8F0] pl-4">
            {order.statusHistory.map((entry, idx) => (
              <li key={`${entry.atIso}-${idx}`} className="relative">
                <span
                  style={{ backgroundColor: STATUS_META[entry.status]?.dotHex ?? '#2095D3' }}
                  className="absolute top-1.5 -left-[22px] h-2.5 w-2.5 rounded-full ring-2 ring-white"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0F172A]">
                    {STATUS_META[entry.status]?.label ?? entry.status}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#64748B]">
                    <Clock className="h-3 w-3" />
                    {formatDateTime(entry.atIso)}
                  </span>
                </div>
                {entry.note && <p className="mt-0.5 text-xs text-[#64748B]">{entry.note}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Cancel Order Action */}
      {canEditScheduleOrCancel && (
        <section className="no-print rounded-3xl border border-[#E2E8F0] bg-white p-5">
          {!cancelOpen ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#64748B]">
                Changed your mind? You can cancel free before pickup.
              </p>
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="cursor-pointer rounded-full border border-[#FECACA] bg-[#FEF2F2] px-4 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]"
              >
                Cancel order
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs font-bold text-[#0F172A]">Confirm cancellation</p>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason (optional)"
                className="h-10 w-full rounded-xl border border-[#CBD5E1] px-3 text-sm focus:border-[#2095D3]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCancelOrder}
                  className="h-9 cursor-pointer rounded-full bg-[#DC2626] px-4 text-xs font-bold text-white"
                >
                  Confirm cancel
                </button>
                <button
                  type="button"
                  onClick={() => setCancelOpen(false)}
                  className="h-9 cursor-pointer rounded-full border border-[#CBD5E1] px-4 text-xs font-semibold text-[#475569]"
                >
                  Keep order
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export default AccountOrderDetailPage;
