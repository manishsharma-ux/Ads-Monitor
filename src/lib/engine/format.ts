import type { MetricKey } from './types';

export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export const METRICS: Record<MetricKey, { label: string; short: string; long: string; fmt: 'money' | 'pct' | 'x' | 'dec'; better: 'low' | 'high' }> = {
  cpm: { label: 'CPM', short: 'CPM', long: 'Cost per 1,000 impressions', fmt: 'money', better: 'low' },
  hook: { label: 'Hook rate', short: 'hook', long: 'Stopped scrolling in the first 3 seconds', fmt: 'pct', better: 'high' },
  hold: { label: 'Hold rate', short: 'hold', long: 'Kept watching after the hook', fmt: 'pct', better: 'high' },
  ctr: { label: 'CTR (link)', short: 'CTR', long: 'Link clicks ÷ impressions', fmt: 'pct', better: 'high' },
  cvr: { label: 'Conversion rate', short: 'conversion', long: 'Orders ÷ link clicks', fmt: 'pct', better: 'high' },
  aov: { label: 'Order value', short: 'order value', long: 'Revenue ÷ orders', fmt: 'money', better: 'high' },
  cpp: { label: 'Cost per order', short: 'cost/order', long: 'Spend ÷ orders', fmt: 'money', better: 'low' },
  roas: { label: 'ROAS', short: 'ROAS', long: 'Revenue ÷ spend', fmt: 'x', better: 'high' },
  freq: { label: 'Frequency', short: 'frequency', long: 'Times each person saw the ad', fmt: 'dec', better: 'low' },
  spend: { label: 'Spend', short: 'spend', long: 'Amount spent', fmt: 'money', better: 'high' },
  rLpv: { label: 'Page load rate', short: 'page loads', long: 'Landing page views ÷ link clicks', fmt: 'pct', better: 'high' },
  rAtc: { label: 'Add-to-cart rate', short: 'add to cart', long: 'Adds to cart ÷ page views', fmt: 'pct', better: 'high' },
  rIc: { label: 'Checkout rate', short: 'checkout', long: 'Checkouts ÷ adds to cart', fmt: 'pct', better: 'high' },
  rPur: { label: 'Checkout completion', short: 'checkout completion', long: 'Orders ÷ checkouts', fmt: 'pct', better: 'high' },
};

let currency = '₹';
export const setCurrency = (c: string) => { currency = c || '₹'; };
export const getCurrency = () => currency;
const loc = () => (currency === '₹' ? 'en-IN' : 'en-US');

export function money(v: number | null | undefined, opts: { compact?: boolean } = {}): string {
  if (!isNum(v)) return '—';
  const c = currency, a = Math.abs(v), sign = v < 0 ? '-' : '';
  if (opts.compact) {
    if (c === '₹') {
      if (a >= 1e7) return `${sign}${c}${(a / 1e7).toFixed(2)} Cr`;
      if (a >= 1e5) return `${sign}${c}${(a / 1e5).toFixed(2)} L`;
    } else if (a >= 1e6) return `${sign}${c}${(a / 1e6).toFixed(2)}M`;
    if (a >= 1000) return sign + c + Math.round(a).toLocaleString(loc());
  }
  const dec = a < 10 || (c !== '₹' && a < 100) ? 2 : 0;
  return sign + c + a.toLocaleString(loc(), { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

export function shortMoney(v: number): string {
  const c = currency, a = Math.abs(v);
  if (c === '₹') {
    if (a >= 1e7) return `${c}${+(v / 1e7).toFixed(1)}Cr`;
    if (a >= 1e5) return `${c}${+(v / 1e5).toFixed(1)}L`;
  } else if (a >= 1e6) return `${c}${+(v / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${c}${+(v / 1e3).toFixed(1)}k`;
  return c + Math.round(v);
}

export function pct(v: number | null | undefined, d?: number): string {
  if (!isNum(v)) return '—';
  const p = v * 100;
  return p.toFixed(d ?? (Math.abs(p) < 10 ? 2 : 1)) + '%';
}

export function x(v: number | null | undefined): string {
  if (!isNum(v)) return '—';
  return v.toFixed(Math.abs(v) >= 100 ? 0 : 2);
}

export function num(v: number | null | undefined): string {
  if (!isNum(v)) return '—';
  return Math.round(v).toLocaleString(loc());
}

export function mult(m: number | null | undefined): string {
  if (!isNum(m)) return '';
  if (m >= 1.995) return `${m.toFixed(1)}× ROAS`;
  return `+${Math.round((m - 1) * 100)}% ROAS`;
}

export function date(d: Date | null | undefined): string {
  if (!(d instanceof Date) || isNaN(+d)) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function month(d: Date | null | undefined): string {
  if (!(d instanceof Date) || isNaN(+d)) return '—';
  return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

export function metric(m: MetricKey, v: number | null | undefined): string {
  const f = METRICS[m].fmt;
  if (f === 'money') return money(v);
  if (f === 'pct') return pct(v);
  if (f === 'x') return x(v);
  return isNum(v) ? v.toFixed(2) : '—';
}

/** lever name inside a sentence: acronyms stay upper-case */
export const leverName: Record<string, string> = { cpm: 'CPM', ctr: 'CTR', cvr: 'conversion rate', aov: 'order value', hook: 'hook rate', hold: 'hold rate' };

export const fmt = { money, shortMoney, pct, x, num, mult, date, month, metric };

export function median(arr: (number | null | undefined)[]): number | null {
  const a = arr.filter(isNum).sort((p, q) => p - q);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

export const minOf = (arr: number[]) => arr.reduce((m, v) => (v < m ? v : m), Infinity);
export const maxOf = (arr: number[]) => arr.reduce((m, v) => (v > m ? v : m), -Infinity);

export function hash(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
