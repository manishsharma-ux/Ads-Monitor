/* Turn positioned words (from OCR or a PDF) into an Ads Manager table.
   Pure functions, no browser APIs, so they can be tested anywhere. */
import type { Table } from '../engine/types';

export interface Word { t: string; x0: number; y0: number; x1: number; y1: number; c: number; g?: number /* PDF text run: one table cell */ }

export type ColKind =
  | 'name' | 'delivery' | 'starts' | 'hook' | 'hold' | 'ctr' | 'linkClicks' | 'impressions' | 'cpm' | 'results'
  | 'spend' | 'roas' | 'cpp' | 'aov' | 'revenue' | 'reach' | 'frequency' | 'other';

export interface Col { kind: ColKind; label: string; left: number; right: number }
export interface RowBand { top: number; bottom: number; yc: number }
export interface Layout { cols: Col[]; rows: RowBand[]; h: number; headerBottom: number }
export type CellFlag = 'low' | 'fixed' | null;

export const NUMERIC: ColKind[] = ['hook', 'hold', 'ctr', 'linkClicks', 'impressions', 'cpm', 'results', 'spend', 'roas', 'cpp', 'aov', 'revenue', 'reach', 'frequency'];
const MONEY = new Set<ColKind>(['cpm', 'spend', 'cpp', 'aov', 'revenue']);
const PCT = new Set<ColKind>(['hook', 'hold', 'ctr']);
const INT = new Set<ColKind>(['impressions', 'results', 'reach', 'linkClicks']);

export const OUT_HEADER: Record<ColKind, string> = {
  name: 'Campaign name', delivery: 'Campaign delivery', starts: 'Starts', hook: 'Hook rate', hold: 'Hold rate',
  ctr: 'CTR (link click-through rate)', linkClicks: 'Link clicks', impressions: 'Impressions',
  cpm: 'CPM (cost per 1,000 impressions)', results: 'Results', spend: 'Amount spent',
  roas: 'Purchase ROAS (return on ad spend)', cpp: 'Cost per purchase', aov: 'AOV',
  revenue: 'Purchases conversion value', reach: 'Reach', frequency: 'Frequency', other: '',
};

const HEADER_WORD = /^(campaigns?|delivery|actions?|starts?|ends?|budget|hook|hold|rate|ctr|impressions?|cpm|results?|amount|spent|purchases?|roas|cost|aov|conversion|value|reach|frequency|clicks?|attribution|bid|strategy)$/;

export function classify(label: string): ColKind {
  const s = label.toLowerCase();
  if (/campaign|ad set name|ad name/.test(s)) return 'name';
  if (/deliv/.test(s)) return 'delivery';
  if (/^starts?\b/.test(s)) return 'starts';
  if (/hook|thumb/.test(s)) return 'hook';
  if (/hold/.test(s)) return 'hold';
  if (/ctr|click.?thr/.test(s)) return 'ctr';
  if (/link clicks?/.test(s)) return 'linkClicks';
  if (/cpm|per 1,?000/.test(s)) return 'cpm';
  if (/impress/.test(s)) return 'impressions';
  if (/^results?\b|^purchases?$/.test(s)) return 'results';
  if (/amount|spent|^spend/.test(s)) return 'spend';
  if (/roas|return on/.test(s)) return 'roas';
  if (/cost per/.test(s)) return 'cpp';
  if (/^a[oc0]v\b|order value/.test(s)) return 'aov';
  if (/conversion|conv\. value|purchases? value/.test(s)) return 'revenue';
  if (/^reach/.test(s)) return 'reach';
  if (/frequen/.test(s)) return 'frequency';
  return 'other';
}

const median = (a: number[]) => { const s = [...a].sort((p, q) => p - q); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const quantile = (a: number[], q: number) => { const s = [...a].sort((p, r) => p - r); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0; };
const yc = (w: Word) => (w.y0 + w.y1) / 2;
const xc = (w: Word) => (w.x0 + w.x1) / 2;

function lines(words: Word[], tol: number) {
  const out: { yc: number; ws: Word[] }[] = [];
  for (const w of [...words].sort((a, b) => yc(a) - yc(b))) {
    const L = out.find((l) => Math.abs(l.yc - yc(w)) < tol);
    if (L) { L.ws.push(w); L.yc = (L.yc * (L.ws.length - 1) + yc(w)) / L.ws.length; } else out.push({ yc: yc(w), ws: [w] });
  }
  return out;
}

/** Find the header row, the columns under it and one band per data row. */
export function detectLayout(words: Word[], pageWidth: number): Layout | null {
  const clean = words.filter((w) => w.t.trim());
  if (!clean.length) return null;
  const h = median(clean.map((w) => w.y1 - w.y0)) || 12;
  const ls = lines(clean, h * 0.5);
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z]/g, '');
  let best: { yc: number; hits: number } | null = null;
  for (const l of ls) {
    const hits = new Set(l.ws.map((w) => norm(w.t)).filter((t) => HEADER_WORD.test(t))).size;
    if (!best || hits > best.hits) best = { yc: l.yc, hits };
  }
  if (!best || best.hits < 3) return null;

  const band = clean.filter((w) => Math.abs(yc(w) - best!.yc) <= h * 1.5 && /[a-z]{2,}/i.test(w.t) && !/^t[0-9nl]$/i.test(w.t));
  band.sort((a, b) => a.x0 - b.x0);
  const groups: { x0: number; x1: number; ws: Word[] }[] = [];
  if (band.every((w) => w.g != null)) {
    // PDF: each text run is one header cell; runs whose x-ranges overlap are lines of the same cell
    const runs = new Map<number, Word[]>();
    for (const w of band) { if (!runs.has(w.g!)) runs.set(w.g!, []); runs.get(w.g!)!.push(w); }
    const cells = [...runs.values()].map((ws) => ({ x0: Math.min(...ws.map((w) => w.x0)), x1: Math.max(...ws.map((w) => w.x1)), ws })).sort((a, b) => a.x0 - b.x0);
    for (const c of cells) {
      const g = groups[groups.length - 1];
      const overlap = g ? Math.min(g.x1, c.x1) - Math.max(g.x0, c.x0) : -1;
      if (g && overlap > Math.min(g.x1 - g.x0, c.x1 - c.x0) * 0.5) { g.ws.push(...c.ws); g.x0 = Math.min(g.x0, c.x0); g.x1 = Math.max(g.x1, c.x1); }
      else groups.push({ ...c, ws: [...c.ws] });
    }
  } else {
    for (const w of band) {
      const g = groups[groups.length - 1];
      if (g && w.x0 <= g.x1 + h * 1.1) { g.ws.push(w); g.x1 = Math.max(g.x1, w.x1); } else groups.push({ x0: w.x0, x1: w.x1, ws: [w] });
    }
  }
  const headerBottom = Math.max(...band.map((w) => w.y1));
  const labelOf = (g: { ws: Word[] }) => [...g.ws].sort((a, b) => (Math.abs(yc(a) - yc(b)) > h * 0.5 ? yc(a) - yc(b) : a.x0 - b.x0)).map((w) => w.t).join(' ');
  // sort arrows and toggles come out as short junk ("Nor", "Nn"); they are not columns
  const real = groups.filter((g) => {
    const label = labelOf(g);
    return classify(label) !== 'other' || /[a-z]{4,}/i.test(label);
  });
  groups.length = 0;
  groups.push(...real);
  const cols: Col[] = groups.map((g, i) => {
    const label = [...g.ws].sort((a, b) => (Math.abs(yc(a) - yc(b)) > h * 0.5 ? yc(a) - yc(b) : a.x0 - b.x0)).map((w) => w.t).join(' ');
    return { kind: classify(label), label, left: g.x0 - h * 0.4, right: i + 1 < groups.length ? groups[i + 1].x0 - h * 0.4 : pageWidth };
  });
  // keep the first column of each kind (Ads Manager never repeats one)
  const seen = new Set<ColKind>();
  for (const c of cols) { if (c.kind !== 'other' && seen.has(c.kind)) c.kind = 'other'; seen.add(c.kind); }
  if (!cols.some((c) => c.kind === 'spend' || c.kind === 'impressions')) return null;

  // rows: clusters of numeric-looking tokens under the numeric columns
  const numCols = cols.filter((c) => NUMERIC.includes(c.kind));
  const numTokens = clean.filter((w) => yc(w) > headerBottom + h * 0.3 && /\d/.test(w.t) && (w.t.replace(/[^\d]/g, '').length / w.t.length) >= 0.4 && numCols.some((c) => xc(w) >= c.left && xc(w) < c.right));
  const clusters = lines(numTokens, h * 0.6).filter((l) => l.ws.length >= Math.max(2, Math.ceil(numCols.length * 0.35)));
  const rows: RowBand[] = clusters.map((l) => ({
    yc: l.yc,
    top: Math.min(...l.ws.map((w) => w.y0)),
    bottom: quantile(l.ws.map((w) => w.y1), 0.3),
  })).sort((a, b) => a.yc - b.yc);
  if (!rows.length) return null;
  return { cols, rows, h, headerBottom };
}

/** Text of one cell (main line only, sub-lines like "Website purchases" are ignored). */
export function cellText(words: Word[], col: Col, row: RowBand, h: number, nameCol = false): { text: string; conf: number } {
  const lo = row.top - h * (nameCol ? 0.6 : 0.35), hi = row.bottom + h * (nameCol ? 0.6 : 0.35);
  const ws = words.filter((w) => xc(w) >= col.left && xc(w) < col.right && yc(w) >= lo && yc(w) <= hi).sort((a, b) => a.x0 - b.x0);
  if (NUMERIC.includes(col.kind)) {
    // a numeric cell holds one number: take the token with the most digits, nearest the row centre
    const digits = (w: Word) => w.t.replace(/\D/g, '').length;
    const best = [...ws].sort((a, b) => digits(b) - digits(a) || Math.abs(yc(a) - row.yc) - Math.abs(yc(b) - row.yc))[0];
    return best && digits(best) ? { text: best.t, conf: best.c } : { text: '', conf: 0 };
  }
  return { text: ws.map((w) => w.t).join(' ').trim(), conf: ws.length ? Math.min(...ws.map((w) => w.c)) : 0 };
}

/* ---------- numbers: Ads Manager always prints fixed formats, so use them ---------- */
export interface Cand { v: number; pen: number; drop?: boolean }

const NEVER_ZERO = new Set<ColKind>(['cpm', 'spend', 'cpp', 'aov', 'impressions']);

export function numberCandidates(kind: ColKind, raw: string): Cand[] {
  const s = raw.replace(/[Oo]/g, '0').replace(/[lI|]/g, '1');
  const digits = s.replace(/\D/g, '');
  if (!digits) return [];
  const out: Cand[] = [];
  const push = (v: number, pen: number, drop = false) => { if (Number.isFinite(v) && !out.some((c) => Math.abs(c.v - v) < 1e-9)) out.push({ v, pen, drop }); };
  if (INT.has(kind)) {
    push(+digits, 0);
  } else {
    const fixed = (d: string) => (d.length >= 3 ? +(d.slice(0, -2) + '.' + d.slice(-2)) : +d / 100);
    push(fixed(digits), 0);
    const m = s.match(/^(.*?)[.,](\d{1,2})\D*$/); // trust the last separator when a digit went missing
    if (m) push(+(m[1].replace(/\D/g, '') + '.' + m[2]), 0.03);
    if (MONEY.has(kind) && digits.length >= 3) {
      // the currency sign (₹) is often read as a leading digit
      push(fixed(digits.slice(1)), 0.04, true);
      if (m && m[1].replace(/\D/g, '').length > 1) push(+(m[1].replace(/\D/g, '').slice(1) + '.' + m[2]), 0.06, true);
    }
  }
  return NEVER_ZERO.has(kind) ? out.filter((c) => c.v > 0) : out;
}

type Vals = Partial<Record<ColKind, number>>;

/* Ads Manager's columns are tied together exactly, up to the rounding of the shown numbers.
   Each check knows how much rounding it can tolerate, so a single misread digit is caught. */
interface Rel { f: ColKind[]; err: (v: Vals) => number | null; tol: (v: Vals) => number; solve: (k: ColKind, v: Vals) => number | null }
const pos = (...xs: (number | undefined)[]) => xs.every((x) => x != null && x > 0);
const REL: Rel[] = [
  { // spend = impressions × CPM ÷ 1000
    f: ['spend', 'impressions', 'cpm'],
    err: (v) => (pos(v.spend, v.impressions, v.cpm) ? Math.log(v.spend! / ((v.impressions! * v.cpm!) / 1000)) : null),
    tol: (v) => 0.003 + 0.006 / Math.max(v.cpm ?? 1, 0.01),
    solve: (k, v) => k === 'spend' && pos(v.impressions, v.cpm) ? (v.impressions! * v.cpm!) / 1000 : k === 'cpm' && pos(v.spend, v.impressions) ? (v.spend! * 1000) / v.impressions! : k === 'impressions' && pos(v.spend, v.cpm) ? (v.spend! * 1000) / v.cpm! : null,
  },
  { // revenue = ROAS × spend
    f: ['revenue', 'roas', 'spend'],
    err: (v) => (pos(v.revenue, v.roas, v.spend) ? Math.log(v.revenue! / (v.roas! * v.spend!)) : null),
    tol: (v) => 0.003 + 0.006 / Math.max(v.roas ?? 1, 0.01),
    solve: (k, v) => k === 'revenue' && pos(v.roas, v.spend) ? v.roas! * v.spend! : k === 'roas' && pos(v.revenue, v.spend) ? v.revenue! / v.spend! : k === 'spend' && pos(v.revenue, v.roas) ? v.revenue! / v.roas! : null,
  },
  { // spend = results × cost per result
    f: ['spend', 'results', 'cpp'],
    err: (v) => (pos(v.spend, v.results, v.cpp) ? Math.log(v.spend! / (v.results! * v.cpp!)) : null),
    tol: (v) => 0.003 + 0.006 / Math.max(v.cpp ?? 1, 0.01),
    solve: (k, v) => k === 'cpp' && pos(v.spend, v.results) ? v.spend! / v.results! : k === 'results' && pos(v.spend, v.cpp) ? v.spend! / v.cpp! : k === 'spend' && pos(v.results, v.cpp) ? v.results! * v.cpp! : null,
  },
  { // revenue = results × order value
    f: ['revenue', 'results', 'aov'],
    err: (v) => (pos(v.revenue, v.results, v.aov) ? Math.log(v.revenue! / (v.results! * v.aov!)) : null),
    tol: (v) => 0.003 + 0.006 / Math.max(v.aov ?? 1, 0.01),
    solve: (k, v) => k === 'aov' && pos(v.revenue, v.results) ? v.revenue! / v.results! : k === 'results' && pos(v.revenue, v.aov) ? v.revenue! / v.aov! : k === 'revenue' && pos(v.results, v.aov) ? v.results! * v.aov! : null,
  },
];
const holds = (r: Rel, v: Vals) => { const e = r.err(v); return e != null && Math.abs(e) <= r.tol(v); };

/** Pick the reading of each number that makes the most checks hold; repair or flag what still doesn't. */
export function solveRow(cands0: Partial<Record<ColKind, Cand[]>>, conf: Partial<Record<ColKind, number>>, dropBias: Partial<Record<ColKind, boolean>> = {}) {
  const cands: Partial<Record<ColKind, Cand[]>> = {};
  for (const k of Object.keys(cands0) as ColKind[]) {
    const list = cands0[k]!;
    cands[k] = dropBias[k] && list.some((c) => c.drop)
      ? [...list.filter((c) => c.drop).map((c) => ({ ...c, pen: c.pen - 0.04 })), ...list.filter((c) => !c.drop).map((c) => ({ ...c, pen: c.pen + 0.04 }))]
      : list;
  }
  const keys = (Object.keys(cands) as ColKind[]).filter((k) => cands[k]!.length);
  const relKeys = keys.filter((k) => REL.some((r) => r.f.includes(k)));
  const other = keys.filter((k) => !relKeys.includes(k));

  // score = checks that hold count most; then small total error; then reading penalties
  let best: { v: Vals; score: number } | null = null;
  const cur: Vals = {};
  const walk = (i: number, pen: number) => {
    if (i === relKeys.length) {
      let score = pen;
      for (const r of REL) { const e = r.err(cur); if (e == null) continue; score += Math.abs(e) <= r.tol(cur) ? -10 : Math.min(Math.abs(e), 1); }
      if (!best || score < best.score) best = { v: { ...cur }, score };
      return;
    }
    const k = relKeys[i];
    for (const c of cands[k]!.slice(0, 5)) { cur[k] = c.v; walk(i + 1, pen + c.pen); }
    delete cur[k];
  };
  walk(0, 0);
  const v: Vals = { ...(best ? (best as { v: Vals }).v : {}) };
  for (const k of other) v[k] = cands[k]![0].v;
  const flags: Partial<Record<ColKind, CellFlag>> = {};
  const derived = repair(v, flags); // marks what it computes as 'fixed'

  // A reading is trusted when a check that holds includes it. Otherwise it is flagged for a look
  // if it sits in a failing check, was read with low confidence, or is missing but needed.
  const confirmedBy = (k: ColKind) => REL.some((r) => r.f.includes(k) && holds(r, v));
  for (const k of new Set<ColKind>([...keys, ...derived])) {
    if (derived.has(k)) continue;
    const inFailing = REL.some((r) => r.f.includes(k) && r.err(v) != null && !holds(r, v));
    if ((inFailing || (conf[k] ?? 100) < 45) && !confirmedBy(k)) flags[k] = 'low';
  }
  for (const k of ['spend', 'impressions', 'results', 'revenue'] as ColKind[]) if (k in cands0 && v[k] == null) flags[k] = 'low';

  const dropped: Partial<Record<ColKind, boolean>> = {};
  for (const k of keys) { const c = cands[k]!.find((x) => x.v === v[k]); if (c) dropped[k] = !!c.drop; }
  const checked: Partial<Record<ColKind, boolean>> = {};
  for (const r of REL) if (holds(r, v)) for (const k of r.f) if (!derived.has(k)) checked[k] = true;
  return { v, flags, dropped, checked };
}

/** When a check fails (or one value is missing) and every other value in it is confirmed by a
    different check that holds on read values only, recompute the odd one out. Derived values never
    confirm anything else, so a guess can't vouch for another guess. */
function repair(v: Vals, flags: Partial<Record<ColKind, CellFlag>>): Set<ColKind> {
  const derived = new Set<ColKind>();
  const independent = (r: Rel) => holds(r, v) && r.f.every((k) => !derived.has(k));
  const confirmed = (k: ColKind, except: Rel) => REL.some((r) => r !== except && r.f.includes(k) && independent(r));
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    // results: if spend ÷ cost-per-result and revenue ÷ order-value agree with each other but not with
    // the reading, the reading is wrong (two independent columns outvote one)
    if (!holds(REL[2], v) && !holds(REL[3], v) && pos(v.spend, v.cpp, v.revenue, v.aov)) {
      const a = v.spend! / v.cpp!, b = v.revenue! / v.aov!;
      if (Math.abs(Math.log(a / b)) < 0.01 && Math.round((a + b) / 2) > 0 && Math.round((a + b) / 2) !== v.results) {
        v.results = Math.round((a + b) / 2);
        flags.results = 'fixed';
        derived.add('results');
        changed = true;
      }
    }
    for (const r of REL) {
      if (holds(r, v)) continue;
      const open = r.f.filter((k) => v[k] == null || !confirmed(k, r));
      if (open.length !== 1) continue;
      const k = open[0];
      const nv = r.solve(k, v);
      if (nv == null || !Number.isFinite(nv) || nv <= 0) continue;
      v[k] = k === 'results' || k === 'impressions' ? Math.round(nv) : Math.round(nv * 100) / 100;
      flags[k] = 'fixed';
      derived.add(k);
      changed = true;
    }
    if (!changed) break;
  }
  return derived;
}

function fmtCell(kind: ColKind, v: number | undefined): string {
  if (v == null || !Number.isFinite(v)) return '';
  if (PCT.has(kind)) return (kind === 'ctr' ? v.toFixed(2) : v.toFixed(2) + '%');
  if (INT.has(kind)) return String(Math.round(v));
  return v.toFixed(2);
}

function cleanName(s: string) {
  return s.replace(/\s*(\.{2,}|…)\s*$/, '').replace(/\s+_/g, '_').replace(/_\s+/g, '_').replace(/[,;]+$/, '').trim()
    // OCR sometimes misses the "_" after the product code: "DEMO1004 Electric…" → "DEMO1004_Electric…"
    .replace(/^([A-Za-z]{2,8}\d{3,}[A-Za-z]?)[\s.,]+(?=[A-Za-z0-9])/, '$1_');
}
function cleanDelivery(s: string) {
  const t = s.toLowerCase();
  if (/activ|learn/.test(t)) return 'active';
  if (/^o[ft]{1,2}|off|inactive|pause|complete/.test(t)) return 'off';
  return t;
}
function cleanDate(s: string) {
  return s.replace(/^0ct/i, 'Oct').replace(/([A-Za-z])(\d)/, '$1 $2').replace(/,(\d)/, ', $1');
}

export interface Extracted { table: Table; flags: CellFlag[][]; rows: number }

/**
 * Build the final table. `numeric(rowIndex, col)` may return a better reading for a numeric cell
 * (for screenshots: a second, digits-only OCR pass on just that cell).
 */
export async function buildTable(
  words: Word[], layout: Layout,
  numeric?: (r: number, col: Col) => Promise<{ text: string; conf: number } | null>,
  onCell?: () => void,
): Promise<Extracted> {
  const used = layout.cols.filter((c) => c.kind !== 'other');
  const kinds = used.map((c) => c.kind);
  const table: Table = { headers: kinds.map((k) => OUT_HEADER[k]), rows: [] };
  const flags: CellFlag[][] = [];
  const pending: { name: string; text: Partial<Record<ColKind, string>>; cands: Partial<Record<ColKind, Cand[]>>; conf: Partial<Record<ColKind, number>> }[] = [];
  for (let r = 0; r < layout.rows.length; r++) {
    const row = layout.rows[r];
    const cands: Partial<Record<ColKind, Cand[]>> = {};
    const conf: Partial<Record<ColKind, number>> = {};
    const text: Partial<Record<ColKind, string>> = {};
    for (const col of used) {
      const first = cellText(words, col, row, layout.h, col.kind === 'name');
      if (!NUMERIC.includes(col.kind)) { text[col.kind] = first.text; continue; }
      let list = numberCandidates(col.kind, first.text).map((c) => ({ ...c, pen: c.pen + (first.conf < 60 ? 0.05 : 0) }));
      let cf = first.conf;
      if (numeric) {
        const second = await numeric(r, col);
        onCell?.();
        if (second && second.text) {
          const l2 = numberCandidates(col.kind, second.text);
          // the digits-only reading usually wins; keep pass-1 readings as fallbacks
          const better = second.conf >= first.conf - 10;
          list = better ? [...l2, ...list.map((c) => ({ ...c, pen: c.pen + 0.05 }))] : [...list, ...l2.map((c) => ({ ...c, pen: c.pen + 0.05 }))];
          cf = Math.max(cf, second.conf);
        }
      }
      if (list.length) cands[col.kind] = list;
      conf[col.kind] = cf;
    }
    const name = cleanName(text.name ?? '');
    if (/^results? from|^total/i.test(name)) continue;
    pending.push({ name, text, cands, conf });
  }
  // pass A: learn, per money column, whether the currency sign is being read as a digit
  const votes: Partial<Record<ColKind, { drop: number; keep: number }>> = {};
  for (const p of pending) {
    const s = solveRow(p.cands, p.conf);
    for (const k of Object.keys(s.checked) as ColKind[]) {
      if (!MONEY.has(k) || !p.cands[k]?.some((c) => c.drop)) continue;
      const t = (votes[k] ??= { drop: 0, keep: 0 });
      if (s.dropped[k]) t.drop++; else t.keep++;
    }
  }
  const bias: Partial<Record<ColKind, boolean>> = {};
  for (const k of Object.keys(votes) as ColKind[]) { const t = votes[k]!; bias[k] = t.drop >= 2 && t.drop >= t.keep * 2; }
  // pass B: solve again with that habit
  for (const p of pending) {
    const { v, flags: f } = solveRow(p.cands, p.conf, bias);
    if (!p.name && !v.spend && !v.impressions) continue;
    table.rows.push(kinds.map((k) =>
      k === 'name' ? p.name : k === 'delivery' ? cleanDelivery(p.text.delivery ?? '') : k === 'starts' ? cleanDate(p.text.starts ?? '') : fmtCell(k, v[k])));
    flags.push(kinds.map((k) => (k === 'name' ? (p.name.length < 4 ? 'low' : null) : f[k] ?? null)));
  }
  return { table, flags, rows: table.rows.length };
}
