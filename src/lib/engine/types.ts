export type Verdict = 'relaunch' | 'scale' | 'fix' | 'kill' | 'test';
export type Status = 'strong' | 'ok' | 'weak' | 'critical' | 'na';
export type Lever = 'cpm' | 'ctr' | 'cvr' | 'aov';
export type FunnelKey = 'cpm' | 'hook' | 'hold' | 'ctr' | 'cvr' | 'aov';
export type MetricKey = FunnelKey | 'cpp' | 'roas' | 'freq' | 'spend' | 'rLpv' | 'rAtc' | 'rIc' | 'rPur';
export type IssueKey = FunnelKey | 'fatigue';

export type Cell = string | number;
export interface Table { headers: string[]; rows: Cell[][] }

export type FieldKey =
  | 'campaign' | 'adset' | 'ad' | 'delivery' | 'starts' | 'day' | 'spend' | 'impressions' | 'cpm'
  | 'reach' | 'frequency' | 'linkClicks' | 'ctr' | 'lpv' | 'atc' | 'ic' | 'purchases' | 'revenue'
  | 'roas' | 'cpp' | 'hook' | 'hold' | 'plays3s' | 'thruplays';
export type FieldGroup = 'name' | 'required' | 'recommended' | 'optional';
export type Mapping = Record<FieldKey, string>;

export interface Settings {
  breakEven: number;
  target: number | '';
  minSpend: number;
  decay: number;
  country: string;
  groupBy: 'product' | 'campaign';
}

export interface Row {
  name: string;
  label: string;
  campaign: string; adset: string; ad: string;
  sku: string | null; product: string; buyer: string | null; key: string;
  deliveryText: string;
  active: boolean | null;
  start: Date | null;
  day: Date | null;
  spend: number; impressions: number;
  freq: number | null;
  clicks: number | null; purchases: number | null; revenue: number | null;
  lpv: number | null; atc: number | null; ic: number | null;
  plays3s: number | null; thru: number | null;
}

export interface Agg {
  spend: number; impressions: number;
  clicks: number | null; purchases: number; revenue: number;
  lpv: number | null; atc: number | null; ic: number | null;
  plays3s: number | null; thru: number | null;
  cpm: number | null; ctr: number | null; cvr: number | null; aov: number | null;
  roas: number | null; cpp: number | null; hook: number | null; hold: number | null; freq: number | null;
  rLpv: number | null; rAtc: number | null; rIc: number | null; rPur: number | null;
}

export interface DailyPoint extends Agg { date: Date }

export interface FunnelEntry {
  m: FunnelKey; v: number; b: number | null; w: number | null;
  r: number | null; status: Status; pctile: number | null;
}

export interface WhatIf { lever: Lever; from: number; to: number; roas: number; mult: number | null }

export interface Issue {
  lever: IssueKey;
  severity: 'critical' | 'weak';
  impact: { roas: number; mult: number | null } | null;
  rootOf?: IssueKey;
  minor?: boolean;
  title: string; detail: string;
  causes: string[]; actions: string[];
}

export interface Headroom {
  mult: number; capped: boolean; spend: number; roas: number;
  extraSpend: number; extraRev: number; extraOrders: number | null; dropPerDoubling: number;
}

export interface ScalePlan { headroom: Headroom | null; actions: string[]; underScaled: boolean }

export interface Strength { m: FunnelKey; r: number; text: string }

export interface Diagnosis {
  funnel: FunnelEntry[];
  st: Partial<Record<FunnelKey, FunnelEntry>>;
  whatIf: WhatIf[]; whatIfAll: number | null;
  upside: WhatIf[]; upsideAll: number | null;
  daily: DailyPoint[];
  verdict: Verdict; reason: string;
  notes: string[];
  issues: Issue[];
  strengths: Strength[];
  scale: ScalePlan | null;
  headline: string;
}

export interface Product extends Agg {
  key: string;
  rows: Row[];
  sku: string | null;
  product: string;
  buyers: string[];
  start: Date | null;
  lastDay: Date | null;
  active: boolean | null;
  units: number;
  significant: boolean;
  diag: Diagnosis;
}

export type Bench = Record<MetricKey, number | null>;

export interface GroupStat { label: string; count: number; spend: number; revenue: number; orders: number; roas: number; winners: number }

export interface DnaRow { m: MetricKey; w: number; o: number; adv: number | null; sep: number }

export interface Dna {
  rows: DnaRow[];
  formula: { m: MetricKey; adv: number; text: string }[];
  notDrivers: { m: MetricKey; text: string }[];
  spendRow: DnaRow | null;
  bands: GroupStat[];
  keywords: GroupStat[];
  months: GroupStat[];
  buyers: GroupStat[];
  opportunities: string[]; // product keys, best first
}

export interface Ctx {
  be: number; target: number; autoTarget: number; minSpend: number; decay: number;
  B: Bench; W: Bench; O: Bench;
  pool: Product[]; winners: Product[]; others: Product[]; winnersAreTop: boolean;
  has: { hook: boolean; hold: boolean; clicks: boolean; day: boolean; delivery: boolean; freq: boolean; steps: boolean };
  dna: Dna;
}

export interface Model {
  products: Product[];
  ctx: Ctx;
  totals: Agg;
  rowCount: number;
  currency: string;
}

export interface Normalized { rows: Row[]; currency: string; missing: string[]; recommended: string[] }

/* What the worker sends back to the page */
export interface EngineState {
  fileName: string;
  isSample: boolean;
  headers: string[];
  firstRow: Cell[];
  rowCount: number;
  mapping: Mapping;
  missing: string[];
  recommended: string[];
  currency: string;
  model: Model | null;
  persisted: boolean;
}
