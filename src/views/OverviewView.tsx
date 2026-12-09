import React from 'react';
import {
  CATEGORY_COLORS,
  PAYMENT_STATUS_COLORS,
} from '../data/referenceTargets';
import {
  DrillDownFilter,
  DsDataRow,
  ProjectSummaryMeta,
  WorkCategory,
} from '../types/dashboard';
import {
  AgeBucketSummaryRow,
  getAgeBucketSummaries,
  getCategorySummaries,
  getPaymentStatusCounts,
  getProjectSummaries,
  ProjectSummaryRow,
  CategorySummaryRow,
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

interface OverviewViewProps {
  rows: DsDataRow[];
  summaryUnits: ProjectSummaryMeta[];
  onDrillDown: (filter: DrillDownFilter) => void;
  onSelectProject: (project: string) => void;
  onSelectCategory: (category: WorkCategory) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  rows,
  summaryUnits,
  onDrillDown,
  onSelectProject,
  onSelectCategory,
}) => {
  const projectSummaries = getProjectSummaries(rows, summaryUnits);
  const categorySummaries = getCategorySummaries(rows);
  const statusCounts = getPaymentStatusCounts(rows);
  const ageBucketSummaries = getAgeBucketSummaries(rows);

  const totalUnits = summaryUnits.reduce((s, p) => s + p.overallUnits, 0);
  const totalFlats = projectSummaries.reduce((s, p) => s + p.flats, 0);
  const totalEstimate = projectSummaries.reduce((s, p) => s + p.estimate, 0);
  const totalPaid = projectSummaries.reduce((s, p) => s + p.paid, 0);
  const totalBalance = projectSummaries.reduce((s, p) => s + p.balance, 0);

  const partiallyPaidFlats =
    statusCounts.find((s) => s.status === 'Partially Paid')?.flats || 0;
  const notPaidFlats =
    statusCounts.find((s) => s.status === 'Not at All Paid')?.flats || 0;

  const modPct = totalUnits > 0 ? totalFlats / totalUnits : 0;
  const collectedPct = totalEstimate > 0 ? totalPaid / totalEstimate : 0;
  const avgEstPerUnit = totalFlats > 0 ? totalEstimate / totalFlats : 0;
  const avgPaidPerUnit = totalFlats > 0 ? totalPaid / totalFlats : 0;
  const avgBalPerUnit = totalFlats > 0 ? totalBalance / totalFlats : 0;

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

  const sortedProjectsByEst = [...projectSummaries].sort((a, b) => b.estimate - a.estimate);
  const stackedProjectItems = sortedProjectsByEst.map((p) => ({
    id: p.project,
    label: p.project,
    fullyPaid: p.fullyPaidEst,
    partiallyPaid: p.partiallyPaidEst,
    notPaid: p.notPaidEst,
    received: p.paid,
    balance: p.balance,
    estimate: p.estimate,
    rightText: `${formatLakhs(p.estimate)} · ${formatPct(p.collectedPct)} received`,
  }));

  const projectColumns: Array<SummaryColumn<ProjectSummaryRow>> = [
    {
      key: 'slNo',
      header: 'Sl.No',
      align: 'right',
      render: (r) => <span className="text-slate-500 dark:text-slate-400">{r.slNo}</span>,
    },
    {
      key: 'project',
      header: 'Project',
      render: (r) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectProject(r.project);
          }}
          className="font-medium text-slate-900 dark:text-slate-100 underline decoration-slate-300 dark:decoration-slate-600 underline-offset-2 hover:decoration-emerald-600 dark:hover:decoration-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-400 cursor-pointer"
        >
          {r.project}
        </button>
      ),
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
      render: (r) => formatInr(r.avgEstPerUnit),
    },
  ];

  const categoryColumns: Array<SummaryColumn<CategorySummaryRow>> = [
    {
      key: 'category',
      header: 'Category',
      render: (r) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectCategory(r.category);
          }}
          className="font-medium text-slate-900 dark:text-slate-100 underline decoration-slate-300 dark:decoration-slate-600 underline-offset-2 hover:decoration-emerald-600 dark:hover:decoration-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-400 cursor-pointer"
        >
          {r.category}
        </button>
      ),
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

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[19px] font-semibold text-slate-900 dark:text-slate-100">Organization overview</h2>
        <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
          All projects. Click any underlined number, card, slice or bar to open the unit-level list and export it.
        </p>
      </div>

      {/* 5 KPI Scorecards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5">
        <KpiCard
          label="Total Units"
          value={formatInt(totalUnits)}
          subtext={`across ${summaryUnits.length} projects`}
          accent="slate"
        />
        <KpiCard
          label="Units Modifications taken"
          value={formatInt(totalFlats)}
          subtext={`${formatPct(modPct)} of total units`}
          accent="slate"
          onClick={() =>
            onDrillDown({
              title: 'All units with extra work',
              subtitle: `${formatInt(totalFlats)} units across ${summaryUnits.length} projects`,
            })
          }
        />
        <KpiCard
          label="Estimate Amount"
          value={formatCrores(totalEstimate)}
          subtext={`all work categories · avg ${formatInr(avgEstPerUnit)}/unit`}
          accent="slate"
          onClick={() =>
            onDrillDown({
              title: 'All estimated extra work',
              subtitle: `${formatInt(totalFlats)} units · ${formatCrores(totalEstimate)} · avg ${formatInr(avgEstPerUnit)}/unit`,
            })
          }
        />
        <KpiCard
          label="Received amount"
          value={formatCrores(totalPaid)}
          subtext={`${formatPct(collectedPct)} received · avg ${formatInr(avgPaidPerUnit)}/unit`}
          accent="green"
          onClick={() =>
            onDrillDown({
              title: 'Units with payments received (Fully Paid & Partially Paid)',
              subtitle: `${formatCrores(totalPaid)} received (${formatPct(collectedPct)}) · avg ${formatInr(avgPaidPerUnit)}/unit`,
              paymentStatus: 'PaidOrPartial',
            })
          }
        />
        <KpiCard
          label="Balance amount"
          value={formatCrores(totalBalance)}
          subtext={`${formatInt(partiallyPaidFlats)} partially · ${formatInt(notPaidFlats)} not paid · avg ${formatInr(avgBalPerUnit)}/unit`}
          accent="amber"
          onClick={() =>
            onDrillDown({
              title: 'Partially Paid & Not at All Paid units',
              subtitle: `${formatInt(partiallyPaidFlats)} Partially Paid · ${formatInt(notPaidFlats)} Not at All Paid · avg ${formatInr(avgBalPerUnit)}/unit`,
              paymentStatus: 'UnpaidOnly',
            })
          }
        />
      </div>

      {/* 2 Donuts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <DonutChartCard
          title="Work category wise estimates"
          subtitle="₹L (< 1 Cr) and ₹Cr (≥ 1 Cr) · click a slice or row for the units"
          centerValue={formatLakhsShort(totalEstimate)}
          centerLabel="estimated"
          slices={categorySlices}
          onSliceClick={(slice) =>
            onDrillDown({
              title: `${slice.label} — All projects`,
              subtitle: `Estimated ${slice.displayValue} (${slice.sharePct})`,
              category: slice.id as WorkCategory,
            })
          }
        />

        <DonutChartCard
          title="Payment status wise unit count"
          subtitle="Fully Paid, Partially Paid & Not at All Paid"
          centerValue={formatInt(totalFlats)}
          centerLabel="units"
          slices={statusSlices}
          onSliceClick={(slice) =>
            onDrillDown({
              title: `${slice.label} units — All projects`,
              subtitle: `${slice.displayValue} units (${slice.sharePct})`,
              paymentStatus: slice.id as DsDataRow['paymentStatus'],
            })
          }
        />
      </div>

      {/* Stacked Bar */}
      <StackedBarChartCard
        title="Payment status by project — Fully Paid, Partially Paid & Not at All Paid"
        subtitle="Largest estimate first · share received on the right"
        items={stackedProjectItems}
        onBarClick={(item) =>
          onDrillDown({
            title: `${item.label} — Unit-level detail`,
            subtitle: `Est ${formatLakhs(item.estimate)} · Received ${formatLakhs(item.received)} · Balance ${formatLakhs(item.balance)}`,
            project: item.id,
          })
        }
      />

      {/* Project Summary & Category Summary Tables */}
      <SummaryTableCard
        title="Project summary — All Projects Customization Payment Details Since April, 2024"
        subtitle="Follows connected Google Sheet structure · click a project name for its dashboard or a row for unit-level detail"
        columns={projectColumns}
        rows={projectSummaries}
        rowKey={(r) => r.project}
        footerRow={
          <tr className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            <td className="py-2.5 px-2.5 text-right text-slate-500 dark:text-slate-400">—</td>
            <td className="py-2.5 px-2.5">Total</td>
            <td className="py-2.5 px-2.5 text-right">{formatInr(totalEstimate)}</td>
            <td className="py-2.5 px-2.5 text-right">{formatInr(totalPaid)}</td>
            <td className="py-2.5 px-2.5 text-right">
              <CollectedCell pct={collectedPct} />
            </td>
            <td className="py-2.5 px-2.5 text-right">{formatInr(totalBalance)}</td>
            <td className="py-2.5 px-2.5 text-right">{formatInr(avgEstPerUnit)}</td>
          </tr>
        }
        onRowClick={(r) =>
          onDrillDown({
            title: `${r.project} — Unit-level detail`,
            subtitle: `${r.flats} units · Est ${formatLakhs(r.estimate)} · Bal ${formatLakhs(r.balance)} · Avg ${formatInr(r.avgEstPerUnit)}/unit`,
            project: r.project,
          })
        }
      />

      <SummaryTableCard
        title="Work category summary"
        subtitle="Amounts in ₹L (< 1 Cr) and ₹Cr (≥ 1 Cr) · EV Charger Avg/Unit is per chargeable EV unit (excluding waived EV (M))"
        columns={categoryColumns}
        rows={categorySummaries}
        rowKey={(r) => r.category}
        footerRow={
          <tr className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            <td className="py-2.5 px-2.5">Overall ({formatInt(totalFlats)} unique units)</td>
            <td className="py-2.5 px-2.5 text-right">{formatInt(totalFlats)}</td>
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
            title: `${r.category} — Unit-level detail`,
            subtitle: `${r.flats} units · Est ${formatLakhs(r.estimate)} · Bal ${formatLakhs(r.balance)} · Avg ${formatInr(r.avgTicket)}/unit`,
            category: r.category,
          })
        }
      />

      <SummaryTableCard<AgeBucketSummaryRow>
        title="Estimate & balance ageing — Days since estimate"
        subtitle="Bifurcated by days elapsed since estimate sent (0–30 days, 30–90 days, 90–180 days, > 180 days) · click any row for unit-level detail"
        columns={[
          {
            key: 'label',
            header: 'Days since estimate',
            render: (r) => <span className="font-medium text-slate-900 dark:text-slate-100">{r.label}</span>,
          },
          {
            key: 'flats',
            header: 'Total units',
            align: 'right',
            render: (r) => formatInt(r.flats),
          },
          {
            key: 'unpaid',
            header: 'Partially / Not Paid',
            align: 'right',
            render: (r) => `${formatInt(r.partiallyPaidFlats)} / ${formatInt(r.notPaidFlats)}`,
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
            render: (r) => <span className="text-[#248A5A] dark:text-emerald-400">{formatInr(r.paid)}</span>,
          },
          {
            key: 'unpaidBalance',
            header: 'Balance amount',
            align: 'right',
            render: (r) => <span className="font-semibold text-[#D98A22] dark:text-amber-400">{formatInr(r.unpaidBalance)}</span>,
          },
          {
            key: 'avgBalPerUnit',
            header: 'Avg Bal / Unit',
            align: 'right',
            render: (r) => (r.unpaidFlats > 0 ? formatInr(r.avgBalPerUnit) : '—'),
          },
          {
            key: 'share',
            header: 'Balance share',
            align: 'right',
            render: (r) => formatPct(r.shareOfBalance),
          },
        ]}
        rows={ageBucketSummaries}
        rowKey={(r) => r.key}
        footerRow={(() => {
          const sumFlats = ageBucketSummaries.reduce((s, r) => s + r.flats, 0);
          const sumPart = ageBucketSummaries.reduce((s, r) => s + r.partiallyPaidFlats, 0);
          const sumNot = ageBucketSummaries.reduce((s, r) => s + r.notPaidFlats, 0);
          const sumUnpaid = sumPart + sumNot;
          const sumEst = ageBucketSummaries.reduce((s, r) => s + r.estimate, 0);
          const sumPaid = ageBucketSummaries.reduce((s, r) => s + r.paid, 0);
          const sumUnpaidBal = ageBucketSummaries.reduce((s, r) => s + r.unpaidBalance, 0);
          return (
            <tr className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              <td className="py-2.5 px-2.5">Total</td>
              <td className="py-2.5 px-2.5 text-right">{formatInt(sumFlats)}</td>
              <td className="py-2.5 px-2.5 text-right">{formatInt(sumPart)} / {formatInt(sumNot)}</td>
              <td className="py-2.5 px-2.5 text-right">{formatInr(sumEst)}</td>
              <td className="py-2.5 px-2.5 text-right text-[#248A5A] dark:text-emerald-400">{formatInr(sumPaid)}</td>
              <td className="py-2.5 px-2.5 text-right text-[#D98A22] dark:text-amber-400">{formatInr(sumUnpaidBal)}</td>
              <td className="py-2.5 px-2.5 text-right">{sumUnpaid > 0 ? formatInr(sumUnpaidBal / sumUnpaid) : '—'}</td>
              <td className="py-2.5 px-2.5 text-right">100.0%</td>
            </tr>
          );
        })()}
        onRowClick={(r) =>
          onDrillDown({
            title: `Days since estimate: ${r.label}`,
            subtitle: `${formatInt(r.flats)} units · ${formatInt(r.unpaidFlats)} partial/not paid · Balance amount ${formatInr(r.unpaidBalance)}`,
            ageBucket: r.key,
          })
        }
      />
    </div>
  );
};
