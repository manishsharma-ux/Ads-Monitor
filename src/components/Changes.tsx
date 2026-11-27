'use client';
import Link from 'next/link';
import { SHIFT_LOW_GOOD, SHIFT_NAME, V_RANK } from '@/lib/engine/compare';
import { fmt as F, isNum } from '@/lib/engine/format';
import type { Comparison, LeverShift, Model, ProductChange, ShiftKey, Side, SnapshotMeta } from '@/lib/engine/types';
import { rangeText } from '@/lib/plan';
import { useEngine } from '@/lib/store';
import { productHref } from './Overview';
import { ScoreBug } from './ScoreBug';
import { Icon, SectionHead, V_TEXT, VERDICTS, VerdictLetter } from './ui';

const shiftVal = (m: ShiftKey, v: number) => (m === 'cpm' || m === 'aov' ? F.money(v) : m === 'opm' ? v.toFixed(2) : F.pct(v));
export const signedPct = (r: number) => `${r >= 1 ? '+' : '−'}${Math.abs((r - 1) * 100).toFixed(Math.abs(r - 1) < 0.1 ? 1 : 0)}%`;
const roasRatio = (a: Side | null, b: Side | null) => (a && b && isNum(a.roas) && isNum(b.roas) && a.roas > 0 ? b.roas / a.roas : null);

export function snapLabel(s: SnapshotMeta): string {
  const saved = new Date(s.savedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return s.range ? `${rangeText(s.range)}${s.demo ? '' : `, saved ${saved}`}` : `${s.fileName}, saved ${saved}`;
}

/* Uploads that can be compared with the open one (the demo months only compare with each other) */
export function comparable(history: SnapshotMeta[], currentId: string | null) {
  const cur = history.find((h) => h.id === currentId);
  return history.filter((h) => h.id !== currentId && !!h.demo === !!cur?.demo);
}

export function Changes({ model }: { model: Model }) {
  const { state, setCompare, status } = useEngine();
  const cmp = state?.comparison ?? null;
  const others = comparable(state?.history ?? [], state?.currentId ?? null);
  if (!cmp || !state) return <NoComparison saved={others.length} />;
  const r = roasRatio(cmp.account.before, cmp.account.after);
  const up = cmp.moved.filter((c) => V_RANK[c.after!.verdict!] > V_RANK[c.before!.verdict!]);
  const down = cmp.moved.filter((c) => V_RANK[c.after!.verdict!] < V_RANK[c.before!.verdict!]);
  const dPrev = cmp.prev.range?.days, dCur = model.range?.days;

  return (
    <div className="flex flex-col gap-8">
      <ScoreBug
        ctx={model.ctx} roas={model.totals.roas} roasLabel="ROAS now"
        lead={
          <div>
            <h1 className="t-display text-[30px] md:text-[36px]">What changed</h1>
            <p className="mt-1 text-[13.5px] text-ink-2">This export: {rangeText(model.range) || state.fileName}</p>
            <label className="mt-3 flex max-w-[380px] flex-col gap-1.5 text-[13px] font-semibold text-ink-2">
              Compared with
              <select className="field" value={cmp.prev.id} disabled={status === 'working'} onChange={(e) => setCompare(e.target.value)}>
                {others.map((o) => <option key={o.id} value={o.id}>{snapLabel(o)}</option>)}
              </select>
            </label>
          </div>
        }
      >
        <div className="text-[13px] font-semibold text-ink-2">ROAS before</div>
        <div className="t-score mt-1 text-[38px] md:text-[44px]">{F.x(cmp.account.before.roas)}</div>
        {r != null && (
          <div className={`t-big mt-1 flex items-center gap-1 text-[18px] ${r >= 1 ? 'text-teal' : 'text-stop-ink'}`}>
            <Icon name={r >= 1 ? 'up' : 'down'} className="size-4" />{signedPct(r)} since then
          </div>
        )}
      </ScoreBug>

      {(cmp.overlap || cmp.sameLength === false || cmp.sameLength === null) && (
        <p className="slant bg-sunken px-5 py-3 text-[14px] text-ink-2">
          {cmp.overlap
            ? 'This export also covers the older one’s dates (both look like “Maximum”), so every change here looks smaller than it really is. For a clean read, export the same length each time, such as Last 7 days.'
            : cmp.sameLength === false
              ? `The two exports cover different lengths of time (${dPrev} days then, ${dCur} days now). ROAS and rates compare fine; spend and revenue are shown per day.`
              : 'The exports have no Reporting starts / ends columns, so the dates are unknown. ROAS and rates compare fine; compare spend only if both exports cover the same number of days.'}
        </p>
      )}

      <WhyPanel cmp={cmp} />

      <section className="panel panel-pad">
        <SectionHead title="Verdict changes" sub={`Products judged differently than last time. Both uploads are judged against today’s target ROAS of ${F.x(model.ctx.target)}.`} />
        {up.length && down.length ? (
          <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
            <MoveList title="Moved up" list={up} />
            <MoveList title="Moved down" list={down} />
          </div>
        ) : up.length || down.length ? (
          <MoveList title={up.length ? 'Moved up' : 'Moved down'} list={up.length ? up : down} wide note={up.length ? 'No product moved down.' : 'No product moved up.'} />
        ) : <p className="text-ink-2">Every product kept its verdict.</p>}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <MoverTable title="Biggest gains" sub="Same verdict, ROAS up 10% or more. Sorted by the revenue the change made at today’s spend." list={cmp.risers} empty="No product improved by 10% or more." />
        <MoverTable title="Biggest drops" sub="Same verdict, ROAS down 10% or more. Sorted by the revenue the change cost at today’s spend." list={cmp.fallers} empty="No product dropped by 10% or more." />
      </div>

      {(cmp.added.length > 0 || cmp.gone.length > 0) && (
        <div className="grid gap-6 lg:grid-cols-2">
          <InOut title="New in this export" sub="Not in the older upload." list={cmp.added} side="after" />
          <InOut title="Not in this export" sub="Switched off, renamed, or outside these dates." list={cmp.gone} side="before" />
        </div>
      )}
    </div>
  );
}

/* Why the account ROAS moved: each lever's share, as a diverging bar (right helped, left hurt).
   The levers multiply exactly to the ROAS change, so nothing is left unexplained. */
function WhyPanel({ cmp }: { cmp: Comparison }) {
  const { before: a, after: b, shifts, why } = cmp.account;
  const r = roasRatio(a, b);
  const maxLog = Math.max(0.05, ...shifts.map((s) => Math.abs(Math.log(s.effect))), r ? Math.abs(Math.log(r)) : 0);
  const perDay = a.perDay != null && b.perDay != null && cmp.sameLength !== true;
  const figures: [string, string, string, boolean][] = [
    [perDay ? 'Spend per day' : 'Spend', F.money(perDay ? a.perDay : a.spend, { compact: true }), F.money(perDay ? b.perDay : b.spend, { compact: true }), (perDay ? b.perDay! >= a.perDay! : b.spend >= a.spend)],
    [perDay ? 'Revenue per day' : 'Revenue', F.money(perDay ? a.revenue / cmp.prev.range!.days : a.revenue, { compact: true }), F.money(perDay ? b.revenue / cmp.cur.range!.days : b.revenue, { compact: true }), b.revenue / Math.max(1, b.spend) >= a.revenue / Math.max(1, a.spend)],
    [perDay ? 'Orders per day' : 'Orders', perDay ? (a.purchases / cmp.prev.range!.days).toFixed(1) : F.num(a.purchases), perDay ? (b.purchases / cmp.cur.range!.days).toFixed(1) : F.num(b.purchases), true],
  ];
  return (
    <section className="panel panel-pad">
      <SectionHead title="Why ROAS moved" sub={why} />
      {shifts.length > 0 ? (
        <div className="flex flex-col">
          {shifts.map((s) => <ShiftRow key={s.m} s={s} maxLog={maxLog} />)}
          {r != null && (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-t border-line-strong pt-3 sm:grid-cols-[210px_minmax(0,1fr)_96px]">
              <div className="font-semibold">ROAS <span className="t-num font-normal text-ink-2">{F.x(a.roas)} → {F.x(b.roas)}</span></div>
              <Diverge effect={r} maxLog={maxLog} />
              <div className={`t-big text-right text-[17px] ${r >= 1 ? 'text-teal' : 'text-stop-ink'}`}>{signedPct(r)}</div>
            </div>
          )}
          <p className="mt-3 text-[13px] text-ink-3">Each bar is how much that one change moved ROAS on its own. Right of the line helped, left of it hurt. Together they add up to the ROAS change.</p>
        </div>
      ) : <p className="text-ink-2">One of the uploads has no orders, so the levers can’t be split.</p>}
      <dl className="mt-5 grid grid-cols-3 gap-4 border-t border-line pt-4">
        {figures.map(([k, x, y]) => (
          <div key={k}>
            <dt className="text-[12.5px] font-semibold text-ink-2">{k}</dt>
            <dd className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <span className="t-num text-[14px] text-ink-3">{x} →</span>
              <span className="t-score text-[24px] md:text-[28px]">{y}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ShiftRow({ s, maxLog }: { s: LeverShift; maxLog: number }) {
  const good = s.effect >= 1;
  const moved = s.to > s.from;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-t border-line py-3 first:border-t-0 first:pt-0 sm:grid-cols-[210px_minmax(0,1fr)_96px]">
      <div>
        <div className="font-semibold">{SHIFT_NAME[s.m][0].toUpperCase() + SHIFT_NAME[s.m].slice(1)}</div>
        <div className="t-num text-[13px] text-ink-2">
          {shiftVal(s.m, s.from)} → {shiftVal(s.m, s.to)}
          <span className="text-ink-3"> ({moved ? 'up' : 'down'} {Math.round(Math.abs(s.to / s.from - 1) * 100)}%{SHIFT_LOW_GOOD[s.m] ? ', lower is better' : ''})</span>
        </div>
      </div>
      <Diverge effect={s.effect} maxLog={maxLog} />
      <div className={`t-big text-right text-[17px] ${Math.abs(s.effect - 1) < 0.01 ? 'text-ink-3' : good ? 'text-teal' : 'text-stop-ink'}`}>{signedPct(s.effect)}</div>
    </div>
  );
}

function Diverge({ effect, maxLog }: { effect: number; maxLog: number }) {
  const w = Math.min(1, Math.abs(Math.log(effect)) / maxLog) * 50;
  const good = effect >= 1;
  return (
    <div className="relative col-span-2 h-3 rounded-full bg-sunken sm:col-span-1" aria-hidden="true">
      <span className="absolute top-[-3px] bottom-[-3px] left-1/2 w-px bg-line-strong" />
      <span className={`absolute inset-y-0 transition-[width] duration-500 ${good ? 'left-1/2 rounded-r-full bg-teal' : 'right-1/2 rounded-l-full bg-stop'}`} style={{ width: `${Math.max(w, 0.6)}%`, transitionTimingFunction: 'var(--wipe)' }} />
    </div>
  );
}

function MoveList({ title, list, wide = false, note }: { title: string; list: ProductChange[]; wide?: boolean; note?: string }) {
  return (
    <div>
      <h3 className="t-head mb-2 text-[17px]">
        {title} <span className="t-num text-[14px] font-normal not-italic text-ink-3">{list.length}</span>
        {note && <span className="ml-3 text-[13px] font-normal not-italic text-ink-3">{note}</span>}
      </h3>
      {list.length > 0 && (
        <ul className={wide ? 'grid gap-x-10 lg:grid-cols-2 [&>li:nth-child(2)]:lg:border-t-0' : 'flex flex-col'}>
          {list.map((c) => {
            const a = c.before!, b = c.after!;
            return (
              <li key={c.key} className="border-t border-line first:border-t-0">
                <Link href={productHref(c.key)} transitionTypes={['to-report']} className="-mx-2 grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 rounded-md px-2 py-2.5 no-underline transition-colors hover:bg-raised">
                  <span className="mt-0.5 flex items-center gap-1" aria-label={`${VERDICTS[a.verdict!].label} to ${VERDICTS[b.verdict!].label}`}>
                    <VerdictLetter v={a.verdict!} />
                    <Icon name="arrow-right" className="size-3.5 text-ink-3" />
                    <VerdictLetter v={b.verdict!} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[14.5px] font-semibold">{c.product}</span>
                    <span className="block text-[13px] text-ink-2">
                      <span className={V_TEXT[a.verdict!]}>{VERDICTS[a.verdict!].label}</span> to <span className={V_TEXT[b.verdict!]}>{VERDICTS[b.verdict!].label}</span>. {c.why}
                    </span>
                  </span>
                  <span className="t-num text-right text-[13.5px] whitespace-nowrap">
                    <span className="text-ink-3">{F.x(a.roas)} →</span> <b>{F.x(b.roas)}</b>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function MoverTable({ title, sub, list, empty }: { title: string; sub: string; list: ProductChange[]; empty: string }) {
  return (
    <section className="panel">
      <div className="panel-pad pb-0"><SectionHead title={title} sub={sub} /></div>
      {list.length ? (
        <div className="scroll-x">
          <table className="tbl">
            <thead><tr><th className="l">Product and why</th><th>ROAS then</th><th>Now</th><th className="!pr-8">Revenue effect</th></tr></thead>
            <tbody>
              {list.slice(0, 8).map((c) => {
                const r = roasRatio(c.before, c.after);
                return (
                  <tr key={c.key}>
                    <td className="l !whitespace-normal" style={{ fontStretch: '100%' }}>
                      <Link href={productHref(c.key)} transitionTypes={['to-report']} className="link block max-w-[300px] truncate font-semibold">{c.product}</Link>
                      <span className="mt-0.5 block max-w-[300px] text-[12.5px] text-ink-2">{c.why.replace(/ROAS (rose|fell) \d+%, mostly because /, '').replace(/^./, (m) => m.toUpperCase())}</span>
                    </td>
                    <td className="text-ink-2">{F.x(c.before!.roas)}</td>
                    <td><b className={r != null && r >= 1 ? 'text-teal' : 'text-stop-ink'}>{F.x(c.after!.roas)}</b></td>
                    <td className={`!pr-8 ${c.money >= 0 ? 'text-scale-ink' : 'text-stop-ink'}`}>{c.money >= 0 ? '+' : '−'}{F.money(Math.abs(c.money), { compact: true })}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="panel-pad text-ink-3">{empty}</p>}
    </section>
  );
}

function InOut({ title, sub, list, side }: { title: string; sub: string; list: ProductChange[]; side: 'before' | 'after' }) {
  return (
    <section className="panel panel-pad">
      <SectionHead title={title} sub={sub} />
      {list.length ? (
        <ul className="flex flex-col text-[14px]">
          {list.slice(0, 10).map((c) => {
            const x = c[side]!;
            const body = (
              <>
                <VerdictLetter v={x.verdict!} />
                <span className="min-w-0 flex-1 truncate font-semibold">{c.product}</span>
                <span className="t-num text-ink-2">{F.money(x.spend, { compact: true })}</span>
                <span className="t-num w-14 text-right"><b>{F.x(x.roas)}</b></span>
              </>
            );
            return (
              <li key={c.key} className="border-t border-line first:border-t-0">
                {side === 'after'
                  ? <Link href={productHref(c.key)} transitionTypes={['to-report']} className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2 no-underline hover:bg-raised">{body}</Link>
                  : <div className="flex items-center gap-3 py-2">{body}</div>}
              </li>
            );
          })}
          {list.length > 10 && <li className="pt-2 text-[13px] text-ink-3">and {list.length - 10} more</li>}
        </ul>
      ) : <p className="text-[14px] text-ink-3">None.</p>}
    </section>
  );
}

function NoComparison({ saved }: { saved: number }) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="t-display text-[32px] sm:text-[40px]">What changed</h1>
      <section className="panel panel-pad max-w-[78ch]">
        <SectionHead title="Nothing to compare with yet" />
        <p className="text-[15px]">
          {saved
            ? 'The other saved uploads could not be read with the current column choices. Open one from Data & settings to check it.'
            : 'This is the first upload saved on this computer. Next time, upload a newer export and this page shows what changed: which products moved up or down, and which lever (CPM, CTR, conversion or order value) caused it.'}
        </p>
        <ul className="mt-3 list-disc pl-5 text-[14px] text-ink-2 marker:text-ink-3">
          <li>Export the same length each time, such as Last 7 days every Monday. Then spend and revenue compare directly.</li>
          <li>Keep the Reporting starts and Reporting ends columns in the export so the dates are known.</li>
          <li>Uploads stay in this browser only. Manage them in <Link href="/data" className="link">Data & settings</Link>.</li>
        </ul>
      </section>
    </div>
  );
}
