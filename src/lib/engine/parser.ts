/* Reading Meta Ads Manager exports and normalising rows */
import { isNum, maxOf } from './format';
import type { Cell, FieldGroup, FieldKey, Mapping, Normalized, Row, Table } from './types';

export const FIELDS: { key: FieldKey; label: string; group: FieldGroup; pats: RegExp[] }[] = [
  { key: 'campaign', label: 'Campaign name', group: 'name', pats: [/^campaign name$/, /^campaign$/] },
  { key: 'adset', label: 'Ad set name', group: 'name', pats: [/^ad set name$/, /^adset name$/] },
  { key: 'ad', label: 'Ad name', group: 'name', pats: [/^ad name$/] },
  { key: 'delivery', label: 'Delivery (on/off)', group: 'recommended', pats: [/^campaign delivery$/, /^ad set delivery$/, /^ad delivery$/, /^delivery( status)?$/] },
  { key: 'starts', label: 'Start date', group: 'optional', pats: [/^starts$/, /^start date$/, /^campaign start/] },
  { key: 'day', label: 'Day (daily breakdown)', group: 'optional', pats: [/^day$/, /^date$/] },
  { key: 'spend', label: 'Amount spent', group: 'required', pats: [/^amount spent/, /^spend$/, /^cost$/] },
  { key: 'impressions', label: 'Impressions', group: 'required', pats: [/^impressions$/] },
  { key: 'cpm', label: 'CPM', group: 'optional', pats: [/^cpm \(cost per 1,?000 impressions\)/, /^cpm$/] },
  { key: 'reach', label: 'Reach', group: 'optional', pats: [/^reach$/] },
  { key: 'frequency', label: 'Frequency', group: 'optional', pats: [/^frequency$/] },
  { key: 'linkClicks', label: 'Link clicks', group: 'recommended', pats: [/^link clicks$/, /^clicks \(link\)$/, /^outbound clicks$/] },
  { key: 'ctr', label: 'CTR (link click-through rate)', group: 'recommended', pats: [/^ctr \(link click-through rate\)$/, /^link ctr$/, /^ctr \(link\)$/, /^ctr$/] },
  { key: 'lpv', label: 'Landing page views', group: 'optional', pats: [/^(website )?landing page views$/] },
  { key: 'atc', label: 'Adds to cart', group: 'optional', pats: [/^(website )?adds to cart$/] },
  { key: 'ic', label: 'Checkouts initiated', group: 'optional', pats: [/^(website )?checkouts initiated$/] },
  { key: 'purchases', label: 'Purchases', group: 'required', pats: [/^(website )?purchases$/, /^results$/] },
  { key: 'revenue', label: 'Purchases conversion value', group: 'required', pats: [/^(website )?purchases? conversion value$/, /conversion value$/] },
  { key: 'roas', label: 'Purchase ROAS', group: 'optional', pats: [/^(website )?purchase roas/, /\broas\b/] },
  { key: 'cpp', label: 'Cost per purchase', group: 'optional', pats: [/^cost per (website )?purchase$/, /^cost per result$/] },
  { key: 'hook', label: 'Hook rate (custom)', group: 'recommended', pats: [/^hook( rate)?$/, /hook/, /thumb.?stop/] },
  { key: 'hold', label: 'Hold rate (custom)', group: 'recommended', pats: [/^hold( rate)?$/, /hold/] },
  { key: 'plays3s', label: '3-second video plays', group: 'optional', pats: [/^3-second video plays$/, /^3.?sec(ond)? video plays$/] },
  { key: 'thruplays', label: 'ThruPlays', group: 'optional', pats: [/^thruplays?$/] },
  { key: 'repStart', label: 'Reporting starts', group: 'optional', pats: [/^reporting starts?$/, /^date start$/] },
  { key: 'repEnd', label: 'Reporting ends', group: 'optional', pats: [/^reporting ends?$/, /^date stop$/, /^date end$/] },
];

export const normHeader = (h: unknown) =>
  String(h ?? '').toLowerCase().trim()
    .replace(/\s*\((inr|usd|eur|gbp|aed|sgd|aud|cad|idr|myr|php|thb|bdt|pkr|npr|lkr)\)\s*$/, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ');

export function autoMap(headers: string[]): Mapping {
  const norm = headers.map(normHeader);
  const used = new Set<number>();
  const map = {} as Mapping;
  for (const f of FIELDS) {
    map[f.key] = '';
    for (const pat of f.pats) {
      if (map[f.key]) break;
      const i = norm.findIndex((h, idx) => !used.has(idx) && pat.test(h));
      if (i >= 0) { map[f.key] = headers[i]; used.add(i); }
    }
  }
  return map;
}

/* ---------- CSV ---------- */
export function parseCSV(text: string): string[][] {
  text = text.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const delim = [',', ';', '\t'].map((d) => [d, firstLine.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
      continue;
    }
    if (c === '"') q = true;
    else if (c === delim) { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/* Find the header row (exports sometimes have a title line above it) */
export function tableFromRows(rows: Cell[][]): Table {
  let hi = 0;
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    if (/impressions|amount spent/.test(rows[i].join('|').toLowerCase())) { hi = i; break; }
  }
  const headers = (rows[hi] || []).map((h) => String(h ?? '').trim());
  const data = rows.slice(hi + 1)
    .filter((r) => r.some((v) => String(v ?? '').trim() !== ''))
    .map((r) => r.map((v) => (v == null ? '' : v)));
  return { headers, rows: data };
}

/* ---------- values ---------- */
export function parseNum(v: unknown): number | null {
  if (isNum(v)) return v;
  if (v == null) return null;
  let s = String(v).trim();
  if (!s || s === '-' || s === '—' || s === '–') return null;
  s = s.replace(/[₹$€£,\s]/g, '').replace(/%$/, '');
  if (/^[A-Za-z]{2,3}(?=[\d.-])/.test(s)) s = s.replace(/^[A-Za-z]{2,3}/, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

export function parseDate(v: unknown): Date | null {
  if (v instanceof Date) return isNaN(+v) ? null : v;
  if (v == null) return null;
  const s = String(v).trim();
  if (!s || /ongoing/i.test(s)) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) {
    let a = +m[1], b = +m[2];
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    if (b > 12 && a <= 12) [a, b] = [b, a];
    return new Date(y, b - 1, a);
  }
  const t = Date.parse(s);
  return isNaN(t) ? null : new Date(t);
}

function parseActive(s: string): boolean | null {
  s = s.toLowerCase();
  if (!s) return null;
  if (/inactive|off|paused|not deliver|completed|archived|deleted|error|rejected|disapproved/.test(s)) return false;
  if (/active|learning|on\b|delivering|in review/.test(s)) return true;
  return null;
}

const NOT_BUYER = /^(cbo|abo|broad|lal|lookalike|retarget(ing)?|rt|asc|advantage|sales|conv(ersion)?s?|test(ing)?|new|copy|scale|scaling|india|in|v\d+|reels?|video|image|static|carousel)$/i;

/* "DEMO1001_Solar Wall Lamp_Riya_4 Oct" -> sku, product, buyer */
export function parseName(name: string) {
  const clean = String(name || '').replace(/\s*[-–]\s*copy(\s*\d+)?\s*$/i, '').trim();
  const parts = clean.split(/\s*[_|]\s*|\s+[-–]\s+/).map((s) => s.trim()).filter(Boolean);
  let sku: string | null = null, product = clean, buyer: string | null = null;
  if (parts.length > 1 && /^[A-Za-z]{1,8}-?\d{2,}[A-Za-z]?$/.test(parts[0])) {
    sku = parts[0].toUpperCase();
    product = parts[1];
    buyer = parts[2] || null;
    if (buyer && (!/^[A-Za-z][A-Za-z.]{1,19}$/.test(buyer) || NOT_BUYER.test(buyer))) buyer = null;
  } else if (parts.length) {
    product = parts[0];
  }
  const key = sku || product.toLowerCase().replace(/\s+/g, ' ').trim();
  return { sku, product, buyer, key };
}

export function normalize(table: Table, mapping: Mapping): Normalized {
  const H = table.headers;
  const col = {} as Record<FieldKey, number>;
  for (const f of FIELDS) col[f.key] = mapping[f.key] ? H.indexOf(mapping[f.key]) : -1;
  const has = (k: FieldKey) => col[k] >= 0;
  const num = (r: Cell[], k: FieldKey) => (has(k) ? parseNum(r[col[k]]) : null);
  const str = (r: Cell[], k: FieldKey) => (has(k) ? String(r[col[k]] ?? '').trim() : '');

  // Meta exports CTR as "2.06" (= 2.06%). Custom metrics may be 0.25, 25 or "25%".
  const scale = { ctr: 0.01, hook: 0.01, hold: 0.01 };
  (['ctr', 'hook', 'hold'] as const).forEach((k) => {
    if (!has(k)) return;
    const vals = table.rows.map((r) => r[col[k]]).filter((v) => v !== '' && v != null);
    const hasPct = vals.some((v) => String(v).includes('%'));
    const max = maxOf(vals.map(parseNum).filter(isNum));
    scale[k] = k === 'ctr' || hasPct || max > 1 ? 0.01 : 1;
  });

  let cur = '₹';
  const cm = (mapping.spend || '').match(/\(([A-Z]{3})\)\s*$/);
  if (cm) cur = ({ INR: '₹', USD: '$', EUR: '€', GBP: '£' } as Record<string, string>)[cm[1]] || cm[1] + ' ';
  else if (has('spend') && table.rows.slice(0, 20).some((r) => /\$/.test(String(r[col.spend])))) cur = '$';

  const out: Row[] = [];
  for (const r of table.rows) {
    const campaign = str(r, 'campaign'), adset = str(r, 'adset'), ad = str(r, 'ad');
    const name = campaign || adset || ad;
    if (!name || /^(results? from|total)/i.test(name)) continue;

    const spend = num(r, 'spend') || 0;
    let imp = num(r, 'impressions');
    const cpm = num(r, 'cpm');
    if (!isNum(imp) && cpm && cpm > 0) imp = (spend / cpm) * 1000;
    const impressions = imp || 0;
    if (spend <= 0 && impressions <= 0) continue;

    let clicks = num(r, 'linkClicks');
    const ctr = num(r, 'ctr');
    if (!isNum(clicks) && isNum(ctr)) clicks = ctr * scale.ctr * impressions;

    let purchases = num(r, 'purchases');
    const cpp = num(r, 'cpp');
    if (!isNum(purchases) && cpp && cpp > 0) purchases = spend / cpp;

    let revenue = num(r, 'revenue');
    const roas = num(r, 'roas');
    if (!isNum(revenue) && isNum(roas)) revenue = roas * spend;

    // Prefer the user's own Hook / Hold definitions when present
    let plays3s = num(r, 'plays3s'), thru = num(r, 'thruplays');
    const hook = num(r, 'hook'), hold = num(r, 'hold');
    if (isNum(hook)) plays3s = hook * scale.hook * impressions;
    if (isNum(hold) && isNum(plays3s)) thru = hold * scale.hold * plays3s;

    const p = parseName(name);
    out.push({
      name, label: ad || adset || campaign, campaign, adset, ad,
      sku: p.sku, product: p.product, buyer: p.buyer, key: p.key,
      deliveryText: str(r, 'delivery'),
      active: has('delivery') ? parseActive(str(r, 'delivery')) : null,
      start: has('starts') ? parseDate(r[col.starts]) : null,
      day: has('day') ? parseDate(r[col.day]) : null,
      repStart: has('repStart') ? parseDate(r[col.repStart]) : null,
      repEnd: has('repEnd') ? parseDate(r[col.repEnd]) : null,
      spend, impressions,
      freq: num(r, 'frequency'),
      clicks, purchases, revenue,
      lpv: num(r, 'lpv'), atc: num(r, 'atc'), ic: num(r, 'ic'),
      plays3s, thru,
    });
  }

  const missing: string[] = [], recommended: string[] = [];
  if (!has('campaign') && !has('adset') && !has('ad')) missing.push('Campaign name (or Ad set / Ad name)');
  if (!has('spend')) missing.push('Amount spent');
  if (!has('impressions') && !has('cpm')) missing.push('Impressions');
  if (!has('purchases') && !has('cpp')) missing.push('Purchases (or Results)');
  if (!has('revenue') && !has('roas')) missing.push('Purchases conversion value (or Purchase ROAS)');
  if (!has('linkClicks') && !has('ctr')) recommended.push('Link clicks or CTR (link)');
  if (!has('hook') && !has('plays3s')) recommended.push('Hook rate or 3-second video plays');
  if (!has('hold') && !has('thruplays')) recommended.push('Hold rate or ThruPlays');
  if (!has('delivery')) recommended.push('Delivery, to know which products are switched off');

  return { rows: out, currency: cur, missing, recommended };
}
