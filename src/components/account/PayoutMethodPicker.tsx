import React from 'react';
import { Banknote, Building2 } from 'lucide-react';
import type { PayoutPreference } from '../../types/buyback';

interface PayoutMethodPickerProps {
  value: PayoutPreference;
  onChange: (next: PayoutPreference) => void;
  showNote?: boolean;
  error?: string;
  compact?: boolean;
  idPrefix?: string;
}

export const PayoutMethodPicker: React.FC<PayoutMethodPickerProps> = ({
  value,
  onChange,
  showNote = true,
  error,
  compact = false,
  idPrefix = 'payout',
}) => {
  const isBank = value.method === 'bank';

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Payout method">
        <button
          type="button"
          role="radio"
          aria-checked={!isBank}
          onClick={() => onChange({ method: 'cash' })}
          className={`btn-press flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors ${
            compact ? 'h-9' : 'h-11'
          } ${
            !isBank
              ? 'border-[#2095D3] bg-[#F0F8FD] text-[#0F172A] ring-1 ring-[#2095D3]'
              : 'border-[#CBD5E1] bg-white text-[#475569] hover:border-[#2095D3]'
          }`}
        >
          <Banknote className={`h-4 w-4 ${!isBank ? 'text-[#2095D3]' : 'text-[#64748B]'}`} />
          <span>Cash at pickup</span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={isBank}
          onClick={() =>
            onChange({
              method: 'bank',
              accountName: value.accountName ?? '',
              iban: value.iban ?? '',
            })
          }
          className={`btn-press flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors ${
            compact ? 'h-9' : 'h-11'
          } ${
            isBank
              ? 'border-[#2095D3] bg-[#F0F8FD] text-[#0F172A] ring-1 ring-[#2095D3]'
              : 'border-[#CBD5E1] bg-white text-[#475569] hover:border-[#2095D3]'
          }`}
        >
          <Building2 className={`h-4 w-4 ${isBank ? 'text-[#2095D3]' : 'text-[#64748B]'}`} />
          <span>Bank transfer</span>
        </button>
      </div>

      {isBank && (
        <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-holder`}
              className="block text-[11px] font-semibold text-[#334155]"
            >
              Account holder name
            </label>
            <input
              id={`${idPrefix}-holder`}
              type="text"
              value={value.accountName ?? ''}
              onChange={(e) => onChange({ ...value, method: 'bank', accountName: e.target.value })}
              placeholder="Name on bank account"
              className="mt-1 h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#2095D3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-iban`}
              className="block text-[11px] font-semibold text-[#334155]"
            >
              UAE IBAN
            </label>
            <input
              id={`${idPrefix}-iban`}
              type="text"
              value={value.iban ?? ''}
              onChange={(e) =>
                onChange({
                  ...value,
                  method: 'bank',
                  iban: e.target.value.toUpperCase().replace(/[^A-Z0-9\s]/g, ''),
                })
              }
              placeholder="AE07 0331 2345 6789 0123 456"
              className="mt-1 h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 font-mono text-xs text-[#0F172A] focus:border-[#2095D3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
            />
          </div>
        </div>
      )}

      {error && <p className="text-xs font-medium text-[#DC2626]">{error}</p>}

      {showNote && (
        <p className="text-[11.5px] text-[#64748B]">
          You can change your payout method later from your order page before payment.
        </p>
      )}
    </div>
  );
};
