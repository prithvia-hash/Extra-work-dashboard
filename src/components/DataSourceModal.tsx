import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  LogOut,
  RefreshCw,
  RotateCcw,
  Sheet,
  Upload,
  X,
} from 'lucide-react';
import { DEFAULT_SHEET_URL, parseGoogleSheetUrl } from '../services/googleSheets';
import { DsDataRow, ProjectSummaryMeta } from '../types/dashboard';
import { getTodayIsoDate, parseGoogleSheetCsv } from '../utils/csv';
import { GoogleSignInButton } from './GoogleSignInButton';

const DS_DATA_FORMULA = `=LET(
  prep, LAMBDA(rng, fc, nm, LET(
    f, FILTER(rng, ISNUMBER(CHOOSECOLS(rng,1)), CHOOSECOLS(rng,fc)<>""),
    n, ROWS(f),
    HSTACK(f, IF(SEQUENCE(n),0), IF(SEQUENCE(n),""), IF(SEQUENCE(n),nm)))),
  a, LAMBDA(s, nm, CHOOSECOLS(prep(s,3,nm),
    -1,2,3,4,5,6,7,8,9,11,12,13,14,15,23,24,25,26,27)),
  d, LAMBDA(s, nm, CHOOSECOLS(prep(s,3,nm),
    -1,2,3,4,-3,-3,-3,-3,8,-3,-3,-3,-3,9,11,12,13,14,15)),
  w0, VSTACK(
    a('Sky Park'!A3:AC, "Sky Park"),
    a(Glory!A3:AC, "Glory"),
    CHOOSECOLS(prep(Gallaxy!A3:AE,4,"Gallaxy"),
      -1,3,4,5,7,8,9,10,11,13,14,15,16,17,25,26,27,28,29),
    CHOOSECOLS(prep(Prithvi!A3:AD,4,"Prithvi"),
      -1,3,4,5,6,7,8,9,10,12,13,14,15,16,24,25,26,-2,28),
    d(Brilliance!A2:P, "Brilliance"),
    d(Heights!A2:P, "Heights"),
    d(Delight!A2:P, "Delight"),
    CHOOSECOLS(prep('Grand & Signet '!A2:Q,4,""),
      2,3,4,5,-3,-3,-3,-3,9,-3,-3,-3,-3,10,12,13,14,15,16)),
  w, FILTER(w0, NOT(ISERROR(CHOOSECOLS(w0,1)))),
  cat, LAMBDA(lbl, e, p, LET(
    r, HSTACK(CHOOSECOLS(w,1,2,3,4), IF(SEQUENCE(ROWS(w)),lbl),
      CHOOSECOLS(w,e), CHOOSECOLS(w,p), CHOOSECOLS(w,15,16,17,18,19)),
    FILTER(r, ISNUMBER(CHOOSECOLS(r,6)), CHOOSECOLS(r,6)>0))),
  out, VSTACK(
    {"Project","Block","Flat","Customer","Category","Estimate","Paid",
      "Payment_Status","Sent_Date","Received_Date","Flat_Status","Payment_Mode"},
    cat("EV Charger",5,10), cat("Shower Glass",6,11), cat("Utility Grills",7,12),
    cat("Utility Window Mesh",8,13), cat("Modification / Other Works",9,14)),
  FILTER(out, NOT(ISERROR(CHOOSECOLS(out,1)))))`;

interface DataSourceModalProps {
  open: boolean;
  isCustomData: boolean;
  sheetUrl: string;
  syncStatusLabel: string;
  syncError: string | null;
  isSyncing: boolean;
  needsAuth: boolean;
  isSignedIn: boolean;
  userEmail: string | null;
  onClose: () => void;
  onSyncGoogleSheet: (spreadsheetId: string, gid: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onLoadCsvRows: (rows: DsDataRow[], filename: string, summaryUnits?: ProjectSummaryMeta[]) => void;
  onResetDefault: () => void;
}

export const DataSourceModal: React.FC<DataSourceModalProps> = ({
  open,
  isCustomData,
  sheetUrl,
  syncStatusLabel,
  syncError,
  isSyncing,
  needsAuth,
  isSignedIn,
  userEmail,
  onClose,
  onSyncGoogleSheet,
  onGoogleSignIn,
  onGoogleSignOut,
  onLoadCsvRows,
  onResetDefault,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [urlInput, setUrlInput] = useState(sheetUrl || DEFAULT_SHEET_URL);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setUrlInput(sheetUrl || DEFAULT_SHEET_URL);
      setLocalError(null);
    }
  }, [open, sheetUrl]);

  if (!open) return null;

  const handleSyncClick = async () => {
    setLocalError(null);
    const parsed = parseGoogleSheetUrl(urlInput);
    if (!parsed) {
      setLocalError('Please enter a valid Google Sheets URL or Spreadsheet ID.');
      return;
    }
    await onSyncGoogleSheet(parsed.spreadsheetId, parsed.gid);
  };

  const handleFile = async (file: File) => {
    setLocalError(null);
    try {
      const text = await file.text();
      const parsed = parseGoogleSheetCsv(text, getTodayIsoDate());
      onLoadCsvRows(parsed.rows, file.name, parsed.summaryUnits);
      onClose();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to parse CSV file.');
    }
  };

  const copyFormula = async () => {
    try {
      await navigator.clipboard.writeText(DS_DATA_FORMULA);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const displayError = localError || syncError;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/70 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="datasource-title"
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3
              id="datasource-title"
              className="text-[16px] font-semibold text-slate-900 dark:text-slate-100"
            >
              Google Sheet &amp; Tracker Data Source (DS_Data)
            </h3>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
              Sync live from your linked Google Sheet or upload a CSV export.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Live Google Sheet Sync */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-slate-50/70 dark:bg-slate-800/30 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sheet className="w-4 h-4 text-[#248A5A] dark:text-emerald-400" />
                <span className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100">
                  Connected Google Sheet
                </span>
              </div>
              <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
                {syncStatusLabel}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                aria-label="Google Sheet URL"
                className="flex-1 px-3 py-2 text-[12.5px] font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
              />
              <button
                type="button"
                onClick={handleSyncClick}
                disabled={isSyncing}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-[12.5px] font-medium text-white dark:text-slate-900 bg-[#248A5A] dark:bg-emerald-400 hover:bg-[#1e744b] dark:hover:bg-emerald-300 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Syncing...' : 'Sync now'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2.5">
                {(!isSignedIn || needsAuth) && (
                  <GoogleSignInButton
                    onClick={onGoogleSignIn}
                    disabled={isSyncing}
                    label={isSignedIn ? 'Reconnect Google Sheets' : 'Sign in with Google'}
                  />
                )}
                {isSignedIn && !needsAuth && (
                  <div className="flex items-center gap-2 text-[12px] text-slate-600 dark:text-slate-300">
                    <span>
                      Signed in as <strong className="font-medium">{userEmail || 'Google user'}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={onGoogleSignOut}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11.5px] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
                    >
                      <LogOut className="w-3 h-3" />
                      Sign out
                    </button>
                  </div>
                )}
              </div>

              <a
                href={urlInput || DEFAULT_SHEET_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[12px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              >
                Open sheet
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Sign in with Google to sync private spreadsheets directly and update the shared snapshot. To allow live updates in incognito without signing in, set the Google Sheet sharing to &ldquo;Anyone with the link: Viewer&rdquo;.
            </p>
          </div>

          {displayError && (
            <div className="text-[12.5px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg px-3.5 py-2.5">
              {displayError}
            </div>
          )}

          {/* Upload CSV */}
          <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-5 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100">
                Or upload a DS_Data CSV file
              </div>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">
                Columns: Project, Block, Flat, Customer, Category, Estimate, Paid, Payment_Status, Sent_Date, Received_Date, Flat_Status, Payment_Mode
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload CSV
              </button>
              {isCustomData && (
                <button
                  type="button"
                  onClick={() => {
                    onResetDefault();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset sample
                </button>
              )}
            </div>
          </div>

          {/* Setup Guide Formula */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-200">
                Google Sheet DS_Data formula (cell A1)
              </span>
              <button
                type="button"
                onClick={copyFormula}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-[#248A5A] dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copied ? 'Copied' : 'Copy formula'}
              </button>
            </div>
            <pre className="bg-slate-900 dark:bg-slate-950 border border-slate-800 text-slate-100 text-[11.5px] font-mono p-3.5 rounded-lg overflow-x-auto leading-relaxed max-h-56">
              {DS_DATA_FORMULA}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
