import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, Tag } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getModelImage } from '../../lib/adminMetadata';
import { subscribeToDataChanges } from '../../lib/storage';
import { formatAed } from '../../lib/valuationEngine';
import {
  formatQuoteExpiry,
  isQuoteExpired,
  listQuotesForUser,
  QUOTES_STORAGE_KEY,
} from '../../services/quoteService';

export const AccountQuotesPage: React.FC = () => {
  const { user } = useAuth();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    return subscribeToDataChanges([QUOTES_STORAGE_KEY], () => setTick((t) => t + 1));
  }, []);

  const quotes = useMemo(() => (user ? listQuotesForUser(user.id) : []), [user, tick]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#0F172A]">
          Saved quotes
        </h2>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Every instant offer you check is saved here for 48 hours.
        </p>
      </div>

      {quotes.length === 0 ? (
        <div className="rounded-3xl border border-[#E2E8F0] bg-white p-10 text-center">
          <Tag className="mx-auto h-8 w-8 text-[#94A3B8]" />
          <p className="mt-3 font-['Plus_Jakarta_Sans'] text-base font-bold text-[#0F172A]">
            No saved quotes yet
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            Check any phone&apos;s condition to save an instant AED quote here.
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
        <div className="space-y-3">
          {quotes.map((quote) => {
            const img = getModelImage(quote.modelId);
            const expired = isQuoteExpired(quote);
            const booked = Boolean(quote.convertedToOrderRef);

            return (
              <div
                key={quote.quoteRef}
                className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] p-1.5">
                    {img ? (
                      <img
                        src={img}
                        alt={quote.modelName}
                        width={52}
                        height={52}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <Tag className="h-5 w-5 text-[#94A3B8]" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#0F172A]">
                        {quote.quantity > 1 ? `${quote.quantity}× ` : ''}
                        {quote.modelName} · {quote.storage}
                      </p>
                      {booked ? (
                        <span className="rounded-full border border-[#BCE3D4] bg-[#F2FBF7] px-2 py-0.5 text-[10.5px] font-semibold text-[#047857]">
                          Booked
                        </span>
                      ) : expired ? (
                        <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10.5px] font-semibold text-[#64748B]">
                          Expired
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#BAE0F5] bg-[#F0F8FD] px-2 py-0.5 text-[10.5px] font-semibold text-[#0B6499]">
                          <Clock className="h-3 w-3" />
                          {formatQuoteExpiry(quote)}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      <span className="font-mono">{quote.quoteRef}</span> · {quote.conditionTitle}
                      {quote.colorName && quote.colorName !== 'Standard'
                        ? ` · ${quote.colorName}`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-[#F1F5F9] pt-2.5 sm:justify-end sm:border-0 sm:pt-0">
                  <span className="font-mono text-sm font-extrabold text-[#0F172A] tabular-nums">
                    {formatAed(quote.finalEstimateAed)}
                  </span>

                  {booked && quote.convertedToOrderRef ? (
                    <Link
                      to={`/account/orders/${quote.convertedToOrderRef}`}
                      className="btn-press inline-flex h-9 items-center rounded-full border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0F172A] hover:border-[#2095D3]"
                    >
                      View order
                    </Link>
                  ) : expired ? (
                    <Link
                      to={`/sell?brand=${quote.brandId}&model=${quote.modelId}`}
                      className="btn-press inline-flex h-9 items-center rounded-full border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0F172A] hover:border-[#2095D3]"
                    >
                      Re-quote
                    </Link>
                  ) : (
                    <Link
                      to={`/sell?quote=${quote.quoteRef}`}
                      className="btn-press inline-flex h-9 items-center gap-1 rounded-full bg-[#2095D3] px-4 text-xs font-bold text-white hover:bg-[#187BB2]"
                    >
                      <span>Book pickup</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AccountQuotesPage;
