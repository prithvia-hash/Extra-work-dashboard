import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileDown, Info, Link2, Mail, Printer, Share2, X } from 'lucide-react';
import { DEFAULT_SHEET_GID, DEFAULT_SPREADSHEET_ID } from '../services/googleSheets';
import { DashboardTab, WorkCategory } from '../types/dashboard';
import { formatIndianAmount, formatInt, formatPct } from '../utils/formatters';

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  activeTab: DashboardTab;
  selectedProject: string;
  selectedCategory: WorkCategory;
  spreadsheetId?: string;
  gid?: string;
  sheetRequiresAuth?: boolean;
  onDownloadCompletePdf: () => void;
  stats: {
    scopeLabel: string;
    totalFlats: number;
    estimate: number;
    paid: number;
    balance: number;
  };
}

function toShareableOrigin(origin: string, hostname: string): {
  urlOrigin: string;
  wasDevUrl: boolean;
} {
  if (hostname.startsWith('ais-dev-')) {
    const sharedHost = hostname.replace(/^ais-dev-/, 'ais-pre-');
    return {
      urlOrigin: origin.replace(hostname, sharedHost),
      wasDevUrl: true,
    };
  }
  return { urlOrigin: origin, wasDevUrl: false };
}

export const ShareModal: React.FC<ShareModalProps> = ({
  open,
  onClose,
  activeTab,
  selectedProject,
  selectedCategory,
  spreadsheetId = DEFAULT_SPREADSHEET_ID,
  gid = DEFAULT_SHEET_GID,
  sheetRequiresAuth = false,
  onDownloadCompletePdf,
  stats,
}) => {
  const [includeCurrentView, setIncludeCurrentView] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const { shareUrl, wasDevUrl } = useMemo(() => {
    if (typeof window === 'undefined') return { shareUrl: '', wasDevUrl: false };
    const current = new URL(window.location.href);
    const { urlOrigin, wasDevUrl: isDev } = toShareableOrigin(current.origin, current.hostname);
    const target = new URL(current.pathname, urlOrigin);

    if (includeCurrentView) {
      target.searchParams.set('tab', activeTab);
      if (activeTab === 'projects') {
        target.searchParams.set('project', selectedProject);
      } else if (activeTab === 'categories') {
        target.searchParams.set('category', selectedCategory);
      }
    }

    if (spreadsheetId && (spreadsheetId !== DEFAULT_SPREADSHEET_ID || gid !== DEFAULT_SHEET_GID)) {
      target.searchParams.set('sheetId', spreadsheetId);
      target.searchParams.set('gid', gid);
    }

    return { shareUrl: target.toString(), wasDevUrl: isDev };
  }, [includeCurrentView, activeTab, selectedProject, selectedCategory, spreadsheetId, gid]);

  const collectedPct = stats.estimate > 0 ? stats.paid / stats.estimate : 0;

  const summaryText = useMemo(() => {
    return [
      `Extra Work & Customization Dashboard — ${stats.scopeLabel}`,
      `Units with extra work: ${formatInt(stats.totalFlats)}`,
      `Estimated value: ${formatIndianAmount(stats.estimate)}`,
      `Amount received: ${formatIndianAmount(stats.paid)} (${formatPct(collectedPct)} received)`,
      `Balance outstanding: ${formatIndianAmount(stats.balance)}`,
      `View link: ${shareUrl}`,
    ].join('\n');
  }, [stats, collectedPct, shareUrl]);

  if (!open) return null;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      setCopiedSummary(false);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `Extra Work Dashboard — ${stats.scopeLabel}`,
          text: summaryText,
          url: shareUrl,
        });
      } catch {
        // User cancelled native share sheet
      }
    }
  };

  const mailtoHref = `mailto:?subject=${encodeURIComponent(
    `Extra Work & Customization Dashboard — ${stats.scopeLabel}`
  )}&body=${encodeURIComponent(summaryText)}`;

  const supportsNativeShare = typeof navigator !== 'undefined' && Boolean(navigator.share);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/70 flex items-center justify-center p-4 print:hidden"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl w-full max-w-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3
              id="share-modal-title"
              className="text-[16px] font-semibold text-slate-900 dark:text-slate-100"
            >
              Share &amp; export dashboard
            </h3>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
              Share a direct link, copy a summary, or download the complete multi-page PDF.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Link scope toggle */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-200">
                Shared report link
              </span>
              <label className="inline-flex items-center gap-2 text-[12px] text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeCurrentView}
                  onChange={(e) => setIncludeCurrentView(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-emerald-600 focus:ring-emerald-600/40"
                />
                Open directly on {stats.scopeLabel}
              </label>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg min-w-0">
                <Link2 className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  aria-label="Shareable dashboard URL"
                  onFocus={(e) => e.target.select()}
                  className="w-full bg-transparent text-[12.5px] font-mono text-slate-700 dark:text-slate-300 focus:outline-none truncate"
                />
              </div>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedLink ? 'Copied' : 'Copy link'}
              </button>
            </div>

            {(wasDevUrl || sheetRequiresAuth) && (
              <div className="flex items-start gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                <Info className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                <span>
                  {wasDevUrl
                    ? 'Uses the Shared App URL (instead of the private preview URL). To open in incognito without signing in, enable public/link access in the app Share menu. '
                    : ''}
                  {sheetRequiresAuth
                    ? 'Your Google Sheet is currently private—for live auto-updates in incognito without signing in, set the Sheet sharing to "Anyone with the link: Viewer", or sync once while signed in to update the shared snapshot.'
                    : ''}
                </span>
              </div>
            )}
          </div>

          {/* Stakeholder summary snippet */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-200">
                Stakeholder summary
              </span>
              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer"
              >
                {copiedSummary ? (
                  <Check className="w-3.5 h-3.5 text-[#248A5A] dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedSummary ? 'Copied text' : 'Copy summary'}
              </button>
            </div>
            <pre className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-[12px] text-slate-700 dark:text-slate-300 font-sans whitespace-pre-wrap leading-relaxed tabular-nums">
              {summaryText}
            </pre>
          </div>

          {/* Quick share actions */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                onDownloadCompletePdf();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-medium text-white dark:text-slate-900 bg-[#248A5A] dark:bg-emerald-400 hover:bg-[#1e744b] dark:hover:bg-emerald-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              Download Complete PDF
            </button>

            <a
              href={mailtoHref}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5" />
              Email summary
            </a>

            <button
              type="button"
              onClick={() => {
                onClose();
                setTimeout(() => window.print(), 120);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print view
            </button>

            {supportsNativeShare && (
              <button
                type="button"
                onClick={handleNativeShare}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share via device
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
