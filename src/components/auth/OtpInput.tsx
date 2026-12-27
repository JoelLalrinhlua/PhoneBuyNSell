import React, { useEffect, useRef } from 'react';

interface OtpInputProps {
  value: string;
  onChange: (next: string) => void;
  onComplete?: (code: string) => void;
  disabled?: boolean;
  hasError?: boolean;
  autoFocus?: boolean;
  length?: number;
}

export const OtpInput: React.FC<OtpInputProps> = ({
  value,
  onChange,
  onComplete,
  disabled = false,
  hasError = false,
  autoFocus = true,
  length = 6,
}) => {
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const lastCompletedRef = useRef<string>('');

  const digits = Array.from({ length }, (_, idx) => value[idx] ?? '');

  useEffect(() => {
    if (autoFocus && !disabled) {
      inputsRef.current[0]?.focus();
    }
  }, [autoFocus, disabled]);

  useEffect(() => {
    if (value.length < length) {
      lastCompletedRef.current = '';
    }
  }, [value, length]);

  const emitChange = (nextRaw: string) => {
    const cleaned = nextRaw.replace(/\D/g, '').slice(0, length);
    onChange(cleaned);
    if (cleaned.length === length && onComplete && cleaned !== lastCompletedRef.current) {
      lastCompletedRef.current = cleaned;
      onComplete(cleaned);
    }
  };

  const handleChange = (index: number, raw: string) => {
    const onlyDigits = raw.replace(/\D/g, '');
    if (!onlyDigits) {
      const next = digits.slice();
      next[index] = '';
      emitChange(next.join(''));
      return;
    }

    if (onlyDigits.length > 1) {
      const next = digits.slice();
      for (let i = 0; i < onlyDigits.length && index + i < length; i += 1) {
        next[index + i] = onlyDigits[i];
      }
      const focusIdx = Math.min(length - 1, index + onlyDigits.length);
      inputsRef.current[focusIdx]?.focus();
      emitChange(next.join(''));
      return;
    }

    const next = digits.slice();
    next[index] = onlyDigits[0];
    if (index < length - 1) {
      inputsRef.current[index + 1]?.focus();
    }
    emitChange(next.join(''));
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        e.preventDefault();
        const next = digits.slice();
        next[index] = '';
        emitChange(next.join(''));
      } else if (index > 0) {
        e.preventDefault();
        const next = digits.slice();
        next[index - 1] = '';
        inputsRef.current[index - 1]?.focus();
        emitChange(next.join(''));
      }
      return;
    }
    if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault();
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    e.preventDefault();
    emitChange(pasted);
    const focusIdx = Math.min(length - 1, pasted.length - 1);
    inputsRef.current[focusIdx]?.focus();
  };

  return (
    <div className="grid grid-cols-6 gap-2 sm:gap-2.5" role="group" aria-label="6-digit verification code">
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputsRef.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
          maxLength={idx === 0 ? length : 1}
          disabled={disabled}
          value={digit}
          aria-label={`Digit ${idx + 1} of ${length}`}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => handleChange(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          className={`h-12 w-full rounded-xl border bg-white text-center font-mono text-lg font-bold text-[#0D1E2C] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2095D3] disabled:cursor-not-allowed disabled:opacity-50 sm:h-13 sm:text-xl ${
            hasError
              ? 'border-[#DC2626] bg-[#FEF2F2]/40 ring-2 ring-[#DC2626]/20'
              : digit
                ? 'border-[#2095D3] bg-[#EFF8FD]'
                : 'border-[#C5D5E0] focus:border-[#2095D3]'
          }`}
        />
      ))}
    </div>
  );
};
