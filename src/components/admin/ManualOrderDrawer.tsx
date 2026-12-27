import React, { useEffect, useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { getAdminCatalog } from '../../services/catalogService';
import { DEFAULT_DUBAI_AREA, DUBAI_AREAS, type DubaiArea } from '../../data/dubaiAreas';
import { formatUaeMobile, normalizeUaeMobile } from '../../lib/phone';
import { toLocalDateKey } from '../../lib/pickupSlots';
import { calculateCatalogValuation, formatAed } from '../../lib/valuationEngine';
import type { AdminCreateOrderInput, CustomerSummary } from '../../services/submissionService';
import { getDefaultAddress, validatePayout } from '../../services/userService';
import {
  MAX_PHONES_PER_ORDER,
  type BrandId,
  type ConditionId,
  type CustomerAccount,
  type PayoutPreference,
  type PayoutStatus,
  type PickupWindow,
  type StorageCapacity,
  type SubmissionStatus,
} from '../../types/buyback';
import { PayoutMethodPicker } from '../account/PayoutMethodPicker';

export interface ManualOrderPrefillQuote {
  brandId: BrandId;
  modelId: string;
  storage: StorageCapacity;
  conditionId: ConditionId;
  quantity: number;
}

interface ManualOrderDrawerProps {
  isOpen: boolean;
  customers: CustomerSummary[];
  knownCouriers: string[];
  prefillCustomer?: CustomerAccount | null;
  prefillQuote?: ManualOrderPrefillQuote | null;
  onClose: () => void;
  onCreate: (input: AdminCreateOrderInput) => void;
}

export const ManualOrderDrawer: React.FC<ManualOrderDrawerProps> = (props) => {
  if (!props.isOpen) return null;
  const formKey = `${props.prefillCustomer?.id ?? 'new'}-${props.prefillQuote?.modelId ?? 'default'}-${props.prefillQuote?.conditionId ?? ''}`;
  return <ManualOrderDrawerContent key={formKey} {...props} />;
};

const ManualOrderDrawerContent: React.FC<ManualOrderDrawerProps> = ({
  customers,
  knownCouriers,
  prefillCustomer,
  prefillQuote,
  onClose,
  onCreate,
}) => {
  const catalog = useMemo(() => getAdminCatalog(), []);
  const initialModel =
    catalog.models.find((m) => m.id === prefillQuote?.modelId) ?? catalog.models[0];
  const initialAddr = prefillCustomer ? getDefaultAddress(prefillCustomer) : null;
  const tomorrowDefault = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toLocalDateKey(d);
  }, []);

  const [isCustomDevice, setIsCustomDevice] = useState(false);
  const [brandId, setBrandId] = useState<BrandId>(
    prefillQuote?.brandId ?? initialModel?.brandId ?? 'apple'
  );
  const [modelId, setModelId] = useState<string>(initialModel?.id ?? '');
  const [customDeviceName, setCustomDeviceName] = useState('');
  const [storage, setStorage] = useState<StorageCapacity>(
    prefillQuote?.storage ?? initialModel?.variants[0]?.capacity ?? '128 GB'
  );
  const [colorName, setColorName] = useState<string>(initialModel?.colors[0]?.name ?? 'Standard');
  const [phoneTypeId, setPhoneTypeId] = useState<string>(catalog.phoneTypes[0]?.id ?? '');
  const [phoneStyleId, setPhoneStyleId] = useState<string>(catalog.phoneStyles[0]?.id ?? '');
  const [conditionId, setConditionId] = useState<ConditionId>(
    prefillQuote?.conditionId ?? 'zero-scratch'
  );
  const [quantity, setQuantity] = useState<number>(
    Math.min(MAX_PHONES_PER_ORDER, Math.max(1, prefillQuote?.quantity ?? 1))
  );
  const [shopNumber, setShopNumber] = useState(initialAddr?.shopNumber ?? '');

  const [agreedOfferInput, setAgreedOfferInput] = useState('');
  const [expectedResaleInput, setExpectedResaleInput] = useState('');

  const [status, setStatus] = useState<SubmissionStatus>('new_inquiry');
  const [pickupDate, setPickupDate] = useState<string>(tomorrowDefault);
  const [pickupWindow, setPickupWindow] = useState<PickupWindow>('morning');
  const [assignedCourier, setAssignedCourier] = useState('');
  const [payoutStatus, setPayoutStatus] = useState<PayoutStatus>('unpaid');
  const [payout, setPayout] = useState<PayoutPreference>(
    prefillCustomer?.payout ?? { method: 'cash' }
  );

  // Customer selection
  const [selectedUserId, setSelectedUserId] = useState<string>(prefillCustomer?.id ?? '__new__');
  const [fullName, setFullName] = useState(prefillCustomer?.fullName ?? '');
  const [phoneInput, setPhoneInput] = useState(
    prefillCustomer ? formatUaeMobile(prefillCustomer.phoneE164) : '+971 '
  );
  const [email, setEmail] = useState(prefillCustomer?.email ?? '');
  const [area, setArea] = useState<DubaiArea>(initialAddr?.area ?? DEFAULT_DUBAI_AREA);
  const [building, setBuilding] = useState(initialAddr?.building ?? '');
  const [flat, setFlat] = useState(initialAddr?.flat ?? '');

  const [notes, setNotes] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const brandModels = useMemo(
    () => catalog.models.filter((m) => m.brandId === brandId),
    [catalog.models, brandId]
  );

  const selectedModel = useMemo(
    () => brandModels.find((m) => m.id === modelId) ?? brandModels[0] ?? catalog.models[0],
    [brandModels, modelId, catalog.models]
  );

  const validStorage = selectedModel?.variants.some((s) => s.capacity === storage)
    ? storage
    : selectedModel?.variants[0]?.capacity ?? '128 GB';

  const liveValuation = useMemo(() => {
    if (isCustomDevice || !selectedModel) {
      return calculateCatalogValuation({
        catalog,
        model: null,
        variantIdOrCapacity: null,
        conditionId: 'others-agent',
        quantity,
      });
    }
    return calculateCatalogValuation({
      catalog,
      model: selectedModel,
      variantIdOrCapacity: validStorage,
      phoneTypeId: phoneTypeId || null,
      phoneStyleId: phoneStyleId || null,
      conditionId,
      quantity,
    });
  }, [catalog, isCustomDevice, selectedModel, validStorage, phoneTypeId, phoneStyleId, conditionId, quantity]);

  const parsedAgreedOffer =
    agreedOfferInput.trim() === '' ? undefined : Math.max(0, Math.round(Number(agreedOfferInput)));
  const parsedResale =
    expectedResaleInput.trim() === ''
      ? undefined
      : Math.max(0, Math.round(Number(expectedResaleInput)));

  const effectiveOffer =
    typeof parsedAgreedOffer === 'number' && !Number.isNaN(parsedAgreedOffer)
      ? parsedAgreedOffer
      : liveValuation.finalEstimateAed;

  const liveMargin =
    typeof parsedResale === 'number' && !Number.isNaN(parsedResale) && effectiveOffer > 0
      ? parsedResale - effectiveOffer
      : null;

  const selectableCustomers = useMemo(
    () => customers.filter((c) => c.user !== null).map((c) => c.user!),
    [customers]
  );

  const applyCustomerPreset = (userId: string) => {
    setSelectedUserId(userId);
    if (userId === '__new__') {
      setFullName('');
      setPhoneInput('+971 ');
      setEmail('');
      setArea(DEFAULT_DUBAI_AREA);
      setBuilding('');
      setFlat('');
      setPayout({ method: 'cash' });
      return;
    }
    const found = selectableCustomers.find((u) => u.id === userId);
    if (!found) return;
    const def = getDefaultAddress(found);
    setFullName(found.fullName);
    setPhoneInput(formatUaeMobile(found.phoneE164));
    setEmail(found.email ?? '');
    setArea(def?.area ?? DEFAULT_DUBAI_AREA);
    setBuilding(def?.building ?? '');
    setFlat(def?.flat ?? '');
    setPayout(found.payout ?? { method: 'cash' });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (isCustomDevice && customDeviceName.trim().length < 2) {
      setFormError('Enter the custom phone model and storage');
      return;
    }
    if (fullName.trim().length < 2) {
      setFormError('Enter the customer name');
      return;
    }
    const normalizedPhone = normalizeUaeMobile(phoneInput);
    if (!normalizedPhone) {
      setFormError('Enter a valid UAE mobile number (e.g. +971 50 123 4567)');
      return;
    }
    const payoutError = validatePayout(payout);
    if (payoutError) {
      setFormError(payoutError);
      return;
    }

    onCreate({
      isCustomDevice,
      brandId: isCustomDevice ? 'other' : brandId,
      modelId: selectedModel.id,
      customDeviceName: isCustomDevice ? customDeviceName.trim() : undefined,
      storage: isCustomDevice ? 'Custom' : validStorage,
      colorName: isCustomDevice ? 'Standard' : colorName,
      phoneTypeId: isCustomDevice ? undefined : phoneTypeId || undefined,
      phoneStyleId: isCustomDevice ? undefined : phoneStyleId || undefined,
      conditionId: isCustomDevice ? 'others-agent' : conditionId,
      quantity,
      shopNumber: shopNumber.trim() || undefined,
      pickupDate,
      pickupWindow,
      status,
      payout,
      adminFinalOfferAed:
        typeof parsedAgreedOffer === 'number' && !Number.isNaN(parsedAgreedOffer)
          ? parsedAgreedOffer
          : undefined,
      expectedResaleAed:
        typeof parsedResale === 'number' && !Number.isNaN(parsedResale)
          ? parsedResale
          : undefined,
      assignedCourier: assignedCourier.trim() || undefined,
      payoutStatus,
      notes: notes.trim() || undefined,
      internalNotes: internalNotes.trim() || undefined,
      customer: {
        userId: selectedUserId !== '__new__' ? selectedUserId : undefined,
        fullName: fullName.trim(),
        phoneE164: normalizedPhone,
        email: email.trim() || undefined,
        address: {
          shopNumber: shopNumber.trim() || undefined,
          area,
          building: building.trim() || '',
          flat: flat.trim() || undefined,
        },
      },
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Log manual buyback order"
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div
        onClick={onClose}
        className="backdrop-fade fixed inset-0 bg-[#111317]/50 backdrop-blur-[1px]"
      />

      <div className="sheet-enter fade-group relative z-10 flex h-full w-full max-w-2xl flex-col bg-[#F4F8FB] shadow-ds-modal sm:rounded-l-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E4E7EC] bg-white px-6 py-4 sm:rounded-tl-2xl">
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#111827]">
              Log manual order
            </h2>
            <p className="mt-0.5 text-xs font-normal text-[#6B7280]">
              Record a walk-in or WhatsApp phone buyback order in Dubai
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#4B5563] hover:bg-[#F4F6F8] hover:text-[#111827]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* 1. Device */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Device specification
              </h3>
              <div className="inline-flex rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-0.5">
                <button
                  type="button"
                  onClick={() => setIsCustomDevice(false)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium ${
                    !isCustomDevice ? 'bg-white text-[#111827] shadow-2xs' : 'text-[#6B7280]'
                  }`}
                >
                  Catalog
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomDevice(true);
                    setStatus('new_inquiry');
                  }}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium ${
                    isCustomDevice ? 'bg-white text-[#111827] shadow-2xs' : 'text-[#6B7280]'
                  }`}
                >
                  Unlisted
                </button>
              </div>
            </div>

            {!isCustomDevice ? (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="manual-brand" className="block text-xs font-medium text-[#4B5563]">
                    Brand
                  </label>
                  <select
                    id="manual-brand"
                    value={brandId}
                    onChange={(e) => {
                      const nextB = e.target.value as BrandId;
                      setBrandId(nextB);
                      const first = catalog.models.find((m) => m.brandId === nextB);
                      if (first) {
                        setModelId(first.id);
                        setStorage(first.variants[0]?.capacity ?? '128 GB');
                        setColorName(first.colors[0]?.name ?? 'Standard');
                      }
                    }}
                    className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                  >
                    {catalog.brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="manual-model" className="block text-xs font-medium text-[#4B5563]">
                    Model
                  </label>
                  <select
                    id="manual-model"
                    value={selectedModel.id}
                    onChange={(e) => {
                      const nextM = catalog.models.find((m) => m.id === e.target.value);
                      setModelId(e.target.value);
                      if (nextM) {
                        setStorage(nextM.variants[0]?.capacity ?? '128 GB');
                        setColorName(nextM.colors[0]?.name ?? 'Standard');
                      }
                    }}
                    className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                  >
                    {brandModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="manual-storage" className="block text-xs font-medium text-[#4B5563]">
                    Storage
                  </label>
                  <select
                    id="manual-storage"
                    value={validStorage}
                    onChange={(e) => setStorage(e.target.value as StorageCapacity)}
                    className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                  >
                    {selectedModel.variants.map((s) => (
                      <option key={s.id} value={s.capacity}>
                        {s.capacity}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="manual-color" className="block text-xs font-medium text-[#4B5563]">
                    Color
                  </label>
                  <input
                    id="manual-color"
                    type="text"
                    value={colorName}
                    onChange={(e) => setColorName(e.target.value)}
                    list="manual-model-colors"
                    className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                  />
                  <datalist id="manual-model-colors">
                    {selectedModel.colors.map((c) => (
                      <option key={c.name} value={c.name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="manual-type" className="block text-xs font-medium text-[#4B5563]">
                    Phone type
                  </label>
                  <select
                    id="manual-type"
                    value={phoneTypeId}
                    onChange={(e) => setPhoneTypeId(e.target.value)}
                    className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827]"
                  >
                    <option value="">None</option>
                    {catalog.phoneTypes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="manual-style" className="block text-xs font-medium text-[#4B5563]">
                    Phone style
                  </label>
                  <select
                    id="manual-style"
                    value={phoneStyleId}
                    onChange={(e) => setPhoneStyleId(e.target.value)}
                    className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827]"
                  >
                    <option value="">None</option>
                    {catalog.phoneStyles.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="manual-condition" className="block text-xs font-medium text-[#4B5563]">
                    Condition grade
                  </label>
                  <select
                    id="manual-condition"
                    value={conditionId}
                    onChange={(e) => setConditionId(e.target.value as ConditionId)}
                    className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                  >
                    {catalog.conditionTiers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} â€” {t.summary}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <label htmlFor="manual-custom-device" className="block text-xs font-medium text-[#4B5563]">
                  Unlisted phone name and storage
                </label>
                <input
                  id="manual-custom-device"
                  type="text"
                  value={customDeviceName}
                  onChange={(e) => setCustomDeviceName(e.target.value)}
                  placeholder="Honor Magic7 Pro 512 GB"
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                />
              </div>
            )}

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="manual-qty" className="block text-xs font-medium text-[#4B5563]">
                  Quantity (1â€“{MAX_PHONES_PER_ORDER})
                </label>
                <input
                  id="manual-qty"
                  type="number"
                  min={1}
                  max={MAX_PHONES_PER_ORDER}
                  value={quantity}
                  onChange={(e) =>
                    setQuantity(
                      Math.min(MAX_PHONES_PER_ORDER, Math.max(1, parseInt(e.target.value, 10) || 1))
                    )
                  }
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm text-[#111827] focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                />
              </div>

              <div>
                <label htmlFor="manual-shop-no" className="block text-xs font-medium text-[#4B5563]">
                  Shop number (optional)
                </label>
                <input
                  id="manual-shop-no"
                  type="text"
                  value={shopNumber}
                  onChange={(e) => setShopNumber(e.target.value)}
                  placeholder="e.g. Shop 14"
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                />
              </div>
            </div>
          </section>

          {/* 2. Valuation */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Valuation and margin
              </h3>
              <span className="font-mono text-xs font-medium text-[#0B6499] tabular-nums">
                {liveValuation.isAgentQuote
                  ? 'Catalog estimate: Quote required'
                  : `Catalog estimate: ${formatAed(liveValuation.finalEstimateAed)}`}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="manual-agreed-offer" className="block text-xs font-medium text-[#4B5563]">
                  Agreed offer override (AED)
                </label>
                <input
                  id="manual-agreed-offer"
                  type="number"
                  min={0}
                  step={10}
                  value={agreedOfferInput}
                  onChange={(e) => setAgreedOfferInput(e.target.value)}
                  placeholder={liveValuation.isAgentQuote ? 'Enter AED quote' : String(liveValuation.finalEstimateAed)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                />
              </div>
              <div>
                <label htmlFor="manual-expected-resale" className="block text-xs font-medium text-[#4B5563]">
                  Expected resale value (AED)
                </label>
                <input
                  id="manual-expected-resale"
                  type="number"
                  min={0}
                  step={10}
                  value={expectedResaleInput}
                  onChange={(e) => setExpectedResaleInput(e.target.value)}
                  placeholder="Optional resale target"
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                />
              </div>
            </div>
            {liveMargin !== null && (
              <p className="mt-2 font-mono text-xs font-medium text-[#047857] tabular-nums">
                Projected gross margin: {formatAed(liveMargin)} ({Math.round((liveMargin / parsedResale!) * 100)}%)
              </p>
            )}
          </section>

          {/* 3. Dispatch & Payout */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Dispatch, status and payout
            </h3>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="manual-status" className="block text-xs font-medium text-[#4B5563]">
                  Initial status
                </label>
                <select
                  id="manual-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as SubmissionStatus)}
                  className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                >
                  <option value="new_inquiry">New Inquiry</option>
                  <option value="contacted">Contacted</option>
                  <option value="collection_arranged">Collection Arranged</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
              <div>
                <label htmlFor="manual-payout-status" className="block text-xs font-medium text-[#4B5563]">
                  Payout status
                </label>
                <select
                  id="manual-payout-status"
                  value={payoutStatus}
                  onChange={(e) => setPayoutStatus(e.target.value as PayoutStatus)}
                  className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                >
                  <option value="unpaid">Unpaid</option>
                  <option value="processing">Processing</option>
                  <option value="paid">Paid</option>
                </select>
              </div>
              <div>
                <label htmlFor="manual-pickup-date" className="block text-xs font-medium text-[#4B5563]">
                  Pickup date
                </label>
                <input
                  id="manual-pickup-date"
                  type="date"
                  value={pickupDate}
                  onChange={(e) => setPickupDate(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                />
              </div>
              <div>
                <label htmlFor="manual-pickup-window" className="block text-xs font-medium text-[#4B5563]">
                  Pickup window
                </label>
                <select
                  id="manual-pickup-window"
                  value={pickupWindow}
                  onChange={(e) => setPickupWindow(e.target.value as PickupWindow)}
                  className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                >
                  <option value="morning">Morning Â· 10 AM â€“ 1 PM</option>
                  <option value="evening">Evening Â· 5 PM â€“ 9 PM</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="manual-courier" className="block text-xs font-medium text-[#4B5563]">
                  Assigned courier
                </label>
                <input
                  id="manual-courier"
                  type="text"
                  value={assignedCourier}
                  onChange={(e) => setAssignedCourier(e.target.value)}
                  list="manual-known-couriers"
                  placeholder="Optional driver name or code"
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                />
                <datalist id="manual-known-couriers">
                  {knownCouriers.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="mt-4 border-t border-[#E4E7EC] pt-4">
              <span className="mb-2 block text-xs font-medium text-[#4B5563]">Payout method</span>
              <PayoutMethodPicker
                value={payout}
                onChange={setPayout}
                showNote={false}
                compact
                idPrefix="manual-payout"
              />
            </div>
          </section>

          {/* 4. Customer Details */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Dubai customer
              </h3>
              <select
                aria-label="Pre-fill existing customer"
                value={selectedUserId}
                onChange={(e) => applyCustomerPreset(e.target.value)}
                className="h-8 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827]"
              >
                <option value="__new__">+ New customer</option>
                {selectableCustomers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({formatUaeMobile(u.phoneE164)})
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="manual-name" className="block text-xs font-medium text-[#4B5563]">
                  Full name
                </label>
                <input
                  id="manual-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                />
              </div>
              <div>
                <label htmlFor="manual-phone" className="block text-xs font-medium text-[#4B5563]">
                  UAE mobile
                </label>
                <input
                  id="manual-phone"
                  type="text"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="+971 50 123 4567"
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                />
              </div>
              <div>
                <label htmlFor="manual-email" className="block text-xs font-medium text-[#4B5563]">
                  Email (optional)
                </label>
                <input
                  id="manual-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                />
              </div>
              <div>
                <label htmlFor="manual-area" className="block text-xs font-medium text-[#4B5563]">
                  Dubai area
                </label>
                <select
                  id="manual-area"
                  value={area}
                  onChange={(e) => setArea(e.target.value as DubaiArea)}
                  className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                >
                  {DUBAI_AREAS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="manual-building" className="block text-xs font-medium text-[#4B5563]">
                  Building / villa
                </label>
                <input
                  id="manual-building"
                  type="text"
                  value={building}
                  onChange={(e) => setBuilding(e.target.value)}
                  placeholder="Marina Gate 2"
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                />
              </div>
              <div>
                <label htmlFor="manual-flat" className="block text-xs font-medium text-[#4B5563]">
                  Flat / villa no. (opt.)
                </label>
                <input
                  id="manual-flat"
                  type="text"
                  value={flat}
                  onChange={(e) => setFlat(e.target.value)}
                  placeholder="1204"
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                />
              </div>
            </div>
          </section>

          {/* 5. Notes */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="manual-notes" className="block text-xs font-medium text-[#4B5563]">
                  Seller note
                </label>
                <textarea
                  id="manual-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-sm focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                />
              </div>
              <div>
                <label htmlFor="manual-internal-notes" className="block text-xs font-medium text-[#4B5563]">
                  Internal ops note
                </label>
                <textarea
                  id="manual-internal-notes"
                  rows={2}
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-sm focus:border-[#0E74B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3]"
                />
              </div>
            </div>
          </section>

          {formError && (
            <p className="rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-10 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-4 text-xs font-medium text-[#4B5563] hover:text-[#111827]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-press inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#0E74B0] px-5 text-xs font-medium text-white hover:bg-[#0B5E90]"
            >
              <Check className="h-4 w-4" strokeWidth={1.5} />
              <span>Create order</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
