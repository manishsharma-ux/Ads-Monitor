/* The diagnosis engine.
   Core identity:  ROAS = CTR × Conversion rate × AOV × 1000 ÷ CPM
   so a product's ROAS gap splits exactly into four levers, compared with
   YOUR OWN account's typical product and your winners. */
import { METRICS as M, fmt as F, isNum, leverName, maxOf, median, minOf } from './format';
import type {
  Agg, Bench, Ctx, DailyPoint, DateRange, Diagnosis, Dna, DnaRow, FunnelEntry, FunnelKey, GroupStat, Headroom,
  Issue, IssueKey, Lever, MetricKey, Model, Product, Row, ScalePlan, Settings, Status, Verdict, WhatIf,
} from './types';

const LEVERS: Lever[] = ['cpm', 'ctr', 'cvr', 'aov'];
const FUNNEL: FunnelKey[] = ['cpm', 'hook', 'hold', 'ctr', 'cvr', 'aov'];
const BENCH_KEYS: MetricKey[] = ['cpm', 'hook', 'hold', 'ctr', 'cvr', 'aov', 'cpp', 'roas', 'freq', 'spend', 'rLpv', 'rAtc', 'rIc', 'rPur'];

export const SHORT_BAD: Record<IssueKey, string> = { cpm: 'Costly CPM', hook: 'Weak hook', hold: 'Weak hold', ctr: 'Low CTR', cvr: 'Low conversion', aov: 'Low order value', fatigue: 'Ad fatigue' };
export const SHORT_GOOD: Record<FunnelKey, string> = { cpm: 'Cheap reach', hook: 'Strong hook', hold: 'Strong hold', ctr: 'High CTR', cvr: 'High conversion', aov: 'High order value' };

/** ratio > 1 always means "better than the benchmark" */
export function ratio(m: MetricKey, v: number | null | undefined, b: number | null | undefined): number | null {
  if (!isNum(v) || !isNum(b) || b <= 0) return null;
  if (M[m].better === 'low') return v > 0 ? b / v : null;
  return v / b;
}

export function statusOf(r: number | null): Status {
  if (r == null) return 'na';
  if (r >= 1.15) return 'strong';
  if (r >= 0.85) return 'ok';
  if (r >= 0.65) return 'weak';
  return 'critical';
}

const pctDiff = (a: number, b: number) => Math.round(Math.abs(a / b - 1) * 100);

/* ---------- aggregation ---------- */
type SumKey = 'clicks' | 'purchases' | 'revenue' | 'plays3s' | 'thru' | 'lpv' | 'atc' | 'ic';
const SUM_KEYS: SumKey[] = ['clicks', 'purchases', 'revenue', 'plays3s', 'thru', 'lpv', 'atc', 'ic'];

export function aggregate(rows: Pick<Row, 'spend' | 'impressions' | 'freq' | SumKey>[]): Agg {
  const a = { spend: 0, impressions: 0, clicks: 0, purchases: 0, revenue: 0, plays3s: 0, thru: 0, lpv: 0, atc: 0, ic: 0 };
  const has: Partial<Record<SumKey, boolean>> = {};
  let freqW = 0, freqImp = 0;
  for (const r of rows) {
    a.spend += r.spend || 0;
    a.impressions += r.impressions || 0;
    for (const k of SUM_KEYS) { const v = r[k]; if (isNum(v)) { a[k] += v; has[k] = true; } }
    if (isNum(r.freq) && r.impressions > 0) { freqW += r.freq * r.impressions; freqImp += r.impressions; }
  }
  const purchases = has.purchases ? a.purchases : 0;
  const revenue = has.revenue ? a.revenue : 0;
  const atcBase = has.lpv && a.lpv > 0 ? a.lpv : has.clicks ? a.clicks : 0;
  return {
    spend: a.spend, impressions: a.impressions,
    clicks: has.clicks ? a.clicks : null, purchases, revenue,
    lpv: has.lpv ? a.lpv : null, atc: has.atc ? a.atc : null, ic: has.ic ? a.ic : null,
    plays3s: has.plays3s ? a.plays3s : null, thru: has.thru ? a.thru : null,
    cpm: a.impressions > 0 ? (a.spend / a.impressions) * 1000 : null,
    ctr: has.clicks && a.impressions > 0 ? a.clicks / a.impressions : null,
    cvr: has.clicks && a.clicks > 0 ? purchases / a.clicks : null,
    aov: purchases > 0 ? revenue / purchases : null,
    roas: a.spend > 0 ? revenue / a.spend : null,
    cpp: purchases > 0 ? a.spend / purchases : null,
    hook: has.plays3s && a.impressions > 0 ? a.plays3s / a.impressions : null,
    hold: has.thru && a.plays3s > 0 ? a.thru / a.plays3s : null,
    freq: freqImp > 0 ? freqW / freqImp : null,
    rLpv: has.lpv && a.clicks > 0 ? a.lpv / a.clicks : null,
    rAtc: has.atc && atcBase > 0 ? a.atc / atcBase : null,
    rIc: has.ic && has.atc && a.atc > 0 ? a.ic / a.atc : null,
    rPur: has.ic && a.ic > 0 ? purchases / a.ic : null,
  };
}

export function byDay(rows: Row[]): DailyPoint[] {
  const g = new Map<number, Row[]>();
  for (const r of rows) {
    if (!r.day) continue;
    const k = r.day.getTime();
    if (!g.has(k)) g.set(k, []);
    g.get(k)!.push(r);
  }
  return [...g.keys()].sort((p, q) => p - q).map((k) => ({ ...aggregate(g.get(k)!), date: new Date(k) }));
}

/* ---------- main entry ---------- */
export function analyze(rows: Row[], settings: Settings, currency: string): Model {
  const be = +settings.breakEven > 0 ? +settings.breakEven : 3;
  const minSpend = +settings.minSpend >= 0 ? +settings.minSpend : 2000;
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const key = settings.groupBy === 'campaign' ? 'c:' + r.name : r.key;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }

  const products: Product[] = [];
  groups.forEach((gr, key) => {
    const f = gr[0];
    const starts = gr.map((r) => r.start || r.day).filter((d): d is Date => !!d).map(Number);
    const days = gr.map((r) => r.day).filter((d): d is Date => !!d).map(Number);
    const act = gr.map((r) => r.active).filter((v): v is boolean => v != null);
    const agg = aggregate(gr);
    products.push({
      ...agg,
      key, rows: gr,
      sku: settings.groupBy === 'campaign' ? null : f.sku,
      product: settings.groupBy === 'campaign' ? f.name : f.product,
      buyers: [...new Set(gr.map((r) => r.buyer).filter((b): b is string => !!b))],
      start: starts.length ? new Date(minOf(starts)) : null,
      lastDay: days.length ? new Date(maxOf(days)) : null,
      active: act.length ? act.some(Boolean) : null,
      units: new Set(gr.map((r) => r.label)).size,
      significant: agg.spend >= minSpend && agg.impressions >= 1000,
      diag: null as unknown as Diagnosis,
    });
  });

  const sig = products.filter((p) => p.significant);
  const pool = sig.length >= 3 ? sig : products.filter((p) => p.spend > 0 && p.impressions > 0);

  const med = (list: Product[], m: MetricKey) =>
    median(list.map((p) => (p as unknown as Record<string, number | null>)[m]).filter((v): v is number => isNum(v) && (m === 'cvr' ? v >= 0 : v > 0)));
  const bench = (list: Product[]) => Object.fromEntries(BENCH_KEYS.map((k) => [k, med(list, k)])) as Bench;

  const B = bench(pool);
  const autoTarget = Math.round(Math.max(B.roas || 0, be * 1.5) * 10) / 10;
  const target = +settings.target > 0 ? +settings.target : autoTarget;

  let winners = pool.filter((p) => (p.roas ?? 0) >= target);
  let winnersAreTop = false;
  if (winners.length < 2 && pool.length >= 2) {
    winners = [...pool].sort((a, b) => (b.roas ?? 0) - (a.roas ?? 0)).slice(0, Math.max(1, Math.ceil(pool.length * 0.25)));
    winnersAreTop = true;
  }
  const wset = new Set(winners);
  const others = pool.filter((p) => !wset.has(p));

  const ctx: Ctx = {
    be, target, autoTarget, minSpend, decay: +settings.decay || 0.25,
    B, W: bench(winners), O: bench(others), pool, winners, others, winnersAreTop,
    has: {
      hook: products.some((p) => p.hook != null),
      hold: products.some((p) => p.hold != null),
      clicks: products.some((p) => p.clicks != null),
      day: rows.some((r) => r.day),
      delivery: rows.some((r) => r.active != null),
      freq: products.some((p) => p.freq != null),
      steps: products.some((p) => p.rAtc != null || p.rIc != null),
    },
    dna: null as unknown as Dna,
  };

  for (const p of products) p.diag = diagnose(p, ctx);
  ctx.dna = dna(ctx, products);
  return { products, ctx, totals: aggregate(rows), rowCount: rows.length, currency, range: rangeOf(rows) };
}

/* What period the export covers. Reporting starts/ends are in every Ads Manager export by default. */
export function rangeOf(rows: Row[]): DateRange | null {
  let from = Infinity, to = -Infinity;
  for (const r of rows) {
    const a = r.repStart ?? r.day, b = r.repEnd ?? r.day;
    if (a) from = Math.min(from, +a);
    if (b) to = Math.max(to, +b);
  }
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return null;
  const days = Math.round((to - from) / 86400000) + 1;
  return days > 0 && days <= 3660 ? { from: new Date(from), to: new Date(to), days } : null;
}

/* ---------- helpers ---------- */
const val = (p: Product, m: MetricKey): number | null => (p as unknown as Record<string, number | null>)[m];

function pctile(m: MetricKey, v: number, pool: Product[]): number | null {
  const vals = pool.map((p) => val(p, m)).filter(isNum);
  if (!vals.length) return null;
  const low = M[m].better === 'low';
  return vals.filter((x) => (low ? x > v : x < v)).length / vals.length;
}

function refList(m: FunnelKey, ctx: Ctx, exclude: Product): string | null {
  const low = M[m].better === 'low';
  const tops = ctx.pool
    .filter((p) => p !== exclude && isNum(val(p, m)) && val(p, m)! > 0)
    .sort((a, b) => (low ? val(a, m)! - val(b, m)! : val(b, m)! - val(a, m)!))
    .slice(0, 3)
    .filter((p) => statusOf(ratio(m, val(p, m), ctx.B[m])) === 'strong');
  if (!tops.length) return null;
  return tops.map((p) => `${p.product} (${F.metric(m, val(p, m))})`).join(', ');
}

type LeverSet = Record<Lever, number>;
const model = (o: LeverSet) => (o.ctr * o.cvr * o.aov * 1000) / o.cpm;

function whatIfs(p: Product, ref: Partial<Record<Lever, number | null>>): { list: WhatIf[]; all: number | null } {
  const list: WhatIf[] = [];
  if (!(isNum(p.ctr) && isNum(p.cpm) && p.cpm > 0)) return { list, all: null };
  if (!(isNum(ref.ctr) && isNum(ref.cvr) && isNum(ref.aov) && isNum(ref.cpm))) return { list, all: null };
  const cur: LeverSet = { cpm: p.cpm, ctr: p.ctr, cvr: isNum(p.cvr) ? p.cvr : 0, aov: isNum(p.aov) ? p.aov : ref.aov };
  const allAlt = { ...cur };
  let n = 0;
  for (const lv of LEVERS) {
    const r0 = ratio(lv, cur[lv], ref[lv]);
    if (r0 == null || r0 > 0.97) continue; // already at, or within 3% of, the reference
    const alt = { ...cur, [lv]: ref[lv]! };
    allAlt[lv] = ref[lv]!;
    n++;
    const r = model(alt);
    list.push({ lever: lv, from: cur[lv], to: ref[lv]!, roas: r, mult: p.roas && p.roas > 0 ? r / p.roas : null });
  }
  list.sort((a, b) => b.roas - a.roas);
  return { list, all: n > 1 ? model(allAlt) : null };
}

/* ---------- diagnosis for one product ---------- */
export function diagnose(p: Product, ctx: Ctx): Diagnosis {
  const { B, W, be, target } = ctx;
  const funnel: FunnelEntry[] = [];
  const st: Diagnosis['st'] = {};
  for (const m of FUNNEL) {
    const v = val(p, m);
    if (!isNum(v)) continue;
    const r = ratio(m, v, B[m]);
    const f: FunnelEntry = { m, v, b: B[m], w: W[m], r, status: statusOf(r), pctile: pctile(m, v, ctx.pool) };
    funnel.push(f);
    st[m] = f;
  }
  const weak = (m: FunnelKey) => st[m]?.status === 'weak' || st[m]?.status === 'critical';
  const strong = (m: FunnelKey) => st[m]?.status === 'strong';

  const wi = whatIfs(p, B);
  const best: Partial<Record<Lever, number | null>> = {};
  for (const lv of LEVERS) {
    const a = B[lv], b = W[lv];
    best[lv] = !isNum(a) ? b : !isNum(b) ? a : M[lv].better === 'low' ? Math.min(a, b) : Math.max(a, b);
  }
  const up = whatIfs(p, best);
  const roas = p.roas ?? 0;

  /* verdict */
  const bestSingle = wi.list.length ? wi.list[0].roas : roas;
  let verdict: Verdict, reason: string;
  if (!p.significant) {
    if (p.purchases < 1 && isNum(B.cpp) && p.spend >= 2 * B.cpp) {
      verdict = 'kill';
      reason = `Spent ${F.money(p.spend)}, which is ${(p.spend / B.cpp).toFixed(1)}× your usual cost per order of ${F.money(B.cpp)}, with zero orders.`;
    } else {
      verdict = 'test';
      reason = `Only ${F.money(p.spend)} spent. It needs at least ${F.money(ctx.minSpend)} before the numbers mean much.`;
    }
  } else if (roas >= target) {
    verdict = p.active === false ? 'relaunch' : 'scale';
    reason = `ROAS ${F.x(roas)} beats your target of ${F.x(target)}` + (verdict === 'relaunch' ? ', but it is switched off. Bring it back and scale it.' : '. Give it more budget.');
  } else if (roas >= be) {
    verdict = 'fix';
    reason = `Profitable (ROAS ${F.x(roas)} is above break-even ${F.x(be)}) but under your target of ${F.x(target)}. Fixing the weakest lever can make it a winner.`;
  } else if (bestSingle >= be && wi.list.length) {
    verdict = 'fix';
    reason = `Losing money now (ROAS ${F.x(roas)} is under break-even ${F.x(be)}), but fixing ${leverName[wi.list[0].lever]} alone could lift it to ${F.x(bestSingle)}.`;
  } else {
    verdict = 'kill';
    reason = `ROAS ${F.x(roas)} is under break-even ${F.x(be)}` + (wi.list.length ? `, and even fixing the biggest problem only reaches ${F.x(bestSingle)}` : '') + '. Stop spending unless you change the offer, price or creative angle completely.';
  }

  const notes: string[] = [];
  if (p.significant && p.purchases > 0 && p.purchases < 5) {
    notes.push(`Only ${F.num(p.purchases)} ${Math.round(p.purchases) === 1 ? 'order' : 'orders'}, so treat these numbers as a direction rather than a final answer.`);
  }
  if (!ctx.has.hook) notes.push('Add Hook rate and Hold rate (or 3-second video plays and ThruPlays) to your export to see where people drop inside the video.');

  const d: Diagnosis = {
    funnel, st, whatIf: wi.list, whatIfAll: wi.all, upside: up.list, upsideAll: up.all,
    daily: ctx.has.day ? byDay(p.rows) : [], verdict, reason, notes,
    issues: [], strengths: [], scale: null, headline: '',
  };

  /* issues, ordered by ROAS impact */
  for (const w of d.whatIf) if (weak(w.lever)) d.issues.push(issueFor(w.lever, p, ctx, d, w, weak, strong));
  const attn: Issue[] = [];
  if (weak('hook')) attn.push(issueFor('hook', p, ctx, d, null, weak, strong));
  if (weak('hold')) attn.push(issueFor('hold', p, ctx, d, null, weak, strong));
  if (attn.length) {
    const idx = d.issues.findIndex((x) => x.lever === 'ctr' || x.lever === 'cpm');
    if (idx >= 0) {
      const root = d.issues[idx].lever;
      attn.forEach((a) => { a.rootOf = root; });
      d.issues.splice(idx + 1, 0, ...attn);
    } else attn.forEach((a) => { a.minor = true; d.issues.push(a); });
  }
  const fat = fatigueIssue(p, d);
  if (fat) d.issues.push(fat);

  /* strengths */
  d.strengths = funnel.filter((f) => f.status === 'strong').map((f) => ({ m: f.m, r: f.r!, text: strengthText(f) })).sort((a, b) => b.r - a.r);

  if (verdict === 'scale' || verdict === 'relaunch') d.scale = scalePlan(p, ctx, d);

  if (verdict === 'test') d.headline = 'Not enough data';
  else if (d.scale) d.headline = d.strengths.slice(0, 2).map((s) => SHORT_GOOD[s.m]).join(' + ') || 'Balanced funnel';
  else {
    const hl = d.issues.filter((i) => !i.minor).slice(0, 2).map((i) => SHORT_BAD[i.lever]);
    d.headline = hl.join(' + ') || (d.whatIf[0] ? `Slightly low ${leverName[d.whatIf[0].lever]}` : 'Under target');
  }
  return d;
}

function strengthText(f: FunnelEntry): string {
  const b = f.b!;
  switch (f.m) {
    case 'cpm': return `Cheap reach. CPM ${F.money(f.v)} against your usual ${F.money(b)}, ${pctDiff(f.v, b)}% cheaper. Meta liked the creative and found buyers cheaply.`;
    case 'hook': return `Scroll-stopping opening. Hook rate ${F.pct(f.v)} against ${F.pct(b)}. Reuse this opening style in new videos.`;
    case 'hold': return `People kept watching. Hold rate ${F.pct(f.v)} against ${F.pct(b)}. The demo or story in the video works.`;
    case 'ctr': return `Strong click intent. CTR ${F.pct(f.v)} against ${F.pct(b)}. The offer and call to action were clear.`;
    case 'cvr': return `Visitors bought. ${F.pct(f.v)} of clicks became orders against ${F.pct(b)} usually. Landing page, price and trust worked.`;
    case 'aov': return `High order value. ${F.money(f.v)} per order against ${F.money(b)} usually, so each sale earns more.`;
  }
}

function issueFor(
  lever: FunnelKey, p: Product, ctx: Ctx, d: Diagnosis, w: WhatIf | null,
  weak: (m: FunnelKey) => boolean, strong: (m: FunnelKey) => boolean,
): Issue {
  const B = ctx.B, st = d.st[lever];
  const it: Issue = {
    lever, severity: st?.status === 'critical' ? 'critical' : 'weak',
    impact: w ? { roas: w.roas, mult: w.mult } : null,
    title: '', detail: '', causes: [], actions: [],
  };
  let ref: string | null;
  switch (lever) {
    case 'cpm':
      it.title = `Expensive reach: CPM ${F.money(p.cpm)} against your usual ${F.money(B.cpm)}`;
      it.detail = `You pay ${pctDiff(p.cpm!, B.cpm!)}% more than your typical product to show this ad 1,000 times, so every order costs more.`;
      if (weak('hook')) it.causes.push(`Low hook rate (${F.pct(p.hook)}). Meta charges more for ads people scroll past.`);
      it.causes.push(
        'Audience too narrow: stacked interests, few cities, tight age range.',
        'Placements limited to Feed. Reels and Stories are usually cheaper.',
        'Budget split across many small ad sets that stay in the learning phase.',
        'Busy season (festive sales) or a crowded category.',
      );
      it.actions.push(
        'Switch to a broad or Advantage+ audience (country and age only) and let the creative find the buyer.',
        'Turn on Advantage+ placements so Meta can use cheaper Reels and Stories inventory.',
        'Add the Quality ranking and Engagement rate ranking columns. "Below average" means the creative is the problem, not the audience.',
        'Merge small ad sets into one CBO or Advantage+ Shopping campaign so it leaves learning faster (about 50 orders a week).',
      );
      break;

    case 'ctr': {
      it.title = `People see it but don't click: CTR ${F.pct(p.ctr)} against ${F.pct(B.ctr)}`;
      it.detail = `Only ${F.pct(p.ctr)} of people who saw the ad clicked. Your usual is ${F.pct(B.ctr)}.`;
      let sub: 'offer' | 'hook' | 'hold' = 'offer';
      if (isNum(p.hook)) {
        if (weak('hook')) { sub = 'hook'; it.detail += ` The biggest leak is the first 3 seconds: hook rate ${F.pct(p.hook)} against ${F.pct(B.hook)}.`; }
        else if (weak('hold')) { sub = 'hold'; it.detail += ` People do stop (hook ${F.pct(p.hook)} is fine) but leave mid-video: hold rate ${F.pct(p.hold)} against ${F.pct(B.hold)}.`; }
        else it.detail += ' Hook and hold look fine, so people watch but are not convinced to click. The offer or call to action is the gap.';
      }
      if (sub === 'hook') it.causes.push('The opening frame does not stop the scroll: slow intro, logo, nothing moving.', 'The problem or result is not visible in the first 3 seconds.');
      if (sub === 'hold') it.causes.push('The video body is slow or does not deliver what the hook promised.', 'The product demo comes too late, or the video is too long.');
      it.causes.push('Price, discount or COD not shown, so there is no reason to click now.', 'No clear call to action; the headline is just the product name.', 'The benefit is unclear and the viewer does not see why they need it.');
      if (sub !== 'offer') it.actions.push(`Fix the video first (see the ${sub === 'hook' ? 'hook' : 'hold'} item below).`);
      it.actions.push(
        'Put the offer on screen: MRP struck through, selling price, and "COD available / Free delivery".',
        'End with a clear ask ("Order now") and use the Shop Now or Order Now button.',
        'Make the headline the offer or main benefit, not the product name (e.g. "No more power cuts, 50% off today").',
        'Test a static image and a carousel (price, three benefits, reviews) next to the video.',
      );
      ref = refList('ctr', ctx, p);
      if (ref) it.actions.push(`See how your best-CTR products present the offer: ${ref}.`);
      break;
    }

    case 'cvr': {
      const expected = isNum(p.clicks) && isNum(B.cvr) ? p.clicks * B.cvr : null;
      it.title = `Clicks come, orders don't: conversion ${F.pct(p.cvr)} against ${F.pct(B.cvr)}`;
      it.detail = `${F.num(p.clicks)} link clicks turned into ${F.num(p.purchases)} ${Math.round(p.purchases) === 1 ? 'order' : 'orders'}.` + (expected != null ? ` At your usual conversion rate the same clicks should have made about ${F.num(expected)} orders.` : '');
      const steps = (['rLpv', 'rAtc', 'rIc', 'rPur'] as const)
        .map((k) => ({ k, r: ratio(k, val(p, k), B[k]) }))
        .filter((s): s is { k: typeof s.k; r: number } => s.r != null)
        .sort((a, b) => a.r - b.r);
      if (steps.length && steps[0].r < 0.85) {
        const s = steps[0].k;
        it.detail += ` Biggest drop on the site: ${M[s].label.toLowerCase()} ${F.pct(val(p, s))} against ${F.pct(B[s])}.`;
        it.causes.push({
          rLpv: 'Many clicks never load the page: too slow on mobile data, or accidental clicks.',
          rAtc: "Visitors look but don't add to cart: price, photos, reviews or an unclear offer on the product page.",
          rIc: 'Added to cart but no checkout: shipping cost shock, forced login or coupon confusion.',
          rPur: 'Checkout started but not finished: payment failure, no COD, OTP or address friction.',
        }[s]);
      }
      if ((d.st.ctr?.r ?? 0) >= 1.3) it.causes.push('CTR is high but conversion is low: the ad creates curiosity clicks (people click just to see the price). Show the price in the ad to pre-qualify.');
      if (isNum(p.aov) && isNum(B.aov) && p.aov > 1.3 * B.aov) it.causes.push(`The price (${F.money(p.aov)} per order) is ${(p.aov / B.aov).toFixed(1)}× your usual. A higher price needs more trust: reviews, warranty, COD or EMI.`);
      it.causes.push('The landing page does not match the ad (different visual, offer or price).', 'The page is slow on mobile data (more than 3 seconds).', 'Cheaper on Amazon or Flipkart, and buyers compare.', 'Few reviews, no trust badges, no COD.');
      it.actions.push(
        'Open the landing page on your phone with mobile data. The first screen must show the same visual as the ad, the price, the offer and a Buy button.',
        'Check the Amazon and Flipkart price for the same product. If it is cheaper there, add value (combo, free gift, warranty) rather than only cutting price.',
        'Add photo reviews, customer videos and trust badges (COD, 7-day return, secure payment) near the top.',
        'Offer COD plus a small prepaid discount, and keep checkout to one page.',
      );
      if (!ctx.has.steps) it.actions.push('Add Adds to cart and Checkouts initiated to your export to see exactly which step loses people.');
      ref = refList('cvr', ctx, p);
      if (ref) it.actions.push(`Compare with the landing pages of your best converters: ${ref}.`);
      break;
    }

    case 'aov':
      it.title = `Low order value: ${F.money(p.aov)} against ${F.money(B.aov)}`;
      it.detail = `Each order brings ${pctDiff(p.aov!, B.aov!)}% less revenue than your typical product, so you need cheaper clicks or better conversion to reach the same ROAS.`;
      it.causes.push('Low price point and mostly single-unit orders.', 'No bundle, quantity offer or upsell.');
      it.actions.push(
        'Bundle offer: "Buy 2, get 10% off", or a pack of 2 or 3.',
        'Add a matching add-on or upsell on the product or checkout page.',
        `Free shipping above about ${F.money(Math.ceil(B.aov! / 100) * 100)} to push the order size up.`,
        'Combine it with a complementary product you already sell.',
      );
      break;

    case 'hook':
      it.title = `Weak scroll-stop: hook rate ${F.pct(p.hook)} against ${F.pct(B.hook)}`;
      it.detail = `${F.pct(1 - p.hook!, 0)} of people scroll past in the first 3 seconds.`;
      it.causes.push('Slow or logo intro; nothing moving in the first frame.', 'Problem or result not shown immediately.', 'It looks like an ad (studio shot) instead of native content.');
      it.actions.push(
        'Make 3 to 5 versions with only a new first 3 seconds and keep the rest of the video. It is the cheapest test you can run.',
        'Open with the problem: show the pain in frame 1 (e.g. "Raat ko light chali jaati hai?").',
        'Or open with the result, before and after, then explain.',
        'Big bold text on frame 1 (5 to 7 words) and movement, like a hand using the product.',
        'UGC style: a real person talking to camera usually beats studio shots on Reels.',
      );
      ref = refList('hook', ctx, p);
      if (ref) it.actions.push(`Copy the opening style of your best hooks: ${ref}.`);
      break;

    case 'hold':
      it.title = `People stop but don't stay: hold rate ${F.pct(p.hold)} against ${F.pct(B.hold)}`;
      it.detail = `Only ${F.pct(p.hold)} of people who stopped kept watching.` + (strong('hook') ? ' A strong hook with weak hold usually means the hook promises something the video does not deliver quickly.' : '');
      it.causes.push('Slow middle; the demo comes late.', "The hook and body don't match (clickbait opening).", 'Too long, no captions (most people watch on mute).');
      it.actions.push(
        'Show the product working by second 3 to 5.',
        'Keep it 15 to 25 seconds, with a cut every 1.5 to 2 seconds and captions.',
        'Stack three quick benefit demos and one short customer review clip.',
        "Make sure the body pays off exactly what the hook promised.",
      );
      ref = refList('hold', ctx, p);
      if (ref) it.actions.push(`Study the video structure of your best-hold products: ${ref}.`);
      break;
  }
  return it;
}

function fatigueIssue(p: Product, d: Diagnosis): Issue | null {
  const daily = d.daily.filter((x) => x.impressions > 0);
  let drop: { a: number; b: number } | null = null;
  if (daily.length >= 6) {
    const n = Math.floor(daily.length / 3);
    const sum = (arr: DailyPoint[], k: 'clicks' | 'impressions') => arr.reduce((s, x) => s + (x[k] || 0), 0);
    const A = daily.slice(0, n), Z = daily.slice(-n);
    const ctrA = sum(A, 'clicks') / sum(A, 'impressions'), ctrB = sum(Z, 'clicks') / sum(Z, 'impressions');
    if (isNum(ctrA) && isNum(ctrB) && ctrA > 0 && ctrB < ctrA * 0.75) drop = { a: ctrA, b: ctrB };
  }
  const highFreq = isNum(p.freq) && p.freq >= 3;
  if (!drop && !highFreq) return null;
  return {
    lever: 'fatigue', severity: 'weak', impact: null,
    title: 'Ad fatigue' + (highFreq ? `: frequency ${p.freq!.toFixed(1)}` : '') + (drop ? `${highFreq ? ',' : ':'} CTR fell from ${F.pct(drop.a)} to ${F.pct(drop.b)}` : ''),
    detail: 'The same people are seeing the same ad again and again, and results fade over time.',
    causes: ['The same creative has run for weeks to the same audience.', 'The audience is too small for the budget.'],
    actions: [
      'Launch 2 or 3 fresh creatives on the same winning angle (new hook, new visuals).',
      'Broaden the audience or add placements before raising the budget further.',
      'Rotate creatives every 7 to 14 days when spend is high.',
    ],
  };
}

/* ROAS usually falls as budget grows. Simple model: ROAS(S) = R0 × (S/S0)^-k */
export function headroom(p: Product, target: number, k: number): Headroom | null {
  const R0 = p.roas ?? 0;
  if (!(R0 > target) || !(p.spend > 0) || !(k > 0)) return null;
  let mult = Math.pow(R0 / target, 1 / k), capped = false;
  if (mult > 10) { mult = 10; capped = true; }
  const S = p.spend * mult, R = R0 * Math.pow(mult, -k);
  const extraRev = S * R - p.revenue;
  return {
    mult, capped, spend: S, roas: R, extraSpend: S - p.spend, extraRev,
    extraOrders: isNum(p.aov) && p.aov > 0 ? extraRev / p.aov : null,
    dropPerDoubling: 1 - Math.pow(2, -k),
  };
}

function scalePlan(p: Product, ctx: Ctx, d: Diagnosis): ScalePlan {
  const actions: string[] = [];
  if (d.verdict === 'relaunch') actions.push('Turn it back on: duplicate the winning campaign with the same creative, using the existing post ID to keep its likes and comments.');
  actions.push(`Raise the budget 20 to 30% every 2 to 3 days while ROAS stays above ${F.x(ctx.target)}. Don't double it overnight; that resets learning.`);
  actions.push('Scale horizontally: put the same winning creative into a new broad or Advantage+ Shopping campaign.');
  actions.push('Make 3 to 5 new creatives on the same winning angle (new visuals, same promise) so you are ready when the first one tires.' + (d.strengths.some((s) => s.m === 'hook') ? ' Keep the same opening style; it is why people stopped.' : ''));
  actions.push('Retarget 50% video viewers and site visitors from the last 14 days with a reviews or offer ad.');
  actions.push('Watch frequency. When it crosses about 3 and CTR starts falling, launch the next creative.');
  return {
    headroom: headroom(p, ctx.target, ctx.decay),
    actions,
    underScaled: (isNum(ctx.B.spend) && p.spend <= ctx.B.spend * 1.5) || (p.roas ?? 0) >= ctx.target * 2,
  };
}

/* ---------- what do winners have in common? ---------- */
const STOP = new Set(['with', 'for', 'and', 'the', 'set', 'pack', 'new', 'from', 'pcs', 'piece', 'pieces', 'combo', 'of', 'in', 'to', 'by']);

function groupStats(label: string, ps: Product[], wset: Set<Product>): GroupStat {
  let spend = 0, revenue = 0, orders = 0;
  for (const p of ps) { spend += p.spend; revenue += p.revenue; orders += p.purchases; }
  return { label, count: ps.length, spend, revenue, orders, roas: spend > 0 ? revenue / spend : 0, winners: ps.filter((p) => wset.has(p)).length };
}

function formulaText(r: DnaRow): string {
  const x = r.adv! >= 1.995 ? `${r.adv!.toFixed(1)}×` : `${Math.round((r.adv! - 1) * 100)}%`;
  switch (r.m) {
    case 'cpm': return `Cheaper reach. Winners' CPM was ${F.money(r.w)} against ${F.money(r.o)} for the rest (${x} better). Broad-appeal products with engaging creatives get cheaper delivery.`;
    case 'hook': return `Stronger first 3 seconds. Hook rate ${F.pct(r.w)} against ${F.pct(r.o)} (${x} better).`;
    case 'hold': return `Videos people keep watching. Hold rate ${F.pct(r.w)} against ${F.pct(r.o)} (${x} better).`;
    case 'ctr': return `More clicks. CTR ${F.pct(r.w)} against ${F.pct(r.o)} (${x} better): a clear offer and a strong reason to click.`;
    case 'cvr': return `Better conversion after the click: ${F.pct(r.w)} against ${F.pct(r.o)} (${x} better). Landing page, price and trust matter a lot in your account.`;
    case 'aov': return `Higher order value: ${F.money(r.w)} against ${F.money(r.o)} (${x} more per order).`;
    case 'freq': return `Lower frequency: ${r.w.toFixed(2)} against ${r.o.toFixed(2)}. Winners reached fresh people instead of repeating.`;
    default: return '';
  }
}

function dna(ctx: Ctx, products: Product[]): Dna {
  const { W, O } = ctx;
  const drivers: MetricKey[] = ['cpm', 'hook', 'hold', 'ctr', 'cvr', 'aov', 'freq'];
  const rows: DnaRow[] = (['cpm', 'hook', 'hold', 'ctr', 'cvr', 'aov', 'cpp', 'freq', 'spend'] as MetricKey[])
    .filter((m) => isNum(W[m]) && isNum(O[m]))
    .map((m) => {
      const adv = ratio(m, W[m], O[m]);
      return { m, w: W[m]!, o: O[m]!, adv, sep: adv ? Math.abs(Math.log(adv)) : 0 };
    });
  const drv = rows.filter((r) => drivers.includes(r.m)).sort((a, b) => b.sep - a.sep);
  const formula = drv.filter((r) => (r.adv ?? 0) >= 1.15).slice(0, 4).map((r) => ({ m: r.m, adv: r.adv!, text: formulaText(r) }));
  const notDrivers = drv.filter((r) => r.adv != null && r.adv <= 0.87).map((r) => ({
    m: r.m,
    text: `${M[r.m].label}: winners were actually ${M[r.m].better === 'low' ? 'higher' : 'lower'} (${F.metric(r.m, r.w)} against ${F.metric(r.m, r.o)}), so it is not what drives ROAS in your account.`,
  }));

  const wset = new Set(ctx.winners);
  const edges = F.money(1).startsWith('₹') ? [0, 500, 1000, 2000, 3000, 5000, Infinity] : [0, 10, 25, 50, 100, 200, Infinity];
  const bands: GroupStat[] = [];
  for (let i = 0; i < edges.length - 1; i++) {
    const lo = edges[i], hi = edges[i + 1];
    const ps = ctx.pool.filter((p) => isNum(p.aov) && p.aov >= lo && p.aov < hi);
    if (ps.length) bands.push(groupStats(hi === Infinity ? `${F.money(lo)}+` : `${F.money(lo)} – ${F.money(hi)}`, ps, wset));
  }

  const kw = new Map<string, Product[]>();
  for (const p of ctx.pool) {
    const words = new Set(String(p.product || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w)));
    words.forEach((w) => { if (!kw.has(w)) kw.set(w, []); kw.get(w)!.push(p); });
  }
  const keywords = [...kw.entries()].filter(([, ps]) => ps.length >= 2).map(([w, ps]) => groupStats(w, ps, wset)).sort((a, b) => b.roas - a.roas);

  const mon = new Map<number, { d: Date; ps: Product[] }>();
  for (const p of ctx.pool) {
    if (!p.start) continue;
    const k = p.start.getFullYear() * 100 + p.start.getMonth();
    if (!mon.has(k)) mon.set(k, { d: p.start, ps: [] });
    mon.get(k)!.ps.push(p);
  }
  const months = [...mon.keys()].sort((a, b) => a - b).map((k) => groupStats(F.month(mon.get(k)!.d), mon.get(k)!.ps, wset));

  const buy = new Map<string, Product[]>();
  for (const p of ctx.pool) for (const b of p.buyers) { if (!buy.has(b)) buy.set(b, []); buy.get(b)!.push(p); }
  const buyers = buy.size >= 2 ? [...buy.entries()].map(([b, ps]) => groupStats(b, ps, wset)).sort((a, b) => b.roas - a.roas) : [];

  const opportunities = products.filter((p) => p.diag.scale)
    .sort((a, b) => (b.diag.scale!.headroom?.extraRev ?? 0) - (a.diag.scale!.headroom?.extraRev ?? 0))
    .map((p) => p.key);

  return { rows, formula, notDrivers, spendRow: rows.find((r) => r.m === 'spend') ?? null, bands, keywords, months, buyers, opportunities };
}
