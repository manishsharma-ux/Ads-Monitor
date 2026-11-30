'use client';
import { useEffect, useRef, useState } from 'react';
import { fmt as F } from '@/lib/engine/format';
import type { Ctx } from '@/lib/engine/types';
import { useEngine } from '@/lib/store';
import { Icon, Tick } from './ui';

/* The signature: a broadcast score bug. Current ROAS (teal) against the target (yellow).
   Dragging the target re-judges every product live. */
export function ScoreBug({ ctx, roas, children, lead, roasLabel = 'Current ROAS', compactMobile = false }: {
  ctx: Ctx; roas: number | null; lead: React.ReactNode; children?: React.ReactNode; roasLabel?: string; compactMobile?: boolean;
}) {
  const losing = (roas ?? 0) < ctx.be;
  return (
    <section aria-label="Score" className="grid grid-cols-2 gap-[3px] overflow-hidden rounded-[10px] md:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1.7fr)] md:rounded-none md:[clip-path:polygon(0_0,100%_0,calc(100%-22px)_100%,0_100%)]">
      <div className="wipe col-span-2 bg-raised px-5 py-4 md:col-span-1 md:px-7 md:py-5" style={{ ['--i' as string]: 0 }}>{lead}</div>
      <div className={`wipe px-5 py-4 md:py-5 ${losing ? 'bg-stop text-stop-on' : 'bg-teal text-teal-ink'}`} style={{ ['--i' as string]: 1 }}>
        <div className="text-[13px] font-semibold opacity-80">{roasLabel}</div>
        <Tick value={roas} format={F.x} className="t-score mt-1 block text-[44px] md:text-[52px]" />
        <div className="mt-1 text-[12.5px] font-medium opacity-80">{losing ? `Under break-even ${F.x(ctx.be)}` : (roas ?? 0) >= ctx.target ? 'Ahead of the target' : 'Behind the target'}</div>
      </div>
      <TargetSegment ctx={ctx} />
      <div className={`wipe col-span-2 bg-surface px-5 md:col-span-1 md:py-5 md:pr-12 ${compactMobile ? 'py-3' : 'py-4'}`} style={{ ['--i' as string]: 3 }}>{children}</div>
    </section>
  );
}

function TargetSegment({ ctx }: { ctx: Ctx }) {
  const { settings, updateSettings } = useEngine();
  const manual = +settings.target > 0;
  const lo = Math.max(0.5, ctx.be), hi = Math.max(ctx.autoTarget * 3, 12, ...ctx.pool.map((p) => (p.roas ?? 0) * 1.05));
  const toSlider = (t: number) => Math.round((Math.log(Math.max(lo, Math.min(hi, t)) / lo) / Math.log(hi / lo)) * 1000);
  const fromSlider = (v: number) => Math.round(lo * Math.pow(hi / lo, v / 1000) * 10) / 10;
  const [draft, setDraft] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const shown = draft ?? ctx.target;

  const live = (t: number) => {
    setDraft(t);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => updateSettings({ target: t }), 90); // re-judge while dragging
  };
  const settle = () => {
    if (draft == null) return;
    if (timer.current) clearTimeout(timer.current);
    updateSettings({ target: draft }, { animate: true });
    setDraft(null);
  };

  return (
    <div className="wipe relative bg-yellow px-5 py-4 text-yellow-ink md:py-5" style={{ ['--i' as string]: 2 }}>
      <div className="flex items-center justify-between gap-2 text-[13px] font-semibold opacity-80">
        <label htmlFor="target-slider">Target ROAS</label>
        {manual ? (
          <button data-export="skip" className="rounded px-1.5 text-[12px] font-bold underline decoration-[1.5px] underline-offset-2 hover:bg-black/10" onClick={() => updateSettings({ target: '' }, { animate: true })}>
            Back to auto
          </button>
        ) : <span className="text-[12px] font-bold">Auto</span>}
      </div>
      <div className="t-score mt-1 text-[44px] md:text-[52px]">{F.x(shown)}</div>
      <div className="relative mt-1 h-5" data-export="skip">
        <input
          id="target-slider" type="range" min={0} max={1000} step={1} value={toSlider(shown)}
          aria-valuetext={`Target ROAS ${F.x(shown)}`}
          onChange={(e) => live(fromSlider(+e.target.value))}
          onPointerUp={settle} onKeyUp={settle} onBlur={settle}
          className="target-range absolute inset-x-0 top-1/2 w-full -translate-y-1/2 cursor-ew-resize"
        />
      </div>
      <div className="mt-0.5 flex items-center gap-1 text-[12px] font-medium opacity-75" data-export="skip"><Icon name="grip" className="size-3" />Drag to re-judge</div>
    </div>
  );
}
