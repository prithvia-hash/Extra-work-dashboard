export type WorkCategory =
  | 'EV Charger'
  | 'Shower Glass'
  | 'Utility Grills'
  | 'Utility Window Mesh'
  | 'Modification / Other Works';

export type PaymentStatus = 'Fully Paid' | 'Partially Paid' | 'Not at All Paid';

export type EvSubType = 'EV' | 'EV(M)';

export type PaymentMode = 'Online' | 'NEFT' | 'RTGS' | 'Cheque' | '';

export type FlatStatus = 'Handed Over' | 'Registered' | 'Cancelled' | '';

export type DashboardTab = 'overview' | 'projects' | 'categories' | 'collections';

export interface DsDataRow {
  id: string;
  project: string;
  phase: string;
  block: string;
  flat: string;
  unit: string;
  customer: string;
  category: WorkCategory;
  workSubType?: EvSubType | string;
  estimate: number; // in INR
  paid: number; // in INR
  balance: number; // in INR
  paymentStatus: PaymentStatus;
  sentDate: string; // YYYY-MM-DD
  receivedDate: string; // YYYY-MM-DD or ''
  flatStatus: FlatStatus;
  paymentMode: PaymentMode;
  daysSinceSent: number;
  ageBucket: '0–30' | '31–60' | '61–90' | '91–180' | '180+';
}

export interface EvProjectSummary {
  project: string;
  evFlats: number;
  evMFlats: number;
  totalFlats: number;
  evEstimate: number;
  evMEstimate: number;
  totalEstimate: number;
  paid: number;
  balance: number;
}

export interface EvSummaryData {
  sourceTab?: string;
  fromSummaryR: boolean;
  evFlats: number;
  evMFlats: number;
  evEstimate: number;
  evMEstimate: number;
  evPaid: number;
  evMPaid: number;
  evBalance: number;
  evMBalance: number;
  projects: EvProjectSummary[];
}

export interface ProjectSummaryMeta {
  project: string;
  overallUnits: number;
}

export interface ProjectBlockSpec {
  project: string;
  code: string;
  phase: string;
  block: string;
  overallUnits: number;
}

export interface FlatAggregate {
  unit: string;
  project: string;
  phase: string;
  block: string;
  flat: string;
  customer: string;
  categories: WorkCategory[];
  estimate: number;
  paid: number;
  balance: number;
  paymentStatus: PaymentStatus;
  sentDate: string;
  receivedDate: string;
  flatStatus: FlatStatus;
  paymentMode: PaymentMode;
  daysSinceSent: number;
  ageBucket: '0–30' | '31–60' | '61–90' | '91–180' | '180+';
}

export type AgeGroup4 = '0-30' | '30-90' | '90-180' | '180+';

export interface DrillDownFilter {
  title: string;
  subtitle?: string;
  project?: string;
  phase?: string;
  block?: string;
  category?: WorkCategory;
  workSubType?: EvSubType | string;
  paymentStatus?: PaymentStatus | 'UnpaidOnly' | 'PaidOrPartial';
  ageBucket?: '0–30' | '31–60' | '61–90' | '91–180' | '180+' | '90+' | AgeGroup4;
  paymentMode?: PaymentMode;
  monthKey?: string; // YYYY-MM
  last30DaysPaidOnly?: boolean;
  unit?: string;
}
