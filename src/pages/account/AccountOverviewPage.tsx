import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Calendar,
  ChevronRight,
  CreditCard,
  MapPin,
  MessageSquareText,
  Smartphone,
  Truck,
} from 'lucide-react';
import { InquiryCard } from '../../components/account/InquiryCard';
import { SubmissionStatusBadge } from '../../components/admin/AdminStatusBadge';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime, formatOrderSlot, getModelImage } from '../../lib/adminMetadata';
import { subscribeToDataChanges } from '../../lib/storage';
import { formatAed } from '../../lib/valuationEngine';
import {
  ACTIVE_STATUSES,
  getEffectiveOfferAed,
  getPayoutLabel,
  listSubmissionsForUser,
  SUBMISSIONS_STORAGE_KEY,
} from '../../services/submissionService';

const TRACKER_STEPS = [
  'Inquiry Logged',
  'Team Confirmed',
  'Pickup / Ship',
  'Paid & Done',
] as const;

function getCustomerTrackerIndex(status: string): number {
  if (status === 'completed') return 4;
  if (status === 'collection_arranged') return 3;
  if (status === 'contacted') return 2;
  if (status === 'new_inquiry') return 1;
  return 0;
}

interface AdminUpdateItem {
  id: string;
  referenceCode: string;
  modelName: string;
  atIso: string;
  message: string;
}

function isRoutineCustomerNote(note: string): boolean {
  const lower = note.toLowerCase();
  return (
    lower.startsWith('price inquiry submitted') ||
    lower.startsWith('collection details submitted') ||
    lower.startsWith('inquiry updated') ||
    lower === 'inquiry submitted'
  );
}

export const AccountOverviewPage: React.FC = () => {
  const { user } = useAuth();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    return subscribeToDataChanges([SUBMISSIONS_STORAGE_KEY], () => setTick((t) => t + 1));
  }, []);

  const orders = useMemo(
    () => (user ? listSubmissionsForUser(user.id) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, tick]
  );

  const activeOrders = useMemo(
    () => orders.filter((o) => ACTIVE_STATUSES.includes(o.status)),
    [orders]
  );

  const pastOrders = useMemo(
    () => orders.filter((o) => !ACTIVE_STATUSES.includes(o.status)),
    [orders]
  );

  const pendingOfferOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status !== 'cancelled' &&
          typeof o.adminFinalOfferAed === 'number' &&
          o.offerResponse?.status === 'pending'
      ),
    [orders]
  );

  const adminUpdates = useMemo<AdminUpdateItem[]>(() => {
    const items: AdminUpdateItem[] = [];
    for (const order of orders) {
      const history = order.statusHistory ?? [];
      for (let i = 0; i < history.length; i += 1) {
        const entry = history[i];
        const note = (entry.note ?? '').trim();
        if (!note || isRoutineCustomerNote(note)) continue;
        items.push({
          id: `${order.referenceCode}-${i}-${entry.atIso}`,
          referenceCode: order.referenceCode,
          modelName: order.modelName,
          atIso: entry.atIso,
          message: note,
        });
      }
      if (
        order.assignedCourier &&
        !items.some(
          (it) =>
            it.referenceCode === order.referenceCode &&
            it.message.toLowerCase().includes(order.assignedCourier!.toLowerCase())
        )
      ) {
        items.push({
          id: `${order.referenceCode}-courier`,
          referenceCode: order.referenceCode,
          modelName: order.modelName,
          atIso: order.updatedAtIso || order.createdAtIso,
          message: `Pickup assigned to courier: ${order.assignedCourier}`,
        });
      }
    }
    return items
      .sort((a, b) => new Date(b.atIso).getTime() - new Date(a.atIso).getTime())
      .slice(0, 4);
  }, [orders]);

  if (!user) return null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-['Plus_Jakarta_Sans'] text-lg font-extrabold tracking-[-0.02em] text-[#08141E]">
          Account overview
        </h1>
        <p className="mt-0.5 text-xs font-medium text-[#567185]">
          Track your active pickups and view updates from our team.
        </p>
      </div>

      {/* Responses from Admin */}
      <section className="shadow-ds-card overflow-hidden rounded-2xl border border-[#DCE7EE] bg-white">
        <div className="flex items-center justify-between gap-2 border-b border-[#EDF3F7] bg-[#FAFDFE] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <span className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-lg bg-[#EFF8FD] text-[#2095D3]">
              <MessageSquareText className="h-3.5 w-3.5" />
            </span>
            <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#08141E]">
              Responses from admin
            </h2>
          </div>
          {pendingOfferOrders.length > 0 && (
            <span className="rounded-full border border-[#B5DDF4] bg-[#EFF8FD] px-2.5 py-0.5 text-[11px] font-bold text-[#0F5C88]">
              {pendingOfferOrders.length} awaiting response
            </span>
          )}
        </div>

        <div className="space-y-3 p-4 sm:p-5">
          {pendingOfferOrders.map((order) => (
            <div
              key={`offer-${order.referenceCode}`}
              className="flex flex-col gap-3 rounded-2xl border border-[#B5DDF4] bg-[#EFF8FD] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#2095D3] px-2 py-0.5 text-[10.5px] font-bold text-white">
                    Updated offer
                  </span>
                  <span className="font-mono text-xs font-bold text-[#0F5C88]" dir="ltr">
                    {order.referenceCode}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-[#08141E]">
                  {order.modelName}
                  {order.storage !== 'Custom' ? ` · ${order.storage}` : ''} —{' '}
                  <span className="font-mono text-[#0F5C88]" dir="ltr">
                    {formatAed(order.adminFinalOfferAed ?? getEffectiveOfferAed(order))}
                  </span>
                </p>
                <p className="mt-0.5 text-xs font-medium text-[#3D586D]">
                  Please review and respond to this updated offer from our team.
                </p>
              </div>

              <Link
                to={`/account/orders/${order.referenceCode}`}
                className="btn-press inline-flex h-9.5 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#08141E] px-4 text-xs font-bold text-white hover:bg-[#2095D3]"
              >
                <span>Review &amp; respond</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ))}

          {adminUpdates.length > 0 ? (
            <ul className="divide-y divide-[#F0F5F8]">
              {adminUpdates.map((upd) => (
                <li key={upd.id}>
                  <Link
                    to={`/account/orders/${upd.referenceCode}`}
                    className="-mx-2 flex items-start justify-between gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-[#F4F8FB]"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <Bell className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2095D3]" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0D1E2C]">{upd.message}</p>
                        <p className="mt-0.5 text-[11px] font-medium text-[#7E97AA]">
                          <span className="font-mono text-[#567185]" dir="ltr">
                            {upd.referenceCode}
                          </span>{' '}
                          · {upd.modelName} · {formatDateTime(upd.atIso)}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[#9BB4C7]" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : pendingOfferOrders.length === 0 ? (
            <p className="py-2 text-xs leading-relaxed font-medium text-[#567185]">
              {orders.length > 0
                ? "No responses from our team yet — we'll update you here and on WhatsApp as soon as your booking is reviewed."
                : 'Any counter-offers, pickup confirmations, or messages from our team will appear here.'}
            </p>
          ) : null}
        </div>
      </section>

      {/* Track Pickup & Active Bookings */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="font-['Plus_Jakarta_Sans'] text-base font-extrabold text-[#08141E]">
              Track pickup &amp; active bookings
            </h2>
            {activeOrders.length > 0 && (
              <span className="rounded-full border border-[#DCE7EE] bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0F5C88]">
                {activeOrders.length} active
              </span>
            )}
          </div>
          {orders.length > 0 && (
            <Link
              to="/account/orders"
              className="text-xs font-semibold text-[#2095D3] hover:underline"
            >
              All orders →
            </Link>
          )}
        </div>

        {activeOrders.length === 0 ? (
          <div className="rounded-2xl border border-[#DCE7EE] bg-white p-8 text-center">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EFF8FD] text-[#2095D3]">
              {orders.length > 0 ? (
                <Truck className="h-5 w-5" />
              ) : (
                <Smartphone className="h-5 w-5" />
              )}
            </span>
            <p className="mt-3 font-['Plus_Jakarta_Sans'] text-base font-bold text-[#08141E]">
              No active pickups right now
            </p>
            <p className="mx-auto mt-1 max-w-xs text-xs font-medium text-[#567185]">
              {orders.length > 0
                ? 'Your previous orders are available in your order history.'
                : 'Start a quick phone evaluation to arrange pickup or shipping.'}
            </p>
            <Link
              to={orders.length > 0 ? '/account/orders' : '/sell'}
              className="btn-press mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-[#2095D3] px-5 text-xs font-bold text-white hover:bg-[#187BB2]"
            >
              <span>{orders.length > 0 ? 'View order history' : 'Evaluate a phone'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {activeOrders.map((order) => {
              const img = getModelImage(order.modelId);
              const effAed = getEffectiveOfferAed(order);
              const itemCount = order.items?.length ?? 1;
              const showPrice =
                !(order.valuation.isAgentQuote && typeof order.adminFinalOfferAed !== 'number');
              const locationLabel = order.collectionDetails?.area || order.seller.address.area;
              const progressIdx = getCustomerTrackerIndex(order.status);

              return (
                <div
                  key={order.referenceCode}
                  className="shadow-ds-card overflow-hidden rounded-2xl border border-[#DCE7EE] bg-white p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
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
                        <p className="truncate font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#08141E] sm:text-base">
                          {itemCount > 1
                            ? `${itemCount} phone models (${order.valuation.quantity} units)`
                            : `${order.saleDetails.quantity > 1 ? `${order.saleDetails.quantity}× ` : ''}${order.modelName}${order.storage !== 'Custom' ? ` · ${order.storage}` : ''}`}
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-medium text-[#567185]" dir="ltr">
                          {order.referenceCode}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <SubmissionStatusBadge status={order.status} compact />
                      <span
                        className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#08141E] tabular-nums"
                        dir="ltr"
                      >
                        {showPrice ? formatAed(effAed) : 'Quote'}
                      </span>
                    </div>
                  </div>

                  {/* 4-Step Progress Bar */}
                  <div className="mt-4 grid grid-cols-4 gap-2">
                    {TRACKER_STEPS.map((label, idx) => {
                      const done = idx < progressIdx;
                      return (
                        <div key={label} className="space-y-1.5">
                          <div
                            className={`h-1.5 rounded-full ${
                              done ? 'bg-[#2095D3]' : 'bg-[#E2E8F0]'
                            }`}
                          />
                          <span
                            className={`block truncate text-[10.5px] font-semibold sm:text-[11px] ${
                              done ? 'text-[#0D1E2C]' : 'text-[#7E97AA]'
                            }`}
                          >
                            {label}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Meta Row + Actions */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0F5F8] pt-3">
                    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs font-medium text-[#567185]">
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
                      {order.assignedCourier && (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#0F5C88]">
                          <Truck className="h-3.5 w-3.5 shrink-0" />
                          <span>{order.assignedCourier}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {!order.collectionSubmitted && (
                        <Link
                          to={`/sell?inquiry=${order.referenceCode}`}
                          className="text-xs font-semibold text-[#2095D3] hover:underline"
                        >
                          Complete details
                        </Link>
                      )}
                      <Link
                        to={`/account/orders/${order.referenceCode}`}
                        className="btn-press inline-flex h-9 items-center gap-1.5 rounded-full bg-[#08141E] px-4 text-xs font-bold text-white hover:bg-[#2095D3]"
                      >
                        <span>Track pickup</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Past Orders Summary */}
      {pastOrders.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-['Plus_Jakarta_Sans'] text-base font-extrabold text-[#08141E]">
              Past orders
            </h2>
            <Link
              to="/account/orders"
              className="text-xs font-semibold text-[#2095D3] hover:underline"
            >
              View all ({orders.length})
            </Link>
          </div>
          <div className="space-y-3">
            {pastOrders.slice(0, 2).map((order) => (
              <InquiryCard key={order.referenceCode} order={order} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export default AccountOverviewPage;
