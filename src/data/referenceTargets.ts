import {
  PaymentMode,
  PaymentStatus,
  ProjectBlockSpec,
  ProjectSummaryMeta,
  WorkCategory,
} from '../types/dashboard';

export const REFERENCE_DATE_STR = '2026-12-05';
export const REFERENCE_DATE_LABEL = '5 Dec 2026';

export const WORK_CATEGORIES: WorkCategory[] = [
  'EV Charger',
  'Shower Glass',
  'Utility Grills',
  'Utility Window Mesh',
  'Modification / Other Works',
];

export const CATEGORY_COLORS: Record<WorkCategory, string> = {
  'EV Charger': '#2563EB',
  'Shower Glass': '#D9435A',
  'Utility Grills': '#2D8A5B',
  'Utility Window Mesh': '#7C5295',
  'Modification / Other Works': '#C47D2B',
};

export const PAYMENT_STATUS_ORDER: PaymentStatus[] = [
  'Fully Paid',
  'Partially Paid',
  'Not at All Paid',
];

export const PAYMENT_STATUS_COLORS: Record<PaymentStatus, string> = {
  'Fully Paid': '#248A5A',
  'Partially Paid': '#D98A22',
  'Not at All Paid': '#B83B2B',
};

export const PAYMENT_MODE_ORDER: Exclude<PaymentMode, ''>[] = [
  'Online',
  'NEFT',
  'RTGS',
  'Cheque',
];

export const PAYMENT_MODE_COLORS: Record<Exclude<PaymentMode, ''>, string> = {
  Online: '#3B6E75',
  NEFT: '#9C5B1B',
  RTGS: '#85929E',
  Cheque: '#2B6CB0',
};

export const AGE_BUCKETS = ['0–30', '31–60', '61–90', '91–180', '180+'] as const;

export interface ProjectSummaryInput {
  project: string;
  prefix: string;
  totalUnits: number;
  flatsWithExtraWork: number;
  estimateInr: number;
  receivedInr: number;
  balanceInr: number;
  blocks: string[];
}

export const SUMMARY_UNITS_DEFAULT: ProjectSummaryMeta[] = [
  { project: 'Sky Park', overallUnits: 272 },
  { project: 'Glory', overallUnits: 102 },
  { project: 'Gallaxy', overallUnits: 2010 },
  { project: 'Prithvi', overallUnits: 900 },
  { project: 'Heights', overallUnits: 620 },
  { project: 'Brilliance', overallUnits: 200 },
  { project: 'Delight', overallUnits: 105 },
  { project: 'Signet', overallUnits: 320 },
  { project: 'Grand', overallUnits: 60 },
];

export const PROJECT_PREFIX_MAP: Record<string, string> = {
  'Sky Park': 'OSP',
  Glory: 'GRY',
  Gallaxy: 'OGL',
  Prithvi: 'OP',
  Heights: 'OH',
  Brilliance: 'OB',
  Delight: 'OD',
  Signet: 'OS',
  Grand: 'OG',
};

// Exact master Project -> Code -> Phase -> Block -> Overall Units breakdown (Total = 4,589)
export const PROJECT_PHASE_BLOCK_SPECS: ProjectBlockSpec[] = [
  // 1. Brilliance (OB) — 200
  { project: 'Brilliance', code: 'OB', phase: 'All', block: 'All', overallUnits: 200 },
  // 2. Delight (OD) — 105
  { project: 'Delight', code: 'OD', phase: 'NA', block: 'All', overallUnits: 105 },
  // 3. Heights (OH) — Phase-I (300) + Phase-II (320) = 620
  { project: 'Heights', code: 'OH', phase: 'Phase-I', block: 'F', overallUnits: 60 },
  { project: 'Heights', code: 'OH', phase: 'Phase-I', block: 'G', overallUnits: 60 },
  { project: 'Heights', code: 'OH', phase: 'Phase-I', block: 'H', overallUnits: 60 },
  { project: 'Heights', code: 'OH', phase: 'Phase-I', block: 'I', overallUnits: 80 },
  { project: 'Heights', code: 'OH', phase: 'Phase-I', block: 'J', overallUnits: 40 },
  { project: 'Heights', code: 'OH', phase: 'Phase-II', block: 'A', overallUnits: 60 },
  { project: 'Heights', code: 'OH', phase: 'Phase-II', block: 'B', overallUnits: 80 },
  { project: 'Heights', code: 'OH', phase: 'Phase-II', block: 'C', overallUnits: 60 },
  { project: 'Heights', code: 'OH', phase: 'Phase-II', block: 'D', overallUnits: 60 },
  { project: 'Heights', code: 'OH', phase: 'Phase-II', block: 'E', overallUnits: 60 },
  // 4. Signet (OS) — 320
  { project: 'Signet', code: 'OS', phase: 'NA', block: 'All', overallUnits: 320 },
  // 5. Grand (OG) — 60
  { project: 'Grand', code: 'OG', phase: 'NA', block: 'NA', overallUnits: 60 },
  // 6. Prithvi (OP) — Phase-I (480) + Phase-II (420) = 900
  { project: 'Prithvi', code: 'OP', phase: 'Phase-I', block: 'A', overallUnits: 90 },
  { project: 'Prithvi', code: 'OP', phase: 'Phase-I', block: 'B', overallUnits: 60 },
  { project: 'Prithvi', code: 'OP', phase: 'Phase-I', block: 'C', overallUnits: 90 },
  { project: 'Prithvi', code: 'OP', phase: 'Phase-I', block: 'D', overallUnits: 90 },
  { project: 'Prithvi', code: 'OP', phase: 'Phase-I', block: 'E', overallUnits: 90 },
  { project: 'Prithvi', code: 'OP', phase: 'Phase-I', block: 'K', overallUnits: 60 },
  { project: 'Prithvi', code: 'OP', phase: 'Phase-II', block: 'F', overallUnits: 90 },
  { project: 'Prithvi', code: 'OP', phase: 'Phase-II', block: 'G', overallUnits: 90 },
  { project: 'Prithvi', code: 'OP', phase: 'Phase-II', block: 'H', overallUnits: 90 },
  { project: 'Prithvi', code: 'OP', phase: 'Phase-II', block: 'I', overallUnits: 90 },
  { project: 'Prithvi', code: 'OP', phase: 'Phase-II', block: 'J', overallUnits: 60 },
  // 7. Glory (GRY) — 102
  { project: 'Glory', code: 'GRY', phase: 'NA', block: 'NA', overallUnits: 102 },
  // 8. Gallaxy (OGL) — Phase-I (1,080) + Phase-II (930) = 2,010
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-I', block: 'C', overallUnits: 90 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-I', block: 'D', overallUnits: 90 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-I', block: 'J', overallUnits: 120 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-I', block: 'M', overallUnits: 90 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-I', block: 'N', overallUnits: 120 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-I', block: 'O', overallUnits: 90 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-I', block: 'P', overallUnits: 120 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-I', block: 'Q', overallUnits: 90 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-I', block: 'R', overallUnits: 90 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-I', block: 'S', overallUnits: 90 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-I', block: 'T', overallUnits: 90 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-II', block: 'A', overallUnits: 90 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-II', block: 'B', overallUnits: 120 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-II', block: 'E', overallUnits: 90 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-II', block: 'F', overallUnits: 90 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-II', block: 'G', overallUnits: 90 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-II', block: 'H', overallUnits: 120 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-II', block: 'I', overallUnits: 120 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-II', block: 'K', overallUnits: 90 },
  { project: 'Gallaxy', code: 'OGL', phase: 'Phase-II', block: 'L', overallUnits: 120 },
  // 9. Sky Park (OSP) — 272
  { project: 'Sky Park', code: 'OSP', phase: 'NA', block: 'NA', overallUnits: 272 },
];

export const PROJECT_BLOCKS_MAP: Record<string, string[]> = {
  'Sky Park': ['NA'],
  Glory: ['NA'],
  Gallaxy: ['C', 'D', 'J', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'A', 'B', 'E', 'F', 'G', 'H', 'I', 'K', 'L'],
  Prithvi: ['A', 'B', 'C', 'D', 'E', 'K', 'F', 'G', 'H', 'I', 'J'],
  Heights: ['F', 'G', 'H', 'I', 'J', 'A', 'B', 'C', 'D', 'E'],
  Brilliance: ['All'],
  Delight: ['All'],
  Signet: ['All'],
  Grand: ['NA'],
};

export function getProjectBlockSpecs(project: string): ProjectBlockSpec[] {
  return PROJECT_PHASE_BLOCK_SPECS.filter(
    (s) => s.project.toLowerCase() === project.trim().toLowerCase()
  );
}

export function resolvePhaseForProjectBlock(project: string, block: string): string {
  const normProj = project.trim().toLowerCase();
  const normBlock = block.trim().toLowerCase();
  const specs = PROJECT_PHASE_BLOCK_SPECS.filter((s) => s.project.toLowerCase() === normProj);
  if (specs.length === 0) return 'NA';
  const match = specs.find((s) => s.block.toLowerCase() === normBlock);
  if (match) return match.phase;
  // If block is '-' or empty, return project's first/default phase
  return specs[0].phase;
}

// Exact values matching the connected Google Sheet summary tab
// ("All Projects Customization Payment Details Since April, 2024.")
export const GOOGLE_SHEET_PROJECT_TARGETS: ProjectSummaryInput[] = [
  {
    project: 'Sky Park',
    prefix: 'OSP',
    totalUnits: 272,
    flatsWithExtraWork: 39,
    estimateInr: 4287973,
    receivedInr: 3705605,
    balanceInr: 582368,
    blocks: PROJECT_BLOCKS_MAP['Sky Park'],
  },
  {
    project: 'Glory',
    prefix: 'GRY',
    totalUnits: 102,
    flatsWithExtraWork: 24,
    estimateInr: 5248764,
    receivedInr: 5147417,
    balanceInr: 101347,
    blocks: PROJECT_BLOCKS_MAP['Glory'],
  },
  {
    project: 'Gallaxy',
    prefix: 'OGL',
    totalUnits: 2010,
    flatsWithExtraWork: 63,
    estimateInr: 7095986,
    receivedInr: 7165866,
    balanceInr: -69880,
    blocks: PROJECT_BLOCKS_MAP['Gallaxy'],
  },
  {
    project: 'Prithvi',
    prefix: 'OP',
    totalUnits: 900,
    flatsWithExtraWork: 41,
    estimateInr: 1629424,
    receivedInr: 1460488,
    balanceInr: 168936,
    blocks: PROJECT_BLOCKS_MAP['Prithvi'],
  },
  {
    project: 'Heights',
    prefix: 'OH',
    totalUnits: 620,
    flatsWithExtraWork: 40,
    estimateInr: 3700648,
    receivedInr: 2041088,
    balanceInr: 1659560,
    blocks: PROJECT_BLOCKS_MAP['Heights'],
  },
  {
    project: 'Brilliance',
    prefix: 'OB',
    totalUnits: 200,
    flatsWithExtraWork: 9,
    estimateInr: 215690,
    receivedInr: 215690,
    balanceInr: 0,
    blocks: PROJECT_BLOCKS_MAP['Brilliance'],
  },
  {
    project: 'Delight',
    prefix: 'OD',
    totalUnits: 105,
    flatsWithExtraWork: 5,
    estimateInr: 64780,
    receivedInr: 44010,
    balanceInr: 0,
    blocks: PROJECT_BLOCKS_MAP['Delight'],
  },
  {
    project: 'Signet',
    prefix: 'OS',
    totalUnits: 320,
    flatsWithExtraWork: 5,
    estimateInr: 1285444,
    receivedInr: 1285444,
    balanceInr: 0,
    blocks: PROJECT_BLOCKS_MAP['Signet'],
  },
  {
    project: 'Grand',
    prefix: 'OG',
    totalUnits: 60,
    flatsWithExtraWork: 2,
    estimateInr: 215220,
    receivedInr: 215220,
    balanceInr: 0,
    blocks: PROJECT_BLOCKS_MAP['Grand'],
  },
];

export const MONTHLY_TREND_SERIES: Array<{ month: string; label: string; estL: number; recL: number }> = [];
