'use client';
import { useEffect, useRef, useState } from 'react';
import { fmt as F } from '@/lib/engine/format';
import type { Ctx, Product } from '@/lib/engine/types';
import { VERDICTS } from './ui';

function useWidth<T extends HTMLElement>(fallback = 640, min = 260) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(min, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [min]);
  return [ref, w] as const;
}

function logTicks(min: number, max: number) {
  const t: number[] = [];
  for (let e = Math.floor(Math.log10(min)); e <= Math.ceil(Math.log10(max)); e++)
    for (const m of [1, 2, 5]) { const v = m * 10 ** e; if (v >= min && v <= max) t.push(v); }
  return t;
}
const tickLabel = (v: number) => (v >= 1 ? String(v) : v.toFixed(1));

const V_FILL: Record<string, string> = { relaunch: 'var(--relaunch)', scale: 'var(--scale)', fix: 'var(--fix)', kill: 'var(--stop)', test: 'var(--test)' };

/* ───────────── Spend vs ROAS map with zone bands ───────────── */
export function SpendRoasMap({ products, ctx, onOpen, height = 380 }: { products: Product[]; ctx: Ctx; onOpen: (key: string) => void; height?: number }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<{ p: Product; x: number; y: number } | null>(null);
  const pts = products.filter((p) => p.spend > 0);
  if (!pts.length) return <p className="text-ink-3">No spend to plot.</p>;
  const H = height, M = { l: 44, r: 16, t: 16, b: 46 };
  const xs = pts.map((p) => p.spend), ys = pts.map((p) => p.roas ?? 0).filter((v) => v > 0).concat([ctx.be, ctx.target]);
  const x0 = Math.min(...xs) / 1.5, x1 = Math.max(...xs) * 1.5, y0 = Math.min(...ys) / 1.6, y1 = Math.max(...ys) * 1.5;
  const sx = (v: number) => M.l + ((Math.log(v) - Math.log(x0)) / (Math.log(x1) - Math.log(x0))) * (W - M.l - M.r);
  const sy = (v: number) => H - M.b - ((Math.log(Math.max(v, y0)) - Math.log(y0)) / (Math.log(y1) - Math.log(y0))) * (H - M.t - M.b);
  const maxR = Math.max(1, ...pts.map((p) => p.purchases));
  const rad = (n: number) => 5 + Math.sqrt(n / maxR) * 10;
  const yBe = sy(ctx.be), yTg = sy(ctx.target), top = M.t, bottom = H - M.b;
  const order = [...pts].sort((a, b) => b.purchases - a.purchases);

  return (
    <div ref={ref} className="relative w-full min-w-0">
      <svg width={W} height={H} role="img" aria-label="Spend against ROAS for each product" className="block">
        <rect x={M.l} y={top} width={W - M.l - M.r} height={Math.max(0, yTg - top)} fill="var(--zone-win)" />
        <rect x={M.l} y={yTg} width={W - M.l - M.r} height={Math.max(0, yBe - yTg)} fill="var(--zone-ok)" />
        <rect x={M.l} y={yBe} width={W - M.l - M.r} height={Math.max(0, bottom - yBe)} fill="var(--zone-loss)" />
        {logTicks(y0, y1).map((t) => (
          <g key={'y' + t}>
            <line x1={M.l} x2={W - M.r} y1={sy(t)} y2={sy(t)} stroke="var(--surface)" strokeOpacity={0.7} />
            <text x={M.l - 8} y={sy(t) + 4} textAnchor="end" className="t-num fill-ink-2 text-[11.5px]">{tickLabel(t)}</text>
          </g>
        ))}
        {logTicks(x0, x1).map((t) => (
          <g key={'x' + t}>
            <line x1={sx(t)} x2={sx(t)} y1={top} y2={bottom} stroke="var(--surface)" strokeOpacity={0.7} />
            <text x={sx(t)} y={bottom + 17} textAnchor="middle" className="t-num fill-ink-2 text-[11.5px]">{F.shortMoney(t)}</text>
          </g>
        ))}
        <text x={(W + M.l) / 2} y={H - 6} textAnchor="middle" className="fill-ink-3 text-[12px]">Amount spent (log scale)</text>
        <text transform={`translate(12 ${(top + bottom) / 2}) rotate(-90)`} textAnchor="middle" className="fill-ink-3 text-[12px]">ROAS (log scale)</text>
        <text x={W - M.r - 8} y={yTg - 6} textAnchor="end" className="fill-scale-ink text-[12px] font-semibold">Target {F.x(ctx.target)}</text>
        <text x={W - M.r - 8} y={yBe - 6} textAnchor="end" className="fill-stop-ink text-[12px] font-semibold">Break-even {F.x(ctx.be)}</text>
        <text x={M.l + 10} y={top + 18} className="fill-ink-3 text-[12px]">Winners you under-funded</text>
        <text x={W - M.r - 10} y={bottom - 10} textAnchor="end" className="fill-ink-3 text-[12px]">Money burners</text>
        {order.map((p) => {
          const cx = sx(p.spend), cy = sy(p.roas || y0), r = rad(p.purchases);
          return (
            <circle
              key={p.key} cx={cx} cy={cy} r={r} fill={V_FILL[p.diag.verdict]} stroke="var(--surface)" strokeWidth={2}
              className="cursor-pointer transition-[stroke] hover:stroke-ink" tabIndex={0} role="button"
              aria-label={`${p.product}: spend ${F.money(p.spend)}, ROAS ${F.x(p.roas)}, ${VERDICTS[p.diag.verdict].label}`}
              onMouseEnter={() => setHover({ p, x: cx, y: cy - r })} onMouseLeave={() => setHover(null)}
              onFocus={() => setHover({ p, x: cx, y: cy - r })} onBlur={() => setHover(null)}
              onClick={() => onOpen(p.key)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(p.key); } }}
            />
          );
        })}
      </svg>
      {hover && (
        <div
          className="pointer-events-none absolute z-10 w-max max-w-[260px] -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-3 py-2 text-[13px] leading-snug text-surface shadow-lg"
          style={{ left: Math.min(Math.max(hover.x, 130), W - 130), top: hover.y - 8 }}
        >
          <div className="font-semibold">{hover.p.product}</div>
          <div className="t-num opacity-85">Spend {F.money(hover.p.spend)}, ROAS {F.x(hover.p.roas)}, {F.num(hover.p.purchases)} orders</div>
          <div className="opacity-85">{VERDICTS[hover.p.diag.verdict].label}: {hover.p.diag.headline}</div>
        </div>
      )}
    </div>
  );
}

/* ───────────── ROAS ruler: the signature visual on a product report ───────────── */
interface Ghost { roas: number; label: string }
export function RoasRuler({ p, ctx, ghosts }: { p: Product; ctx: Ctx; ghosts: Ghost[] }) {
  const [ref, W] = useWidth<HTMLDivElement>(900);
  const roas = p.roas ?? 0;
  const vals = [roas, ctx.be, ctx.target, ctx.B.roas ?? 0, ...ghosts.map((g) => g.roas)].filter((v) => v > 0);
  const lo = Math.max(0.1, Math.min(...vals) / 1.5), hi = Math.max(...vals) * 1.25;
  const M = { l: 8, r: 8 };
  const sx = (v: number) => M.l + ((Math.log(Math.min(Math.max(v, lo), hi)) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))) * (W - M.l - M.r);
  const trackY = 62, trackH = 14, H = 150;
  const xBe = sx(ctx.be), xTg = sx(ctx.target), xP = sx(roas || lo);

  // labels under the track: usual + ghosts, staggered when they collide
  const below = [
    ...(ctx.B.roas ? [{ x: sx(ctx.B.roas), text: `Your usual ${F.x(ctx.B.roas)}`, kind: 'usual' as const }] : []),
    ...ghosts.map((g) => ({ x: sx(g.roas), text: `${g.label} ${F.x(g.roas)}`, kind: 'ghost' as const })),
  ].sort((a, b) => a.x - b.x);
  const rowsEnd: number[] = [];
  const placed = below.map((l) => {
    const w = l.text.length * 6.6 + 8;
    const left = Math.min(Math.max(l.x - w / 2, 0), W - w);
    let row = rowsEnd.findIndex((end) => left > end + 6);
    if (row < 0) { row = rowsEnd.length; rowsEnd.push(0); }
    rowsEnd[row] = left + w;
    return { ...l, left, w, row };
  });
  const totalH = H + Math.max(0, rowsEnd.length - 2) * 18;
  const zoneLabel = (x0: number, x1: number, text: string) =>
    x1 - x0 > text.length * 6.8 + 12 ? <text x={x0 + 8} y={trackY - 8} className="fill-ink-3 text-[12px]">{text}</text> : null;

  return (
    <div ref={ref} className="relative w-full min-w-0">
      <svg width={W} height={totalH} role="img" aria-label={`ROAS ${F.x(roas)} on a scale from losing money to winning. Break-even ${F.x(ctx.be)}, target ${F.x(ctx.target)}.`} className="block overflow-visible">
        <rect x={M.l} y={trackY} width={Math.max(0, xBe - M.l)} height={trackH} rx={7} fill="var(--zone-loss)" />
        <rect x={xBe} y={trackY} width={Math.max(0, xTg - xBe)} height={trackH} fill="var(--zone-ok)" />
        <rect x={xTg} y={trackY} width={Math.max(0, W - M.r - xTg)} height={trackH} rx={7} fill="var(--zone-win)" />
        <rect x={xTg} y={trackY} width={8} height={trackH} fill="var(--zone-win)" />
        {zoneLabel(M.l, xBe, 'Losing money')}
        {zoneLabel(xBe, xTg, 'Profitable')}
        {zoneLabel(xTg, W - M.r, 'Winning')}
        <line x1={xBe} x2={xBe} y1={trackY - 4} y2={trackY + trackH + 4} stroke="var(--stop)" strokeWidth={2} />
        <line x1={xTg} x2={xTg} y1={trackY - 4} y2={trackY + trackH + 4} stroke="var(--scale)" strokeWidth={2} />
        {logTicks(lo, hi).map((t) => (
          <text key={t} x={sx(t)} y={trackY + trackH + 15} textAnchor="middle" className="t-num fill-ink-3 text-[11px]">{tickLabel(t)}</text>
        ))}
        {ctx.B.roas && <line x1={sx(ctx.B.roas)} x2={sx(ctx.B.roas)} y1={trackY - 2} y2={trackY + trackH + 2} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="3 2" />}
        <g className="ghost-in">
          {ghosts.map((g, i) => (
            <circle key={i} cx={sx(g.roas)} cy={trackY + trackH / 2} r={6} fill="var(--surface)" stroke="var(--ink)" strokeWidth={2} strokeDasharray={i === ghosts.length - 1 && ghosts.length > 1 ? '2 2' : undefined} />
          ))}
        </g>
        <g className="pin-in" style={{ ['--from' as string]: `${M.l - xP}px` }}>
          <line x1={xP} x2={xP} y1={22} y2={trackY + trackH + 3} stroke="var(--ink)" strokeWidth={3} strokeLinecap="round" />
          <circle cx={xP} cy={trackY + trackH / 2} r={7} fill="var(--ink)" stroke="var(--surface)" strokeWidth={2.5} />
          <text x={Math.min(Math.max(xP, 40), W - 40)} y={16} textAnchor="middle" className="t-big fill-ink text-[19px]">{F.x(roas)}</text>
        </g>
        {placed.map((l, i) => (
          <text key={i} x={l.left + l.w / 2} y={trackY + trackH + 36 + l.row * 18} textAnchor="middle" className={`text-[12px] ${l.kind === 'usual' ? 'fill-ink-2' : 'fill-ink font-semibold'}`}>{l.text}</text>
        ))}
      </svg>
    </div>
  );
}

/* ───────────── small line chart for daily trends ───────────── */
export function LineChart({ points, label, format, axis, refs = [] }: {
  points: { x: Date; y: number | null }[]; label: string; format: (v: number) => string; axis: (v: number) => string;
  refs?: { y: number; label: string; color: string }[];
}) {
  const [ref, W] = useWidth<HTMLDivElement>(200, 140);
  const [hi, setHi] = useState<number | null>(null);
  const pts = points.filter((p): p is { x: Date; y: number } => p.y != null && Number.isFinite(p.y));
  if (pts.length < 2) return <p className="text-[13px] text-ink-3">Not enough days to draw.</p>;
  const H = 170, M = { l: 44, r: 10, t: 12, b: 24 };
  const t0 = +pts[0].x, t1 = +pts[pts.length - 1].x;
  let ymax = Math.max(...pts.map((p) => p.y), ...refs.map((r) => r.y)) * 1.12 || 1;
  const raw = ymax / 3, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((s) => s * mag).find((s) => s >= raw)!;
  const ticks: number[] = []; for (let v = 0; v <= ymax + 1e-9; v += step) ticks.push(v);
  ymax = Math.max(ymax, ticks[ticks.length - 1]);
  const sx = (t: number) => M.l + ((t - t0) / (t1 - t0 || 1)) * (W - M.l - M.r);
  const sy = (v: number) => H - M.b - (v / ymax) * (H - M.t - M.b);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(+p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('');
  const h = hi != null ? pts[hi] : null;
  return (
    <div ref={ref} className="relative w-full min-w-0">
      <svg width={W} height={H} role="img" aria-label={`${label} per day`} className="block"
        onMouseLeave={() => setHi(null)}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const mx = e.clientX - r.left;
          let best = 0, bd = Infinity;
          pts.forEach((p, i) => { const dd = Math.abs(sx(+p.x) - mx); if (dd < bd) { bd = dd; best = i; } });
          setHi(best);
        }}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.l} x2={W - M.r} y1={sy(t)} y2={sy(t)} stroke="var(--line)" />
            <text x={M.l - 6} y={sy(t) + 4} textAnchor="end" className="t-num fill-ink-3 text-[11px]">{axis(t)}</text>
          </g>
        ))}
        {refs.map((r) => (
          <g key={r.label}>
            <line x1={M.l} x2={W - M.r} y1={sy(r.y)} y2={sy(r.y)} stroke={r.color} strokeWidth={1.5} strokeDasharray="5 4" />
            <text x={W - M.r} y={sy(r.y) - 4} textAnchor="end" className="text-[11px] font-semibold" fill={r.color}>{r.label}</text>
          </g>
        ))}
        <path d={d} fill="none" stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {[pts[0], pts[pts.length - 1]].map((p, i) => (
          <text key={i} x={sx(+p.x)} y={H - 6} textAnchor={i ? 'end' : 'start'} className="fill-ink-3 text-[11px]">{p.x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</text>
        ))}
        {h && <>
          <line x1={sx(+h.x)} x2={sx(+h.x)} y1={M.t} y2={H - M.b} stroke="var(--line-strong)" />
          <circle cx={sx(+h.x)} cy={sy(h.y)} r={4.5} fill="var(--ink)" stroke="var(--surface)" strokeWidth={2} />
        </>}
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-0 rounded-md bg-ink px-2 py-1 text-[12px] text-surface" style={{ left: Math.min(sx(+h.x) + 8, W - 120) }}>
          {F.date(h.x)}: <b className="t-num">{format(h.y)}</b>
        </div>
      )}
    </div>
  );
}
