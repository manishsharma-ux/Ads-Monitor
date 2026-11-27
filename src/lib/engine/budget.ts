/* Where should the next rupee go?
   Same scaling model as the rest of the tool: ROAS(S) = R0 × (S/S0)^-k.
   Revenue grows as S^(1-k), so each extra rupee earns (1-k) × ROAS(S). Money is placed where that
   marginal return is highest until every winner earns the same at the margin, and no product is pushed
   below the target ROAS or past the largest raise you allow. */
import { isNum } from './format';
import type { Model, Product } from './types';

export interface BudgetOptions { extra: number; moveStop: boolean; fundTests: boolean; maxRaise: number }

export interface BudgetLine {
  p: Product;
  now: number; plan: number;
  roasNow: number; roasPlan: number;
  extraRev: number;
  limit: 'target' | 'raise' | null; // what stopped it growing further
}

export interface BudgetPlan {
  freed: number; extra: number; testNeed: number; pot: number;
  placed: number; unplaced: number; toTests: number;
  gain: number; lost: number;
  lines: BudgetLine[];
  stop: Product[]; tests: { p: Product; need: number }[]; hold: Product[];
  days: number | null;
}

export function planBudget(model: Model, o: BudgetOptions): BudgetPlan {
  const { ctx, products } = model;
  const k = ctx.decay > 0 && ctx.decay < 1 ? ctx.decay : 0.25;
  const stop = products.filter((p) => p.diag.verdict === 'kill').sort((a, b) => b.spend - a.spend);
  const hold = products.filter((p) => p.diag.verdict === 'fix');
  const tests = products
    .filter((p) => p.diag.verdict === 'test')
    .map((p) => ({ p, need: Math.max(0, ctx.minSpend - p.spend) }))
    .filter((t) => t.need > 0)
    .sort((a, b) => a.need - b.need);

  const freed = o.moveStop ? stop.reduce((s, p) => s + p.spend, 0) : 0;
  const lost = o.moveStop ? stop.reduce((s, p) => s + p.revenue, 0) : 0;
  const testNeed = tests.reduce((s, t) => s + t.need, 0);
  const pot = Math.max(0, freed + Math.max(0, o.extra || 0));
  const toTests = o.fundTests ? Math.min(pot, testNeed) : 0;
  const budget = pot - toTests;

  /* winners that can take more without falling under the target */
  const cands = products
    .filter((p) => (p.diag.verdict === 'scale' || p.diag.verdict === 'relaunch') && p.spend > 0 && isNum(p.roas) && p.roas > ctx.target)
    .map((p) => {
      const R0 = p.roas!, S0 = p.spend;
      const atTarget = S0 * Math.pow(R0 / ctx.target, 1 / k);
      const byRaise = S0 * Math.max(1, o.maxRaise);
      return { p, R0, S0, cap: Math.min(atTarget, byRaise), limit: (atTarget <= byRaise ? 'target' : 'raise') as 'target' | 'raise' };
    })
    .filter((c) => c.cap > c.S0 + 1);

  const room = cands.reduce((s, c) => s + (c.cap - c.S0), 0);
  const at = (c: (typeof cands)[number], lambda: number) =>
    Math.min(c.cap, Math.max(c.S0, c.S0 * Math.pow(((1 - k) * c.R0) / lambda, 1 / k)));

  let alloc: number[];
  if (budget <= 0 || !cands.length) alloc = cands.map((c) => c.S0);
  else if (budget >= room) alloc = cands.map((c) => c.cap);
  else {
    // equal marginal return: binary search the cut-off λ (log space)
    let lo = 1e-6, hi = (1 - k) * Math.max(...cands.map((c) => c.R0));
    for (let i = 0; i < 80; i++) {
      const mid = Math.sqrt(lo * hi);
      const placed = cands.reduce((s, c) => s + at(c, mid) - c.S0, 0);
      if (placed > budget) lo = mid; else hi = mid;
    }
    alloc = cands.map((c) => at(c, hi));
  }

  const lines: BudgetLine[] = cands.map((c, i) => {
    const S = alloc[i], m = S / c.S0;
    const roasPlan = c.R0 * Math.pow(m, -k);
    return {
      p: c.p, now: c.S0, plan: S, roasNow: c.R0, roasPlan,
      extraRev: c.R0 * c.S0 * (Math.pow(m, 1 - k) - 1),
      limit: S >= c.cap - 1 ? c.limit : null,
    };
  }).sort((a, b) => (b.plan - b.now) - (a.plan - a.now) || b.roasNow - a.roasNow);

  const placed = lines.reduce((s, l) => s + (l.plan - l.now), 0);
  return {
    freed, extra: Math.max(0, o.extra || 0), testNeed, pot,
    placed, unplaced: Math.max(0, budget - placed), toTests,
    gain: lines.reduce((s, l) => s + l.extraRev, 0), lost,
    lines, stop, tests, hold,
    days: model.range?.days ?? null,
  };
}
