import React from 'react';
import { ArrowRight, Lock } from 'lucide-react';

interface SignInPromptCardProps {
  title?: string;
  description?: string;
  selectionLabel?: string;
  onSignIn: () => void;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
}

export const SignInPromptCard: React.FC<SignInPromptCardProps> = ({
  title = 'Please sign in',
  description = 'Verify your UAE mobile number to see phone models, condition prices, and save your quotes.',
  selectionLabel,
  onSignIn,
  secondaryAction,
}) => {
  return (
    <div className="step-slide-forward mx-auto max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-6 text-center shadow-[0_12px_36px_rgba(15,23,42,0.06)] sm:p-8">
      <span className="mx-auto flex h-13 w-13 items-center justify-center rounded-2xl bg-[#F0F8FD] text-[#2095D3]">
        <Lock className="h-6 w-6" />
      </span>

      {selectionLabel && (
        <p className="mt-4 inline-flex items-center rounded-full border border-[#BAE0F5] bg-[#F0F8FD] px-3 py-1 text-xs font-semibold text-[#0B6499]">
          Selected: {selectionLabel}
        </p>
      )}

      <h2 className="mt-3 font-['Plus_Jakarta_Sans'] text-2xl font-extrabold tracking-[-0.03em] text-[#0F172A]">
        {title}
      </h2>

      <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-[#64748B]">
        {description}
      </p>

      <div className="mt-6 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onSignIn}
          className="btn-press inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#090D16] px-6 text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(9,13,22,0.28)] hover:bg-[#2095D3]"
        >
          <span>Sign in with mobile</span>
          <ArrowRight className="h-4 w-4" />
        </button>

        {secondaryAction && (
          <button
            type="button"
            onClick={secondaryAction.onClick}
            className="btn-press inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-full border border-[#CBD5E1] bg-white px-5 text-sm font-semibold text-[#0F172A] hover:border-[#2095D3]"
          >
            {secondaryAction.label}
          </button>
        )}
      </div>

      <p className="mt-4 text-[11.5px] text-[#94A3B8]">
        Free doorstep pickup anywhere in Dubai.
      </p>
    </div>
  );
};
