import React from 'react';
import {
  getConditionTierMeta,
  getLifecycleStage,
  PAYOUT_META,
  STATUS_META,
} from '../../lib/adminMetadata';
import type {
  ConditionId,
  PayoutStatus,
  SellSubmissionRecord,
  SubmissionStatus,
} from '../../types/buyback';

interface SubmissionStatusBadgeProps {
  status: SubmissionStatus;
  compact?: boolean;
}

export const SubmissionStatusBadge: React.FC<SubmissionStatusBadgeProps> = ({
  status,
  compact = false,
}) => {
  const meta = STATUS_META[status] ?? STATUS_META.pending_pickup;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.badgeClass}`}
    >
      <span
        style={{ backgroundColor: meta.dotHex }}
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        aria-hidden="true"
      />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
};

interface PayoutStatusBadgeProps {
  status?: PayoutStatus;
}

export const PayoutStatusBadge: React.FC<PayoutStatusBadgeProps> = ({ status = 'unpaid' }) => {
  const meta = PAYOUT_META[status] ?? PAYOUT_META.unpaid;
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
};

interface ConditionPillProps {
  conditionId: ConditionId;
  title: string;
}

export const ConditionPill: React.FC<ConditionPillProps> = ({ conditionId, title }) => {
  const tier = getConditionTierMeta(conditionId);
  const dotHex = tier?.indicatorHex ?? '#6B7280';
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 text-xs font-medium text-[#111827] whitespace-nowrap">
      <span
        style={{ backgroundColor: dotHex }}
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        aria-hidden="true"
      />
      <span>{tier?.shortLabel ?? title}</span>
    </span>
  );
};

interface OrderSerialStripProps {
  record: SellSubmissionRecord;
  showLabel?: boolean;
}

export const OrderSerialStrip: React.FC<OrderSerialStripProps> = ({
  record,
  showLabel = false,
}) => {
  const stage = getLifecycleStage(record);
  const steps = [1, 2, 3, 4] as const;

  return (
    <div className="inline-flex items-center gap-2" title={stage.label}>
      <span className="font-mono text-xs font-medium text-[#111827] tabular-nums">
        {record.referenceCode}
      </span>
      <span className="inline-flex items-center gap-1" aria-label={stage.label}>
        {steps.map((step) => {
          const filled = !stage.isCancelled && step <= stage.completedSteps;
          const pipColor = stage.isCancelled
            ? 'bg-[#D1D5DB]'
            : filled
              ? 'bg-[#0E74B0]'
              : 'bg-[#E4E7EC]';
          return <span key={step} className={`h-1 w-2 rounded-[2px] ${pipColor}`} />;
        })}
      </span>
      {showLabel && (
        <span className="text-xs font-normal text-[#6B7280]">{stage.label}</span>
      )}
    </div>
  );
};
