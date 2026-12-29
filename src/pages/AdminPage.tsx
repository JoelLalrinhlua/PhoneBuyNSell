import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  HelpCircle,
  LayoutDashboard,
  Lock,
  Menu,
  MousePointerClick,
  Plus,
  RefreshCw,
  ScrollText,
  Settings,
  Smartphone,
  Truck,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { ActivityDetailDrawer } from '../components/admin/ActivityDetailDrawer';
import {
  AdminActivityTab,
  type ActivityOutcomeFilter,
} from '../components/admin/AdminActivityTab';
import { AdminCatalogTab } from '../components/admin/AdminCatalogTab';
import { AdminCustomersTab } from '../components/admin/AdminCustomersTab';
import { AdminFaqTab } from '../components/admin/AdminFaqTab';
import { AdminFinanceTab } from '../components/admin/AdminFinanceTab';
import { AdminLoginGate } from '../components/admin/AdminLoginGate';
import { AdminLogsTab } from '../components/admin/AdminLogsTab';
import { AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import { AdminPickupTab } from '../components/admin/AdminPickupTab';
import { AdminSettingsTab } from '../components/admin/AdminSettingsTab';
import {
  AdminSubmissionsTab,
  type SubmissionsQuickFilter,
} from '../components/admin/AdminSubmissionsTab';
import {
  ManualOrderDrawer,
  type ManualOrderPrefillQuote,
} from '../components/admin/ManualOrderDrawer';
import { SubmissionDetailDrawer } from '../components/admin/SubmissionDetailDrawer';
import { triggerFileDownload } from '../lib/adminMetadata';
import { CATALOG_OVERRIDES_STORAGE_KEY } from '../lib/catalogOverrides';
import { CATALOG_STORAGE_KEY } from '../services/catalogService';
import { subscribeToDataChanges } from '../lib/storage';
import {
  ACTIVITY_STORAGE_KEY,
  bulkUpdateActivityTriage,
  clearAllActivitySessions,
  clearDemoActivitySessions,
  deleteActivitySession,
  deleteActivitySessionsBulk,
  exportActivityEventsToCsv,
  exportActivitySessionsToCsv,
  listActivitySessions,
  seedDemoActivitySessions,
  updateActivitySessionTriage,
  type SellerActivitySession,
  type SellerLeadFollowUpStatus,
} from '../services/activityService';
import {
  ADMIN_LOGIN_LOGS_STORAGE_KEY,
  clearAdminLoginLogs,
  exportAdminLoginLogsToCsv,
  getSessionInfo,
  isAdminSessionValid,
  listAdminLoginLogs,
  lockAdminSession,
  touchAdminSession,
  type AdminLoginLogEntry,
} from '../services/adminAuthService';
import { FAQ_STORAGE_KEY, listFaqItems } from '../services/faqService';
import { listAllQuotes, QUOTES_STORAGE_KEY } from '../services/quoteService';
import {
  aggregateCustomers,
  bulkUpdateSubmissionStatus,
  clearDemoSubmissions,
  createAdminSubmission,
  deleteSubmission,
  deleteSubmissionsBulk,
  exportSubmissionsToCsv,
  exportSubmissionsToJson,
  getKnownCouriers,
  importSubmissionsFromJson,
  listSavedSubmissions,
  seedDemoSubmissions,
  SUBMISSIONS_STORAGE_KEY,
  updateSubmission,
  type AdminCreateOrderInput,
} from '../services/submissionService';
import { listUsers, setUserStatus, USERS_STORAGE_KEY } from '../services/userService';
import type {
  CustomerAccount,
  CustomerStatus,
  QuoteRecord,
  SellSubmissionRecord,
  SubmissionStatus,
} from '../types/buyback';

type AdminTab =
  | 'overview'
  | 'submissions'
  | 'activity'
  | 'pickups'
  | 'customers'
  | 'finance'
  | 'catalog'
  | 'faq'
  | 'logs'
  | 'settings';

interface NavGroup {
  group: string;
  items: {
    id: AdminTab;
    label: string;
    title: string;
    shortcut: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    group: 'Operations',
    items: [
      {
        id: 'overview',
        label: 'Overview',
        title: 'Operations overview',
        shortcut: '1',
        icon: LayoutDashboard,
      },
      {
        id: 'submissions',
        label: 'Inquiries',
        title: 'Customer inquiries',
        shortcut: '2',
        icon: ClipboardList,
      },
      {
        id: 'activity',
        label: 'Seller activity',
        title: 'Seller activity & clicks',
        shortcut: '3',
        icon: MousePointerClick,
      },
      {
        id: 'pickups',
        label: 'Collection schedule',
        title: 'Collection schedule',
        shortcut: '4',
        icon: Truck,
      },
    ],
  },
  {
    group: 'Business',
    items: [
      {
        id: 'customers',
        label: 'Customers',
        title: 'Customers',
        shortcut: '5',
        icon: Users,
      },
      {
        id: 'finance',
        label: 'Finance & payouts',
        title: 'Finance and payouts',
        shortcut: '6',
        icon: Wallet,
      },
      {
        id: 'catalog',
        label: 'Catalogue & pricing',
        title: 'Catalogue and pricing',
        shortcut: '7',
        icon: Smartphone,
      },
      {
        id: 'faq',
        label: 'Homepage FAQ',
        title: 'Homepage FAQ',
        shortcut: '8',
        icon: HelpCircle,
      },
    ],
  },
  {
    group: 'System',
    items: [
      {
        id: 'logs',
        label: 'Logs',
        title: 'Admin login logs',
        shortcut: '9',
        icon: ScrollText,
      },
      {
        id: 'settings',
        label: 'Security & settings',
        title: 'Security and settings',
        shortcut: '0',
        icon: Settings,
      },
    ],
  },
];

const TAB_BY_KEY: Record<string, AdminTab> = {
  '1': 'overview',
  '2': 'submissions',
  '3': 'activity',
  '4': 'pickups',
  '5': 'customers',
  '6': 'finance',
  '7': 'catalog',
  '8': 'faq',
  '9': 'logs',
  '0': 'settings',
};

export const AdminPage: React.FC = () => {
  const [authenticated, setAuthenticated] = useState<boolean>(() => isAdminSessionValid());
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [submissions, setSubmissions] = useState<SellSubmissionRecord[]>(() =>
    isAdminSessionValid() ? listSavedSubmissions() : []
  );
  const [users, setUsers] = useState<CustomerAccount[]>(() =>
    isAdminSessionValid() ? listUsers() : []
  );
  const [quotes, setQuotes] = useState<QuoteRecord[]>(() =>
    isAdminSessionValid() ? listAllQuotes() : []
  );
  const [faqCount, setFaqCount] = useState<number>(() =>
    isAdminSessionValid() ? listFaqItems().length : 0
  );
  const [loginLogs, setLoginLogs] = useState<AdminLoginLogEntry[]>(() =>
    isAdminSessionValid() ? listAdminLoginLogs() : []
  );
  const [activitySessions, setActivitySessions] = useState<SellerActivitySession[]>(() =>
    isAdminSessionValid() ? listActivitySessions() : []
  );
  const [activityNowMs, setActivityNowMs] = useState<number>(() => Date.now());
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const [activityFilterUserId, setActivityFilterUserId] = useState<string | null>(null);
  const [activityOutcomeFilter, setActivityOutcomeFilter] =
    useState<ActivityOutcomeFilter>('all');
  const [sessionInfo, setSessionInfo] = useState(() => getSessionInfo());
  const [quickFilter, setQuickFilter] = useState<SubmissionsQuickFilter>('all');
  const [customerFilterUserId, setCustomerFilterUserId] = useState<string | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedRefCode, setSelectedRefCode] = useState<string | null>(null);

  const [manualOrderOpen, setManualOrderOpen] = useState(false);
  const [prefillCustomer, setPrefillCustomer] = useState<CustomerAccount | null>(null);
  const [prefillQuote, setPrefillQuote] = useState<ManualOrderPrefillQuote | null>(null);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const lastTouchRef = useRef<number>(0);
  const submissionsSearchRef = useRef<HTMLInputElement | null>(null);
  const activitySearchRef = useRef<HTMLInputElement | null>(null);
  const customersSearchRef = useRef<HTMLInputElement | null>(null);
  const catalogSearchRef = useRef<HTMLInputElement | null>(null);
  const logsSearchRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Inject noindex meta & console title while AdminPage is mounted
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'arsouq — Operations Console';

    let metaRobots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const createdMeta = !metaRobots;
    const prevContent = metaRobots?.getAttribute('content') ?? null;

    if (!metaRobots) {
      metaRobots = document.createElement('meta');
      metaRobots.name = 'robots';
      document.head.appendChild(metaRobots);
    }
    metaRobots.content = 'noindex, nofollow';

    return () => {
      document.title = prevTitle;
      if (createdMeta && metaRobots?.parentNode) {
        metaRobots.parentNode.removeChild(metaRobots);
      } else if (metaRobots && prevContent !== null) {
        metaRobots.content = prevContent;
      }
    };
  }, []);

  const refreshSubmissions = useCallback(() => {
    setSubmissions(listSavedSubmissions());
    setUsers(listUsers());
    setQuotes(listAllQuotes());
    setFaqCount(listFaqItems().length);
    setLoginLogs(listAdminLoginLogs());
    setActivitySessions(listActivitySessions());
    setActivityNowMs(Date.now());
    setSessionInfo(getSessionInfo());
  }, []);

  // Idle session watcher, cross-tab storage sync, and keyboard shortcuts
  useEffect(() => {
    if (!authenticated) return;

    const handleActivity = () => {
      const now = Date.now();
      if (now - lastTouchRef.current > 10_000) {
        lastTouchRef.current = now;
        touchAdminSession();
      }
    };

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'] as const;
    events.forEach((evt) => window.addEventListener(evt, handleActivity, { passive: true }));

    const idleCheckTimer = window.setInterval(() => {
      setActivityNowMs(Date.now());
      if (!isAdminSessionValid()) {
        setAuthenticated(false);
        setSessionInfo(null);
        setSelectedRefCode(null);
        setSelectedActivityId(null);
        setManualOrderOpen(false);
        showToast('Session locked due to inactivity');
      }
    }, 30_000);

    const unsubscribeData = subscribeToDataChanges(
      [
        SUBMISSIONS_STORAGE_KEY,
        USERS_STORAGE_KEY,
        QUOTES_STORAGE_KEY,
        CATALOG_OVERRIDES_STORAGE_KEY,
        CATALOG_STORAGE_KEY,
        FAQ_STORAGE_KEY,
        ADMIN_LOGIN_LOGS_STORAGE_KEY,
        ACTIVITY_STORAGE_KEY,
      ],
      refreshSubmissions
    );

    const handleGlobalShortcuts = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase() ?? '';
      const isTyping =
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        Boolean(target?.isContentEditable);

      if (e.key === 'Escape') {
        if (manualOrderOpen) {
          setManualOrderOpen(false);
        } else if (selectedActivityId) {
          setSelectedActivityId(null);
        } else if (selectedRefCode) {
          setSelectedRefCode(null);
        }
        return;
      }

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      const mappedTab = TAB_BY_KEY[e.key];
      if (mappedTab) {
        e.preventDefault();
        setActiveTab(mappedTab);
        return;
      }

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setPrefillCustomer(null);
        setPrefillQuote(null);
        setManualOrderOpen(true);
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        if (activeTab === 'activity') {
          activitySearchRef.current?.focus();
        } else if (activeTab === 'customers') {
          customersSearchRef.current?.focus();
        } else if (activeTab === 'catalog') {
          catalogSearchRef.current?.focus();
        } else if (activeTab === 'logs') {
          logsSearchRef.current?.focus();
        } else {
          setActiveTab('submissions');
          window.requestAnimationFrame(() => submissionsSearchRef.current?.focus());
        }
      }
    };

    window.addEventListener('keydown', handleGlobalShortcuts);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, handleActivity));
      window.clearInterval(idleCheckTimer);
      unsubscribeData();
      window.removeEventListener('keydown', handleGlobalShortcuts);
    };
  }, [
    authenticated,
    activeTab,
    manualOrderOpen,
    selectedActivityId,
    selectedRefCode,
    refreshSubmissions,
    showToast,
  ]);

  const handleAuthenticated = (adminName: string) => {
    setAuthenticated(true);
    refreshSubmissions();
    showToast(`Signed in as ${adminName}`);
  };

  const handleLockConsole = () => {
    lockAdminSession('manual');
    setAuthenticated(false);
    setSessionInfo(null);
    setSelectedRefCode(null);
    setSelectedActivityId(null);
    setManualOrderOpen(false);
    setMobileNavOpen(false);
  };

  const customers = useMemo(
    () => aggregateCustomers(submissions, users, quotes),
    [submissions, users, quotes]
  );
  const knownCouriers = useMemo(() => getKnownCouriers(submissions), [submissions]);

  const selectedRecord = useMemo(
    () => submissions.find((r) => r.referenceCode === selectedRefCode) ?? null,
    [submissions, selectedRefCode]
  );

  const selectedActivitySession = useMemo(
    () => activitySessions.find((s) => s.id === selectedActivityId) ?? null,
    [activitySessions, selectedActivityId]
  );

  const droppedActivityCount = useMemo(
    () =>
      activitySessions.filter(
        (s) => s.followUpStatus === 'new' && !s.hasCompletedSale
      ).length,
    [activitySessions]
  );

  const navBadges = useMemo(() => {
    const collectionsOpen = submissions.filter(
      (r) => r.collectionSubmitted && (r.status === 'collection_arranged' || r.status === 'contacted' || r.status === 'new_inquiry')
    ).length;
    const unpaidQueue = submissions.filter(
      (r) => r.status !== 'cancelled' && (r.payoutStatus ?? 'unpaid') !== 'paid'
    ).length;
    return {
      submissions: submissions.length,
      pickups: collectionsOpen,
      customers: customers.length,
      finance: unpaidQueue,
    };
  }, [submissions, customers]);

  const handleSaveSubmission = (
    referenceCode: string,
    patch: Partial<SellSubmissionRecord>,
    historyNote?: string
  ) => {
    const updated = updateSubmission(referenceCode, patch, historyNote);
    if (updated) {
      refreshSubmissions();
      showToast(`Saved ${referenceCode}`);
    }
  };

  const handleDeleteSubmission = (referenceCode: string) => {
    deleteSubmission(referenceCode);
    setSelectedRefCode(null);
    refreshSubmissions();
    showToast(`Deleted ${referenceCode}`);
  };

  const handleBulkStatusUpdate = (refs: string[], nextStatus: SubmissionStatus) => {
    bulkUpdateSubmissionStatus(refs, nextStatus);
    refreshSubmissions();
    showToast(`Updated ${refs.length} order${refs.length === 1 ? '' : 's'}`);
  };

  const handleBulkDelete = (refs: string[]) => {
    deleteSubmissionsBulk(refs);
    if (selectedRefCode && refs.includes(selectedRefCode)) {
      setSelectedRefCode(null);
    }
    refreshSubmissions();
    showToast(`Deleted ${refs.length} order${refs.length === 1 ? '' : 's'}`);
  };

  const handleQuickStatusChange = (
    referenceCode: string,
    nextStatus: SubmissionStatus,
    note: string
  ) => {
    updateSubmission(referenceCode, { status: nextStatus }, note);
    refreshSubmissions();
    showToast(`${referenceCode} updated`);
  };

  const handleAssignCourier = (referenceCode: string, courier: string) => {
    updateSubmission(
      referenceCode,
      { assignedCourier: courier || undefined },
      courier ? `Assigned courier: ${courier}` : 'Cleared courier assignment'
    );
    refreshSubmissions();
    showToast(courier ? `Assigned ${courier}` : `Cleared courier on ${referenceCode}`);
  };

  const handleMarkPaid = (referenceCode: string, payoutReference: string) => {
    updateSubmission(
      referenceCode,
      {
        payoutStatus: 'paid',
        payoutReference: payoutReference || undefined,
      },
      payoutReference ? `Settled (${payoutReference})` : 'Marked payout as paid'
    );
    refreshSubmissions();
    showToast(`Marked ${referenceCode} as paid`);
  };

  const handleCreateManualOrder = (input: AdminCreateOrderInput) => {
    const created = createAdminSubmission(input);
    setManualOrderOpen(false);
    setPrefillCustomer(null);
    setPrefillQuote(null);
    refreshSubmissions();
    setActiveTab('submissions');
    setSelectedRefCode(created.referenceCode);
    showToast(`Created ${created.referenceCode}`);
  };

  const handleToggleBlockCustomer = (
    userId: string,
    nextStatus: CustomerStatus,
    note?: string
  ) => {
    setUserStatus(userId, nextStatus, note);
    refreshSubmissions();
    showToast(nextStatus === 'blocked' ? 'Customer account blocked' : 'Customer account unblocked');
  };

  const handleExportCsv = (recordsToExport: SellSubmissionRecord[], suffix = 'all') => {
    if (recordsToExport.length === 0) {
      showToast('No records available to export');
      return;
    }
    const csv = exportSubmissionsToCsv(recordsToExport);
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      `arsouq-submissions-${suffix}-${dateStamp}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
    showToast(`Exported ${recordsToExport.length} order${recordsToExport.length === 1 ? '' : 's'}`);
  };

  const handleExportJson = () => {
    const json = exportSubmissionsToJson(submissions);
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      `arsouq-backup-${dateStamp}.json`,
      json,
      'application/json;charset=utf-8;'
    );
    showToast(`Exported JSON backup (${submissions.length} orders)`);
  };

  const handleImportJson = (jsonText: string) => {
    try {
      const result = importSubmissionsFromJson(jsonText);
      refreshSubmissions();
      showToast(
        `Imported ${result.imported} order${result.imported === 1 ? '' : 's'} (${result.skipped} skipped)`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid JSON backup file');
    }
  };

  const handleSeedDemo = () => {
    seedDemoSubmissions();
    seedDemoActivitySessions();
    refreshSubmissions();
    showToast('Loaded sample customers, quotes, activity & orders');
  };

  const handleClearDemo = () => {
    clearDemoSubmissions();
    clearDemoActivitySessions();
    refreshSubmissions();
    showToast('Cleared sample data');
  };

  const handleSaveActivityTriage = (
    sessionId: string,
    patch: {
      followUpStatus?: SellerLeadFollowUpStatus;
      adminNote?: string;
      tags?: string[];
    }
  ) => {
    const updated = updateActivitySessionTriage(sessionId, patch);
    if (updated) {
      refreshSubmissions();
      showToast('Updated activity follow-up');
    }
  };

  const handleBulkActivityTriage = (
    sessionIds: string[],
    followUpStatus: SellerLeadFollowUpStatus
  ) => {
    bulkUpdateActivityTriage(sessionIds, followUpStatus);
    refreshSubmissions();
    showToast(`Updated ${sessionIds.length} session${sessionIds.length === 1 ? '' : 's'}`);
  };

  const handleDeleteActivity = (sessionId: string) => {
    deleteActivitySession(sessionId);
    if (selectedActivityId === sessionId) setSelectedActivityId(null);
    refreshSubmissions();
    showToast('Deleted activity session');
  };

  const handleBulkDeleteActivity = (sessionIds: string[]) => {
    deleteActivitySessionsBulk(sessionIds);
    if (selectedActivityId && sessionIds.includes(selectedActivityId)) {
      setSelectedActivityId(null);
    }
    refreshSubmissions();
    showToast(`Deleted ${sessionIds.length} session${sessionIds.length === 1 ? '' : 's'}`);
  };

  const handleClearAllActivity = () => {
    clearAllActivitySessions();
    setSelectedActivityId(null);
    refreshSubmissions();
    showToast('Cleared all seller activity logs');
  };

  const handleSeedDemoActivity = () => {
    seedDemoActivitySessions();
    refreshSubmissions();
    showToast('Loaded sample seller click activity');
  };

  const handleExportActivitySessionsCsv = (sessionsToExport: SellerActivitySession[]) => {
    if (sessionsToExport.length === 0) {
      showToast('No activity sessions to export');
      return;
    }
    const csv = exportActivitySessionsToCsv(sessionsToExport, activityNowMs);
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      `arsouq-seller-activity-sessions-${dateStamp}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
    showToast(
      `Exported ${sessionsToExport.length} session${sessionsToExport.length === 1 ? '' : 's'}`
    );
  };

  const handleExportActivityEventsCsv = (sessionsToExport: SellerActivitySession[]) => {
    if (sessionsToExport.length === 0) {
      showToast('No click events to export');
      return;
    }
    const csv = exportActivityEventsToCsv(sessionsToExport);
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      `arsouq-seller-clicks-${dateStamp}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
    showToast('Exported seller click events CSV');
  };

  const handleExportLoginLogsCsv = (entries: AdminLoginLogEntry[]) => {
    if (entries.length === 0) {
      showToast('No login logs available to export');
      return;
    }
    const csv = exportAdminLoginLogsToCsv(entries, sessionInfo?.sessionId ?? null);
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      `arsouq-admin-login-logs-${dateStamp}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
    showToast(`Exported ${entries.length} login log${entries.length === 1 ? '' : 's'}`);
  };

  const handleClearLoginLogs = () => {
    clearAdminLoginLogs();
    refreshSubmissions();
    showToast('Cleared admin login logs');
  };

  const handleJumpToFilteredSubmissions = (targetStatus: SubmissionStatus) => {
    setCustomerFilterUserId(null);
    setQuickFilter(targetStatus);
    setActiveTab('submissions');
  };

  if (!authenticated) {
    return <AdminLoginGate onAuthenticated={handleAuthenticated} />;
  }

  const allNavItems = NAV_GROUPS.flatMap((g) => g.items);
  const currentNav = allNavItems.find((item) => item.id === activeTab) ?? allNavItems[0];

  const getBadgeCount = (id: AdminTab): number | null => {
    if (id === 'submissions' && navBadges.submissions > 0) return navBadges.submissions;
    if (id === 'activity' && activitySessions.length > 0) return activitySessions.length;
    if (id === 'pickups' && navBadges.pickups > 0) return navBadges.pickups;
    if (id === 'customers' && navBadges.customers > 0) return navBadges.customers;
    if (id === 'finance' && navBadges.finance > 0) return navBadges.finance;
    if (id === 'faq' && faqCount > 0) return faqCount;
    if (id === 'logs' && loginLogs.length > 0) return loginLogs.length;
    return null;
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col border-r border-[#E4E7EC] bg-[#F1F3F5] text-[#111827]">
      {/* Brand Row */}
      <div className="flex h-14 items-center justify-between border-b border-[#E4E7EC] px-4">
        <div className="flex items-center gap-2">
          <img
            src="/images/arsouq-logo-nav.png"
            alt="arsouq"
            width={102}
            height={37}
            className="h-6 w-auto object-contain"
          />
          <span className="text-xs font-medium text-[#6B7280]">Operations</span>
        </div>

        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#4B5563] hover:bg-[#E4E7EC] lg:hidden"
        >
          <X className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav aria-label="Operations sections" className="flex-1 overflow-y-auto px-3 pb-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.group}>
            <p className="mt-6 mb-2 px-3 text-xs font-medium text-[#6B7280]">{group.group}</p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const count = getBadgeCount(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`relative flex h-9 w-full cursor-pointer items-center justify-between rounded-lg border px-3 text-left text-xs font-medium transition-colors duration-150 ${
                      active
                        ? 'border-[#E4E7EC] bg-white text-[#111827] shadow-2xs'
                        : 'border-transparent text-[#4B5563] hover:bg-[#E4E7EC]/60 hover:text-[#111827]'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-r bg-[#0E74B0]"
                      />
                    )}
                    <span className="flex items-center gap-2">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-[#0E74B0]' : 'text-[#6B7280]'
                        }`}
                        strokeWidth={1.5}
                      />
                      <span>{item.label}</span>
                    </span>

                    {count !== null && (
                      <span className="font-mono text-[11px] font-normal text-[#6B7280] tabular-nums">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Quiet Footer Actions */}
      <div className="space-y-2 border-t border-[#E4E7EC] p-3">
        {sessionInfo?.adminName && (
          <div className="flex items-center gap-2 rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-xs">
            <User className="h-4 w-4 shrink-0 text-[#0E74B0]" strokeWidth={1.5} />
            <div className="min-w-0">
              <p className="text-[10px] font-medium text-[#6B7280]">Signed in as</p>
              <p className="truncate font-medium text-[#111827]">{sessionInfo.adminName}</p>
            </div>
          </div>
        )}

        <a
          href="/sell"
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-9 w-full items-center justify-between rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#4B5563] transition-colors duration-150 hover:text-[#111827]"
        >
          <span>Open sell page</span>
          <ExternalLink className="h-4 w-4 text-[#6B7280]" strokeWidth={1.5} />
        </a>

        <button
          type="button"
          onClick={handleLockConsole}
          className="flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] transition-colors duration-150 hover:border-[#B91C1C]/40 hover:text-[#B91C1C]"
        >
          <Lock className="h-4 w-4 text-[#6B7280]" strokeWidth={1.5} />
          <span>Lock console</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-[100svh] bg-[#F4F8FB] text-[#0D1E2C] lg:flex">
      {/* Desktop Fixed Sidebar (256px) */}
      <aside className="no-print hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-[100svh]">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setMobileNavOpen(false)}
            className="backdrop-fade fixed inset-0 bg-[#111317]/50 backdrop-blur-[1px]"
          />
          <aside className="fade-group relative z-10 h-full w-64 max-w-[85vw] shadow-ds-modal">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar (56px) */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[#E4E7EC] bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#111827] hover:bg-[#F4F6F8] lg:hidden"
            >
              <Menu className="h-4 w-4" strokeWidth={1.5} />
            </button>

            <h1 className="truncate font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#111827]">
              {currentNav.title}
            </h1>

            <span className="hidden font-mono text-xs font-normal text-[#6B7280] tabular-nums sm:inline">
              {submissions.length} order{submissions.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPrefillCustomer(null);
                setPrefillQuote(null);
                setManualOrderOpen(true);
              }}
              className="btn-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E74B0] px-3 text-xs font-medium text-white hover:bg-[#0B5E90]"
            >
              <Plus className="h-4 w-4" strokeWidth={1.5} />
              <span>Log order</span>
            </button>

            <button
              type="button"
              onClick={() => {
                refreshSubmissions();
                showToast('Synced latest submissions');
              }}
              aria-label="Refresh submissions"
              className="btn-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
            >
              <RefreshCw className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleLockConsole}
              aria-label="Lock console"
              className="btn-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] hover:border-[#B91C1C]/40 hover:text-[#B91C1C]"
            >
              <Lock className="h-4 w-4 text-[#4B5563]" strokeWidth={1.5} />
              <span className="hidden sm:inline">Lock</span>
            </button>
          </div>
        </header>

        {/* Active Tab Viewport */}
        <main id="main-content" className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">
          {activeTab === 'overview' && (
            <AdminOverviewTab
              submissions={submissions}
              customers={customers}
              quotes={quotes}
              onInspect={(rec) => setSelectedRefCode(rec.referenceCode)}
              onFilterByStatus={handleJumpToFilteredSubmissions}
              onOpenCustomers={() => setActiveTab('customers')}
              droppedActivityCount={droppedActivityCount}
              onOpenDroppedActivity={() => {
                setActivityFilterUserId(null);
                setActivityOutcomeFilter('dropped_off');
                setActiveTab('activity');
              }}
              onSeedDemo={handleSeedDemo}
              onOpenNewOrder={() => {
                setPrefillCustomer(null);
                setPrefillQuote(null);
                setManualOrderOpen(true);
              }}
            />
          )}

          {activeTab === 'submissions' && (
            <AdminSubmissionsTab
              submissions={submissions}
              quickFilter={quickFilter}
              onQuickFilterChange={setQuickFilter}
              customerFilterUserId={customerFilterUserId}
              customerFilterLabel={
                customerFilterUserId
                  ? customers.find((c) => c.userId === customerFilterUserId)?.displayName
                  : null
              }
              onClearCustomerFilter={() => setCustomerFilterUserId(null)}
              searchInputRef={submissionsSearchRef}
              onInspect={(rec) => setSelectedRefCode(rec.referenceCode)}
              onOpenNewOrder={() => {
                setPrefillCustomer(null);
                setPrefillQuote(null);
                setManualOrderOpen(true);
              }}
              onBulkStatusUpdate={handleBulkStatusUpdate}
              onBulkDelete={handleBulkDelete}
              onQuickStatusChange={handleQuickStatusChange}
              onExportCsv={handleExportCsv}
              onNotify={showToast}
            />
          )}

          {activeTab === 'activity' && (
            <AdminActivityTab
              sessions={activitySessions}
              nowMs={activityNowMs}
              outcomeFilter={activityOutcomeFilter}
              onOutcomeFilterChange={setActivityOutcomeFilter}
              customerFilterUserId={activityFilterUserId}
              customerFilterLabel={
                activityFilterUserId
                  ? customers.find((c) => c.userId === activityFilterUserId)?.displayName ??
                    activitySessions.find((s) => s.userId === activityFilterUserId)?.userName
                  : null
              }
              onClearCustomerFilter={() => setActivityFilterUserId(null)}
              searchInputRef={activitySearchRef}
              onInspectSession={(session) => setSelectedActivityId(session.id)}
              onUpdateTriage={handleSaveActivityTriage}
              onBulkUpdateTriage={handleBulkActivityTriage}
              onBulkDelete={handleBulkDeleteActivity}
              onClearAll={handleClearAllActivity}
              onSeedDemo={handleSeedDemoActivity}
              onExportSessionsCsv={handleExportActivitySessionsCsv}
              onExportEventsCsv={handleExportActivityEventsCsv}
            />
          )}

          {activeTab === 'pickups' && (
            <AdminPickupTab
              submissions={submissions}
              onInspect={(rec) => setSelectedRefCode(rec.referenceCode)}
              onAssignCourier={handleAssignCourier}
              onQuickStatusChange={handleQuickStatusChange}
            />
          )}

          {activeTab === 'customers' && (
            <AdminCustomersTab
              customers={customers}
              selectedUserId={selectedCustomerId}
              onSelectUserId={setSelectedCustomerId}
              searchInputRef={customersSearchRef}
              onInspectOrder={(rec) => setSelectedRefCode(rec.referenceCode)}
              onLogOrderForCustomer={(account) => {
                setPrefillQuote(null);
                setPrefillCustomer(account);
                setManualOrderOpen(true);
              }}
              onViewCustomerOrders={(userId) => {
                setCustomerFilterUserId(userId);
                setQuickFilter('all');
                setActiveTab('submissions');
              }}
              onViewCustomerActivity={(userId) => {
                setActivityFilterUserId(userId);
                setActivityOutcomeFilter('all');
                setActiveTab('activity');
              }}
              onToggleBlockCustomer={handleToggleBlockCustomer}
              onNotify={showToast}
            />
          )}

          {activeTab === 'finance' && (
            <AdminFinanceTab
              submissions={submissions}
              onInspectOrder={(rec) => setSelectedRefCode(rec.referenceCode)}
              onMarkPaid={handleMarkPaid}
              onNotify={showToast}
            />
          )}

          {activeTab === 'catalog' && (
            <AdminCatalogTab
              searchInputRef={catalogSearchRef}
              onCreateOrderFromQuote={(quote) => {
                setPrefillCustomer(null);
                setPrefillQuote(quote);
                setManualOrderOpen(true);
              }}
              onNotify={showToast}
            />
          )}

          {activeTab === 'faq' && <AdminFaqTab onNotify={showToast} />}

          {activeTab === 'logs' && (
            <AdminLogsTab
              logs={loginLogs}
              currentSessionId={sessionInfo?.sessionId ?? null}
              searchInputRef={logsSearchRef}
              onExportCsv={handleExportLoginLogsCsv}
              onClearLogs={handleClearLoginLogs}
            />
          )}

          {activeTab === 'settings' && (
            <AdminSettingsTab
              submissions={submissions}
              onLockNow={handleLockConsole}
              onExportCsv={() => handleExportCsv(submissions, 'all')}
              onExportJson={handleExportJson}
              onImportJson={handleImportJson}
              onSeedDemo={handleSeedDemo}
              onClearDemo={handleClearDemo}
              onNotify={showToast}
            />
          )}
        </main>
      </div>

      {/* Inspection Slide-Over Drawer */}
      <SubmissionDetailDrawer
        record={selectedRecord}
        allSubmissions={submissions}
        knownCouriers={knownCouriers}
        onClose={() => setSelectedRefCode(null)}
        onSave={handleSaveSubmission}
        onDelete={handleDeleteSubmission}
        onViewCustomer={(userId) => {
          setSelectedRefCode(null);
          setSelectedCustomerId(userId);
          setActiveTab('customers');
        }}
        onNotify={showToast}
      />

      {/* Seller Activity Detail Drawer */}
      <ActivityDetailDrawer
        session={selectedActivitySession}
        nowMs={activityNowMs}
        onClose={() => setSelectedActivityId(null)}
        onSaveTriage={handleSaveActivityTriage}
        onDelete={handleDeleteActivity}
        onViewCustomer={(userId) => {
          setSelectedActivityId(null);
          setSelectedCustomerId(userId);
          setActiveTab('customers');
        }}
        onInspectInquiry={(inquiryRef) => {
          const match = submissions.find((r) => r.referenceCode === inquiryRef);
          setSelectedActivityId(null);
          if (match) {
            setSelectedRefCode(match.referenceCode);
          } else {
            showToast(`Inquiry ${inquiryRef} not found in current orders`);
          }
        }}
        onNotify={showToast}
      />

      {/* Manual Order Entry Drawer */}
      <ManualOrderDrawer
        isOpen={manualOrderOpen}
        customers={customers}
        knownCouriers={knownCouriers}
        prefillCustomer={prefillCustomer}
        prefillQuote={prefillQuote}
        onClose={() => setManualOrderOpen(false)}
        onCreate={handleCreateManualOrder}
      />

      {/* Dismissible Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-lg border border-white/[0.12] bg-[#111317] px-4 py-2.5 text-xs font-medium text-[#F4F4F5] shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0E74B0]" strokeWidth={1.5} />
          <span>{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            aria-label="Dismiss notification"
            className="ml-1 cursor-pointer rounded-md p-0.5 text-[#9CA3AF] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      )}
    </div>
  );
};

export default AdminPage;
