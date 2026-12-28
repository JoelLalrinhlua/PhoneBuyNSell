import React, { useState } from 'react';
import { Check, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { DubaiAreaSelect } from '../../components/account/DubaiAreaSelect';
import { PayoutMethodPicker } from '../../components/account/PayoutMethodPicker';
import { OtpInput } from '../../components/auth/OtpInput';
import { MOCK_OTP_CODE } from '../../config/security';
import { useAuth } from '../../context/AuthContext';
import {
  DEFAULT_COUNTRY,
  DEFAULT_DUBAI_AREA,
  SHIPPING_COUNTRIES,
  type DubaiArea,
} from '../../data/dubaiAreas';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';
import {
  formatUaeMobile,
  formatWhatsAppInput,
  normalizeWhatsAppNumber,
} from '../../lib/phone';
import { otpIsMock, sendOtp, verifyOtp } from '../../services/otpService';
import {
  addAddress,
  changeUserPhone,
  deleteAddress,
  formatAddress,
  setDefaultAddress,
  setPayoutPreference,
  updateAddress,
  updateProfile,
} from '../../services/userService';
import type { PayoutPreference, SavedAddress } from '../../types/buyback';

export const AccountProfilePage: React.FC = () => {
  const { user, refreshUser } = useAuth();

  // Personal details
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [profileMsg, setProfileMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Change mobile number via OTP
  const [phoneFlow, setPhoneFlow] = useState<'idle' | 'input' | 'otp'>('idle');
  const [newLocalPhone, setNewLocalPhone] = useState('');
  const [newPhoneE164, setNewPhoneE164] = useState('');
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneMsg, setPhoneMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Saved pickup / shipping addresses
  const [editingAddrId, setEditingAddrId] = useState<string | 'new' | null>(null);
  const [addrArea, setAddrArea] = useState<DubaiArea>(DEFAULT_DUBAI_AREA);
  const [addrCountry, setAddrCountry] = useState<string>(DEFAULT_COUNTRY);
  const [addrBuilding, setAddrBuilding] = useState('');
  const [addrFlat, setAddrFlat] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrLandmark, setAddrLandmark] = useState('');
  const [addrError, setAddrError] = useState<string | null>(null);

  // Default payout preference
  const [payout, setPayout] = useState<PayoutPreference>(user?.payout ?? { method: 'cash' });
  const [payoutMsg, setPayoutMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  if (!user) return null;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    if (fullName.trim().length < 2) {
      setProfileMsg({ kind: 'error', text: 'Enter your full name.' });
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setProfileMsg({ kind: 'error', text: 'Enter a valid email or leave blank.' });
      return;
    }
    updateProfile(user.id, { fullName: fullName.trim(), email: email.trim() });
    refreshUser();
    setProfileMsg({ kind: 'ok', text: 'Saved' });
  };

  const handleSendPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneMsg(null);
    const e164 = normalizeWhatsAppNumber(newLocalPhone);
    if (!e164) {
      setPhoneMsg({ kind: 'error', text: 'Enter a valid WhatsApp number (e.g. 050 123 4567).' });
      return;
    }
    if (e164 === user.phoneE164) {
      setPhoneMsg({ kind: 'error', text: 'That is already your current number.' });
      return;
    }
    setPhoneBusy(true);
    const res = await sendOtp(e164);
    setPhoneBusy(false);
    if (!res.ok) {
      setPhoneMsg({ kind: 'error', text: res.error ?? 'Could not send code.' });
      return;
    }
    setNewPhoneE164(e164);
    setPhoneOtp('');
    setPhoneFlow('otp');
  };

  const handleVerifyNewPhone = async (codeArg?: string) => {
    const code = codeArg ?? phoneOtp;
    if (!newPhoneE164 || code.length !== 6) return;
    setPhoneMsg(null);
    setPhoneBusy(true);
    const res = await verifyOtp(newPhoneE164, code);
    setPhoneBusy(false);
    if (!res.ok) {
      setPhoneMsg({ kind: 'error', text: res.error ?? 'Invalid code.' });
      setPhoneOtp('');
      return;
    }
    const changed = changeUserPhone(user.id, newPhoneE164);
    if (!changed.ok) {
      setPhoneMsg({ kind: 'error', text: changed.error ?? 'Unable to update number.' });
      return;
    }
    refreshUser();
    setPhoneFlow('idle');
    setNewLocalPhone('');
    setPhoneOtp('');
    setPhoneMsg({ kind: 'ok', text: 'Mobile number updated.' });
  };

  const startEditAddress = (addr: SavedAddress | 'new') => {
    setAddrError(null);
    if (addr === 'new') {
      setEditingAddrId('new');
      setAddrArea(DEFAULT_DUBAI_AREA);
      setAddrCountry(DEFAULT_COUNTRY);
      setAddrBuilding('');
      setAddrFlat('');
      setAddrStreet('');
      setAddrLandmark('');
    } else {
      setEditingAddrId(addr.id);
      setAddrArea(addr.area);
      setAddrCountry(addr.country || DEFAULT_COUNTRY);
      setAddrBuilding(addr.building);
      setAddrFlat(addr.flat ?? '');
      setAddrStreet(addr.street ?? '');
      setAddrLandmark(addr.landmark ?? '');
    }
  };

  const handleSaveAddress = (e: React.FormEvent) => {
    e.preventDefault();
    setAddrError(null);
    if (addrBuilding.trim().length < 2) {
      setAddrError('Enter your building or villa name.');
      return;
    }
    const payload = {
      area: addrArea,
      country: addrCountry,
      building: addrBuilding.trim(),
      flat: addrFlat.trim() || undefined,
      street: addrStreet.trim() || undefined,
      landmark: addrLandmark.trim() || undefined,
    };
    if (editingAddrId === 'new') {
      addAddress(user.id, payload);
    } else if (editingAddrId) {
      updateAddress(user.id, editingAddrId, payload);
    }
    refreshUser();
    setEditingAddrId(null);
  };

  const handleSavePayout = (e: React.FormEvent) => {
    e.preventDefault();
    setPayoutMsg(null);
    const res = setPayoutPreference(user.id, payout);
    if (!res.ok) {
      setPayoutMsg({ kind: 'error', text: res.error ?? 'Check your payout details.' });
      return;
    }
    refreshUser();
    setPayoutMsg({ kind: 'ok', text: 'Default payout preference saved.' });
  };

  return (
    <div className="space-y-5">
      <h2 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#0F172A]">
        Profile &amp; preferences
      </h2>

      {/* Personal Details */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-3xl border border-[#E2E8F0] bg-white p-5 sm:p-6"
      >
        <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#0F172A]">
          Personal details
        </h3>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-semibold text-[#0F172A]">
              Full name
            </label>
            <input
              id="prof-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#CBD5E1] px-3.5 text-sm focus:border-[#2095D3]"
            />
          </div>

          <div>
            <label htmlFor="prof-email" className="block text-xs font-semibold text-[#0F172A]">
              Email <span className="font-normal text-[#94A3B8]">(optional)</span>
            </label>
            <input
              id="prof-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#CBD5E1] px-3.5 text-sm focus:border-[#2095D3]"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {profileMsg ? (
            <span
              className={`text-xs font-semibold ${
                profileMsg.kind === 'ok' ? 'text-[#047857]' : 'text-[#DC2626]'
              }`}
            >
              {profileMsg.text}
            </span>
          ) : (
            <span />
          )}

          <button
            type="submit"
            className="btn-press inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[#090D16] px-5 text-xs font-bold text-white hover:bg-[#2095D3]"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Save details</span>
          </button>
        </div>
      </form>

      {/* Mobile Number (OTP Change) */}
      <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#0F172A]">
              Verified WhatsApp number
            </h3>
            <p className="mt-0.5 font-mono text-sm font-semibold text-[#334155]">
              {formatUaeMobile(user.phoneE164)}
            </p>
          </div>
          {phoneFlow === 'idle' && (
            <button
              type="button"
              onClick={() => {
                setPhoneMsg(null);
                setPhoneFlow('input');
              }}
              className="btn-press h-9 cursor-pointer rounded-full border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0F172A] hover:border-[#2095D3]"
            >
              Change number
            </button>
          )}
        </div>

        {phoneFlow === 'input' && (
          <form onSubmit={handleSendPhoneOtp} className="mt-4 space-y-3 border-t border-[#F1F5F9] pt-4">
            <label htmlFor="new-phone-input" className="block text-xs font-semibold text-[#0F172A]">
              New WhatsApp number
            </label>
            <div
              dir="ltr"
              className="flex h-11 items-center rounded-xl border border-[#C5D5E0] bg-white px-3 focus-within:border-[#2095D3]"
            >
              <WhatsAppIcon className="h-4.5 w-4.5 shrink-0 text-[#25D366]" />
              <input
                id="new-phone-input"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={newLocalPhone}
                onChange={(e) => setNewLocalPhone(formatWhatsAppInput(e.target.value))}
                placeholder="050 123 4567"
                className="w-full min-w-0 bg-transparent px-2.5 py-1 font-mono text-sm font-semibold text-[#0D1E2C] placeholder:font-medium placeholder:text-[#7E97AA]"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={phoneBusy}
                className="btn-press h-9 cursor-pointer rounded-full bg-[#2095D3] px-4 text-xs font-bold text-white disabled:opacity-50"
              >
                {phoneBusy ? 'Sending...' : 'Send code'}
              </button>
              <button
                type="button"
                onClick={() => setPhoneFlow('idle')}
                className="h-9 cursor-pointer rounded-full border border-[#CBD5E1] px-4 text-xs font-semibold text-[#475569]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {phoneFlow === 'otp' && (
          <div className="mt-4 space-y-3 border-t border-[#F1F5F9] pt-4">
            <p className="text-xs text-[#64748B]">
              Enter the 6-digit code sent to{' '}
              <span className="font-mono font-semibold text-[#0F172A]">
                {formatUaeMobile(newPhoneE164)}
              </span>
            </p>
            {otpIsMock && (
              <p className="rounded-xl border border-[#BAE0F5] bg-[#F0F8FD] px-3 py-1.5 text-xs text-[#0B6499]">
                Test mode: enter <span className="font-mono font-bold">{MOCK_OTP_CODE}</span>
              </p>
            )}
            <div className="max-w-xs">
              <OtpInput
                value={phoneOtp}
                onChange={setPhoneOtp}
                onComplete={(code) => handleVerifyNewPhone(code)}
                disabled={phoneBusy}
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={phoneBusy || phoneOtp.length !== 6}
                onClick={() => handleVerifyNewPhone()}
                className="btn-press h-9 cursor-pointer rounded-full bg-[#2095D3] px-4 text-xs font-bold text-white disabled:opacity-50"
              >
                {phoneBusy ? 'Verifying...' : 'Confirm number'}
              </button>
              <button
                type="button"
                onClick={() => setPhoneFlow('idle')}
                className="h-9 cursor-pointer rounded-full border border-[#CBD5E1] px-4 text-xs font-semibold text-[#475569]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {phoneMsg && (
          <p
            className={`mt-3 text-xs font-semibold ${
              phoneMsg.kind === 'ok' ? 'text-[#047857]' : 'text-[#DC2626]'
            }`}
          >
            {phoneMsg.text}
          </p>
        )}
      </section>

      {/* Saved Pickup / Shipping Addresses */}
      <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#0F172A]">
            Saved addresses
          </h3>
          {editingAddrId !== 'new' && (
            <button
              type="button"
              onClick={() => startEditAddress('new')}
              className="btn-press inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#CBD5E1] px-3 text-xs font-semibold text-[#0F172A] hover:border-[#2095D3]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add address</span>
            </button>
          )}
        </div>

        <div className="mt-3 space-y-2.5">
          {user.addresses.map((addr) => (
            <div
              key={addr.id}
              className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#2095D3]" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#0F172A]">{addr.area}</span>
                    {addr.isDefault && (
                      <span className="rounded-full bg-[#EBF7FD] px-2 py-0.5 text-[10px] font-semibold text-[#187BB2]">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#475569]">
                    {addr.building ? formatAddress(addr) : 'Building name not set yet'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {!addr.isDefault && (
                  <button
                    type="button"
                    onClick={() => {
                      setDefaultAddress(user.id, addr.id);
                      refreshUser();
                    }}
                    className="cursor-pointer rounded-full border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569] hover:border-[#2095D3]"
                  >
                    Set default
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => startEditAddress(addr)}
                  aria-label="Edit address"
                  className="cursor-pointer rounded-full border border-[#CBD5E1] bg-white p-1.5 text-[#475569] hover:border-[#2095D3]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                {user.addresses.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      deleteAddress(user.id, addr.id);
                      refreshUser();
                    }}
                    aria-label="Delete address"
                    className="cursor-pointer rounded-full border border-[#FECACA] bg-white p-1.5 text-[#B91C1C]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {editingAddrId && (
          <form
            onSubmit={handleSaveAddress}
            className="mt-4 space-y-3 rounded-2xl border border-[#BAE0F5] bg-[#F8FCFF] p-4"
          >
            <p className="text-xs font-bold text-[#0F172A]">
              {editingAddrId === 'new' ? 'New address' : 'Edit address'}
            </p>
            <select
              aria-label="Country or region"
              value={addrCountry}
              onChange={(e) => setAddrCountry(e.target.value)}
              className="h-10 w-full cursor-pointer rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm font-medium text-[#0F172A] focus:border-[#2095D3]"
            >
              {SHIPPING_COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <DubaiAreaSelect value={addrArea} onChange={setAddrArea} />
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={addrBuilding}
                onChange={(e) => setAddrBuilding(e.target.value)}
                placeholder="Building / villa name *"
                className="h-10 rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm focus:border-[#2095D3]"
              />
              <input
                type="text"
                value={addrFlat}
                onChange={(e) => setAddrFlat(e.target.value)}
                placeholder="Flat / villa no."
                className="h-10 rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm focus:border-[#2095D3]"
              />
              <input
                type="text"
                value={addrStreet}
                onChange={(e) => setAddrStreet(e.target.value)}
                placeholder="Street (optional)"
                className="h-10 rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm focus:border-[#2095D3]"
              />
              <input
                type="text"
                value={addrLandmark}
                onChange={(e) => setAddrLandmark(e.target.value)}
                placeholder="Landmark (optional)"
                className="h-10 rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm focus:border-[#2095D3]"
              />
            </div>
            {addrError && <p className="text-xs font-medium text-[#DC2626]">{addrError}</p>}
            <div className="flex gap-2">
              <button
                type="submit"
                className="btn-press h-9 cursor-pointer rounded-full bg-[#2095D3] px-4 text-xs font-bold text-white"
              >
                Save address
              </button>
              <button
                type="button"
                onClick={() => setEditingAddrId(null)}
                className="h-9 cursor-pointer rounded-full border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#475569]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Default Payout Preference */}
      <form
        onSubmit={handleSavePayout}
        className="rounded-3xl border border-[#E2E8F0] bg-white p-5 sm:p-6"
      >
        <h3 className="mb-3 font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#0F172A]">
          Default payout preference
        </h3>
        <PayoutMethodPicker
          value={payout}
          onChange={setPayout}
          idPrefix="prof-payout"
          error={payoutMsg?.kind === 'error' ? payoutMsg.text : undefined}
        />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {payoutMsg?.kind === 'ok' ? (
            <span className="text-xs font-semibold text-[#047857]">{payoutMsg.text}</span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="btn-press inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[#090D16] px-5 text-xs font-bold text-white hover:bg-[#2095D3]"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Save payout</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export default AccountProfilePage;
