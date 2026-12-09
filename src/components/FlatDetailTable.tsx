import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';
import { AgeGroup4, DsDataRow } from '../types/dashboard';
import {
  AGE_GROUP_4_ORDER,
  getAgeGroup4Key,
  getAgeGroup4Label,
} from '../utils/aggregations';
import { exportDsRowsCsv } from '../utils/csv';
import { formatDateShort, formatInr, formatInt } from '../utils/formatters';

interface FlatDetailTableProps {
  rows: DsDataRow[];
  title?: string;
}

export const FlatDetailTable: React.FC<FlatDetailTableProps> = ({
  rows,
  title = 'Unit-level detail',
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [ageFilter, setAgeFilter] = useState<'ALL' | AgeGroup4>('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== 'ALL' && r.paymentStatus !== statusFilter) return false;
      if (ageFilter !== 'ALL' && getAgeGroup4Key(r.daysSinceSent) !== ageFilter) return false;
      if (!q) return true;
      return (
        r.unit.toLowerCase().includes(q) ||
        r.customer.toLowerCase().includes(q) ||
        r.project.toLowerCase().includes(q) ||
        r.phase.toLowerCase().includes(q) ||
        r.block.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    });
  }, [rows, search, statusFilter, ageFilter]);

  const totals = useMemo(() => {
    const est = filtered.reduce((s, r) => s + r.estimate, 0);
    const paid = filtered.reduce((s, r) => s + r.paid, 0);
    const bal = filtered.reduce((s, r) => s + r.balance, 0);
    const units = new Set(filtered.map((r) => r.unit)).size;
    return {
      est,
      paid,
      bal,
      units,
    };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
          <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">
            One row per unit per work category ({formatInt(filtered.length)} rows · {formatInt(totals.units)} units) · Export filtered list to CSV
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search unit, customer..."
              className="pl-8 pr-3 py-1.5 text-[12.5px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 w-48"
            />
          </div>

          <select
            aria-label="Filter by payment status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-[12.5px] text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
          >
            <option value="ALL">All statuses</option>
            <option value="Fully Paid">Fully Paid</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Not at All Paid">Not at All Paid</option>
          </select>

          <select
            aria-label="Filter by days since estimate"
            value={ageFilter}
            onChange={(e) => {
              setAgeFilter(e.target.value as 'ALL' | AgeGroup4);
              setPage(1);
            }}
            className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-[12.5px] text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
          >
            <option value="ALL">All ages</option>
            {AGE_GROUP_4_ORDER.map((b) => (
              <option key={b.key} value={b.key}>
                {b.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => exportDsRowsCsv('ds_data_filtered.csv', filtered)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[12px] font-semibold text-slate-600 dark:text-slate-400">
              <th className="py-2.5 px-2 whitespace-nowrap">Unit</th>
              <th className="py-2.5 px-2 whitespace-nowrap">Phase</th>
              <th className="py-2.5 px-2 whitespace-nowrap">Block</th>
              <th className="py-2.5 px-2 whitespace-nowrap">Customer</th>
              <th className="py-2.5 px-2 whitespace-nowrap">Category</th>
              <th className="py-2.5 px-2 text-right whitespace-nowrap">Estimate</th>
              <th className="py-2.5 px-2 text-right whitespace-nowrap">Received amount</th>
              <th className="py-2.5 px-2 text-right whitespace-nowrap">Balance amount</th>
              <th className="py-2.5 px-2 whitespace-nowrap">Payment_Status</th>
              <th className="py-2.5 px-2 whitespace-nowrap">Sent_Date</th>
              <th className="py-2.5 px-2 whitespace-nowrap">Days since est.</th>
              <th className="py-2.5 px-2 whitespace-nowrap">Received_Date</th>
              <th className="py-2.5 px-2 whitespace-nowrap">Payment_Mode</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-[12.5px]">
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={13} className="py-8 text-center text-slate-500 dark:text-slate-400">
                  No rows match your search criteria.
                </td>
              </tr>
            ) : (
              pageRows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                  <td className="py-2 px-2 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {r.unit}
                  </td>
                  <td className="py-2 px-2 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {r.phase}
                  </td>
                  <td className="py-2 px-2 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {r.block}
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
                  <td className="py-2 px-2 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {formatDateShort(r.sentDate)}
                  </td>
                  <td className="py-2 px-2 tabular-nums whitespace-nowrap">
                    <span
                      className={
                        r.daysSinceSent > 180
                          ? 'text-[#B83B2B] dark:text-red-400 font-medium'
                          : r.daysSinceSent > 90
                            ? 'text-[#D98A22] dark:text-amber-400 font-medium'
                            : 'text-slate-600 dark:text-slate-400'
                      }
                    >
                      {formatInt(r.daysSinceSent)}d · {getAgeGroup4Label(r.daysSinceSent)}
                    </span>
                  </td>
                  <td className="py-2 px-2 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {formatDateShort(r.receivedDate)}
                  </td>
                  <td className="py-2 px-2 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {r.paymentMode || '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {filtered.length > 0 && (
            <tfoot className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50">
              <tr className="text-[12.5px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                <td className="py-2 px-2" colSpan={5}>
                  Total ({formatInt(totals.units)} units · {formatInt(filtered.length)} rows)
                </td>
                <td className="py-2 px-2 text-right">{formatInr(totals.est)}</td>
                <td className="py-2 px-2 text-right text-[#248A5A] dark:text-emerald-400">
                  {formatInr(totals.paid)}
                </td>
                <td className="py-2 px-2 text-right text-[#D98A22] dark:text-amber-400">
                  {formatInr(totals.bal)}
                </td>
                <td className="py-2 px-2" colSpan={5}>
                  —
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Pagination */}
      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[12px] text-slate-500 dark:text-slate-400">
        <span className="tabular-nums">
          Page {safePage} of {totalPages}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:cursor-default"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:cursor-default"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
