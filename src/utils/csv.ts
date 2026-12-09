import { buildDatasetFromProjectSummaries, getAgeBucket } from '../data/trackerData';
import {
  PROJECT_BLOCKS_MAP,
  PROJECT_PREFIX_MAP,
  ProjectSummaryInput,
  resolvePhaseForProjectBlock,
  WORK_CATEGORIES,
} from '../data/referenceTargets';
import {
  DsDataRow,
  EvProjectSummary,
  EvSummaryData,
  FlatAggregate,
  FlatStatus,
  PaymentMode,
  PaymentStatus,
  ProjectSummaryMeta,
  WorkCategory,
} from '../types/dashboard';

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportDsRowsCsv(filename: string, rows: DsDataRow[]) {
  const headers = [
    'Unit',
    'Project',
    'Phase',
    'Block',
    'Flat',
    'Customer',
    'Category',
    'Estimate',
    'Paid',
    'Balance',
    'Payment_Status',
    'Sent_Date',
    'Received_Date',
    'Flat_Status',
    'Payment_Mode',
    'Days_Since_Sent',
    'Age_Bucket',
  ];
  const dataRows = rows.map((r) => [
    r.unit,
    r.project,
    r.phase,
    r.block,
    r.flat,
    r.customer,
    r.category,
    Math.round(r.estimate),
    Math.round(r.paid),
    Math.round(r.balance),
    r.paymentStatus,
    r.sentDate,
    r.receivedDate,
    r.flatStatus,
    r.paymentMode,
    r.daysSinceSent,
    r.ageBucket,
  ]);
  downloadCsv(filename, headers, dataRows);
}

export function exportFlatAggregatesCsv(filename: string, flats: FlatAggregate[]) {
  const headers = [
    'Unit',
    'Project',
    'Phase',
    'Block',
    'Flat',
    'Customer',
    'Categories',
    'Estimate',
    'Paid',
    'Balance',
    'Payment_Status',
    'Sent_Date',
    'Received_Date',
    'Flat_Status',
    'Payment_Mode',
    'Days_Since_Sent',
  ];
  const dataRows = flats.map((f) => [
    f.unit,
    f.project,
    f.phase,
    f.block,
    f.flat,
    f.customer,
    f.categories.join('; '),
    Math.round(f.estimate),
    Math.round(f.paid),
    Math.round(f.balance),
    f.paymentStatus,
    f.sentDate,
    f.receivedDate,
    f.flatStatus,
    f.paymentMode,
    f.daysSinceSent,
  ]);
  downloadCsv(filename, headers, dataRows);
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeCategory(raw: string): WorkCategory {
  const found = WORK_CATEGORIES.find((c) => c.toLowerCase() === raw.trim().toLowerCase());
  if (found) return found;
  const low = raw.toLowerCase();
  if (low.includes('ev')) return 'EV Charger';
  if (low.includes('shower')) return 'Shower Glass';
  if (low.includes('grill')) return 'Utility Grills';
  if (low.includes('mesh')) return 'Utility Window Mesh';
  return 'Modification / Other Works';
}

function derivePaymentStatus(
  paid: number,
  balance: number,
  rawStatus?: string
): PaymentStatus {
  const low = (rawStatus || '').trim().toLowerCase();
  if (low.includes('not at all') || low === 'not paid' || low === 'unpaid') {
    return paid > 0 && balance > 0 ? 'Partially Paid' : balance <= 0 && paid > 0 ? 'Fully Paid' : 'Not at All Paid';
  }
  if (low.includes('partial')) {
    return balance <= 0 ? 'Fully Paid' : paid > 0 ? 'Partially Paid' : 'Not at All Paid';
  }
  if (balance <= 0) {
    return 'Fully Paid';
  }
  if (paid > 0) {
    return 'Partially Paid';
  }
  if (low === 'fully paid' || low === 'paid' || low === 'received' || low === 'completed' || low.includes('free')) {
    return balance <= 0 ? 'Fully Paid' : 'Not at All Paid';
  }
  return 'Not at All Paid';
}

function detectEvSubType(rawCategory: string, rawSubType?: string): 'EV' | 'EV(M)' | undefined {
  const combined = `${rawCategory} ${rawSubType || ''}`.toLowerCase();
  if (combined.includes('ev(m)') || combined.includes('ev (m)') || combined.includes('evm') || combined.includes('meter')) {
    return 'EV(M)';
  }
  if (combined.includes('ev')) {
    return 'EV';
  }
  return undefined;
}

function normalizeMode(raw: string): PaymentMode {
  const low = raw.trim().toLowerCase();
  if (low.includes('online') || low.includes('upi') || low.includes('imps')) return 'Online';
  if (low.includes('neft')) return 'NEFT';
  if (low.includes('rtgs')) return 'RTGS';
  if (low.includes('cheque') || low.includes('chq')) return 'Cheque';
  return '';
}

function normalizeFlatStatus(raw: string): FlatStatus {
  const low = raw.trim().toLowerCase();
  if (low.includes('hand')) return 'Handed Over';
  if (low.includes('reg')) return 'Registered';
  if (low.includes('cancel')) return 'Cancelled';
  return '';
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function formatIsoDateParts(year: number, month: number, day: number): string {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function normalizeSheetDate(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
    // Google Sheets / Excel serial date (epoch 1899-12-30 UTC)
    const utcMs = Date.UTC(1899, 11, 30) + Math.round(raw) * 86400000;
    return new Date(utcMs).toISOString().slice(0, 10);
  }
  const s = String(raw).trim();
  if (!s || s.startsWith('#')) return '';

  // ISO YYYY-MM-DD (or timestamp)
  const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return formatIsoDateParts(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // DD/MM/YYYY or DD-MM-YYYY (Indian sheets default to DMY; handle MDY if middle > 12)
  const slashMatch = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (slashMatch) {
    const p1 = Number(slashMatch[1]);
    const p2 = Number(slashMatch[2]);
    let yr = Number(slashMatch[3]);
    if (yr < 100) yr += 2000;
    if (p2 > 12) {
      return formatIsoDateParts(yr, p1, p2);
    }
    return formatIsoDateParts(yr, p2, p1);
  }

  // DD-MMM-YYYY or D MMM YYYY
  const textMatch = s.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{2,4})$/);
  if (textMatch) {
    const day = Number(textMatch[1]);
    const mKey = textMatch[2].slice(0, 3).toLowerCase();
    const month = MONTH_MAP[mKey];
    let yr = Number(textMatch[3]);
    if (yr < 100) yr += 2000;
    if (month) return formatIsoDateParts(yr, month, day);
  }

  const parsedMs = Date.parse(s);
  if (Number.isFinite(parsedMs)) {
    return new Date(parsedMs).toISOString().slice(0, 10);
  }
  return '';
}

function parseAmount(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? Math.max(0, raw) : 0;
  const s = String(raw ?? '').trim();
  if (!s || s === '-' || s.startsWith('#')) return 0;
  const num = Number(s.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

function parseSignedAmount(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const s = String(raw ?? '').trim();
  if (!s || s === '-' || s.startsWith('#')) return 0;
  const isParenNeg = s.startsWith('(') && s.endsWith(')');
  const num = Number(s.replace(/[^0-9.-]/g, ''));
  if (!Number.isFinite(num)) return 0;
  return isParenNeg ? -Math.abs(num) : num;
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export interface ParsedSheetData {
  rows: DsDataRow[];
  summaryUnits?: ProjectSummaryMeta[];
  mode: 'ds_data' | 'project_summary';
}

export function parseProjectSummaryMatrix(
  matrix: Array<Array<string | number>>,
  referenceDateStr: string = getTodayIsoDate()
): ParsedSheetData {
  const nonEmptyRows = matrix.filter((r) =>
    r.some((cell) => String(cell ?? '').trim().length > 0)
  );
  if (nonEmptyRows.length < 2) {
    throw new Error('Summary sheet must include a header row and at least one project row.');
  }

  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(8, nonEmptyRows.length); i++) {
    const normalized = nonEmptyRows[i].map((h) =>
      String(h ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
    );
    const hasProject = normalized.includes('project');
    const hasEst = normalized.some((h) =>
      ['extraworkamount', 'estimate', 'estimated', 'amount', 'totalamount'].includes(h)
    );
    if (hasProject && hasEst) {
      headerRowIdx = i;
      break;
    }
  }

  if (headerRowIdx < 0) {
    throw new Error('Summary headers not found.');
  }

  const headers = nonEmptyRows[headerRowIdx].map((h) =>
    String(h ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
  );
  const col = (aliases: string[]) => headers.findIndex((h) => aliases.some((a) => h === a));

  const idxProject = col(['project', 'projectname']);
  const idxTotalUnits = col(['totalnoofflats', 'totalflats', 'totalunits', 'noofflats']);
  const idxTaken = col([
    'totalflatsmodificationstaken',
    'flatsmodificationstaken',
    'modificationstaken',
    'unitswithextrawork',
    'flatswithextrawork',
    'flats',
  ]);
  const idxEst = col(['extraworkamount', 'estimate', 'estimated', 'estimatedvalue', 'amount']);
  const idxRec = col(['received', 'amountreceived', 'paid']);
  const idxBal = col(['balance', 'balanceoutstanding']);

  if (idxProject < 0 || idxEst < 0) {
    throw new Error('Missing Project or Extra Work Amount columns in Summary sheet.');
  }

  const targets: ProjectSummaryInput[] = [];
  const summaryUnits: ProjectSummaryMeta[] = [];

  for (let i = headerRowIdx + 1; i < nonEmptyRows.length; i++) {
    const cells = nonEmptyRows[i];
    const project = String(cells[idxProject] ?? '').trim();
    if (!project || project.startsWith('#')) continue;
    if (project.toLowerCase() === 'total' || project.toLowerCase() === 'grand total') continue;

    const estimateInr = Math.round(parseAmount(cells[idxEst]));
    const receivedInr = idxRec >= 0 ? Math.round(parseAmount(cells[idxRec])) : 0;
    const balanceInr =
      idxBal >= 0 ? Math.round(parseSignedAmount(cells[idxBal])) : estimateInr - receivedInr;
    const flatsWithExtraWork =
      idxTaken >= 0 ? Math.max(0, Math.round(parseAmount(cells[idxTaken]))) : 0;
    const totalUnits =
      idxTotalUnits >= 0
        ? Math.max(flatsWithExtraWork, Math.round(parseAmount(cells[idxTotalUnits])))
        : flatsWithExtraWork;

    if (estimateInr <= 0 && flatsWithExtraWork <= 0) continue;

    targets.push({
      project,
      prefix:
        PROJECT_PREFIX_MAP[project] ||
        project.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() ||
        'PRJ',
      totalUnits,
      flatsWithExtraWork: flatsWithExtraWork > 0 ? flatsWithExtraWork : 1,
      estimateInr,
      receivedInr,
      balanceInr,
      blocks: PROJECT_BLOCKS_MAP[project] || ['-'],
    });

    summaryUnits.push({
      project,
      overallUnits: totalUnits,
    });
  }

  if (targets.length === 0) {
    throw new Error('No valid project rows found in the Summary sheet.');
  }

  const rows = buildDatasetFromProjectSummaries(targets, referenceDateStr);
  return { rows, summaryUnits, mode: 'project_summary' };
}

export function parseDsDataMatrix(
  matrix: Array<Array<string | number>>,
  referenceDateStr: string = getTodayIsoDate()
): DsDataRow[] {
  const nonEmptyRows = matrix.filter((r) =>
    r.some((cell) => String(cell ?? '').trim().length > 0)
  );
  if (nonEmptyRows.length < 2) {
    throw new Error('Sheet must include a header row and at least one data row.');
  }

  // Find header row (usually row 0, or scan first 8 rows in case of title banner)
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(8, nonEmptyRows.length); i++) {
    const normalized = nonEmptyRows[i].map((h) =>
      String(h ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
    );
    if (normalized.includes('project') && normalized.includes('category')) {
      headerRowIdx = i;
      break;
    }
  }

  const headers = nonEmptyRows[headerRowIdx].map((h) =>
    String(h ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
  );
  const col = (nameAliases: string[]) =>
    headers.findIndex((h) => nameAliases.some((a) => h === a));

  const idxProject = col(['project', 'projectname']);
  const idxPhase = col(['phase']);
  const idxBlock = col(['block']);
  const idxFlat = col(['flat', 'flatno', 'unitno']);
  const idxUnit = col(['unit']);
  const idxCustomer = col(['customer', 'customername', 'name']);
  const idxCategory = col(['category', 'workcategory']);
  const idxSubType = col(['worksubtype', 'subtype', 'subcategory', 'evtype', 'type']);
  const idxEstimate = col(['estimate', 'estimated', 'est']);
  const idxPaid = col(['paid', 'received', 'amountreceived']);
  const idxBalance = col(['balance', 'balanceoutstanding']);
  const idxStatus = col(['paymentstatus', 'status']);
  const idxSent = col(['sentdate', 'estimatesentdate']);
  const idxRec = col(['receiveddate', 'paymentreceiveddate', 'paiddate']);
  const idxFlatStatus = col(['flatstatus']);
  const idxMode = col(['paymentmode', 'mode']);

  if (idxProject < 0 || idxCategory < 0 || idxEstimate < 0) {
    throw new Error(
      'Missing required DS_Data columns (Project, Category, Estimate). Check that the sheet tab has DS_Data headers.'
    );
  }

  const refMs = new Date(`${referenceDateStr}T00:00:00Z`).getTime();
  const parsed: DsDataRow[] = [];

  for (let i = headerRowIdx + 1; i < nonEmptyRows.length; i++) {
    const cells = nonEmptyRows[i];
    const rawProject = String(cells[idxProject] ?? '').trim();
    const rawCategory = String(cells[idxCategory] ?? '').trim();
    if (!rawProject || rawProject.startsWith('#') || !rawCategory || rawCategory.startsWith('#')) {
      continue;
    }

    const project = rawProject;
    const rawBlock = idxBlock >= 0 ? String(cells[idxBlock] ?? '').trim() : '';
    const block = rawBlock && !rawBlock.startsWith('#') ? rawBlock : 'NA';
    const rawPhase = idxPhase >= 0 ? String(cells[idxPhase] ?? '').trim() : '';
    const phase =
      rawPhase && !rawPhase.startsWith('#')
        ? rawPhase
        : resolvePhaseForProjectBlock(project, block);
    const rawFlat = idxFlat >= 0 ? String(cells[idxFlat] ?? '').trim() : '';
    const flat = rawFlat && !rawFlat.startsWith('#') ? rawFlat : String(i);
    const rawUnit = idxUnit >= 0 ? String(cells[idxUnit] ?? '').trim() : '';
    const unit =
      rawUnit && !rawUnit.startsWith('#')
        ? rawUnit
        : block === '-' || block === 'NA' || block === 'All' || !block
          ? `${project} ${flat}`
          : `${project} ${block}-${flat}`;

    const rawCustomer = idxCustomer >= 0 ? String(cells[idxCustomer] ?? '').trim() : '';
    const customer = rawCustomer && !rawCustomer.startsWith('#') ? rawCustomer : 'Customer';
    const category = normalizeCategory(rawCategory);
    const rawSubType = idxSubType >= 0 ? String(cells[idxSubType] ?? '').trim() : '';
    const workSubType = category === 'EV Charger' ? detectEvSubType(rawCategory, rawSubType) : undefined;
    const estimate = parseAmount(cells[idxEstimate]);
    const rawStatus = idxStatus >= 0 ? String(cells[idxStatus] ?? '').trim() : '';
    const isWaivedEvM =
      workSubType === 'EV(M)' ||
      rawStatus.toLowerCase().includes('waiv') ||
      rawStatus.toLowerCase().includes('free');
    if (estimate <= 0 && !isWaivedEvM) continue;

    const paid = idxPaid >= 0 ? parseAmount(cells[idxPaid]) : 0;
    const balance =
      idxBalance >= 0
        ? parseSignedAmount(cells[idxBalance])
        : estimate - paid;
    const paymentStatus = derivePaymentStatus(paid, balance, rawStatus);

    const sentDate =
      (idxSent >= 0 ? normalizeSheetDate(cells[idxSent]) : '') || referenceDateStr;
    const receivedDate = idxRec >= 0 ? normalizeSheetDate(cells[idxRec]) : '';
    const flatStatus =
      idxFlatStatus >= 0 ? normalizeFlatStatus(String(cells[idxFlatStatus] ?? '')) : '';
    const paymentMode =
      idxMode >= 0 ? normalizeMode(String(cells[idxMode] ?? '')) : '';

    const sentMs = new Date(`${sentDate}T00:00:00Z`).getTime();
    const daysSinceSent = Number.isFinite(sentMs)
      ? Math.max(0, Math.round((refMs - sentMs) / 86400000))
      : 0;

    parsed.push({
      id: `${unit}__${category}__${i}`,
      project,
      phase,
      block,
      flat,
      unit,
      customer,
      category,
      workSubType,
      estimate,
      paid,
      balance,
      paymentStatus,
      sentDate,
      receivedDate,
      flatStatus,
      paymentMode,
      daysSinceSent,
      ageBucket: getAgeBucket(daysSinceSent),
    });
  }

  if (parsed.length === 0) {
    throw new Error('No valid DS_Data rows with positive Estimate were found in this sheet.');
  }

  return parsed;
}

export function parseSummaryREvMatrix(
  matrix: Array<Array<string | number>>,
  sourceTab = 'Summary(R)'
): EvSummaryData | null {
  const nonEmpty = matrix.filter((r) =>
    r.some((c) => String(c ?? '').trim().length > 0)
  );
  if (nonEmpty.length < 2) return null;

  const normCell = (v: unknown) =>
    String(v ?? '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '');

  // Pattern A: Table with EV + EV(M) columns (standalone or side-by-side with Project column on left)
  const knownProjects = [
    'sky park',
    'glory',
    'gallaxy',
    'prithvi',
    'heights',
    'brilliance',
    'delight',
    'signet',
    'grand',
  ];

  for (let i = 0; i < Math.min(35, nonEmpty.length); i++) {
    const row = nonEmpty[i];
    const norms = row.map(normCell);
    const projIdx = norms.findIndex((c) => c === 'project' || c === 'projectname');
    const evMIdx = norms.findIndex(
      (c) => c === 'ev(m)' || c === 'evm' || c === 'ev(m)count' || c === 'evmcount' || c === 'evwaived'
    );
    const evIdx = norms.findIndex((c) => c === 'ev' || c === 'evcharger' || c === 'evcount');

    if (evIdx >= 0 || evMIdx >= 0) {
      const anchor = Math.max(evIdx, evMIdx);
      const estIdx = norms.findIndex(
        (c, idx) => idx > anchor && idx <= anchor + 4 && (c.includes('estimated') || c === 'estimate' || c === 'estamt')
      );
      const recIdx = norms.findIndex(
        (c, idx) => idx > anchor && idx <= anchor + 5 && (c.includes('received') || c.includes('amtreceived') || c === 'paid')
      );
      const balIdx = norms.findIndex(
        (c, idx) => idx > anchor && idx <= anchor + 6 && c.includes('balance')
      );

      const projMap = new Map<string, EvProjectSummary>();
      let currentProject = '';

      for (let r = i + 1; r < nonEmpty.length; r++) {
        const cells = nonEmpty[r];
        const leftText =
          projIdx >= 0
            ? String(cells[projIdx] ?? '').trim()
            : cells
                .slice(0, Math.min(4, anchor))
                .map((c) => String(c ?? '').trim())
                .find((t) => t.length > 0) || '';
        const lowLeft = leftText.toLowerCase();

        if (lowLeft === 'total' || lowLeft === 'grand total' || lowLeft.startsWith('avg')) break;
        if (lowLeft.includes('sub-total') || lowLeft.includes('subtotal')) continue;

        const matchedKnown = knownProjects.find((kp) => lowLeft.includes(kp));
        if (matchedKnown) {
          currentProject =
            matchedKnown === 'sky park'
              ? 'Sky Park'
              : matchedKnown.charAt(0).toUpperCase() + matchedKnown.slice(1);
        } else if (projIdx >= 0 && leftText && !lowLeft.startsWith('phase')) {
          currentProject = leftText;
        }

        const proj = currentProject || leftText;
        if (!proj) continue;

        const evVal = evIdx >= 0 ? Math.round(parseAmount(cells[evIdx])) : 0;
        const evMVal = evMIdx >= 0 ? Math.round(parseAmount(cells[evMIdx])) : 0;
        const estVal = estIdx >= 0 ? Math.round(parseAmount(cells[estIdx])) : 0;
        const recVal = recIdx >= 0 ? Math.round(parseAmount(cells[recIdx])) : 0;
        const balVal = balIdx >= 0 ? Math.round(parseSignedAmount(cells[balIdx])) : 0;

        if (evVal === 0 && evMVal === 0 && estVal === 0 && recVal === 0 && balVal === 0) continue;

        const isAmount = estIdx < 0 && (evVal > 500 || evMVal > 500);
        const evFlats = isAmount ? 0 : evVal;
        const evMFlats = isAmount ? 0 : evMVal;
        const evEst = estIdx >= 0 ? estVal : isAmount ? evVal : 0;
        const evMEst = estIdx >= 0 ? 0 : isAmount ? evMVal : 0;

        const cur = projMap.get(proj) || {
          project: proj,
          evFlats: 0,
          evMFlats: 0,
          totalFlats: 0,
          evEstimate: 0,
          evMEstimate: 0,
          totalEstimate: 0,
          paid: 0,
          balance: 0,
        };
        cur.evFlats += evFlats;
        cur.evMFlats += evMFlats;
        cur.totalFlats += evFlats + evMFlats;
        cur.evEstimate += evEst;
        cur.evMEstimate += evMEst;
        cur.totalEstimate += evEst + evMEst;
        cur.paid += recVal;
        cur.balance += balVal;
        projMap.set(proj, cur);
      }

      const projects = Array.from(projMap.values());
      if (projects.length > 0) {
        return {
          sourceTab,
          fromSummaryR: true,
          evFlats: projects.reduce((s, p) => s + p.evFlats, 0),
          evMFlats: projects.reduce((s, p) => s + p.evMFlats, 0),
          evEstimate: projects.reduce((s, p) => s + p.evEstimate, 0),
          evMEstimate: projects.reduce((s, p) => s + p.evMEstimate, 0),
          evPaid: projects.reduce((s, p) => s + p.paid, 0),
          evMPaid: 0,
          evBalance: projects.reduce((s, p) => s + p.balance, 0),
          evMBalance: 0,
          projects,
        };
      }
    }
  }

  // Pattern B: Summary rows labeled EV and EV(M)
  let evFlats = 0;
  let evMFlats = 0;
  let evEstimate = 0;
  let evMEstimate = 0;
  let foundAny = false;

  for (const row of nonEmpty) {
    const labelIdx = row.findIndex((c) => {
      const n = normCell(c);
      return n === 'ev' || n === 'ev(m)' || n === 'evm';
    });
    if (labelIdx < 0) continue;
    const label = normCell(row[labelIdx]);
    const nums = row
      .slice(labelIdx + 1)
      .map((c) => parseAmount(c))
      .filter((v) => v > 0);
    if (nums.length === 0) continue;
    foundAny = true;
    const flats = nums.find((v) => v <= 500) || 0;
    const amt = nums.find((v) => v > 500) || 0;
    if (label === 'ev(m)' || label === 'evm') {
      evMFlats += Math.round(flats);
      evMEstimate += Math.round(amt);
    } else {
      evFlats += Math.round(flats);
      evEstimate += Math.round(amt);
    }
  }

  if (!foundAny) return null;
  return {
    sourceTab,
    fromSummaryR: true,
    evFlats,
    evMFlats,
    evEstimate,
    evMEstimate,
    evPaid: 0,
    evMPaid: 0,
    evBalance: 0,
    evMBalance: 0,
    projects: [],
  };
}

export function parseGoogleSheetMatrix(
  matrix: Array<Array<string | number>>,
  referenceDateStr: string = getTodayIsoDate()
): ParsedSheetData {
  // Check if matrix has DS_Data headers first; if not, check Project Summary headers
  const nonEmptyRows = matrix.filter((r) =>
    r.some((cell) => String(cell ?? '').trim().length > 0)
  );
  let hasDsDataHeaders = false;
  for (let i = 0; i < Math.min(8, nonEmptyRows.length); i++) {
    const normalized = nonEmptyRows[i].map((h) =>
      String(h ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
    );
    if (normalized.includes('project') && normalized.includes('category')) {
      hasDsDataHeaders = true;
      break;
    }
  }

  if (hasDsDataHeaders) {
    return {
      rows: parseDsDataMatrix(matrix, referenceDateStr),
      mode: 'ds_data',
    };
  }

  return parseProjectSummaryMatrix(matrix, referenceDateStr);
}

export function parseDsDataCsv(
  csvText: string,
  referenceDateStr: string = getTodayIsoDate()
): DsDataRow[] {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least one data row.');
  }
  const matrix = lines.map((line) => parseCsvLine(line));
  return parseGoogleSheetMatrix(matrix, referenceDateStr).rows;
}

export function parseGoogleSheetCsv(
  csvText: string,
  referenceDateStr: string = getTodayIsoDate()
): ParsedSheetData {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least one data row.');
  }
  const matrix = lines.map((line) => parseCsvLine(line));
  return parseGoogleSheetMatrix(matrix, referenceDateStr);
}

