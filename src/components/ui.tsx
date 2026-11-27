'use client';
import type { Ctx, Status, Verdict } from '@/lib/engine/types';

export const VERDICTS: Record<Verdict, { label: string; desc: string; order: number }> = {
  relaunch: { label: 'Relaunch', desc: 'Switched-off winners. Turn them back on and scale.', order: 0 },
  scale: { label: 'Scale', desc: 'Running winners. Give them more budget.', order: 1 },
  fix: { label: 'Fix', desc: 'One or two weak levers hold them back.', order: 2 },
  kill: { label: 'Stop', desc: 'Losing money with no easy fix.', order: 3 },
  test: { label: 'Need data', desc: 'Too little spend to judge yet.', order: 4 },
};
export const V_ORDER: Verdict[] = ['relaunch', 'scale', 'fix', 'kill', 'test'];

const V_CLASS: Record<Verdict, string> = {
  relaunch: 'bg-relaunch-bg text-relaunch-ink',
  scale: 'bg-scale-bg text-scale-ink',
  fix: 'bg-fix-bg text-fix-ink',
  kill: 'bg-stop-bg text-stop-ink',
  test: 'bg-test-bg text-test-ink',
};
export const V_DOT: Record<Verdict, string> = {
  relaunch: 'bg-relaunch', scale: 'bg-scale', fix: 'bg-fix', kill: 'bg-stop', test: 'bg-test',
};

export function VerdictIcon({ v, className = 'size-3.5' }: { v: Verdict; className?: string }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
      {v === 'relaunch' && <><path d="M12.5 8a4.5 4.5 0 1 1-1.3-3.2" {...common} /><path d="M12 2.5v2.8H9.2" {...common} /></>}
      {v === 'scale' && <path d="M8 12.5v-9M4 7.5l4-4 4 4" {...common} />}
      {v === 'fix' && <><path d="M8 3.5v5.5" {...common} /><circle cx="8" cy="12.3" r="1" fill="currentColor" /></>}
      {v === 'kill' && <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" {...common} />}
      {v === 'test' && <><circle cx="4" cy="8" r="1.2" fill="currentColor" /><circle cx="8" cy="8" r="1.2" fill="currentColor" /><circle cx="12" cy="8" r="1.2" fill="currentColor" /></>}
    </svg>
  );
}

export function VerdictPill({ v, size = 'md' }: { v: Verdict; size?: 'sm' | 'md' }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap ${V_CLASS[v]} ${size === 'sm' ? 'px-2 py-0.5 text-[12px]' : 'px-2.5 py-1 text-[13px]'}`}>
      <VerdictIcon v={v} className={size === 'sm' ? 'size-3' : 'size-3.5'} />
      {VERDICTS[v].label}
    </span>
  );
}

const FLAG: Record<Status, { label: string; glyph: string; cls: string }> = {
  strong: { label: 'Strong', glyph: '▲', cls: 'text-scale-ink' },
  ok: { label: 'Normal', glyph: '●', cls: 'text-ink-2' },
  weak: { label: 'Weak', glyph: '▼', cls: 'text-fix-ink' },
  critical: { label: 'Very weak', glyph: '▼▼', cls: 'text-stop-ink' },
  na: { label: 'No data', glyph: '–', cls: 'text-ink-3' },
};
export function Flag({ s }: { s: Status }) {
  const f = FLAG[s];
  return (
    <span className={`inline-flex items-center gap-1 text-[13px] font-semibold ${f.cls}`}>
      <span aria-hidden="true" className="text-[10px] tracking-[-0.1em]">{f.glyph}</span>{f.label}
    </span>
  );
}
export const flagCell = (s: Status | undefined) => (s === 'strong' ? 'f-strong' : s === 'weak' ? 'f-weak' : s === 'critical' ? 'f-critical' : '');

/* ---------- log scale shared by the rulers ---------- */
export function roasDomain(ctx: Ctx, extra: number[] = []): [number, number] {
  const vals = ctx.pool.map((p) => p.roas ?? 0).concat(extra, [ctx.be, ctx.target]).filter((v) => v > 0);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  return [Math.max(0.1, lo / 1.6), hi * 1.35];
}
export function logPos(v: number, [lo, hi]: [number, number]) {
  const c = Math.min(Math.max(v, lo), hi);
  return (Math.log(c) - Math.log(lo)) / (Math.log(hi) - Math.log(lo));
}

/* the recurring motif: losing / profitable / winning zones with a tick */
export function MiniRuler({ roas, ctx, domain, className = '' }: { roas: number | null; ctx: Ctx; domain: [number, number]; className?: string }) {
  const be = logPos(ctx.be, domain) * 100, tg = logPos(ctx.target, domain) * 100;
  const at = logPos(roas && roas > 0 ? roas : domain[0], domain) * 100;
  return (
    <span className={`relative block h-[6px] rounded-full overflow-hidden ${className}`} aria-hidden="true">
      <span className="absolute inset-y-0 left-0" style={{ width: `${be}%`, background: 'var(--zone-loss)' }} />
      <span className="absolute inset-y-0" style={{ left: `${be}%`, width: `${tg - be}%`, background: 'var(--zone-ok)' }} />
      <span className="absolute inset-y-0 right-0" style={{ left: `${tg}%`, background: 'var(--zone-win)' }} />
      <span className="absolute top-[-2px] bottom-[-2px] w-[3px] -ml-[1.5px] rounded-full bg-ink" style={{ left: `${at}%` }} />
    </span>
  );
}

export function Loading() {
  return (
    <div className="py-24 text-center text-ink-3" role="status">
      <div className="mx-auto mb-4 h-[6px] w-48 overflow-hidden rounded-full bg-sunken">
        <div className="h-full w-1/3 animate-pulse rounded-full bg-line-strong" />
      </div>
      Opening your last export…
    </div>
  );
}

export function SectionHead({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="max-w-[72ch]">
        <h2 className="t-head text-[19px]">{title}</h2>
        {sub && <p className="mt-1 text-[14px] text-ink-2">{sub}</p>}
      </div>
      {right}
    </div>
  );
}
