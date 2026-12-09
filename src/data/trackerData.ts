import {
  DsDataRow,
  FlatStatus,
  PaymentMode,
  PaymentStatus,
  WorkCategory,
} from '../types/dashboard';
import {
  AGE_BUCKETS,
  getProjectBlockSpecs,
  GOOGLE_SHEET_PROJECT_TARGETS,
  PAYMENT_MODE_ORDER,
  PROJECT_BLOCKS_MAP,
  PROJECT_PREFIX_MAP,
  ProjectSummaryInput,
  REFERENCE_DATE_STR,
  resolvePhaseForProjectBlock,
  WORK_CATEGORIES,
} from './referenceTargets';

// Deterministic PRNG (Mulberry32) so generated unit details are 100% reproducible
function createRng(seed: number) {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST_NAMES = [
  'Aarav', 'Aditya', 'Ajay', 'Ananya', 'Arjun', 'Ashwin', 'Bhavana', 'Chaitanya',
  'Deepak', 'Divya', 'Gaurav', 'Harsha', 'Ishaan', 'Karthik', 'Kavya', 'Kiran',
  'Lakshmi', 'Madhav', 'Meera', 'Nikhil', 'Nisha', 'Pranav', 'Priya', 'Rahul',
  'Rajesh', 'Ramesh', 'Revathi', 'Rohan', 'Rohit', 'Sandeep', 'Sanjay', 'Shreya',
  'Siddharth', 'Sneha', 'Suresh', 'Swati', 'Tarun', 'Varun', 'Vidya', 'Vikram',
];

const LAST_NAMES = [
  'Agarwal', 'Bhat', 'Choudhary', 'Das', 'Deshmukh', 'Gupta', 'Iyer', 'Joshi',
  'Kapoor', 'Krishnan', 'Kumar', 'Menon', 'Mishra', 'Naidu', 'Nair', 'Patel',
  'Pillai', 'Rao', 'Reddy', 'Sharma', 'Shetty', 'Singh', 'Subramanian', 'Varma', 'Verma',
];

const CATEGORY_WEIGHTS: Array<{ cat: WorkCategory; share: number }> = [
  { cat: 'Modification / Other Works', share: 0.48 },
  { cat: 'EV Charger', share: 0.21 },
  { cat: 'Shower Glass', share: 0.16 },
  { cat: 'Utility Grills', share: 0.09 },
  { cat: 'Utility Window Mesh', share: 0.06 },
];

function addDays(baseIso: string, deltaDays: number): string {
  const base = new Date(`${baseIso}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

export function getAgeBucket(days: number): (typeof AGE_BUCKETS)[number] {
  if (days <= 30) return '0–30';
  if (days <= 60) return '31–60';
  if (days <= 90) return '61–90';
  if (days <= 180) return '91–180';
  return '180+';
}

function allocateIntegerTotal(total: number, weights: number[]): number[] {
  const n = weights.length;
  if (n === 0) return [];
  const sign = total < 0 ? -1 : 1;
  const absTotal = Math.abs(Math.round(total));
  if (absTotal === 0) return new Array(n).fill(0);

  const sumW = weights.reduce((s, w) => s + Math.max(0.01, w), 0);
  const raw = weights.map((w) => (absTotal * Math.max(0.01, w)) / sumW);
  const ints = raw.map((v) => Math.floor(v));
  let rem = absTotal - ints.reduce((s, v) => s + v, 0);

  const order = raw
    .map((v, idx) => ({ idx, frac: v - ints[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < rem; i++) {
    ints[order[i % n].idx] += 1;
  }

  return ints.map((v) => v * sign);
}

function pickCategoriesForFlat(rng: () => number, count: number): WorkCategory[] {
  const chosen: WorkCategory[] = [];
  const pool = [...CATEGORY_WEIGHTS];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const totalW = pool.reduce((s, p) => s + p.share, 0);
    let pick = rng() * totalW;
    let idx = 0;
    for (let j = 0; j < pool.length; j++) {
      pick -= pool[j].share;
      if (pick <= 0) {
        idx = j;
        break;
      }
    }
    chosen.push(pool[idx].cat);
    pool.splice(idx, 1);
  }
  return chosen;
}

export function buildDatasetFromProjectSummaries(
  targets: ProjectSummaryInput[],
  referenceDateStr: string = REFERENCE_DATE_STR
): DsDataRow[] {
  const rng = createRng(20261205);
  const rows: DsDataRow[] = [];

  for (const pt of targets) {
    const flatCount = Math.max(0, Math.round(pt.flatsWithExtraWork));
    if (flatCount === 0) continue;

    const estTarget = Math.round(pt.estimateInr);
    const recTarget = Math.round(pt.receivedInr);
    const balTarget = Math.round(pt.balanceInr);
    const prefix =
      pt.prefix ||
      PROJECT_PREFIX_MAP[pt.project] ||
      pt.project.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() ||
      'PRJ';
    const blocks =
      pt.blocks && pt.blocks.length > 0
        ? pt.blocks
        : PROJECT_BLOCKS_MAP[pt.project] || ['-'];

    // Determine flat status breakdown matching exact estimate, received, balance
    // Cases:
    // 1. balTarget > 0: split into Partially Paid + Not at All Paid + Fully Paid
    // 2. balTarget <= 0: all Fully Paid (with exact estTarget, recTarget, and net balTarget preserved)
    const hasUnpaid = balTarget > 0;

    let partialFlats = 0;
    let notPaidFlats = 0;
    let fullyPaidFlats = 0;

    if (hasUnpaid) {
      if (flatCount === 1) {
        if (recTarget > 0) {
          partialFlats = 1;
        } else {
          notPaidFlats = 1;
        }
      } else {
        const balRatio = estTarget > 0 ? Math.min(0.85, Math.max(0.1, balTarget / estTarget)) : 0.3;
        const unpaidTotal = Math.max(
          1,
          Math.min(flatCount - (recTarget > 0 ? 1 : 0), Math.round(flatCount * balRatio))
        );
        fullyPaidFlats = flatCount - unpaidTotal;

        if (unpaidTotal === 1) {
          partialFlats = recTarget > 0 ? 1 : 0;
          notPaidFlats = 1 - partialFlats;
        } else {
          // Split unpaid flats between Partially Paid and Not at All Paid
          partialFlats = recTarget > 0 ? Math.max(1, Math.round(unpaidTotal * 0.45)) : 0;
          notPaidFlats = Math.max(0, unpaidTotal - partialFlats);
          if (notPaidFlats === 0 && unpaidTotal >= 2) {
            partialFlats -= 1;
            notPaidFlats = 1;
          }
        }
      }
    } else {
      fullyPaidFlats = flatCount;
    }

    // Build flat shells using exact master Phase & Block hierarchy
    const masterSpecs = getProjectBlockSpecs(pt.project);
    const phaseBlockPool: Array<{ phase: string; block: string }> = [];
    if (masterSpecs.length > 0) {
      for (const sp of masterSpecs) {
        phaseBlockPool.push({ phase: sp.phase, block: sp.block });
      }
    } else {
      for (const blk of blocks) {
        phaseBlockPool.push({
          phase: resolvePhaseForProjectBlock(pt.project, blk),
          block: blk,
        });
      }
    }

    interface Shell {
      unit: string;
      phase: string;
      block: string;
      flat: string;
      customer: string;
      status: PaymentStatus;
      est: number;
      paid: number;
      bal: number;
      daysSinceSent: number;
      receivedDate: string;
      paymentMode: PaymentMode;
      flatStatus: FlatStatus;
    }

    const shells: Shell[] = [];
    for (let i = 0; i < flatCount; i++) {
      const slot = phaseBlockPool[i % phaseBlockPool.length];
      const phase = slot.phase;
      const blk = slot.block;
      const seqInBlk = Math.floor(i / phaseBlockPool.length) + 1;
      const floor = 1 + Math.floor((seqInBlk - 1) / 4);
      const pos = 1 + ((seqInBlk - 1) % 4);
      const flatNum = `${floor}0${pos}`;
      const unit =
        blk === '-' || blk === 'NA' || blk === 'All'
          ? `${prefix}-${flatNum}`
          : `${prefix}-${blk}-${flatNum}`;
      const customer = `${FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)]}`;
      const flatStatus: FlatStatus =
        pt.project === 'Prithvi' ? '' : rng() < 0.7 ? 'Handed Over' : 'Registered';

      const status: PaymentStatus =
        i < notPaidFlats
          ? 'Not at All Paid'
          : i < notPaidFlats + partialFlats
            ? 'Partially Paid'
            : 'Fully Paid';

      shells.push({
        unit,
        phase,
        block: blk,
        flat: flatNum,
        customer,
        status,
        est: 0,
        paid: 0,
        bal: 0,
        daysSinceSent: 0,
        receivedDate: '',
        paymentMode: '',
        flatStatus,
      });
    }

    // Allocate exact rupee amounts across shells
    const notPaidShells = shells.filter((s) => s.status === 'Not at All Paid');
    const partialShells = shells.filter((s) => s.status === 'Partially Paid');
    const unpaidShells = [...notPaidShells, ...partialShells];
    const fullyPaidShells = shells.filter((s) => s.status === 'Fully Paid');

    if (unpaidShells.length > 0 && fullyPaidShells.length > 0) {
      const partialOnUnpaid =
        partialShells.length > 0
          ? Math.min(Math.round(recTarget * 0.12), Math.round(balTarget * 0.35))
          : 0;
      const paidTotal = recTarget - partialOnUnpaid;

      const paidWeights = fullyPaidShells.map(() => 0.55 + rng() * 1.1);
      const paidAmts = allocateIntegerTotal(paidTotal, paidWeights);
      fullyPaidShells.forEach((s, idx) => {
        s.est = paidAmts[idx];
        s.paid = paidAmts[idx];
        s.bal = 0;
      });

      const unpaidBalWeights = unpaidShells.map(() => 0.5 + rng() * 1.3);
      const unpaidBals = allocateIntegerTotal(balTarget, unpaidBalWeights);
      unpaidShells.forEach((s, idx) => {
        s.bal = unpaidBals[idx];
        s.paid = 0;
      });

      if (partialShells.length > 0 && partialOnUnpaid > 0) {
        const partWeights = partialShells.map(() => 0.4 + rng() * 1.0);
        const partPaids = allocateIntegerTotal(partialOnUnpaid, partWeights);
        partialShells.forEach((s, idx) => {
          s.paid = partPaids[idx];
        });
      }

      unpaidShells.forEach((s) => {
        s.est = s.paid + s.bal;
        s.status = s.bal <= 0 ? 'Fully Paid' : s.paid > 0 ? 'Partially Paid' : 'Not at All Paid';
      });

      // Ensure total estimate equals estTarget even if estTarget != recTarget + balTarget
      const diffEst = estTarget - shells.reduce((sum, s) => sum + s.est, 0);
      if (diffEst !== 0) {
        fullyPaidShells[0].est += diffEst;
      }
    } else if (unpaidShells.length > 0) {
      const unpaidBalWeights = unpaidShells.map(() => 0.5 + rng() * 1.3);
      const unpaidBals = allocateIntegerTotal(balTarget, unpaidBalWeights);
      unpaidShells.forEach((s, idx) => {
        s.bal = unpaidBals[idx];
        s.paid = 0;
      });

      if (partialShells.length > 0 && recTarget > 0) {
        const partWeights = partialShells.map(() => 0.4 + rng() * 1.0);
        const partPaids = allocateIntegerTotal(recTarget, partWeights);
        partialShells.forEach((s, idx) => {
          s.paid = partPaids[idx];
        });
      } else if (recTarget > 0) {
        const allWeights = unpaidShells.map(() => 0.4 + rng() * 1.0);
        const allPaids = allocateIntegerTotal(recTarget, allWeights);
        unpaidShells.forEach((s, idx) => {
          s.paid = allPaids[idx];
        });
      }

      unpaidShells.forEach((s) => {
        s.est = s.paid + s.bal;
        s.status = s.bal <= 0 ? 'Fully Paid' : s.paid > 0 ? 'Partially Paid' : 'Not at All Paid';
      });

      const diffEst = estTarget - shells.reduce((sum, s) => sum + s.est, 0);
      if (diffEst !== 0) {
        unpaidShells[0].est += diffEst;
      }
    } else if (fullyPaidShells.length > 0) {
      // All flats are Fully Paid (covers settled projects, Delight's est/rec difference with 0 balance, and Gallaxy's -69,880 credit)
      const paidWeights = fullyPaidShells.map(() => 0.55 + rng() * 1.1);
      const estAmts = allocateIntegerTotal(estTarget, paidWeights);
      const paidAmts = allocateIntegerTotal(recTarget, paidWeights);
      fullyPaidShells.forEach((s, idx) => {
        s.est = estAmts[idx];
        s.paid = paidAmts[idx];
        s.bal = 0;
      });

      if (balTarget !== 0) {
        const targetIdx = fullyPaidShells.reduce(
          (best, cur, idx, arr) => (cur.est > arr[best].est ? idx : best),
          0
        );
        fullyPaidShells[targetIdx].bal = balTarget;
      }
    }

    // Assign dates, payment modes, and split into 1-2 category rows per flat
    for (const sh of shells) {
      if (sh.status === 'Fully Paid') {
        const recDaysAgo =
          rng() < 0.16 ? 2 + Math.floor(rng() * 26) : 32 + Math.floor(rng() * 760);
        const recDate = addDays(referenceDateStr, -recDaysAgo);
        const lagDays = 10 + Math.floor(rng() * 55);
        sh.receivedDate = recDate;
        sh.daysSinceSent = recDaysAgo + lagDays;
        sh.paymentMode =
          PAYMENT_MODE_ORDER[Math.floor(rng() * PAYMENT_MODE_ORDER.length)];
      } else {
        const r = rng();
        if (r < 0.25) sh.daysSinceSent = 5 + Math.floor(rng() * 25);
        else if (r < 0.45) sh.daysSinceSent = 32 + Math.floor(rng() * 28);
        else if (r < 0.6) sh.daysSinceSent = 62 + Math.floor(rng() * 28);
        else if (r < 0.8) sh.daysSinceSent = 95 + Math.floor(rng() * 80);
        else sh.daysSinceSent = 185 + Math.floor(rng() * 340);

        if (sh.paid > 0) {
          sh.receivedDate = addDays(referenceDateStr, -Math.max(1, Math.min(sh.daysSinceSent - 2, 40)));
          sh.paymentMode =
            PAYMENT_MODE_ORDER[Math.floor(rng() * PAYMENT_MODE_ORDER.length)];
        }
      }

      const sentDate = addDays(referenceDateStr, -sh.daysSinceSent);
      const ageBucket = getAgeBucket(sh.daysSinceSent);

      const maxCats = Math.abs(sh.est) >= 40000 ? (rng() < 0.45 ? 2 : 1) : 1;
      const cats = pickCategoriesForFlat(rng, maxCats);
      const catWeights = cats.map((c) => CATEGORY_WEIGHTS.find((w) => w.cat === c)?.share || 0.2);

      const catEsts = allocateIntegerTotal(sh.est, catWeights);
      const catPaids = allocateIntegerTotal(sh.paid, catWeights);
      const catBals = allocateIntegerTotal(sh.bal, catWeights);

      cats.forEach((cat, cIdx) => {
        const rowBal = catBals[cIdx];
        const rowPaid = catPaids[cIdx];
        const rowStatus: PaymentStatus =
          sh.status === 'Fully Paid' || rowBal <= 0
            ? 'Fully Paid'
            : rowPaid > 0
              ? 'Partially Paid'
              : 'Not at All Paid';
        const workSubType = cat === 'EV Charger' ? 'EV' : undefined;

        rows.push({
          id: `${sh.unit}__${cat}`,
          project: pt.project,
          phase: sh.phase,
          block: sh.block,
          flat: sh.flat,
          unit: sh.unit,
          customer: sh.customer,
          category: cat,
          workSubType,
          estimate: catEsts[cIdx],
          paid: rowPaid,
          balance: rowBal,
          paymentStatus: rowStatus,
          sentDate,
          receivedDate: rowPaid > 0 ? sh.receivedDate : '',
          flatStatus: sh.flatStatus,
          paymentMode: rowPaid > 0 ? sh.paymentMode : '',
          daysSinceSent: sh.daysSinceSent,
          ageBucket,
        });
      });

      // Add Management-waived EV(M) records (Rs. 0 charges waived off by Management) on select non-EV flats
      if (!cats.includes('EV Charger') && rng() < 0.14) {
        rows.push({
          id: `${sh.unit}__EV_M`,
          project: pt.project,
          phase: sh.phase,
          block: sh.block,
          flat: sh.flat,
          unit: sh.unit,
          customer: sh.customer,
          category: 'EV Charger',
          workSubType: 'EV(M)',
          estimate: 0,
          paid: 0,
          balance: 0,
          paymentStatus: 'Fully Paid',
          sentDate,
          receivedDate: '',
          flatStatus: sh.flatStatus,
          paymentMode: '',
          daysSinceSent: sh.daysSinceSent,
          ageBucket,
        });
      }
    }
  }

  return rows;
}

interface ExactPhaseCatBucket {
  project: string;
  phase: string;
  flatCount: number;
  categories: Array<{
    category: WorkCategory;
    flats: number;
    evChargeableFlats?: number;
    evWaivedFlats?: number;
    est: number;
    rec: number;
    bal: number;
    startIdx: number;
  }>;
}

const REFERENCE_PHASE_BUCKETS: ExactPhaseCatBucket[] = [
  {
    project: 'Sky Park',
    phase: 'NA',
    flatCount: 39,
    categories: [
      { category: 'Modification / Other Works', flats: 39, est: 3780692, rec: 3240804, bal: 582368, startIdx: 0 },
      { category: 'Shower Glass', flats: 8, est: 507281, rec: 464801, bal: 0, startIdx: 0 },
    ],
  },
  {
    project: 'Glory',
    phase: 'NA',
    flatCount: 24,
    categories: [
      { category: 'Modification / Other Works', flats: 24, est: 5248764, rec: 5147417, bal: 101347, startIdx: 0 },
    ],
  },
  {
    project: 'Gallaxy',
    phase: 'Phase-I',
    flatCount: 63,
    categories: [
      { category: 'EV Charger', flats: 63, evChargeableFlats: 44, evWaivedFlats: 19, est: 6600396, rec: 6520267, bal: 80129, startIdx: 0 },
      { category: 'Utility Grills', flats: 14, est: 252000, rec: 216000, bal: 18000, startIdx: 38 },
      { category: 'Utility Window Mesh', flats: 1, est: 36000, rec: 72000, bal: -18000, startIdx: 37 },
      { category: 'Shower Glass', flats: 2, est: 127440, rec: 127440, bal: 0, startIdx: 52 },
      { category: 'Modification / Other Works', flats: 9, est: 80150, rec: 230159, bal: -150009, startIdx: 54 },
    ],
  },
  {
    project: 'Prithvi',
    phase: 'Phase-I',
    flatCount: 37,
    categories: [
      { category: 'Modification / Other Works', flats: 29, est: 895664, rec: 804288, bal: 91376, startIdx: 0 },
      { category: 'Shower Glass', flats: 4, est: 230420, rec: 206860, bal: 23600, startIdx: 29 },
      { category: 'Utility Grills', flats: 4, est: 72000, rec: 54000, bal: 18000, startIdx: 33 },
      { category: 'Utility Window Mesh', flats: 3, est: 210960, rec: 174960, bal: 35960, startIdx: 26 },
    ],
  },
  {
    project: 'Prithvi',
    phase: 'Phase-II',
    flatCount: 4,
    categories: [
      { category: 'Modification / Other Works', flats: 4, est: 81420, rec: 81420, bal: 0, startIdx: 0 },
      { category: 'Shower Glass', flats: 1, est: 84960, rec: 84960, bal: 0, startIdx: 0 },
      { category: 'Utility Grills', flats: 1, est: 18000, rec: 18000, bal: 0, startIdx: 1 },
      { category: 'Utility Window Mesh', flats: 1, est: 36000, rec: 36000, bal: 0, startIdx: 2 },
    ],
  },
  {
    project: 'Heights',
    phase: 'Phase-I',
    flatCount: 22,
    categories: [
      { category: 'Modification / Other Works', flats: 22, est: 2215524, rec: 1273580, bal: 941944, startIdx: 0 },
    ],
  },
  {
    project: 'Heights',
    phase: 'Phase-II',
    flatCount: 18,
    categories: [
      { category: 'Modification / Other Works', flats: 18, est: 1485124, rec: 767508, bal: 717616, startIdx: 0 },
    ],
  },
  {
    project: 'Brilliance',
    phase: 'All',
    flatCount: 9,
    categories: [
      { category: 'Modification / Other Works', flats: 9, est: 215690, rec: 215690, bal: 0, startIdx: 0 },
    ],
  },
  {
    project: 'Delight',
    phase: 'NA',
    flatCount: 5,
    categories: [
      { category: 'Modification / Other Works', flats: 5, est: 64780, rec: 44010, bal: 0, startIdx: 0 },
    ],
  },
  {
    project: 'Signet',
    phase: 'NA',
    flatCount: 5,
    categories: [
      { category: 'Modification / Other Works', flats: 5, est: 1285444, rec: 1285444, bal: 0, startIdx: 0 },
    ],
  },
  {
    project: 'Grand',
    phase: 'NA',
    flatCount: 2,
    categories: [
      { category: 'Modification / Other Works', flats: 2, est: 215220, rec: 215220, bal: 0, startIdx: 0 },
    ],
  },
];

export function generateReferenceDataset(): DsDataRow[] {
  const rng = createRng(20261205);
  const rows: DsDataRow[] = [];

  for (const bucket of REFERENCE_PHASE_BUCKETS) {
    const prefix = PROJECT_PREFIX_MAP[bucket.project] || 'PRJ';
    const phaseSpecs = getProjectBlockSpecs(bucket.project).filter(
      (sp) => sp.phase === bucket.phase
    );
    const blocks =
      phaseSpecs.length > 0
        ? phaseSpecs.map((sp) => sp.block)
        : PROJECT_BLOCKS_MAP[bucket.project] || ['NA'];

    const units: Array<{
      unit: string;
      block: string;
      flat: string;
      customer: string;
      flatStatus: FlatStatus;
      daysSinceSent: number;
      sentDate: string;
      recDate: string;
      paymentMode: PaymentMode;
    }> = [];

    for (let i = 0; i < bucket.flatCount; i++) {
      const blk = blocks[i % blocks.length];
      const seqInBlk = Math.floor(i / blocks.length) + 1;
      const floor = 1 + Math.floor((seqInBlk - 1) / 4);
      const pos = 1 + ((seqInBlk - 1) % 4);
      const flat = `${floor}0${pos}`;
      const unit =
        blk === '-' || blk === 'NA' || blk === 'All'
          ? `${prefix}-${flat}`
          : `${prefix}-${blk}-${flat}`;
      const customer = `${FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)]}`;
      const flatStatus: FlatStatus =
        bucket.project === 'Prithvi' ? '' : rng() < 0.7 ? 'Handed Over' : 'Registered';

      const r = rng();
      const daysSinceSent =
        r < 0.25
          ? 8 + Math.floor(rng() * 20)
          : r < 0.45
            ? 32 + Math.floor(rng() * 28)
            : r < 0.65
              ? 62 + Math.floor(rng() * 28)
              : r < 0.85
                ? 95 + Math.floor(rng() * 80)
                : 185 + Math.floor(rng() * 320);

      const sentDate = addDays(REFERENCE_DATE_STR, -daysSinceSent);
      const recDaysAgo = Math.max(2, Math.min(daysSinceSent - 2, rng() < 0.18 ? 3 + Math.floor(rng() * 24) : 32 + Math.floor(rng() * 400)));
      const recDate = addDays(REFERENCE_DATE_STR, -recDaysAgo);
      const paymentMode = PAYMENT_MODE_ORDER[Math.floor(rng() * PAYMENT_MODE_ORDER.length)];

      units.push({
        unit,
        block: blk,
        flat,
        customer,
        flatStatus,
        daysSinceSent,
        sentDate,
        recDate,
        paymentMode,
      });
    }

    for (const catSpec of bucket.categories) {
      if (catSpec.category === 'EV Charger' && catSpec.evChargeableFlats !== undefined) {
        const chCount = catSpec.evChargeableFlats;
        const wCount = catSpec.evWaivedFlats || 0;
        const chIndices = Array.from({ length: chCount }, (_, k) => (catSpec.startIdx + k) % bucket.flatCount);
        const wIndices = Array.from({ length: wCount }, (_, k) => (catSpec.startIdx + chCount + k) % bucket.flatCount);

        const hasBal = catSpec.bal > 0;
        const unpaidN = hasBal ? Math.min(2, chCount) : 0;
        const fullN = chCount - unpaidN;

        const estWeights = chIndices.map(() => 0.9 + rng() * 0.2);
        const estAmts = allocateIntegerTotal(catSpec.est, estWeights);

        const balAmts = new Array(chCount).fill(0);
        if (hasBal && unpaidN > 0) {
          const unpaidBal = allocateIntegerTotal(catSpec.bal, new Array(unpaidN).fill(1));
          for (let k = 0; k < unpaidN; k++) balAmts[k] = unpaidBal[k];
        }

        const recAmts = chIndices.map((_, idx) => Math.max(0, estAmts[idx] - balAmts[idx]));
        const diffRec = catSpec.rec - recAmts.reduce((s, v) => s + v, 0);
        if (diffRec !== 0 && fullN > 0) {
          recAmts[chCount - 1] += diffRec;
          estAmts[chCount - 1] += diffRec;
          const diffEst = catSpec.est - estAmts.reduce((s, v) => s + v, 0);
          if (diffEst !== 0 && fullN > 1) {
            estAmts[chCount - 2] += diffEst;
            recAmts[chCount - 2] += diffEst;
          }
        }

        chIndices.forEach((uIdx, k) => {
          const u = units[uIdx];
          const rowBal = balAmts[k];
          const rowRec = recAmts[k];
          const rowEst = estAmts[k];
          const paymentStatus: PaymentStatus =
            rowBal <= 0 ? 'Fully Paid' : rowRec > 0 ? 'Partially Paid' : 'Not at All Paid';
          rows.push({
            id: `${u.unit}__EV`,
            project: bucket.project,
            phase: bucket.phase,
            block: u.block,
            flat: u.flat,
            unit: u.unit,
            customer: u.customer,
            category: 'EV Charger',
            workSubType: 'EV',
            estimate: rowEst,
            paid: rowRec,
            balance: rowBal,
            paymentStatus,
            sentDate: u.sentDate,
            receivedDate: rowRec > 0 ? u.recDate : '',
            flatStatus: u.flatStatus,
            paymentMode: rowRec > 0 ? u.paymentMode : '',
            daysSinceSent: u.daysSinceSent,
            ageBucket: getAgeBucket(u.daysSinceSent),
          });
        });

        wIndices.forEach((uIdx) => {
          const u = units[uIdx];
          rows.push({
            id: `${u.unit}__EV_M`,
            project: bucket.project,
            phase: bucket.phase,
            block: u.block,
            flat: u.flat,
            unit: u.unit,
            customer: u.customer,
            category: 'EV Charger',
            workSubType: 'EV(M)',
            estimate: 0,
            paid: 0,
            balance: 0,
            paymentStatus: 'Fully Paid',
            sentDate: u.sentDate,
            receivedDate: '',
            flatStatus: u.flatStatus,
            paymentMode: '',
            daysSinceSent: u.daysSinceSent,
            ageBucket: getAgeBucket(u.daysSinceSent),
          });
        });
        continue;
      }

      const n = catSpec.flats;
      const targetIndices = Array.from({ length: n }, (_, k) => (catSpec.startIdx + k) % bucket.flatCount);
      const ests = new Array(n).fill(0);
      const recs = new Array(n).fill(0);
      const bals = new Array(n).fill(0);

      if (catSpec.bal > 0) {
        const balShare = catSpec.est > 0 ? Math.min(0.75, Math.max(0.1, catSpec.bal / catSpec.est)) : 0.3;
        const unpaidN = n === 1 ? 1 : Math.max(1, Math.min(n - (catSpec.rec > 0 ? 1 : 0), Math.round(n * balShare)));
        const fullN = n - unpaidN;
        const notPaidN = unpaidN >= 2 ? Math.max(1, Math.round(unpaidN * 0.5)) : catSpec.rec > 0 ? 0 : 1;
        const partialN = unpaidN - notPaidN;

        const partialPaidPool =
          partialN > 0 ? Math.min(Math.round(catSpec.rec * 0.14), Math.round(catSpec.bal * 0.35)) : 0;
        const fullPaidPool = catSpec.rec - partialPaidPool;

        if (fullN > 0) {
          const fullWeights = Array.from({ length: fullN }, () => 0.65 + rng() * 0.9);
          const fullPaids = allocateIntegerTotal(fullPaidPool, fullWeights);
          for (let k = 0; k < fullN; k++) {
            const idx = unpaidN + k;
            recs[idx] = fullPaids[k];
            ests[idx] = fullPaids[k];
            bals[idx] = 0;
          }
        }

        const balWeights = Array.from({ length: unpaidN }, () => 0.6 + rng() * 1.1);
        const unpaidBals = allocateIntegerTotal(catSpec.bal, balWeights);
        for (let k = 0; k < unpaidN; k++) {
          bals[k] = unpaidBals[k];
        }

        if (partialN > 0) {
          const partPool = fullN > 0 ? partialPaidPool : catSpec.rec;
          const partWeights = Array.from({ length: partialN }, () => 0.5 + rng() * 0.8);
          const partPaids = allocateIntegerTotal(partPool, partWeights);
          for (let k = 0; k < partialN; k++) {
            recs[notPaidN + k] = partPaids[k];
          }
        } else if (fullN === 0 && catSpec.rec > 0) {
          const recWeights = Array.from({ length: unpaidN }, () => 0.5 + rng() * 0.8);
          const allRecs = allocateIntegerTotal(catSpec.rec, recWeights);
          for (let k = 0; k < unpaidN; k++) recs[k] = allRecs[k];
        }

        for (let k = 0; k < unpaidN; k++) {
          ests[k] = recs[k] + bals[k];
        }

        const estDiff = catSpec.est - ests.reduce((s, v) => s + v, 0);
        if (estDiff !== 0) {
          const fixIdx = fullN > 0 ? unpaidN : 0;
          ests[fixIdx] += estDiff;
        }
      } else {
        const w = Array.from({ length: n }, () => 0.65 + rng() * 0.9);
        const estAmts = allocateIntegerTotal(catSpec.est, w);
        const recAmts = allocateIntegerTotal(catSpec.rec, w);
        for (let k = 0; k < n; k++) {
          ests[k] = estAmts[k];
          recs[k] = recAmts[k];
          bals[k] = 0;
        }
        if (catSpec.bal !== 0) {
          bals[0] = catSpec.bal;
        }
      }

      targetIndices.forEach((uIdx, k) => {
        const u = units[uIdx];
        const rowEst = ests[k];
        const rowRec = recs[k];
        const rowBal = bals[k];
        const paymentStatus: PaymentStatus =
          rowBal <= 0 ? 'Fully Paid' : rowRec > 0 ? 'Partially Paid' : 'Not at All Paid';
        rows.push({
          id: `${u.unit}__${catSpec.category}`,
          project: bucket.project,
          phase: bucket.phase,
          block: u.block,
          flat: u.flat,
          unit: u.unit,
          customer: u.customer,
          category: catSpec.category,
          estimate: rowEst,
          paid: rowRec,
          balance: rowBal,
          paymentStatus,
          sentDate: u.sentDate,
          receivedDate: rowRec > 0 ? u.recDate : '',
          flatStatus: u.flatStatus,
          paymentMode: rowRec > 0 ? u.paymentMode : '',
          daysSinceSent: u.daysSinceSent,
          ageBucket: getAgeBucket(u.daysSinceSent),
        });
      });
    }
  }

  return rows;
}

export { WORK_CATEGORIES };
