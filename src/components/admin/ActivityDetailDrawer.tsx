import React, { useEffect, useState } from 'react';
import {
  ArrowDownUp,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  HardDrive,
  MessageCircle,
  MessageSquareText,
  Phone,
  Play,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  buildWhatsAppUrl,
  formatDateTime,
  getConditionTierMeta,
  getModelImage,
} from '../../lib/adminMetadata';
import { formatUaeMobile } from '../../lib/phone';
import { formatAed } from '../../lib/valuationEngine';
import {
  buildSessionNarrative,
  deriveSessionOutcome,
  formatDeductionShort,
  getEventCategory,
  getStepShortLabel,
  type SellerActivityEvent,
  type SellerActivitySession,
  type SellerActivityStep,
  type SellerJourneyOutcome,
  type SellerLeadFollowUpStatus,
} from '../../services/activityService';

interface ActivityDetailDrawerProps {
  session: SellerActivitySession | null;
  nowMs: number;
  onClose: () => void;
  onSaveTriage: (
    sessionId: string,
    patch: {
      followUpStatus?: SellerLeadFollowUpStatus;
      adminNote?: string;
      tags?: string[];
    }
  ) => void;
  onDelete: (sessionId: string) => void;
  onViewCustomer?: (userId: string) => void;
  onInspectInquiry?: (inquiryRef: string) => void;
  onNotify: (message: string) => void;
}

const FOLLOW_UP_OPTIONS: { id: SellerLeadFollowUpStatus; label: string }[] = [
  { id: 'new', label: 'New' },
  { id: 'reviewed', label: 'Reviewed' },
  { id: 'contacted', label: 'Contacted' },
  { id: 'ignored', label: 'Ignored' },
];

const QUICK_TAGS = ['High value', 'Callback', 'Price checker', 'Shop / Bulk'] as const;

const OUTCOME_BADGE: Record<
  SellerJourneyOutcome,
  { label: string; className: string; dotClass: string }
> = {
  browsing: {
    label: 'Live now',
    className: 'border-[#BCE3D4] bg-[#F2FBF7] text-[#047857]',
    dotClass: 'bg-[#059669] animate-pulse',
  },
  dropped_off: {
    label: 'Dropped off',
    className: 'border-[#F3D9B1] bg-[#FEF9F2] text-[#B45309]',
    dotClass: 'bg-[#B45309]',
  },
  offer_viewed: {
    label: 'Offer viewed',
    className: 'border-[#BAE0F5] bg-[#EFF7FC] text-[#0B6499]',
    dotClass: 'bg-[#0E74B0]',
  },
  completed: {
    label: 'Completed',
    className: 'border-[#BCE3D4] bg-[#F2FBF7] text-[#047857]',
    dotClass: 'bg-[#047857]',
  },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function formatTimeWithSeconds(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString('en-AE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function renderEventIcon(event: SellerActivityEvent) {
  const cat = getEventCategory(event.type);
  switch (cat) {
    case 'brand':
      return <Tag className="h-3.5 w-3.5 text-[#0E74B0]" strokeWidth={1.75} />;
    case 'model':
      return <Smartphone className="h-3.5 w-3.5 text-[#0E74B0]" strokeWidth={1.75} />;
    case 'storage':
      return <HardDrive className="h-3.5 w-3.5 text-[#4338CA]" strokeWidth={1.75} />;
    case 'condition':
      return <ShieldAlert className="h-3.5 w-3.5 text-[#B45309]" strokeWidth={1.75} />;
    case 'video':
      if (event.type === 'inspection_remark_added') {
        return <MessageSquareText className="h-3.5 w-3.5 text-[#B45309]" strokeWidth={1.75} />;
      }
      return event.type === 'photos_added' ? (
        <Camera className="h-3.5 w-3.5 text-[#0B6499]" strokeWidth={1.75} />
      ) : (
        <Play className="h-3.5 w-3.5 text-[#0B6499]" strokeWidth={1.75} />
      );
    case 'offer':
      return <Sparkles className="h-3.5 w-3.5 text-[#047857]" strokeWidth={1.75} />;
  }
}

export const ActivityDetailDrawer: React.FC<ActivityDetailDrawerProps> = (props) => {
  if (!props.session) return null;
  return (
    <ActivityDetailDrawerContent
      key={`${props.session.id}-${props.session.followUpStatus}-${props.session.adminNote ?? ''}`}
      {...props}
      session={props.session}
    />
  );
};

const ActivityDetailDrawerContent: React.FC<
  Omit<ActivityDetailDrawerProps, 'session'> & { session: SellerActivitySession }
> = ({
  session,
  nowMs,
  onClose,
  onSaveTriage,
  onDelete,
  onViewCustomer,
  onInspectInquiry,
  onNotify,
}) => {
  const [followUpStatus, setFollowUpStatus] = useState<SellerLeadFollowUpStatus>(
    session.followUpStatus
  );
  const [tags, setTags] = useState<string[]>(session.tags ?? []);
  const [adminNote, setAdminNote] = useState(session.adminNote ?? '');
  const [newestFirst, setNewestFirst] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const outcome = deriveSessionOutcome(session, nowMs);
  const badge = OUTCOME_BADGE[outcome];
  const narrative = buildSessionNarrative(session, nowMs);
  const modelImage = session.modelId ? getModelImage(session.modelId) : null;
  const formattedPhone = session.userPhoneE164 ? formatUaeMobile(session.userPhoneE164) : '';

  const waMessage = session.modelName
    ? `Hello ${session.userName}, I noticed you were checking the ${session.brandName ? `${session.brandName} ` : ''}${session.modelName}${session.storage ? ` (${session.storage})` : ''} on arsouq. Would you like a quick quote or help completing your sale?`
    : `Hello ${session.userName}, I noticed you visited arsouq to sell a phone. Let me know which model you have and I can send you an instant offer.`;

  const waUrl = session.userPhoneE164 ? buildWhatsAppUrl(session.userPhoneE164, waMessage) : '#';

  const orderedEvents = newestFirst ? [...session.events].reverse() : session.events;
  const steps: SellerActivityStep[] = [1, 2, 3, 4, 5, 6];
  const hasMultipleExplored =
    session.brandsExplored.length > 1 ||
    session.modelsExplored.length > 1 ||
    session.storagesExplored.length > 1;

  const handleCopyPhone = async () => {
    if (!session.userPhoneE164) return;
    try {
      await navigator.clipboard.writeText(session.userPhoneE164);
      setCopiedPhone(true);
      onNotify('Phone number copied');
      window.setTimeout(() => setCopiedPhone(false), 1500);
    } catch {
      onNotify(session.userPhoneE164);
    }
  };

  const handleToggleTag = (tag: string) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveTriage(session.id, {
      followUpStatus,
      adminNote,
      tags,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Seller activity for ${session.userName}`}
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div
        onClick={onClose}
        className="backdrop-fade fixed inset-0 bg-[#07121B]/50 backdrop-blur-[1px]"
      />

      <div className="sheet-enter fade-group relative z-10 flex h-full w-full max-w-2xl flex-col bg-[#F4F8FB] shadow-ds-modal sm:rounded-l-2xl">
        {/* Sticky Header */}
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E4E7EC] bg-white px-5 py-4 sm:rounded-tl-2xl sm:px-6">
          <div className="flex min-w-0 items-start gap-3">
            <span
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EFF7FC] text-xs font-semibold text-[#0B6499]"
            >
              {getInitials(session.userName)}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#111827]">
                  {session.userName}
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${badge.className}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${badge.dotClass}`} />
                  <span>{badge.label}</span>
                </span>
                {session.isDemo && (
                  <span className="rounded border border-[#E4E7EC] bg-[#F8F9FA] px-1.5 py-0.5 text-[10px] font-medium text-[#6B7280]">
                    Sample
                  </span>
                )}
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#6B7280]">
                <span className="font-mono">{session.id}</span>
                <span>·</span>
                <span>Started {formatDateTime(session.startedAtIso)}</span>
                {session.userArea && (
                  <>
                    <span>·</span>
                    <span>{session.userArea}</span>
                  </>
                )}
              </div>

              {session.userPhoneE164 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs font-medium text-[#111827]">
                    {formattedPhone}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyPhone}
                    title="Copy phone number"
                    className="inline-flex h-6 cursor-pointer items-center gap-1 rounded border border-[#E4E7EC] bg-[#F8F9FA] px-2 text-[11px] font-medium text-[#4B5563] hover:border-[#0E74B0] hover:text-[#111827]"
                  >
                    {copiedPhone ? (
                      <Check className="h-3 w-3 text-[#047857]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedPhone ? 'Copied' : 'Copy'}</span>
                  </button>
                  <a
                    href={`tel:${session.userPhoneE164}`}
                    className="inline-flex h-6 items-center gap-1 rounded border border-[#E4E7EC] bg-white px-2 text-[11px] font-medium text-[#111827] hover:border-[#0E74B0]"
                  >
                    <Phone className="h-3 w-3" />
                    <span>Call</span>
                  </a>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-6 items-center gap-1 rounded border border-[#BCE3D4] bg-[#F2FBF7] px-2 text-[11px] font-medium text-[#047857] hover:bg-[#E6F7F0]"
                  >
                    <MessageCircle className="h-3 w-3" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close activity drawer"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          {/* Plain-English Summary Banner */}
          <div className="rounded-xl border border-[#BAE0F5] bg-[#EFF7FC] px-4 py-3 text-xs leading-relaxed text-[#0D3B56]">
            <p className="text-[11px] font-semibold tracking-wide text-[#0B6499] uppercase">
              Journey summary
            </p>
            <p className="mt-1 font-medium">{narrative}</p>
          </div>

          {/* 6-Step Visual Journey Progress Strip */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#111827]">Flow progress</h3>
              <span className="font-mono text-[11px] text-[#6B7280] tabular-nums">
                {session.totalClicks} click{session.totalClicks === 1 ? '' : 's'} · Reached Step {session.furthestStep}/6
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {steps.map((step) => {
                const isPassed =
                  session.hasCompletedSale ||
                  step < session.furthestStep ||
                  (step === session.furthestStep && session.hasUnlockedOffer && step === 6);
                const isStoppedHere =
                  !session.hasCompletedSale && step === session.lastStep;

                return (
                  <div
                    key={step}
                    className={`rounded-lg border px-2 py-2 text-center ${
                      session.hasCompletedSale || (isPassed && !isStoppedHere)
                        ? 'border-[#BCE3D4] bg-[#F2FBF7] text-[#047857]'
                        : isStoppedHere
                          ? outcome === 'browsing'
                            ? 'border-[#BAE0F5] bg-[#EFF7FC] text-[#0B6499]'
                            : 'border-[#F3D9B1] bg-[#FEF9F2] text-[#B45309]'
                          : 'border-[#E4E7EC] bg-[#F8F9FA] text-[#9CA3AF]'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1">
                      {session.hasCompletedSale || (isPassed && !isStoppedHere) ? (
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                      ) : (
                        <span className="font-mono text-[10px] font-bold">{step}</span>
                      )}
                      <span className="text-[11px] font-semibold">
                        {getStepShortLabel(step)}
                      </span>
                    </div>
                    {isStoppedHere && (
                      <p className="mt-0.5 text-[9px] font-medium opacity-90">
                        {outcome === 'browsing' ? 'Active' : 'Stopped here'}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Device, Specs & Conditions Checked */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#E4E7EC] bg-[#F8F9FA] p-1">
                  {modelImage ? (
                    <img
                      src={modelImage}
                      alt={session.modelName ?? 'Phone'}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <Smartphone className="h-5 w-5 text-[#9CA3AF]" strokeWidth={1.5} />
                  )}
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#111827]">
                    {session.modelName
                      ? `${session.brandName ? `${session.brandName} · ` : ''}${session.modelName}`
                      : session.brandName
                        ? `${session.brandName} (no model clicked yet)`
                        : session.isCustomDevice
                          ? 'Unlisted / Custom Phone'
                          : 'No phone selected yet'}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                    {session.storage && (
                      <span className="rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 font-mono font-medium text-[#111827]">
                        {session.storage}
                      </span>
                    )}
                    {session.colorName && (
                      <span className="rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 font-medium text-[#4B5563]">
                        {session.colorName}
                      </span>
                    )}
                    {session.phoneTypeName && (
                      <span className="rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 font-medium text-[#4B5563]">
                        {session.phoneTypeName}
                      </span>
                    )}
                    {session.phoneStyleName && (
                      <span className="rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 font-medium text-[#4B5563]">
                        {session.phoneStyleName}
                      </span>
                    )}
                    {typeof session.quantity === 'number' && session.quantity > 1 && (
                      <span className="rounded-md border border-[#BAE0F5] bg-[#EFF7FC] px-2 py-0.5 font-mono font-medium text-[#0B6499]">
                        Qty {session.quantity}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="text-right">
                <p className="text-[11px] text-[#6B7280]">Admin est. value</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#111827] tabular-nums">
                  {typeof session.estimatedOfferAed === 'number' && session.estimatedOfferAed > 0
                    ? formatAed(session.estimatedOfferAed)
                    : '—'}
                </p>
                {session.inquiryRef && (
                  <button
                    type="button"
                    onClick={() => onInspectInquiry?.(session.inquiryRef!)}
                    className="mt-1 inline-flex cursor-pointer items-center gap-1 rounded border border-[#BAE0F5] bg-[#EFF7FC] px-2 py-0.5 font-mono text-[11px] font-medium text-[#0B6499] hover:bg-[#DCEFFA]"
                  >
                    <span>{session.inquiryRef}</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Conditions & Deductions Checked */}
            {session.inspectionRemarks && (
              <div className="mt-4 rounded-lg border border-[#F3D9B1] bg-[#FEF9F2] px-3.5 py-2.5 text-xs">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#B45309]">
                  <MessageSquareText className="h-3.5 w-3.5 shrink-0" />
                  <span>Inspection remarks typed by seller</span>
                </p>
                <p className="mt-1 whitespace-pre-wrap font-medium text-[#111827]">
                  {session.inspectionRemarks}
                </p>
              </div>
            )}

            <div className="mt-4 border-t border-[#E4E7EC] pt-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#111827]">
                  Conditions &amp; deductions checked ({session.conditionsChecked.length})
                </h3>
              </div>

              {session.conditionsChecked.length === 0 ? (
                <p className="rounded-lg bg-[#F8F9FA] px-3 py-2.5 text-xs text-[#6B7280]">
                  Seller has not expanded or clicked any condition deduction rows yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {session.conditionsChecked.map((chk) => {
                    const tierMeta = getConditionTierMeta(chk.conditionId);
                    const dotHex = tierMeta?.indicatorHex ?? '#6B7280';
                    const isNoDed = chk.deductionAed === 0;
                    const isAgent = chk.deductionAed === null;
                    return (
                      <div
                        key={chk.conditionId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            style={{ backgroundColor: dotHex }}
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-[#111827]">
                                {chk.conditionTitle}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  chk.action === 'confirmed'
                                    ? 'bg-[#E6F7F0] text-[#047857]'
                                    : 'bg-white text-[#4B5563] border border-[#E4E7EC]'
                                }`}
                              >
                                {chk.action === 'confirmed' ? 'Confirmed' : 'Viewed'}
                              </span>
                            </div>
                            {chk.deductionSourceLabel && (
                              <p className="text-[11px] text-[#6B7280]">
                                Source: {chk.deductionSourceLabel}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="text-right">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                              isAgent
                                ? 'bg-[#EFF7FC] text-[#0B6499]'
                                : isNoDed
                                  ? 'bg-[#E6F7F0] text-[#047857]'
                                  : 'bg-[#FEF9F2] text-[#B45309]'
                            }`}
                          >
                            {formatDeductionShort(chk.deductionAed)}
                          </span>
                          <p className="mt-0.5 font-mono text-[10px] text-[#6B7280] tabular-nums">
                            {formatTimeWithSeconds(chk.atIso)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Also Explored in this Visit */}
            {hasMultipleExplored && (
              <div className="mt-4 border-t border-[#E4E7EC] pt-3">
                <p className="mb-2 text-[11px] font-semibold text-[#6B7280]">
                  All explored in this visit
                </p>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {session.brandsExplored.map((b) => (
                    <span
                      key={`b-${b}`}
                      className="rounded-md border border-[#BAE0F5] bg-[#EFF7FC] px-2 py-0.5 font-medium text-[#0B6499]"
                    >
                      Brand: {b}
                    </span>
                  ))}
                  {session.modelsExplored.map((m) => (
                    <span
                      key={`m-${m}`}
                      className="rounded-md border border-[#E4E7EC] bg-white px-2 py-0.5 font-medium text-[#111827]"
                    >
                      {m}
                    </span>
                  ))}
                  {session.storagesExplored.map((st) => (
                    <span
                      key={`s-${st}`}
                      className="rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 font-mono text-[#4B5563]"
                    >
                      {st}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Click-by-Click Timeline */}
          <section className="rounded-xl border border-[#E4E7EC] bg-white p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#111827]">
                Click-by-click timeline ({session.events.length})
              </h3>
              <button
                type="button"
                onClick={() => setNewestFirst((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-1 text-[11px] font-medium text-[#4B5563] hover:text-[#111827]"
              >
                <ArrowDownUp className="h-3 w-3" />
                <span>{newestFirst ? 'Newest first' : 'Chronological'}</span>
              </button>
            </div>

            {orderedEvents.length === 0 ? (
              <p className="text-xs text-[#6B7280]">No click events recorded.</p>
            ) : (
              <ol className="relative ml-2 space-y-3 border-l border-[#E4E7EC] pl-4">
                {orderedEvents.map((ev) => (
                  <li key={ev.id} className="relative">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[25px] top-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-[#E4E7EC] bg-white"
                    >
                      {renderEventIcon(ev)}
                    </span>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-[#F1F3F5] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#4B5563]">
                            Step {ev.step} · {getStepShortLabel(ev.step)}
                          </span>
                          <span className="text-xs font-medium text-[#111827]">
                            {ev.label}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#6B7280]">
                          {ev.deductionAed !== undefined && (
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                                ev.deductionAed === null
                                  ? 'bg-[#EFF7FC] text-[#0B6499]'
                                  : ev.deductionAed === 0
                                    ? 'bg-[#E6F7F0] text-[#047857]'
                                    : 'bg-[#FEF9F2] text-[#B45309]'
                              }`}
                            >
                              {formatDeductionShort(ev.deductionAed)}
                            </span>
                          )}
                          {typeof ev.estimatedPriceAed === 'number' && ev.estimatedPriceAed > 0 && (
                            <span className="font-mono text-[10px] text-[#4B5563]">
                              Est. {formatAed(ev.estimatedPriceAed)}
                            </span>
                          )}
                          {ev.modelName && ev.type !== 'model_selected' && (
                            <span>{ev.modelName}</span>
                          )}
                          {ev.storage && ev.type !== 'storage_selected' && (
                            <span className="font-mono">{ev.storage}</span>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-[#6B7280] tabular-nums">
                        {formatTimeWithSeconds(ev.atIso)}
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* Admin Triage & Follow-up Form */}
          <form
            onSubmit={handleSave}
            className="space-y-4 rounded-xl border border-[#E4E7EC] bg-white p-4"
          >
            <h3 className="text-xs font-semibold text-[#111827]">
              Admin follow-up &amp; notes
            </h3>

            <div>
              <p className="mb-1.5 text-[11px] font-medium text-[#6B7280]">Status</p>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {FOLLOW_UP_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFollowUpStatus(opt.id)}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      followUpStatus === opt.id
                        ? 'border-[#111827] bg-[#111827] text-white'
                        : 'border-[#E4E7EC] bg-[#F8F9FA] text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-medium text-[#6B7280]">Quick tags</p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TAGS.map((tag) => {
                  const active = tags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleToggleTag(tag)}
                      className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-[#0E74B0] bg-[#EFF7FC] text-[#0B6499]'
                          : 'border-[#E4E7EC] bg-[#F8F9FA] text-[#4B5563] hover:border-[#0E74B0]'
                      }`}
                    >
                      {active ? `✓ ${tag}` : `+ ${tag}`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="activity-admin-note"
                className="mb-1.5 block text-[11px] font-medium text-[#6B7280]"
              >
                Internal note
              </label>
              <textarea
                id="activity-admin-note"
                rows={2}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="e.g. Called seller, asked for a better quote on cracked back..."
                className="w-full rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] px-3 py-2 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0E74B0] focus:bg-white"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7EC] pt-3">
              <div className="flex flex-wrap items-center gap-2">
                {onViewCustomer && (
                  <button
                    type="button"
                    onClick={() => onViewCustomer(session.userId)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                  >
                    <User className="h-3.5 w-3.5 text-[#4B5563]" />
                    <span>Customer profile</span>
                  </button>
                )}

                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs font-medium text-[#B91C1C] hover:border-[#F3C5C5] hover:bg-[#FEF2F2]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onDelete(session.id)}
                      className="h-8 cursor-pointer rounded-lg bg-[#DC2626] px-2.5 text-xs font-medium text-white"
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="h-8 cursor-pointer rounded-lg border border-[#E4E7EC] bg-white px-2 text-xs text-[#4B5563]"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="btn-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white hover:bg-[#0B5E90]"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Save follow-up</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
