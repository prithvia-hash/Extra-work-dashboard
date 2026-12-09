import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Clock,
  Download,
  FileDown,
  Layers,
  LayoutDashboard,
  Menu,
  Moon,
  RefreshCw,
  Share2,
  Sun,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  REFERENCE_DATE_LABEL,
  REFERENCE_DATE_STR,
  SUMMARY_UNITS_DEFAULT,
  WORK_CATEGORIES,
} from './data/referenceTargets';
import { generateReferenceDataset } from './data/trackerData';
import {
  clearCachedToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './services/googleAuth';
import {
  DEFAULT_SHEET_GID,
  DEFAULT_SPREADSHEET_ID,
  fetchSheetViaOAuth,
  fetchSheetViaServer,
} from './services/googleSheets';
import {
  DashboardTab,
  DrillDownFilter,
  DsDataRow,
  EvSummaryData,
  ProjectSummaryMeta,
  WorkCategory,
} from './types/dashboard';
import { getProjectSummaries } from './utils/aggregations';
import { exportDsRowsCsv, getTodayIsoDate } from './utils/csv';
import { formatCrores, formatInt, formatPct } from './utils/formatters';
import { exportCompleteDashboardPdf } from './utils/pdfExport';
import { DataSourceModal } from './components/DataSourceModal';
import { DrillDownModal } from './components/DrillDownModal';
import { FlatDetailTable } from './components/FlatDetailTable';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { ShareModal } from './components/ShareModal';
import { CategoriesView } from './views/CategoriesView';
import { CollectionsView } from './views/CollectionsView';
import { OverviewView } from './views/OverviewView';
import { ProjectsView } from './views/ProjectsView';

const NAV_TABS: Array<{ id: DashboardTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', icon: Building2 },
  { id: 'categories', label: 'Work categories', icon: Layers },
  { id: 'collections', label: 'Collections & ageing', icon: Clock },
];

type ThemeMode = 'light' | 'dark';
type SyncSource =
  | 'sample'
  | 'custom_csv'
  | 'live_public'
  | 'live_oauth'
  | 'cached_snapshot';

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  const saved = window.localStorage.getItem('ew_dashboard_theme');
  if (saved === 'dark' || saved === 'light') return saved;
  return 'dark';
}

function getInitialUrlParams(): {
  tab: DashboardTab;
  project: string;
  category: WorkCategory;
  sheetId: string;
  gid: string;
} {
  if (typeof window === 'undefined') {
    return {
      tab: 'overview',
      project: 'Gallaxy',
      category: 'EV Charger',
      sheetId: DEFAULT_SPREADSHEET_ID,
      gid: DEFAULT_SHEET_GID,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const tabParam = params.get('tab');
  const validTabs: DashboardTab[] = ['overview', 'projects', 'categories', 'collections'];
  const tab: DashboardTab = validTabs.includes(tabParam as DashboardTab)
    ? (tabParam as DashboardTab)
    : 'overview';

  const projectParam = params.get('project');
  const project =
    projectParam === 'ALL' ||
    (projectParam && SUMMARY_UNITS_DEFAULT.some((p) => p.project === projectParam))
      ? projectParam
      : 'ALL';

  const catParam = params.get('category');
  const category: WorkCategory =
    catParam && WORK_CATEGORIES.includes(catParam as WorkCategory)
      ? (catParam as WorkCategory)
      : 'EV Charger';

  const sheetIdParam = params.get('sheetId');
  const gidParam = params.get('gid');

  return {
    tab,
    project,
    category,
    sheetId: sheetIdParam && /^[a-zA-Z0-9_-]{10,120}$/.test(sheetIdParam)
      ? sheetIdParam
      : DEFAULT_SPREADSHEET_ID,
    gid: gidParam && /^[0-9]{1,20}$/.test(gidParam) ? gidParam : DEFAULT_SHEET_GID,
  };
}

function formatSyncTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function App() {
  const defaultRows = useMemo(() => generateReferenceDataset(), []);
  const [customRows, setCustomRows] = useState<DsDataRow[] | null>(null);
  const [customSummaryUnits, setCustomSummaryUnits] = useState<ProjectSummaryMeta[] | null>(null);
  const [customEvSummary, setCustomEvSummary] = useState<EvSummaryData | null>(null);
  const [customLabel, setCustomLabel] = useState<string>('');
  const [syncSource, setSyncSource] = useState<SyncSource>('sample');
  const [syncedAt, setSyncedAt] = useState<string>('');
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);

  const initialUrl = useMemo(() => getInitialUrlParams(), []);
  const [activeTab, setActiveTab] = useState<DashboardTab>(initialUrl.tab);
  const [selectedProject, setSelectedProject] = useState<string>(initialUrl.project);
  const [selectedCategory, setSelectedCategory] = useState<WorkCategory>(initialUrl.category);
  const [sheetId, setSheetId] = useState<string>(initialUrl.sheetId);
  const [sheetGid, setSheetGid] = useState<string>(initialUrl.gid);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState<boolean>(false);
  const [sheetRequiresAuth, setSheetRequiresAuth] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [authBannerDismissed, setAuthBannerDismissed] = useState<boolean>(false);

  const [drillDown, setDrillDown] = useState<DrillDownFilter | null>(null);
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const currentSheetUrl = useMemo(
    () => `https://docs.google.com/spreadsheets/d/${sheetId}/edit?gid=${sheetGid}#gid=${sheetGid}`,
    [sheetId, sheetGid]
  );

  const syncGoogleSheet = useCallback(
    async (targetId: string, targetGid: string, explicitToken?: string | null) => {
      setIsSyncing(true);
      setSyncError(null);
      setSheetId(targetId);
      setSheetGid(targetGid);

      try {
        const token = explicitToken !== undefined ? explicitToken : await getAccessToken();

        if (token) {
          try {
            const oauthRes = await fetchSheetViaOAuth(
              targetId,
              targetGid,
              token,
              authUser?.email
            );
            if (oauthRes.rows && oauthRes.rows.length > 0) {
              setCustomRows(oauthRes.rows);
              setCustomSummaryUnits(oauthRes.summaryUnits ?? null);
              setCustomEvSummary(oauthRes.evSummary ?? null);
              setCustomLabel(
                oauthRes.sheetTitle
                  ? `${oauthRes.spreadsheetTitle || 'Google Sheet'} · ${oauthRes.sheetTitle}`
                  : 'Google Sheet'
              );
              setSyncSource('live_oauth');
              setSyncedAt(oauthRes.syncedAt || new Date().toISOString());
              setNeedsAuth(false);
              setSheetRequiresAuth(false);
              setSelectedProject((prev) =>
                prev === 'ALL' || oauthRes.rows!.some((r) => r.project === prev)
                  ? prev
                  : oauthRes.rows![0]?.project || prev
              );
              return;
            }
          } catch (oauthErr) {
            const status = (oauthErr as { status?: number })?.status;
            if (status === 401) {
              clearCachedToken();
              setNeedsAuth(true);
            } else {
              throw oauthErr;
            }
          }
        }

        const serverRes = await fetchSheetViaServer(targetId, targetGid);
        if (
          (serverRes.source === 'live_public' || serverRes.source === 'cached_snapshot') &&
          serverRes.rows &&
          serverRes.rows.length > 0
        ) {
          setCustomRows(serverRes.rows);
          setCustomSummaryUnits(serverRes.summaryUnits ?? null);
          setCustomEvSummary(serverRes.evSummary ?? null);
          setCustomLabel(
            serverRes.sheetTitle
              ? `${serverRes.spreadsheetTitle || 'Google Sheet'} · ${serverRes.sheetTitle}`
              : 'Google Sheet'
          );
          setSyncSource(serverRes.source);
          setSyncedAt(serverRes.syncedAt || '');
          setSheetRequiresAuth(Boolean(serverRes.sheetRequiresAuth));
          setNeedsAuth(Boolean(serverRes.sheetRequiresAuth));
          setSelectedProject((prev) =>
            prev === 'ALL' || serverRes.rows!.some((r) => r.project === prev)
              ? prev
              : serverRes.rows![0]?.project || prev
          );
          return;
        }

        if (serverRes.source === 'auth_required') {
          setSheetRequiresAuth(true);
          setNeedsAuth(true);
        }
      } catch (err) {
        setSyncError(
          err instanceof Error ? err.message : 'Unable to sync data from Google Sheet.'
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [authUser?.email]
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (user) => {
        setAuthUser(user);
        setNeedsAuth(false);
      },
      () => {
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    void syncGoogleSheet(initialUrl.sheetId, initialUrl.gid);
    // Run once on initial mount to pull live sheet data or verified snapshot
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Periodic live refresh every 2 minutes when connected to Google Sheet
  useEffect(() => {
    if (syncSource !== 'live_public' && syncSource !== 'live_oauth') return;
    const timer = window.setInterval(() => {
      void syncGoogleSheet(sheetId, sheetGid);
    }, 120000);
    return () => window.clearInterval(timer);
  }, [syncSource, sheetId, sheetGid, syncGoogleSheet]);

  const handleGoogleSignIn = async () => {
    setSyncError(null);
    setIsSyncing(true);
    try {
      const result = await googleSignIn();
      if (result) {
        setAuthUser(result.user);
        setNeedsAuth(false);
        setAuthBannerDismissed(false);
        await syncGoogleSheet(sheetId, sheetGid, result.accessToken);
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.');
      setIsSyncing(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await logout();
    setAuthUser(null);
    setNeedsAuth(true);
  };

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('ew_dashboard_theme', theme);
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('tab', activeTab);
    if (activeTab === 'projects') {
      url.searchParams.set('project', selectedProject);
      url.searchParams.delete('category');
    } else if (activeTab === 'categories') {
      url.searchParams.set('category', selectedCategory);
      url.searchParams.delete('project');
    } else {
      url.searchParams.delete('project');
      url.searchParams.delete('category');
    }
    if (sheetId !== DEFAULT_SPREADSHEET_ID || sheetGid !== DEFAULT_SHEET_GID) {
      url.searchParams.set('sheetId', sheetId);
      url.searchParams.set('gid', sheetGid);
    } else {
      url.searchParams.delete('sheetId');
      url.searchParams.delete('gid');
    }
    window.history.replaceState({}, '', url.toString());
  }, [activeTab, selectedProject, selectedCategory, sheetId, sheetGid]);

  const rows = customRows ?? defaultRows;
  const isCustomData = customRows !== null;
  const activeReferenceDateStr = useMemo(
    () => (isCustomData ? getTodayIsoDate() : REFERENCE_DATE_STR),
    [isCustomData]
  );

  const summaryUnits: ProjectSummaryMeta[] = useMemo(() => {
    if (!isCustomData) return SUMMARY_UNITS_DEFAULT;
    if (customSummaryUnits && customSummaryUnits.length > 0) {
      return customSummaryUnits;
    }
    const defaultMap = new Map(SUMMARY_UNITS_DEFAULT.map((s) => [s.project, s.overallUnits]));
    const projects = Array.from(new Set(rows.map((r) => r.project)));
    return projects.map((p) => ({
      project: p,
      overallUnits:
        defaultMap.get(p) || new Set(rows.filter((r) => r.project === p).map((r) => r.unit)).size,
    }));
  }, [isCustomData, customSummaryUnits, rows]);

  const orgInsights = useMemo(() => {
    const projectSummaries = getProjectSummaries(rows, summaryUnits);
    const totalFlats = projectSummaries.reduce((s, p) => s + p.flats, 0);
    const totalEst = projectSummaries.reduce((s, p) => s + p.estimate, 0);
    const totalPaid = projectSummaries.reduce((s, p) => s + p.paid, 0);
    const totalBal = projectSummaries.reduce((s, p) => s + p.balance, 0);
    const topBalProject = [...projectSummaries].sort((a, b) => b.balance - a.balance)[0];
    return {
      totalFlats,
      totalEst,
      totalPaid,
      totalBal,
      collectedRatio: totalEst > 0 ? totalPaid / totalEst : 0,
      topBalProject,
    };
  }, [rows, summaryUnits]);

  const breadcrumbLeft =
    activeTab === 'overview'
      ? 'Overview · Organization summary — all projects'
      : activeTab === 'projects'
        ? selectedProject === 'ALL'
          ? 'Project view · All projects (Phase & block analysis)'
          : `Project view · ${selectedProject}`
        : activeTab === 'categories'
          ? `Category view · ${selectedCategory}`
          : 'Collections & ageing · Follow-up and receivables';

  const syncStatusLabel = useMemo(() => {
    const timeLabel = formatSyncTime(syncedAt);
    if (syncSource === 'live_oauth') {
      return `Live Google Sheet${timeLabel ? ` · synced ${timeLabel}` : ''}`;
    }
    if (syncSource === 'live_public') {
      return `Live Google Sheet${timeLabel ? ` · synced ${timeLabel}` : ''}`;
    }
    if (syncSource === 'cached_snapshot') {
      return `Synced Google Sheet snapshot${timeLabel ? ` · ${timeLabel}` : ''}`;
    }
    if (syncSource === 'custom_csv') {
      return `Uploaded CSV: ${customLabel}`;
    }
    return `Sample data in the tracker's format · ${REFERENCE_DATE_LABEL}`;
  }, [syncSource, syncedAt, customLabel]);

  const handleSelectTab = (tab: DashboardTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectProjectFromSidebarOrOverview = (project: string) => {
    setSelectedProject(project);
    setActiveTab('projects');
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCategoryFromSidebarOrOverview = (cat: WorkCategory) => {
    setSelectedCategory(cat);
    setActiveTab('categories');
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDownloadCompletePdf = () => {
    setExportingPdf(true);
    setTimeout(() => {
      try {
        exportCompleteDashboardPdf(rows, summaryUnits, isCustomData, customEvSummary);
      } finally {
        setExportingPdf(false);
      }
    }, 30);
  };

  const activeLedgerRows = useMemo(() => {
    if (activeTab === 'projects' && selectedProject !== 'ALL') {
      return rows.filter((r) => r.project === selectedProject);
    }
    if (activeTab === 'categories') {
      return rows.filter((r) => r.category === selectedCategory);
    }
    return rows;
  }, [rows, activeTab, selectedProject, selectedCategory]);

  const shareStats = useMemo(() => {
    const scopeLabel =
      activeTab === 'overview'
        ? 'Organization overview'
        : activeTab === 'projects'
          ? selectedProject === 'ALL'
            ? 'All projects (Phase & block)'
            : `Project: ${selectedProject}`
          : activeTab === 'categories'
            ? `Category: ${selectedCategory}`
            : 'Collections & ageing';

    const flatsCount = new Set(activeLedgerRows.map((r) => r.unit)).size;
    const estimate = activeLedgerRows.reduce((s, r) => s + r.estimate, 0);
    const paid = activeLedgerRows.reduce((s, r) => s + r.paid, 0);
    const balance = activeLedgerRows.reduce((s, r) => s + r.balance, 0);

    return {
      scopeLabel,
      totalFlats: flatsCount,
      estimate,
      paid,
      balance,
    };
  }, [activeTab, selectedProject, selectedCategory, activeLedgerRows]);

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Sidebar Header */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => handleSelectTab('overview')}
          className="text-left cursor-pointer"
        >
          <div className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-snug">
            Extra Work &amp; Customization
          </div>
          <div className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
            Tracker · Since April 2024
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Page Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <div className="px-2.5 mb-2 text-[11px] font-semibold tracking-wide text-slate-400 dark:text-slate-500">
            Dashboard pages
          </div>
          <nav className="space-y-1" aria-label="Dashboard pages">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectTab(tab.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] font-medium transition-colors text-left cursor-pointer ${
                    active
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Quick Project Selector in Left Sidebar */}
        <div>
          <div className="px-2.5 mb-2 text-[11px] font-semibold tracking-wide text-slate-400 dark:text-slate-500">
            Projects ({summaryUnits.length})
          </div>
          <div className="space-y-0.5">
            {summaryUnits.map((p) => {
              const isSelected = activeTab === 'projects' && selectedProject === p.project;
              return (
                <button
                  key={p.project}
                  type="button"
                  onClick={() => handleSelectProjectFromSidebarOrOverview(p.project)}
                  className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[12.5px] transition-colors text-left cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-[#248A5A] dark:text-emerald-400 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="truncate">{p.project}</span>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                    {formatInt(p.overallUnits)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Category Selector in Left Sidebar */}
        <div>
          <div className="px-2.5 mb-2 text-[11px] font-semibold tracking-wide text-slate-400 dark:text-slate-500">
            Work categories ({WORK_CATEGORIES.length})
          </div>
          <div className="space-y-0.5">
            {WORK_CATEGORIES.map((cat) => {
              const isSelected = activeTab === 'categories' && selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleSelectCategoryFromSidebarOrOverview(cat)}
                  className={`w-full flex items-center px-3 py-1.5 rounded-lg text-[12.5px] transition-colors text-left cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-[#248A5A] dark:text-emerald-400 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="truncate">{cat}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Sidebar Footer Controls */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
        {/* Light / Dark Mode Switcher */}
        <div
          className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg"
          role="group"
          aria-label="Color theme"
        >
          <button
            type="button"
            onClick={() => setTheme('light')}
            aria-pressed={theme === 'light'}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              theme === 'light'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            Light
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            aria-pressed={theme === 'dark'}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              theme === 'dark'
                ? 'bg-slate-900 text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            Dark
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full bg-[#F4F6F9] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex transition-colors duration-150">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen print:hidden">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-950/55 dark:bg-black/70 flex print:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="w-[270px] max-w-[85vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Full-Width Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30">
          <div className="w-full px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <span className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                {breadcrumbLeft}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void syncGoogleSheet(sheetId, sheetGid)}
                disabled={isSyncing}
                title="Refresh data from linked Google Sheet"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Syncing...' : 'Sync Sheet'}
              </button>

              <button
                type="button"
                onClick={handleDownloadCompletePdf}
                disabled={exportingPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-medium text-white dark:text-slate-900 bg-[#248A5A] dark:bg-emerald-400 hover:bg-[#1e744b] dark:hover:bg-emerald-300 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                {exportingPdf ? 'Generating PDF...' : 'Download PDF'}
              </button>

              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </button>

              <button
                type="button"
                onClick={() => exportDsRowsCsv('extra_work_ds_data.csv', activeLedgerRows)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
          </div>
        </header>

        {/* Main Content Area — Full Screen Width */}
        <main id="top" className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Google Sheet Sign-In Banner when sheet is private and not yet synced */}
          {sheetRequiresAuth && needsAuth && !authBannerDismissed && syncSource === 'sample' && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 print:hidden">
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100">
                  Connect your Google Sheet to load live figures
                </div>
                <p className="text-[12.5px] text-slate-600 dark:text-slate-400 mt-0.5">
                  This Google Sheet is private. Sign in with Google to sync directly and update the shared snapshot, or set the Sheet sharing to &ldquo;Anyone with the link: Viewer&rdquo; for automatic incognito updates.
                </p>
                {syncError && (
                  <p className="text-[12px] text-red-600 dark:text-red-400 mt-1">{syncError}</p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <GoogleSignInButton onClick={handleGoogleSignIn} disabled={isSyncing} />
                <button
                  type="button"
                  onClick={() => setAuthBannerDismissed(true)}
                  aria-label="Dismiss Google Sheet prompt"
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </section>
          )}

          {/* Editorial Report Header */}
          <section className="space-y-2">
            <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3">
              <div>
                <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                  Extra Work &amp; Customization Dashboard
                </h1>
                <p className="mt-1 text-[14px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  <strong className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatCrores(orgInsights.totalBal)}
                  </strong>{' '}
                  is still to be received on extra work across{' '}
                  <strong className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatInt(orgInsights.totalFlats)}
                  </strong>{' '}
                  units, with{' '}
                  <strong className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatPct(orgInsights.collectedRatio)}
                  </strong>{' '}
                  of the estimated value received so far.
                  {orgInsights.topBalProject && (
                    <>
                      {' '}
                      <strong className="font-semibold text-slate-900 dark:text-slate-100">
                        {orgInsights.topBalProject.project}
                      </strong>{' '}
                      carries the largest balance at{' '}
                      <strong className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatCrores(orgInsights.topBalProject.balance)}
                      </strong>
                      .
                    </>
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setDataModalOpen(true)}
                className="text-left xl:text-right text-[12px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 tabular-nums shrink-0 cursor-pointer"
              >
                {syncStatusLabel}
              </button>
            </div>

            <div className="pt-2 border-b border-slate-200 dark:border-slate-800" />
          </section>

          {/* Active Page Content */}
          {activeTab === 'overview' && (
            <OverviewView
              rows={rows}
              summaryUnits={summaryUnits}
              onDrillDown={setDrillDown}
              onSelectProject={handleSelectProjectFromSidebarOrOverview}
              onSelectCategory={handleSelectCategoryFromSidebarOrOverview}
            />
          )}

          {activeTab === 'projects' && (
            <ProjectsView
              rows={rows}
              summaryUnits={summaryUnits}
              selectedProject={
                selectedProject === 'ALL' ||
                summaryUnits.some((s) => s.project === selectedProject)
                  ? selectedProject
                  : 'ALL'
              }
              onSelectProject={setSelectedProject}
              onDrillDown={setDrillDown}
            />
          )}

          {activeTab === 'categories' && (
            <CategoriesView
              rows={rows}
              summaryUnits={summaryUnits}
              evSummary={customEvSummary}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              onDrillDown={setDrillDown}
            />
          )}

          {activeTab === 'collections' && (
            <CollectionsView
              rows={rows}
              isCustomData={isCustomData}
              onDrillDown={setDrillDown}
            />
          )}

          {/* Foot-of-page Unit-Level Detail Table */}
          <section className="pt-2">
            <FlatDetailTable
              rows={activeLedgerRows}
              title={
                activeTab === 'projects' && selectedProject !== 'ALL'
                  ? `${selectedProject} — Unit-level detail`
                  : activeTab === 'categories'
                    ? `${selectedCategory} — Unit-level detail`
                    : 'Unit-level detail'
              }
            />
          </section>
        </main>
      </div>

      {/* Interactive Flat Drill-Down Modal */}
      <DrillDownModal
        filter={drillDown}
        allRows={rows}
        referenceDateStr={activeReferenceDateStr}
        onClose={() => setDrillDown(null)}
        onJumpToProject={handleSelectProjectFromSidebarOrOverview}
        onJumpToCategory={handleSelectCategoryFromSidebarOrOverview}
      />

      {/* Data Source / Google Sheet & CSV Import Modal */}
      <DataSourceModal
        open={dataModalOpen}
        isCustomData={isCustomData}
        sheetUrl={currentSheetUrl}
        syncStatusLabel={syncStatusLabel}
        syncError={syncError}
        isSyncing={isSyncing}
        needsAuth={needsAuth}
        isSignedIn={Boolean(authUser)}
        userEmail={authUser?.email || null}
        onClose={() => setDataModalOpen(false)}
        onSyncGoogleSheet={async (id, gid) => {
          await syncGoogleSheet(id, gid);
        }}
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleSignOut={handleGoogleSignOut}
        onLoadCsvRows={(parsed, filename, parsedSummaryUnits) => {
          setCustomRows(parsed);
          setCustomSummaryUnits(parsedSummaryUnits ?? null);
          setCustomEvSummary(null);
          setCustomLabel(filename);
          setSyncSource('custom_csv');
          setSyncedAt(new Date().toISOString());
          const firstProj = parsed[0]?.project;
          if (firstProj) setSelectedProject(firstProj);
        }}
        onResetDefault={() => {
          setCustomRows(null);
          setCustomSummaryUnits(null);
          setCustomEvSummary(null);
          setCustomLabel('');
          setSyncSource('sample');
          setSyncedAt('');
          setSelectedProject('ALL');
        }}
      />

      {/* Share Modal */}
      <ShareModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        activeTab={activeTab}
        selectedProject={selectedProject}
        selectedCategory={selectedCategory}
        spreadsheetId={sheetId}
        gid={sheetGid}
        sheetRequiresAuth={sheetRequiresAuth}
        onDownloadCompletePdf={handleDownloadCompletePdf}
        stats={shareStats}
      />
    </div>
  );
}
