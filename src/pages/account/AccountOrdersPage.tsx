import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Smartphone } from 'lucide-react';
import { InquiryCard } from '../../components/account/InquiryCard';
import { useAuth } from '../../context/AuthContext';
import { subscribeToDataChanges } from '../../lib/storage';
import {
  ACTIVE_STATUSES,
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

  const orders = useMemo(
    () => (user ? listSubmissionsForUser(user.id) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, tick]
  );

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
        <div>
          <h1 className="font-['Plus_Jakarta_Sans'] text-lg font-extrabold tracking-[-0.02em] text-[#08141E]">
            My orders
          </h1>
          <p className="mt-0.5 text-xs font-medium text-[#567185]">
            Each inquiry is shown below. Select any card to view details or track status.
          </p>
        </div>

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
                className={`cursor-pointer whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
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
        <div className="rounded-2xl border border-[#DCE7EE] bg-white p-10 text-center">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EFF8FD] text-[#2095D3]">
            <Smartphone className="h-5 w-5" />
          </span>
          <p className="mt-3 font-['Plus_Jakarta_Sans'] text-base font-bold text-[#08141E]">
            {orders.length === 0 ? 'No orders yet' : 'No orders in this view'}
          </p>
          <p className="mt-1 text-xs font-medium text-[#567185]">
            {orders.length === 0
              ? 'Book your first pickup or shipping inquiry to track it here.'
              : 'Try another filter tab to see your other orders.'}
          </p>
          {orders.length === 0 && (
            <Link
              to="/sell"
              className="btn-press mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-[#2095D3] px-5 text-xs font-bold text-white hover:bg-[#187BB2]"
            >
              <span>Evaluate a phone</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => (
            <InquiryCard key={order.referenceCode} order={order} />
          ))}
        </div>
      )}
    </div>
  );
};

export default AccountOrdersPage;
