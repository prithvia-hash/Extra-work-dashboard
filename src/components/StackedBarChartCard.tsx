import React, { useState } from 'react';
import { formatLakhs, formatLakhsShort } from '../utils/formatters';

export interface StackedBarItem {
  id: string;
  label: string;
  fullyPaid: number;
  partiallyPaid: number;
  notPaid: number;
  received: number;
  balance: number;
  estimate: number;
  rightText: string;
}

interface StackedBarChartCardProps {
  title: string;
  subtitle: string;
  items: StackedBarItem[];
  onBarClick?: (item: StackedBarItem) => void;
}

export const StackedBarChartCard: React.FC<StackedBarChartCardProps> = ({
  title,
  subtitle,
  items,
  onBarClick,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const maxEstimate = Math.max(1, ...items.map((d) => d.estimate));

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
            {title}
          </h3>
          <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3.5 text-[12px] text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#248A5A]" aria-hidden="true" />
            Fully Paid
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#D98A22]" aria-hidden="true" />
            Partially Paid
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#B83B2B]" aria-hidden="true" />
            Not at All Paid
          </span>
        </div>
      </div>

      <div className="mt-4 space-y-1.5">
        {items.map((item) => {
          const totalPct = Math.max(0.8, (item.estimate / maxEstimate) * 100);
          const denom = Math.max(1, item.fullyPaid + item.partiallyPaid + item.notPaid);
          const fullShare = item.fullyPaid > 0 ? item.fullyPaid / denom : 0;
          const partShare = item.partiallyPaid > 0 ? item.partiallyPaid / denom : 0;
          const notPaidShare = item.notPaid > 0 ? item.notPaid / denom : 0;

          const fullTrackPct = totalPct * fullShare;
          const partTrackPct = totalPct * partShare;
          const notTrackPct = totalPct * notPaidShare;

          const hasAnyInlineSegLabel =
            fullTrackPct >= 8 || partTrackPct >= 8 || notTrackPct >= 8;

          const isHovered = hoveredId === item.id;

          return (
            <div key={item.id} className="relative">
              <button
                type="button"
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => onBarClick?.(item)}
                className={`w-full flex items-center gap-3 px-2 py-1 rounded-md text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                  isHovered
                    ? 'bg-slate-50 dark:bg-slate-800'
                    : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/60'
                }`}
              >
                <span
                  className="w-36 sm:w-52 text-[12.5px] font-medium text-slate-700 dark:text-slate-300 truncate shrink-0"
                  title={item.label}
                >
                  {item.label}
                </span>

                <div className="flex-1 h-6 flex items-center min-w-[80px]">
                  <div
                    className="h-5 rounded-[4px] overflow-hidden flex items-center gap-[1.5px] shrink-0"
                    style={{ width: `${totalPct}%` }}
                  >
                    {fullShare > 0 && (
                      <div
                        className="h-full bg-[#248A5A] transition-opacity duration-150 flex items-center justify-center overflow-hidden"
                        style={{ width: `${Math.min(100, fullShare * 100)}%` }}
                      >
                        {fullTrackPct >= 8 && (
                          <span className="text-[10px] font-semibold text-white tabular-nums truncate px-1 select-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">
                            {formatLakhsShort(item.fullyPaid)}
                          </span>
                        )}
                      </div>
                    )}
                    {partShare > 0 && (
                      <div
                        className="h-full bg-[#D98A22] transition-opacity duration-150 flex items-center justify-center overflow-hidden"
                        style={{ width: `${Math.min(100, partShare * 100)}%` }}
                      >
                        {partTrackPct >= 8 && (
                          <span className="text-[10px] font-semibold text-white tabular-nums truncate px-1 select-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">
                            {formatLakhsShort(item.partiallyPaid)}
                          </span>
                        )}
                      </div>
                    )}
                    {notPaidShare > 0 && (
                      <div
                        className="h-full bg-[#B83B2B] transition-opacity duration-150 flex items-center justify-center overflow-hidden"
                        style={{ width: `${Math.min(100, notPaidShare * 100)}%` }}
                      >
                        {notTrackPct >= 8 && (
                          <span className="text-[10px] font-semibold text-white tabular-nums truncate px-1 select-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">
                            {formatLakhsShort(item.notPaid)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {!hasAnyInlineSegLabel && item.estimate > 0 && (
                    <span className="ml-2 text-[10.5px] font-medium text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap select-none">
                      {formatLakhsShort(item.estimate)}
                    </span>
                  )}
                </div>

                <span className="w-36 sm:w-48 text-right text-[12.5px] font-semibold text-slate-800 dark:text-slate-200 tabular-nums shrink-0">
                  {item.rightText}
                </span>
              </button>

              {isHovered && (
                <div className="pointer-events-none absolute z-20 left-32 -top-9 bg-slate-900 dark:bg-slate-800 border border-slate-700 text-white text-[11.5px] px-2.5 py-1 rounded-md shadow-sm whitespace-nowrap tabular-nums">
                  {item.label}: Fully Paid {formatLakhs(item.fullyPaid)} · Partially Paid {formatLakhs(item.partiallyPaid)} · Not at All Paid {formatLakhs(item.notPaid)} · Received {formatLakhs(item.received)} · Bal {formatLakhs(item.balance)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
