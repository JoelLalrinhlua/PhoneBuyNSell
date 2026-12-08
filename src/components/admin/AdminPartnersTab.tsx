import React, { useMemo, useState } from 'react';
import {
  Building2,
  Copy,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { buildWhatsAppUrl, formatRelativeTime } from '../../lib/adminMetadata';
import { formatAed } from '../../lib/valuationEngine';
import { aggregatePartners, getEffectiveOfferAed } from '../../services/submissionService';
import type { B2BAccountProfile, SellSubmissionRecord } from '../../types/buyback';
import { OrderSerialStrip, SubmissionStatusBadge } from './AdminStatusBadge';

type PartnerSort = 'lifetime' | 'unpaid' | 'units' | 'recent';

interface AdminPartnersTabProps {
  submissions: SellSubmissionRecord[];
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onInspectOrder: (record: SellSubmissionRecord) => void;
  onLogOrderForPartner: (account: B2BAccountProfile) => void;
  onViewPartnerInSubmissions: (accountCode: string) => void;
  onNotify: (message: string) => void;
}

export const AdminPartnersTab: React.FC<AdminPartnersTabProps> = ({
  submissions,
  searchInputRef,
  onInspectOrder,
  onLogOrderForPartner,
  onViewPartnerInSubmissions,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<PartnerSort>('lifetime');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const partners = useMemo(() => aggregatePartners(submissions), [submissions]);

  const filteredPartners = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? partners.filter((p) => {
          const hay = [
            p.account.companyName,
            p.account.accountCode,
            p.account.contactPerson,
            p.account.tradeLicenseEmirate,
            p.account.contactPhone,
            p.account.contactEmail,
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        })
      : partners;

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'unpaid') return b.unpaidAed - a.unpaidAed;
      if (sortBy === 'units') return b.totalUnits - a.totalUnits;
      if (sortBy === 'recent') {
        return new Date(b.lastSubmissionIso).getTime() - new Date(a.lastSubmissionIso).getTime();
      }
      return b.totalValueAed - a.totalValueAed;
    });
    return sorted;
  }, [partners, query, sortBy]);

  const selectedPartner = useMemo(() => {
    if (filteredPartners.length === 0) return null;
    if (selectedKey) {
      const match = filteredPartners.find((p) => p.key === selectedKey);
      if (match) return match;
    }
    return filteredPartners[0];
  }, [filteredPartners, selectedKey]);

  const copyField = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onNotify(`${label} copied`);
    } catch {
      onNotify(`Copy failed — ${value}`);
    }
  };

  if (partners.length === 0) {
    return (
      <div className="rounded-xl border border-[#E4E7EC] bg-white p-10 text-center">
        <p className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#111827]">
          No partner accounts recorded yet
        </p>
        <p className="mt-1 text-xs font-normal text-[#6B7280]">
          Partner ledgers populate automatically from incoming device submissions
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search & Sort Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E4E7EC] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <label htmlFor="partner-search" className="sr-only">
            Search partners
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
            strokeWidth={1.5}
          />
          <input
            ref={searchInputRef}
            id="partner-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search company, code, contact, or emirate"
            className="h-9 w-full rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] pr-9 pl-9 text-sm text-[#111827] placeholder:text-[#6B7280] focus:border-[#0E74B0] focus:bg-white focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear partner search"
              className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#6B7280] hover:bg-[#E4E7EC]"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Sort partners"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as PartnerSort)}
            className="h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 text-xs font-medium text-[#111827] focus:border-[#0E74B0] focus:outline-none"
          >
            <option value="lifetime">Sort: Lifetime value</option>
            <option value="unpaid">Sort: Unpaid balance</option>
            <option value="units">Sort: Units supplied</option>
            <option value="recent">Sort: Most recent</option>
          </select>
        </div>
      </div>

      {/* Master-Detail Grid */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* 7-col Partner Table */}
        <section className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white lg:col-span-7">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-xs font-medium text-[#6B7280]">
                  <th className="px-4 py-3">Partner</th>
                  <th className="px-4 py-3">Emirate</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                  <th className="px-4 py-3 text-right">Units</th>
                  <th className="px-4 py-3 text-right">Unpaid</th>
                  <th className="px-4 py-3 text-right">Lifetime value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] text-xs">
                {filteredPartners.map((p) => {
                  const active = selectedPartner?.key === p.key;
                  return (
                    <tr
                      key={p.key}
                      onClick={() => setSelectedKey(p.key)}
                      className={`cursor-pointer transition-colors duration-150 ${
                        active ? 'bg-[#EFF7FC]' : 'hover:bg-[#F8F9FA]'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#111827]">{p.account.companyName}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#6B7280]">
                          {p.account.accountCode} · {p.account.contactPerson}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[#4B5563]">
                        {p.account.tradeLicenseEmirate}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[#111827] tabular-nums">
                        {p.orderCount}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[#111827] tabular-nums">
                        {p.totalUnits}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[#B45309] tabular-nums">
                        {p.unpaidAed > 0 ? formatAed(p.unpaidAed) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium text-[#111827] tabular-nums">
                        {formatAed(p.totalValueAed)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* 5-col Selected Partner Dossier */}
        {selectedPartner && (
          <aside className="rounded-xl border border-[#E4E7EC] bg-white p-5 lg:col-span-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#6B7280]" strokeWidth={1.5} />
                  <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#111827]">
                    {selectedPartner.account.companyName}
                  </h2>
                </div>
                <p className="mt-1 font-mono text-xs text-[#6B7280]">
                  {selectedPartner.account.accountCode} · {selectedPartner.account.tradeLicenseEmirate},
                  UAE
                </p>
              </div>
              <span className="font-mono text-xs text-[#6B7280]">
                Last order {formatRelativeTime(selectedPartner.lastSubmissionIso)}
              </span>
            </div>

            {/* Key Ledger Figures */}
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-3">
              <div>
                <p className="text-[11px] font-normal text-[#6B7280]">Lifetime</p>
                <p className="mt-0.5 font-mono text-xs font-semibold text-[#111827] tabular-nums">
                  {formatAed(selectedPartner.totalValueAed)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-normal text-[#6B7280]">Settled</p>
                <p className="mt-0.5 font-mono text-xs font-semibold text-[#047857] tabular-nums">
                  {formatAed(selectedPartner.settledAed)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-normal text-[#6B7280]">Avg order</p>
                <p className="mt-0.5 font-mono text-xs font-semibold text-[#111827] tabular-nums">
                  {formatAed(selectedPartner.avgOrderAed)}
                </p>
              </div>
            </div>

            {/* Contact & Settlement Details */}
            <div className="mt-4 space-y-2 border-t border-[#E4E7EC] pt-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#111827]">
                  {selectedPartner.account.contactPerson}
                </span>
                <div className="flex items-center gap-1.5">
                  <a
                    href={`tel:${selectedPartner.account.contactPhone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E4E7EC] bg-white px-2 py-1 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                  >
                    <Phone className="h-4 w-4 text-[#6B7280]" strokeWidth={1.5} />
                    <span>Call</span>
                  </a>
                  <a
                    href={buildWhatsAppUrl(
                      selectedPartner.account.contactPhone,
                      `Hello ${selectedPartner.account.contactPerson}, checking in from arsouq operations.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-md border border-[#BCE3D4] bg-[#F2FBF7] px-2 py-1 text-xs font-medium text-[#047857] hover:bg-[#E5F6EE]"
                  >
                    WhatsApp
                  </a>
                  <a
                    href={`mailto:${selectedPartner.account.contactEmail}`}
                    aria-label="Email partner"
                    className="inline-flex items-center justify-center rounded-md border border-[#E4E7EC] bg-white p-1 text-[#4B5563] hover:border-[#0E74B0]"
                  >
                    <Mail className="h-4 w-4" strokeWidth={1.5} />
                  </a>
                </div>
              </div>

              <div className="flex items-start justify-between gap-2 rounded-lg bg-[#F8F9FA] p-2.5">
                <div className="flex min-w-0 items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#6B7280]" strokeWidth={1.5} />
                  <span className="text-xs text-[#4B5563]">
                    {selectedPartner.account.registeredAddress}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => copyField('Address', selectedPartner.account.registeredAddress)}
                  aria-label="Copy address"
                  className="shrink-0 cursor-pointer rounded-md p-1 text-[#6B7280] hover:bg-[#E4E7EC] hover:text-[#111827]"
                >
                  <Copy className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#F8F9FA] px-2.5 py-2">
                <span className="font-mono text-xs text-[#111827]">
                  {selectedPartner.account.maskedIban}
                </span>
                <button
                  type="button"
                  onClick={() => copyField('IBAN', selectedPartner.account.maskedIban)}
                  aria-label="Copy IBAN"
                  className="shrink-0 cursor-pointer rounded-md p-1 text-[#6B7280] hover:bg-[#E4E7EC] hover:text-[#111827]"
                >
                  <Copy className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            {/* Partner Actions */}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onLogOrderForPartner(selectedPartner.account)}
                className="btn-press inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#0E74B0] px-3 text-xs font-medium text-white hover:bg-[#0B5E90]"
              >
                <Plus className="h-4 w-4" strokeWidth={1.5} />
                <span>Log order for partner</span>
              </button>
              <button
                type="button"
                onClick={() => onViewPartnerInSubmissions(selectedPartner.account.accountCode)}
                className="btn-press h-9 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:bg-[#F4F6F8]"
              >
                Filter orders
              </button>
            </div>

            {/* Partner Orders List */}
            <div className="mt-5 border-t border-[#E4E7EC] pt-4">
              <p className="text-xs font-medium text-[#6B7280]">
                Consignments ({selectedPartner.orders.length})
              </p>
              <div className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1">
                {selectedPartner.orders.map((order) => {
                  const effAed = getEffectiveOfferAed(order);
                  return (
                    <button
                      key={order.referenceCode}
                      type="button"
                      onClick={() => onInspectOrder(order)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-left transition-colors duration-150 hover:border-[#0E74B0] hover:bg-white"
                    >
                      <div className="min-w-0">
                        <OrderSerialStrip record={order} />
                        <p className="mt-1 truncate text-xs font-medium text-[#111827]">
                          {order.saleDetails.quantity > 1 ? `${order.saleDetails.quantity}× ` : ''}
                          {order.modelName}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-mono text-xs font-medium text-[#111827] tabular-nums">
                          {effAed > 0 ? formatAed(effAed) : 'Quote'}
                        </p>
                        <div className="mt-1">
                          <SubmissionStatusBadge status={order.status} compact />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
