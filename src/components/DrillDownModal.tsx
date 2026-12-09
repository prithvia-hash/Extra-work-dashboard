import React, { useEffect, useMemo, useState } from 'react';
import { Download, Search, X } from 'lucide-react';
import { DrillDownFilter, DsDataRow } from '../types/dashboard';
import { computeFlatAggregates, filterRows, getAgeGroup4Label } from '../utils/aggregations';
import { exportDsRowsCsv, exportFlatAggregatesCsv } from '../utils/csv';
import { formatDateShort, formatInr, formatInt, formatLakhs } from '../utils/formatters';

interface DrillDownModalProps {
  filter: DrillDownFilter | null;
  allRows: DsDataRow[];
  referenceDateStr?: string;
  onClose: () => void;
  onJumpToProject?: (project: string) => void;
  onJumpToCategory?: (category: DsDataRow['category']) => void;
}

export const DrillDownModal: React.FC<DrillDownModalProps> = ({
  filter,
  allRows,
  referenceDateStr,
  onClose,
  onJumpToProject,
  onJumpToCategory,
}) => {
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<'flats' | 'lines'>('flats');
  const [sortBy, setSortBy] = useState<'balance' | 'estimate' | 'paid' | 'days'>('balance');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  useEffect(() => {
    if (!filter) return;
    setSearch('');
    setMode(filter.unit ? 'lines' : 'flats');
    setSortBy('balance');
    setSortDir('desc');
  }, [filter]);

  useEffect(() => {
    if (!filter) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filter, onClose]);

  const matchingRows = useMemo(() => {
    if (!filter) return [];
    const base = filterRows(allRows, filter, referenceDateStr);
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (r) =>
        r.unit.toLowerCase().includes(q) ||
        r.customer.toLowerCase().includes(q) ||
        r.project.toLowerCase().includes(q) ||
        r.phase.toLowerCase().includes(q) ||
        r.block.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.paymentStatus.toLowerCase().includes(q)
    );
  }, [filter, allRows, search, referenceDateStr]);

  const flatRows = useMemo(() => {
    const agg = computeFlatAggregates(matchingRows);
    return agg.sort((a, b) => {
      const av =
        sortBy === 'balance'
          ? a.balance
          : sortBy === 'estimate'
            ? a.estimate
            : sortBy === 'paid'
              ? a.paid
              : a.daysSinceSent;
      const bv =
        sortBy === 'balance'
          ? b.balance
          : sortBy === 'estimate'
            ? b.estimate
            : sortBy === 'paid'
              ? b.paid
              : b.daysSinceSent;
      return sortDir === 'desc' ? bv - av : av - bv;
    });
  }, [matchingRows, sortBy, sortDir]);

  const sortedLineRows = useMemo(() => {
    return [...matchingRows].sort((a, b) => {
      const av =
        sortBy === 'balance'
          ? a.balance
          : sortBy === 'estimate'
            ? a.estimate
            : sortBy === 'paid'
              ? a.paid
              : a.daysSinceSent;
      const bv =
        sortBy === 'balance'
          ? b.balance
          : sortBy === 'estimate'
            ? b.estimate
            : sortBy === 'paid'
              ? b.paid
              : b.daysSinceSent;
      return sortDir === 'desc' ? bv - av : av - bv;
    });
  }, [matchingRows, sortBy, sortDir]);

  if (!filter) return null;

  const totalEst = matchingRows.reduce((s, r) => s + r.estimate, 0);
  const totalPaid = matchingRows.reduce((s, r) => s + r.paid, 0);
  const totalBal = matchingRows.reduce((s, r) => s + r.balance, 0);
  const unitCount = flatRows.length;
  const avgEst = unitCount > 0 ? totalEst / unitCount : 0;
  const avgPaid = unitCount > 0 ? totalPaid / unitCount : 0;
  const avgBal = unitCount > 0 ? totalBal / unitCount : 0;

  const toggleSort = (col: 'balance' | 'estimate' | 'paid' | 'days') => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const handleExport = () => {
    const safeName = filter.title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    if (mode === 'flats') {
      exportFlatAggregatesCsv(`${safeName || 'units'}_summary.csv`, flatRows);
    } else {
      exportDsRowsCsv(`${safeName || 'ds_data'}_lines.csv`, sortedLineRows);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/70 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="drilldown-title"
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl w-full max-w-6xl max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div>
            <h3 id="drilldown-title" className="text-[17px] font-semibold text-slate-900 dark:text-slate-100">
              {filter.title}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-slate-500 dark:text-slate-400 tabular-nums">
              {filter.subtitle && (
                <>
                  <span>{filter.subtitle}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>{formatInt(unitCount)} units</span>
              <span aria-hidden="true">·</span>
              <span>Est {formatLakhs(totalEst)}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#248A5A] dark:text-emerald-400 font-medium">
                Received {formatLakhs(totalPaid)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#D98A22] dark:text-amber-400 font-medium">
                Bal {formatLakhs(totalBal)}
              </span>
              {unitCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Avg/unit: Est {formatInr(avgEst)} · Rec {formatInr(avgPaid)} · Bal {formatInr(avgBal)}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {filter.project && onJumpToProject && (
              <button
                type="button"
                onClick={() => {
                  onJumpToProject(filter.project!);
                  onClose();
                }}
                className="px-3 py-1.5 text-[12.5px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Open {filter.project} view
              </button>
            )}
            {filter.category && onJumpToCategory && (
              <button
                type="button"
                onClick={() => {
                  onJumpToCategory(filter.category!);
                  onClose();
                }}
                className="px-3 py-1.5 text-[12.5px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Open category view
              </button>
            )}
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Toolbar */}
        <div className="px-6 py-3 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search unit, customer, category, status..."
              className="w-full pl-9 pr-3 py-1.5 text-[13px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('flats')}
              className={`px-3 py-1 text-[12px] font-medium rounded-md whitespace-nowrap cursor-pointer ${
                mode === 'flats'
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              By unit ({formatInt(flatRows.length)})
            </button>
            <button
              type="button"
              onClick={() => setMode('lines')}
              className={`px-3 py-1 text-[12px] font-medium rounded-md whitespace-nowrap cursor-pointer ${
                mode === 'lines'
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              By category line ({formatInt(sortedLineRows.length)})
            </button>
          </div>
        </div>

        {/* Table Body */}
        <div className="flex-1 overflow-auto px-6 py-2">
          {mode === 'flats' ? (
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 z-10">
                <tr>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400">Unit</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400">Customer</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400">Project</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400">Phase · Block</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400">Categories</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('estimate')}
                      className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                    >
                      Estimate {sortBy === 'estimate' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('paid')}
                      className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                    >
                      Paid {sortBy === 'paid' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('balance')}
                      className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                    >
                      Balance {sortBy === 'balance' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400">Status</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('days')}
                      className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                    >
                      Days since est. {sortBy === 'days' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-[12.5px]">
                {flatRows.slice(0, 250).map((f) => (
                  <tr key={f.unit} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <td className="py-2 px-2 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {f.unit}
                    </td>
                    <td className="py-2 px-2 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {f.customer}
                    </td>
                    <td className="py-2 px-2 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {f.project}
                    </td>
                    <td className="py-2 px-2 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {f.phase} · {f.block}
                    </td>
                    <td
                      className="py-2 px-2 text-slate-600 dark:text-slate-400 max-w-[240px] truncate"
                      title={f.categories.join(', ')}
                    >
                      {f.categories.join(', ')}
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {formatInr(f.estimate)}
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums text-[#248A5A] dark:text-emerald-400 whitespace-nowrap">
                      {formatInr(f.paid)}
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatInr(f.balance)}
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      <span
                        className={
                          f.paymentStatus === 'Fully Paid'
                            ? 'text-[#248A5A] dark:text-emerald-400 font-medium'
                            : f.paymentStatus === 'Partially Paid'
                              ? 'text-[#D98A22] dark:text-amber-400 font-medium'
                              : 'text-[#B83B2B] dark:text-red-400 font-medium'
                        }
                      >
                        {f.paymentStatus}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {f.daysSinceSent}d · {getAgeGroup4Label(f.daysSinceSent)}
                    </td>
                  </tr>
                ))}
              </tbody>
              {flatRows.length > 0 && (
                <tfoot className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50">
                  <tr className="text-[12.5px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    <td className="py-2 px-2" colSpan={5}>
                      Total ({formatInt(unitCount)} units)
                    </td>
                    <td className="py-2 px-2 text-right">{formatInr(totalEst)}</td>
                    <td className="py-2 px-2 text-right text-[#248A5A] dark:text-emerald-400">{formatInr(totalPaid)}</td>
                    <td className="py-2 px-2 text-right text-[#D98A22] dark:text-amber-400">{formatInr(totalBal)}</td>
                    <td className="py-2 px-2" colSpan={2}>—</td>
                  </tr>
                  <tr className="text-[12px] font-medium text-slate-600 dark:text-slate-300 tabular-nums border-t border-slate-200 dark:border-slate-700/70">
                    <td className="py-1.5 px-2 font-semibold" colSpan={5}>
                      Avg / Unit
                    </td>
                    <td className="py-1.5 px-2 text-right font-semibold text-slate-900 dark:text-slate-100">{formatInr(avgEst)}</td>
                    <td className="py-1.5 px-2 text-right font-semibold text-[#248A5A] dark:text-emerald-400">{formatInr(avgPaid)}</td>
                    <td className="py-1.5 px-2 text-right font-semibold text-[#D98A22] dark:text-amber-400">{formatInr(avgBal)}</td>
                    <td className="py-1.5 px-2" colSpan={2}>—</td>
                  </tr>
                </tfoot>
              )}
            </table>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 z-10">
                <tr>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400">Unit</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400">Customer</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400">Category</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400 text-right">Estimate</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400 text-right">Received amount</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400 text-right">Balance amount</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400">Payment_Status</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400">Sent_Date</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400">Days since est.</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400">Received_Date</th>
                  <th className="py-2.5 px-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400">Mode</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-[12.5px]">
                {sortedLineRows.slice(0, 250).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <td className="py-2 px-2 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {r.unit}
                    </td>
                    <td className="py-2 px-2 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {r.customer}
                    </td>
                    <td className="py-2 px-2 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {r.category}
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {formatInr(r.estimate)}
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums text-[#248A5A] dark:text-emerald-400 whitespace-nowrap">
                      {formatInr(r.paid)}
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatInr(r.balance)}
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      <span
                        className={
                          r.paymentStatus === 'Fully Paid'
                            ? 'text-[#248A5A] dark:text-emerald-400 font-medium'
                            : r.paymentStatus === 'Partially Paid'
                              ? 'text-[#D98A22] dark:text-amber-400 font-medium'
                              : 'text-[#B83B2B] dark:text-red-400 font-medium'
                        }
                      >
                        {r.paymentStatus}
                      </span>
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatDateShort(r.sentDate)}
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap text-slate-600 dark:text-slate-400 tabular-nums">
                      {r.daysSinceSent}d · {getAgeGroup4Label(r.daysSinceSent)}
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatDateShort(r.receivedDate)}
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap text-slate-600 dark:text-slate-400">
                      {r.paymentMode || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              {sortedLineRows.length > 0 && (
                <tfoot className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50">
                  <tr className="text-[12.5px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    <td className="py-2 px-2" colSpan={3}>
                      Total ({formatInt(unitCount)} units · {formatInt(sortedLineRows.length)} rows)
                    </td>
                    <td className="py-2 px-2 text-right">{formatInr(totalEst)}</td>
                    <td className="py-2 px-2 text-right text-[#248A5A] dark:text-emerald-400">{formatInr(totalPaid)}</td>
                    <td className="py-2 px-2 text-right text-[#D98A22] dark:text-amber-400">{formatInr(totalBal)}</td>
                    <td className="py-2 px-2" colSpan={5}>—</td>
                  </tr>
                  <tr className="text-[12px] font-medium text-slate-600 dark:text-slate-300 tabular-nums border-t border-slate-200 dark:border-slate-700/70">
                    <td className="py-1.5 px-2 font-semibold" colSpan={3}>
                      Avg / Unit
                    </td>
                    <td className="py-1.5 px-2 text-right font-semibold text-slate-900 dark:text-slate-100">{formatInr(avgEst)}</td>
                    <td className="py-1.5 px-2 text-right font-semibold text-[#248A5A] dark:text-emerald-400">{formatInr(avgPaid)}</td>
                    <td className="py-1.5 px-2 text-right font-semibold text-[#D98A22] dark:text-amber-400">{formatInr(avgBal)}</td>
                    <td className="py-1.5 px-2" colSpan={5}>—</td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}
          {(mode === 'flats' ? flatRows.length : sortedLineRows.length) > 250 && (
            <div className="py-3 text-center text-[12px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
              Showing first 250 rows in preview. Click Export CSV to download all{' '}
              {formatInt(mode === 'flats' ? flatRows.length : sortedLineRows.length)} rows.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
