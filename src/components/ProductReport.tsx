'use client';
import { useMemo, useRef, ViewTransition } from 'react';
import { SHORT_BAD, aggregate, ratio, statusOf } from '@/lib/engine/analysis';
import { METRICS, fmt as F, isNum, leverName } from '@/lib/engine/format';
import type { Ctx, FunnelEntry, Issue, Product, WhatIf } from '@/lib/engine/types';
import { planText, rangeText, researchLinks } from '@/lib/plan';
import { useEngine } from '@/lib/store';
import { LineChart, RoasRuler } from './charts';
import { ScoreBug } from './ScoreBug';
import { signedPct } from './Changes';
import { DownloadMenu } from './DownloadMenu';
import { Flag, Icon, SectionHead, V_TEXT, VERDICTS, VerdictIcon, VerdictPill, flagCell } from './ui';
import Link from 'next/link';

export function ProductReport({ p, ctx }: { p: Product; ctx: Ctx }) {
  const { settings, notify, state } = useEngine();
  const d = p.diag;
  const cmp = state?.comparison ?? null;
  const since = cmp?.both.find((c) => c.key === p.key) ?? null;
  const isNew = !since && !!cmp?.added.some((c) => c.key === p.key);
  const winner = d.verdict === 'scale' || d.verdict === 'relaunch';
  const list = winner ? d.upside : d.whatIf;
  const all = winner ? d.upsideAll : d.whatIfAll;
  const ghosts = [
    ...(list[0] ? [{ roas: list[0].roas, label: `Fix ${leverName[list[0].lever]}` }] : []),
    ...(all && list.length > 1 ? [{ roas: all, label: 'Fix all' }] : []),
  ];

  const copy = async () => {
    const text = planText(p, ctx, settings.country);
    try { await navigator.clipboard.writeText(text); notify('Action plan copied'); }
    catch { notify('Copy is blocked here. Select the text on the page instead.'); }
  };

  const article = useRef<HTMLElement>(null);
  const range = rangeText(state?.model?.range);
  const exportMeta = {
    file: ['ADS-Monitor', p.sku, p.product].filter(Boolean).join('-').replace(/[^\w-]+/g, '-').replace(/-+/g, '-').slice(0, 80),
    title: `${p.product} · ADS Monitor product report`,
    note: ['Product report', range && `Data ${range}`, `Saved ${F.date(new Date())}`].filter(Boolean).join(' · '),
  };

  const meta: [string, string][] = [];
  if (p.sku) meta.push(['SKU', p.sku]);
  if (p.buyers.length) meta.push(['Buyer', p.buyers.join(', ')]);
  if (p.start) meta.push(['Started', F.date(p.start)]);
  if (p.active != null) meta.push(['Status', p.active ? 'Running' : 'Switched off']);
  if (p.units > 1) meta.push(['Campaigns or ads', String(p.units)]);

  return (
    <ViewTransition key={p.key} enter="report-in" exit="report-out" default="none">
    <article ref={article} className="flex min-w-0 flex-col gap-7">
      <header className="flex flex-wrap items-start justify-between gap-5">
        <div className="min-w-0 max-w-[76ch]">
          <h1 className="t-display text-[32px] sm:text-[40px]">{p.product}</h1>
          {meta.length > 0 && (
            <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-[13.5px]">
              {meta.map(([k, v]) => <div key={k} className="flex gap-1.5"><dt className="text-ink-3">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
            </dl>
          )}
        </div>
        <div className="flex flex-wrap gap-2" data-export="skip">
          <DownloadMenu target={article} meta={exportMeta} />
          <button className="btn" onClick={copy}><Icon name="copy" />Copy action plan</button>
        </div>
      </header>

      <ScoreBug
        ctx={ctx} roas={p.roas} roasLabel="ROAS"
        lead={
          <div className="flex flex-wrap gap-x-10 gap-y-3">
            <div>
              <div className="text-[13px] font-semibold text-ink-2">Spent</div>
              <div className="t-score mt-1 text-[38px] md:text-[44px]">{F.money(p.spend, { compact: true })}</div>
            </div>
            <div>
              <div className="text-[13px] font-semibold text-ink-2">Returned</div>
              <div className="t-score mt-1 text-[38px] text-teal md:text-[44px]">{F.money(p.revenue, { compact: true })}</div>
            </div>
            <p className="w-full text-[13px] text-ink-2">
              {F.num(p.purchases)} orders{isNum(p.clicks) ? ` from ${F.num(p.clicks)} link clicks` : ''}, {F.num(p.impressions)} impressions.
            </p>
          </div>
        }
      >
        <div className="text-[13px] font-semibold text-ink-2">Verdict</div>
        <div className={`t-score mt-1 flex items-center gap-2 text-[34px] md:text-[40px] ${V_TEXT[d.verdict]}`}>
          <VerdictIcon v={d.verdict} className="size-7" />{VERDICTS[d.verdict].label}
        </div>
        <div className="mt-1 text-[13px] text-ink-2">{d.headline}</div>
      </ScoreBug>

      <section className="panel panel-pad">
        <p className="max-w-[80ch] text-[16px]">{d.reason}</p>
        {d.notes.length > 0 && <ul className="mt-2 list-disc pl-5 text-[14px] text-ink-2 marker:text-ink-3">{d.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        {since && since.before && since.after && (
          <p className="mt-3 text-[14px] text-ink-2">
            <b className="text-ink">Since the last upload:</b> ROAS {F.x(since.before.roas)} to {F.x(since.after.roas)}
            {isNum(since.before.roas) && isNum(since.after.roas) && since.before.roas > 0 && <> ({signedPct(since.after.roas / since.before.roas)})</>}
            {since.before.verdict !== since.after.verdict && <>, {VERDICTS[since.before.verdict!].label} to {VERDICTS[since.after.verdict!].label}</>}.{' '}
            {since.why.replace(/ROAS (rose|fell) \d+%, mostly because /, 'Mainly because ')}{' '}
            <Link href="/changes" transitionTypes={['nav']} className="link">All changes</Link>
          </p>
        )}
        {isNew && <p className="mt-3 text-[14px] text-ink-2"><b className="text-ink">New since the last upload.</b></p>}
        <div className="mt-4"><RoasRuler p={p} ctx={ctx} ghosts={ghosts} /></div>
        <dl className="mt-1 grid grid-cols-2 gap-y-4 border-t border-line pt-4 sm:grid-cols-4">
          {[
            ['Cost per order', F.money(p.cpp), `Your usual ${F.money(ctx.B.cpp)}`],
            ['Order value', F.money(p.aov), `Your usual ${F.money(ctx.B.aov)}`],
            ['CPM', F.money(p.cpm), `Your usual ${F.money(ctx.B.cpm)}`],
            ['Conversion', F.pct(p.cvr), `Your usual ${F.pct(ctx.B.cvr)}`],
          ].map(([k, v, s]) => (
            <div key={k}>
              <dt className="text-[13px] text-ink-2">{k}</dt>
              <dd className="t-big text-[22px]">{v}</dd>
              <dd className="text-[12.5px] text-ink-3">{s}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <LabReport p={p} ctx={ctx} />
        <WhatIfPanel p={p} ctx={ctx} list={list} all={all} winner={winner} />
      </div>

      {winner && <WinnerPlan p={p} ctx={ctx} />}
      {d.verdict === 'test' && <NeedData ctx={ctx} />}
      <Prescription p={p} winner={winner} />
      <Trend p={p} ctx={ctx} />
      <Units p={p} ctx={ctx} />
      <Research p={p} country={settings.country} />
    </article>
    </ViewTransition>
  );
}

/* ---------- lab report: result vs reference with a flag ---------- */
function LabReport({ p, ctx }: { p: Product; ctx: Ctx }) {
  const rows = p.diag.funnel;
  const missing = [!ctx.has.hook && 'Hook rate', !ctx.has.hold && 'Hold rate', !ctx.has.clicks && 'Link clicks or CTR'].filter(Boolean);
  return (
    <section className="panel panel-pad">
      <SectionHead title="Funnel check" sub="Each step against your typical product (the line) and your winners (the teal diamond)." />
      <div role="table" aria-label="Funnel check" className="text-[14px]">
        <div role="row" className="hidden grid-cols-[minmax(0,1.3fr)_90px_minmax(0,1.6fr)_110px] gap-4 border-b border-line-strong pb-2 text-[12.5px] font-semibold text-ink-2 sm:grid">
          <span role="columnheader">Step</span><span role="columnheader" className="text-right">Result</span><span role="columnheader">Against your usual</span><span role="columnheader">Flag</span>
        </div>
        {rows.map((f) => <LabRow key={f.m} f={f} />)}
      </div>
      {missing.length > 0 && <p className="mt-3 text-[13px] text-ink-3">Not in your export: {missing.join(', ')}.</p>}
    </section>
  );
}

function LabRow({ f }: { f: FunnelEntry }) {
  const meta = METRICS[f.m];
  const max = Math.max(f.v, f.b ?? 0, f.w ?? 0) * 1.15 || 1;
  const pos = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  const BAR = { strong: 'bg-scale', ok: 'bg-line-strong', weak: 'bg-fix', critical: 'bg-stop', na: 'bg-line' } as const;
  return (
    <div role="row" className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-line py-3 last:border-0 sm:grid-cols-[minmax(0,1.3fr)_90px_minmax(0,1.6fr)_110px]">
      <div role="cell">
        <div className="font-semibold">{meta.label}</div>
        <div className="text-[12.5px] text-ink-3">{meta.long}{meta.better === 'low' ? '. Lower is better.' : ''}</div>
      </div>
      <div role="cell" className="t-big text-right text-[17px]">{F.metric(f.m, f.v)}</div>
      <div role="cell" className="col-span-2 sm:col-span-1">
        <div className="relative h-5" title={`This product ${F.metric(f.m, f.v)}, your usual ${F.metric(f.m, f.b)}, your winners ${F.metric(f.m, f.w)}`}>
          <div className="absolute top-1/2 h-[9px] -translate-y-1/2 rounded-full bg-sunken" style={{ width: '100%' }} />
          <div className={`absolute top-1/2 h-[9px] -translate-y-1/2 rounded-full ${BAR[f.status]}`} style={{ width: pos(f.v) }} />
          {isNum(f.b) && <span className="absolute top-0 h-5 w-[2px] -translate-x-1/2 rounded bg-ink-2" style={{ left: pos(f.b) }} />}
          {isNum(f.w) && <span className="absolute top-1/2 size-[10px] -translate-x-1/2 -translate-y-1/2 rotate-45 border-[1.5px] border-surface bg-teal" style={{ left: pos(f.w) }} />}
        </div>
        <div className="t-num mt-1 flex justify-between text-[12px] text-ink-3">
          <span>Usual {F.metric(f.m, f.b)}</span><span>Winners {F.metric(f.m, f.w)}</span>
        </div>
      </div>
      <div role="cell" className="col-span-2 flex items-center gap-3 sm:col-span-1 sm:flex-col sm:items-start sm:gap-0">
        <Flag s={f.status} />
        {f.pctile != null && <span className="text-[12px] text-ink-3">beats {Math.round(f.pctile * 100)}% of products</span>}
      </div>
    </div>
  );
}

/* ---------- what-if ---------- */
function WhatIfPanel({ p, ctx, list, all, winner }: { p: Product; ctx: Ctx; list: WhatIf[]; all: number | null; winner: boolean }) {
  const rows = [
    ...list.map((w) => ({ label: `${METRICS[w.lever].label} from ${F.metric(w.lever, w.from)} to ${F.metric(w.lever, w.to)}`, roas: w.roas, mult: w.mult })),
    ...(all ? [{ label: 'All of the above together', roas: all, mult: p.roas ? all / p.roas : null }] : []),
  ];
  const max = Math.max(p.roas ?? 0, ctx.target, ...rows.map((r) => r.roas)) * 1.08;
  const pos = (v: number) => `${Math.min(100, (Math.max(v, 0) / max) * 100)}%`;
  return (
    <section className="panel panel-pad">
      <SectionHead
        title={winner ? 'Even more upside' : 'What fixing each lever is worth'}
        sub={winner ? 'If its weaker levers matched your usual or your best products.' : 'ROAS if one lever reached your typical level, everything else unchanged.'}
      />
      {rows.length === 0 ? (
        <p className="text-[14px] text-ink-2">{winner ? 'Every money lever is already at or above your best products. Spend your energy on scaling it.' : 'Every money lever is at or above your usual level. The gap is spread thin; try a new creative angle or offer.'}</p>
      ) : (
        <ul className="flex flex-col gap-4">
          <li>
            <div className="flex justify-between text-[13.5px]"><span className="text-ink-2">Today</span><span className="t-big">{F.x(p.roas)}</span></div>
            <Bar pos={pos(p.roas ?? 0)} be={pos(ctx.be)} tg={pos(ctx.target)} tone="now" />
          </li>
          {rows.map((r) => (
            <li key={r.label}>
              <div className="flex justify-between gap-3 text-[13.5px]">
                <span>{r.label}</span>
                <span className="shrink-0 text-right"><b className="t-big text-teal">{F.x(r.roas)}</b> <span className="text-[12px] font-semibold text-scale-ink">{F.mult(r.mult)}</span></span>
              </div>
              <Bar pos={pos(r.roas)} be={pos(ctx.be)} tg={pos(ctx.target)} tone="alt" />
            </li>
          ))}
        </ul>
      )}
      <p className="slant mt-5 bg-sunken px-3 py-2 text-[13px] text-ink-2">
        ROAS = CTR × conversion rate × order value × 1000 ÷ CPM. Each lever multiplies ROAS directly, so these numbers are exact, not guesses.
      </p>
    </section>
  );
}

function Bar({ pos, be, tg, tone }: { pos: string; be: string; tg: string; tone: 'now' | 'alt' }) {
  return (
    <div className="relative mt-1.5 h-3">
      <div className="absolute inset-0 rounded-full bg-sunken" />
      <div className={`absolute inset-y-0 left-0 rounded-full ${tone === 'now' ? 'bg-ink-3' : 'bg-teal'}`} style={{ width: pos }} />
      <span className="absolute -top-1 -bottom-1 w-[2px] bg-stop" style={{ left: be }} title="Break-even" />
      <span className="absolute -top-1.5 -bottom-1.5 w-[3px] bg-yellow" style={{ left: tg }} title="Target" />
    </div>
  );
}

/* ---------- winners ---------- */
function WinnerPlan({ p, ctx }: { p: Product; ctx: Ctx }) {
  const d = p.diag, sc = d.scale!, hr = sc.headroom;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="panel panel-pad">
        <SectionHead title="Why it worked" sub="What it did better than your typical product. Carry these into new launches." />
        {d.strengths.length ? (
          <ul className="flex flex-col">
            {d.strengths.map((s) => (
              <li key={s.m} className="flex gap-3 border-t border-line py-3 first:border-0 first:pt-0">
                <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-scale" />
                <span>{s.text}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-ink-2">No single step stands out. It is balanced across the whole funnel.</p>}
      </section>
      <section className="panel panel-pad">
        <SectionHead title="How to sell more" sub={sc.underScaled ? 'It was under-funded. Budget was the limit, not the product.' : 'Scale step by step and protect ROAS.'} />
        {hr && (
          <>
            <dl className="slant grid grid-cols-3 gap-3 bg-scale-bg p-4">
              <div><dt className="text-[12.5px] text-scale-ink">Could have spent</dt><dd className="t-big text-[22px]">{F.money(hr.spend, { compact: true })}</dd><dd className="text-[12px] text-ink-2">{hr.mult.toFixed(1)}× today{hr.capped ? ', capped' : ''}</dd></div>
              <div><dt className="text-[12.5px] text-scale-ink">ROAS at that spend</dt><dd className="t-big text-[22px]">{F.x(hr.roas)}</dd><dd className="text-[12px] text-ink-2">target {F.x(ctx.target)}</dd></div>
              <div><dt className="text-[12.5px] text-scale-ink">Extra revenue</dt><dd className="t-big text-[22px]">+{F.money(hr.extraRev, { compact: true })}</dd><dd className="text-[12px] text-ink-2">{isNum(hr.extraOrders) ? `about ${F.num(hr.extraOrders)} more orders` : ''}</dd></div>
            </dl>
            <p className="mt-2 text-[12.5px] text-ink-3">Estimate. It assumes ROAS drops about {Math.round(hr.dropPerDoubling * 100)}% each time the budget doubles{hr.capped ? ', capped at 10× today’s spend' : ''}. You can change this in Data & settings.</p>
          </>
        )}
        <ol className="mt-4 flex list-decimal flex-col gap-2 pl-5 marker:font-semibold marker:text-ink-3">
          {sc.actions.map((a) => <li key={a}>{a}</li>)}
        </ol>
      </section>
    </div>
  );
}

function NeedData({ ctx }: { ctx: Ctx }) {
  const need = Math.max(ctx.minSpend, isNum(ctx.B.cpp) ? ctx.B.cpp * 3 : 0);
  return (
    <section className="panel panel-pad">
      <SectionHead title="Not enough data yet" />
      <ul className="flex list-disc flex-col gap-2 pl-5">
        <li>Spend at least {F.money(need)} (about 3× your usual cost per order) before deciding.</li>
        {isNum(ctx.B.ctr) && isNum(ctx.B.cpm) && <li>Early warning: after 3,000 impressions, if CTR stays under {F.pct(ctx.B.ctr * 0.65)} or CPM over {F.money(ctx.B.cpm * 1.5)}, change the creative before spending more.</li>}
        {isNum(ctx.B.cpp) && <li>If it reaches {F.money(ctx.B.cpp * 2)} with zero orders, stop it.</li>}
      </ul>
    </section>
  );
}

/* ---------- prescription ---------- */
function Prescription({ p, winner }: { p: Product; winner: boolean }) {
  const issues = p.diag.issues;
  if (!issues.length) {
    if (winner) return null;
    return (
      <section className="panel panel-pad">
        <SectionHead title="What's wrong" />
        <p className="text-ink-2">No single step is clearly weak against your account. The gap is spread thin, so test a new creative angle or offer and compare.</p>
      </section>
    );
  }
  return (
    <section>
      <SectionHead title={winner ? 'Weak spots worth fixing' : 'What to fix, in order'} sub="Ordered by how much ROAS each fix is worth. Start with the first." />
      <ol className="flex flex-col gap-4">
        {issues.map((it, i) => <IssueItem key={it.lever + i} it={it} n={i + 1} />)}
      </ol>
    </section>
  );
}

function IssueItem({ it, n }: { it: Issue; n: number }) {
  const tone = it.minor ? { border: 'border-line', badge: 'bg-test-bg text-test-ink' } : it.severity === 'critical'
    ? { border: 'border-stop/45', badge: 'bg-stop text-stop-on' } : { border: 'border-fix/45', badge: 'bg-fix text-fix-on' };
  return (
    <li className={`panel ${tone.border}`}>
      <div className="flex flex-wrap items-start gap-4 px-5 pt-5 sm:flex-nowrap">
        <span className={`t-score grid size-9 shrink-0 place-items-center rounded-md text-[20px] ${tone.badge}`} aria-label={`Fix ${n}`}>{n}</span>
        <div className="min-w-0 flex-1 basis-[calc(100%-3.25rem)] sm:basis-auto">
          <h3 className="t-head text-[18px]">{it.title}</h3>
          <p className="mt-1 max-w-[80ch] text-ink-2">{it.detail}</p>
        </div>
        {it.impact ? (
          <div className="ml-13 shrink-0 rounded-md bg-scale-bg px-3 py-2 text-right sm:ml-0">
            <div className="text-[12px] text-scale-ink">Fixing this alone</div>
            <div className="t-big text-[21px] text-teal">ROAS {F.x(it.impact.roas)}</div>
            <div className="text-[12px] text-ink-2">{F.mult(it.impact.mult)}</div>
          </div>
        ) : it.rootOf ? (
          <div className="ml-13 shrink-0 rounded-md bg-raised px-3 py-2 sm:ml-0">
            <div className="text-[12px] text-ink-2">Cause of</div>
            <div className="font-semibold">{SHORT_BAD[it.rootOf]}</div>
          </div>
        ) : null}
      </div>
      <div className="grid gap-6 px-5 pt-4 pb-5 sm:pl-[73px] lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div>
          <h4 className="text-[14px] font-bold">Do this</h4>
          <ol className="mt-2 flex list-decimal flex-col gap-1.5 pl-5 marker:font-semibold marker:text-teal">{it.actions.map((a) => <li key={a}>{a}</li>)}</ol>
        </div>
        <div>
          <h4 className="text-[14px] font-bold text-ink-2">Why it usually happens</h4>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[14px] text-ink-2 marker:text-ink-3">{it.causes.map((c) => <li key={c}>{c}</li>)}</ul>
        </div>
      </div>
    </li>
  );
}

/* ---------- trend ---------- */
function Trend({ p, ctx }: { p: Product; ctx: Ctx }) {
  const daily = p.diag.daily;
  if (daily.length < 3) return null;
  const axisMoney = (v: number) => F.shortMoney(v);
  return (
    <section className="panel panel-pad">
      <SectionHead title="Day by day" sub="Falling CTR with rising CPM over time means the creative is tiring." />
      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
        <div><h3 className="mb-2 text-[14px] font-semibold">ROAS</h3><LineChart points={daily.map((x) => ({ x: x.date, y: x.roas }))} label="ROAS" format={F.x} axis={(v) => String(+v.toFixed(1))} refs={[{ y: ctx.target, label: 'Target', color: 'var(--scale)' }, { y: ctx.be, label: 'Break-even', color: 'var(--stop)' }]} /></div>
        <div><h3 className="mb-2 text-[14px] font-semibold">Spend</h3><LineChart points={daily.map((x) => ({ x: x.date, y: x.spend }))} label="Spend" format={(v) => F.money(v)} axis={axisMoney} /></div>
        <div><h3 className="mb-2 text-[14px] font-semibold">CTR (link)</h3><LineChart points={daily.map((x) => ({ x: x.date, y: x.ctr }))} label="CTR" format={(v) => F.pct(v)} axis={(v) => `${+(v * 100).toFixed(2)}%`} /></div>
        <div><h3 className="mb-2 text-[14px] font-semibold">CPM</h3><LineChart points={daily.map((x) => ({ x: x.date, y: x.cpm }))} label="CPM" format={(v) => F.money(v)} axis={axisMoney} /></div>
      </div>
    </section>
  );
}

/* ---------- campaigns / ads inside the product ---------- */
function Units({ p, ctx }: { p: Product; ctx: Ctx }) {
  const units = useMemo(() => {
    const g = new Map<string, typeof p.rows>();
    p.rows.forEach((r) => { if (!g.has(r.label)) g.set(r.label, []); g.get(r.label)!.push(r); });
    return [...g.entries()].map(([name, rows]) => ({ name, ...aggregate(rows) })).sort((a, b) => b.spend - a.spend);
  }, [p]);
  if (units.length < 2) return null;
  const sig = units.filter((u) => u.spend >= p.spend * 0.1 && u.purchases > 0);
  const best = [...sig].sort((a, b) => (b.roas ?? 0) - (a.roas ?? 0))[0];
  const worst = [...sig].sort((a, b) => (a.roas ?? 0) - (b.roas ?? 0))[0];
  const cls = (m: 'cpm' | 'hook' | 'hold' | 'ctr' | 'cvr', v: number | null) => flagCell(statusOf(ratio(m, v, ctx.B[m])));
  return (
    <section className="panel">
      <div className="panel-pad pb-2">
        <SectionHead title="Campaigns and ads inside this product" />
        {best && worst && best !== worst && (
          <p className="slant max-w-[80ch] bg-relaunch-bg px-4 py-3 text-[14px] text-relaunch-ink">
            <b>{best.name}</b> returned ROAS {F.x(best.roas)}, while <b>{worst.name}</b> returned {F.x(worst.roas)}. Move budget to the first one and use its creative as the template for new ones.
          </p>
        )}
      </div>
      <div className="scroll-x">
        <table className="tbl">
          <thead><tr>
            <th className="l">Name</th><th>Spend</th><th>ROAS</th><th>Orders</th><th>CPM</th>
            {ctx.has.hook && <th>Hook</th>}{ctx.has.hold && <th>Hold</th>}<th>CTR</th><th>Conversion</th>
          </tr></thead>
          <tbody>
            {units.map((u) => (
              <tr key={u.name} className={u === best ? '[&>td]:bg-scale-bg/60' : ''}>
                <td className="l" style={{ fontStretch: '100%' }}>{u.name}{u === best && <span className="ml-2 text-[12px] font-semibold text-scale-ink">best</span>}</td>
                <td>{F.money(u.spend, { compact: true })}</td>
                <td className="font-semibold">{F.x(u.roas)}</td>
                <td>{F.num(u.purchases)}</td>
                <td className={cls('cpm', u.cpm)}>{F.money(u.cpm)}</td>
                {ctx.has.hook && <td className={cls('hook', u.hook)}>{F.pct(u.hook)}</td>}
                {ctx.has.hold && <td className={cls('hold', u.hold)}>{F.pct(u.hold)}</td>}
                <td className={cls('ctr', u.ctr)}>{F.pct(u.ctr)}</td>
                <td className={cls('cvr', u.cvr)}>{F.pct(u.cvr)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ---------- research ---------- */
function Research({ p, country }: { p: Product; country: string }) {
  return (
    <section data-export="skip">
      <SectionHead title="Research it on the internet" sub="Free public pages, opened in a new tab with the product name already searched." />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {researchLinks(p, country).map((l) => (
          <li key={l.t}>
            <a href={l.u} target="_blank" rel="noopener noreferrer" className="panel group flex h-full flex-col gap-1 px-4 py-3.5 no-underline transition-colors hover:border-ink">
              <span className="flex items-center gap-1.5 font-semibold">
                {l.t}
                <svg viewBox="0 0 16 16" className="size-3.5 text-ink-3 group-hover:text-ink" aria-label="opens in a new tab"><path d="M6 3.5H3.5v9h9V10M9 3h4v4M13 3 7.5 8.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
              <span className="text-[13.5px] text-ink-2">{l.d}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
