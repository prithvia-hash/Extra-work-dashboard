import React from 'react';

export interface SummaryColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  render: (row: T) => React.ReactNode;
}

interface SummaryTableCardProps<T> {
  title: string;
  subtitle: string;
  columns: Array<SummaryColumn<T>>;
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  footerRow?: React.ReactNode;
  emptyMessage?: string;
}

export function SummaryTableCard<T>({
  title,
  subtitle,
  columns,
  rows,
  rowKey,
  onRowClick,
  footerRow,
  emptyMessage = 'No records match the current filter.',
}: SummaryTableCardProps<T>) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5">
      <div>
        <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
          {title}
        </h3>
        <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`py-2.5 px-2.5 text-[12px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="py-8 text-center text-[13px] text-slate-500 dark:text-slate-400"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={rowKey(row)}
                  onClick={() => onRowClick?.(row)}
                  className={`transition-colors duration-100 ${
                    onRowClick ? 'hover:bg-slate-50/90 dark:hover:bg-slate-800/60 cursor-pointer' : ''
                  }`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`py-2.5 px-2.5 text-[13px] text-slate-800 dark:text-slate-200 whitespace-nowrap tabular-nums ${
                        col.align === 'right' ? 'text-right' : 'text-left'
                      }`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
          {footerRow && rows.length > 0 && (
            <tfoot className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50">
              {footerRow}
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

export const CollectedCell: React.FC<{ pct: number }> = ({ pct }) => {
  const clamped = Math.max(0, Math.min(100, pct * 100));
  return (
    <span className="inline-flex items-center justify-end gap-2.5 tabular-nums">
      <span className="text-[13px] font-medium text-slate-800 dark:text-slate-200">
        {clamped.toFixed(1)}%
      </span>
      <span className="w-12 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden inline-block">
        <span
          className="block h-full bg-[#248A5A] dark:bg-emerald-500 rounded-full"
          style={{ width: `${clamped}%` }}
        />
      </span>
    </span>
  );
};
