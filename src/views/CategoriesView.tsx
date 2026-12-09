import React from 'react';
import { Zap } from 'lucide-react';
import {
  PAYMENT_STATUS_COLORS,
  WORK_CATEGORIES,
} from '../data/referenceTargets';
import {
  DrillDownFilter,
  DsDataRow,
  EvProjectSummary,
  EvSummaryData,
  ProjectSummaryMeta,
  WorkCategory,
} from '../types/dashboard';
import {
  getEvBreakdown,
  getPaymentStatusCounts,
  getProjectSummaries,
  ProjectSummaryRow,
} from '../utils/aggregations';
import {
  formatInr,
  formatInt,
  formatLakhs,
  formatLakhsShort,
  formatPct,
} from '../utils/formatters';
import { DonutChartCard } from '../components/DonutChartCard';
import { KpiCard } from '../components/KpiCard';
import { StackedBarChartCard } from '../components/StackedBarChartCard';
import { CollectedCell, SummaryColumn, SummaryTableCard } from '../components/SummaryTableCard';

interface CategoriesViewProps {
  rows: DsDataRow[];
  summaryUnits: ProjectSummaryMeta[];
  evSummary?: EvSummaryData | null;
  selectedCategory: WorkCategory;
  onSelectCategory: (cat: WorkCategory) => void;
  onDrillDown: (filter: DrillDownFilter) => void;
}

export const CategoriesView: React.FC<CategoriesViewProps> = ({
  rows,
  summaryUnits,
  evSummary,
  selectedCategory,
  onSelectCategory,
  onDrillDown,
}) => {
  const catRows = rows.filter((r) => r.category === selectedCategory);
  const flatsOpted = new Set(catRows.map((r) => r.unit)).size;
  const statusCounts = getPaymentStatusCounts(catRows);
  const partiallyPaidFlats =
    statusCounts.find((s) => s.status === 'Partially Paid')?.flats || 0;
  const notPaidFlats =
    statusCounts.find((s) => s.status === 'Not at All Paid')?.flats || 0;

  const totalEstimate = catRows.reduce((s, r) => s + r.estimate, 0);
  const totalPaid = catRows.reduce((s, r) => s + r.paid, 0);
  const totalBalance = catRows.reduce((s, r) => s + r.balance, 0);

  const isEvCategory = selectedCategory === 'EV Charger';
  const evData = isEvCategory ? getEvBreakdown(rows, summaryUnits, evSummary) : null;
  const totalEvFlats = evData ? evData.evFlats + evData.evMFlats : 0;

  const avgDivisor =
    isEvCategory && evData && evData.evFlats > 0 ? evData.evFlats : flatsOpted;
  const avgEstPerUnit = avgDivisor > 0 ? totalEstimate / avgDivisor : 0;
  const avgPaidPerUnit = avgDivisor > 0 ? totalPaid / avgDivisor : 0;
  const avgBalPerUnit = avgDivisor > 0 ? totalBalance / avgDivisor : 0;
  const unitSuffix = isEvCategory && evData && evData.evFlats > 0 ? 'EV unit' : 'unit';

  const avgTicket = avgEstPerUnit;
  const collectedPct = totalEstimate > 0 ? totalPaid / totalEstimate : 0;

  const moneySlices = statusCounts.map((s) => ({
    id: s.status,
    label: s.status,
    value: s.flats,
    displayValue: formatInt(s.flats),
    sharePct: formatPct(s.share),
    subLabel: s.flats > 0 ? `avg ${formatInr(s.avgEstPerUnit)}/unit` : undefined,
    color: PAYMENT_STATUS_COLORS[s.status],
  }));

  const projectBreakdown = getProjectSummaries(catRows, summaryUnits);
  const sortedByEst = [...projectBreakdown].sort((a, b) => b.estimate - a.estimate);

  const totalUnitsAll = projectBreakdown.reduce((s, p) => s + p.totalUnits, 0);
  const overallModPct = totalUnitsAll > 0 ? flatsOpted / totalUnitsAll : 0;

  const stackedItems = sortedByEst.map((p) => ({
    id: p.project,
    label: p.project,
    fullyPaid: p.fullyPaidEst,
    partiallyPaid: p.partiallyPaidEst,
    notPaid: p.notPaidEst,
    received: p.paid,
    balance: p.balance,
    estimate: p.estimate,
    rightText: formatLakhs(p.estimate),
  }));

  const getProjectAvgDivisor = (r: ProjectSummaryRow) => {
    if (isEvCategory && evData) {
      const evProj = evData.projects.find((p) => p.project === r.project);
      if (evProj && evProj.evFlats > 0) return evProj.evFlats;
    }
    return r.flats;
  };

  const projectColumns: Array<SummaryColumn<ProjectSummaryRow>> = [
    {
      key: 'project',
      header: 'Project',
      render: (r) => <span className="font-medium text-slate-900 dark:text-slate-100">{r.project}</span>,
    },
    {
      key: 'flats',
      header: 'Units',
      align: 'right',
      render: (r) => {
        const div = getProjectAvgDivisor(r);
        return (
          <span className="underline decoration-slate-300 dark:decoration-slate-600 underline-offset-2">
            {isEvCategory && div > 0 && div < r.flats
              ? `${formatInt(r.flats)} (${formatInt(div)} EV)`
              : formatInt(r.flats)}
          </span>
        );
      },
    },
    {
      key: 'modificationPct',
      header: 'Modifications %',
      align: 'right',
      render: (r) => formatPct(r.modificationPct),
    },
    {
      key: 'estimate',
      header: 'Estimated',
      align: 'right',
      render: (r) => formatInr(r.estimate),
    },
    {
      key: 'paid',
      header: 'Received amount',
      align: 'right',
      render: (r) => formatInr(r.paid),
    },
    {
      key: 'collected',
      header: 'Received %',
      align: 'right',
      render: (r) => <CollectedCell pct={r.collectedPct} />,
    },
    {
      key: 'balance',
      header: 'Balance amount',
      align: 'right',
      render: (r) => formatInr(r.balance),
    },
    {
      key: 'avgEstPerUnit',
      header: isEvCategory ? 'Avg Est / EV Unit' : 'Avg Est / Unit',
      align: 'right',
      render: (r) => {
        const div = getProjectAvgDivisor(r);
        return div > 0 ? formatInr(r.estimate / div) : '—';
      },
    },
  ];

  const evProjectColumns: Array<SummaryColumn<EvProjectSummary>> = [
    {
      key: 'project',
      header: 'Project',
      render: (r) => <span className="font-medium text-slate-900 dark:text-slate-100">{r.project}</span>,
    },
    {
      key: 'evMFlats',
      header: 'EV (M) · Waived off',
      align: 'right',
      render: (r) => formatInt(r.evMFlats),
    },
    {
      key: 'evFlats',
      header: 'EV · Chargeable',
      align: 'right',
      render: (r) => formatInt(r.evFlats),
    },
    {
      key: 'totalFlats',
      header: 'Total EV units',
      align: 'right',
      render: (r) => <span className="font-semibold">{formatInt(r.totalFlats)}</span>,
    },
    {
      key: 'evEstimate',
      header: 'EV Estimated (Table B)',
      align: 'right',
      render: (r) => formatInr(r.evEstimate),
    },
    {
      key: 'paid',
      header: 'Received amount',
      align: 'right',
      render: (r) => formatInr(r.paid),
    },
    {
      key: 'balance',
      header: 'Balance amount',
      align: 'right',
      render: (r) => formatInr(r.balance),
    },
    {
      key: 'avgEvUnit',
      header: 'Avg / EV Unit',
      align: 'right',
      render: (r) => (r.evFlats > 0 ? formatInr(r.evEstimate / r.evFlats) : '—'),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Category Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-semibold text-slate-900 dark:text-slate-100">
            {selectedCategory} across all projects
          </h2>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
            How this work category is taken up and paid for, project by project.
          </p>
        </div>

        <div
          className="flex flex-wrap items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
          role="tablist"
          aria-label="Select work category"
        >
          {WORK_CATEGORIES.map((cat) => {
            const active = cat === selectedCategory;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectCategory(cat)}
                className={`px-3 py-1.5 text-[12.5px] font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 KPI Scorecards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Units opted"
          value={formatInt(flatsOpted)}
          subtext={
            isEvCategory && evData
              ? `${formatInt(evData.evFlats)} EV · ${formatInt(evData.evMFlats)} EV(M) waived`
              : `avg ${formatInr(avgTicket)}/unit`
          }
          accent="slate"
          onClick={() =>
            onDrillDown({
              title: `${selectedCategory} — All units opted`,
              subtitle: `${formatInt(flatsOpted)} units across all projects`,
              category: selectedCategory,
            })
          }
        />
        <KpiCard
          label="Estimated value"
          value={formatInr(totalEstimate)}
          subtext={`${formatLakhsShort(totalEstimate)} · avg ${formatInr(avgEstPerUnit)}/${unitSuffix}`}
          accent="slate"
          onClick={() =>
            onDrillDown({
              title: `${selectedCategory} — Estimated value`,
              subtitle: `Estimated ${formatInr(totalEstimate)} · avg ${formatInr(avgEstPerUnit)}/${unitSuffix}`,
              category: selectedCategory,
            })
          }
        />
        <KpiCard
          label="Received amount"
          value={formatInr(totalPaid)}
          subtext={`${formatPct(collectedPct)} received · avg ${formatInr(avgPaidPerUnit)}/${unitSuffix}`}
          accent="green"
          onClick={() =>
            onDrillDown({
              title: `${selectedCategory} — Units with payments received`,
              subtitle: `Received ${formatInr(totalPaid)} (${formatPct(collectedPct)}) · avg ${formatInr(avgPaidPerUnit)}/${unitSuffix}`,
              category: selectedCategory,
              paymentStatus: 'PaidOrPartial',
            })
          }
        />
        <KpiCard
          label="Balance amount"
          value={formatInr(totalBalance)}
          subtext={`${formatInt(partiallyPaidFlats)} partially · ${formatInt(notPaidFlats)} not paid · avg ${formatInr(avgBalPerUnit)}/${unitSuffix}`}
          accent="amber"
          onClick={() =>
            onDrillDown({
              title: `${selectedCategory} — Partially Paid & Not at All Paid units`,
              subtitle: `${formatInt(partiallyPaidFlats)} Partially Paid · ${formatInt(notPaidFlats)} Not at All Paid · avg ${formatInr(avgBalPerUnit)}/${unitSuffix}`,
              category: selectedCategory,
              paymentStatus: 'UnpaidOnly',
            })
          }
        />
      </div>

      {/* Donut + By Project Stacked Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <DonutChartCard
          title="Payment status wise unit count"
          subtitle="Fully Paid, Partially Paid & Not at All Paid"
          centerValue={formatInt(flatsOpted)}
          centerLabel="units"
          slices={moneySlices}
          onSliceClick={(slice) =>
            onDrillDown({
              title: `${selectedCategory} · ${slice.label}`,
              subtitle: `${slice.displayValue} units (${slice.sharePct})`,
              category: selectedCategory,
              paymentStatus: slice.id as DrillDownFilter['paymentStatus'],
            })
          }
        />

        <StackedBarChartCard
          title="By project — Payment status"
          subtitle="Fully Paid, Partially Paid & Not at All Paid · estimate on the right"
          items={stackedItems}
          onBarClick={(item) =>
            onDrillDown({
              title: `${selectedCategory} · ${item.label}`,
              subtitle: `Est ${formatInr(item.estimate)} · Received ${formatInr(item.received)} · Bal ${formatInr(item.balance)}`,
              category: selectedCategory,
              project: item.id,
            })
          }
        />
      </div>

      {/* EV vs EV(M) Explanation & Breakdown on EV Charger Page */}
      {isEvCategory && evData && (
        <section className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">
                    EV vs EV (M) installations — Summary(R) breakdown
                  </h3>
                  <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5 italic">
                    <strong className="not-italic text-slate-700 dark:text-slate-200">Note:</strong> EV (M) represents the count where Management has waived off the charges, while EV related count, estimates and amount received have been shown in Table B. EV Charger.
                  </p>
                </div>
              </div>
              <div className="text-[12px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                Total EV installations: <strong className="text-slate-900 dark:text-slate-100">{formatInt(totalEvFlats)}</strong> units
                {evData.fromSummaryR ? ` · synced from ${evData.sourceTab || 'Summary(R)'}` : ''}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* EV (M) Card */}
              <button
                type="button"
                onClick={() =>
                  onDrillDown({
                    title: 'EV Charger — EV (M) (Management waived off)',
                    subtitle: `${formatInt(evData.evMFlats)} units where Management has waived off the charges`,
                    category: 'EV Charger',
                    workSubType: 'EV(M)',
                  })
                }
                className="text-left border border-slate-200 dark:border-slate-800 hover:border-emerald-500 dark:hover:border-emerald-500 rounded-xl p-4 bg-slate-50/70 dark:bg-slate-950/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold text-slate-900 dark:text-slate-100">
                    EV (M) — Management Waived Off
                  </span>
                  <span className="text-[12px] font-semibold text-[#248A5A] dark:text-emerald-400 tabular-nums">
                    {totalEvFlats > 0 ? formatPct(evData.evMFlats / totalEvFlats) : '0.0%'} of EV
                  </span>
                </div>
                <p className="text-[12px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  Represents the EV charger installations where Management has waived off the charges (complimentary / no customer billing; tracked separately from Table B. EV Charger estimates and receipts).
                </p>
                <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-3 gap-2 text-[12px] tabular-nums">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Waived units</div>
                    <div className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {formatInt(evData.evMFlats)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Charges</div>
                    <div className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      Waived off (₹0)
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Balance amount</div>
                    <div className="text-[13.5px] font-semibold text-[#248A5A] dark:text-emerald-400 mt-0.5">
                      {formatInr(evData.evMBalance)}
                    </div>
                  </div>
                </div>
              </button>

              {/* EV Card */}
              <button
                type="button"
                onClick={() =>
                  onDrillDown({
                    title: 'EV Charger — EV (Table B. EV Charger)',
                    subtitle: `${formatInt(evData.evFlats)} chargeable units · Estimated ${formatInr(evData.evEstimate)}`,
                    category: 'EV Charger',
                    workSubType: 'EV',
                  })
                }
                className="text-left border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 rounded-xl p-4 bg-slate-50/70 dark:bg-slate-950/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold text-slate-900 dark:text-slate-100">
                    EV — Table B. EV Charger (Chargeable)
                  </span>
                  <span className="text-[12px] font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                    {totalEvFlats > 0 ? formatPct(evData.evFlats / totalEvFlats) : '0.0%'} of EV
                  </span>
                </div>
                <p className="text-[12px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  Represents chargeable EV charger installations whose count, estimated value, received amount, and balance amount are accounted for in Table B. EV Charger.
                </p>
                <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-3 gap-2 text-[12px] tabular-nums">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">EV units</div>
                    <div className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {formatInt(evData.evFlats)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Estimated</div>
                    <div className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {formatInr(evData.evEstimate)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Balance amount</div>
                    <div className="text-[13.5px] font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                      {formatInr(evData.evBalance)}
                    </div>
                  </div>
                </div>
                <div className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-slate-600 dark:text-slate-400 tabular-nums">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Avg / EV Unit ({formatInt(evData.evFlats)} units)
                  </span>
                  <span>
                    Est <strong className="text-slate-900 dark:text-slate-100">{formatInr(evData.evFlats > 0 ? evData.evEstimate / evData.evFlats : 0)}</strong>
                    {' · '}Rec <strong className="text-[#248A5A] dark:text-emerald-400">{formatInr(evData.evFlats > 0 ? evData.evPaid / evData.evFlats : 0)}</strong>
                    {' · '}Bal <strong className="text-[#D98A22] dark:text-amber-400">{formatInr(evData.evFlats > 0 ? evData.evBalance / evData.evFlats : 0)}</strong>
                  </span>
                </div>
              </button>
            </div>
          </div>

          <SummaryTableCard
            title="EV (M) vs EV project-wise details (Summary(R))"
            subtitle="Waived EV (M) counts vs Table B. EV Charger chargeable counts, estimates, received amount, balance amount & Avg / EV Unit"
            columns={evProjectColumns}
            rows={evData.projects}
            rowKey={(r) => r.project}
            footerRow={
              <>
                <tr className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  <td className="py-2.5 px-2.5">Total</td>
                  <td className="py-2.5 px-2.5 text-right">{formatInt(evData.evMFlats)}</td>
                  <td className="py-2.5 px-2.5 text-right">{formatInt(evData.evFlats)}</td>
                  <td className="py-2.5 px-2.5 text-right">{formatInt(totalEvFlats)}</td>
                  <td className="py-2.5 px-2.5 text-right">{formatInr(evData.evEstimate)}</td>
                  <td className="py-2.5 px-2.5 text-right">{formatInr(totalPaid)}</td>
                  <td className="py-2.5 px-2.5 text-right">{formatInr(totalBalance)}</td>
                  <td className="py-2.5 px-2.5 text-right">
                    {evData.evFlats > 0 ? formatInr(evData.evEstimate / evData.evFlats) : '—'}
                  </td>
                </tr>
                {evData.evFlats > 0 && (
                  <tr className="text-[12.5px] font-medium text-slate-600 dark:text-slate-300 tabular-nums border-t border-slate-200 dark:border-slate-700/70">
                    <td className="py-2 px-2.5 font-semibold">Avg / EV Unit</td>
                    <td className="py-2 px-2.5 text-right">—</td>
                    <td className="py-2 px-2.5 text-right text-slate-500 dark:text-slate-400">
                      ({formatInt(evData.evFlats)})
                    </td>
                    <td className="py-2 px-2.5 text-right">—</td>
                    <td className="py-2 px-2.5 text-right font-semibold text-slate-900 dark:text-slate-100">
                      {formatInr(evData.evEstimate / evData.evFlats)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-semibold text-[#248A5A] dark:text-emerald-400">
                      {formatInr(totalPaid / evData.evFlats)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-semibold text-[#D98A22] dark:text-amber-400">
                      {formatInr(totalBalance / evData.evFlats)}
                    </td>
                    <td className="py-2 px-2.5 text-right">—</td>
                  </tr>
                )}
              </>
            }
            onRowClick={(r) =>
              onDrillDown({
                title: `EV Charger · ${r.project} (EV (M): ${r.evMFlats}, EV: ${r.evFlats})`,
                subtitle: `${formatInt(r.totalFlats)} EV units · Estimated ${formatInr(r.evEstimate)}`,
                category: 'EV Charger',
                project: r.project,
              })
            }
          />
        </section>
      )}

      {/* Project-wise summary table */}
      <SummaryTableCard
        title="Project-wise summary for this category"
        subtitle={
          isEvCategory
            ? 'Exact amounts in ₹ · Avg / EV Unit is per chargeable EV unit (excluding waived EV (M))'
            : 'Exact amounts in ₹ · modifications % is units opted ÷ total units · includes Avg Est / Unit'
        }
        columns={projectColumns}
        rows={projectBreakdown}
        rowKey={(r) => r.project}
        footerRow={
          <>
            <tr className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              <td className="py-2.5 px-2.5">Total</td>
              <td className="py-2.5 px-2.5 text-right">
                {isEvCategory && evData && evData.evFlats < flatsOpted
                  ? `${formatInt(flatsOpted)} (${formatInt(evData.evFlats)} EV)`
                  : formatInt(flatsOpted)}
              </td>
              <td className="py-2.5 px-2.5 text-right">{formatPct(overallModPct)}</td>
              <td className="py-2.5 px-2.5 text-right">{formatInr(totalEstimate)}</td>
              <td className="py-2.5 px-2.5 text-right">{formatInr(totalPaid)}</td>
              <td className="py-2.5 px-2.5 text-right">
                <CollectedCell pct={collectedPct} />
              </td>
              <td className="py-2.5 px-2.5 text-right">{formatInr(totalBalance)}</td>
              <td className="py-2.5 px-2.5 text-right">{formatInr(avgEstPerUnit)}</td>
            </tr>
            {avgDivisor > 0 && (
              <tr className="text-[12.5px] font-medium text-slate-600 dark:text-slate-300 tabular-nums border-t border-slate-200 dark:border-slate-700/70">
                <td className="py-2 px-2.5 font-semibold">
                  {isEvCategory ? 'Avg / EV Unit' : 'Avg / Unit'}
                </td>
                <td className="py-2 px-2.5 text-right text-slate-500 dark:text-slate-400">
                  ({formatInt(avgDivisor)})
                </td>
                <td className="py-2 px-2.5 text-right">—</td>
                <td className="py-2 px-2.5 text-right font-semibold text-slate-900 dark:text-slate-100">
                  {formatInr(avgEstPerUnit)}
                </td>
                <td className="py-2 px-2.5 text-right font-semibold text-[#248A5A] dark:text-emerald-400">
                  {formatInr(avgPaidPerUnit)}
                </td>
                <td className="py-2 px-2.5 text-right">—</td>
                <td className="py-2 px-2.5 text-right font-semibold text-[#D98A22] dark:text-amber-400">
                  {formatInr(avgBalPerUnit)}
                </td>
                <td className="py-2 px-2.5 text-right">—</td>
              </tr>
            )}
          </>
        }
        onRowClick={(r) =>
          onDrillDown({
            title: `${selectedCategory} · ${r.project}`,
            subtitle: `${r.flats} units · Est ${formatInr(r.estimate)} · Bal ${formatInr(r.balance)} · Avg ${formatInr(getProjectAvgDivisor(r) > 0 ? r.estimate / getProjectAvgDivisor(r) : 0)}/unit`,
            category: selectedCategory,
            project: r.project,
          })
        }
      />
    </div>
  );
};
