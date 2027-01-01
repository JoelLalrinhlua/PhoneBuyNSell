import React, { useState } from 'react';
import {
  BadgeCheck,
  Check,
  CreditCard,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  User,
} from 'lucide-react';
import { PayoutMethodPicker } from '../../components/account/PayoutMethodPicker';
import { useAuth } from '../../context/AuthContext';
import { DEFAULT_COUNTRY, SHIPPING_COUNTRIES } from '../../data/dubaiAreas';
import { formatUaeMobile } from '../../lib/phone';
import {
  addAddress,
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

  // Saved pickup / shipping addresses
  const [editingAddrId, setEditingAddrId] = useState<string | 'new' | null>(null);
  const [addrCountry, setAddrCountry] = useState<string>(DEFAULT_COUNTRY);
  const [addrCity, setAddrCity] = useState('');
  const [addrShopNo, setAddrShopNo] = useState('');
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

  const startEditAddress = (addr: SavedAddress | 'new') => {
    setAddrError(null);
    if (addr === 'new') {
      setEditingAddrId('new');
      setAddrCountry(DEFAULT_COUNTRY);
      setAddrCity('');
      setAddrShopNo('');
      setAddrStreet('');
      setAddrLandmark('');
    } else {
      setEditingAddrId(addr.id);
      setAddrCountry(addr.country || DEFAULT_COUNTRY);
      setAddrCity(addr.area || '');
      setAddrShopNo(addr.shopNumber ?? addr.flat ?? '');
      setAddrStreet(addr.building || addr.street || '');
      setAddrLandmark(addr.landmark ?? '');
    }
  };

  const handleSaveAddress = (e: React.FormEvent) => {
    e.preventDefault();
    setAddrError(null);
    if (addrCity.trim().length < 2) {
      setAddrError('Enter your city.');
      return;
    }
    if (addrStreet.trim().length < 2) {
      setAddrError('Enter your street name.');
      return;
    }
    const payload = {
      country: addrCountry,
      area: addrCity.trim(),
      shopNumber: addrShopNo.trim() || undefined,
      building: addrStreet.trim(),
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
      <div>
        <h1 className="font-['Plus_Jakarta_Sans'] text-lg font-extrabold tracking-[-0.02em] text-[#08141E]">
          Profile
        </h1>
        <p className="mt-0.5 text-xs font-medium text-[#567185]">
          Manage your personal details, saved addresses, and payout preference.
        </p>
      </div>

      {/* Personal Information */}
      <form
        onSubmit={handleSaveProfile}
        className="shadow-ds-card overflow-hidden rounded-2xl border border-[#DCE7EE] bg-white"
      >
        <div className="flex items-center gap-2 border-b border-[#EDF3F7] bg-[#FAFDFE] px-5 py-3.5">
          <span className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-lg bg-[#EFF8FD] text-[#2095D3]">
            <User className="h-3.5 w-3.5" />
          </span>
          <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#08141E]">
            Personal information
          </h2>
        </div>

        <div className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-semibold text-[#0D1E2C]">
                Full name
              </label>
              <input
                id="prof-name"
                type="text"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (profileMsg) setProfileMsg(null);
                }}
                className="mt-1.5 h-10.5 w-full rounded-xl border border-[#C5D5E0] bg-white px-3.5 text-sm font-medium text-[#0D1E2C] focus:border-[#2095D3]"
              />
            </div>

            <div>
              <label htmlFor="prof-email" className="block text-xs font-semibold text-[#0D1E2C]">
                Email <span className="font-normal text-[#7E97AA]">(optional)</span>
              </label>
              <input
                id="prof-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (profileMsg) setProfileMsg(null);
                }}
                placeholder="you@example.com"
                className="mt-1.5 h-10.5 w-full rounded-xl border border-[#C5D5E0] bg-white px-3.5 text-sm font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3]"
              />
            </div>
          </div>

          {/* Locked read-only WhatsApp number */}
          <div>
            <p className="block text-xs font-semibold text-[#0D1E2C]">WhatsApp number</p>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE7EE] bg-[#F4F8FB] px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 shrink-0 text-[#7E97AA]" />
                <span className="font-mono text-xs font-semibold text-[#3D586D]" dir="ltr">
                  {formatUaeMobile(user.phoneE164)}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF8FD] px-2 py-0.5 text-[10.5px] font-semibold text-[#0F5C88]">
                <BadgeCheck className="h-3 w-3 shrink-0" />
                Verified
              </span>
            </div>
            <p className="mt-1 text-[11px] font-medium text-[#7E97AA]">
              Linked to your account and cannot be changed.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EDF3F7] bg-[#FAFDFE] px-5 py-3">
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
            className="btn-press inline-flex h-9.5 cursor-pointer items-center gap-1.5 rounded-full bg-[#08141E] px-5 text-xs font-bold text-white hover:bg-[#2095D3]"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Save changes</span>
          </button>
        </div>
      </form>

      {/* Saved Pickup / Shipping Addresses */}
      <section className="shadow-ds-card overflow-hidden rounded-2xl border border-[#DCE7EE] bg-white">
        <div className="flex items-center justify-between gap-2 border-b border-[#EDF3F7] bg-[#FAFDFE] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-lg bg-[#EFF8FD] text-[#2095D3]">
              <MapPin className="h-3.5 w-3.5" />
            </span>
            <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#08141E]">
              Saved addresses
            </h2>
          </div>

          {editingAddrId !== 'new' && (
            <button
              type="button"
              onClick={() => startEditAddress('new')}
              className="btn-press inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#C5D5E0] bg-white px-3 text-xs font-semibold text-[#0D1E2C] hover:border-[#2095D3]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add address</span>
            </button>
          )}
        </div>

        <div className="space-y-3 p-5">
          <div className="space-y-2.5">
            {user.addresses.map((addr) => (
              <div
                key={addr.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#DCE7EE] bg-[#F4F8FB] p-3.5"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#2095D3]" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#0D1E2C]">
                        {[addr.area, addr.country || DEFAULT_COUNTRY].filter(Boolean).join(', ')}
                      </span>
                      {addr.isDefault && (
                        <span className="rounded-full bg-[#DCEFFA] px-2 py-0.5 text-[10px] font-semibold text-[#0F5C88]">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-[#567185]">
                      {addr.building ? formatAddress(addr) : 'Street address not set yet'}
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
                      className="cursor-pointer rounded-full border border-[#C5D5E0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3D586D] hover:border-[#2095D3]"
                    >
                      Set default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startEditAddress(addr)}
                    aria-label="Edit address"
                    className="cursor-pointer rounded-full border border-[#C5D5E0] bg-white p-1.5 text-[#3D586D] hover:border-[#2095D3]"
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
                      className="cursor-pointer rounded-full border border-[#FECACA] bg-white p-1.5 text-[#DC2626]"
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
              className="space-y-3 rounded-2xl border border-[#B5DDF4] bg-[#EFF8FD]/60 p-4"
            >
              <p className="text-xs font-bold text-[#0D1E2C]">
                {editingAddrId === 'new' ? 'New address' : 'Edit address'}
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="prof-addr-country"
                    className="block text-[11px] font-semibold text-[#3D586D]"
                  >
                    Country / Region
                  </label>
                  <select
                    id="prof-addr-country"
                    value={addrCountry}
                    onChange={(e) => setAddrCountry(e.target.value)}
                    className="mt-1 h-10 w-full cursor-pointer rounded-xl border border-[#C5D5E0] bg-white px-3 text-sm font-medium text-[#0D1E2C] focus:border-[#2095D3]"
                  >
                    {SHIPPING_COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="prof-addr-city"
                    className="block text-[11px] font-semibold text-[#3D586D]"
                  >
                    City
                  </label>
                  <input
                    id="prof-addr-city"
                    type="text"
                    value={addrCity}
                    onChange={(e) => setAddrCity(e.target.value)}
                    placeholder="e.g. Dubai, Abu Dhabi, Muscat"
                    className="mt-1 h-10 w-full rounded-xl border border-[#C5D5E0] bg-white px-3 text-sm font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prof-addr-shop"
                    className="block text-[11px] font-semibold text-[#3D586D]"
                  >
                    Shop / Office / Apartment / Villa No.
                  </label>
                  <input
                    id="prof-addr-shop"
                    type="text"
                    value={addrShopNo}
                    onChange={(e) => setAddrShopNo(e.target.value)}
                    placeholder="e.g. Shop 14 / Office 203"
                    className="mt-1 h-10 w-full rounded-xl border border-[#C5D5E0] bg-white px-3 text-sm font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prof-addr-street"
                    className="block text-[11px] font-semibold text-[#3D586D]"
                  >
                    Street name
                  </label>
                  <input
                    id="prof-addr-street"
                    type="text"
                    value={addrStreet}
                    onChange={(e) => setAddrStreet(e.target.value)}
                    placeholder="e.g. Al Rigga Street"
                    className="mt-1 h-10 w-full rounded-xl border border-[#C5D5E0] bg-white px-3 text-sm font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="prof-addr-landmark"
                  className="block text-[11px] font-semibold text-[#3D586D]"
                >
                  Landmark (optional)
                </label>
                <input
                  id="prof-addr-landmark"
                  type="text"
                  value={addrLandmark}
                  onChange={(e) => setAddrLandmark(e.target.value)}
                  placeholder="e.g. Opposite Al Fahidi Metro Exit 2"
                  className="mt-1 h-10 w-full rounded-xl border border-[#C5D5E0] bg-white px-3 text-sm font-medium text-[#0D1E2C] placeholder:text-[#7E97AA] focus:border-[#2095D3]"
                />
              </div>

              {addrError && <p className="text-xs font-medium text-[#DC2626]">{addrError}</p>}

              <div className="flex gap-2">
                <button
                  type="submit"
                  className="btn-press h-9 cursor-pointer rounded-full bg-[#2095D3] px-4 text-xs font-bold text-white hover:bg-[#187BB2]"
                >
                  Save address
                </button>
                <button
                  type="button"
                  onClick={() => setEditingAddrId(null)}
                  className="h-9 cursor-pointer rounded-full border border-[#C5D5E0] bg-white px-4 text-xs font-semibold text-[#3D586D]"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Default Payout Preference */}
      <form
        onSubmit={handleSavePayout}
        className="shadow-ds-card overflow-hidden rounded-2xl border border-[#DCE7EE] bg-white"
      >
        <div className="flex items-center gap-2 border-b border-[#EDF3F7] bg-[#FAFDFE] px-5 py-3.5">
          <span className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-lg bg-[#EFF8FD] text-[#2095D3]">
            <CreditCard className="h-3.5 w-3.5" />
          </span>
          <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#08141E]">
            Default payout method
          </h2>
        </div>

        <div className="p-5">
          <PayoutMethodPicker
            value={payout}
            onChange={(next) => {
              setPayout(next);
              if (payoutMsg) setPayoutMsg(null);
            }}
            idPrefix="prof-payout"
            error={payoutMsg?.kind === 'error' ? payoutMsg.text : undefined}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EDF3F7] bg-[#FAFDFE] px-5 py-3">
          {payoutMsg?.kind === 'ok' ? (
            <span className="text-xs font-semibold text-[#047857]">{payoutMsg.text}</span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="btn-press inline-flex h-9.5 cursor-pointer items-center gap-1.5 rounded-full bg-[#08141E] px-5 text-xs font-bold text-white hover:bg-[#2095D3]"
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
