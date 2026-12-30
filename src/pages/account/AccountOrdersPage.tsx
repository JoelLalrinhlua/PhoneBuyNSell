import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronRight, Smartphone } from 'lucide-react';
import { SubmissionStatusBadge } from '../../components/admin/AdminStatusBadge';
import { useAuth } from '../../context/AuthContext';
import { formatDateShort, formatOrderSlot, getModelImage } from '../../lib/adminMetadata';
import { subscribeToDataChanges } from '../../lib/storage';
import { formatAed } from '../../lib/valuationEngine';
import {
  ACTIVE_STATUSES,
  getEffectiveOfferAed,
  getPayoutLabel,
  listSubmissionsForUser,
  SUBMISSIONS_STORAGE_KEY,
} from '../../services/submissionService';

type OrderFilter = 'all' | 'active' | 'completed' | 'cancelled';

export const AccountOrdersPage: React.FC = () => {
  const { user } = useAuth();
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    return subscribeToDataChanges([SUBMISSIONS_STORAGE_KEY], () => setTick((t) => t + 1));
  }, []);

  const orders = useMemo(() => (user ? listSubmissionsForUser(user.id) : []), [user, tick]);

  const counts = useMemo(
    () => ({
      all: orders.length,
      active: orders.filter((o) => ACTIVE_STATUSES.includes(o.status)).length,
      completed: orders.filter((o) => o.status === 'completed').length,
      cancelled: orders.filter((o) => o.status === 'cancelled').length,
    }),
    [orders]
  );

  const filtered = useMemo(() => {
    if (filter === 'active') return orders.filter((o) => ACTIVE_STATUSES.includes(o.status));
    if (filter === 'completed') return orders.filter((o) => o.status === 'completed');
    if (filter === 'cancelled') return orders.filter((o) => o.status === 'cancelled');
    return orders;
  }, [orders, filter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#0F172A]">
          My orders
        </h2>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter orders">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'active', label: 'Active' },
              { id: 'completed', label: 'Completed' },
              { id: 'cancelled', label: 'Cancelled' },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`cursor-pointer whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#08141E] bg-[#08141E] text-white'
                    : 'border-[#DCE7EE] bg-white text-[#3D586D] hover:border-[#2095D3]'
                }`}
              >
                {tab.label} <span className="font-mono opacity-75">({counts[tab.id]})</span>
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-[#E2E8F0] bg-white p-10 text-center">
          <Smartphone className="mx-auto h-8 w-8 text-[#94A3B8]" />
          <p className="mt-3 font-['Plus_Jakarta_Sans'] text-base font-bold text-[#0F172A]">
            {orders.length === 0 ? 'No orders yet' : 'No orders in this view'}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            {orders.length === 0
              ? 'Book your first pickup or shipping enquiry to track it here.'
              : 'Try another filter tab to see your other orders.'}
          </p>
          {orders.length === 0 && (
            <Link
              to="/sell"
              className="btn-press mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-[#2095D3] px-6 text-sm font-bold text-white hover:bg-[#187BB2]"
            >
              <span>Evaluate a phone</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => {
            const img = getModelImage(order.modelId);
            const effAed = getEffectiveOfferAed(order);
            return (
              <Link
                key={order.referenceCode}
                to={`/account/orders/${order.referenceCode}`}
                className="card-lift flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 hover:border-[#2095D3] sm:flex-row sm:items-center sm:justify-between sm:p-5"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] p-1.5">
                    {img ? (
                      <img
                        src={img}
                        alt={order.modelName}
                        width={52}
                        height={52}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <Smartphone className="h-5 w-5 text-[#94A3B8]" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#0F172A] sm:text-base">
                        {order.saleDetails.quantity > 1 ? `${order.saleDetails.quantity}× ` : ''}
                        {order.modelName}
                        {order.storage !== 'Custom' ? ` · ${order.storage}` : ''}
                      </p>
                      <SubmissionStatusBadge status={order.status} compact />
                    </div>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      <span className="font-mono font-medium text-[#334155]">
                        {order.referenceCode}
                      </span>{' '}
                      · {formatDateShort(order.createdAtIso)} · {formatOrderSlot(order)}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-[#567185]">
                      {order.seller.address.area} · {getPayoutLabel(order.payout)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-[#EDF3F7] pt-2.5 sm:justify-end sm:border-0 sm:pt-0">
                  <div className="text-start sm:text-end">
                    <p className="font-mono text-sm font-extrabold text-[#0D1E2C] tabular-nums" dir="ltr">
                      {!(order.valuation.isAgentQuote && typeof order.adminFinalOfferAed !== 'number')
                        ? formatAed(effAed)
                        : 'Agent Quote'}
                    </p>
                    <p className="text-xs font-medium text-[#567185]">
                      {order.conditionTitle}
                    </p>
                  </div>
                  <ChevronRight className="h-4.5 w-4.5 shrink-0 text-[#94A3B8]" />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AccountOrdersPage;
