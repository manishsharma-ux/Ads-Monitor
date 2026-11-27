import { fmt as F } from './engine/format';
import type { Ctx, Product } from './engine/types';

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
