import React, { useRef, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Database,
  Download,
  KeyRound,
  Keyboard,
  Lock,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import { IS_MOCK_OTP, MOCK_OTP_CODE, SECURITY_RULES } from '../../config/security';
import { formatDateTime } from '../../lib/adminMetadata';
import {
  ADMIN_ROUTE_PATH,
  getIdleTimeoutMinutes,
  getSessionInfo,
  resetToDefaultCredential,
  rotateAdminPassword,
  setIdleTimeoutMinutes,
} from '../../services/adminAuthService';
import type { IdleTimeoutMinutes } from '../../services/adminAuthService';
import type { SellSubmissionRecord } from '../../types/buyback';

interface AdminSettingsTabProps {
  submissions: SellSubmissionRecord[];
  onLockNow: () => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onImportJson: (jsonText: string) => void;
  onSeedDemo: () => void;
  onClearDemo: () => void;
  onNotify: (message: string) => void;
}

function getPasswordStrengthLabel(pw: string): { label: string; colorClass: string; pct: number } {
  if (!pw) return { label: 'Enter password', colorClass: 'bg-[#E4E7EC]', pct: 0 };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 2) return { label: 'Weak', colorClass: 'bg-[#B91C1C]', pct: 33 };
  if (score <= 3) return { label: 'Good', colorClass: 'bg-[#B45309]', pct: 66 };
  return { label: 'Strong', colorClass: 'bg-[#047857]', pct: 100 };
}

const SHORTCUTS = [
  { keycap: '1 – 9, 0', desc: 'Switch between Operations console tabs' },
  { keycap: 'N', desc: 'Open manual order entry drawer' },
  { keycap: '/', desc: 'Focus search input on active tab' },
  { keycap: 'Esc', desc: 'Close open order or inspection drawer' },
];

export const AdminSettingsTab: React.FC<AdminSettingsTabProps> = ({
  submissions,
  onLockNow,
  onExportCsv,
  onExportJson,
  onImportJson,
  onSeedDemo,
  onClearDemo,
  onNotify,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);
  const [generatedEnv, setGeneratedEnv] = useState<{ salt: string; hash: string } | null>(null);

  const [idleMins, setIdleMins] = useState<IdleTimeoutMinutes>(() => getIdleTimeoutMinutes());
  const [sessionInfo, setSessionInfo] = useState(() => getSessionInfo());
  const [copiedEnv, setCopiedEnv] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const strength = getPasswordStrengthLabel(newPassword);
  const demoCount = submissions.filter((s) => s.isDemo).length;
  const realCount = submissions.length - demoCount;

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);

    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match');
      return;
    }

    setRotating(true);
    const result = await rotateAdminPassword(currentPassword, newPassword);
    setRotating(false);

    if (!result.ok) {
      setPwError(result.error ?? 'Failed to update password');
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    if (result.salt && result.hash) {
      setGeneratedEnv({ salt: result.salt, hash: result.hash });
    }
    setSessionInfo(getSessionInfo());
    onNotify('Admin password updated for this browser');
  };

  const handleResetDefaultCredential = () => {
    resetToDefaultCredential();
    setGeneratedEnv(null);
    setSessionInfo(getSessionInfo());
    onNotify('Reverted to build default credential');
  };

  const handleIdleChange = (mins: IdleTimeoutMinutes) => {
    setIdleTimeoutMinutes(mins);
    setIdleMins(mins);
    setSessionInfo(getSessionInfo());
    onNotify(`Idle auto-lock set to ${mins} minutes`);
  };

  const handleCopyEnv = async () => {
    if (!generatedEnv) return;
    const block = `VITE_ADMIN_PASSWORD_SALT=${generatedEnv.salt}\nVITE_ADMIN_PASSWORD_HASH=${generatedEnv.hash}`;
    try {
      await navigator.clipboard.writeText(block);
      setCopiedEnv(true);
      onNotify('Copied .env.local credential lines');
      window.setTimeout(() => setCopiedEnv(false), 1800);
    } catch {
      onNotify('Copy failed — select and copy manually');
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onImportJson(text);
    } catch {
      onNotify('Unable to read selected JSON file');
    } finally {
      e.target.value = '';
    }
  };

  const credentialLabel =
    sessionInfo?.credentialSource === 'custom_local'
      ? 'Browser custom credential'
      : sessionInfo?.credentialSource === 'env_config'
        ? 'Environment config (.env)'
        : 'Default vault credential';

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left 7 cols: Password Rotation + Keyboard Shortcuts */}
      <div className="space-y-6 lg:col-span-7">
        <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
            <div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Change admin password
              </h2>
              <p className="mt-0.5 text-xs font-normal text-[#6B7280]">
                Salted PBKDF2-SHA256 hash stored locally with exportable .env.local credentials
              </p>
            </div>
          </div>

          <form onSubmit={handlePasswordChange} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="settings-current-pw"
                className="block text-xs font-medium text-[#4B5563]"
              >
                Current password
              </label>
              <input
                id="settings-current-pw"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                autoComplete="current-password"
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="settings-new-pw"
                  className="block text-xs font-medium text-[#4B5563]"
                >
                  New password (min 8 characters)
                </label>
                <input
                  id="settings-new-pw"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0]"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-confirm-pw"
                  className="block text-xs font-medium text-[#4B5563]"
                >
                  Confirm new password
                </label>
                <input
                  id="settings-confirm-pw"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0]"
                />
              </div>
            </div>

            {newPassword.length > 0 && (
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#6B7280]">Password strength</span>
                  <span className="font-medium text-[#111827]">{strength.label}</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F3F5]">
                  <div
                    style={{ width: `${strength.pct}%` }}
                    className={`h-full rounded-full ${strength.colorClass}`}
                  />
                </div>
              </div>
            )}

            {pwError && (
              <p className="rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
                {pwError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {sessionInfo?.credentialSource === 'custom_local' ? (
                <button
                  type="button"
                  onClick={handleResetDefaultCredential}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#4B5563] hover:border-[#111827] hover:text-[#111827]"
                >
                  <RotateCcw className="h-4 w-4" strokeWidth={1.5} />
                  <span>Reset to build default</span>
                </button>
              ) : (
                <span />
              )}

              <button
                type="submit"
                disabled={rotating || !currentPassword || !newPassword || !confirmPassword}
                className="btn-press inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white hover:bg-[#0B5E90] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>{rotating ? 'Hashing' : 'Update password'}</span>
              </button>
            </div>
          </form>

          {generatedEnv && (
            <div className="mt-4 rounded-lg border border-[#BCE3D4] bg-[#F2FBF7] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#047857]">
                  Production .env.local variables generated
                </p>
                <button
                  type="button"
                  onClick={handleCopyEnv}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#BCE3D4] bg-white px-2.5 py-1 text-xs font-medium text-[#047857]"
                >
                  {copiedEnv ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                  ) : (
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                  )}
                  <span>{copiedEnv ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-[#111317] p-3 font-mono text-[11px] text-[#E4E7EC]">
                {`VITE_ADMIN_PASSWORD_SALT=${generatedEnv.salt}\nVITE_ADMIN_PASSWORD_HASH=${generatedEnv.hash}`}
              </pre>
            </div>
          )}
        </section>

        {/* Keyboard Shortcuts Reference */}
        <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
            <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Keyboard shortcuts
            </h2>
          </div>
          <div className="mt-3 divide-y divide-[#E4E7EC] text-xs">
            {SHORTCUTS.map((s) => (
              <div key={s.keycap} className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-[#4B5563]">{s.desc}</span>
                <kbd className="rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 font-mono text-[11px] font-medium text-[#111827]">
                  {s.keycap}
                </kbd>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Right 5 cols: Session Security + Data Backup */}
      <div className="space-y-6 lg:col-span-5">
        <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
            <div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Session and route security
              </h2>
              <p className="mt-0.5 text-xs font-normal text-[#6B7280]">
                Unlisted vault access controls
              </p>
            </div>
          </div>

          <dl className="mt-4 divide-y divide-[#E4E7EC] text-xs">
            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="text-[#6B7280]">Signed in as</dt>
              <dd className="truncate font-medium text-[#111827]">
                {sessionInfo?.adminName ?? '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="text-[#6B7280]">Signed in at</dt>
              <dd className="font-mono font-medium text-[#111827] tabular-nums">
                {sessionInfo?.authenticatedAtIso
                  ? formatDateTime(sessionInfo.authenticatedAtIso)
                  : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="text-[#6B7280]">Secret route</dt>
              <dd className="font-mono font-medium text-[#111827]">{ADMIN_ROUTE_PATH}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="text-[#6B7280]">Active credential</dt>
              <dd className="font-medium text-[#0B6499]">{credentialLabel}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="flex items-center gap-1.5 text-[#6B7280]">
                <Clock className="h-4 w-4" strokeWidth={1.5} />
                <span>Idle auto-lock</span>
              </dt>
              <dd className="flex items-center gap-1">
                {([15, 30, 60] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleIdleChange(m)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors duration-150 ${
                      idleMins === m
                        ? 'bg-[#0E74B0] text-white'
                        : 'border border-[#E4E7EC] bg-[#F8F9FA] text-[#4B5563] hover:border-[#0E74B0]'
                    }`}
                  >
                    {m}m
                  </button>
                ))}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={onLockNow}
            className="btn-press mt-4 flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#111827] px-4 text-xs font-medium text-white hover:bg-[#1F2937]"
          >
            <Lock className="h-4 w-4" strokeWidth={1.5} />
            <span>Lock console now</span>
          </button>
        </section>

        <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
            <div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                Data backup and sample data
              </h2>
              <p className="mt-0.5 font-mono text-xs font-normal text-[#6B7280] tabular-nums">
                {realCount} live order{realCount === 1 ? '' : 's'} · {demoCount} sample order
                {demoCount === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={onExportCsv}
              className="btn-press inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
            >
              <Download className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={onExportJson}
              className="btn-press inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
            >
              <Download className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
              <span>Backup JSON</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-press inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
            >
              <Upload className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
              <span>Import JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileSelected}
              className="hidden"
            />

            <button
              type="button"
              onClick={onSeedDemo}
              className="btn-press inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#BAE0F5] bg-[#EFF7FC] px-3 text-xs font-medium text-[#0B6499]"
            >
              <Database className="h-4 w-4" strokeWidth={1.5} />
              <span>Load sample data</span>
            </button>
          </div>

          {demoCount > 0 && (
            <button
              type="button"
              onClick={onClearDemo}
              className="mt-2 flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] px-3 text-xs font-medium text-[#B91C1C]"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
              <span>Clear sample data ({demoCount})</span>
            </button>
          )}

          <p className="mt-3 rounded-lg bg-[#F8F9FA] p-3 text-xs leading-relaxed text-[#6B7280]">
            Data persists locally in browser storage (<code className="font-mono text-[#111827]">arsouq_submissions_v3</code>, <code className="font-mono text-[#111827]">arsouq_users_v1</code>, <code className="font-mono text-[#111827]">arsouq_quotes_v1</code>, <code className="font-mono text-[#111827]">arsouq_seller_activity_v1</code>). Use JSON backup to move records across devices.
          </p>
        </section>

        <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
            <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Customer security rules
            </h2>
          </div>
          <dl className="mt-3 divide-y divide-[#E4E7EC] text-xs">
            <div className="flex items-center justify-between gap-2 py-2">
              <dt className="text-[#6B7280]">OTP verification</dt>
              <dd className="font-mono font-medium text-[#0B6499]">
                {IS_MOCK_OTP ? `Mock (${MOCK_OTP_CODE})` : 'Live SMS'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2">
              <dt className="text-[#6B7280]">Resend / hourly limit</dt>
              <dd className="font-mono font-medium text-[#111827]">
                {SECURITY_RULES.otp.resendCooldownSec}s / {SECURITY_RULES.otp.maxSendsPerHour} per hr
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2">
              <dt className="text-[#6B7280]">Wrong OTP lockout</dt>
              <dd className="font-mono font-medium text-[#111827]">
                {SECURITY_RULES.otp.maxWrongAttempts} tries → {Math.round(SECURITY_RULES.otp.lockoutMs / 60_000)}m
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2">
              <dt className="text-[#6B7280]">Quote validity</dt>
              <dd className="font-mono font-medium text-[#111827]">
                {Math.round(SECURITY_RULES.quotes.validityMs / 3_600_000)}h
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2">
              <dt className="text-[#6B7280]">Quote limit</dt>
              <dd className="font-medium text-[#111827]">
                None (flag ≥ {SECURITY_RULES.quotes.priceCheckerQuoteThreshold} quotes, 0 orders)
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
};
