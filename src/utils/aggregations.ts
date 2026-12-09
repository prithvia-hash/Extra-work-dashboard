import {
  AgeGroup4,
  DrillDownFilter,
  DsDataRow,
  EvProjectSummary,
  EvSummaryData,
  FlatAggregate,
  PaymentMode,
  PaymentStatus,
  ProjectSummaryMeta,
  WorkCategory,
} from '../types/dashboard';
import {
  getProjectBlockSpecs,
  PAYMENT_MODE_ORDER,
  PAYMENT_STATUS_ORDER,
  PROJECT_PHASE_BLOCK_SPECS,
  PROJECT_PREFIX_MAP,
  REFERENCE_DATE_STR,
  WORK_CATEGORIES,
} from '../data/referenceTargets';

export function deriveAggregatePaymentStatus(paid: number, balance: number): PaymentStatus {
  if (balance <= 0) return 'Fully Paid';
  if (paid > 0) return 'Partially Paid';
  return 'Not at All Paid';
}

export function computeFlatAggregates(rows: DsDataRow[]): FlatAggregate[] {
  const map = new Map<string, FlatAggregate>();
  for (const r of rows) {
    const existing = map.get(r.unit);
    if (!existing) {
      map.set(r.unit, {
        unit: r.unit,
        project: r.project,
        phase: r.phase,
        block: r.block,
        flat: r.flat,
        customer: r.customer,
        categories: [r.category],
        estimate: r.estimate,
        paid: r.paid,
        balance: r.balance,
        paymentStatus: r.paymentStatus,
        sentDate: r.sentDate,
        receivedDate: r.receivedDate,
        flatStatus: r.flatStatus,
        paymentMode: r.paymentMode,
        daysSinceSent: r.daysSinceSent,
        ageBucket: r.ageBucket,
      });
    } else {
      if (!existing.categories.includes(r.category)) {
        existing.categories.push(r.category);
      }
      existing.estimate += r.estimate;
      existing.paid += r.paid;
      existing.balance += r.balance;
      existing.paymentStatus = deriveAggregatePaymentStatus(existing.paid, existing.balance);
      if (!existing.receivedDate && r.receivedDate) {
        existing.receivedDate = r.receivedDate;
      }
      if (!existing.paymentMode && r.paymentMode) {
        existing.paymentMode = r.paymentMode;
      }
      if (r.daysSinceSent > existing.daysSinceSent) {
        existing.daysSinceSent = r.daysSinceSent;
        existing.ageBucket = r.ageBucket;
        existing.sentDate = r.sentDate;
      }
    }
  }
  return Array.from(map.values());
}

export function filterRows(
  rows: DsDataRow[],
  filter: DrillDownFilter,
  referenceDateStr: string = REFERENCE_DATE_STR
): DsDataRow[] {
  return rows.filter((r) => {
    if (filter.project && r.project !== filter.project) return false;
    if (filter.phase && r.phase !== filter.phase) return false;
    if (filter.block && r.block !== filter.block) return false;
    if (filter.category && r.category !== filter.category) return false;
    if (filter.workSubType && (r.workSubType || 'EV') !== filter.workSubType) return false;
    if (filter.unit && r.unit !== filter.unit) return false;

    if (filter.paymentStatus) {
      if (filter.paymentStatus === 'UnpaidOnly') {
        if (r.paymentStatus !== 'Partially Paid' && r.paymentStatus !== 'Not at All Paid') return false;
      } else if (filter.paymentStatus === 'PaidOrPartial') {
        if (r.paid <= 0 && r.paymentStatus !== 'Fully Paid') return false;
      } else if (r.paymentStatus !== filter.paymentStatus) {
        return false;
      }
    }

    if (filter.ageBucket) {
      if (filter.ageBucket === '90+') {
        if (r.daysSinceSent <= 90) return false;
      } else if (filter.ageBucket === '0-30') {
        if (r.daysSinceSent > 30) return false;
      } else if (filter.ageBucket === '30-90') {
        if (r.daysSinceSent <= 30 || r.daysSinceSent > 90) return false;
      } else if (filter.ageBucket === '90-180') {
        if (r.daysSinceSent <= 90 || r.daysSinceSent > 180) return false;
      } else if (filter.ageBucket === '180+') {
        if (r.daysSinceSent <= 180) return false;
      } else if (r.ageBucket !== filter.ageBucket) {
        return false;
      }
    }

    if (filter.paymentMode && r.paymentMode !== filter.paymentMode) return false;

    if (filter.monthKey) {
      const sentM = r.sentDate ? r.sentDate.slice(0, 7) : '';
      const recM = r.receivedDate ? r.receivedDate.slice(0, 7) : '';
      if (sentM !== filter.monthKey && recM !== filter.monthKey) return false;
    }

    if (filter.last30DaysPaidOnly) {
      if (!r.receivedDate || r.paid <= 0) return false;
      const diffMs =
        new Date(`${referenceDateStr}T00:00:00Z`).getTime() -
        new Date(`${r.receivedDate}T00:00:00Z`).getTime();
      const diffDays = diffMs / 86400000;
      if (diffDays < 0 || diffDays > 30) return false;
    }

    return true;
  });
}

export interface ProjectSummaryRow {
  slNo: number;
  project: string;
  totalUnits: number;
  flats: number;
  modificationPct: number;
  estimate: number;
  paid: number;
  balance: number;
  avgEstPerUnit: number;
  avgPaidPerUnit: number;
  avgBalPerUnit: number;
  fullyPaidEst: number;
  partiallyPaidEst: number;
  notPaidEst: number;
  collectedPct: number;
}

export function getProjectSummaries(
  rows: DsDataRow[],
  summaryUnits: ProjectSummaryMeta[]
): ProjectSummaryRow[] {
  const unitMap = new Map(summaryUnits.map((s) => [s.project, s.overallUnits]));
  const map = new Map<
    string,
    {
      flats: Set<string>;
      estimate: number;
      paid: number;
      balance: number;
      fullyPaidEst: number;
      partiallyPaidEst: number;
      notPaidEst: number;
    }
  >();

  for (const s of summaryUnits) {
    map.set(s.project, {
      flats: new Set(),
      estimate: 0,
      paid: 0,
      balance: 0,
      fullyPaidEst: 0,
      partiallyPaidEst: 0,
      notPaidEst: 0,
    });
  }

  for (const r of rows) {
    let entry = map.get(r.project);
    if (!entry) {
      entry = {
        flats: new Set(),
        estimate: 0,
        paid: 0,
        balance: 0,
        fullyPaidEst: 0,
        partiallyPaidEst: 0,
        notPaidEst: 0,
      };
      map.set(r.project, entry);
    }
    entry.flats.add(r.unit);
    entry.estimate += r.estimate;
    entry.paid += r.paid;
    entry.balance += r.balance;
    if (r.paymentStatus === 'Fully Paid') entry.fullyPaidEst += r.estimate;
    else if (r.paymentStatus === 'Partially Paid') entry.partiallyPaidEst += r.estimate;
    else entry.notPaidEst += r.estimate;
  }

  const out: ProjectSummaryRow[] = [];
  let idx = 1;
  for (const [project, d] of map.entries()) {
    const totalUnits = unitMap.get(project) || d.flats.size;
    const flats = d.flats.size;
    out.push({
      slNo: idx++,
      project,
      totalUnits,
      flats,
      modificationPct: totalUnits > 0 ? flats / totalUnits : 0,
      estimate: d.estimate,
      paid: d.paid,
      balance: d.balance,
      avgEstPerUnit: flats > 0 ? d.estimate / flats : 0,
      avgPaidPerUnit: flats > 0 ? d.paid / flats : 0,
      avgBalPerUnit: flats > 0 ? d.balance / flats : 0,
      fullyPaidEst: d.fullyPaidEst,
      partiallyPaidEst: d.partiallyPaidEst,
      notPaidEst: d.notPaidEst,
      collectedPct: d.estimate > 0 ? d.paid / d.estimate : 0,
    });
  }

  return out;
}

export interface CategorySummaryRow {
  category: WorkCategory;
  flats: number;
  chargeableFlats: number;
  estimate: number;
  paid: number;
  balance: number;
  collectedPct: number;
  avgTicket: number;
  avgPaidPerUnit: number;
  avgBalPerUnit: number;
}

export function getCategorySummaries(rows: DsDataRow[]): CategorySummaryRow[] {
  const map = new Map<
    WorkCategory,
    {
      flats: Set<string>;
      chargeableFlats: Set<string>;
      estimate: number;
      paid: number;
      balance: number;
    }
  >();

  for (const c of WORK_CATEGORIES) {
    map.set(c, {
      flats: new Set(),
      chargeableFlats: new Set(),
      estimate: 0,
      paid: 0,
      balance: 0,
    });
  }

  for (const r of rows) {
    const d = map.get(r.category)!;
    d.flats.add(r.unit);
    if (!(r.category === 'EV Charger' && r.workSubType === 'EV(M)')) {
      d.chargeableFlats.add(r.unit);
    }
    d.estimate += r.estimate;
    d.paid += r.paid;
    d.balance += r.balance;
  }

  return WORK_CATEGORIES.map((category) => {
    const d = map.get(category)!;
    const flats = d.flats.size;
    const chargeableFlats = d.chargeableFlats.size;
    const avgDivisor =
      category === 'EV Charger' && chargeableFlats > 0 ? chargeableFlats : flats;
    return {
      category,
      flats,
      chargeableFlats,
      estimate: d.estimate,
      paid: d.paid,
      balance: d.balance,
      collectedPct: d.estimate > 0 ? d.paid / d.estimate : 0,
      avgTicket: avgDivisor > 0 ? d.estimate / avgDivisor : 0,
      avgPaidPerUnit: avgDivisor > 0 ? d.paid / avgDivisor : 0,
      avgBalPerUnit: avgDivisor > 0 ? d.balance / avgDivisor : 0,
    };
  });
}

export interface PaymentStatusCountRow {
  status: PaymentStatus;
  flats: number;
  share: number;
  estimate: number;
  paid: number;
  balance: number;
  avgEstPerUnit: number;
  avgPaidPerUnit: number;
  avgBalPerUnit: number;
}

export function getPaymentStatusCounts(rows: DsDataRow[]): PaymentStatusCountRow[] {
  const flats = computeFlatAggregates(rows);
  const total = flats.length;
  const counts = new Map<
    PaymentStatus,
    { count: number; estimate: number; paid: number; balance: number }
  >();
  for (const st of PAYMENT_STATUS_ORDER) {
    counts.set(st, { count: 0, estimate: 0, paid: 0, balance: 0 });
  }

  for (const f of flats) {
    const cur = counts.get(f.paymentStatus)!;
    cur.count += 1;
    cur.estimate += f.estimate;
    cur.paid += f.paid;
    cur.balance += f.balance;
  }

  return PAYMENT_STATUS_ORDER.map((status) => {
    const cur = counts.get(status)!;
    return {
      status,
      flats: cur.count,
      share: total > 0 ? cur.count / total : 0,
      estimate: cur.estimate,
      paid: cur.paid,
      balance: cur.balance,
      avgEstPerUnit: cur.count > 0 ? cur.estimate / cur.count : 0,
      avgPaidPerUnit: cur.count > 0 ? cur.paid / cur.count : 0,
      avgBalPerUnit: cur.count > 0 ? cur.balance / cur.count : 0,
    };
  });
}

export interface PhaseSummaryRow {
  key: string;
  project: string;
  code: string;
  phase: string;
  label: string;
  blockCount: number;
  overallUnits: number;
  flats: number;
  modificationPct: number;
  estimate: number;
  paid: number;
  balance: number;
  avgEstPerUnit: number;
  avgPaidPerUnit: number;
  avgBalPerUnit: number;
  fullyPaidEst: number;
  partiallyPaidEst: number;
  notPaidEst: number;
  partiallyPaidFlats: number;
  notPaidFlats: number;
  collectedPct: number;
}

export function getPhaseSummaries(
  rows: DsDataRow[],
  projectFilter?: string
): PhaseSummaryRow[] {
  const activeProjects = new Set(rows.map((r) => r.project));
  const flats = computeFlatAggregates(
    projectFilter ? rows.filter((r) => r.project === projectFilter) : rows
  );

  const specs = projectFilter
    ? getProjectBlockSpecs(projectFilter)
    : PROJECT_PHASE_BLOCK_SPECS.filter((sp) => activeProjects.has(sp.project));

  const map = new Map<
    string,
    {
      project: string;
      code: string;
      phase: string;
      blocks: Set<string>;
      overallUnits: number;
      flats: number;
      estimate: number;
      paid: number;
      balance: number;
      fullyPaidEst: number;
      partiallyPaidEst: number;
      notPaidEst: number;
      partiallyPaidFlats: number;
      notPaidFlats: number;
    }
  >();

  for (const sp of specs) {
    const key = `${sp.project}__${sp.phase}`;
    const cur = map.get(key) || {
      project: sp.project,
      code: sp.code,
      phase: sp.phase,
      blocks: new Set<string>(),
      overallUnits: 0,
      flats: 0,
      estimate: 0,
      paid: 0,
      balance: 0,
      fullyPaidEst: 0,
      partiallyPaidEst: 0,
      notPaidEst: 0,
      partiallyPaidFlats: 0,
      notPaidFlats: 0,
    };
    cur.blocks.add(sp.block);
    cur.overallUnits += sp.overallUnits;
    map.set(key, cur);
  }

  for (const f of flats) {
    const phase = f.phase || 'NA';
    const key = `${f.project}__${phase}`;
    const cur = map.get(key) || {
      project: f.project,
      code: PROJECT_PREFIX_MAP[f.project] || f.project.slice(0, 3).toUpperCase(),
      phase,
      blocks: new Set<string>(),
      overallUnits: 0,
      flats: 0,
      estimate: 0,
      paid: 0,
      balance: 0,
      fullyPaidEst: 0,
      partiallyPaidEst: 0,
      notPaidEst: 0,
      partiallyPaidFlats: 0,
      notPaidFlats: 0,
    };
    if (f.block) cur.blocks.add(f.block);
    cur.flats += 1;
    cur.estimate += f.estimate;
    cur.paid += f.paid;
    cur.balance += f.balance;
    if (f.paymentStatus === 'Fully Paid') {
      cur.fullyPaidEst += f.estimate;
    } else if (f.paymentStatus === 'Partially Paid') {
      cur.partiallyPaidEst += f.estimate;
      cur.partiallyPaidFlats += 1;
    } else {
      cur.notPaidEst += f.estimate;
      cur.notPaidFlats += 1;
    }
    map.set(key, cur);
  }

  return Array.from(map.entries()).map(([key, d]) => ({
    key,
    project: d.project,
    code: d.code,
    phase: d.phase,
    label: projectFilter ? d.phase : `${d.project} · ${d.phase}`,
    blockCount: d.blocks.size,
    overallUnits: d.overallUnits || d.flats,
    flats: d.flats,
    modificationPct: (d.overallUnits || d.flats) > 0 ? d.flats / (d.overallUnits || d.flats) : 0,
    estimate: d.estimate,
    paid: d.paid,
    balance: d.balance,
    avgEstPerUnit: d.flats > 0 ? d.estimate / d.flats : 0,
    avgPaidPerUnit: d.flats > 0 ? d.paid / d.flats : 0,
    avgBalPerUnit: d.flats > 0 ? d.balance / d.flats : 0,
    fullyPaidEst: d.fullyPaidEst,
    partiallyPaidEst: d.partiallyPaidEst,
    notPaidEst: d.notPaidEst,
    partiallyPaidFlats: d.partiallyPaidFlats,
    notPaidFlats: d.notPaidFlats,
    collectedPct: d.estimate > 0 ? d.paid / d.estimate : 0,
  }));
}

export interface BlockSummaryRow {
  key: string;
  project: string;
  code: string;
  phase: string;
  block: string;
  label: string;
  overallUnits: number;
  flats: number;
  modificationPct: number;
  estimate: number;
  paid: number;
  balance: number;
  avgEstPerUnit: number;
  avgPaidPerUnit: number;
  avgBalPerUnit: number;
  fullyPaidEst: number;
  partiallyPaidEst: number;
  notPaidEst: number;
  partiallyPaidFlats: number;
  notPaidFlats: number;
  collectedPct: number;
}

export function getBlockSummaries(
  rows: DsDataRow[],
  projectFilter?: string
): BlockSummaryRow[] {
  const activeProjects = new Set(rows.map((r) => r.project));
  const flats = computeFlatAggregates(
    projectFilter ? rows.filter((r) => r.project === projectFilter) : rows
  );

  const specs = projectFilter
    ? getProjectBlockSpecs(projectFilter)
    : PROJECT_PHASE_BLOCK_SPECS.filter((sp) => activeProjects.has(sp.project));

  const map = new Map<
    string,
    {
      project: string;
      code: string;
      phase: string;
      block: string;
      overallUnits: number;
      flats: number;
      estimate: number;
      paid: number;
      balance: number;
      fullyPaidEst: number;
      partiallyPaidEst: number;
      notPaidEst: number;
      partiallyPaidFlats: number;
      notPaidFlats: number;
    }
  >();

  for (const sp of specs) {
    const key = `${sp.project}__${sp.phase}__${sp.block}`;
    map.set(key, {
      project: sp.project,
      code: sp.code,
      phase: sp.phase,
      block: sp.block,
      overallUnits: sp.overallUnits,
      flats: 0,
      estimate: 0,
      paid: 0,
      balance: 0,
      fullyPaidEst: 0,
      partiallyPaidEst: 0,
      notPaidEst: 0,
      partiallyPaidFlats: 0,
      notPaidFlats: 0,
    });
  }

  for (const f of flats) {
    const phase = f.phase || 'NA';
    const blk = f.block || 'NA';
    const key = `${f.project}__${phase}__${blk}`;
    const cur = map.get(key) || {
      project: f.project,
      code: PROJECT_PREFIX_MAP[f.project] || f.project.slice(0, 3).toUpperCase(),
      phase,
      block: blk,
      overallUnits: 0,
      flats: 0,
      estimate: 0,
      paid: 0,
      balance: 0,
      fullyPaidEst: 0,
      partiallyPaidEst: 0,
      notPaidEst: 0,
      partiallyPaidFlats: 0,
      notPaidFlats: 0,
    };
    cur.flats += 1;
    cur.estimate += f.estimate;
    cur.paid += f.paid;
    cur.balance += f.balance;
    if (f.paymentStatus === 'Fully Paid') {
      cur.fullyPaidEst += f.estimate;
    } else if (f.paymentStatus === 'Partially Paid') {
      cur.partiallyPaidEst += f.estimate;
      cur.partiallyPaidFlats += 1;
    } else {
      cur.notPaidEst += f.estimate;
      cur.notPaidFlats += 1;
    }
    map.set(key, cur);
  }

  return Array.from(map.entries()).map(([key, d]) => {
    const isSingle = d.block === '-' || d.block === 'NA' || d.block === 'All';
    const shortBlock = isSingle
      ? `${d.block} (${d.phase})`
      : d.phase === 'Phase-I' || d.phase === 'Phase-II'
        ? `${d.phase} · Block ${d.block}`
        : `Block ${d.block}`;
    const fullBlock = isSingle
      ? `${d.project} (${d.block})`
      : d.phase === 'Phase-I' || d.phase === 'Phase-II'
        ? `${d.project} · ${d.phase} · Block ${d.block}`
        : `${d.project} · Block ${d.block}`;
    const units = d.overallUnits || d.flats;
    return {
      key,
      project: d.project,
      code: d.code,
      phase: d.phase,
      block: d.block,
      label: projectFilter ? shortBlock : fullBlock,
      overallUnits: units,
      flats: d.flats,
      modificationPct: units > 0 ? d.flats / units : 0,
      estimate: d.estimate,
      paid: d.paid,
      balance: d.balance,
      avgEstPerUnit: d.flats > 0 ? d.estimate / d.flats : 0,
      avgPaidPerUnit: d.flats > 0 ? d.paid / d.flats : 0,
      avgBalPerUnit: d.flats > 0 ? d.balance / d.flats : 0,
      fullyPaidEst: d.fullyPaidEst,
      partiallyPaidEst: d.partiallyPaidEst,
      notPaidEst: d.notPaidEst,
      partiallyPaidFlats: d.partiallyPaidFlats,
      notPaidFlats: d.notPaidFlats,
      collectedPct: d.estimate > 0 ? d.paid / d.estimate : 0,
    };
  });
}

export function getEvBreakdown(
  rows: DsDataRow[],
  summaryUnits: ProjectSummaryMeta[],
  sheetEvSummary?: EvSummaryData | null
): EvSummaryData {
  const evRows = rows.filter((r) => r.category === 'EV Charger');
  const projectMap = new Map<
    string,
    {
      evUnits: Set<string>;
      evMUnits: Set<string>;
      evEstimate: number;
      evMEstimate: number;
      paid: number;
      balance: number;
    }
  >();

  for (const s of summaryUnits) {
    projectMap.set(s.project, {
      evUnits: new Set(),
      evMUnits: new Set(),
      evEstimate: 0,
      evMEstimate: 0,
      paid: 0,
      balance: 0,
    });
  }

  let evEstimate = 0;
  let evMEstimate = 0;
  let evPaid = 0;
  let evMPaid = 0;
  let evBalance = 0;
  let evMBalance = 0;
  const evAllUnits = new Set<string>();
  const evMAllUnits = new Set<string>();

  for (const r of evRows) {
    const isEvM = r.workSubType === 'EV(M)';
    const entry = projectMap.get(r.project) || {
      evUnits: new Set(),
      evMUnits: new Set(),
      evEstimate: 0,
      evMEstimate: 0,
      paid: 0,
      balance: 0,
    };

    if (isEvM) {
      entry.evMUnits.add(r.unit);
      entry.evMEstimate += r.estimate;
      evMAllUnits.add(r.unit);
      evMEstimate += r.estimate;
      evMPaid += r.paid;
      evMBalance += r.balance;
    } else {
      entry.evUnits.add(r.unit);
      entry.evEstimate += r.estimate;
      evAllUnits.add(r.unit);
      evEstimate += r.estimate;
      evPaid += r.paid;
      evBalance += r.balance;
    }
    entry.paid += r.paid;
    entry.balance += r.balance;
    projectMap.set(r.project, entry);
  }

  const projects: EvProjectSummary[] = Array.from(projectMap.entries()).map(([project, d]) => {
    const sheetProj = sheetEvSummary?.projects.find(
      (p) => p.project.toLowerCase() === project.toLowerCase()
    );
    const evFlats = sheetProj && sheetProj.evFlats > 0 ? sheetProj.evFlats : d.evUnits.size;
    const evMFlats = sheetProj && sheetProj.evMFlats > 0 ? sheetProj.evMFlats : d.evMUnits.size;
    const projEvEst = sheetProj && sheetProj.evEstimate > 0 ? sheetProj.evEstimate : d.evEstimate;
    const projEvMEst = sheetProj && sheetProj.evMEstimate > 0 ? sheetProj.evMEstimate : d.evMEstimate;
    return {
      project,
      evFlats,
      evMFlats,
      totalFlats: evFlats + evMFlats,
      evEstimate: projEvEst,
      evMEstimate: projEvMEst,
      totalEstimate: projEvEst + projEvMEst,
      paid: d.paid,
      balance: d.balance,
    };
  });

  const useSheetTotals = Boolean(
    sheetEvSummary &&
      sheetEvSummary.fromSummaryR &&
      (sheetEvSummary.evFlats > 0 || sheetEvSummary.evMFlats > 0)
  );

  return {
    sourceTab: sheetEvSummary?.sourceTab,
    fromSummaryR: Boolean(sheetEvSummary?.fromSummaryR),
    evFlats: useSheetTotals ? sheetEvSummary!.evFlats : evAllUnits.size,
    evMFlats: useSheetTotals ? sheetEvSummary!.evMFlats : evMAllUnits.size,
    evEstimate:
      useSheetTotals && sheetEvSummary!.evEstimate > 0 ? sheetEvSummary!.evEstimate : evEstimate,
    evMEstimate:
      useSheetTotals && sheetEvSummary!.evMEstimate > 0 ? sheetEvSummary!.evMEstimate : evMEstimate,
    evPaid,
    evMPaid,
    evBalance,
    evMBalance,
    projects,
  };
}

export function getCollectionsMetrics(
  rows: DsDataRow[],
  referenceDateStr: string = REFERENCE_DATE_STR
) {
  const unpaidRows = rows.filter(
    (r) => r.paymentStatus === 'Partially Paid' || r.paymentStatus === 'Not at All Paid'
  );
  const unpaidFlats = computeFlatAggregates(unpaidRows);
  const partiallyPaidFlatsCount = unpaidFlats.filter(
    (f) => f.paymentStatus === 'Partially Paid'
  ).length;
  const notPaidFlatsCount = unpaidFlats.filter(
    (f) => f.paymentStatus === 'Not at All Paid'
  ).length;

  const totalFlatsCount = new Set(rows.map((r) => r.unit)).size;
  const netBalance = rows.reduce((s, r) => s + r.balance, 0);
  const pendingBalance = unpaidRows.reduce((s, r) => s + r.balance, 0);
  const overdueRows = unpaidRows.filter((r) => r.daysSinceSent > 90);
  const overdueBalance = overdueRows.reduce((s, r) => s + r.balance, 0);
  const overdueFlatsCount = new Set(overdueRows.map((r) => r.unit)).size;

  // Collected in last 30 days
  const refMs = new Date(`${referenceDateStr}T00:00:00Z`).getTime();
  const last30Rows = rows.filter((r) => {
    if (!r.receivedDate || r.paid <= 0) return false;
    const diff = (refMs - new Date(`${r.receivedDate}T00:00:00Z`).getTime()) / 86400000;
    return diff >= 0 && diff <= 30;
  });
  const collectedLast30 = last30Rows.reduce((s, r) => s + r.paid, 0);
  const collectedLast30Flats = new Set(last30Rows.map((r) => r.unit)).size;

  // Avg time to collect across Fully Paid flats
  const paidFlats = computeFlatAggregates(
    rows.filter((r) => r.paymentStatus === 'Fully Paid' && r.receivedDate && r.sentDate)
  );
  let totalLag = 0;
  for (const f of paidFlats) {
    const lag =
      (new Date(`${f.receivedDate}T00:00:00Z`).getTime() -
        new Date(`${f.sentDate}T00:00:00Z`).getTime()) /
      86400000;
    totalLag += Math.max(0, lag);
  }
  const avgDaysToCollect = paidFlats.length > 0 ? Math.round(totalLag / paidFlats.length) : 0;

  // Phase-wise & Block-wise balance amounts (Partially Paid & Not at All Paid, Project -> Phase -> Block)
  const phaseUnitsLookup = new Map<string, number>();
  const blockUnitsLookup = new Map<string, number>();
  for (const sp of PROJECT_PHASE_BLOCK_SPECS) {
    const pKey = `${sp.project}__${sp.phase}`;
    phaseUnitsLookup.set(pKey, (phaseUnitsLookup.get(pKey) || 0) + sp.overallUnits);
    blockUnitsLookup.set(`${sp.project}__${sp.phase}__${sp.block}`, sp.overallUnits);
  }

  const phaseMap = new Map<
    string,
    {
      project: string;
      phase: string;
      balance: number;
      flats: number;
      partiallyPaidFlats: number;
      notPaidFlats: number;
      overdueFlats: number;
    }
  >();
  const blockMap = new Map<
    string,
    {
      project: string;
      phase: string;
      block: string;
      balance: number;
      flats: number;
      partiallyPaidFlats: number;
      notPaidFlats: number;
      overdueFlats: number;
    }
  >();

  for (const f of unpaidFlats) {
    if (f.balance <= 0) continue;
    const isPartial = f.paymentStatus === 'Partially Paid';
    const ph = f.phase || 'NA';
    const pKey = `${f.project}__${ph}`;
    const pCur = phaseMap.get(pKey) || {
      project: f.project,
      phase: ph,
      balance: 0,
      flats: 0,
      partiallyPaidFlats: 0,
      notPaidFlats: 0,
      overdueFlats: 0,
    };
    pCur.balance += f.balance;
    pCur.flats += 1;
    if (isPartial) pCur.partiallyPaidFlats += 1;
    else pCur.notPaidFlats += 1;
    if (f.daysSinceSent > 90) pCur.overdueFlats += 1;
    phaseMap.set(pKey, pCur);

    const blk = f.block || 'NA';
    const bKey = `${f.project}__${ph}__${blk}`;
    const bCur = blockMap.get(bKey) || {
      project: f.project,
      phase: ph,
      block: blk,
      balance: 0,
      flats: 0,
      partiallyPaidFlats: 0,
      notPaidFlats: 0,
      overdueFlats: 0,
    };
    bCur.balance += f.balance;
    bCur.flats += 1;
    if (isPartial) bCur.partiallyPaidFlats += 1;
    else bCur.notPaidFlats += 1;
    if (f.daysSinceSent > 90) bCur.overdueFlats += 1;
    blockMap.set(bKey, bCur);
  }

  const pendingByPhase = Array.from(phaseMap.entries())
    .map(([key, d]) => ({
      key,
      project: d.project,
      phase: d.phase,
      label:
        d.phase === 'NA' || d.phase === 'All'
          ? `${d.project} (${d.phase})`
          : `${d.project} · ${d.phase}`,
      overallUnits: phaseUnitsLookup.get(key) || 0,
      balance: d.balance,
      avgBalancePerUnit: d.flats > 0 ? d.balance / d.flats : 0,
      flats: d.flats,
      partiallyPaidFlats: d.partiallyPaidFlats,
      notPaidFlats: d.notPaidFlats,
      overdueFlats: d.overdueFlats,
    }))
    .sort((a, b) => b.balance - a.balance);

  const pendingByBlock = Array.from(blockMap.entries())
    .map(([key, d]) => ({
      key,
      project: d.project,
      phase: d.phase,
      block: d.block,
      label:
        d.block === '-' || d.block === 'NA' || d.block === 'All'
          ? `${d.project} (${d.block})`
          : d.phase === 'Phase-I' || d.phase === 'Phase-II'
            ? `${d.project} · ${d.phase} · Block ${d.block}`
            : `${d.project} · Block ${d.block}`,
      overallUnits: blockUnitsLookup.get(key) || 0,
      balance: d.balance,
      avgBalancePerUnit: d.flats > 0 ? d.balance / d.flats : 0,
      flats: d.flats,
      partiallyPaidFlats: d.partiallyPaidFlats,
      notPaidFlats: d.notPaidFlats,
      overdueFlats: d.overdueFlats,
    }))
    .sort((a, b) => b.balance - a.balance);

  // Payment modes
  const totalPaidAll = rows.reduce((s, r) => s + r.paid, 0);
  const paymentModes = PAYMENT_MODE_ORDER.map((mode) => {
    const mRows = rows.filter((r) => r.paymentMode === mode);
    const amount = mRows.reduce((s, r) => s + r.paid, 0);
    const modeFlats = new Set(mRows.map((r) => r.unit)).size;
    return {
      mode: mode as Exclude<PaymentMode, ''>,
      amount,
      share: totalPaidAll > 0 ? amount / totalPaidAll : 0,
      flats: modeFlats,
      avgPerUnit: modeFlats > 0 ? amount / modeFlats : 0,
    };
  });

  // Top 15 unpaid balances
  const top15Pending = [...unpaidFlats]
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 15);

  return {
    totalFlatsCount,
    netBalance,
    pendingBalance,
    pendingFlatsCount: unpaidFlats.length,
    partiallyPaidFlatsCount,
    notPaidFlatsCount,
    overdueBalance,
    overdueFlatsCount,
    collectedLast30,
    collectedLast30Flats,
    avgCollectedLast30PerUnit: collectedLast30Flats > 0 ? collectedLast30 / collectedLast30Flats : 0,
    avgNetBalancePerUnit: totalFlatsCount > 0 ? netBalance / totalFlatsCount : 0,
    avgPendingBalancePerUnit: unpaidFlats.length > 0 ? pendingBalance / unpaidFlats.length : 0,
    avgOverduePerUnit: overdueFlatsCount > 0 ? overdueBalance / overdueFlatsCount : 0,
    avgDaysToCollect,
    pendingByPhase,
    pendingByBlock,
    paymentModes,
    totalPaidAll,
    top15Pending,
  };
}

export const AGE_GROUP_4_ORDER: Array<{ key: AgeGroup4; label: string }> = [
  { key: '0-30', label: '0–30 days' },
  { key: '30-90', label: '30–90 days' },
  { key: '90-180', label: '90–180 days' },
  { key: '180+', label: '> 180 days' },
];

export function getAgeGroup4Key(daysSinceSent: number): AgeGroup4 {
  if (daysSinceSent <= 30) return '0-30';
  if (daysSinceSent <= 90) return '30-90';
  if (daysSinceSent <= 180) return '90-180';
  return '180+';
}

export function getAgeGroup4Label(daysSinceSent: number): string {
  const key = getAgeGroup4Key(daysSinceSent);
  return AGE_GROUP_4_ORDER.find((a) => a.key === key)?.label || '0–30 days';
}

export interface AgeBucketSummaryRow {
  key: AgeGroup4;
  label: string;
  flats: number;
  unpaidFlats: number;
  partiallyPaidFlats: number;
  notPaidFlats: number;
  estimate: number;
  paid: number;
  unpaidBalance: number;
  avgEstPerUnit: number;
  avgBalPerUnit: number;
  shareOfBalance: number;
}

export function getAgeBucketSummaries(rows: DsDataRow[]): AgeBucketSummaryRow[] {
  const allFlats = computeFlatAggregates(rows);
  const unpaidRows = rows.filter(
    (r) => r.paymentStatus === 'Partially Paid' || r.paymentStatus === 'Not at All Paid'
  );
  const unpaidFlats = computeFlatAggregates(unpaidRows);

  const map = new Map<
    AgeGroup4,
    {
      flats: number;
      unpaidFlats: number;
      partiallyPaidFlats: number;
      notPaidFlats: number;
      estimate: number;
      paid: number;
      unpaidBalance: number;
    }
  >();

  for (const b of AGE_GROUP_4_ORDER) {
    map.set(b.key, {
      flats: 0,
      unpaidFlats: 0,
      partiallyPaidFlats: 0,
      notPaidFlats: 0,
      estimate: 0,
      paid: 0,
      unpaidBalance: 0,
    });
  }

  for (const f of allFlats) {
    const k = getAgeGroup4Key(f.daysSinceSent);
    const cur = map.get(k)!;
    cur.flats += 1;
    cur.estimate += f.estimate;
    cur.paid += f.paid;
  }

  let totalUnpaidBal = 0;
  for (const f of unpaidFlats) {
    if (f.balance <= 0) continue;
    const k = getAgeGroup4Key(f.daysSinceSent);
    const cur = map.get(k)!;
    cur.unpaidFlats += 1;
    if (f.paymentStatus === 'Partially Paid') cur.partiallyPaidFlats += 1;
    else cur.notPaidFlats += 1;
    cur.unpaidBalance += f.balance;
    totalUnpaidBal += f.balance;
  }

  return AGE_GROUP_4_ORDER.map((b) => {
    const d = map.get(b.key)!;
    return {
      key: b.key,
      label: b.label,
      flats: d.flats,
      unpaidFlats: d.unpaidFlats,
      partiallyPaidFlats: d.partiallyPaidFlats,
      notPaidFlats: d.notPaidFlats,
      estimate: d.estimate,
      paid: d.paid,
      unpaidBalance: d.unpaidBalance,
      avgEstPerUnit: d.flats > 0 ? d.estimate / d.flats : 0,
      avgBalPerUnit: d.unpaidFlats > 0 ? d.unpaidBalance / d.unpaidFlats : 0,
      shareOfBalance: totalUnpaidBal > 0 ? d.unpaidBalance / totalUnpaidBal : 0,
    };
  });
}

export interface AgeBifurcationRow {
  key: string;
  label: string;
  project: string;
  phase?: string;
  unpaidFlats: number;
  b0_30Bal: number;
  b0_30Flats: number;
  b30_90Bal: number;
  b30_90Flats: number;
  b90_180Bal: number;
  b90_180Flats: number;
  b180PlusBal: number;
  b180PlusFlats: number;
  totalBalance: number;
  avgBalPerUnit: number;
}

export function getAgeBifurcationByGroup(
  rows: DsDataRow[],
  groupBy: 'project' | 'phase'
): AgeBifurcationRow[] {
  const unpaidRows = rows.filter(
    (r) => r.paymentStatus === 'Partially Paid' || r.paymentStatus === 'Not at All Paid'
  );
  const unpaidFlats = computeFlatAggregates(unpaidRows);

  const map = new Map<string, AgeBifurcationRow>();

  for (const f of unpaidFlats) {
    if (f.balance <= 0) continue;
    const ph = f.phase || 'NA';
    const key = groupBy === 'project' ? f.project : `${f.project}__${ph}`;
    const label =
      groupBy === 'project'
        ? f.project
        : ph === 'NA' || ph === 'All'
          ? `${f.project} (${ph})`
          : `${f.project} · ${ph}`;

    const cur = map.get(key) || {
      key,
      label,
      project: f.project,
      phase: groupBy === 'phase' ? ph : undefined,
      unpaidFlats: 0,
      b0_30Bal: 0,
      b0_30Flats: 0,
      b30_90Bal: 0,
      b30_90Flats: 0,
      b90_180Bal: 0,
      b90_180Flats: 0,
      b180PlusBal: 0,
      b180PlusFlats: 0,
      totalBalance: 0,
      avgBalPerUnit: 0,
    };

    const ageKey = getAgeGroup4Key(f.daysSinceSent);
    cur.unpaidFlats += 1;
    cur.totalBalance += f.balance;

    if (ageKey === '0-30') {
      cur.b0_30Bal += f.balance;
      cur.b0_30Flats += 1;
    } else if (ageKey === '30-90') {
      cur.b30_90Bal += f.balance;
      cur.b30_90Flats += 1;
    } else if (ageKey === '90-180') {
      cur.b90_180Bal += f.balance;
      cur.b90_180Flats += 1;
    } else {
      cur.b180PlusBal += f.balance;
      cur.b180PlusFlats += 1;
    }

    cur.avgBalPerUnit = cur.unpaidFlats > 0 ? cur.totalBalance / cur.unpaidFlats : 0;
    map.set(key, cur);
  }

  return Array.from(map.values()).sort((a, b) => b.totalBalance - a.totalBalance);
}
