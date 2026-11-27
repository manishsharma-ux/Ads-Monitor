/* What changed between two uploads.
   ROAS = CTR × conversion rate × order value × 1000 ÷ CPM, so a ROAS change splits
   exactly into the change of each lever: their effects multiply to the ROAS ratio. */
import { fmt as F, isNum } from './format';
import type { Agg, Comparison, DateRange, LeverShift, Model, Product, ProductChange, ShiftKey, Side, SnapshotMeta, Verdict } from './types';

export const SHIFT_NAME: Record<ShiftKey, string> = { cpm: 'CPM', ctr: 'CTR', cvr: 'conversion rate', aov: 'order value', opm: 'orders per 1,000 views' };
/* Which direction is good news for each lever */
export const SHIFT_LOW_GOOD: Record<ShiftKey, boolean> = { cpm: true, ctr: false, cvr: false, aov: false, opm: false };

/* better verdicts rank higher; a winner that was switched off sits just under a running one */
export const V_RANK: Record<Verdict, number> = { scale: 4, relaunch: 3, fix: 2, test: 1, kill: 0 };

const pos = (v: number | null | undefined): v is number => isNum(v) && v > 0;

export function shifts(a: Agg, b: Agg): LeverShift[] {
  if (!pos(a.roas) || !pos(b.roas) || !pos(a.cpm) || !pos(b.cpm) || !pos(a.aov) || !pos(b.aov)) return [];
  const out: LeverShift[] = [{ m: 'cpm', from: a.cpm, to: b.cpm, effect: a.cpm / b.cpm }];
  if (pos(a.ctr) && pos(b.ctr) && pos(a.cvr) && pos(b.cvr)) {
    out.push({ m: 'ctr', from: a.ctr, to: b.ctr, effect: b.ctr / a.ctr });
    out.push({ m: 'cvr', from: a.cvr, to: b.cvr, effect: b.cvr / a.cvr });
  } else {
    const oa = (a.purchases / a.impressions) * 1000, ob = (b.purchases / b.impressions) * 1000;
    out.push({ m: 'opm', from: oa, to: ob, effect: ob / oa });
  }
  out.push({ m: 'aov', from: a.aov, to: b.aov, effect: b.aov / a.aov });
  return out.sort((x, y) => Math.abs(Math.log(y.effect)) - Math.abs(Math.log(x.effect)));
}

const pctTxt = (r: number) => `${Math.round(Math.abs(r - 1) * 100)}%`;
export const shiftText = (s: LeverShift) => `${SHIFT_NAME[s.m]} ${s.to > s.from ? 'rose' : 'fell'} ${pctTxt(s.to / s.from)}`;

/* One plain sentence on why ROAS moved */
export function whyText(a: Agg, b: Agg, sh: LeverShift[]): string {
  if (a.purchases > 0 && b.purchases <= 0) return `No orders this time, after ${F.num(a.purchases)} before.`;
  if (a.purchases <= 0 && b.purchases > 0) return `Started selling: ${F.num(b.purchases)} orders, after none before.`;
  if (!pos(a.roas) || !pos(b.roas)) return 'Not enough orders to compare.';
  const r = b.roas / a.roas;
  if (Math.abs(r - 1) < 0.03) return 'Steady: ROAS moved less than 3%.';
  const up = r > 1;
  const drivers = sh.filter((s) => (s.effect > 1) === up && Math.abs(s.effect - 1) >= 0.03);
  const head = `ROAS ${up ? 'rose' : 'fell'} ${pctTxt(r)}`;
  if (!drivers.length) return `${head}.`;
  const main = drivers.slice(0, 2).map(shiftText);
  const against = sh.find((s) => (s.effect > 1) !== up && Math.abs(s.effect - 1) >= 0.08);
  return `${head}, mostly because ${main.join(' and ')}` + (against ? `, even though ${shiftText(against)}.` : '.');
}

const side = (x: Agg, verdict: Verdict | null, range: DateRange | null): Side => ({
  spend: x.spend, revenue: x.revenue, purchases: x.purchases, roas: x.roas, verdict,
  perDay: range ? x.spend / range.days : null,
});

/* A winner's verdict also flips when it is switched off or on; say that first */
function onOff(a: Product, b: Product): string {
  if (a.diag.verdict === 'scale' && b.diag.verdict === 'relaunch') return 'Switched off while still beating the target. ';
  if (a.diag.verdict === 'relaunch' && b.diag.verdict === 'scale') return 'Switched back on. ';
  return '';
}

function whyBoth(a: Product, b: Product, sh: LeverShift[]): string {
  const pre = onOff(a, b), w = whyText(a, b, sh);
  return pre && /^Steady/.test(w) ? pre.trim() : pre + w;
}

function change(a: Product | undefined, b: Product | undefined, ra: DateRange | null, rb: DateRange | null): ProductChange {
  const p = (b ?? a)!;
  const sh = a && b ? shifts(a, b) : [];
  return {
    key: p.key, product: p.product, sku: p.sku,
    before: a ? side(a, a.diag.verdict, ra) : null,
    after: b ? side(b, b.diag.verdict, rb) : null,
    shifts: sh,
    money: a && b && isNum(a.roas) && isNum(b.roas) ? (b.roas - a.roas) * b.spend : 0,
    why: a && b ? whyBoth(a, b, sh) : b ? 'New in this export.' : 'Not in this export: switched off, renamed or outside the dates.',
  };
}

export function compareModels(prev: Model, cur: Model, meta: SnapshotMeta): Comparison {
  const A = new Map(prev.products.map((p) => [p.key, p]));
  const Bm = new Map(cur.products.map((p) => [p.key, p]));
  const ra = prev.range, rb = cur.range;
  const both: ProductChange[] = [];
  const moved: ProductChange[] = [], risers: ProductChange[] = [], fallers: ProductChange[] = [], added: ProductChange[] = [], gone: ProductChange[] = [];

  for (const b of cur.products) {
    const a = A.get(b.key);
    if (!a) { if (b.spend > 0) added.push(change(undefined, b, ra, rb)); continue; }
    const c = change(a, b, ra, rb);
    both.push(c);
    if (a.diag.verdict !== b.diag.verdict) { moved.push(c); continue; }
    if (!a.significant || !b.significant || !pos(a.roas) || !pos(b.roas)) continue;
    const r = b.roas / a.roas;
    if (r >= 1.1) risers.push(c); else if (r <= 0.9) fallers.push(c);
  }
  for (const a of prev.products) if (!Bm.has(a.key) && a.spend > 0) gone.push(change(a, undefined, ra, rb));

  const rank = (c: ProductChange) => V_RANK[c.after!.verdict!] - V_RANK[c.before!.verdict!];
  moved.sort((x, y) => Math.sign(rank(y)) - Math.sign(rank(x)) || (y.after!.spend - x.after!.spend));
  risers.sort((x, y) => y.money - x.money);
  fallers.sort((x, y) => x.money - y.money);
  added.sort((x, y) => y.after!.spend - x.after!.spend);
  gone.sort((x, y) => y.before!.spend - x.before!.spend);

  const sh = shifts(prev.totals, cur.totals);
  return {
    prev: meta,
    cur: { range: rb },
    account: { before: side(prev.totals, null, ra), after: side(cur.totals, null, rb), shifts: sh, why: whyText(prev.totals, cur.totals, sh) },
    sameLength: ra && rb ? ra.days === rb.days : null,
    overlap: !!(ra && rb && +rb.from <= +ra.from && +rb.to > +ra.to),
    moved, risers, fallers, added, gone, both,
  };
}
