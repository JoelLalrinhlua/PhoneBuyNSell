import React, { useEffect, useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import {
  BRANDS,
  CONDITION_TIERS,
  DEFAULT_B2B_ACCOUNT,
  PHONE_MODELS,
  UAE_EMIRATES,
} from '../../data/catalog';
import { calculateValuation, formatAed } from '../../lib/valuationEngine';
import type { AdminCreateOrderInput, PartnerSummary } from '../../services/submissionService';
import type {
  B2BAccountProfile,
  BrandId,
  ConditionId,
  PayoutStatus,
  PickupSlot,
  StorageCapacity,
  SubmissionStatus,
  UAEEmirate,
} from '../../types/buyback';

export interface ManualOrderPrefillQuote {
  brandId: BrandId;
  modelId: string;
  storage: StorageCapacity;
  conditionId: ConditionId;
  quantity: number;
}

interface ManualOrderDrawerProps {
  isOpen: boolean;
  partners: PartnerSummary[];
  knownCouriers: string[];
  prefillPartner?: B2BAccountProfile | null;
  prefillQuote?: ManualOrderPrefillQuote | null;
  onClose: () => void;
  onCreate: (input: AdminCreateOrderInput) => void;
}

export const ManualOrderDrawer: React.FC<ManualOrderDrawerProps> = (props) => {
  if (!props.isOpen) return null;
  const formKey = `${props.prefillPartner?.accountCode ?? 'new'}-${props.prefillQuote?.modelId ?? 'default'}-${props.prefillQuote?.conditionId ?? ''}`;
  return <ManualOrderDrawerContent key={formKey} {...props} />;
};

const ManualOrderDrawerContent: React.FC<ManualOrderDrawerProps> = ({
  partners,
  knownCouriers,
  prefillPartner,
  prefillQuote,
  onClose,
  onCreate,
}) => {
  const initialAccount = prefillPartner ?? DEFAULT_B2B_ACCOUNT;
  const initialModel =
    PHONE_MODELS.find((m) => m.id === prefillQuote?.modelId) ?? PHONE_MODELS[0];

  const [isCustomDevice, setIsCustomDevice] = useState(false);
  const [brandId, setBrandId] = useState<BrandId>(
    prefillQuote?.brandId ?? initialModel.brandId
  );
  const [modelId, setModelId] = useState<string>(initialModel.id);
  const [customDeviceName, setCustomDeviceName] = useState('');
  const [storage, setStorage] = useState<StorageCapacity>(
    prefillQuote?.storage ?? initialModel.storageOptions[0].capacity
  );
  const [colorName, setColorName] = useState<string>(
    initialModel.colors[0]?.name ?? 'Standard'
  );
  const [conditionId, setConditionId] = useState<ConditionId>(
    prefillQuote?.conditionId ?? 'zero-scratch'
  );
  const [quantity, setQuantity] = useState<number>(prefillQuote?.quantity ?? 1);
  const [imeiOrBatchRef, setImeiOrBatchRef] = useState('');
  const [deviceSpecRegion, setDeviceSpecRegion] = useState<'UAE TDRA' | 'International'>(
    'UAE TDRA'
  );

  const [agreedOfferInput, setAgreedOfferInput] = useState('');
  const [expectedResaleInput, setExpectedResaleInput] = useState('');

  const [status, setStatus] = useState<SubmissionStatus>('pending_pickup');
  const [emirate, setEmirate] = useState<UAEEmirate>(initialAccount.tradeLicenseEmirate);
  const [pickupSlot, setPickupSlot] = useState<PickupSlot>('tomorrow-morning');
  const [assignedCourier, setAssignedCourier] = useState('');
  const [payoutStatus, setPayoutStatus] = useState<PayoutStatus>('unpaid');

  // Partner / Seller fields
  const [selectedPartnerKey, setSelectedPartnerKey] = useState<string>(
    prefillPartner ? prefillPartner.accountCode : DEFAULT_B2B_ACCOUNT.accountCode
  );
  const [companyName, setCompanyName] = useState(initialAccount.companyName);
  const [accountCode, setAccountCode] = useState(initialAccount.accountCode);
  const [tradeLicenseEmirate, setTradeLicenseEmirate] = useState<UAEEmirate>(
    initialAccount.tradeLicenseEmirate
  );
  const [contactPerson, setContactPerson] = useState(initialAccount.contactPerson);
  const [contactPhone, setContactPhone] = useState(initialAccount.contactPhone);
  const [contactEmail, setContactEmail] = useState(initialAccount.contactEmail);
  const [registeredAddress, setRegisteredAddress] = useState(initialAccount.registeredAddress);
  const [maskedIban, setMaskedIban] = useState(initialAccount.maskedIban);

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
    () => PHONE_MODELS.filter((m) => m.brandId === brandId),
    [brandId]
  );

  const selectedModel = useMemo(
    () => brandModels.find((m) => m.id === modelId) ?? brandModels[0] ?? PHONE_MODELS[0],
    [brandModels, modelId]
  );

  const validStorage = selectedModel.storageOptions.some((s) => s.capacity === storage)
    ? storage
    : selectedModel.storageOptions[0].capacity;

  const liveValuation = useMemo(() => {
    if (isCustomDevice) {
      return calculateValuation(null, null, 'others-agent', quantity);
    }
    return calculateValuation(selectedModel, validStorage, conditionId, quantity);
  }, [isCustomDevice, selectedModel, validStorage, conditionId, quantity]);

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

  const partnerDirectory = useMemo(() => {
    const map = new Map<string, B2BAccountProfile>();
    map.set(DEFAULT_B2B_ACCOUNT.accountCode, DEFAULT_B2B_ACCOUNT);
    for (const p of partners) {
      map.set(p.account.accountCode, p.account);
    }
    return Array.from(map.values());
  }, [partners]);

  const applyPartnerPreset = (code: string) => {
    setSelectedPartnerKey(code);
    if (code === '__custom__') {
      setCompanyName('');
      setAccountCode(`B2B-DXB-${Math.floor(1000 + Math.random() * 8999)}`);
      setContactPerson('');
      setContactPhone('+971 ');
      setContactEmail('');
      setRegisteredAddress('');
      setMaskedIban('AE');
      return;
    }
    const found = partnerDirectory.find((p) => p.accountCode === code);
    if (!found) return;
    setCompanyName(found.companyName);
    setAccountCode(found.accountCode);
    setTradeLicenseEmirate(found.tradeLicenseEmirate);
    setEmirate(found.tradeLicenseEmirate);
    setContactPerson(found.contactPerson);
    setContactPhone(found.contactPhone);
    setContactEmail(found.contactEmail);
    setRegisteredAddress(found.registeredAddress);
    setMaskedIban(found.maskedIban);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (isCustomDevice && customDeviceName.trim().length < 2) {
      setFormError('Enter the custom phone model and storage');
      return;
    }
    if (imeiOrBatchRef.trim().length < 5) {
      setFormError('Enter an IMEI, serial number, or batch reference (min 5 characters)');
      return;
    }
    if (contactPerson.trim().length < 2 || companyName.trim().length < 2) {
      setFormError('Enter the partner company name and contact person');
      return;
    }

    onCreate({
      isCustomDevice,
      brandId: isCustomDevice ? 'other' : brandId,
      modelId: selectedModel.id,
      customDeviceName: isCustomDevice ? customDeviceName.trim() : undefined,
      storage: isCustomDevice ? 'Custom' : validStorage,
      colorName: isCustomDevice ? 'Standard' : colorName,
      conditionId: isCustomDevice ? 'others-agent' : conditionId,
      quantity,
      imeiOrBatchRef: imeiOrBatchRef.trim(),
      deviceSpecRegion,
      emirate,
      pickupSlot,
      status,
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
      account: {
        accountCode: accountCode.trim() || 'B2B-WALKIN',
        companyName: companyName.trim(),
        tradeLicenseEmirate,
        contactPerson: contactPerson.trim(),
        contactPhone: contactPhone.trim(),
        contactEmail: contactEmail.trim() || 'walkin@arsouq.com',
        registeredAddress: registeredAddress.trim() || `${emirate}, UAE`,
        settlementMethodLabel: 'Registered Corporate Bank IBAN',
        maskedIban: maskedIban.trim() || 'Cash / IBAN',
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

      <div className="sheet-enter relative z-10 flex h-full w-full max-w-2xl flex-col bg-[#F8F9FA] shadow-xl sm:rounded-l-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E4E7EC] bg-white px-6 py-4 sm:rounded-tl-2xl">
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#111827]">
              Log manual order
            </h2>
            <p className="mt-0.5 text-xs font-normal text-[#6B7280]">
              Record a walk-in, WhatsApp, or B2B desk buyback consignment
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#4B5563] transition-colors duration-150 hover:bg-[#F4F6F8] hover:text-[#111827]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* 1. Device & Condition */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Device specification
              </h3>
              <div
                role="group"
                aria-label="Device catalog mode"
                className="inline-flex rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setIsCustomDevice(false)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                    !isCustomDevice ? 'bg-white text-[#111827] shadow-2xs' : 'text-[#6B7280]'
                  }`}
                >
                  Catalog
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomDevice(true);
                    setStatus('agent_quote_pending');
                  }}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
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
                      const first = PHONE_MODELS.find((m) => m.brandId === nextB);
                      if (first) {
                        setModelId(first.id);
                        setStorage(first.storageOptions[0].capacity);
                        setColorName(first.colors[0]?.name ?? 'Standard');
                      }
                    }}
                    className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                  >
                    {BRANDS.map((b) => (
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
                      const nextM = PHONE_MODELS.find((m) => m.id === e.target.value);
                      setModelId(e.target.value);
                      if (nextM) {
                        setStorage(nextM.storageOptions[0].capacity);
                        setColorName(nextM.colors[0]?.name ?? 'Standard');
                      }
                    }}
                    className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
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
                    className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                  >
                    {selectedModel.storageOptions.map((s) => (
                      <option key={s.capacity} value={s.capacity}>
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
                    className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                  />
                  <datalist id="manual-model-colors">
                    {selectedModel.colors.map((c) => (
                      <option key={c.name} value={c.name} />
                    ))}
                  </datalist>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="manual-condition"
                    className="block text-xs font-medium text-[#4B5563]"
                  >
                    Condition grade
                  </label>
                  <select
                    id="manual-condition"
                    value={conditionId}
                    onChange={(e) => setConditionId(e.target.value as ConditionId)}
                    className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                  >
                    {CONDITION_TIERS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} — {t.summary}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <label
                  htmlFor="manual-custom-device"
                  className="block text-xs font-medium text-[#4B5563]"
                >
                  Unlisted phone name and storage
                </label>
                <input
                  id="manual-custom-device"
                  type="text"
                  value={customDeviceName}
                  onChange={(e) => setCustomDeviceName(e.target.value)}
                  placeholder="Honor Magic7 Pro 512 GB"
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                />
              </div>
            )}

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="manual-qty" className="block text-xs font-medium text-[#4B5563]">
                  Quantity
                </label>
                <input
                  id="manual-qty"
                  type="number"
                  min={1}
                  max={500}
                  value={quantity}
                  onChange={(e) =>
                    setQuantity(Math.min(500, Math.max(1, parseInt(e.target.value, 10) || 1)))
                  }
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm text-[#111827] tabular-nums focus:border-[#0E74B0] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="manual-region" className="block text-xs font-medium text-[#4B5563]">
                  Spec region
                </label>
                <select
                  id="manual-region"
                  value={deviceSpecRegion}
                  onChange={(e) =>
                    setDeviceSpecRegion(e.target.value as 'UAE TDRA' | 'International')
                  }
                  className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                >
                  <option value="UAE TDRA">UAE TDRA</option>
                  <option value="International">International</option>
                </select>
              </div>

              <div>
                <label htmlFor="manual-imei" className="block text-xs font-medium text-[#4B5563]">
                  IMEI or batch ref
                </label>
                <input
                  id="manual-imei"
                  type="text"
                  value={imeiOrBatchRef}
                  onChange={(e) => setImeiOrBatchRef(e.target.value)}
                  placeholder="358910..."
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* 2. Valuation & Margin */}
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
                <label
                  htmlFor="manual-agreed-offer"
                  className="block text-xs font-medium text-[#4B5563]"
                >
                  Agreed offer override (AED)
                </label>
                <input
                  id="manual-agreed-offer"
                  type="number"
                  min={0}
                  step={10}
                  value={agreedOfferInput}
                  onChange={(e) => setAgreedOfferInput(e.target.value)}
                  placeholder={
                    liveValuation.isAgentQuote
                      ? 'Enter AED quote'
                      : String(liveValuation.finalEstimateAed)
                  }
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm text-[#111827] tabular-nums focus:border-[#0E74B0] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="manual-expected-resale"
                  className="block text-xs font-medium text-[#4B5563]"
                >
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
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm text-[#111827] tabular-nums focus:border-[#0E74B0] focus:outline-none"
                />
              </div>
            </div>

            {liveMargin !== null && (
              <p className="mt-2 font-mono text-xs font-medium text-[#047857] tabular-nums">
                Projected gross margin: {formatAed(liveMargin)} (
                {Math.round((liveMargin / parsedResale!) * 100)}%)
              </p>
            )}
          </section>

          {/* 3. Logistics & Initial Status */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Dispatch and initial status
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
                  className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                >
                  <option value="pending_pickup">Pending pickup</option>
                  <option value="inspecting">QC inspecting</option>
                  <option value="completed">Completed</option>
                  <option value="agent_quote_pending">Needs quote</option>
                </select>
              </div>

              <div>
                <label htmlFor="manual-payout" className="block text-xs font-medium text-[#4B5563]">
                  Payout status
                </label>
                <select
                  id="manual-payout"
                  value={payoutStatus}
                  onChange={(e) => setPayoutStatus(e.target.value as PayoutStatus)}
                  className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                >
                  <option value="unpaid">Unpaid</option>
                  <option value="processing">Processing</option>
                  <option value="paid">Paid</option>
                </select>
              </div>

              <div>
                <label htmlFor="manual-emirate" className="block text-xs font-medium text-[#4B5563]">
                  Pickup emirate
                </label>
                <select
                  id="manual-emirate"
                  value={emirate}
                  onChange={(e) => setEmirate(e.target.value as UAEEmirate)}
                  className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                >
                  {UAE_EMIRATES.map((em) => (
                    <option key={em} value={em}>
                      {em}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="manual-slot" className="block text-xs font-medium text-[#4B5563]">
                  Pickup slot
                </label>
                <select
                  id="manual-slot"
                  value={pickupSlot}
                  onChange={(e) => setPickupSlot(e.target.value as PickupSlot)}
                  className="mt-1.5 h-9 w-full cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                >
                  <option value="today-evening">Today · 6–9 PM</option>
                  <option value="tomorrow-morning">Tomorrow · 10–1 PM</option>
                  <option value="tomorrow-evening">Tomorrow · 5–9 PM</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="manual-courier"
                  className="block text-xs font-medium text-[#4B5563]"
                >
                  Assigned courier
                </label>
                <input
                  id="manual-courier"
                  type="text"
                  value={assignedCourier}
                  onChange={(e) => setAssignedCourier(e.target.value)}
                  list="manual-known-couriers"
                  placeholder="Optional driver name or code"
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                />
                <datalist id="manual-known-couriers">
                  {knownCouriers.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>
          </section>

          {/* 4. Seller / Partner Profile */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Seller or B2B partner
              </h3>

              <select
                aria-label="Pre-fill partner profile"
                value={selectedPartnerKey}
                onChange={(e) => applyPartnerPreset(e.target.value)}
                className="h-8 cursor-pointer rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#111827] focus:border-[#0E74B0] focus:outline-none"
              >
                {partnerDirectory.map((p) => (
                  <option key={p.accountCode} value={p.accountCode}>
                    {p.companyName} ({p.accountCode})
                  </option>
                ))}
                <option value="__custom__">+ New walk-in / custom seller</option>
              </select>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="manual-company"
                  className="block text-xs font-medium text-[#4B5563]"
                >
                  Company or seller name
                </label>
                <input
                  id="manual-company"
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="manual-account-code"
                  className="block text-xs font-medium text-[#4B5563]"
                >
                  Account code
                </label>
                <input
                  id="manual-account-code"
                  type="text"
                  value={accountCode}
                  onChange={(e) => setAccountCode(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="manual-contact-person"
                  className="block text-xs font-medium text-[#4B5563]"
                >
                  Contact person
                </label>
                <input
                  id="manual-contact-person"
                  type="text"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="manual-phone" className="block text-xs font-medium text-[#4B5563]">
                  Mobile number
                </label>
                <input
                  id="manual-phone"
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="manual-email" className="block text-xs font-medium text-[#4B5563]">
                  Email address
                </label>
                <input
                  id="manual-email"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="manual-iban" className="block text-xs font-medium text-[#4B5563]">
                  IBAN or payout method
                </label>
                <input
                  id="manual-iban"
                  type="text"
                  value={maskedIban}
                  onChange={(e) => setMaskedIban(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="manual-address"
                  className="block text-xs font-medium text-[#4B5563]"
                >
                  Pickup address
                </label>
                <input
                  id="manual-address"
                  type="text"
                  value={registeredAddress}
                  onChange={(e) => setRegisteredAddress(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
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
                  placeholder="Condition remarks or box contents"
                  className="mt-1.5 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="manual-internal-notes"
                  className="block text-xs font-medium text-[#4B5563]"
                >
                  Internal ops note
                </label>
                <textarea
                  id="manual-internal-notes"
                  rows={2}
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  placeholder="Intake channel or negotiated terms"
                  className="mt-1.5 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#0E74B0] focus:outline-none"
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
