import { jsPDF } from 'jspdf';
import {
  REFERENCE_DATE_LABEL,
  WORK_CATEGORIES,
} from '../data/referenceTargets';
import { DsDataRow, EvSummaryData, ProjectSummaryMeta } from '../types/dashboard';
import {
  getAgeBifurcationByGroup,
  getAgeBucketSummaries,
  getAgeGroup4Label,
  getBlockSummaries,
  getCategorySummaries,
  getCollectionsMetrics,
  getEvBreakdown,
  getPaymentStatusCounts,
  getPhaseSummaries,
  getProjectSummaries,
} from './aggregations';
import { formatInt, formatPct } from './formatters';

function formatPdfCompact(amountInr: number): string {
  const abs = Math.abs(amountInr);
  const sign = amountInr < 0 ? '-' : '';
  if (abs >= 10_000_000) {
    return `${sign}Rs. ${(abs / 10_000_000).toFixed(2)} Cr`;
  }
  return `${sign}Rs. ${(abs / 100_000).toFixed(2)}L`;
}

function formatPdfInr(amountInr: number): string {
  const rounded = Math.round(amountInr);
  if (rounded < 0) {
    return `-Rs. ${Math.abs(rounded).toLocaleString('en-IN')}`;
  }
  return `Rs. ${rounded.toLocaleString('en-IN')}`;
}

interface PdfCol {
  header: string;
  width: number;
  align?: 'left' | 'right';
}

export function exportCompleteDashboardPdf(
  rows: DsDataRow[],
  summaryUnits: ProjectSummaryMeta[],
  isCustomData: boolean,
  evSummary?: EvSummaryData | null
) {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 297;
  const pageH = 210;
  const margin = 12;
  const contentW = pageW - margin * 2;
  let y = 20;

  const drawPageChrome = (sectionTitle: string, subtitle: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(sectionTitle, margin, 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Extra Work & Customization Dashboard · ${isCustomData ? 'synced data' : 'sample data'} · ${REFERENCE_DATE_LABEL}`,
      pageW - margin,
      11,
      { align: 'right' }
    );

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.4);
    doc.line(margin, 13.5, pageW - margin, 13.5);

    if (subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(subtitle, margin, 18.5);
      y = 22.5;
    } else {
      y = 18;
    }
  };

  const addNewPage = (sectionTitle: string, subtitle = '') => {
    doc.addPage();
    drawPageChrome(sectionTitle, subtitle);
  };

  const ensureSpace = (neededMm: number, sectionTitle: string) => {
    if (y + neededMm > pageH - 12) {
      addNewPage(sectionTitle);
    }
  };

  const drawKpiCards = (
    cards: Array<{ label: string; value: string; subtext: string; accent?: 'green' | 'amber' | 'slate' }>
  ) => {
    const gap = 3;
    const cardW = (contentW - gap * (cards.length - 1)) / cards.length;
    const cardH = 19;

    cards.forEach((c, i) => {
      const x = margin + i * (cardW + gap);
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.roundedRect(x, y, cardW, cardH, 1.5, 1.5, 'FD');

      if (c.accent === 'green') doc.setDrawColor(36, 138, 90);
      else if (c.accent === 'amber') doc.setDrawColor(217, 138, 34);
      else doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.7);
      doc.line(x + 0.5, y + 0.3, x + cardW - 0.5, y + 0.3);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(c.label, x + 2.5, y + 5.2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text(c.value, x + 2.5, y + 11.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      doc.text(c.subtext, x + 2.5, y + 16.5, { maxWidth: cardW - 5 });
    });

    y += cardH + 5;
  };

  const drawStackedBars = (
    title: string,
    items: Array<{
      label: string;
      fullyPaid: number;
      partiallyPaid: number;
      notPaid: number;
      estimate: number;
      rightText: string;
    }>,
    sectionTitle: string
  ) => {
    const rowH = 5.2;
    const boxH = 12 + items.length * rowH;
    ensureSpace(boxH + 3, sectionTitle);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.roundedRect(margin, y, contentW, boxH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(title, margin + 3, y + 5.5);

    // 3-status Legend
    doc.setFillColor(36, 138, 90);
    doc.rect(pageW - margin - 76, y + 3.2, 2.5, 2.5, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    doc.text('Fully Paid', pageW - margin - 72.5, y + 5.3);

    doc.setFillColor(217, 138, 34);
    doc.rect(pageW - margin - 52, y + 3.2, 2.5, 2.5, 'F');
    doc.text('Partially Paid', pageW - margin - 48.5, y + 5.3);

    doc.setFillColor(184, 59, 43);
    doc.rect(pageW - margin - 24, y + 3.2, 2.5, 2.5, 'F');
    doc.text('Not at All Paid', pageW - margin - 20.5, y + 5.3);

    const maxEst = Math.max(1, ...items.map((d) => d.estimate));
    const labelW = 36;
    const rightW = 42;
    const barMaxW = contentW - labelW - rightW - 10;

    let ry = y + 9.5;
    for (const item of items) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(51, 65, 85);
      doc.text(item.label, margin + 3, ry + 3.2, { maxWidth: labelW - 2 });

      const totalW = Math.max(0.8, (item.estimate / maxEst) * barMaxW);
      const denom = Math.max(1, item.fullyPaid + item.partiallyPaid + item.notPaid);
      const fullW = item.fullyPaid > 0 ? (item.fullyPaid / denom) * totalW : 0;
      const partW = item.partiallyPaid > 0 ? (item.partiallyPaid / denom) * totalW : 0;
      const notW = item.notPaid > 0 ? (item.notPaid / denom) * totalW : 0;
      const bx = margin + 3 + labelW;

      let curX = bx;
      if (fullW > 0.2) {
        doc.setFillColor(36, 138, 90);
        doc.rect(curX, ry + 0.8, fullW, 2.8, 'F');
        curX += fullW + 0.25;
      }
      if (partW > 0.2) {
        doc.setFillColor(217, 138, 34);
        doc.rect(curX, ry + 0.8, partW, 2.8, 'F');
        curX += partW + 0.25;
      }
      if (notW > 0.2) {
        doc.setFillColor(184, 59, 43);
        doc.rect(curX, ry + 0.8, notW, 2.8, 'F');
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(30, 41, 59);
      doc.text(item.rightText, pageW - margin - 3, ry + 3.2, { align: 'right' });

      ry += rowH;
    }

    y += boxH + 4.5;
  };

  const drawTable = (
    title: string,
    cols: PdfCol[],
    dataRows: string[][],
    sectionTitle: string,
    boxX = margin,
    boxW = contentW
  ) => {
    const rowH = 5.6;
    const headerH = 7;
    const titleH = 8;

    ensureSpace(titleH + headerH + Math.min(dataRows.length, 4) * rowH + 4, sectionTitle);

    const startY = y;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(title, boxX + 2, y + 4.5);
    y += titleH;

    const drawHeader = () => {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.rect(boxX, y, boxW, headerH, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);

      let cx = boxX + 2.5;
      const totalColW = cols.reduce((s, c) => s + c.width, 0);
      const scale = (boxW - 5) / totalColW;

      for (const col of cols) {
        const w = col.width * scale;
        if (col.align === 'right') {
          doc.text(col.header, cx + w - 1, y + 4.6, { align: 'right' });
        } else {
          doc.text(col.header, cx + 1, y + 4.6);
        }
        cx += w;
      }
      y += headerH;
    };

    drawHeader();

    const totalColW = cols.reduce((s, c) => s + c.width, 0);
    const scale = (boxW - 5) / totalColW;

    dataRows.forEach((r, idx) => {
      if (y + rowH > pageH - 12) {
        addNewPage(sectionTitle);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(15, 23, 42);
        doc.text(`${title} (cont.)`, boxX + 2, y + 4);
        y += 6.5;
        drawHeader();
      }

      if (idx % 2 === 1) {
        doc.setFillColor(250, 251, 253);
        doc.rect(boxX, y, boxW, rowH, 'F');
      }
      doc.setDrawColor(241, 245, 249);
      doc.line(boxX, y + rowH, boxX + boxW, y + rowH);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(30, 41, 59);

      let cx = boxX + 2.5;
      cols.forEach((col, cIdx) => {
        const w = col.width * scale;
        const val = r[cIdx] ?? '';
        if (col.align === 'right') {
          doc.text(val, cx + w - 1, y + 4, { align: 'right' });
        } else {
          doc.text(val, cx + 1, y + 4, { maxWidth: w - 2 });
        }
        cx += w;
      });
      y += rowH;
    });

    if (y > startY) {
      y += 4;
    }
  };

  // =========================================================================
  // 1. OVERVIEW SECTION
  // =========================================================================
  const projectSummaries = getProjectSummaries(rows, summaryUnits);
  const categorySummaries = getCategorySummaries(rows);
  const statusCounts = getPaymentStatusCounts(rows);

  const totalUnits = summaryUnits.reduce((s, p) => s + p.overallUnits, 0);
  const totalFlats = projectSummaries.reduce((s, p) => s + p.flats, 0);
  const totalEst = projectSummaries.reduce((s, p) => s + p.estimate, 0);
  const totalPaid = projectSummaries.reduce((s, p) => s + p.paid, 0);
  const totalBal = projectSummaries.reduce((s, p) => s + p.balance, 0);
  const partiallyPaidFlats =
    statusCounts.find((s) => s.status === 'Partially Paid')?.flats || 0;
  const notPaidFlats =
    statusCounts.find((s) => s.status === 'Not at All Paid')?.flats || 0;

  const avgEstPerUnit = totalFlats > 0 ? totalEst / totalFlats : 0;
  const avgPaidPerUnit = totalFlats > 0 ? totalPaid / totalFlats : 0;
  const avgBalPerUnit = totalFlats > 0 ? totalBal / totalFlats : 0;

  drawPageChrome(
    'Overview · Organization summary — all projects',
    `${formatPdfCompact(totalBal)} balance amount across ${formatInt(totalFlats)} units (${formatPct(totalEst > 0 ? totalPaid / totalEst : 0)} received · avg ${formatPdfInr(avgEstPerUnit)}/unit).`
  );

  drawKpiCards([
    { label: 'Total Units', value: formatInt(totalUnits), subtext: `across ${summaryUnits.length} projects`, accent: 'slate' },
    { label: 'Units Modifications taken', value: formatInt(totalFlats), subtext: `${formatPct(totalUnits > 0 ? totalFlats / totalUnits : 0)} of total units`, accent: 'slate' },
    { label: 'Estimate Amount', value: formatPdfCompact(totalEst), subtext: `avg ${formatPdfInr(avgEstPerUnit)}/unit`, accent: 'slate' },
    { label: 'Received amount', value: formatPdfCompact(totalPaid), subtext: `${formatPct(totalEst > 0 ? totalPaid / totalEst : 0)} received · avg ${formatPdfInr(avgPaidPerUnit)}/unit`, accent: 'green' },
    { label: 'Balance amount', value: formatPdfCompact(totalBal), subtext: `${formatInt(partiallyPaidFlats)} partial · ${formatInt(notPaidFlats)} not paid · avg ${formatPdfInr(avgBalPerUnit)}/unit`, accent: 'amber' },
  ]);

  const sortedProjects = [...projectSummaries].sort((a, b) => b.estimate - a.estimate);
  drawStackedBars(
    'Payment status by project — Fully Paid, Partially Paid & Not at All Paid',
    sortedProjects.map((p) => ({
      label: p.project,
      fullyPaid: p.fullyPaidEst,
      partiallyPaid: p.partiallyPaidEst,
      notPaid: p.notPaidEst,
      estimate: p.estimate,
      rightText: `${formatPdfCompact(p.estimate)} · ${formatPct(p.collectedPct)} received`,
    })),
    'Overview · Organization summary'
  );

  drawTable(
    'Payment status wise unit count',
    [
      { header: 'Payment status', width: 55 },
      { header: 'Units', width: 20, align: 'right' },
      { header: 'Share', width: 20, align: 'right' },
      { header: 'Estimated', width: 32, align: 'right' },
      { header: 'Balance amount', width: 32, align: 'right' },
      { header: 'Avg Est / Unit', width: 30, align: 'right' },
    ],
    statusCounts.map((s) => [
      s.status,
      formatInt(s.flats),
      formatPct(s.share),
      formatPdfInr(s.estimate),
      formatPdfInr(s.balance),
      s.flats > 0 ? formatPdfInr(s.avgEstPerUnit) : '-',
    ]),
    'Overview · Organization summary'
  );

  addNewPage('Overview · Summary tables', 'Project-wise and Work Category summaries with Avg / Unit');

  drawTable(
    'Project summary — All Projects Customization Payment Details Since April, 2024',
    [
      { header: 'Sl.No', width: 14, align: 'right' },
      { header: 'Project', width: 38 },
      { header: 'Estimate Amount', width: 36, align: 'right' },
      { header: 'Received amount', width: 36, align: 'right' },
      { header: 'Received %', width: 24, align: 'right' },
      { header: 'Balance amount', width: 34, align: 'right' },
      { header: 'Avg Est / Unit', width: 30, align: 'right' },
    ],
    [
      ...projectSummaries.map((p) => [
        String(p.slNo),
        p.project,
        formatPdfInr(p.estimate),
        formatPdfInr(p.paid),
        formatPct(p.collectedPct),
        formatPdfInr(p.balance),
        p.flats > 0 ? formatPdfInr(p.avgEstPerUnit) : '-',
      ]),
      [
        '-',
        'Total',
        formatPdfInr(totalEst),
        formatPdfInr(totalPaid),
        formatPct(totalEst > 0 ? totalPaid / totalEst : 0),
        formatPdfInr(totalBal),
        formatPdfInr(avgEstPerUnit),
      ],
    ],
    'Overview · Summary tables'
  );

  drawTable(
    'Work category summary',
    [
      { header: 'Category', width: 52 },
      { header: 'Units', width: 26, align: 'right' },
      { header: 'Estimated', width: 26, align: 'right' },
      { header: 'Received amount', width: 26, align: 'right' },
      { header: 'Received %', width: 18, align: 'right' },
      { header: 'Balance amount', width: 26, align: 'right' },
      { header: 'Avg Est / Unit', width: 25, align: 'right' },
      { header: 'Avg Rec / Unit', width: 25, align: 'right' },
      { header: 'Avg Bal / Unit', width: 25, align: 'right' },
    ],
    [
      ...categorySummaries.map((c) => [
        c.category,
        c.category === 'EV Charger' && c.chargeableFlats < c.flats
          ? `${formatInt(c.flats)} (${formatInt(c.chargeableFlats)} EV)`
          : formatInt(c.flats),
        formatPdfCompact(c.estimate),
        formatPdfCompact(c.paid),
        formatPct(c.collectedPct),
        formatPdfCompact(c.balance),
        formatPdfInr(c.avgTicket),
        formatPdfInr(c.avgPaidPerUnit),
        formatPdfInr(c.avgBalPerUnit),
      ]),
      [
        `Overall (${formatInt(totalFlats)} unique units)`,
        formatInt(totalFlats),
        formatPdfCompact(totalEst),
        formatPdfCompact(totalPaid),
        formatPct(totalEst > 0 ? totalPaid / totalEst : 0),
        formatPdfCompact(totalBal),
        formatPdfInr(avgEstPerUnit),
        formatPdfInr(avgPaidPerUnit),
        formatPdfInr(avgBalPerUnit),
      ],
    ],
    'Overview · Summary tables'
  );

  const ageBuckets = getAgeBucketSummaries(rows);
  const ageTotalFlats = ageBuckets.reduce((s, r) => s + r.flats, 0);
  const ageTotalPart = ageBuckets.reduce((s, r) => s + r.partiallyPaidFlats, 0);
  const ageTotalNot = ageBuckets.reduce((s, r) => s + r.notPaidFlats, 0);
  const ageTotalUnpaid = ageTotalPart + ageTotalNot;
  const ageTotalEst = ageBuckets.reduce((s, r) => s + r.estimate, 0);
  const ageTotalPaid = ageBuckets.reduce((s, r) => s + r.paid, 0);
  const ageTotalBal = ageBuckets.reduce((s, r) => s + r.unpaidBalance, 0);

  drawTable(
    'Estimate & balance ageing — Days since estimate',
    [
      { header: 'Days since estimate', width: 34 },
      { header: 'Total units', width: 22, align: 'right' },
      { header: 'Partial / Not Paid', width: 28, align: 'right' },
      { header: 'Estimated', width: 30, align: 'right' },
      { header: 'Received amount', width: 30, align: 'right' },
      { header: 'Balance amount', width: 30, align: 'right' },
      { header: 'Avg Bal / Unit', width: 28, align: 'right' },
      { header: 'Balance share', width: 22, align: 'right' },
    ],
    [
      ...ageBuckets.map((b) => [
        b.label,
        formatInt(b.flats),
        `${formatInt(b.partiallyPaidFlats)} / ${formatInt(b.notPaidFlats)}`,
        formatPdfInr(b.estimate),
        formatPdfInr(b.paid),
        formatPdfInr(b.unpaidBalance),
        b.unpaidFlats > 0 ? formatPdfInr(b.avgBalPerUnit) : '-',
        formatPct(b.shareOfBalance),
      ]),
      [
        'Total',
        formatInt(ageTotalFlats),
        `${formatInt(ageTotalPart)} / ${formatInt(ageTotalNot)}`,
        formatPdfInr(ageTotalEst),
        formatPdfInr(ageTotalPaid),
        formatPdfInr(ageTotalBal),
        ageTotalUnpaid > 0 ? formatPdfInr(ageTotalBal / ageTotalUnpaid) : '-',
        '100.0%',
      ],
    ],
    'Overview · Summary tables'
  );

  // =========================================================================
  // 2. ALL PROJECTS — PHASE & BLOCK ANALYSIS + PER-PROJECT VIEWS
  // =========================================================================
  const allPhases = getPhaseSummaries(rows);
  const allBlocks = getBlockSummaries(rows);
  addNewPage('All projects · Phase & block analysis', 'Master hierarchy breakdown across all units with Avg / Unit');

  const allPhaseTotals = allPhases.reduce(
    (a, p) => ({
      blocks: a.blocks + p.blockCount,
      units: a.units + p.overallUnits,
      flats: a.flats + p.flats,
      est: a.est + p.estimate,
      paid: a.paid + p.paid,
      bal: a.bal + p.balance,
      part: a.part + p.partiallyPaidFlats,
      not: a.not + p.notPaidFlats,
    }),
    { blocks: 0, units: 0, flats: 0, est: 0, paid: 0, bal: 0, part: 0, not: 0 }
  );

  drawTable(
    'Phase-wise analysis — All projects',
    [
      { header: 'Project', width: 24 },
      { header: 'Code', width: 12 },
      { header: 'Phase', width: 16 },
      { header: 'Blocks', width: 12, align: 'right' },
      { header: 'Overall Units', width: 18, align: 'right' },
      { header: 'Modifications', width: 18, align: 'right' },
      { header: 'Mod %', width: 13, align: 'right' },
      { header: 'Estimate Amount', width: 24, align: 'right' },
      { header: 'Received amount', width: 24, align: 'right' },
      { header: 'Received %', width: 15, align: 'right' },
      { header: 'Balance amount', width: 22, align: 'right' },
      { header: 'Avg Est / Unit', width: 22, align: 'right' },
      { header: 'Partial / Not Paid', width: 20, align: 'right' },
    ],
    [
      ...allPhases.map((p) => [
        p.project,
        p.code,
        p.phase,
        formatInt(p.blockCount),
        formatInt(p.overallUnits),
        formatInt(p.flats),
        formatPct(p.modificationPct),
        formatPdfInr(p.estimate),
        formatPdfInr(p.paid),
        formatPct(p.collectedPct),
        formatPdfInr(p.balance),
        p.flats > 0 ? formatPdfInr(p.avgEstPerUnit) : '-',
        `${formatInt(p.partiallyPaidFlats)} / ${formatInt(p.notPaidFlats)}`,
      ]),
      [
        'Total',
        '-',
        'All phases',
        formatInt(allPhaseTotals.blocks),
        formatInt(allPhaseTotals.units),
        formatInt(allPhaseTotals.flats),
        formatPct(allPhaseTotals.units > 0 ? allPhaseTotals.flats / allPhaseTotals.units : 0),
        formatPdfInr(allPhaseTotals.est),
        formatPdfInr(allPhaseTotals.paid),
        formatPct(allPhaseTotals.est > 0 ? allPhaseTotals.paid / allPhaseTotals.est : 0),
        formatPdfInr(allPhaseTotals.bal),
        allPhaseTotals.flats > 0 ? formatPdfInr(allPhaseTotals.est / allPhaseTotals.flats) : '-',
        `${formatInt(allPhaseTotals.part)} / ${formatInt(allPhaseTotals.not)}`,
      ],
      [
        'Avg / Unit',
        '-',
        'Per unit',
        '-',
        '-',
        '-',
        '-',
        allPhaseTotals.flats > 0 ? formatPdfInr(allPhaseTotals.est / allPhaseTotals.flats) : '-',
        allPhaseTotals.flats > 0 ? formatPdfInr(allPhaseTotals.paid / allPhaseTotals.flats) : '-',
        '-',
        allPhaseTotals.flats > 0 ? formatPdfInr(allPhaseTotals.bal / allPhaseTotals.flats) : '-',
        '-',
        '-',
      ],
    ],
    'All projects · Phase & block analysis'
  );

  const allBlockTotals = allBlocks.reduce(
    (a, b) => ({
      units: a.units + b.overallUnits,
      flats: a.flats + b.flats,
      est: a.est + b.estimate,
      paid: a.paid + b.paid,
      bal: a.bal + b.balance,
      part: a.part + b.partiallyPaidFlats,
      not: a.not + b.notPaidFlats,
    }),
    { units: 0, flats: 0, est: 0, paid: 0, bal: 0, part: 0, not: 0 }
  );

  drawTable(
    'Block-wise analysis — All projects',
    [
      { header: 'Project', width: 22 },
      { header: 'Code', width: 12 },
      { header: 'Phase', width: 16 },
      { header: 'Block', width: 13 },
      { header: 'Overall Units', width: 18, align: 'right' },
      { header: 'Modifications', width: 18, align: 'right' },
      { header: 'Mod %', width: 13, align: 'right' },
      { header: 'Estimate Amount', width: 24, align: 'right' },
      { header: 'Received amount', width: 24, align: 'right' },
      { header: 'Received %', width: 15, align: 'right' },
      { header: 'Balance amount', width: 22, align: 'right' },
      { header: 'Avg Est / Unit', width: 22, align: 'right' },
      { header: 'Partial / Not Paid', width: 20, align: 'right' },
    ],
    [
      ...allBlocks.map((b) => [
        b.project,
        b.code,
        b.phase,
        b.block,
        formatInt(b.overallUnits),
        formatInt(b.flats),
        formatPct(b.modificationPct),
        formatPdfInr(b.estimate),
        formatPdfInr(b.paid),
        formatPct(b.collectedPct),
        formatPdfInr(b.balance),
        b.flats > 0 ? formatPdfInr(b.avgEstPerUnit) : '-',
        `${formatInt(b.partiallyPaidFlats)} / ${formatInt(b.notPaidFlats)}`,
      ]),
      [
        'Total',
        '-',
        'All phases',
        `${allBlocks.length} blocks`,
        formatInt(allBlockTotals.units),
        formatInt(allBlockTotals.flats),
        formatPct(allBlockTotals.units > 0 ? allBlockTotals.flats / allBlockTotals.units : 0),
        formatPdfInr(allBlockTotals.est),
        formatPdfInr(allBlockTotals.paid),
        formatPct(allBlockTotals.est > 0 ? allBlockTotals.paid / allBlockTotals.est : 0),
        formatPdfInr(allBlockTotals.bal),
        allBlockTotals.flats > 0 ? formatPdfInr(allBlockTotals.est / allBlockTotals.flats) : '-',
        `${formatInt(allBlockTotals.part)} / ${formatInt(allBlockTotals.not)}`,
      ],
      [
        'Avg / Unit',
        '-',
        'Per unit',
        '-',
        '-',
        '-',
        '-',
        allBlockTotals.flats > 0 ? formatPdfInr(allBlockTotals.est / allBlockTotals.flats) : '-',
        allBlockTotals.flats > 0 ? formatPdfInr(allBlockTotals.paid / allBlockTotals.flats) : '-',
        '-',
        allBlockTotals.flats > 0 ? formatPdfInr(allBlockTotals.bal / allBlockTotals.flats) : '-',
        '-',
        '-',
      ],
    ],
    'All projects · Phase & block analysis'
  );

  const phaseAgeBif = getAgeBifurcationByGroup(rows, 'phase');
  if (phaseAgeBif.length > 0) {
    const pFlatsSum = phaseAgeBif.reduce((s, r) => s + r.unpaidFlats, 0);
    const p0_30 = phaseAgeBif.reduce((s, r) => s + r.b0_30Bal, 0);
    const p30_90 = phaseAgeBif.reduce((s, r) => s + r.b30_90Bal, 0);
    const p90_180 = phaseAgeBif.reduce((s, r) => s + r.b90_180Bal, 0);
    const p180 = phaseAgeBif.reduce((s, r) => s + r.b180PlusBal, 0);
    const pTot = phaseAgeBif.reduce((s, r) => s + r.totalBalance, 0);

    drawTable(
      'Balance amount by phase & days since estimate (all projects)',
      [
        { header: 'Project · Phase', width: 42 },
        { header: 'Partial / Not Paid', width: 20, align: 'right' },
        { header: '0-30 days', width: 32, align: 'right' },
        { header: '30-90 days', width: 32, align: 'right' },
        { header: '90-180 days', width: 32, align: 'right' },
        { header: '> 180 days', width: 32, align: 'right' },
        { header: 'Total balance', width: 30, align: 'right' },
        { header: 'Avg / Unit', width: 24, align: 'right' },
      ],
      [
        ...phaseAgeBif.map((r) => [
          r.label,
          formatInt(r.unpaidFlats),
          r.b0_30Flats > 0 ? `${formatPdfInr(r.b0_30Bal)} (${r.b0_30Flats})` : '-',
          r.b30_90Flats > 0 ? `${formatPdfInr(r.b30_90Bal)} (${r.b30_90Flats})` : '-',
          r.b90_180Flats > 0 ? `${formatPdfInr(r.b90_180Bal)} (${r.b90_180Flats})` : '-',
          r.b180PlusFlats > 0 ? `${formatPdfInr(r.b180PlusBal)} (${r.b180PlusFlats})` : '-',
          formatPdfInr(r.totalBalance),
          formatPdfInr(r.avgBalPerUnit),
        ]),
        [
          'Total',
          formatInt(pFlatsSum),
          formatPdfInr(p0_30),
          formatPdfInr(p30_90),
          formatPdfInr(p90_180),
          formatPdfInr(p180),
          formatPdfInr(pTot),
          pFlatsSum > 0 ? formatPdfInr(pTot / pFlatsSum) : '-',
        ],
      ],
      'All projects · Phase & block analysis'
    );
  }

  for (const meta of summaryUnits) {
    const pRows = rows.filter((r) => r.project === meta.project);
    if (pRows.length === 0) continue;

    const pPhases = getPhaseSummaries(rows, meta.project);
    const pBlocks = getBlockSummaries(rows, meta.project);
    const pCats = getCategorySummaries(pRows);
    const pStatuses = getPaymentStatusCounts(pRows);
    const pFlats = new Set(pRows.map((r) => r.unit)).size;
    const pEst = pRows.reduce((s, r) => s + r.estimate, 0);
    const pPaid = pRows.reduce((s, r) => s + r.paid, 0);
    const pBal = pRows.reduce((s, r) => s + r.balance, 0);
    const pAvgEst = pFlats > 0 ? pEst / pFlats : 0;
    const pAvgPaid = pFlats > 0 ? pPaid / pFlats : 0;
    const pAvgBal = pFlats > 0 ? pBal / pFlats : 0;
    const pPart = pStatuses.find((s) => s.status === 'Partially Paid')?.flats || 0;
    const pNot = pStatuses.find((s) => s.status === 'Not at All Paid')?.flats || 0;

    const secTitle = `Project view · ${meta.project}`;
    addNewPage(
      secTitle,
      `${pPhases.length} ${pPhases.length === 1 ? 'phase' : 'phases'} · ${pBlocks.length} ${pBlocks.length === 1 ? 'block' : 'blocks'} · ${formatInt(meta.overallUnits)} overall units.`
    );

    drawKpiCards([
      { label: 'Total Units', value: formatInt(meta.overallUnits), subtext: 'in the project', accent: 'slate' },
      { label: 'Units Modifications taken', value: formatInt(pFlats), subtext: `${formatPct(meta.overallUnits > 0 ? pFlats / meta.overallUnits : 0)} of total units`, accent: 'slate' },
      { label: 'Estimate Amount', value: formatPdfCompact(pEst), subtext: `avg ${formatPdfInr(pAvgEst)}/unit`, accent: 'slate' },
      { label: 'Received amount', value: formatPdfCompact(pPaid), subtext: `${formatPct(pEst > 0 ? pPaid / pEst : 0)} received · avg ${formatPdfInr(pAvgPaid)}/unit`, accent: 'green' },
      { label: 'Balance amount', value: formatPdfCompact(pBal), subtext: `${formatInt(pPart)} partial · ${formatInt(pNot)} not paid · avg ${formatPdfInr(pAvgBal)}/unit`, accent: 'amber' },
    ]);

    drawTable(
      `Phase-wise summary — ${meta.project}`,
      [
        { header: 'Code', width: 14 },
        { header: 'Phase', width: 22 },
        { header: 'Blocks', width: 14, align: 'right' },
        { header: 'Overall Units', width: 22, align: 'right' },
        { header: 'Modifications', width: 20, align: 'right' },
        { header: 'Estimated', width: 26, align: 'right' },
        { header: 'Received amount', width: 26, align: 'right' },
        { header: 'Received %', width: 16, align: 'right' },
        { header: 'Balance amount', width: 24, align: 'right' },
        { header: 'Avg Est / Unit', width: 22, align: 'right' },
        { header: 'Partial / Not Paid', width: 20, align: 'right' },
      ],
      [
        ...pPhases.map((ph) => [
          ph.code,
          ph.phase,
          formatInt(ph.blockCount),
          formatInt(ph.overallUnits),
          formatInt(ph.flats),
          formatPdfInr(ph.estimate),
          formatPdfInr(ph.paid),
          formatPct(ph.collectedPct),
          formatPdfInr(ph.balance),
          ph.flats > 0 ? formatPdfInr(ph.avgEstPerUnit) : '-',
          `${formatInt(ph.partiallyPaidFlats)} / ${formatInt(ph.notPaidFlats)}`,
        ]),
        [
          '-',
          'Avg / Unit',
          '-',
          '-',
          '-',
          formatPdfInr(pAvgEst),
          formatPdfInr(pAvgPaid),
          '-',
          formatPdfInr(pAvgBal),
          '-',
          '-',
        ],
      ],
      secTitle
    );

    drawStackedBars(
      'Payment status by block — Fully Paid, Partially Paid & Not at All Paid',
      pBlocks.filter((b) => b.estimate > 0 || b.flats > 0).map((b) => ({
        label: b.label,
        fullyPaid: b.fullyPaidEst,
        partiallyPaid: b.partiallyPaidEst,
        notPaid: b.notPaidEst,
        estimate: b.estimate,
        rightText: `${formatPdfCompact(b.estimate)} · ${formatInt(b.flats)} ${b.flats === 1 ? 'unit' : 'units'}`,
      })),
      secTitle
    );

    drawTable(
      `Block-wise summary — ${meta.project}`,
      [
        { header: 'Phase', width: 20 },
        { header: 'Block', width: 16 },
        { header: 'Overall Units', width: 22, align: 'right' },
        { header: 'Modifications', width: 20, align: 'right' },
        { header: 'Estimated', width: 26, align: 'right' },
        { header: 'Received amount', width: 26, align: 'right' },
        { header: 'Received %', width: 16, align: 'right' },
        { header: 'Balance amount', width: 24, align: 'right' },
        { header: 'Avg Est / Unit', width: 22, align: 'right' },
        { header: 'Partial / Not Paid', width: 20, align: 'right' },
      ],
      [
        ...pBlocks.map((b) => [
          b.phase,
          b.block,
          formatInt(b.overallUnits),
          formatInt(b.flats),
          formatPdfInr(b.estimate),
          formatPdfInr(b.paid),
          formatPct(b.collectedPct),
          formatPdfInr(b.balance),
          b.flats > 0 ? formatPdfInr(b.avgEstPerUnit) : '-',
          `${formatInt(b.partiallyPaidFlats)} / ${formatInt(b.notPaidFlats)}`,
        ]),
        [
          '-',
          'Avg / Unit',
          '-',
          '-',
          formatPdfInr(pAvgEst),
          formatPdfInr(pAvgPaid),
          '-',
          formatPdfInr(pAvgBal),
          '-',
          '-',
        ],
      ],
      secTitle
    );

    drawTable(
      `Category-wise summary — ${meta.project}`,
      [
        { header: 'Category', width: 52 },
        { header: 'Units', width: 22, align: 'right' },
        { header: 'Estimated', width: 26, align: 'right' },
        { header: 'Received amount', width: 26, align: 'right' },
        { header: 'Received %', width: 18, align: 'right' },
        { header: 'Balance amount', width: 26, align: 'right' },
        { header: 'Avg Est / Unit', width: 25, align: 'right' },
        { header: 'Avg Rec / Unit', width: 25, align: 'right' },
        { header: 'Avg Bal / Unit', width: 25, align: 'right' },
      ],
      [
        ...pCats.map((c) => [
          c.category,
          c.category === 'EV Charger' && c.chargeableFlats < c.flats
            ? `${formatInt(c.flats)} (${formatInt(c.chargeableFlats)} EV)`
            : formatInt(c.flats),
          formatPdfCompact(c.estimate),
          formatPdfCompact(c.paid),
          formatPct(c.collectedPct),
          formatPdfCompact(c.balance),
          formatPdfInr(c.avgTicket),
          formatPdfInr(c.avgPaidPerUnit),
          formatPdfInr(c.avgBalPerUnit),
        ]),
        [
          `Overall (${formatInt(pFlats)} units)`,
          formatInt(pFlats),
          formatPdfCompact(pEst),
          formatPdfCompact(pPaid),
          formatPct(pEst > 0 ? pPaid / pEst : 0),
          formatPdfCompact(pBal),
          formatPdfInr(pAvgEst),
          formatPdfInr(pAvgPaid),
          formatPdfInr(pAvgBal),
        ],
      ],
      secTitle
    );
  }

  // =========================================================================
  // 3. CATEGORY VIEWS (ALL 5 CATEGORIES)
  // =========================================================================
  for (const cat of WORK_CATEGORIES) {
    const cRows = rows.filter((r) => r.category === cat);
    const cFlats = new Set(cRows.map((r) => r.unit)).size;
    const cStatuses = getPaymentStatusCounts(cRows);
    const cPart = cStatuses.find((s) => s.status === 'Partially Paid')?.flats || 0;
    const cNot = cStatuses.find((s) => s.status === 'Not at All Paid')?.flats || 0;
    const cEst = cRows.reduce((s, r) => s + r.estimate, 0);
    const cPaid = cRows.reduce((s, r) => s + r.paid, 0);
    const cBal = cRows.reduce((s, r) => s + r.balance, 0);
    const evData = cat === 'EV Charger' ? getEvBreakdown(rows, summaryUnits, evSummary) : null;
    const cAvgDiv = cat === 'EV Charger' && evData && evData.evFlats > 0 ? evData.evFlats : cFlats;
    const avgTicket = cAvgDiv > 0 ? cEst / cAvgDiv : 0;
    const cAvgPaid = cAvgDiv > 0 ? cPaid / cAvgDiv : 0;
    const cAvgBal = cAvgDiv > 0 ? cBal / cAvgDiv : 0;
    const unitTag = cat === 'EV Charger' && evData && evData.evFlats > 0 ? 'EV unit' : 'unit';

    const secTitle = `Category view · ${cat}`;
    addNewPage(secTitle, 'How this work category is taken up and paid for, project by project.');

    drawKpiCards([
      {
        label: 'Units opted',
        value: formatInt(cFlats),
        subtext:
          evData
            ? `${formatInt(evData.evFlats)} EV · ${formatInt(evData.evMFlats)} EV(M) waived`
            : `avg ${formatPdfInr(avgTicket)}/unit`,
        accent: 'slate',
      },
      { label: 'Estimated value', value: formatPdfInr(cEst), subtext: `avg ${formatPdfInr(avgTicket)}/${unitTag}`, accent: 'slate' },
      { label: 'Received amount', value: formatPdfInr(cPaid), subtext: `${formatPct(cEst > 0 ? cPaid / cEst : 0)} received · avg ${formatPdfInr(cAvgPaid)}/${unitTag}`, accent: 'green' },
      { label: 'Balance amount', value: formatPdfInr(cBal), subtext: `${formatInt(cPart)} partial · ${formatInt(cNot)} not paid · avg ${formatPdfInr(cAvgBal)}/${unitTag}`, accent: 'amber' },
    ]);

    const cProjBreakdown = getProjectSummaries(cRows, summaryUnits);
    const cSorted = [...cProjBreakdown].sort((a, b) => b.estimate - a.estimate);
    const cUnitsAll = cProjBreakdown.reduce((s, p) => s + p.totalUnits, 0);

    drawStackedBars(
      `By project — ${cat} (Fully Paid, Partially Paid & Not at All Paid)`,
      cSorted.map((p) => ({
        label: p.project,
        fullyPaid: p.fullyPaidEst,
        partiallyPaid: p.partiallyPaidEst,
        notPaid: p.notPaidEst,
        estimate: p.estimate,
        rightText: formatPdfCompact(p.estimate),
      })),
      secTitle
    );

    if (cat === 'EV Charger' && evData) {
      const totalEvFlats = evData.evFlats + evData.evMFlats;
      drawTable(
        'EV (M) (Management Waived) vs EV (Table B. EV Charger) — Summary(R)',
        [
          { header: 'Type', width: 24 },
          { header: 'Summary(R) Note', width: 78 },
          { header: 'Units', width: 18, align: 'right' },
          { header: 'Share', width: 18, align: 'right' },
          { header: 'Estimated', width: 28, align: 'right' },
          { header: 'Received amount', width: 28, align: 'right' },
          { header: 'Balance amount', width: 28, align: 'right' },
          { header: 'Avg / EV Unit', width: 26, align: 'right' },
        ],
        [
          [
            'EV (M)',
            'Management waived off the charges (complimentary / Rs. 0 billed)',
            formatInt(evData.evMFlats),
            formatPct(totalEvFlats > 0 ? evData.evMFlats / totalEvFlats : 0),
            formatPdfInr(evData.evMEstimate),
            formatPdfInr(evData.evMPaid),
            formatPdfInr(evData.evMBalance),
            '-',
          ],
          [
            'EV',
            'Chargeable EV Charger count, estimates and amount received (Table B. EV Charger)',
            formatInt(evData.evFlats),
            formatPct(totalEvFlats > 0 ? evData.evFlats / totalEvFlats : 0),
            formatPdfInr(evData.evEstimate),
            formatPdfInr(evData.evPaid),
            formatPdfInr(evData.evBalance),
            evData.evFlats > 0 ? formatPdfInr(evData.evEstimate / evData.evFlats) : '-',
          ],
          [
            'Total EV',
            'All EV Charger installations (EV (M) waived + EV chargeable)',
            formatInt(totalEvFlats),
            '100.0%',
            formatPdfInr(evData.evEstimate + evData.evMEstimate),
            formatPdfInr(evData.evPaid + evData.evMPaid),
            formatPdfInr(evData.evBalance + evData.evMBalance),
            evData.evFlats > 0 ? formatPdfInr(evData.evEstimate / evData.evFlats) : '-',
          ],
          [
            'Avg / EV Unit',
            `Per chargeable EV unit (${formatInt(evData.evFlats)} EV units)`,
            formatInt(evData.evFlats),
            '-',
            evData.evFlats > 0 ? formatPdfInr(evData.evEstimate / evData.evFlats) : '-',
            evData.evFlats > 0 ? formatPdfInr(evData.evPaid / evData.evFlats) : '-',
            evData.evFlats > 0 ? formatPdfInr(evData.evBalance / evData.evFlats) : '-',
            '-',
          ],
        ],
        secTitle
      );
    }

    const getCatProjDivisor = (projName: string, flats: number) => {
      if (cat === 'EV Charger' && evData) {
        const ep = evData.projects.find((p) => p.project === projName);
        if (ep && ep.evFlats > 0) return ep.evFlats;
      }
      return flats;
    };

    drawTable(
      `Project-wise summary — ${cat}`,
      [
        { header: 'Project', width: 34 },
        { header: 'Units', width: 24, align: 'right' },
        { header: 'Modifications %', width: 22, align: 'right' },
        { header: 'Estimated', width: 28, align: 'right' },
        { header: 'Received amount', width: 28, align: 'right' },
        { header: 'Received %', width: 20, align: 'right' },
        { header: 'Balance amount', width: 28, align: 'right' },
        { header: cat === 'EV Charger' ? 'Avg Est / EV Unit' : 'Avg Est / Unit', width: 24, align: 'right' },
      ],
      [
        ...cProjBreakdown.map((p) => {
          const div = getCatProjDivisor(p.project, p.flats);
          return [
            p.project,
            cat === 'EV Charger' && div > 0 && div < p.flats
              ? `${formatInt(p.flats)} (${formatInt(div)} EV)`
              : formatInt(p.flats),
            formatPct(p.modificationPct),
            formatPdfInr(p.estimate),
            formatPdfInr(p.paid),
            formatPct(p.collectedPct),
            formatPdfInr(p.balance),
            div > 0 ? formatPdfInr(p.estimate / div) : '-',
          ];
        }),
        [
          'Total',
          cat === 'EV Charger' && evData && evData.evFlats < cFlats
            ? `${formatInt(cFlats)} (${formatInt(evData.evFlats)} EV)`
            : formatInt(cFlats),
          formatPct(cUnitsAll > 0 ? cFlats / cUnitsAll : 0),
          formatPdfInr(cEst),
          formatPdfInr(cPaid),
          formatPct(cEst > 0 ? cPaid / cEst : 0),
          formatPdfInr(cBal),
          formatPdfInr(avgTicket),
        ],
        [
          cat === 'EV Charger' ? 'Avg / EV Unit' : 'Avg / Unit',
          `(${formatInt(cAvgDiv)})`,
          '-',
          formatPdfInr(avgTicket),
          formatPdfInr(cAvgPaid),
          '-',
          formatPdfInr(cAvgBal),
          '-',
        ],
      ],
      secTitle
    );
  }

  // =========================================================================
  // 4. COLLECTIONS & AGEING
  // =========================================================================
  const col = getCollectionsMetrics(rows);
  const colTitle = 'Collections & ageing · Follow-up and receivables';
  addNewPage(
    colTitle,
    'Where follow-up is needed across phases, blocks, and collection turnaround.'
  );

  drawKpiCards([
    { label: 'Received, last 30 days', value: formatPdfCompact(col.collectedLast30), subtext: `${formatInt(col.collectedLast30Flats)} units · avg ${formatPdfInr(col.avgCollectedLast30PerUnit)}/unit`, accent: 'green' },
    { label: 'Balance amount', value: formatPdfCompact(col.netBalance), subtext: `${formatInt(col.partiallyPaidFlatsCount)} partial · ${formatInt(col.notPaidFlatsCount)} not paid · avg ${formatPdfInr(col.avgNetBalancePerUnit)}/unit`, accent: 'amber' },
    { label: 'Overdue beyond 90 days', value: formatPdfCompact(col.overdueBalance), subtext: `${formatInt(col.overdueFlatsCount)} units · avg ${formatPdfInr(col.avgOverduePerUnit)}/unit`, accent: 'amber' },
    { label: 'Average time to collect', value: `${col.avgDaysToCollect} days`, subtext: 'estimate sent to Fully Paid receipt', accent: 'slate' },
  ]);

  drawTable(
    'Balance amount — Phase wise (Partially Paid & Not at All Paid)',
    [
      { header: 'Project · Phase', width: 52 },
      { header: 'Overall Units', width: 22, align: 'right' },
      { header: 'Partially / Not Paid', width: 30, align: 'right' },
      { header: 'Balance amount', width: 34, align: 'right' },
      { header: 'Avg / Unit', width: 28, align: 'right' },
      { header: 'Overdue (>90d)', width: 24, align: 'right' },
    ],
    col.pendingByPhase.map((p) => [
      p.label,
      formatInt(p.overallUnits),
      `${formatInt(p.partiallyPaidFlats)} / ${formatInt(p.notPaidFlats)}`,
      formatPdfInr(p.balance),
      formatPdfInr(p.avgBalancePerUnit),
      formatInt(p.overdueFlats),
    ]),
    colTitle
  );

  drawTable(
    'Balance amount — Block wise (Partially Paid & Not at All Paid)',
    [
      { header: 'Project · Phase · Block', width: 60 },
      { header: 'Overall Units', width: 22, align: 'right' },
      { header: 'Partially / Not Paid', width: 30, align: 'right' },
      { header: 'Balance amount', width: 34, align: 'right' },
      { header: 'Avg / Unit', width: 28, align: 'right' },
      { header: 'Overdue (>90d)', width: 24, align: 'right' },
    ],
    col.pendingByBlock.map((b) => [
      b.label,
      formatInt(b.overallUnits),
      `${formatInt(b.partiallyPaidFlats)} / ${formatInt(b.notPaidFlats)}`,
      formatPdfInr(b.balance),
      formatPdfInr(b.avgBalancePerUnit),
      formatInt(b.overdueFlats),
    ]),
    colTitle
  );

  const projAgeBif = getAgeBifurcationByGroup(rows, 'project');
  if (projAgeBif.length > 0) {
    const prFlatsSum = projAgeBif.reduce((s, r) => s + r.unpaidFlats, 0);
    const pr0_30 = projAgeBif.reduce((s, r) => s + r.b0_30Bal, 0);
    const pr30_90 = projAgeBif.reduce((s, r) => s + r.b30_90Bal, 0);
    const pr90_180 = projAgeBif.reduce((s, r) => s + r.b90_180Bal, 0);
    const pr180 = projAgeBif.reduce((s, r) => s + r.b180PlusBal, 0);
    const prTot = projAgeBif.reduce((s, r) => s + r.totalBalance, 0);

    drawTable(
      'Balance amount by project & days since estimate',
      [
        { header: 'Project', width: 34 },
        { header: 'Partial / Not Paid', width: 20, align: 'right' },
        { header: '0-30 days', width: 32, align: 'right' },
        { header: '30-90 days', width: 32, align: 'right' },
        { header: '90-180 days', width: 32, align: 'right' },
        { header: '> 180 days', width: 32, align: 'right' },
        { header: 'Total balance', width: 30, align: 'right' },
        { header: 'Avg / Unit', width: 24, align: 'right' },
      ],
      [
        ...projAgeBif.map((r) => [
          r.label,
          formatInt(r.unpaidFlats),
          r.b0_30Flats > 0 ? `${formatPdfInr(r.b0_30Bal)} (${r.b0_30Flats})` : '-',
          r.b30_90Flats > 0 ? `${formatPdfInr(r.b30_90Bal)} (${r.b30_90Flats})` : '-',
          r.b90_180Flats > 0 ? `${formatPdfInr(r.b90_180Bal)} (${r.b90_180Flats})` : '-',
          r.b180PlusFlats > 0 ? `${formatPdfInr(r.b180PlusBal)} (${r.b180PlusFlats})` : '-',
          formatPdfInr(r.totalBalance),
          formatPdfInr(r.avgBalPerUnit),
        ]),
        [
          'Total',
          formatInt(prFlatsSum),
          formatPdfInr(pr0_30),
          formatPdfInr(pr30_90),
          formatPdfInr(pr90_180),
          formatPdfInr(pr180),
          formatPdfInr(prTot),
          prFlatsSum > 0 ? formatPdfInr(prTot / prFlatsSum) : '-',
        ],
      ],
      colTitle
    );
  }

  drawTable(
    'Receipts by payment mode',
    [
      { header: 'Payment mode', width: 48 },
      { header: 'Units', width: 24, align: 'right' },
      { header: 'Amount received', width: 38, align: 'right' },
      { header: 'Avg / Unit', width: 34, align: 'right' },
      { header: 'Share', width: 24, align: 'right' },
    ],
    col.paymentModes.map((m) => [
      m.mode,
      formatInt(m.flats),
      formatPdfCompact(m.amount),
      m.flats > 0 ? formatPdfInr(m.avgPerUnit) : '-',
      formatPct(m.share),
    ]),
    colTitle
  );

  const monthMap = new Map<string, { est: number; rec: number }>();
  for (const r of rows) {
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
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const recentMonths = Array.from(monthMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-12)
    .map(([m, v]) => {
      const [yr, mo] = m.split('-').map(Number);
      const label = yr && mo ? `${monthNames[mo - 1]} '${String(yr).slice(2)}` : m;
      return [label, formatPdfCompact(v.est), formatPdfCompact(v.rec)];
    });

  if (recentMonths.length > 0) {
    drawTable(
      'Recent monthly trend (Estimates raised vs amounts received)',
      [
        { header: 'Month', width: 40 },
        { header: 'Estimates raised', width: 45, align: 'right' },
        { header: 'Received', width: 45, align: 'right' },
      ],
      recentMonths,
      colTitle
    );
  }

  addNewPage(colTitle, 'Customers to follow up first');
  const top15Count = col.top15Pending.length;
  const top15Est = col.top15Pending.reduce((s, r) => s + r.estimate, 0);
  const top15Paid = col.top15Pending.reduce((s, r) => s + r.paid, 0);
  const top15Bal = col.top15Pending.reduce((s, r) => s + r.balance, 0);

  drawTable(
    'Top 15 Partially Paid & Not at All Paid balances',
    [
      { header: 'Unit', width: 26 },
      { header: 'Customer', width: 36 },
      { header: 'Project', width: 22 },
      { header: 'Payment status', width: 26 },
      { header: 'Estimated', width: 26, align: 'right' },
      { header: 'Received amount', width: 26, align: 'right' },
      { header: 'Balance amount', width: 26, align: 'right' },
      { header: 'Days', width: 14, align: 'right' },
      { header: 'Age category', width: 22 },
    ],
    [
      ...col.top15Pending.map((t) => [
        t.unit,
        t.customer,
        t.project,
        t.paymentStatus,
        formatPdfInr(t.estimate),
        formatPdfInr(t.paid),
        formatPdfInr(t.balance),
        formatInt(t.daysSinceSent),
        getAgeGroup4Label(t.daysSinceSent),
      ]),
      [
        `Total (Top ${top15Count})`,
        '-',
        '-',
        '-',
        formatPdfInr(top15Est),
        formatPdfInr(top15Paid),
        formatPdfInr(top15Bal),
        '-',
        '-',
      ],
      [
        `Avg / Unit`,
        `All balance units avg: ${formatPdfInr(col.avgPendingBalancePerUnit)}`,
        '-',
        '-',
        top15Count > 0 ? formatPdfInr(top15Est / top15Count) : '-',
        top15Count > 0 ? formatPdfInr(top15Paid / top15Count) : '-',
        top15Count > 0 ? formatPdfInr(top15Bal / top15Count) : '-',
        '-',
        '-',
      ],
    ],
    colTitle
  );

  // Add page numbers on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Extra Work & Customization Dashboard · Complete Report`,
      margin,
      pageH - 6
    );
    doc.text(`Page ${p} of ${totalPages}`, pageW - margin, pageH - 6, { align: 'right' });
  }

  doc.save('Extra_Work_Customization_Dashboard_Complete.pdf');
}
