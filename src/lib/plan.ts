import { fmt as F, isNum, leverName } from './engine/format';
import type { Comparison, Ctx, DateRange, Model, Product } from './engine/types';

const LABEL = { relaunch: 'RELAUNCH', scale: 'SCALE', fix: 'FIX', kill: 'STOP', test: 'NEED DATA' } as const;

export function researchLinks(p: Product, country: string) {
  const name = String(p.product).split(/\s+/).slice(0, 6).join(' ');
  const q = encodeURIComponent(name), c = (country || 'IN').toUpperCase();
  const amazon = ({ IN: 'amazon.in', US: 'amazon.com', GB: 'amazon.co.uk', UK: 'amazon.co.uk', AE: 'amazon.ae', CA: 'amazon.ca', AU: 'amazon.com.au', DE: 'amazon.de' } as Record<string, string>)[c] || 'amazon.com';
  const links = [
    { t: 'Meta Ad Library', d: "Competitors' live ads for this product. Borrow hooks, offers and angles that already work.", u: `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=${c}&q=${q}&search_type=keyword_unordered&media_type=all` },
    { t: 'Amazon', d: 'Check the price and read the 1–3 star reviews. Every complaint is an objection your ad should answer.', u: `https://www.${amazon}/s?k=${q}` },
  ];
  if (c === 'IN') links.push({ t: 'Flipkart', d: 'A second price check and more customer reviews.', u: `https://www.flipkart.com/search?q=${q}` });
  links.push(
    { t: 'YouTube reviews', d: 'Demo and review videos: real-use shots and the words buyers use.', u: `https://www.youtube.com/results?search_query=${q}+review` },
    { t: 'Google Trends', d: 'Is demand rising, falling or seasonal? Plan budget around the peaks.', u: `https://trends.google.com/trends/explore?date=today%2012-m&geo=${c}&q=${q}` },
    { t: 'Google Shopping', d: 'Who else sells it, and at what price.', u: `https://www.google.com/search?tbm=shop&q=${q}` },
    { t: 'Instagram Reels', d: 'Popular reels about this product, found through Google without logging in.', u: `https://www.google.com/search?q=${q}+site%3Ainstagram.com%2Freel` },
  );
  return links;
}

/* Plain text for WhatsApp / Slack */
export function planText(p: Product, ctx: Ctx, country: string): string {
  const d = p.diag, L: string[] = [];
  L.push(`📦 ${p.product}${p.sku ? ` (${p.sku})` : ''}: ${LABEL[d.verdict]}`);
  L.push(`Spend ${F.money(p.spend)}, revenue ${F.money(p.revenue)}, ROAS ${F.x(p.roas)} (target ${F.x(ctx.target)}, break-even ${F.x(ctx.be)}), ${F.num(p.purchases)} orders, ${F.money(p.cpp)} per order`);
  L.push(d.reason);
  if (d.scale) {
    if (d.strengths.length) { L.push('', '✅ Why it worked:'); d.strengths.forEach((s) => L.push(`• ${s.text}`)); }
    const hr = d.scale.headroom;
    L.push('', '🚀 How to sell more' + (hr ? ` (room for about ${F.money(hr.spend, { compact: true })} spend at ROAS ${F.x(hr.roas)}, +${F.money(hr.extraRev, { compact: true })} revenue):` : ':'));
    d.scale.actions.forEach((a, i) => L.push(`${i + 1}. ${a}`));
  }
  if (d.issues.length) {
    L.push('', d.scale ? '🔧 Weak spots:' : '🔧 Fix in this order:');
    d.issues.forEach((it, i) => {
      L.push(`${i + 1}. ${it.title}${it.impact ? ` (fixing this alone: ROAS ${F.x(p.roas)} to ${F.x(it.impact.roas)})` : ''}`);
      it.actions.slice(0, 3).forEach((a) => L.push(`   - ${a}`));
    });
  }
  L.push('', `🔎 Competitor ads: ${researchLinks(p, country)[0].u}`);
  return L.join('\n');
}

const TITLE = { relaunch: 'Relaunch', scale: 'Scale', fix: 'Fix', kill: 'Stop', test: 'Need data' } as const;
const ICON = { relaunch: '🔁', scale: '🚀', fix: '🔧', kill: '⛔', test: '⏳' } as const;
const ORDER = ['relaunch', 'scale', 'fix', 'kill', 'test'] as const;

export function rangeText(r: DateRange | null | undefined, withDays = true): string {
  if (!r) return '';
  const same = r.from.getFullYear() === r.to.getFullYear();
  const a = r.from.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(same ? {} : { year: 'numeric' }) });
  return r.days === 1 ? F.date(r.from) : `${a} – ${F.date(r.to)}${withDays ? ` (${r.days} days)` : ''}`;
}

/* The whole account in one message, for the team group */
export function accountText(m: Model, fileName: string, cmp: Comparison | null): string {
  const { ctx, totals, products } = m, L: string[] = [];
  L.push(`📊 Ads account check${m.range ? `: ${rangeText(m.range)}` : ''}`);
  L.push(`Spend ${F.money(totals.spend)}, revenue ${F.money(totals.revenue)}, ROAS ${F.x(totals.roas)} (target ${F.x(ctx.target)}, break-even ${F.x(ctx.be)}), ${F.num(totals.purchases)} orders at ${F.money(totals.cpp)} each.`);
  if (cmp) L.push(`Since the last upload: ROAS ${F.x(cmp.account.before.roas)} → ${F.x(cmp.account.after.roas)}. ${cmp.account.why}`);
  for (const v of ORDER) {
    const list = products.filter((p) => p.diag.verdict === v);
    if (!list.length) continue;
    L.push('', `${ICON[v]} ${TITLE[v]} (${list.length})`);
    if (v === 'test') { L.push(`${list.map((p) => p.product).slice(0, 8).join(', ')}${list.length > 8 ? ', …' : ''}`); continue; }
    const sorted = [...list].sort((a, b) => b.spend - a.spend).slice(0, 6);
    for (const p of sorted) {
      const d = p.diag;
      let tail = '';
      if (d.scale?.headroom) tail = `room for +${F.money(d.scale.headroom.extraRev, { compact: true })} revenue`;
      else if (v === 'fix' && d.whatIf[0]) tail = `fix ${leverName[d.whatIf[0].lever]}: ${F.x(p.roas)} → ${F.x(d.whatIf[0].roas)}`;
      else if (v === 'kill') tail = `${F.money(p.spend, { compact: true })} spent`;
      L.push(`• ${p.product}: ROAS ${F.x(p.roas)}${tail ? `, ${tail}` : ''}`);
    }
    if (list.length > sorted.length) L.push(`  and ${list.length - sorted.length} more`);
  }
  L.push('', `(${fileName}, read with ADS Monitor)`);
  return L.join('\n');
}

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const r2 = (v: number | null | undefined, d = 2) => (isNum(v) ? +v.toFixed(d) : '');

/* Every product with its verdict and first action. UTF-8 with BOM so Excel shows ₹ correctly. */
export function productsCsv(m: Model): string {
  const head = ['Product', 'SKU', 'Buyers', 'Verdict', 'Why', 'Spend', 'Revenue', 'ROAS', 'Orders', 'Cost per order', 'Order value', 'CPM', 'CTR %', 'Conversion %', 'Hook %', 'Hold %', 'Main finding', 'First action', 'Could spend', 'Extra revenue'];
  const rows = [...m.products].sort((a, b) => VERDICT_ORDER[a.diag.verdict] - VERDICT_ORDER[b.diag.verdict] || b.spend - a.spend).map((p) => {
    const d = p.diag, hr = d.scale?.headroom;
    const action = d.scale ? d.scale.actions[0] : d.issues[0]?.actions[0] ?? '';
    return [
      p.product, p.sku ?? '', p.buyers.join(' / '), LABEL[d.verdict], d.reason,
      r2(p.spend, 0), r2(p.revenue, 0), r2(p.roas), r2(p.purchases, 0), r2(p.cpp, 0), r2(p.aov, 0), r2(p.cpm, 0),
      isNum(p.ctr) ? r2(p.ctr * 100) : '', isNum(p.cvr) ? r2(p.cvr * 100) : '', isNum(p.hook) ? r2(p.hook * 100, 1) : '', isNum(p.hold) ? r2(p.hold * 100, 1) : '',
      d.headline, action, hr ? r2(hr.spend, 0) : '', hr ? r2(hr.extraRev, 0) : '',
    ];
  });
  return '﻿' + [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}
const VERDICT_ORDER = { relaunch: 0, scale: 1, fix: 2, kill: 3, test: 4 } as const;

export function download(name: string, data: string | Blob, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type }) : data);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
