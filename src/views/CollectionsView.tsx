import React, { useMemo, useState } from 'react';
import {
  PAYMENT_MODE_COLORS,
  REFERENCE_DATE_STR,
} from '../data/referenceTargets';
import { getTodayIsoDate } from '../utils/csv';
import { DrillDownFilter, DsDataRow, FlatAggregate, PaymentMode } from '../types/dashboard';
import {
  AgeBifurcationRow,
  AgeBucketSummaryRow,
  getAgeBifurcationByGroup,
  getAgeBucketSummaries,
  getAgeGroup4Label,
  getCollectionsMetrics,
} from '../utils/aggregations';
import {
  formatInr,
  formatInt,
  formatLakhs,
  formatLakhsShort,
  formatPct,
} from '../utils/formatters';
import { PhaseBlockBarChartCard } from '../components/PhaseBlockBarChartCard';
import { DonutChartCard } from '../components/DonutChartCard';
import { KpiCard } from '../components/KpiCard';
import { SummaryColumn, SummaryTableCard } from '../components/SummaryTableCard';
import { MonthlyPoint, TrendLineChartCard } from '../components/TrendLineChartCard';

interface CollectionsViewProps {
  rows: DsDataRow[];
  isCustomData: boolean;
  onDrillDown: (filter: DrillDownFilter) => void;
}

export const CollectionsView: React.FC<CollectionsViewProps> = ({
  rows,
  isCustomData,
  onDrillDown,
}) => {
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');

  const projectList = useMemo(
    () => Array.from(new Set(rows.map((r) => r.project))),
    [rows]
  );

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (projectFilter !== 'ALL' && r.project !== projectFilter) return false;
      if (dateFrom && r.sentDate && r.sentDate < dateFrom) return false;
      if (dateTo && r.sentDate && r.sentDate > dateTo) return false;
      return true;
    });
  }, [rows, projectFilter, dateFrom, dateTo]);

  const referenceDateStr = isCustomData ? getTodayIsoDate() : REFERENCE_DATE_STR;
  const metrics = useMemo(
    () => getCollectionsMetrics(filteredRows, referenceDateStr),
    [filteredRows, referenceDateStr]
  );
  const ageBucketSummaries = useMemo(
    () => getAgeBucketSummaries(filteredRows),
    [filteredRows]
  );
  const projectAgeBifurcation = useMemo(
    () => getAgeBifurcationByGroup(filteredRows, 'project'),
    [filteredRows]
  );

  const trendPoints: MonthlyPoint[] = useMemo(() => {
    const monthMap = new Map<string, { est: number; rec: number }>();
    for (const r of filteredRows) {
      if (r.sentDate) {
        const m = r.sentDate.slice(0, 7);
        const cur = monthMap.get(m) || { est: 0, rec: 0 };
        cur.est += r.estimate;
        monthMap.set(m, cur);
      }
      if (r.receivedDate && r.paid > 0) {
        const m = r.receivedDate.slice(0, 7);
        const cur = monthMap.get(m) || { est: 0, rec: 0 };
        cur.rec += r.paid;
        monthMap.set(m, cur);
      }
    }
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return Array.from(monthMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([m, v]) => {
        const [y, mo] = m.split('-').map(Number);
        const label = y && mo ? `${months[mo - 1]} '${String(y).slice(2)}` : m;
        return {
          month: m,
          label,
          estL: v.est / 100000,
          recL: v.rec / 100000,
        };
      });
  }, [filteredRows]);

  const paymentModeSlices = metrics.paymentModes.map((m) => ({
    id: m.mode,
    label: m.mode,
    value: m.amount,
    displayValue: formatLakhs(m.amount),
    sharePct: formatPct(m.share),
    subLabel: m.flats > 0 ? `avg ${formatInr(m.avgPerUnit)}/unit` : undefined,
    color: PAYMENT_MODE_COLORS[m.mode],
  }));

  const top15Count = metrics.top15Pending.length;
  const top15TotalEst = metrics.top15Pending.reduce((s, r) => s + r.estimate, 0);
  const top15TotalPaid = metrics.top15Pending.reduce((s, r) => s + r.paid, 0);
  const top15TotalBal = metrics.top15Pending.reduce((s, r) => s + r.balance, 0);

  const top15Columns: Array<SummaryColumn<FlatAggregate>> = [
    {
      key: 'unit',
      header: 'Unit',
      render: (r) => (
        <span className="font-mono text-[12.5px] font-medium text-slate-900 dark:text-slate-100 underline decoration-slate-300 dark:decoration-slate-600 underline-offset-2">
          {r.unit}
        </span>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (r) => r.customer,
    },
    {
      key: 'project',
      header: 'Project',
      render: (r) => r.project,
    },
    {
      key: 'status',
      header: 'Payment status',
      render: (r) => (
        <span
          className={
            r.paymentStatus === 'Partially Paid'
              ? 'text-[#D98A22] dark:text-amber-400 font-medium'
              : 'text-[#B83B2B] dark:text-red-400 font-medium'
          }
        >
          {r.paymentStatus}
        </span>
      ),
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
      key: 'balance',
      header: 'Balance amount',
      align: 'right',
      render: (r) => (
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          {formatInr(r.balance)}
        </span>
      ),
    },
    {
      key: 'daysSinceSent',
      header: 'Days since sent',
      align: 'right',
      render: (r) => (
        <span
          className={
            r.daysSinceSent > 90
              ? 'font-semibold text-[#B83B2B] dark:text-red-400'
              : 'text-slate-700 dark:text-slate-300'
          }
        >
          {formatInt(r.daysSinceSent)}
        </span>
      ),
    },
    {
      key: 'ageCategory',
      header: 'Age category',
      render: (r) => {
        const label = getAgeGroup4Label(r.daysSinceSent);
        return (
          <span
            className={
              r.daysSinceSent > 180
                ? 'text-[#B83B2B] dark:text-red-400 font-medium'
                : r.daysSinceSent > 90
                  ? 'text-[#D98A22] dark:text-amber-400 font-medium'
                  : 'text-slate-600 dark:text-slate-400'
            }
          >
            {label}
          </span>
        );
      },
    },
  ];

  const hasFilters = projectFilter !== 'ALL' || Boolean(dateFrom) || Boolean(dateTo);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-semibold text-slate-900 dark:text-slate-100">
            Collections &amp; ageing
          </h2>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
            Where follow-up is needed across phases, blocks, and collection turnaround.
          </p>
        </div>

        {/* Optional Sent_Date & Project filter controls */}
        <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
          <select
            aria-label="Filter by project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
          >
            <option value="ALL">All projects</option>
            {projectList.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1 text-slate-600 dark:text-slate-400">
            <span>Sent from</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="text-slate-800 dark:text-slate-100 bg-transparent focus:outline-none dark:[color-scheme:dark]"
            />
          </label>

          <label className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1 text-slate-600 dark:text-slate-400">
            <span>to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="text-slate-800 dark:text-slate-100 bg-transparent focus:outline-none dark:[color-scheme:dark]"
            />
          </label>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setProjectFilter('ALL');
                setDateFrom('');
                setDateTo('');
              }}
              className="px-2.5 py-1.5 text-[12px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 underline underline-offset-2 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* 4 KPI Scorecards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Received, last 30 days"
          value={formatLakhs(metrics.collectedLast30)}
          subtext={`from ${formatInt(metrics.collectedLast30Flats)} units · avg ${formatInr(metrics.avgCollectedLast30PerUnit)}/unit`}
          accent="green"
          onClick={() =>
            onDrillDown({
              title: 'Received in the last 30 days',
              subtitle: `${formatInt(metrics.collectedLast30Flats)} units · ${formatLakhs(metrics.collectedLast30)} · avg ${formatInr(metrics.avgCollectedLast30PerUnit)}/unit`,
              project: projectFilter !== 'ALL' ? projectFilter : undefined,
              last30DaysPaidOnly: true,
            })
          }
        />
        <KpiCard
          label="Balance amount"
          value={formatLakhs(metrics.netBalance)}
          subtext={`${formatInt(metrics.partiallyPaidFlatsCount)} partially · ${formatInt(metrics.notPaidFlatsCount)} not paid · gross ${formatLakhs(metrics.pendingBalance)} · avg ${formatInr(metrics.avgNetBalancePerUnit)}/unit`}
          accent="amber"
          onClick={() =>
            onDrillDown({
              title: 'Partially Paid & Not at All Paid units',
              subtitle: `${formatInt(metrics.partiallyPaidFlatsCount)} Partially Paid · ${formatInt(metrics.notPaidFlatsCount)} Not at All Paid · net ${formatLakhs(metrics.netBalance)} (gross ${formatLakhs(metrics.pendingBalance)})`,
              project: projectFilter !== 'ALL' ? projectFilter : undefined,
              paymentStatus: 'UnpaidOnly',
            })
          }
        />
        <KpiCard
          label="Overdue beyond 90 days"
          value={formatLakhs(metrics.overdueBalance)}
          subtext={`${formatInt(metrics.overdueFlatsCount)} units to chase · avg ${formatInr(metrics.avgOverduePerUnit)}/unit`}
          accent="amber"
          onClick={() =>
            onDrillDown({
              title: 'Overdue beyond 90 days',
              subtitle: `${formatInt(metrics.overdueFlatsCount)} units to chase · ${formatLakhs(metrics.overdueBalance)} · avg ${formatInr(metrics.avgOverduePerUnit)}/unit`,
              project: projectFilter !== 'ALL' ? projectFilter : undefined,
              paymentStatus: 'UnpaidOnly',
              ageBucket: '90+',
            })
          }
        />
        <KpiCard
          label="Average time to collect"
          value={`${metrics.avgDaysToCollect} days`}
          subtext="estimate sent → Fully Paid receipt"
          accent="slate"
          onClick={() =>
            onDrillDown({
              title: 'Fully Paid units — Collection turnaround',
              subtitle: `Average ${metrics.avgDaysToCollect} days from estimate sent to receipt`,
              project: projectFilter !== 'ALL' ? projectFilter : undefined,
              paymentStatus: 'Fully Paid',
            })
          }
        />
      </div>

      {/* Estimates raised vs received by month */}
      <TrendLineChartCard
        title="Estimates raised vs amounts received, by month"
        subtitle="Click a month for the units with activity in it"
        points={trendPoints}
        onMonthClick={(pt) =>
          onDrillDown({
            title: `Activity in ${pt.label}`,
            subtitle: `Units with estimates sent or payments received in ${pt.label}`,
            project: projectFilter !== 'ALL' ? projectFilter : undefined,
            monthKey: pt.month,
          })
        }
      />

      {/* Receipts by payment mode + Ageing summary by days since estimate */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <DonutChartCard
          title="Receipts by payment mode"
          subtitle="Amount received & average per unit"
          centerValue={formatLakhsShort(metrics.totalPaidAll)}
          centerLabel="received"
          slices={paymentModeSlices}
          onSliceClick={(slice) =>
            onDrillDown({
              title: `Receipts via ${slice.label}`,
              subtitle: `${slice.displayValue} (${slice.sharePct} of collections)${slice.subLabel ? ` · ${slice.subLabel}` : ''}`,
              project: projectFilter !== 'ALL' ? projectFilter : undefined,
              paymentMode: slice.id as PaymentMode,
            })
          }
        />

        <SummaryTableCard<AgeBucketSummaryRow>
          title="Ageing summary — Days since estimate"
          subtitle="Bifurcated into 0–30, 30–90, 90–180, and > 180 days · click row for units"
          columns={[
            {
              key: 'label',
              header: 'Days since estimate',
              render: (r) => (
                <span className="font-medium text-slate-900 dark:text-slate-100">{r.label}</span>
              ),
            },
            {
              key: 'flats',
              header: 'Units',
              align: 'right',
              render: (r) => formatInt(r.flats),
            },
            {
              key: 'unpaid',
              header: 'P / N',
              align: 'right',
              render: (r) => `${formatInt(r.partiallyPaidFlats)} / ${formatInt(r.notPaidFlats)}`,
            },
            {
              key: 'unpaidBalance',
              header: 'Balance amount',
              align: 'right',
              render: (r) => (
                <span className="font-semibold text-[#D98A22] dark:text-amber-400">
                  {formatInr(r.unpaidBalance)}
                </span>
              ),
            },
            {
              key: 'avgBalPerUnit',
              header: 'Avg / Unit',
              align: 'right',
              render: (r) => (r.unpaidFlats > 0 ? formatInr(r.avgBalPerUnit) : '—'),
            },
            {
              key: 'share',
              header: 'Share',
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
            const sumBal = ageBucketSummaries.reduce((s, r) => s + r.unpaidBalance, 0);
            return (
              <tr className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                <td className="py-2.5 px-2.5">Total</td>
                <td className="py-2.5 px-2.5 text-right">{formatInt(sumFlats)}</td>
                <td className="py-2.5 px-2.5 text-right">
                  {formatInt(sumPart)} / {formatInt(sumNot)}
                </td>
                <td className="py-2.5 px-2.5 text-right text-[#D98A22] dark:text-amber-400">
                  {formatInr(sumBal)}
                </td>
                <td className="py-2.5 px-2.5 text-right">
                  {sumUnpaid > 0 ? formatInr(sumBal / sumUnpaid) : '—'}
                </td>
                <td className="py-2.5 px-2.5 text-right">100.0%</td>
              </tr>
            );
          })()}
          onRowClick={(r) =>
            onDrillDown({
              title: `Days since estimate: ${r.label}`,
              subtitle: `${formatInt(r.flats)} units · ${formatInt(r.unpaidFlats)} partial/not paid · Balance amount ${formatInr(r.unpaidBalance)}`,
              project: projectFilter !== 'ALL' ? projectFilter : undefined,
              ageBucket: r.key,
            })
          }
        />
      </div>

      {/* Balance amount by phase & block (Full width so blocks are clearly visible) */}
      <PhaseBlockBarChartCard
        phases={metrics.pendingByPhase}
        blocks={metrics.pendingByBlock}
        onPhaseClick={(p) =>
          onDrillDown({
            title: `Partially Paid & Not at All Paid — ${p.label}`,
            subtitle: `${formatInt(p.partiallyPaidFlats)} Partially Paid, ${formatInt(p.notPaidFlats)} Not at All Paid · ${formatLakhs(p.balance)} balance · avg ${formatInr(p.avgBalancePerUnit ?? 0)}/unit`,
            project: p.project,
            phase: p.phase,
            paymentStatus: 'UnpaidOnly',
          })
        }
        onBlockClick={(b) =>
          onDrillDown({
            title: `Partially Paid & Not at All Paid — ${b.label}`,
            subtitle: `${formatInt(b.partiallyPaidFlats)} Partially Paid, ${formatInt(b.notPaidFlats)} Not at All Paid · ${formatLakhs(b.balance)} balance · avg ${formatInr(b.avgBalancePerUnit ?? 0)}/unit`,
            project: b.project,
            phase: b.phase,
            block: b.block,
            paymentStatus: 'UnpaidOnly',
          })
        }
      />

      {/* Balance amount by project & days since estimate */}
      {projectAgeBifurcation.length > 0 && (
        <SummaryTableCard<AgeBifurcationRow>
          title="Balance amount by project & days since estimate"
          subtitle="Partially Paid & Not at All Paid balances bifurcated into 0–30, 30–90, 90–180, and > 180 days · click row for unit-level detail"
          columns={[
            {
              key: 'label',
              header: 'Project',
              render: (r) => (
                <span className="font-medium text-slate-900 dark:text-slate-100">{r.label}</span>
              ),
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
          rows={projectAgeBifurcation}
          rowKey={(r) => r.key}
          footerRow={(() => {
            const sumFlats = projectAgeBifurcation.reduce((s, r) => s + r.unpaidFlats, 0);
            const s0_30 = projectAgeBifurcation.reduce((s, r) => s + r.b0_30Bal, 0);
            const s30_90 = projectAgeBifurcation.reduce((s, r) => s + r.b30_90Bal, 0);
            const s90_180 = projectAgeBifurcation.reduce((s, r) => s + r.b90_180Bal, 0);
            const s180 = projectAgeBifurcation.reduce((s, r) => s + r.b180PlusBal, 0);
            const sTot = projectAgeBifurcation.reduce((s, r) => s + r.totalBalance, 0);
            return (
              <tr className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                <td className="py-2.5 px-2.5">Total</td>
                <td className="py-2.5 px-2.5 text-right">{formatInt(sumFlats)}</td>
                <td className="py-2.5 px-2.5 text-right">{formatInr(s0_30)}</td>
                <td className="py-2.5 px-2.5 text-right">{formatInr(s30_90)}</td>
                <td className="py-2.5 px-2.5 text-right text-[#D98A22] dark:text-amber-400">
                  {formatInr(s90_180)}
                </td>
                <td className="py-2.5 px-2.5 text-right text-[#B83B2B] dark:text-red-400">
                  {formatInr(s180)}
                </td>
                <td className="py-2.5 px-2.5 text-right">{formatInr(sTot)}</td>
                <td className="py-2.5 px-2.5 text-right">
                  {sumFlats > 0 ? formatInr(sTot / sumFlats) : '—'}
                </td>
              </tr>
            );
          })()}
          onRowClick={(r) =>
            onDrillDown({
              title: `${r.project} — Balance amount ageing`,
              subtitle: `${formatInt(r.unpaidFlats)} partial/not paid units · Total balance ${formatInr(r.totalBalance)} · Avg ${formatInr(r.avgBalPerUnit)}/unit`,
              project: r.project,
              paymentStatus: 'UnpaidOnly',
            })
          }
        />
      )}

      {/* Top 15 Partially Paid & Not at All Paid balances */}
      <SummaryTableCard
        title="Top 15 Partially Paid & Not at All Paid balances"
        subtitle="Customers to follow up first · includes Total and Avg / Unit · click any row for category breakdown"
        columns={top15Columns}
        rows={metrics.top15Pending}
        rowKey={(r) => r.unit}
        footerRow={
          <>
            <tr className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              <td className="py-2.5 px-2.5">Total (Top {top15Count})</td>
              <td className="py-2.5 px-2.5">—</td>
              <td className="py-2.5 px-2.5">—</td>
              <td className="py-2.5 px-2.5">—</td>
              <td className="py-2.5 px-2.5 text-right">{formatInr(top15TotalEst)}</td>
              <td className="py-2.5 px-2.5 text-right text-[#248A5A] dark:text-emerald-400">
                {formatInr(top15TotalPaid)}
              </td>
              <td className="py-2.5 px-2.5 text-right text-[#D98A22] dark:text-amber-400">
                {formatInr(top15TotalBal)}
              </td>
              <td className="py-2.5 px-2.5 text-right">—</td>
              <td className="py-2.5 px-2.5">—</td>
            </tr>
            {top15Count > 0 && (
              <tr className="text-[12.5px] font-medium text-slate-600 dark:text-slate-300 tabular-nums border-t border-slate-200 dark:border-slate-700/70">
                <td className="py-2 px-2.5 font-semibold">Avg / Unit (Top {top15Count})</td>
                <td className="py-2 px-2.5 text-slate-500 dark:text-slate-400">
                  All balance units avg: {formatInr(metrics.avgPendingBalancePerUnit)}
                </td>
                <td className="py-2 px-2.5">—</td>
                <td className="py-2 px-2.5">—</td>
                <td className="py-2 px-2.5 text-right font-semibold text-slate-900 dark:text-slate-100">
                  {formatInr(top15TotalEst / top15Count)}
                </td>
                <td className="py-2 px-2.5 text-right font-semibold text-[#248A5A] dark:text-emerald-400">
                  {formatInr(top15TotalPaid / top15Count)}
                </td>
                <td className="py-2 px-2.5 text-right font-semibold text-[#D98A22] dark:text-amber-400">
                  {formatInr(top15TotalBal / top15Count)}
                </td>
                <td className="py-2 px-2.5 text-right">—</td>
                <td className="py-2 px-2.5">—</td>
              </tr>
            )}
          </>
        }
        onRowClick={(r) =>
          onDrillDown({
            title: `${r.unit} · ${r.customer}`,
            subtitle: `${r.project} · ${r.paymentStatus} · ${formatInr(r.balance)} · ${r.daysSinceSent} days since sent`,
            unit: r.unit,
          })
        }
      />
    </div>
  );
};
