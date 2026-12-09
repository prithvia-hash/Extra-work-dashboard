import React, { useMemo, useState } from 'react';
import { formatInr, formatInt, formatLakhs } from '../utils/formatters';

export interface PhasePendingItem {
  key: string;
  project: string;
  phase: string;
  label: string;
  overallUnits: number;
  balance: number;
  avgBalancePerUnit?: number;
  flats: number;
  partiallyPaidFlats: number;
  notPaidFlats: number;
  overdueFlats: number;
}

export interface BlockPendingItem {
  key: string;
  project: string;
  phase: string;
  block: string;
  label: string;
  overallUnits: number;
  balance: number;
  avgBalancePerUnit?: number;
  flats: number;
  partiallyPaidFlats: number;
  notPaidFlats: number;
  overdueFlats: number;
}

interface PhaseBlockBarChartCardProps {
  phases: PhasePendingItem[];
  blocks: BlockPendingItem[];
  onPhaseClick?: (item: PhasePendingItem) => void;
  onBlockClick?: (item: BlockPendingItem) => void;
}

export const PhaseBlockBarChartCard: React.FC<PhaseBlockBarChartCardProps> = ({
  phases,
  blocks,
  onPhaseClick,
  onBlockClick,
}) => {
  const [viewMode, setViewMode] = useState<'phase' | 'block'>('block');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const phaseItems = useMemo(
    () =>
      phases.map((p) => ({
        key: p.key,
        project: p.project,
        label: p.label,
        overallUnits: p.overallUnits,
        balance: p.balance,
        avgBalancePerUnit:
          p.avgBalancePerUnit ?? (p.flats > 0 ? p.balance / p.flats : 0),
        flats: p.flats,
        partiallyPaidFlats: p.partiallyPaidFlats,
        notPaidFlats: p.notPaidFlats,
        overdueFlats: p.overdueFlats,
        onClick: () => onPhaseClick?.(p),
      })),
    [phases, onPhaseClick]
  );

  const blockGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        project: string;
        totalBalance: number;
        totalFlats: number;
        items: Array<{
          key: string;
          label: string;
          overallUnits: number;
          balance: number;
          avgBalancePerUnit: number;
          flats: number;
          partiallyPaidFlats: number;
          notPaidFlats: number;
          overdueFlats: number;
          onClick: () => void;
        }>;
      }
    >();

    for (const b of blocks) {
      const group = map.get(b.project) || {
        project: b.project,
        totalBalance: 0,
        totalFlats: 0,
        items: [],
      };
      const blockName =
        b.block === '-' || b.block === 'NA' || b.block === 'All'
          ? b.phase === 'NA' || b.phase === 'All'
            ? `${b.project} (${b.block})`
            : `${b.phase} (${b.block})`
          : b.phase === 'Phase-I' || b.phase === 'Phase-II'
            ? `${b.phase} · Block ${b.block}`
            : `Block ${b.block}`;

      group.totalBalance += b.balance;
      group.totalFlats += b.flats;
      group.items.push({
        key: b.key,
        label: blockName,
        overallUnits: b.overallUnits,
        balance: b.balance,
        avgBalancePerUnit:
          b.avgBalancePerUnit ?? (b.flats > 0 ? b.balance / b.flats : 0),
        flats: b.flats,
        partiallyPaidFlats: b.partiallyPaidFlats,
        notPaidFlats: b.notPaidFlats,
        overdueFlats: b.overdueFlats,
        onClick: () => onBlockClick?.(b),
      });
      map.set(b.project, group);
    }

    return Array.from(map.values()).sort((a, b) => b.totalBalance - a.totalBalance);
  }, [blocks, onBlockClick]);

  const maxPhaseBalance = Math.max(1, ...phaseItems.map((item) => item.balance));
  const maxBlockBalance = Math.max(1, ...blocks.map((item) => item.balance));

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              Balance amount by phase &amp; block
            </h3>
            <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">
              Partially Paid &amp; Not at All Paid units grouped clearly · click any row for unit-level detail
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0"
            role="tablist"
            aria-label="Balance breakdown mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'block'}
              onClick={() => setViewMode('block')}
              className={`px-3 py-1 text-[12px] font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                viewMode === 'block'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Block wise ({blocks.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'phase'}
              onClick={() => setViewMode('phase')}
              className={`px-3 py-1 text-[12px] font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                viewMode === 'phase'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Phase wise ({phases.length})
            </button>
          </div>
        </div>

        {viewMode === 'phase' ? (
          <div className="mt-4 space-y-2">
            {phaseItems.length === 0 ? (
              <div className="py-8 text-center text-[13px] text-slate-500 dark:text-slate-400">
                No Partially Paid or Not at All Paid balances for the active filter.
              </div>
            ) : (
              phaseItems.map((item) => {
                const widthPct = Math.max(2, (item.balance / maxPhaseBalance) * 100);
                const isHovered = hoveredKey === item.key;
                const hasOverdue = item.overdueFlats > 0;
                const barColor = hasOverdue ? '#B83B2B' : '#D98A22';

                return (
                  <div key={item.key} className="relative">
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredKey(item.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      onClick={item.onClick}
                      className={`w-full grid grid-cols-1 sm:grid-cols-[200px_1fr_auto_auto_auto] items-center gap-2 sm:gap-4 px-3 py-2 rounded-lg text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                        isHovered
                          ? 'bg-slate-50 dark:bg-slate-800'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <span className="text-[13px] font-medium text-slate-800 dark:text-slate-200">
                        {item.label}
                      </span>

                      <div className="h-4 flex items-center">
                        <div
                          className="h-3.5 rounded-[4px] transition-opacity duration-150"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>

                      <span className="text-[12px] text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {formatInt(item.partiallyPaidFlats)} partial · {formatInt(item.notPaidFlats)} not paid
                        {item.overdueFlats > 0 ? ` · ${formatInt(item.overdueFlats)} >90d` : ''}
                      </span>

                      <span className="text-[12px] text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        avg {formatInr(item.avgBalancePerUnit)}/unit
                      </span>

                      <span className="w-20 text-right text-[13px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatLakhs(item.balance)}
                      </span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {blockGroups.length === 0 ? (
              <div className="py-8 text-center text-[13px] text-slate-500 dark:text-slate-400">
                No Partially Paid or Not at All Paid balances for the active filter.
              </div>
            ) : (
              blockGroups.map((group) => (
                <div
                  key={group.project}
                  className="border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/50 dark:bg-slate-950/40"
                >
                  <div className="px-3.5 py-2 bg-slate-100/80 dark:bg-slate-800/70 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                        {group.project}
                      </span>
                      <span className="text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {group.items.length} {group.items.length === 1 ? 'block' : 'blocks'} · {formatInt(group.totalFlats)} {group.totalFlats === 1 ? 'unit' : 'units'} with balance
                      </span>
                    </div>
                    <span className="text-[12.5px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatLakhs(group.totalBalance)}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-200/60 dark:divide-slate-800/80">
                    {group.items.map((item) => {
                      const widthPct = Math.max(2, (item.balance / maxBlockBalance) * 100);
                      const isHovered = hoveredKey === item.key;
                      const hasOverdue = item.overdueFlats > 0;
                      const barColor = hasOverdue ? '#B83B2B' : '#D98A22';

                      return (
                        <button
                          key={item.key}
                          type="button"
                          onMouseEnter={() => setHoveredKey(item.key)}
                          onMouseLeave={() => setHoveredKey(null)}
                          onClick={item.onClick}
                          className={`w-full grid grid-cols-1 sm:grid-cols-[190px_1fr_auto_auto_auto] items-center gap-2 sm:gap-4 px-3.5 py-2 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                            isHovered
                              ? 'bg-white dark:bg-slate-800'
                              : 'hover:bg-white/80 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <span className="text-[13px] font-medium text-slate-800 dark:text-slate-200">
                            {item.label}
                          </span>

                          <div className="h-4 flex items-center">
                            <div
                              className="h-3.5 rounded-[4px] transition-opacity duration-150"
                              style={{
                                width: `${widthPct}%`,
                                backgroundColor: barColor,
                              }}
                            />
                          </div>

                          <span className="text-[12px] text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {formatInt(item.partiallyPaidFlats)} partial · {formatInt(item.notPaidFlats)} not paid
                            {item.overdueFlats > 0 ? ` · ${formatInt(item.overdueFlats)} >90d` : ''}
                          </span>

                          <span className="text-[12px] text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            avg {formatInr(item.avgBalancePerUnit)}/unit
                          </span>

                          <span className="w-20 text-right text-[13px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            {formatLakhs(item.balance)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-5 text-[11.5px] text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#D98A22]" aria-hidden="true" />
          Within 90 days
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#B83B2B]" aria-hidden="true" />
          Includes overdue (&gt;90 days)
        </span>
      </div>
    </div>
  );
};
