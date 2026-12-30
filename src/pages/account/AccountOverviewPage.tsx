import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronRight, Smartphone, Tag } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatOrderSlot } from '../../lib/adminMetadata';
import { subscribeToDataChanges } from '../../lib/storage';
import { formatAed } from '../../lib/valuationEngine';
import { isQuoteExpired, listQuotesForUser, QUOTES_STORAGE_KEY } from '../../services/quoteService';
import {
  ACTIVE_STATUSES,
  getEffectiveOfferAed,
  getPayoutLabel,
  listSubmissionsForUser,
  SUBMISSIONS_STORAGE_KEY,
} from '../../services/submissionService';
import { SubmissionStatusBadge } from '../../components/admin/AdminStatusBadge';

const TRACKER_STEPS = ['New Inquiry', 'Contacted', 'Collection', 'Completed'] as const;

function getCustomerTrackerIndex(status: string): number {
  if (status === 'completed') return 4;
  if (status === 'collection_arranged') return 3;
  if (status === 'contacted') return 2;
  if (status === 'new_inquiry') return 1;
  return 0;
}

export const AccountOverviewPage: React.FC = () => {
  const { user } = useAuth();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    return subscribeToDataChanges([SUBMISSIONS_STORAGE_KEY, QUOTES_STORAGE_KEY], () =>
      setTick((t) => t + 1)
    );
  }, []);

  const orders = useMemo(() => (user ? listSubmissionsForUser(user.id) : []), [user, tick]);
  const quotes = useMemo(() => (user ? listQuotesForUser(user.id) : []), [user, tick]);

  const stats = useMemo(() => {
    const phonesSold = orders
      .filter((o) => o.status === 'completed')
      .reduce((sum, o) => sum + (o.saleDetails.quantity || 1), 0);
    const totalEarned = orders
      .filter((o) => o.status !== 'cancelled' && (o.payoutStatus ?? 'unpaid') === 'paid')
      .reduce((sum, o) => sum + getEffectiveOfferAed(o), 0);
    const activeQuotes = quotes.filter((q) => !q.convertedToOrderRef && !isQuoteExpired(q)).length;
    return { phonesSold, totalEarned, activeQuotes };
  }, [orders, quotes]);

  const activeOrder = useMemo(
    () => orders.find((o) => ACTIVE_STATUSES.includes(o.status)) ?? null,
    [orders]
  );

  const recentOrders = useMemo(() => orders.slice(0, 4), [orders]);

  if (!user) return null;

  return (
    <div className="space-y-5">
      {/* Stat Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-medium text-[#64748B]">Phones sold</p>
          <p className="mt-1.5 font-['Plus_Jakarta_Sans'] text-2xl font-extrabold text-[#0F172A] tabular-nums">
            {stats.phonesSold}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-medium text-[#64748B]">Total earned</p>
          <p className="mt-1.5 font-['Plus_Jakarta_Sans'] text-2xl font-extrabold text-[#187BB2] tabular-nums">
            {formatAed(stats.totalEarned)}
          </p>
        </div>

        <Link
          to="/account/quotes"
          className="card-lift rounded-2xl border border-[#E2E8F0] bg-white p-5 hover:border-[#2095D3]"
        >
          <p className="text-xs font-medium text-[#64748B]">Active quotes</p>
          <div className="mt-1.5 flex items-center justify-between">
            <p className="font-['Plus_Jakarta_Sans'] text-2xl font-extrabold text-[#0F172A] tabular-nums">
              {stats.activeQuotes}
            </p>
            <Tag className="h-4 w-4 text-[#2095D3]" />
          </div>
        </Link>
      </div>

      {/* Active Order Tracker */}
      {activeOrder && (
        <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.03)] sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] font-semibold tracking-wider text-[#2095D3] uppercase">
                Active pickup
              </p>
              <h2 className="mt-1 font-['Plus_Jakarta_Sans'] text-lg font-extrabold text-[#0F172A]">
                {activeOrder.saleDetails.quantity > 1 ? `${activeOrder.saleDetails.quantity}× ` : ''}
                {activeOrder.modelName}
                {activeOrder.storage !== 'Custom' ? ` · ${activeOrder.storage}` : ''}
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {activeOrder.referenceCode} · {formatOrderSlot(activeOrder)} ·{' '}
                {getPayoutLabel(activeOrder.payout)}
              </p>
            </div>

            <div className="flex items-center gap-3">
              {typeof activeOrder.adminFinalOfferAed === 'number' &&
                activeOrder.offerResponse?.status === 'pending' && (
                  <span className="rounded-full border border-[#BAE0F5] bg-[#F0F8FD] px-2.5 py-0.5 text-[11px] font-bold text-[#0B6499]">
                    Updated offer awaiting response
                  </span>
                )}
              <SubmissionStatusBadge status={activeOrder.status} compact />
              <span className="font-mono text-sm font-bold text-[#0F172A] tabular-nums" dir="ltr">
                {!(activeOrder.valuation.isAgentQuote && typeof activeOrder.adminFinalOfferAed !== 'number')
                  ? formatAed(getEffectiveOfferAed(activeOrder))
                  : 'Quote'}
              </span>
            </div>
          </div>

          {/* 4-Step Progress */}
          <div className="mt-5 grid grid-cols-4 gap-2">
            {TRACKER_STEPS.map((label, idx) => {
              const stepDone = idx < getCustomerTrackerIndex(activeOrder.status);
              return (
                <div key={label} className="space-y-1.5">
                  <div
                    className={`h-1.5 rounded-full ${
                      stepDone ? 'bg-[#2095D3]' : 'bg-[#E2E8F0]'
                    }`}
                  />
                  <span
                    className={`block text-[11px] font-semibold ${
                      stepDone ? 'text-[#0F172A]' : 'text-[#94A3B8]'
                    }`}
                  >
                    {label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex justify-end">
            <Link
              to={`/account/orders/${activeOrder.referenceCode}`}
              className="btn-press inline-flex h-10 items-center gap-1.5 rounded-full bg-[#090D16] px-5 text-xs font-bold text-white hover:bg-[#2095D3]"
            >
              <span>View order</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      )}

      {/* Recent Orders or Empty State */}
      <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-['Plus_Jakarta_Sans'] text-base font-extrabold text-[#0F172A]">
            Recent orders
          </h2>
          {orders.length > 0 && (
            <Link
              to="/account/orders"
              className="text-xs font-semibold text-[#2095D3] hover:underline"
            >
              View all ({orders.length})
            </Link>
          )}
        </div>

        {recentOrders.length === 0 ? (
          <div className="py-10 text-center">
            <Smartphone className="mx-auto h-8 w-8 text-[#94A3B8]" />
            <p className="mt-3 font-['Plus_Jakarta_Sans'] text-base font-bold text-[#0F172A]">
              No phones sold yet
            </p>
            <p className="mx-auto mt-1 max-w-xs text-xs text-[#64748B]">
              Get an instant AED offer with pickup or shipping across the UAE, Oman, Qatar &amp; beyond.
            </p>
            <Link
              to="/sell"
              className="btn-press mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-[#2095D3] px-6 text-sm font-bold text-white hover:bg-[#187BB2]"
            >
              <span>Evaluate a phone</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="mt-3 divide-y divide-[#F1F5F9]">
            {recentOrders.map((order) => (
              <Link
                key={order.referenceCode}
                to={`/account/orders/${order.referenceCode}`}
                className="flex items-center justify-between gap-3 py-3.5 transition-colors hover:bg-[#F8FAFC] -mx-2 px-2 rounded-xl"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#0F172A]">
                    {order.saleDetails.quantity > 1 ? `${order.saleDetails.quantity}× ` : ''}
                    {order.modelName}
                    {order.storage !== 'Custom' ? ` · ${order.storage}` : ''}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-[#64748B]">
                    {order.referenceCode} · {order.seller.address.area}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  <SubmissionStatusBadge status={order.status} compact />
                  <span className="font-mono text-xs font-bold text-[#0F172A] tabular-nums" dir="ltr">
                    {!(order.valuation.isAgentQuote && typeof order.adminFinalOfferAed !== 'number')
                      ? formatAed(getEffectiveOfferAed(order))
                      : 'Quote'}
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#94A3B8]" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default AccountOverviewPage;
