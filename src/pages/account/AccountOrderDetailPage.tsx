import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  MapPin,
  MessageSquareText,
  PackageCheck,
  PhoneCall,
  Printer,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { PayoutMethodPicker } from '../../components/account/PayoutMethodPicker';
import { PayoutStatusBadge, SubmissionStatusBadge } from '../../components/admin/AdminStatusBadge';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { SUPPORT_WHATSAPP_PRIMARY } from '../../data/catalog';
import {
  buildWhatsAppUrl,
  formatDateTime,
  formatOrderSlot,
  getModelImage,
  STATUS_META,
} from '../../lib/adminMetadata';
import {
  formatPickupDate,
  getAvailablePickupDates,
  getPickupDateBounds,
} from '../../lib/pickupSlots';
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
import type { PayoutPreference, SubmissionStatus } from '../../types/buyback';

const MILESTONE_STEPS = [
  { id: 'new_inquiry', label: 'Inquiry Logged', sub: 'Received by team', icon: PackageCheck },
  { id: 'contacted', label: 'Team Confirmed', sub: 'Price & details set', icon: PhoneCall },
  { id: 'collection_arranged', label: 'Pickup / Ship', sub: 'Handover scheduled', icon: Truck },
  { id: 'completed', label: 'Paid & Done', sub: 'Completed', icon: ShieldCheck },
] as const;

function getMilestoneIndex(status: SubmissionStatus): number {
  if (status === 'completed') return 3;
  if (status === 'collection_arranged') return 2;
  if (status === 'contacted') return 1;
  if (status === 'new_inquiry') return 0;
  return -1;
}

function getCurrentStatusNote(status: SubmissionStatus, collectionSubmitted: boolean): string {
  if (status === 'completed') {
    return 'Your inquiry is complete and payment has been processed. Thank you for choosing arsouq.';
  }
  if (status === 'collection_arranged') {
    return 'Your pickup or shipping handover is scheduled. Our team will message you on WhatsApp before arrival.';
  }
  if (status === 'contacted') {
    return 'Our team has reviewed your inquiry and is coordinating the final pickup or shipping schedule with you.';
  }
  if (!collectionSubmitted) {
    return 'Complete your pickup or shipping details so our team can confirm your booking right away.';
  }
  return 'Your booking is logged. Our team will reach out shortly on WhatsApp to confirm your pickup or shipping.';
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
  const [copiedRef, setCopiedRef] = useState(false);
  const [zoomPhoto, setZoomPhoto] = useState<string | null>(null);

  useEffect(() => {
    return subscribeToDataChanges([SUBMISSIONS_STORAGE_KEY], () => setTick((v) => v + 1));
  }, []);

  const order = useMemo(
    () => (user && ref ? getSubmissionForUser(ref, user.id) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, ref, tick]
  );

  const upcomingDates = useMemo(() => getAvailablePickupDates(4), []);
  const { minDateKey, maxDateKey } = useMemo(() => getPickupDateBounds(30), []);

  if (!user || !order) {
    return (
      <div className="shadow-ds-card rounded-3xl border border-[#DCE7EE] bg-white p-10 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF8FD] text-[#2095D3]">
          <Smartphone className="h-6 w-6" />
        </span>
        <p className="mt-4 font-['Plus_Jakarta_Sans'] text-lg font-extrabold text-[#08141E]">
          Inquiry not found
        </p>
        <p className="mt-1 text-xs font-medium text-[#567185]">
          This inquiry doesn&apos;t exist or doesn&apos;t belong to your account.
        </p>
        <Link
          to="/account/orders"
          className="btn-press mt-5 inline-flex h-10 items-center gap-1.5 rounded-full bg-[#08141E] px-5 text-xs font-bold text-white hover:bg-[#2095D3]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to inquiries</span>
        </Link>
      </div>
    );
  }

  const img = getModelImage(order.modelId);
  const canEditScheduleOrCancel = CUSTOMER_EDITABLE_STATUSES.includes(order.status);
  const canChangePayout = order.status !== 'cancelled' && (order.payoutStatus ?? 'unpaid') !== 'paid';
  const activeMilestone = getMilestoneIndex(order.status);
  const effectiveAed = getEffectiveOfferAed(order);
  const cd = order.collectionDetails;
  const itemCount = order.items?.length ?? 1;
  const currentScheduledDate = cd?.preferredDate || order.saleDetails.pickupDate || '';

  const supportWaUrl = buildWhatsAppUrl(
    SUPPORT_WHATSAPP_PRIMARY,
    `Hello arsouq, I have a question about my inquiry ${order.referenceCode} (${order.modelName}${order.storage !== 'Custom' ? ` · ${order.storage}` : ''}).`
  );

  const counterOfferWaUrl = buildWhatsAppUrl(
    SUPPORT_WHATSAPP_PRIMARY,
    `Hello arsouq, regarding my updated offer of ${formatAed(order.adminFinalOfferAed ?? effectiveAed)} for ${order.referenceCode}.`
  );

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(order.referenceCode);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      // Ignore clipboard denial
    }
  };

  const handleRescheduleDate = (dateKey: string) => {
    if (!dateKey) return;
    const res = rescheduleOrderPickup(order.referenceCode, user.id, dateKey);
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.error ?? 'Could not update pickup date.' });
      return;
    }
    setRescheduleOpen(false);
    setFeedback({ kind: 'ok', text: `Pickup date updated to ${formatPickupDate(dateKey)}.` });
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
      setFeedback({ kind: 'error', text: res.error ?? 'Could not cancel inquiry.' });
      return;
    }
    setCancelOpen(false);
    setFeedback({ kind: 'ok', text: 'Inquiry cancelled.' });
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

  const addressLines = cd
    ? [
        cd.shopNumber,
        cd.address,
        [cd.area, cd.country].filter(Boolean).join(', '),
        cd.landmark ? `Near ${cd.landmark}` : '',
      ].filter(Boolean)
    : order.seller.address.building
      ? [
          order.seller.address.shopNumber,
          order.seller.address.building,
          [order.seller.address.area, order.seller.address.country].filter(Boolean).join(', '),
        ].filter(Boolean)
      : [];

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/account/orders"
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-full border border-[#C5D5E0] bg-white px-3.5 text-xs font-semibold text-[#0D1E2C] hover:border-[#2095D3]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to inquiries</span>
          </Link>

          <button
            type="button"
            onClick={handleCopyRef}
            className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#DCE7EE] bg-white px-3.5 font-mono text-xs font-semibold text-[#0D1E2C] hover:border-[#2095D3]"
            dir="ltr"
          >
            <span>{order.referenceCode}</span>
            {copiedRef ? (
              <Check className="h-3.5 w-3.5 text-[#059669]" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#7E97AA]" />
            )}
            {copiedRef && <span className="font-sans text-[11px] text-[#059669]">Copied</span>}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={supportWaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 text-xs font-bold text-[#15803D] hover:bg-[#16A34A] hover:text-white"
          >
            <WhatsAppIcon className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">WhatsApp Support</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#C5D5E0] bg-white px-3.5 text-xs font-semibold text-[#0D1E2C] hover:border-[#2095D3]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Print</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedback.kind === 'ok'
              ? 'border-[#BCE3D4] bg-[#F2FBF7] text-[#047857]'
              : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setFeedback(null)}
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Hero Status & Connected 4-Stage Milestone Stepper */}
      <section className="shadow-ds-card overflow-hidden rounded-3xl border border-[#DCE7EE] bg-white">
        <div className="bg-dark-glow bg-[#08141E] p-5 text-white sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 sm:h-16 sm:w-16">
                {img ? (
                  <img
                    src={img}
                    alt={order.modelName}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Smartphone className="h-6 w-6 text-[#567185]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <SubmissionStatusBadge status={order.status} compact />
                  <PayoutStatusBadge status={order.payoutStatus} />
                </div>
                <h2 className="mt-1.5 truncate font-['Plus_Jakarta_Sans'] text-lg font-extrabold tracking-[-0.02em] sm:text-xl">
                  {itemCount > 1
                    ? `${itemCount} phone models (${order.valuation.quantity} units)`
                    : `${order.saleDetails.quantity > 1 ? `${order.saleDetails.quantity}× ` : ''}${order.modelName}`}
                </h2>
                <p className="mt-0.5 text-xs font-medium text-[#B7CEDE]">
                  {[
                    itemCount <= 1 && order.storage !== 'Custom' ? order.storage : null,
                    itemCount <= 1 ? order.conditionTitle : 'Multi-phone lot',
                    `Booked ${formatDateTime(order.createdAtIso)}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>

            <div className="text-start sm:text-end">
              <p className="text-[11px] font-medium text-[#9BB4C7]">
                {typeof order.adminFinalOfferAed === 'number'
                  ? 'Final agreed payout'
                  : t('sell.youReceive')}
              </p>
              <p
                className="mt-0.5 font-['Plus_Jakarta_Sans'] text-2xl font-extrabold text-white tabular-nums sm:text-3xl"
                dir="ltr"
              >
                {!(order.valuation.isAgentQuote && typeof order.adminFinalOfferAed !== 'number') ? (
                  formatAed(effectiveAed)
                ) : (
                  <span className="text-xl text-[#8AD3F6]">Agent Quote</span>
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          {order.status === 'cancelled' ? (
            <div className="flex items-center gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs font-medium text-[#567185]">
              <XCircle className="h-4.5 w-4.5 shrink-0 text-[#94A3B8]" />
              <span>
                This inquiry was cancelled
                {order.cancelledBy === 'customer' ? ' by you' : ''}. Start a new inquiry anytime.
              </span>
            </div>
          ) : (
            <>
              <div className="relative grid grid-cols-4 gap-2">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-4 right-[12.5%] left-[12.5%] h-0.5 bg-[#E2E8F0]"
                >
                  <div
                    style={{
                      width: `${Math.max(0, (activeMilestone / (MILESTONE_STEPS.length - 1)) * 100)}%`,
                    }}
                    className="h-full bg-[#2095D3] transition-[width] duration-300"
                  />
                </div>

                {MILESTONE_STEPS.map((step, idx) => {
                  const Icon = step.icon;
                  const done = idx < activeMilestone;
                  const current = idx === activeMilestone;
                  return (
                    <div key={step.id} className="relative z-10 flex flex-col items-center text-center">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition-colors ${
                          done
                            ? 'border-[#2095D3] bg-[#2095D3] text-white'
                            : current
                              ? 'border-[#2095D3] bg-white text-[#2095D3] ring-4 ring-[#EFF8FD]'
                              : 'border-[#DCE7EE] bg-white text-[#94A3B8]'
                        }`}
                      >
                        {done ? <Check className="h-4 w-4" /> : <Icon className="h-3.5 w-3.5" />}
                      </span>
                      <span
                        className={`mt-2 text-[11px] font-bold ${
                          done || current ? 'text-[#0D1E2C]' : 'text-[#94A3B8]'
                        }`}
                      >
                        {step.label}
                      </span>
                      <span className="hidden text-[10.5px] font-medium text-[#7E97AA] sm:block">
                        {step.sub}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 rounded-2xl border border-[#DCE7EE] bg-[#F4F8FB] px-4 py-3 text-xs leading-relaxed font-medium text-[#3D586D]">
                <span className="font-bold text-[#0F5C88]">Current status: </span>
                {getCurrentStatusNote(order.status, order.collectionSubmitted)}
              </div>
            </>
          )}
        </div>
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
                <p
                  className="mt-1 font-['Plus_Jakarta_Sans'] text-2xl font-extrabold text-[#0F172A] tabular-nums"
                  dir="ltr"
                >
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
                    href={counterOfferWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-press inline-flex h-10 items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-white px-4 text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4]"
                  >
                    <WhatsAppIcon className="h-3.5 w-3.5" />
                    {t('acct.chatWhatsapp')}
                  </a>
                </div>
              )}
            </div>
          </section>
        )}

      {/* Deduplicated 2-Column Details Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Left: Collection & Schedule */}
        <section className="shadow-ds-card flex flex-col justify-between rounded-3xl border border-[#DCE7EE] bg-white p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#08141E]">
                <Calendar className="h-4 w-4 text-[#2095D3]" />
                <span>Collection &amp; Schedule</span>
              </h3>
              {canEditScheduleOrCancel && order.collectionSubmitted && (
                <button
                  type="button"
                  onClick={() => setRescheduleOpen((v) => !v)}
                  className="no-print cursor-pointer text-xs font-semibold text-[#2095D3] hover:underline"
                >
                  {rescheduleOpen ? 'Close' : 'Change date'}
                </button>
              )}
            </div>

            <div className="mt-3.5 inline-flex items-center gap-2 rounded-full border border-[#B5DDF4] bg-[#EFF8FD] px-3 py-1 text-xs font-bold text-[#0F5C88]">
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              <span>{formatOrderSlot(order)}</span>
            </div>

            {order.collectionSubmitted ? (
              <div className="mt-4 space-y-3 text-xs">
                {addressLines.length > 0 && (
                  <div className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#2095D3]" />
                    <div className="space-y-0.5 font-medium text-[#3D586D]">
                      {addressLines.map((line, i) => (
                        <p key={i} className={i === 0 ? 'font-bold text-[#0D1E2C]' : ''}>
                          {line}
                        </p>
                      ))}
                    </div>
                  </div>
                )}

                {cd?.mapsUrl && (
                  <a
                    href={cd.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="no-print inline-flex items-center gap-1.5 rounded-full border border-[#DCE7EE] bg-[#F4F8FB] px-3 py-1.5 font-semibold text-[#2095D3] hover:border-[#2095D3]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open Google Maps pin</span>
                  </a>
                )}

                {(cd?.notes || order.saleDetails.notes) && (
                  <div className="rounded-xl border border-[#EDF3F7] bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#3D586D]">
                    <span className="font-bold text-[#0D1E2C]">Notes: </span>
                    {cd?.notes || order.saleDetails.notes}
                  </div>
                )}

                {order.assignedCourier && (
                  <div className="flex items-center gap-2 rounded-xl border border-[#DCE7EE] bg-white px-3.5 py-2 text-xs font-semibold text-[#0D1E2C]">
                    <Truck className="h-4 w-4 shrink-0 text-[#2095D3]" />
                    <span>Courier: {order.assignedCourier}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-2.5 rounded-2xl border border-[#F3D9B1] bg-[#FEF9F2] p-4">
                <p className="text-xs font-medium text-[#92400E]">
                  Your pickup or shipping address hasn&apos;t been submitted yet.
                </p>
                {order.status !== 'cancelled' && (
                  <Link
                    to={`/sell?inquiry=${order.referenceCode}`}
                    className="btn-press inline-flex h-9 items-center rounded-full bg-[#2095D3] px-4 text-xs font-bold text-white hover:bg-[#187BB2]"
                  >
                    Complete Collection Details →
                  </Link>
                )}
              </div>
            )}
          </div>

          {rescheduleOpen && canEditScheduleOrCancel && (
            <div className="no-print mt-4 space-y-2.5 border-t border-[#EDF3F7] pt-4">
              <p className="text-[11px] font-bold text-[#567185]">Choose a new available date:</p>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {upcomingDates.map((dateOpt) => {
                  const isCurrent = currentScheduledDate === dateOpt.dateKey;
                  return (
                    <button
                      key={dateOpt.dateKey}
                      type="button"
                      onClick={() => handleRescheduleDate(dateOpt.dateKey)}
                      className={`btn-press cursor-pointer rounded-xl border px-2 py-2 text-center ${
                        isCurrent
                          ? 'border-[#2095D3] bg-[#EFF8FD] text-[#0F5C88]'
                          : 'border-[#DCE7EE] bg-[#F8FAFC] text-[#0D1E2C] hover:border-[#2095D3]'
                      }`}
                    >
                      <span className="block text-[10px] font-semibold text-[#7E97AA]">
                        {dateOpt.dayTag}
                      </span>
                      <span className="block text-xs font-bold">
                        {dateOpt.dayNumber} {dateOpt.monthLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#DCE7EE] bg-[#F4F8FB] px-3 py-2">
                <label
                  htmlFor="order-reschedule-date"
                  className="text-[11px] font-semibold text-[#3D586D]"
                >
                  Or pick another date
                </label>
                <input
                  id="order-reschedule-date"
                  type="date"
                  min={minDateKey}
                  max={maxDateKey}
                  defaultValue={currentScheduledDate >= minDateKey ? currentScheduledDate : minDateKey}
                  onChange={(e) => {
                    if (e.target.value) handleRescheduleDate(e.target.value);
                  }}
                  className="h-8 cursor-pointer rounded-lg border border-[#C5D5E0] bg-white px-2 text-xs font-semibold text-[#0D1E2C] focus:border-[#2095D3]"
                />
              </div>
            </div>
          )}
        </section>

        {/* Right: Device, Inspection & Payout (Unified) */}
        <section className="shadow-ds-card space-y-4 rounded-3xl border border-[#DCE7EE] bg-white p-5">
          <div>
            <h3 className="flex items-center gap-2 font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#08141E]">
              <Smartphone className="h-4 w-4 text-[#2095D3]" />
              <span>Device &amp; Inspection</span>
            </h3>

            {itemCount > 1 && order.items ? (
              <ul className="mt-3 divide-y divide-[#EDF3F7] text-xs">
                {order.items.map((it) => (
                  <li key={it.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#0D1E2C]">
                        {it.quantity}× {it.modelName} ({it.storage})
                      </p>
                      <p className="text-[11px] text-[#567185]">
                        {[it.phoneTypeName, it.phoneStyleName, it.conditionTitle]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono font-bold text-[#0D1E2C]" dir="ltr">
                      {it.valuation.isAgentQuote
                        ? 'Review'
                        : formatAed(it.valuation.finalEstimateAed)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <dl className="mt-3 divide-y divide-[#EDF3F7] text-xs">
                <div className="flex justify-between gap-2 py-2">
                  <dt className="text-[#567185]">Storage</dt>
                  <dd className="font-mono font-semibold text-[#0D1E2C]" dir="ltr">
                    {order.storage}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 py-2">
                  <dt className="text-[#567185]">Condition</dt>
                  <dd className="text-end font-semibold text-[#0D1E2C]">{order.conditionTitle}</dd>
                </div>
                {order.colorName && order.colorName !== 'Standard' && (
                  <div className="flex justify-between gap-2 py-2">
                    <dt className="text-[#567185]">Color</dt>
                    <dd className="font-semibold text-[#0D1E2C]">{order.colorName}</dd>
                  </div>
                )}
                {order.phoneTypeName && (
                  <div className="flex justify-between gap-2 py-2">
                    <dt className="text-[#567185]">Type</dt>
                    <dd className="font-semibold text-[#0D1E2C]">{order.phoneTypeName}</dd>
                  </div>
                )}
                {order.phoneStyleName && (
                  <div className="flex justify-between gap-2 py-2">
                    <dt className="text-[#567185]">Style</dt>
                    <dd className="font-semibold text-[#0D1E2C]">{order.phoneStyleName}</dd>
                  </div>
                )}
                {order.saleDetails.quantity > 1 && (
                  <div className="flex justify-between gap-2 py-2">
                    <dt className="text-[#567185]">Quantity</dt>
                    <dd className="font-mono font-semibold text-[#0D1E2C]" dir="ltr">
                      × {order.saleDetails.quantity}
                      {!order.valuation.isAgentQuote
                        ? ` (${formatAed(order.valuation.unitEstimateAed)} / unit)`
                        : ''}
                    </dd>
                  </div>
                )}
                {order.quoteRef && (
                  <div className="flex justify-between gap-2 py-2">
                    <dt className="text-[#567185]">Quote ref</dt>
                    <dd className="font-mono font-semibold text-[#2095D3]">{order.quoteRef}</dd>
                  </div>
                )}
              </dl>
            )}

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

            {order.devicePhotos && order.devicePhotos.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {order.devicePhotos.map((src, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setZoomPhoto(src)}
                    className="cursor-zoom-in overflow-hidden rounded-xl border border-[#DCE7EE] hover:border-[#2095D3]"
                  >
                    <img
                      src={src}
                      alt={`Device photo ${i + 1}`}
                      className="h-16 w-16 object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Payout Sub-Section */}
          <div className="border-t border-[#EDF3F7] pt-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#0D1E2C]">
                <CreditCard className="h-3.5 w-3.5 text-[#2095D3]" />
                <span>Payout method</span>
              </h4>
              {canChangePayout && !payoutOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setPayoutDraft(order.payout);
                    setPayoutOpen(true);
                  }}
                  className="no-print cursor-pointer text-xs font-semibold text-[#2095D3] hover:underline"
                >
                  Change
                </button>
              )}
            </div>

            <p className="mt-2 font-mono text-xs font-semibold text-[#0D1E2C]">
              {getPayoutLabel(order.payout)}
            </p>
            {order.payout.method === 'bank' && order.payout.accountName && (
              <p className="mt-0.5 text-xs text-[#567185]">{order.payout.accountName}</p>
            )}
            {order.payoutReference && (
              <p className="mt-1 font-mono text-[11px] font-semibold text-[#047857]">
                Ref: {order.payoutReference}
              </p>
            )}

            {payoutOpen && canChangePayout && (
              <div className="no-print mt-3 space-y-3 border-t border-[#EDF3F7] pt-3">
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
          </div>
        </section>
      </div>

      {/* Activity Timeline */}
      {order.statusHistory && order.statusHistory.length > 0 && (
        <section className="shadow-ds-card rounded-3xl border border-[#DCE7EE] bg-white p-5 sm:p-6">
          <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#08141E]">
            Activity log
          </h3>
          <ol className="mt-4 space-y-3 border-l-2 border-[#EDF3F7] pl-4">
            {order.statusHistory.map((entry, idx) => (
              <li key={`${entry.atIso}-${idx}`} className="relative">
                <span
                  style={{ backgroundColor: STATUS_META[entry.status]?.dotHex ?? '#2095D3' }}
                  className="absolute top-1.5 -left-[22px] h-2.5 w-2.5 rounded-full ring-2 ring-white"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0D1E2C]">
                    {STATUS_META[entry.status]?.label ?? entry.status}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#7E97AA]">
                    <Clock className="h-3 w-3" />
                    {formatDateTime(entry.atIso)}
                  </span>
                </div>
                {entry.note && <p className="mt-0.5 text-xs text-[#567185]">{entry.note}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Cancel Inquiry Footer */}
      {canEditScheduleOrCancel && (
        <section className="no-print rounded-2xl border border-[#DCE7EE] bg-white px-5 py-4">
          {!cancelOpen ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-medium text-[#567185]">
                Need to cancel? You can cancel free before pickup.
              </p>
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="cursor-pointer rounded-full border border-[#FECACA] bg-[#FEF2F2] px-4 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]"
              >
                Cancel inquiry
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs font-bold text-[#0D1E2C]">Confirm cancellation</p>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason (optional)"
                className="h-10 w-full rounded-xl border border-[#C5D5E0] px-3 text-sm focus:border-[#2095D3]"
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
                  className="h-9 cursor-pointer rounded-full border border-[#C5D5E0] px-4 text-xs font-semibold text-[#3D586D]"
                >
                  Keep inquiry
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Device Photo Lightbox */}
      {zoomPhoto && (
        <div
          onClick={() => setZoomPhoto(null)}
          className="fixed inset-0 z-[70] flex cursor-zoom-out items-center justify-center bg-[#08141E]/85 p-4 backdrop-blur-xs"
        >
          <img
            src={zoomPhoto}
            alt="Zoomed device photo"
            className="max-h-[85svh] max-w-[90vw] rounded-2xl object-contain shadow-ds-modal"
          />
        </div>
      )}
    </div>
  );
};

export default AccountOrderDetailPage;
