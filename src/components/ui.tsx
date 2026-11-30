'use client';
import { useEffect, useRef, useState } from 'react';
import type { Ctx, Status, Verdict } from '@/lib/engine/types';

export const VERDICTS: Record<Verdict, { label: string; desc: string; order: number }> = {
  relaunch: { label: 'Relaunch', desc: 'Switched-off winners. Turn them back on.', order: 0 },
  scale: { label: 'Scale', desc: 'Running winners. Give them more budget.', order: 1 },
  fix: { label: 'Fix', desc: 'One or two weak levers hold them back.', order: 2 },
  kill: { label: 'Stop', desc: 'Losing money with no easy fix.', order: 3 },
  test: { label: 'Need data', desc: 'Too little spend to judge yet.', order: 4 },
};
export const V_ORDER: Verdict[] = ['relaunch', 'scale', 'fix', 'kill', 'test'];

export const V_TEXT: Record<Verdict, string> = { relaunch: 'text-relaunch-ink', scale: 'text-scale-ink', fix: 'text-fix-ink', kill: 'text-stop-ink', test: 'text-test-ink' };
export const V_BG: Record<Verdict, string> = { relaunch: 'bg-relaunch-bg', scale: 'bg-scale-bg', fix: 'bg-fix-bg', kill: 'bg-stop-bg', test: 'bg-test-bg' };
export const V_DOT: Record<Verdict, string> = { relaunch: 'bg-relaunch', scale: 'bg-scale', fix: 'bg-fix', kill: 'bg-stop', test: 'bg-test' };
export const V_FILL: Record<Verdict, string> = { relaunch: 'var(--relaunch)', scale: 'var(--scale)', fix: 'var(--fix)', kill: 'var(--stop)', test: 'var(--test)' };

/* ---------- one icon family: 16px grid, 1.75 stroke, round caps ---------- */
type IconName = 'upload' | 'copy' | 'external' | 'up' | 'down' | 'dot' | 'refresh' | 'alert' | 'x' | 'pause' | 'search' | 'check' | 'arrow-right' | 'grip' | 'download' | 'chevron-down';
export function Icon({ name, className = 'size-4', label }: { name: IconName; className?: string; label?: string }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label}>
      {name === 'upload' && <path d="M8 10.5V2.5M4.5 6 8 2.5 11.5 6M3 13.5h10" {...p} />}
      {name === 'download' && <path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10" {...p} />}
      {name === 'chevron-down' && <path d="m4.5 6.5 3.5 3.5 3.5-3.5" {...p} />}
      {name === 'copy' && <><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" {...p} /><path d="M3 10.5V3.5a1 1 0 0 1 1-1h6.5" {...p} /></>}
      {name === 'external' && <path d="M6.5 3.5H3.5v9h9v-3M9.5 2.5h4v4M13.5 2.5 7.5 8.5" {...p} />}
      {name === 'up' && <path d="M8 12.5v-9M4 7.5l4-4 4 4" {...p} />}
      {name === 'down' && <path d="M8 3.5v9M4 8.5l4 4 4-4" {...p} />}
      {name === 'dot' && <circle cx="8" cy="8" r="2.6" fill="currentColor" />}
      {name === 'refresh' && <><path d="M12.8 8a4.8 4.8 0 1 1-1.4-3.4" {...p} /><path d="M12.3 2.3v2.9H9.4" {...p} /></>}
      {name === 'alert' && <><path d="M8 3v6" {...p} /><circle cx="8" cy="12.3" r="1" fill="currentColor" /></>}
      {name === 'x' && <path d="M4 4l8 8M12 4l-8 8" {...p} />}
      {name === 'pause' && <><circle cx="4" cy="8" r="1.2" fill="currentColor" /><circle cx="8" cy="8" r="1.2" fill="currentColor" /><circle cx="12" cy="8" r="1.2" fill="currentColor" /></>}
      {name === 'search' && <><circle cx="7" cy="7" r="4.2" {...p} /><path d="m10.2 10.2 3.3 3.3" {...p} /></>}
      {name === 'check' && <path d="m3.5 8.5 3 3 6-7" {...p} />}
      {name === 'arrow-right' && <path d="M3 8h10M9 4l4 4-4 4" {...p} />}
      {name === 'grip' && <><path d="M6 4v8M10 4v8" {...p} /></>}
    </svg>
  );
}

const V_ICON: Record<Verdict, IconName> = { relaunch: 'refresh', scale: 'up', fix: 'alert', kill: 'x', test: 'pause' };
export function VerdictIcon({ v, className = 'size-3.5' }: { v: Verdict; className?: string }) {
  return <Icon name={V_ICON[v]} className={className} />;
}

/* points-table letter: the verdict as one character on a slanted chip (its label rides beside it) */
const V_LETTER: Record<Verdict, string> = { relaunch: 'R', scale: 'S', fix: 'F', kill: 'X', test: 'N' };
export function VerdictLetter({ v }: { v: Verdict }) {
  return (
    <span aria-hidden="true" className={`t-score grid h-[22px] w-[22px] shrink-0 place-items-center text-[14px] ${V_BG[v]} ${V_TEXT[v]}`}
      style={{ clipPath: 'polygon(0 0, 100% 0, calc(100% - 4px) 100%, 0 100%)' }}>{V_LETTER[v]}</span>
  );
}

export function VerdictPill({ v, size = 'md' }: { v: Verdict; size?: 'sm' | 'md' }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-[5px] font-semibold whitespace-nowrap ${V_BG[v]} ${V_TEXT[v]} ${size === 'sm' ? 'px-2 py-0.5 text-[12.5px]' : 'px-2.5 py-1 text-[13.5px]'}`}
      style={{ fontStretch: '88%' }}>
      <VerdictIcon v={v} className={size === 'sm' ? 'size-3' : 'size-3.5'} />
      {VERDICTS[v].label}
    </span>
  );
}

const FLAG: Record<Status, { label: string; icon: IconName; cls: string }> = {
  strong: { label: 'Strong', icon: 'up', cls: 'text-scale-ink' },
  ok: { label: 'Normal', icon: 'dot', cls: 'text-ink-2' },
  weak: { label: 'Weak', icon: 'down', cls: 'text-fix-ink' },
  critical: { label: 'Very weak', icon: 'down', cls: 'text-stop-ink' },
  na: { label: 'No data', icon: 'dot', cls: 'text-ink-3' },
};
export function Flag({ s }: { s: Status }) {
  const f = FLAG[s];
  return (
    <span className={`inline-flex items-center gap-1 text-[13px] font-semibold ${f.cls}`}>
      <Icon name={f.icon} className="size-3.5" />{f.label}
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

/* losing / profitable / winning, with the product's tick */
export function MiniRuler({ roas, ctx, domain, className = '' }: { roas: number | null; ctx: Ctx; domain: [number, number]; className?: string }) {
  const be = logPos(ctx.be, domain) * 100, tg = logPos(ctx.target, domain) * 100;
  const at = logPos(roas && roas > 0 ? roas : domain[0], domain) * 100;
  return (
    <span className={`relative block h-[5px] rounded-full ${className}`} aria-hidden="true">
      <span className="absolute inset-y-0 left-0 rounded-l-full" style={{ width: `${be}%`, background: 'var(--zone-loss)' }} />
      <span className="absolute inset-y-0" style={{ left: `${be}%`, width: `${tg - be}%`, background: 'var(--zone-ok)' }} />
      <span className="absolute inset-y-0 right-0 rounded-r-full" style={{ left: `${tg}%`, background: 'var(--zone-win)' }} />
      <span className="absolute top-[-3px] bottom-[-3px] w-[2px] bg-yellow" style={{ left: `${tg}%` }} />
      <span className="absolute top-[-2px] size-[9px] -translate-x-1/2 rounded-full border-2 border-surface bg-ink" style={{ left: `${at}%` }} />
    </span>
  );
}

/* spend as a fixed dot-size ramp, the same everywhere (raised from the star atlas) */
export function SpendDot({ spend, max }: { spend: number; max: number }) {
  const d = 4 + Math.sqrt(Math.max(0, spend) / Math.max(1, max)) * 10;
  return <span aria-hidden="true" className="inline-block shrink-0 rounded-full bg-ink-2/80" style={{ width: d, height: d }} />;
}

/* A score that ticks up once when it first appears (scoreboard style); static under reduced motion */
export function Tick({ value, format, className = '' }: { value: number | null; format: (v: number) => string; className?: string }) {
  const [shown, setShown] = useState<number | null>(value);
  const first = useRef(true);
  useEffect(() => {
    if (value == null) { setShown(null); return; }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!first.current || reduce) { setShown(value); return; }
    first.current = false;
    const t0 = performance.now(), dur = 750;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - k, 4);
      setShown(value * e);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className={className}>{shown == null ? '—' : format(shown)}</span>;
}

export function Loading() {
  return (
    <div className="py-24 text-center text-ink-2" role="status">
      <div className="mx-auto mb-4 h-[5px] w-48 overflow-hidden rounded-full bg-sunken">
        <div className="h-full w-1/3 animate-pulse rounded-full bg-teal" />
      </div>
      Opening your last export…
    </div>
  );
}

/* Section title on a broadcast strip; the optional sub-line explains in plain words */
export function SectionHead({ title, sub, right, tone }: { title: string; sub?: React.ReactNode; right?: React.ReactNode; tone?: 'teal' }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0 max-w-[72ch]">
        <h2 className={`strip ${tone === 'teal' ? 'strip-teal' : ''}`}>{title}</h2>
        {sub && <p className="mt-2 text-[14px] text-ink-2">{sub}</p>}
      </div>
      {right}
    </div>
  );
}
