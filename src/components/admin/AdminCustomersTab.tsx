import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Copy,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { buildWhatsAppUrl, formatRelativeTime } from '../../lib/adminMetadata';
import { formatUaeMobile } from '../../lib/phone';
import { formatAed } from '../../lib/valuationEngine';
import { formatQuoteExpiry, isQuoteExpired } from '../../services/quoteService';
import { getEffectiveOfferAed, getPayoutLabel, type CustomerSummary } from '../../services/submissionService';
import { formatAddress } from '../../services/userService';
import type { CustomerAccount, CustomerStatus, SellSubmissionRecord } from '../../types/buyback';
import { OrderSerialStrip, SubmissionStatusBadge } from './AdminStatusBadge';

type CustomerFilter = 'all' | 'active' | 'price_checkers' | 'blocked';
type CustomerSort = 'recent' | 'quotes' | 'lifetime' | 'orders';

interface AdminCustomersTabProps {
  customers: CustomerSummary[];
  selectedUserId: string | null;
  onSelectUserId: (userId: string | null) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onInspectOrder: (record: SellSubmissionRecord) => void;
  onLogOrderForCustomer: (user: CustomerAccount) => void;
  onViewCustomerOrders: (userId: string) => void;
  onViewCustomerActivity?: (userId: string) => void;
  onToggleBlockCustomer: (userId: string, nextStatus: CustomerStatus, note?: string) => void;
  onNotify: (message: string) => void;
}

export const AdminCustomersTab: React.FC<AdminCustomersTabProps> = ({
  customers,
  selectedUserId,
  onSelectUserId,
  searchInputRef,
  onInspectOrder,
  onLogOrderForCustomer,
  onViewCustomerOrders,
  onViewCustomerActivity,
  onToggleBlockCustomer,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CustomerFilter>('all');
  const [sortBy, setSortBy] = useState<CustomerSort>('recent');
  const [noteDraft, setNoteDraft] = useState('');

  const counts = useMemo(
    () => ({
      all: customers.length,
      active: customers.filter((c) => (c.user?.status ?? 'active') === 'active').length,
      price_checkers: customers.filter((c) => c.isPriceChecker).length,
      blocked: customers.filter((c) => c.user?.status === 'blocked').length,
    }),
    [customers]
  );

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = customers.filter((c) => {
      if (filter === 'active' && (c.user?.status ?? 'active') !== 'active') return false;
      if (filter === 'price_checkers' && !c.isPriceChecker) return false;
      if (filter === 'blocked' && c.user?.status !== 'blocked') return false;
      if (q) {
        const hay = [
          c.displayName,
          c.userId,
          c.phoneE164,
          formatUaeMobile(c.phoneE164),
          c.area,
          c.user?.email ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'quotes') return b.quoteCount - a.quoteCount;
      if (sortBy === 'lifetime') return b.totalValueAed - a.totalValueAed;
      if (sortBy === 'orders') return b.orderCount - a.orderCount;
      return new Date(b.lastActivityIso).getTime() - new Date(a.lastActivityIso).getTime();
    });
    return sorted;
  }, [customers, query, filter, sortBy]);

  const selectedCustomer = useMemo(() => {
    if (filteredCustomers.length === 0) return null;
    if (selectedUserId) {
      const match = filteredCustomers.find((c) => c.userId === selectedUserId);
      if (match) return match;
    }
    return filteredCustomers[0];
  }, [filteredCustomers, selectedUserId]);

  const copyField = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onNotify(`${label} copied`);
    } catch {
      onNotify(value);
    }
  };

  if (customers.length === 0) {
    return (
      <div className="rounded-xl border border-[#E4E7EC] bg-white p-10 text-center">
        <p className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#111827]">
          No customers yet
        </p>
        <p className="mt-1 text-xs font-normal text-[#6B7280]">
          Verified sellers appear here automatically when they sign in or submit an order
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search, Filter Pills & Sort */}
      <div className="space-y-3 rounded-xl border border-[#E4E7EC] bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <label htmlFor="customer-search" className="sr-only">
              Search customers
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
              strokeWidth={1.5}
            />
            <input
              ref={searchInputRef}
              id="customer-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, phone, user ID, or location"
              className="h-9 w-full rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] pr-9 pl-9 text-sm text-[#111827] placeholder:text-[#6B7280] focus:border-[#0E74B0] focus:bg-white"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#6B7280] hover:bg-[#E4E7EC]"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            )}
          </div>

          <select
            aria-label="Sort customers"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as CustomerSort)}
            className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 text-xs font-medium text-[#111827] focus:border-[#0E74B0]"
          >
            <option value="recent">Sort: Recent activity</option>
            <option value="quotes">Sort: Most quotes</option>
            <option value="lifetime">Sort: Lifetime value</option>
            <option value="orders">Sort: Most orders</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'active', label: 'Active' },
              { id: 'price_checkers', label: 'Price checkers' },
              { id: 'blocked', label: 'Blocked' },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  active
                    ? 'border-[#111827] bg-[#111827] text-white'
                    : 'border-[#E4E7EC] bg-[#F8F9FA] text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`font-mono text-[11px] ${active ? 'text-[#D1D5DB]' : 'text-[#6B7280]'}`}>
                  {counts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Master-Detail Grid */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <section className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white lg:col-span-7">
          {filteredCustomers.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#6B7280]">No customers match this filter</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-xs font-medium text-[#6B7280]">
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3 text-right">Quotes</th>
                    <th className="px-4 py-3 text-right">Orders</th>
                    <th className="px-4 py-3 text-right">Conv.</th>
                    <th className="px-4 py-3 text-right">Total AED</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC] text-xs">
                  {filteredCustomers.map((c) => {
                    const isSelected = selectedCustomer?.userId === c.userId;
                    const isBlocked = c.user?.status === 'blocked';
                    return (
                      <tr
                        key={c.userId}
                        onClick={() => {
                          onSelectUserId(c.userId);
                          setNoteDraft(c.user?.adminNote ?? '');
                        }}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#EFF7FC]' : 'hover:bg-[#F8F9FA]'
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-[#111827]">{c.displayName}</span>
                            {c.isPriceChecker && (
                              <span className="rounded border border-[#F3D9B1] bg-[#FEF9F2] px-1.5 py-0.5 text-[10px] font-medium text-[#B45309]">
                                Price checker
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-[#6B7280]">
                            {c.phoneE164 ? formatUaeMobile(c.phoneE164) : 'Deleted'} Ã‚· {c.area}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#111827]">
                          {c.quoteCount}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#111827]">
                          {c.orderCount}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#6B7280]">
                          {c.conversionPct}%
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-[#111827]">
                          {formatAed(c.totalValueAed)}
                        </td>
                        <td className="px-4 py-3">
                          {isBlocked ? (
                            <span className="inline-flex items-center rounded-md border border-[#F3C5C5] bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-medium text-[#B91C1C]">
                              Blocked
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-md border border-[#BCE3D4] bg-[#F2FBF7] px-2 py-0.5 text-[11px] font-medium text-[#047857]">
                              Active
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* 5-col Detail Panel */}
        {selectedCustomer && (
          <aside className="space-y-4 rounded-xl border border-[#E4E7EC] bg-white p-5 lg:col-span-5">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E4E7EC] pb-4">
              <div>
                <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#111827]">
                  {selectedCustomer.displayName}
                </h2>
                <p className="mt-0.5 font-mono text-[11px] text-[#6B7280]">
                  {selectedCustomer.userId} Ã‚· Active {formatRelativeTime(selectedCustomer.lastActivityIso)}
                </p>
              </div>
              {selectedCustomer.isPriceChecker && (
                <span className="rounded-md border border-[#F3D9B1] bg-[#FEF9F2] px-2 py-0.5 text-[11px] font-medium text-[#B45309]">
                  Price checker ({selectedCustomer.quoteCount} quotes, 0 orders)
                </span>
              )}
            </div>

            {/* Quick KPIs */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-2.5">
                <p className="text-[11px] text-[#6B7280]">Quotes</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#111827]">
                  {selectedCustomer.quoteCount}
                </p>
              </div>
              <div className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-2.5">
                <p className="text-[11px] text-[#6B7280]">Orders</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#111827]">
                  {selectedCustomer.orderCount}
                </p>
              </div>
              <div className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-2.5">
                <p className="text-[11px] text-[#6B7280]">Conversion</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#0B6499]">
                  {selectedCustomer.conversionPct}%
                </p>
              </div>
            </div>

            {/* Contact & Address */}
            <div className="space-y-2 text-xs">
              {selectedCustomer.phoneE164 && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2">
                  <span className="flex items-center gap-2 font-mono font-medium text-[#111827]">
                    <Phone className="h-3.5 w-3.5 text-[#6B7280]" strokeWidth={1.5} />
                    {formatUaeMobile(selectedCustomer.phoneE164)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => copyField('Phone', selectedCustomer.phoneE164)}
                      className="cursor-pointer rounded border border-[#E4E7EC] bg-white p-1 text-[#4B5563] hover:text-[#111827]"
                      title="Copy phone"
                    >
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                    <a
                      href={buildWhatsAppUrl(
                        selectedCustomer.phoneE164,
                        `Hello ${selectedCustomer.displayName}, reaching out from arsouq.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded border border-[#BCE3D4] bg-[#F2FBF7] px-2 py-0.5 font-medium text-[#047857]"
                    >
                      WhatsApp
                    </a>
                  </div>
                </div>
              )}

              {selectedCustomer.user?.email && (
                <div className="flex items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-[#111827]">
                  <Mail className="h-3.5 w-3.5 text-[#6B7280]" strokeWidth={1.5} />
                  <span className="truncate">{selectedCustomer.user.email}</span>
                </div>
              )}

              <div className="flex items-start gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-[#111827]">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6B7280]" strokeWidth={1.5} />
                <div>
                  {selectedCustomer.user && selectedCustomer.user.addresses.length > 0 ? (
                    selectedCustomer.user.addresses.map((a) => (
                      <p key={a.id} className="leading-snug">
                        {a.building ? formatAddress(a) : `${a.area}${a.country ? `, ${a.country}` : ''}`}
                        {a.isDefault ? ' (default)' : ''}
                      </p>
                    ))
                  ) : (
                    <p>{selectedCustomer.area}</p>
                  )}
                </div>
              </div>

              {selectedCustomer.user && (
                <p className="px-1 text-[11px] text-[#6B7280]">
                  Default payout: <span className="font-medium text-[#111827]">{getPayoutLabel(selectedCustomer.user.payout)}</span>
                </p>
              )}
            </div>

            {/* Block / Unblock Control */}
            {selectedCustomer.user && (
              <div className="space-y-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3">
                <p className="text-xs font-medium text-[#111827]">Account access</p>
                <input
                  type="text"
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Optional admin note (e.g. reason for blocking)"
                  className="h-8 w-full rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs focus:border-[#0E74B0]"
                />
                {selectedCustomer.user.status === 'blocked' ? (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleBlockCustomer(selectedCustomer.userId, 'active', noteDraft)
                    }
                    className="btn-press inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#047857] text-xs font-medium text-white hover:bg-[#065F46]"
                  >
                    <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
                    <span>Unblock account</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleBlockCustomer(selectedCustomer.userId, 'blocked', noteDraft)
                    }
                    className="btn-press inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] text-xs font-medium text-[#B91C1C] hover:bg-[#FEE2E2]"
                  >
                    <Ban className="h-4 w-4" strokeWidth={1.5} />
                    <span>Block account</span>
                  </button>
                )}
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-wrap gap-2">
              {selectedCustomer.user && (
                <button
                  type="button"
                  onClick={() => onLogOrderForCustomer(selectedCustomer.user!)}
                  className="btn-press inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#0E74B0] px-3 text-xs font-medium text-white hover:bg-[#0B5E90]"
                >
                  <Plus className="h-4 w-4" strokeWidth={1.5} />
                  <span>Log order</span>
                </button>
              )}
              {selectedCustomer.orderCount > 0 && (
                <button
                  type="button"
                  onClick={() => onViewCustomerOrders(selectedCustomer.userId)}
                  className="btn-press inline-flex h-8 flex-1 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                >
                  View orders
                </button>
              )}
              {onViewCustomerActivity && (
                <button
                  type="button"
                  onClick={() => onViewCustomerActivity(selectedCustomer.userId)}
                  className="btn-press inline-flex h-8 flex-1 cursor-pointer items-center justify-center rounded-lg border border-[#BAE0F5] bg-[#EFF7FC] px-3 text-xs font-medium text-[#0B6499] hover:bg-[#DCEFFA]"
                >
                  Click activity
                </button>
              )}
            </div>

            {/* Orders List */}
            {selectedCustomer.orders.length > 0 && (
              <div className="border-t border-[#E4E7EC] pt-3">
                <p className="mb-2 text-xs font-medium text-[#6B7280]">
                  Orders ({selectedCustomer.orders.length})
                </p>
                <div className="space-y-2">
                  {selectedCustomer.orders.map((order) => (
                    <button
                      key={order.referenceCode}
                      type="button"
                      onClick={() => onInspectOrder(order)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-left text-xs hover:border-[#0E74B0]"
                    >
                      <div className="min-w-0">
                        <OrderSerialStrip record={order} />
                        <p className="mt-0.5 truncate font-medium text-[#111827]">
                          {order.modelName} Ã‚· {order.storage}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <SubmissionStatusBadge status={order.status} compact />
                        <p className="mt-0.5 font-mono text-[11px] font-medium text-[#111827]">
                          {formatAed(getEffectiveOfferAed(order))}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quotes List */}
            <div className="border-t border-[#E4E7EC] pt-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[#6B7280]">
                <Tag className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Quote log ({selectedCustomer.quotes.length})</span>
              </p>
              {selectedCustomer.quotes.length === 0 ? (
                <p className="text-xs text-[#9CA3AF]">No quotes viewed yet</p>
              ) : (
                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                  {selectedCustomer.quotes.map((q) => {
                    const expired = isQuoteExpired(q);
                    return (
                      <div
                        key={q.quoteRef}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 py-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#111827]">
                            {q.modelName} Ã‚· {q.storage} Ã‚· {q.conditionTitle}
                          </p>
                          <p className="font-mono text-[#6B7280]">
                            {q.quoteRef} Ã‚·{' '}
                            {q.convertedToOrderRef
                              ? `Booked (${q.convertedToOrderRef})`
                              : expired
                                ? 'Expired'
                                : formatQuoteExpiry(q)}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono font-medium text-[#111827]">
                          {formatAed(q.finalEstimateAed)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
