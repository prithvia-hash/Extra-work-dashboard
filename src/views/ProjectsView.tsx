import React, { useMemo, useState } from 'react';
import {
  CATEGORY_COLORS,
  PAYMENT_STATUS_COLORS,
  PROJECT_PREFIX_MAP,
} from '../data/referenceTargets';
import {
  DrillDownFilter,
  DsDataRow,
  ProjectSummaryMeta,
  WorkCategory,
} from '../types/dashboard';
import {
  AgeBifurcationRow,
  BlockSummaryRow,
  CategorySummaryRow,
  getAgeBifurcationByGroup,
  getBlockSummaries,
  getCategorySummaries,
  getPaymentStatusCounts,
  getPhaseSummaries,
  PhaseSummaryRow,
} from '../utils/aggregations';
import {
  formatCrores,
  formatInr,
  formatInt,
  formatLakhs,
  formatLakhsNumber,
  formatLakhsShort,
  formatPct,
} from '../utils/formatters';
import { DonutChartCard } from '../components/DonutChartCard';
import { KpiCard } from '../components/KpiCard';
import { StackedBarChartCard } from '../components/StackedBarChartCard';
import { CollectedCell, SummaryColumn, SummaryTableCard } from '../components/SummaryTableCard';

interface ProjectsViewProps {
  rows: DsDataRow[];
  summaryUnits: ProjectSummaryMeta[];
  selectedProject: string;
  onSelectProject: (project: string) => void;
  onDrillDown: (filter: DrillDownFilter) => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  rows,
  summaryUnits,
  selectedProject,
  onSelectProject,
  onDrillDown,
}) => {
  const [phaseFilter, setPhaseFilter] = useState<string>('ALL');

  const isAllProjects = selectedProject === 'ALL';
  const projectRows = useMemo(
    () => (isAllProjects ? rows : rows.filter((r) => r.project === selectedProject)),
    [rows, isAllProjects, selectedProject]
  );

  const totalUnits = useMemo(
    () =>
      isAllProjects
        ? summaryUnits.reduce((s, p) => s + p.overallUnits, 0)
        : summaryUnits.find((p) => p.project === selectedProject)?.overallUnits || 0,
    [isAllProjects, summaryUnits, selectedProject]
  );

  const phaseSummaries = useMemo(
    () => getPhaseSummaries(rows, isAllProjects ? undefined : selectedProject),
    [rows, isAllProjects, selectedProject]
  );

  const allBlockSummaries = useMemo(
    () => getBlockSummaries(rows, isAllProjects ? undefined : selectedProject),
    [rows, isAllProjects, selectedProject]
  );

  const availablePhases = useMemo(
    () => Array.from(new Set(allBlockSummaries.map((b) => b.phase))),
    [allBlockSummaries]
  );

  const activePhaseFilter = availablePhases.includes(phaseFilter) ? phaseFilter : 'ALL';

  const blockSummaries = useMemo(
    () =>
      activePhaseFilter === 'ALL'
        ? allBlockSummaries
        : allBlockSummaries.filter((b) => b.phase === activePhaseFilter),
    [allBlockSummaries, activePhaseFilter]
  );

  const categorySummaries = useMemo(() => getCategorySummaries(projectRows), [projectRows]);
  const statusCounts = useMemo(() => getPaymentStatusCounts(projectRows), [projectRows]);
  const phaseAgeBifurcation = useMemo(
    () => getAgeBifurcationByGroup(projectRows, 'phase'),
    [projectRows]
  );

  const flatsCount = useMemo(
    () => new Set(projectRows.map((r) => r.unit)).size,
    [projectRows]
  );
  const totalEstimate = projectRows.reduce((s, r) => s + r.estimate, 0);
  const totalPaid = projectRows.reduce((s, r) => s + r.paid, 0);
  const totalBalance = projectRows.reduce((s, r) => s + r.balance, 0);
  const partiallyPaidFlats =
    statusCounts.find((s) => s.status === 'Partially Paid')?.flats || 0;
  const notPaidFlats =
    statusCounts.find((s) => s.status === 'Not at All Paid')?.flats || 0;

  const modPct = totalUnits > 0 ? flatsCount / totalUnits : 0;
  const collectedPct = totalEstimate > 0 ? totalPaid / totalEstimate : 0;
  const avgEstPerUnit = flatsCount > 0 ? totalEstimate / flatsCount : 0;
  const avgPaidPerUnit = flatsCount > 0 ? totalPaid / flatsCount : 0;
  const avgBalPerUnit = flatsCount > 0 ? totalBalance / flatsCount : 0;

  const categorySlices = categorySummaries.map((c) => ({
    id: c.category,
    label: c.category,
    value: c.estimate,
    displayValue: formatLakhs(c.estimate),
    sharePct: totalEstimate > 0 ? formatPct(c.estimate / totalEstimate) : '0.0%',
    subLabel: c.flats > 0 ? `avg ${formatInr(c.avgTicket)}/unit` : undefined,
    color: CATEGORY_COLORS[c.category],
  }));

  const statusSlices = statusCounts.map((s) => ({
    id: s.status,
    label: s.status,
    value: s.flats,
    displayValue: formatInt(s.flats),
    sharePct: formatPct(s.share),
    subLabel: s.flats > 0 ? `avg ${formatInr(s.avgEstPerUnit)}/unit` : undefined,
    color: PAYMENT_STATUS_COLORS[s.status],
  }));

  const stackedPhaseItems = phaseSummaries
    .filter((p) => p.estimate > 0 || p.flats > 0)
    .map((p) => ({
      id: p.key,
      label: p.label,
      fullyPaid: p.fullyPaidEst,
      partiallyPaid: p.partiallyPaidEst,
      notPaid: p.notPaidEst,
      received: p.paid,
      balance: p.balance,
      estimate: p.estimate,
      rightText: `${formatLakhs(p.estimate)} · ${formatInt(p.flats)} ${p.flats === 1 ? 'unit' : 'units'}`,
    }));

  const stackedBlockItems = blockSummaries
    .filter((b) => b.estimate > 0 || b.flats > 0)
    .map((b) => ({
      id: b.key,
      label: b.label,
      fullyPaid: b.fullyPaidEst,
      partiallyPaid: b.partiallyPaidEst,
      notPaid: b.notPaidEst,
      received: b.paid,
      balance: b.balance,
      estimate: b.estimate,
      rightText: `${formatLakhs(b.estimate)} · ${formatInt(b.flats)} ${b.flats === 1 ? 'unit' : 'units'}`,
    }));

  const phaseColumns: Array<SummaryColumn<PhaseSummaryRow>> = [
    ...(isAllProjects
      ? [
          {
            key: 'project',
            header: 'Project',
            render: (r: PhaseSummaryRow) => (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPhaseFilter('ALL');
                  onSelectProject(r.project);
                }}
                className="font-medium text-slate-900 dark:text-slate-100 underline decoration-slate-300 dark:decoration-slate-600 underline-offset-2 hover:decoration-emerald-600 dark:hover:decoration-emerald-400 cursor-pointer"
              >
                {r.project}
              </button>
            ),
          } as SummaryColumn<PhaseSummaryRow>,
        ]
      : []),
    {
      key: 'code',
      header: 'Code',
      render: (r) => <span className="font-mono text-[12px] text-slate-500 dark:text-slate-400">{r.code}</span>,
    },
    {
      key: 'phase',
      header: 'Phase',
      render: (r) => <span className="font-medium text-slate-900 dark:text-slate-100">{r.phase}</span>,
    },
    {
      key: 'blocks',
      header: 'Blocks',
      align: 'right',
      render: (r) => formatInt(r.blockCount),
    },
    {
      key: 'overallUnits',
      header: 'Overall Units',
      align: 'right',
      render: (r) => formatInt(r.overallUnits),
    },
    {
      key: 'flats',
      header: 'Modifications taken',
      align: 'right',
      render: (r) => (
        <span className="underline decoration-slate-300 dark:decoration-slate-600 underline-offset-2">{formatInt(r.flats)}</span>
      ),
    },
    {
      key: 'modificationPct',
      header: 'Modifications %',
      align: 'right',
      render: (r) => formatPct(r.modificationPct),
    },
    {
      key: 'estimate',
      header: 'Estimate Amount',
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
      header: 'Avg Est / Unit',
      align: 'right',
      render: (r) => (r.flats > 0 ? formatInr(r.avgEstPerUnit) : '—'),
    },
    {
      key: 'unpaid',
      header: 'Partially / Not Paid',
      align: 'right',
      render: (r) => `${formatInt(r.partiallyPaidFlats)} / ${formatInt(r.notPaidFlats)}`,
    },
  ];

  const blockColumns: Array<SummaryColumn<BlockSummaryRow>> = [
    ...(isAllProjects
      ? [
          {
            key: 'project',
            header: 'Project',
            render: (r: BlockSummaryRow) => (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPhaseFilter('ALL');
                  onSelectProject(r.project);
                }}
                className="font-medium text-slate-900 dark:text-slate-100 underline decoration-slate-300 dark:decoration-slate-600 underline-offset-2 hover:decoration-emerald-600 dark:hover:decoration-emerald-400 cursor-pointer"
              >
                {r.project}
              </button>
            ),
          } as SummaryColumn<BlockSummaryRow>,
          {
            key: 'code',
            header: 'Code',
            render: (r: BlockSummaryRow) => (
              <span className="font-mono text-[12px] text-slate-500 dark:text-slate-400">{r.code}</span>
            ),
          } as SummaryColumn<BlockSummaryRow>,
        ]
      : []),
    {
      key: 'phase',
      header: 'Phase',
      render: (r) => <span className="text-slate-700 dark:text-slate-300">{r.phase}</span>,
    },
    {
      key: 'block',
      header: 'Block',
      render: (r) => (
        <span className="font-medium text-slate-900 dark:text-slate-100">
          {r.block === 'All' || r.block === 'NA' || r.block === '-' ? r.block : `Block ${r.block}`}
        </span>
      ),
    },
    {
      key: 'overallUnits',
      header: 'Overall Units',
      align: 'right',
      render: (r) => formatInt(r.overallUnits),
    },
    {
      key: 'flats',
      header: 'Modifications taken',
      align: 'right',
      render: (r) => (
        <span className="underline decoration-slate-300 dark:decoration-slate-600 underline-offset-2">{formatInt(r.flats)}</span>
      ),
    },
    {
      key: 'modificationPct',
      header: 'Modifications %',
      align: 'right',
      render: (r) => formatPct(r.modificationPct),
    },
    {
      key: 'estimate',
      header: 'Estimate Amount',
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
      header: 'Avg Est / Unit',
      align: 'right',
      render: (r) => (r.flats > 0 ? formatInr(r.avgEstPerUnit) : '—'),
    },
    {
      key: 'unpaid',
      header: 'Partially / Not Paid',
      align: 'right',
      render: (r) => `${formatInt(r.partiallyPaidFlats)} / ${formatInt(r.notPaidFlats)}`,
    },
  ];

  const categoryColumns: Array<SummaryColumn<CategorySummaryRow>> = [
    {
      key: 'category',
      header: 'Category',
      render: (r) => <span className="font-medium text-slate-900 dark:text-slate-100">{r.category}</span>,
    },
    {
      key: 'flats',
      header: 'Units',
      align: 'right',
      render: (r) => (
        <span className="underline decoration-slate-300 dark:decoration-slate-600 underline-offset-2">
          {r.category === 'EV Charger' && r.chargeableFlats < r.flats
            ? `${formatInt(r.flats)} (${formatInt(r.chargeableFlats)} EV)`
            : formatInt(r.flats)}
        </span>
      ),
    },
    {
      key: 'estimate',
      header: 'Estimated',
      align: 'right',
      render: (r) => formatLakhsNumber(r.estimate),
    },
    {
      key: 'paid',
      header: 'Received amount',
      align: 'right',
      render: (r) => formatLakhsNumber(r.paid),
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
      render: (r) => formatLakhsNumber(r.balance),
    },
    {
      key: 'avgTicket',
      header: 'Avg Est / Unit',
      align: 'right',
      render: (r) => formatInr(r.avgTicket),
    },
    {
      key: 'avgPaidPerUnit',
      header: 'Avg Rec / Unit',
      align: 'right',
      render: (r) => formatInr(r.avgPaidPerUnit),
    },
    {
      key: 'avgBalPerUnit',
      header: 'Avg Bal / Unit',
      align: 'right',
      render: (r) => formatInr(r.avgBalPerUnit),
    },
  ];

  const phaseTotals = phaseSummaries.reduce(
    (acc, p) => ({
      blocks: acc.blocks + p.blockCount,
      overallUnits: acc.overallUnits + p.overallUnits,
      flats: acc.flats + p.flats,
      estimate: acc.estimate + p.estimate,
      paid: acc.paid + p.paid,
      balance: acc.balance + p.balance,
      partiallyPaidFlats: acc.partiallyPaidFlats + p.partiallyPaidFlats,
      notPaidFlats: acc.notPaidFlats + p.notPaidFlats,
    }),
    {
      blocks: 0,
      overallUnits: 0,
      flats: 0,
      estimate: 0,
      paid: 0,
      balance: 0,
      partiallyPaidFlats: 0,
      notPaidFlats: 0,
    }
  );

  const blockTotals = blockSummaries.reduce(
    (acc, b) => ({
      overallUnits: acc.overallUnits + b.overallUnits,
      flats: acc.flats + b.flats,
      estimate: acc.estimate + b.estimate,
      paid: acc.paid + b.paid,
      balance: acc.balance + b.balance,
      partiallyPaidFlats: acc.partiallyPaidFlats + b.partiallyPaidFlats,
      notPaidFlats: acc.notPaidFlats + b.notPaidFlats,
    }),
    {
      overallUnits: 0,
      flats: 0,
      estimate: 0,
      paid: 0,
      balance: 0,
      partiallyPaidFlats: 0,
      notPaidFlats: 0,
    }
  );

  const projectNames = summaryUnits.map((s) => s.project);
  const projectCode = !isAllProjects ? PROJECT_PREFIX_MAP[selectedProject] : undefined;

  return (
    <div className="space-y-5">
      {/* Project Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-semibold text-slate-900 dark:text-slate-100">
            {isAllProjects
              ? 'All projects — Phase & block analysis'
              : `${selectedProject}${projectCode ? ` (${projectCode})` : ''} — Phase & block analysis`}
          </h2>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
            {phaseSummaries.length} {phaseSummaries.length === 1 ? 'phase' : 'phases'} · {allBlockSummaries.length}{' '}
            {allBlockSummaries.length === 1 ? 'block' : 'blocks'} · {formatInt(totalUnits)} overall units. Click any figure for the units behind it.
          </p>
        </div>

        <div
          className="flex flex-wrap items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
          role="tablist"
          aria-label="Select project"
        >
          <button
            type="button"
            role="tab"
            aria-selected={isAllProjects}
            onClick={() => {
              setPhaseFilter('ALL');
              onSelectProject('ALL');
            }}
            className={`px-3 py-1.5 text-[12.5px] font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              isAllProjects
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            All projects
          </button>
          {projectNames.map((name) => {
            const active = name === selectedProject;
            return (
              <button
                key={name}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setPhaseFilter('ALL');
                  onSelectProject(name);
                }}
                className={`px-3 py-1.5 text-[12.5px] font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5 KPI Scorecards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <KpiCard
          label="Total Units"
          value={formatInt(totalUnits)}
          subtext={isAllProjects ? `across ${summaryUnits.length} projects` : 'in the project'}
          accent="slate"
        />
        <KpiCard
          label="Units Modifications taken"
          value={formatInt(flatsCount)}
          subtext={`${formatPct(modPct)} of total units`}
          accent="slate"
          onClick={() =>
            onDrillDown({
              title: isAllProjects
                ? 'All projects — Units with extra work'
                : `${selectedProject} — All units with extra work`,
              subtitle: `${formatInt(flatsCount)} units`,
              project: isAllProjects ? undefined : selectedProject,
            })
          }
        />
        <KpiCard
          label="Estimate Amount"
          value={isAllProjects ? formatCrores(totalEstimate) : formatLakhs(totalEstimate)}
          subtext={`all categories · avg ${formatInr(avgEstPerUnit)}/unit`}
          accent="slate"
          onClick={() =>
            onDrillDown({
              title: isAllProjects
                ? 'All projects — All extra work'
                : `${selectedProject} — All extra work`,
              subtitle: `Estimated ${formatLakhs(totalEstimate)} · avg ${formatInr(avgEstPerUnit)}/unit`,
              project: isAllProjects ? undefined : selectedProject,
            })
          }
        />
        <KpiCard
          label="Received amount"
          value={isAllProjects ? formatCrores(totalPaid) : formatLakhs(totalPaid)}
          subtext={`${formatPct(collectedPct)} received · avg ${formatInr(avgPaidPerUnit)}/unit`}
          accent="green"
          onClick={() =>
            onDrillDown({
              title: isAllProjects
                ? 'All projects — Units with payments received (Fully Paid & Partially Paid)'
                : `${selectedProject} — Units with payments received`,
              subtitle: `Received ${formatLakhs(totalPaid)} (${formatPct(collectedPct)}) · avg ${formatInr(avgPaidPerUnit)}/unit`,
              project: isAllProjects ? undefined : selectedProject,
              paymentStatus: 'PaidOrPartial',
            })
          }
        />
        <KpiCard
          label="Balance amount"
          value={isAllProjects ? formatCrores(totalBalance) : formatLakhs(totalBalance)}
          subtext={`${formatInt(partiallyPaidFlats)} partially · ${formatInt(notPaidFlats)} not paid · avg ${formatInr(avgBalPerUnit)}/unit`}
          accent="amber"
          onClick={() =>
            onDrillDown({
              title: isAllProjects
                ? 'All projects — Partially Paid & Not at All Paid units'
                : `${selectedProject} — Partially Paid & Not at All Paid units`,
              subtitle: `${formatInt(partiallyPaidFlats)} Partially Paid · ${formatInt(notPaidFlats)} Not at All Paid · avg ${formatInr(avgBalPerUnit)}/unit`,
              project: isAllProjects ? undefined : selectedProject,
              paymentStatus: 'UnpaidOnly',
            })
          }
        />
      </div>

      {/* 2 Donuts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <DonutChartCard
          title="Work category wise estimates"
          subtitle="₹L (< 1 Cr) and ₹Cr (≥ 1 Cr)"
          centerValue={formatLakhsShort(totalEstimate)}
          centerLabel="estimated"
          slices={categorySlices}
          onSliceClick={(slice) =>
            onDrillDown({
              title: `${isAllProjects ? 'All projects' : selectedProject} · ${slice.label}`,
              subtitle: `Estimated ${slice.displayValue} (${slice.sharePct})`,
              project: isAllProjects ? undefined : selectedProject,
              category: slice.id as WorkCategory,
            })
          }
        />

        <DonutChartCard
          title="Payment status wise unit count"
          subtitle="Fully Paid, Partially Paid & Not at All Paid"
          centerValue={formatInt(flatsCount)}
          centerLabel="units"
          slices={statusSlices}
          onSliceClick={(slice) =>
            onDrillDown({
              title: `${isAllProjects ? 'All projects' : selectedProject} · ${slice.label}`,
              subtitle: `${slice.displayValue} units (${slice.sharePct})`,
              project: isAllProjects ? undefined : selectedProject,
              paymentStatus: slice.id as DsDataRow['paymentStatus'],
            })
          }
        />
      </div>

      {/* Phase-wise Stacked Bar & Summary Table */}
      <StackedBarChartCard
        title={isAllProjects ? 'Payment status by phase (all projects)' : `Payment status by phase — ${selectedProject}`}
        subtitle="Fully Paid, Partially Paid & Not at All Paid · estimate & extra-work units on the right"
        items={stackedPhaseItems}
        onBarClick={(item) => {
          const ph = phaseSummaries.find((p) => p.key === item.id);
          if (!ph) return;
          onDrillDown({
            title: `${ph.project} · ${ph.phase}`,
            subtitle: `${formatInt(ph.overallUnits)} units · ${ph.flats} modifications · Est ${formatLakhs(ph.estimate)} · Bal ${formatLakhs(ph.balance)}`,
            project: ph.project,
            phase: ph.phase,
          });
        }}
      />

      <SummaryTableCard
        title={isAllProjects ? 'Phase-wise analysis across all projects' : `Phase-wise summary — ${selectedProject}`}
        subtitle="Overall units, modifications taken, and payment status by phase"
        columns={phaseColumns}
        rows={phaseSummaries}
        rowKey={(r) => r.key}
        footerRow={
          <>
            <tr className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {isAllProjects && <td className="py-2.5 px-2.5">Sub-Total / Total</td>}
              <td className="py-2.5 px-2.5 text-slate-500 dark:text-slate-400">
                {isAllProjects ? '—' : projectCode || '—'}
              </td>
              <td className="py-2.5 px-2.5">{isAllProjects ? 'All phases' : 'Sub-Total'}</td>
              <td className="py-2.5 px-2.5 text-right">{formatInt(phaseTotals.blocks)}</td>
              <td className="py-2.5 px-2.5 text-right">{formatInt(phaseTotals.overallUnits)}</td>
              <td className="py-2.5 px-2.5 text-right">{formatInt(phaseTotals.flats)}</td>
              <td className="py-2.5 px-2.5 text-right">
                {formatPct(phaseTotals.overallUnits > 0 ? phaseTotals.flats / phaseTotals.overallUnits : 0)}
              </td>
              <td className="py-2.5 px-2.5 text-right">{formatInr(phaseTotals.estimate)}</td>
              <td className="py-2.5 px-2.5 text-right">{formatInr(phaseTotals.paid)}</td>
              <td className="py-2.5 px-2.5 text-right">
                <CollectedCell pct={phaseTotals.estimate > 0 ? phaseTotals.paid / phaseTotals.estimate : 0} />
              </td>
              <td className="py-2.5 px-2.5 text-right">{formatInr(phaseTotals.balance)}</td>
              <td className="py-2.5 px-2.5 text-right">
                {phaseTotals.flats > 0 ? formatInr(phaseTotals.estimate / phaseTotals.flats) : '—'}
              </td>
              <td className="py-2.5 px-2.5 text-right">
                {formatInt(phaseTotals.partiallyPaidFlats)} / {formatInt(phaseTotals.notPaidFlats)}
              </td>
            </tr>
            {phaseTotals.flats > 0 && (
              <tr className="text-[12.5px] font-medium text-slate-600 dark:text-slate-300 tabular-nums border-t border-slate-200 dark:border-slate-700/70">
                {isAllProjects && <td className="py-2 px-2.5 font-semibold">Avg / Unit</td>}
                <td className="py-2 px-2.5">—</td>
                <td className="py-2 px-2.5">{isAllProjects ? 'Per modified unit' : 'Avg / Unit'}</td>
                <td className="py-2 px-2.5 text-right">—</td>
                <td className="py-2 px-2.5 text-right">—</td>
                <td className="py-2 px-2.5 text-right">—</td>
                <td className="py-2 px-2.5 text-right">—</td>
                <td className="py-2 px-2.5 text-right font-semibold text-slate-900 dark:text-slate-100">
                  {formatInr(phaseTotals.estimate / phaseTotals.flats)}
                </td>
                <td className="py-2 px-2.5 text-right font-semibold text-[#248A5A] dark:text-emerald-400">
                  {formatInr(phaseTotals.paid / phaseTotals.flats)}
                </td>
                <td className="py-2 px-2.5 text-right">—</td>
                <td className="py-2 px-2.5 text-right font-semibold text-[#D98A22] dark:text-amber-400">
                  {formatInr(phaseTotals.balance / phaseTotals.flats)}
                </td>
                <td className="py-2 px-2.5 text-right">—</td>
                <td className="py-2 px-2.5 text-right">—</td>
              </tr>
            )}
          </>
        }
        onRowClick={(r) =>
          onDrillDown({
            title: `${r.project} · ${r.phase}`,
            subtitle: `${formatInt(r.overallUnits)} units · ${r.flats} modifications · Est ${formatLakhs(r.estimate)} · Bal ${formatLakhs(r.balance)}`,
            project: r.project,
            phase: r.phase,
          })
        }
      />

      {/* Block-wise Analysis with Phase Filter */}
      {availablePhases.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="text-[13px] font-medium text-slate-700 dark:text-slate-300">
            Filter block-wise analysis by phase
          </div>
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
            role="tablist"
            aria-label="Filter blocks by phase"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activePhaseFilter === 'ALL'}
              onClick={() => setPhaseFilter('ALL')}
              className={`px-2.5 py-1 text-[12px] font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                activePhaseFilter === 'ALL'
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              All phases ({allBlockSummaries.length})
            </button>
            {availablePhases.map((ph) => {
              const active = activePhaseFilter === ph;
              const count = allBlockSummaries.filter((b) => b.phase === ph).length;
              return (
                <button
                  key={ph}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPhaseFilter(ph)}
                  className={`px-2.5 py-1 text-[12px] font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {ph} ({count})
                </button>
              );
            })}
          </div>
        </div>
      )}

      <StackedBarChartCard
        title={isAllProjects ? 'Payment status by block (all projects)' : `Payment status by block — ${selectedProject}`}
        subtitle="Fully Paid, Partially Paid & Not at All Paid · estimate & extra-work units on the right"
        items={stackedBlockItems}
        onBarClick={(item) => {
          const blk = blockSummaries.find((b) => b.key === item.id);
          if (!blk) return;
          onDrillDown({
            title: `${blk.project} · ${blk.phase} · Block ${blk.block}`,
            subtitle: `${formatInt(blk.overallUnits)} units · ${blk.flats} modifications · Est ${formatLakhs(blk.estimate)} · Bal ${formatLakhs(blk.balance)}`,
            project: blk.project,
            phase: blk.phase,
            block: blk.block,
          });
        }}
      />

      {/* Block-wise & Category-wise Summary Tables */}
      <SummaryTableCard
        title={
          isAllProjects
            ? 'Block-wise analysis across all projects'
            : `Block-wise summary — ${selectedProject}`
        }
        subtitle="Follows master Project → Code → Phase → Block → Overall Units hierarchy"
        columns={blockColumns}
        rows={blockSummaries}
        rowKey={(r) => r.key}
        footerRow={
          <>
            <tr className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {isAllProjects && (
                <>
                  <td className="py-2.5 px-2.5">Total</td>
                  <td className="py-2.5 px-2.5 text-slate-500 dark:text-slate-400">—</td>
                </>
              )}
              <td className="py-2.5 px-2.5">{activePhaseFilter === 'ALL' ? 'All phases' : activePhaseFilter}</td>
              <td className="py-2.5 px-2.5">{isAllProjects ? `${blockSummaries.length} blocks` : 'Sub-Total'}</td>
              <td className="py-2.5 px-2.5 text-right">{formatInt(blockTotals.overallUnits)}</td>
              <td className="py-2.5 px-2.5 text-right">{formatInt(blockTotals.flats)}</td>
              <td className="py-2.5 px-2.5 text-right">
                {formatPct(blockTotals.overallUnits > 0 ? blockTotals.flats / blockTotals.overallUnits : 0)}
              </td>
              <td className="py-2.5 px-2.5 text-right">{formatInr(blockTotals.estimate)}</td>
              <td className="py-2.5 px-2.5 text-right">{formatInr(blockTotals.paid)}</td>
              <td className="py-2.5 px-2.5 text-right">
                <CollectedCell pct={blockTotals.estimate > 0 ? blockTotals.paid / blockTotals.estimate : 0} />
              </td>
              <td className="py-2.5 px-2.5 text-right">{formatInr(blockTotals.balance)}</td>
              <td className="py-2.5 px-2.5 text-right">
                {blockTotals.flats > 0 ? formatInr(blockTotals.estimate / blockTotals.flats) : '—'}
              </td>
              <td className="py-2.5 px-2.5 text-right">
                {formatInt(blockTotals.partiallyPaidFlats)} / {formatInt(blockTotals.notPaidFlats)}
              </td>
            </tr>
            {blockTotals.flats > 0 && (
              <tr className="text-[12.5px] font-medium text-slate-600 dark:text-slate-300 tabular-nums border-t border-slate-200 dark:border-slate-700/70">
                {isAllProjects && (
                  <>
                    <td className="py-2 px-2.5 font-semibold">Avg / Unit</td>
                    <td className="py-2 px-2.5">—</td>
                  </>
                )}
                <td className="py-2 px-2.5">{isAllProjects ? 'Per modified unit' : 'Avg / Unit'}</td>
                <td className="py-2 px-2.5">—</td>
                <td className="py-2 px-2.5 text-right">—</td>
                <td className="py-2 px-2.5 text-right">—</td>
                <td className="py-2 px-2.5 text-right">—</td>
                <td className="py-2 px-2.5 text-right font-semibold text-slate-900 dark:text-slate-100">
                  {formatInr(blockTotals.estimate / blockTotals.flats)}
                </td>
                <td className="py-2 px-2.5 text-right font-semibold text-[#248A5A] dark:text-emerald-400">
                  {formatInr(blockTotals.paid / blockTotals.flats)}
                </td>
                <td className="py-2 px-2.5 text-right">—</td>
                <td className="py-2 px-2.5 text-right font-semibold text-[#D98A22] dark:text-amber-400">
                  {formatInr(blockTotals.balance / blockTotals.flats)}
                </td>
                <td className="py-2 px-2.5 text-right">—</td>
                <td className="py-2 px-2.5 text-right">—</td>
              </tr>
            )}
          </>
        }
        onRowClick={(r) =>
          onDrillDown({
            title: `${r.project} · ${r.phase} · Block ${r.block}`,
            subtitle: `${formatInt(r.overallUnits)} units · ${r.flats} modifications · Est ${formatLakhs(r.estimate)} · Bal ${formatLakhs(r.balance)} · Avg ${formatInr(r.avgEstPerUnit)}/unit`,
            project: r.project,
            phase: r.phase,
            block: r.block,
          })
        }
      />

      <SummaryTableCard
        title={isAllProjects ? 'Category-wise summary (all projects)' : `Category-wise summary — ${selectedProject}`}
        subtitle="Amounts in ₹L (< 1 Cr) and ₹Cr (≥ 1 Cr) · includes Average per Unit for Estimated, Received, and Balance"
        columns={categoryColumns}
        rows={categorySummaries}
        rowKey={(r) => r.category}
        footerRow={
          <tr className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            <td className="py-2.5 px-2.5">Overall ({formatInt(flatsCount)} unique units)</td>
            <td className="py-2.5 px-2.5 text-right">{formatInt(flatsCount)}</td>
            <td className="py-2.5 px-2.5 text-right">{formatLakhsNumber(totalEstimate)}</td>
            <td className="py-2.5 px-2.5 text-right">{formatLakhsNumber(totalPaid)}</td>
            <td className="py-2.5 px-2.5 text-right">
              <CollectedCell pct={collectedPct} />
            </td>
            <td className="py-2.5 px-2.5 text-right">{formatLakhsNumber(totalBalance)}</td>
            <td className="py-2.5 px-2.5 text-right">{formatInr(avgEstPerUnit)}</td>
            <td className="py-2.5 px-2.5 text-right text-[#248A5A] dark:text-emerald-400">{formatInr(avgPaidPerUnit)}</td>
            <td className="py-2.5 px-2.5 text-right text-[#D98A22] dark:text-amber-400">{formatInr(avgBalPerUnit)}</td>
          </tr>
        }
        onRowClick={(r) =>
          onDrillDown({
            title: `${isAllProjects ? 'All projects' : selectedProject} · ${r.category}`,
            subtitle: `${r.flats} units · Est ${formatLakhs(r.estimate)} · Bal ${formatLakhs(r.balance)} · Avg ${formatInr(r.avgTicket)}/unit`,
            project: isAllProjects ? undefined : selectedProject,
            category: r.category,
          })
        }
      />

      {phaseAgeBifurcation.length > 0 && (
        <SummaryTableCard<AgeBifurcationRow>
          title={
            isAllProjects
              ? 'Balance amount by phase & days since estimate (all projects)'
              : `Balance amount by phase & days since estimate — ${selectedProject}`
          }
          subtitle="Partially Paid & Not at All Paid balances bifurcated into 0–30, 30–90, 90–180, and > 180 days since estimate"
          columns={[
            {
              key: 'label',
              header: 'Project · Phase',
              render: (r) => <span className="font-medium text-slate-900 dark:text-slate-100">{r.label}</span>,
            },
            {
              key: 'unpaidFlats',
              header: 'Partial / Not Paid',
              align: 'right',
              render: (r) => formatInt(r.unpaidFlats),
            },
            {
              key: 'b0_30',
              header: '0–30 days',
              align: 'right',
              render: (r) =>
                r.b0_30Flats > 0 ? `${formatInr(r.b0_30Bal)} (${r.b0_30Flats})` : '—',
            },
            {
              key: 'b30_90',
              header: '30–90 days',
              align: 'right',
              render: (r) =>
                r.b30_90Flats > 0 ? `${formatInr(r.b30_90Bal)} (${r.b30_90Flats})` : '—',
            },
            {
              key: 'b90_180',
              header: '90–180 days',
              align: 'right',
              render: (r) =>
                r.b90_180Flats > 0 ? (
                  <span className="text-[#D98A22] dark:text-amber-400">
                    {formatInr(r.b90_180Bal)} ({r.b90_180Flats})
                  </span>
                ) : (
                  '—'
                ),
            },
            {
              key: 'b180Plus',
              header: '> 180 days',
              align: 'right',
              render: (r) =>
                r.b180PlusFlats > 0 ? (
                  <span className="text-[#B83B2B] dark:text-red-400 font-medium">
                    {formatInr(r.b180PlusBal)} ({r.b180PlusFlats})
                  </span>
                ) : (
                  '—'
                ),
            },
            {
              key: 'totalBalance',
              header: 'Total balance',
              align: 'right',
              render: (r) => <span className="font-semibold">{formatInr(r.totalBalance)}</span>,
            },
            {
              key: 'avgBal',
              header: 'Avg / Unit',
              align: 'right',
              render: (r) => formatInr(r.avgBalPerUnit),
            },
          ]}
          rows={phaseAgeBifurcation}
          rowKey={(r) => r.key}
          footerRow={(() => {
            const sumFlats = phaseAgeBifurcation.reduce((s, r) => s + r.unpaidFlats, 0);
            const s0_30 = phaseAgeBifurcation.reduce((s, r) => s + r.b0_30Bal, 0);
            const s30_90 = phaseAgeBifurcation.reduce((s, r) => s + r.b30_90Bal, 0);
            const s90_180 = phaseAgeBifurcation.reduce((s, r) => s + r.b90_180Bal, 0);
            const s180 = phaseAgeBifurcation.reduce((s, r) => s + r.b180PlusBal, 0);
            const sTot = phaseAgeBifurcation.reduce((s, r) => s + r.totalBalance, 0);
            return (
              <tr className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                <td className="py-2.5 px-2.5">Total</td>
                <td className="py-2.5 px-2.5 text-right">{formatInt(sumFlats)}</td>
                <td className="py-2.5 px-2.5 text-right">{formatInr(s0_30)}</td>
                <td className="py-2.5 px-2.5 text-right">{formatInr(s30_90)}</td>
                <td className="py-2.5 px-2.5 text-right text-[#D98A22] dark:text-amber-400">{formatInr(s90_180)}</td>
                <td className="py-2.5 px-2.5 text-right text-[#B83B2B] dark:text-red-400">{formatInr(s180)}</td>
                <td className="py-2.5 px-2.5 text-right">{formatInr(sTot)}</td>
                <td className="py-2.5 px-2.5 text-right">{sumFlats > 0 ? formatInr(sTot / sumFlats) : '—'}</td>
              </tr>
            );
          })()}
          onRowClick={(r) =>
            onDrillDown({
              title: `${r.label} — Balance amount ageing`,
              subtitle: `${formatInt(r.unpaidFlats)} partial/not paid units · ${formatInr(r.totalBalance)}`,
              project: r.project,
              phase: r.phase,
              paymentStatus: 'UnpaidOnly',
            })
          }
        />
      )}
    </div>
  );
};
