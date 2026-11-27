'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fmt as F } from '@/lib/engine/format';
import type { Ctx, Product } from '@/lib/engine/types';
import { V_FILL, VERDICTS } from './ui';

function useSize<T extends HTMLElement>(fallbackW = 640, fallbackH = 300) {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: fallbackW, h: fallbackH });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.max(260, Math.round(e.contentRect.width)), h: Math.max(280, Math.round(e.contentRect.height)) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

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
function niceTicks(max: number, count = 4) {
  const raw = max / count, mag = 10 ** Math.floor(Math.log10(raw || 1));
  const step = [1, 2, 2.5, 5, 10].map((s) => s * mag).find((s) => s >= raw) ?? mag;
  const out: number[] = [];
  for (let v = 0; v <= max + 1e-9; v += step) out.push(v);
  return out;
}
const tickLabel = (v: number) => (v >= 1 ? String(v) : v.toFixed(1));

function Tip({ x, y, w, children }: { x: number; y: number; w: number; children: React.ReactNode }) {
  return (
    <div className="pointer-events-none absolute z-10 w-max max-w-[270px] -translate-x-1/2 -translate-y-full rounded-md border border-line-strong bg-pitch px-3 py-2 text-[13px] leading-snug text-ink shadow-[0_8px_24px_rgb(0_0_0/0.45)]"
      style={{ left: Math.min(Math.max(x, 140), w - 140), top: y - 10 }}>
      {children}
    </div>
  );
}

/* ───────────── The chase: cumulative return against what the target asked for ───────────── */
export function ChaseWorm({ products, ctx, onOpen, height = 300 }: { products: Product[]; ctx: Ctx; onOpen: (key: string) => void; height?: number | 'fill' }) {
  const [ref, size] = useSize<HTMLDivElement>(760, typeof height === 'number' ? height : 340);
  const W = size.w;
  const [hi, setHi] = useState<number | null>(null);
  const seq = useMemo(() => {
    const list = products.filter((p) => p.spend > 0).slice()
      .sort((a, b) => (+(a.start ?? 0) - +(b.start ?? 0)) || b.spend - a.spend);
    let ret = 0, spend = 0;
    return list.map((p) => { ret += p.revenue; spend += p.spend; return { p, ret, need: spend * ctx.target, be: spend * ctx.be }; });
  }, [products, ctx.target, ctx.be]);
  if (seq.length < 2) return <p className="text-ink-2">Needs at least two products with spend.</p>;
  const H = height === 'fill' ? size.h : height, M = { l: 54, r: 18, t: 18, b: 34 };
  const n = seq.length, last = seq[n - 1];
  const ymax = Math.max(last.ret, last.need) * 1.08;
  const sx = (i: number) => M.l + (i / (n - 1)) * (W - M.l - M.r);
  const sy = (v: number) => H - M.b - (v / ymax) * (H - M.t - M.b);
  const path = (k: 'ret' | 'need' | 'be') => seq.map((s, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(s[k]).toFixed(1)}`).join('');
  const ahead = last.ret >= last.need;
  const len = W * 1.6;
  const h = hi != null ? seq[hi] : null;

  return (
    <div ref={ref} className={`relative w-full min-w-0 ${height === 'fill' ? 'h-full' : ''}`}>
      <svg width={W} height={H} role="img" aria-label={`Cumulative return ${F.money(last.ret)} against ${F.money(last.need)} needed for the target`} className="block"
        onMouseLeave={() => setHi(null)}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const i = Math.round(((e.clientX - r.left - M.l) / (W - M.l - M.r)) * (n - 1));
          setHi(Math.max(0, Math.min(n - 1, i)));
        }}
        onClick={() => { if (h) onOpen(h.p.key); }}>
        {niceTicks(ymax).map((t) => (
          <g key={t}>
            <line x1={M.l} x2={W - M.r} y1={sy(t)} y2={sy(t)} stroke="var(--line)" />
            <text x={M.l - 8} y={sy(t) + 4} textAnchor="end" className="t-num fill-ink-3 text-[12px]">{F.shortMoney(t)}</text>
          </g>
        ))}
        <text x={M.l} y={H - 8} className="fill-ink-3 text-[12px]">First launch</text>
        <text x={W - M.r} y={H - 8} textAnchor="end" className="fill-ink-3 text-[12px]">Latest launch ({n} products)</text>
        <path d={path('be')} fill="none" stroke="var(--stop)" strokeWidth={1.5} strokeDasharray="3 5" opacity={0.85} />
        <path d={path('need')} fill="none" stroke="var(--yellow)" strokeWidth={2.5} strokeDasharray="9 6" />
        <path d={`${path('ret')}L${sx(n - 1)},${sy(0)}L${sx(0)},${sy(0)}Z`} fill="var(--teal)" opacity={0.08} />
        <path d={path('ret')} fill="none" stroke="var(--teal)" strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" className="draw" style={{ ['--len' as string]: len }} />
        {seq.map((s, i) => (
          <circle key={s.p.key} cx={sx(i)} cy={sy(s.ret)} r={i === hi ? 6.5 : 4} fill={V_FILL[s.p.diag.verdict]} stroke="var(--surface)" strokeWidth={2} className="cursor-pointer" />
        ))}
        <text x={W - M.r - 4} y={sy(last.need) + (ahead ? 24 : -14)} textAnchor="end" className="lbl fill-yellow text-[12.5px] font-semibold">Needed for target {F.x(ctx.target)}</text>
        <text x={W - M.r - 4} y={sy(last.ret) + (ahead ? -14 : 24)} textAnchor="end" className="lbl fill-teal text-[12.5px] font-semibold">Returned</text>
        {h && <line x1={sx(hi!)} x2={sx(hi!)} y1={M.t} y2={H - M.b} stroke="var(--line-strong)" />}
      </svg>
      {h && (
        <Tip x={sx(hi!)} y={sy(Math.max(h.ret, h.need))} w={W}>
          <div className="font-semibold">{h.p.product}</div>
          <div className="t-num text-ink-2">After it: returned {F.money(h.ret, { compact: true })}, target needed {F.money(h.need, { compact: true })}</div>
          <div className="t-num text-ink-2">This product: ROAS {F.x(h.p.roas)}, {VERDICTS[h.p.diag.verdict].label}</div>
        </Tip>
      )}
    </div>
  );
}

/* ───────────── Spend against ROAS, with the three zones ───────────── */
export function SpendRoasMap({ products, ctx, onOpen, height = 360 }: { products: Product[]; ctx: Ctx; onOpen: (key: string) => void; height?: number }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<{ p: Product; x: number; y: number } | null>(null);
  const pts = products.filter((p) => p.spend > 0);
  if (!pts.length) return <p className="text-ink-2">No spend to plot.</p>;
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
            <line x1={M.l} x2={W - M.r} y1={sy(t)} y2={sy(t)} stroke="var(--pitch)" strokeOpacity={0.55} />
            <text x={M.l - 8} y={sy(t) + 4} textAnchor="end" className="t-num fill-ink-3 text-[12px]">{tickLabel(t)}</text>
          </g>
        ))}
        {logTicks(x0, x1).map((t) => (
          <g key={'x' + t}>
            <line x1={sx(t)} x2={sx(t)} y1={top} y2={bottom} stroke="var(--pitch)" strokeOpacity={0.55} />
            <text x={sx(t)} y={bottom + 17} textAnchor="middle" className="t-num fill-ink-3 text-[12px]">{F.shortMoney(t)}</text>
          </g>
        ))}
        <line x1={M.l} x2={W - M.r} y1={yTg} y2={yTg} stroke="var(--yellow)" strokeWidth={2} strokeDasharray="8 6" />
        <line x1={M.l} x2={W - M.r} y1={yBe} y2={yBe} stroke="var(--stop)" strokeWidth={1.5} strokeDasharray="3 5" />
        <text x={(W + M.l) / 2} y={H - 6} textAnchor="middle" className="fill-ink-3 text-[12px]">Amount spent (log scale)</text>
        <text transform={`translate(12 ${(top + bottom) / 2}) rotate(-90)`} textAnchor="middle" className="fill-ink-3 text-[12px]">ROAS (log scale)</text>
        {order.map((p) => {
          const cx = sx(p.spend), cy = sy(p.roas || y0), r = rad(p.purchases);
          return (
            <circle key={p.key} cx={cx} cy={cy} r={r} fill={V_FILL[p.diag.verdict]} stroke="var(--surface)" strokeWidth={2}
              className="cursor-pointer transition-[stroke,stroke-width] hover:stroke-ink" tabIndex={0} role="button"
              aria-label={`${p.product}: spend ${F.money(p.spend)}, ROAS ${F.x(p.roas)}, ${VERDICTS[p.diag.verdict].label}`}
              onMouseEnter={() => setHover({ p, x: cx, y: cy - r })} onMouseLeave={() => setHover(null)}
              onFocus={() => setHover({ p, x: cx, y: cy - r })} onBlur={() => setHover(null)}
              onClick={() => onOpen(p.key)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(p.key); } }} />
          );
        })}
        <g pointerEvents="none" style={{ ['--surface' as string]: 'var(--pitch)' }}>
          <text x={W - M.r - 8} y={yTg - 8} textAnchor="end" className="lbl fill-yellow text-[12.5px] font-semibold">Target {F.x(ctx.target)}</text>
          <text x={W - M.r - 8} y={yBe + 17} textAnchor="end" className="lbl fill-stop-ink text-[12.5px] font-semibold">Break-even {F.x(ctx.be)}</text>
          <text x={M.l + 10} y={top + 18} className="lbl fill-ink-2 text-[12px]">Winners you under-funded</text>
          <text x={W - M.r - 10} y={bottom - 10} textAnchor="end" className="lbl fill-ink-2 text-[12px]">Money burners</text>
        </g>
      </svg>
      {hover && (
        <Tip x={hover.x} y={hover.y} w={W}>
          <div className="font-semibold">{hover.p.product}</div>
          <div className="t-num text-ink-2">Spend {F.money(hover.p.spend)}, ROAS {F.x(hover.p.roas)}, {F.num(hover.p.purchases)} orders</div>
          <div className="text-ink-2">{VERDICTS[hover.p.diag.verdict].label}: {hover.p.diag.headline}</div>
        </Tip>
      )}
    </div>
  );
}

/* ───────────── ROAS meter on a product: losing / profitable / winning, with the fixes as ghosts ───────────── */
interface Ghost { roas: number; label: string }
export function RoasRuler({ p, ctx, ghosts }: { p: Product; ctx: Ctx; ghosts: Ghost[] }) {
  const [ref, W] = useWidth<HTMLDivElement>(900);
  const roas = p.roas ?? 0;
  const vals = [roas, ctx.be, ctx.target, ctx.B.roas ?? 0, ...ghosts.map((g) => g.roas)].filter((v) => v > 0);
  const lo = Math.max(0.1, Math.min(...vals) / 1.5), hiV = Math.max(...vals) * 1.25;
  const M = { l: 8, r: 8 };
  const sx = (v: number) => M.l + ((Math.log(Math.min(Math.max(v, lo), hiV)) - Math.log(lo)) / (Math.log(hiV) - Math.log(lo))) * (W - M.l - M.r);
  const trackY = 30, trackH = 12;
  const xBe = sx(ctx.be), xTg = sx(ctx.target), xP = sx(roas || lo);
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
  const H = 92 + Math.max(0, rowsEnd.length - 2) * 18;
  return (
    <div ref={ref} className="relative w-full min-w-0">
      <svg width={W} height={H} role="img" aria-label={`ROAS ${F.x(roas)}. Break-even ${F.x(ctx.be)}, target ${F.x(ctx.target)}.`} className="block overflow-visible">
        <rect x={M.l} y={trackY} width={Math.max(0, xBe - M.l)} height={trackH} rx={6} fill="var(--zone-loss)" />
        <rect x={xBe} y={trackY} width={Math.max(0, xTg - xBe)} height={trackH} fill="var(--zone-ok)" />
        <rect x={xTg} y={trackY} width={Math.max(0, W - M.r - xTg)} height={trackH} rx={6} fill="var(--zone-win)" />
        <rect x={xTg} y={trackY} width={8} height={trackH} fill="var(--zone-win)" />
        {xBe - M.l > 90 && <text x={M.l + 6} y={trackY - 8} className="fill-ink-3 text-[12px]">Losing money</text>}
        {xTg - xBe > 80 && <text x={xBe + 6} y={trackY - 8} className="fill-ink-3 text-[12px]">Profitable</text>}
        {W - M.r - xTg > 70 && <text x={xTg + 6} y={trackY - 8} className="fill-ink-3 text-[12px]">Winning</text>}
        <line x1={xBe} x2={xBe} y1={trackY - 4} y2={trackY + trackH + 4} stroke="var(--stop)" strokeWidth={2} />
        <line x1={xTg} x2={xTg} y1={trackY - 6} y2={trackY + trackH + 6} stroke="var(--yellow)" strokeWidth={3} />
        {logTicks(lo, hiV).map((t) => <text key={t} x={sx(t)} y={trackY + trackH + 15} textAnchor="middle" className="t-num fill-ink-3 text-[12px]">{tickLabel(t)}</text>)}
        {ctx.B.roas && <line x1={sx(ctx.B.roas)} x2={sx(ctx.B.roas)} y1={trackY - 2} y2={trackY + trackH + 2} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="3 2" />}
        {ghosts.map((g, i) => <circle key={i} cx={sx(g.roas)} cy={trackY + trackH / 2} r={6} fill="var(--surface)" stroke="var(--teal)" strokeWidth={2} strokeDasharray={i === ghosts.length - 1 && ghosts.length > 1 ? '2 2' : undefined} />)}
        <circle cx={xP} cy={trackY + trackH / 2} r={8} fill="var(--ink)" stroke="var(--surface)" strokeWidth={3} />
        {placed.map((l, i) => (
          <text key={i} x={l.left + l.w / 2} y={trackY + trackH + 34 + l.row * 18} textAnchor="middle" className={`text-[12px] ${l.kind === 'usual' ? 'fill-ink-2' : 'fill-teal font-semibold'}`}>{l.text}</text>
        ))}
      </svg>
    </div>
  );
}

/* ───────────── a small line chart for daily trends ───────────── */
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
  const ticks = niceTicks(ymax, 3);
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
            <text x={M.l - 6} y={sy(t) + 4} textAnchor="end" className="t-num fill-ink-3 text-[12px]">{axis(t)}</text>
          </g>
        ))}
        {refs.map((r) => (
          <g key={r.label}>
            <line x1={M.l} x2={W - M.r} y1={sy(r.y)} y2={sy(r.y)} stroke={r.color} strokeWidth={1.5} strokeDasharray="5 4" />
            <text x={W - M.r} y={sy(r.y) - 4} textAnchor="end" className="text-[12px] font-semibold" fill={r.color}>{r.label}</text>
          </g>
        ))}
        <path d={d} fill="none" stroke="var(--teal)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        {[pts[0], pts[pts.length - 1]].map((p, i) => (
          <text key={i} x={sx(+p.x)} y={H - 6} textAnchor={i ? 'end' : 'start'} className="fill-ink-3 text-[12px]">{p.x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</text>
        ))}
        {h && <>
          <line x1={sx(+h.x)} x2={sx(+h.x)} y1={M.t} y2={H - M.b} stroke="var(--line-strong)" />
          <circle cx={sx(+h.x)} cy={sy(h.y)} r={4.5} fill="var(--teal)" stroke="var(--surface)" strokeWidth={2} />
        </>}
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-0 rounded-md border border-line-strong bg-pitch px-2 py-1 text-[12px] text-ink" style={{ left: Math.min(sx(+h.x) + 8, W - 120) }}>
          {F.date(h.x)}: <b className="t-num">{format(h.y)}</b>
        </div>
      )}
    </div>
  );
}
