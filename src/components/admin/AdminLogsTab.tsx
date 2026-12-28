import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  ScrollText,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { AdminLoginLogEntry, CredentialSource } from '../../services/adminAuthService';

type RangeFilter = 'all' | 'today' | '7d' | '30d';

interface AdminLogsTabProps {
  logs: AdminLoginLogEntry[];
  currentSessionId: string | null;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onExportCsv: (entries: AdminLoginLogEntry[]) => void;
  onClearLogs: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function isSameLocalDay(aMs: number, bMs: number): boolean {
  const a = new Date(aMs);
  const b = new Date(bMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatDateLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-AE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatWeekdayLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-AE', { weekday: 'short' });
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

function formatRelativeFromNow(iso: string, nowMs: number): string {
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return '';
  const diffSec = Math.floor((nowMs - ms) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString('en-AE', { day: '2-digit', month: 'short' });
}

function formatDuration(startIso: string, endMs: number): string {
  const startMs = new Date(startIso).getTime();
  if (Number.isNaN(startMs) || endMs < startMs) return '';
  const totalMins = Math.floor((endMs - startMs) / 60_000);
  if (totalMins < 1) return '<1m';
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours === 0) return `${mins}m`;
  return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
}

function getAuthSourceLabel(source: CredentialSource): string {
  if (source === 'custom_local') return 'Custom';
  if (source === 'env_config') return 'Env';
  return 'Default';
}

export const AdminLogsTab: React.FC<AdminLogsTabProps> = ({
  logs,
  currentSessionId,
  searchInputRef,
  onExportCsv,
  onClearLogs,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!confirmClear) return;
    const timer = window.setTimeout(() => setConfirmClear(false), 5000);
    return () => window.clearTimeout(timer);
  }, [confirmClear]);

  const stats = useMemo(() => {
    let todayCount = 0;
    const uniqueNames = new Set<string>();

    for (const entry of logs) {
      const ms = new Date(entry.loggedInAtIso).getTime();
      if (!Number.isNaN(ms) && isSameLocalDay(ms, nowMs)) {
        todayCount += 1;
      }
      uniqueNames.add(entry.adminName.trim().toLowerCase());
    }

    return {
      total: logs.length,
      todayCount,
      uniqueAdmins: uniqueNames.size,
      latest: logs[0] ?? null,
    };
  }, [logs, nowMs]);

  const filteredLogs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      if (query && !entry.adminName.toLowerCase().includes(query)) {
        return false;
      }
      if (rangeFilter === 'all') return true;
      const ms = new Date(entry.loggedInAtIso).getTime();
      if (Number.isNaN(ms)) return false;
      if (rangeFilter === 'today') {
        return isSameLocalDay(ms, nowMs);
      }
      const windowDays = rangeFilter === '7d' ? 7 : 30;
      return nowMs - ms <= windowDays * 86_400_000;
    });
  }, [logs, searchQuery, rangeFilter, nowMs]);

  const handleClearClick = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    onClearLogs();
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setRangeFilter('all');
  };

  const hasActiveFilters = searchQuery.trim().length > 0 || rangeFilter !== 'all';

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-[#6B7280]">Total sign-ins</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#111827] tabular-nums sm:text-3xl">
            {stats.total}
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">Recorded in this browser</p>
        </div>

        <div className="rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-[#6B7280]">Signed in today</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#0B6499] tabular-nums sm:text-3xl">
            {stats.todayCount}
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">
            {stats.todayCount === 1 ? '1 access today' : `${stats.todayCount} accesses today`}
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-[#6B7280]">Unique admins</p>
          <p className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-semibold tracking-[-0.02em] text-[#111827] tabular-nums sm:text-3xl">
            {stats.uniqueAdmins}
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">Distinct names entered</p>
        </div>

        <div className="rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-[#6B7280]">Latest sign-in</p>
          <p className="mt-2 truncate font-['Plus_Jakarta_Sans'] text-xl font-semibold tracking-[-0.02em] text-[#111827] sm:text-2xl">
            {stats.latest ? stats.latest.adminName : '—'}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] tabular-nums">
            {stats.latest ? formatRelativeFromNow(stats.latest.loggedInAtIso, nowMs) : 'No sign-ins yet'}
          </p>
        </div>
      </div>

      {/* Main Logs Card */}
      <section className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
        {/* Header & Toolbar */}
        <div className="flex flex-col gap-4 border-b border-[#E4E7EC] p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EFF7FC] text-[#0E74B0]">
                <ScrollText className="h-4.5 w-4.5" strokeWidth={1.5} />
              </span>
              <div>
                <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                  Admin login logs
                </h2>
                <p className="mt-0.5 text-xs font-normal text-[#6B7280]">
                  Tracks who signed into the operations console, exact login timing, and session end status.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={filteredLogs.length === 0}
                onClick={() => onExportCsv(filteredLogs)}
                className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Download className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                disabled={logs.length === 0}
                onClick={handleClearClick}
                className={`btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                  confirmClear
                    ? 'border-[#DC2626] bg-[#DC2626] text-white'
                    : 'border-[#E4E7EC] bg-white text-[#B91C1C] hover:border-[#F3C5C5] hover:bg-[#FEF2F2]'
                }`}
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                <span>{confirmClear ? 'Confirm clear' : 'Clear logs'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-xs">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
                strokeWidth={1.5}
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by admin name..."
                className="h-9 w-full rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] pr-8 pl-9 text-xs text-[#111827] placeholder:text-[#6B7280] focus:border-[#0E74B0] focus:bg-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-[#6B7280] hover:bg-[#E4E7EC] hover:text-[#111827]"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 md:justify-end">
              <div
                role="group"
                aria-label="Filter login logs by date range"
                className="inline-flex rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] p-0.5"
              >
                {(
                  [
                    { id: 'all', label: 'All time' },
                    { id: 'today', label: 'Today' },
                    { id: '7d', label: '7 days' },
                    { id: '30d', label: '30 days' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRangeFilter(opt.id)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      rangeFilter === opt.id
                        ? 'bg-white text-[#111827] shadow-2xs'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <span className="font-mono text-[11px] text-[#6B7280] tabular-nums">
                {filteredLogs.length} of {logs.length}
              </span>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {filteredLogs.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-[#111827]">
              {logs.length === 0 ? 'No admin logins recorded yet' : 'No matching login entries'}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-[#6B7280]">
              {logs.length === 0
                ? 'Every time an admin verifies the password and enters their name, the login is recorded here automatically.'
                : 'Try adjusting your search query or selecting a wider date range.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-4 inline-flex h-8 cursor-pointer items-center rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[11px] font-medium text-[#6B7280]">
                    <th className="px-5 py-3 font-medium">Admin</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Sign-in time</th>
                    <th className="px-4 py-3 font-medium">Session status</th>
                    <th className="px-5 py-3 text-right font-medium">Auth</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {filteredLogs.map((entry) => {
                    const isCurrent = Boolean(
                      currentSessionId && entry.id === currentSessionId && !entry.loggedOutAtIso
                    );
                    const endedMs = entry.loggedOutAtIso
                      ? new Date(entry.loggedOutAtIso).getTime()
                      : nowMs;
                    const duration = formatDuration(entry.loggedInAtIso, endedMs);

                    return (
                      <tr key={entry.id} className="transition-colors hover:bg-[#F8F9FA]">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                                isCurrent
                                  ? 'bg-[#E6F7F0] text-[#047857]'
                                  : 'bg-[#EFF7FC] text-[#0B6499]'
                              }`}
                            >
                              {getInitials(entry.adminName)}
                            </span>
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="truncate text-sm font-medium text-[#111827]">
                                {entry.adminName}
                              </span>
                              {isCurrent && (
                                <span className="shrink-0 rounded-full border border-[#BCE3D4] bg-[#F2FBF7] px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                                  Current
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <p className="font-medium text-[#111827] tabular-nums">
                            {formatDateLabel(entry.loggedInAtIso)}
                          </p>
                          <p className="text-[11px] text-[#6B7280]">
                            {formatWeekdayLabel(entry.loggedInAtIso)}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <p className="font-mono font-medium text-[#111827] tabular-nums">
                            {formatTimeWithSeconds(entry.loggedInAtIso)}
                          </p>
                          <p className="text-[11px] text-[#6B7280] tabular-nums">
                            {formatRelativeFromNow(entry.loggedInAtIso, nowMs)}
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          {isCurrent ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BCE3D4] bg-[#F2FBF7] px-2.5 py-0.5 text-[11px] font-medium text-[#047857]">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#047857]" />
                                <span>Active now</span>
                              </span>
                              {duration && (
                                <span className="font-mono text-[11px] text-[#6B7280] tabular-nums">
                                  Active · {duration}
                                </span>
                              )}
                            </div>
                          ) : entry.loggedOutAtIso ? (
                            <div className="space-y-0.5">
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                                  entry.logoutReason === 'idle_timeout'
                                    ? 'border-[#F3D9B1] bg-[#FEF9F2] text-[#B45309]'
                                    : 'border-[#E4E7EC] bg-[#F8F9FA] text-[#4B5563]'
                                }`}
                              >
                                {entry.logoutReason === 'idle_timeout' ? 'Idle timeout' : 'Locked'}
                              </span>
                              <p className="font-mono text-[11px] text-[#6B7280] tabular-nums">
                                {formatTimeWithSeconds(entry.loggedOutAtIso)}
                                {duration ? ` · ${duration}` : ''}
                              </p>
                            </div>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 text-[11px] font-medium text-[#6B7280]">
                              Session ended
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <span className="rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 text-[11px] font-medium text-[#4B5563]">
                            {getAuthSourceLabel(entry.credentialSource)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="divide-y divide-[#E4E7EC] md:hidden">
              {filteredLogs.map((entry) => {
                const isCurrent = Boolean(
                  currentSessionId && entry.id === currentSessionId && !entry.loggedOutAtIso
                );
                const endedMs = entry.loggedOutAtIso
                  ? new Date(entry.loggedOutAtIso).getTime()
                  : nowMs;
                const duration = formatDuration(entry.loggedInAtIso, endedMs);

                return (
                  <div key={entry.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                            isCurrent
                              ? 'bg-[#E6F7F0] text-[#047857]'
                              : 'bg-[#EFF7FC] text-[#0B6499]'
                          }`}
                        >
                          {getInitials(entry.adminName)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-medium text-[#111827]">
                              {entry.adminName}
                            </p>
                            {isCurrent && (
                              <span className="shrink-0 rounded-full border border-[#BCE3D4] bg-[#F2FBF7] px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                                Current
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#6B7280] tabular-nums">
                            {formatDateLabel(entry.loggedInAtIso)} ·{' '}
                            {formatWeekdayLabel(entry.loggedInAtIso)}
                          </p>
                        </div>
                      </div>

                      <span className="shrink-0 rounded-md border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 text-[10px] font-medium text-[#4B5563]">
                        {getAuthSourceLabel(entry.credentialSource)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-medium text-[#111827] tabular-nums">
                          {formatTimeWithSeconds(entry.loggedInAtIso)}
                        </span>
                        <span className="ml-2 text-[11px] text-[#6B7280] tabular-nums">
                          {formatRelativeFromNow(entry.loggedInAtIso, nowMs)}
                        </span>
                      </div>

                      {isCurrent ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BCE3D4] bg-[#F2FBF7] px-2 py-0.5 text-[11px] font-medium text-[#047857] tabular-nums">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#047857]" />
                          <span>Active{duration ? ` · ${duration}` : ''}</span>
                        </span>
                      ) : entry.loggedOutAtIso ? (
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                            entry.logoutReason === 'idle_timeout'
                              ? 'border-[#F3D9B1] bg-[#FEF9F2] text-[#B45309]'
                              : 'border-[#E4E7EC] bg-[#F8F9FA] text-[#4B5563]'
                          }`}
                        >
                          {entry.logoutReason === 'idle_timeout' ? 'Idle timeout' : 'Locked'}
                          {duration ? ` · ${duration}` : ''}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-[#E4E7EC] bg-[#F8F9FA] px-2 py-0.5 text-[11px] font-medium text-[#6B7280]">
                          Session ended
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
