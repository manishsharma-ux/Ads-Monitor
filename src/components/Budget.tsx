'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { planBudget, type BudgetPlan } from '@/lib/engine/budget';
import { fmt as F, getCurrency } from '@/lib/engine/format';
import type { Model } from '@/lib/engine/types';
import { copyText, rangeText } from '@/lib/plan';
import { useEngine } from '@/lib/store';
import { productHref } from './Overview';
import { Icon, SectionHead, VerdictLetter, VerdictPill } from './ui';

const RAISES = [1.5, 2, 3] as const;
const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v == null ? d : (JSON.parse(v) as T); } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked: keep in memory */ } };

export function Budget({ model }: { model: Model }) {
  const { notify } = useEngine();
  const [extra, setExtra] = useState<number>(() => read('adsmon.budget.extra', 0));
  const [moveStop, setMoveStop] = useState<boolean>(() => read('adsmon.budget.moveStop', true));
  const [fundTests, setFundTests] = useState<boolean>(() => read('adsmon.budget.fundTests', false));
  const [maxRaise, setMaxRaise] = useState<number>(() => read('adsmon.budget.maxRaise', 2));
  const plan = useMemo(() => planBudget(model, { extra, moveStop, fundTests, maxRaise }), [model, extra, moveStop, fundTests, maxRaise]);
  const days = plan.days;
  const per = (v: number) => (days ? `${F.money(v / days, { compact: true })}/day` : '');
  const net = plan.gain - plan.lost;
  const cur = getCurrency();
  const chips = cur === '₹' ? [10000, 25000, 50000, 100000] : [500, 1000, 2500, 5000];

  const mz = (v: number) => (v < 0.5 ? `${cur}0` : F.money(v, { compact: true })); // no "₹0.00"
  const set = <T,>(k: string, fn: (v: T) => void) => (v: T) => { fn(v); write(k, v); };
  const copy = async () => notify((await copyText(budgetText(plan, model))) ? 'Budget plan copied' : 'Copy is blocked here. Select the text on the page instead.');

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h1 className="t-display text-[32px] sm:text-[42px]">Budget plan</h1>
        <p className="mt-3 max-w-[74ch] text-[16px] text-ink-2">
          Where the next rupee should go: into the winners that earn the most per extra rupee, until each would fall to your target ROAS of {F.x(model.ctx.target)}.
          {' '}{days ? <>Amounts cover the same {days} days as your export, {rangeText(model.range, false)}, with the daily budget beside them.</> : 'Amounts cover the same period as your export.'}
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <section className="panel panel-pad flex flex-col gap-5">
          <SectionHead title="Money to place" />
          <Check checked={moveStop} onChange={set('adsmon.budget.moveStop', setMoveStop)}
            label={<>Move the money from Stop products{plan.stop.length > 0 && <> <b className="t-num">{mz(plan.stop.reduce((s, p) => s + p.spend, 0))}</b></>}</>}
            help={plan.stop.length ? `${plan.stop.length} product${plan.stop.length === 1 ? '' : 's'} returned ${F.money(plan.stop.reduce((s, p) => s + p.revenue, 0), { compact: true })} on that spend.` : 'No product is marked Stop.'} />
          <div className="flex flex-col gap-2">
            <label htmlFor="extra" className="text-[14px] font-semibold">Extra budget to add</label>
            <div className="flex flex-wrap items-center gap-2">
              <input id="extra" className="field t-num max-w-[180px]" type="number" inputMode="numeric" min={0} step={1000}
                value={extra || ''} placeholder="0" onChange={(e) => set('adsmon.budget.extra', setExtra)(Math.max(0, +e.target.value || 0))} />
              {chips.map((c) => (
                <button key={c} className="btn h-[34px] px-3 text-[13px]" onClick={() => set('adsmon.budget.extra', setExtra)(extra + c)}>+{F.shortMoney(c)}</button>
              ))}
              {extra > 0 && <button className="btn btn-quiet h-[34px] px-2 text-[13px] text-ink-2" onClick={() => set('adsmon.budget.extra', setExtra)(0)}>Clear</button>}
            </div>
          </div>
          <Check checked={fundTests} onChange={set('adsmon.budget.fundTests', setFundTests)}
            label={<>First give Need-data products enough to be judged{plan.testNeed > 0 && <> <b className="t-num">{mz(plan.testNeed)}</b></>}</>}
            help={plan.tests.length ? `${plan.tests.length} product${plan.tests.length === 1 ? '' : 's'} need${plan.tests.length === 1 ? 's' : ''} to reach ${F.money(model.ctx.minSpend)} spend before the tool can judge ${plan.tests.length === 1 ? 'it' : 'them'}.` : 'Every product has enough spend to judge.'} />
          <label className="flex flex-col gap-1.5">
            <span className="text-[14px] font-semibold">Most a product can grow</span>
            <select className="field max-w-[260px]" value={maxRaise} onChange={(e) => set('adsmon.budget.maxRaise', setMaxRaise)(+e.target.value)}>
              {RAISES.map((r) => <option key={r} value={r}>{r}× its current budget</option>)}
            </select>
            <span className="text-[13px] text-ink-3">Raise budgets 20 to 30% every 2 to 3 days. Doubling within one period is already fast.</span>
          </label>
        </section>

        <section className="panel panel-pad flex flex-col">
          <SectionHead title="What it should bring" sub={`Estimated with your scaling assumption: ROAS falls about ${Math.round((1 - 2 ** -model.ctx.decay) * 100)}% each time a budget doubles.`} />
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
            <div>
              <dt className="text-[12.5px] font-semibold text-ink-2">To place</dt>
              <dd className="t-score mt-1 text-[30px] md:text-[36px]">{mz(plan.placed + plan.toTests)}</dd>
              {days && plan.placed + plan.toTests > 0 ? <dd className="t-num mt-0.5 text-[12.5px] text-ink-2">{per(plan.placed + plan.toTests)}</dd> : null}
            </div>
            <div>
              <dt className="text-[12.5px] font-semibold text-ink-2">Extra revenue</dt>
              <dd className="t-score mt-1 text-[30px] text-teal md:text-[36px]">+{mz(plan.gain)}</dd>
              {plan.placed > 0 && <dd className="t-num mt-0.5 text-[12.5px] text-ink-2">ROAS {F.x(plan.gain / plan.placed)} on the new money</dd>}
            </div>
            {moveStop && plan.stop.length > 0 && (
              <div>
                <dt className="text-[12.5px] font-semibold text-ink-2">Net after stopping</dt>
                <dd className={`t-score mt-1 text-[30px] md:text-[36px] ${net >= 0 ? 'text-teal' : 'text-stop-ink'}`}>{net >= 0 ? '+' : '−'}{F.money(Math.abs(net), { compact: true })}</dd>
                <dd className="t-num mt-0.5 text-[12.5px] text-ink-2">after losing {F.money(plan.lost, { compact: true })} from Stop</dd>
              </div>
            )}
          </dl>
          {plan.pot <= 0 && plan.lines.length > 0 && (
            <p className="mt-5 text-[14px] text-ink-2">Nothing to place yet. Add an extra budget{plan.stop.length ? ' or move the Stop products’ money' : ''} to see where it should go.</p>
          )}
          {plan.unplaced > 1 && (
            <p className="slant mt-5 bg-fix-bg px-4 py-3 text-[14px] text-fix-ink">
              {F.money(plan.unplaced, { compact: true })} could not be placed: every winner would fall under the target ROAS or past the {maxRaise}× limit. Keep it for testing new products, or allow a bigger raise.
            </p>
          )}
          {!plan.lines.length && (
            <p className="slant mt-5 bg-sunken px-4 py-3 text-[14px] text-ink-2">No running or switched-off winner is above the target ROAS yet, so there is nowhere safe to add budget. Fix the products on the <Link href="/products?v=fix" className="link">Fix list</Link> first.</p>
          )}
          <div className="mt-auto pt-5">
            <button className="btn" onClick={copy}><Icon name="copy" />Copy budget plan</button>
          </div>
        </section>
      </div>

      {plan.lines.length > 0 && (
        <section className="panel">
          <div className="panel-pad pb-0">
            <SectionHead title="Where it goes" sub="Winners that can take more, biggest raise first. The last column says what stopped a product growing further." />
          </div>
          <div className="scroll-x">
            <table className="tbl">
              <thead><tr>
                <th className="l">Product</th><th className="l">Verdict</th><th>Spend now</th><th>Plan</th><th>Change</th>
                {days ? <th>Daily budget</th> : null}
                <th>ROAS now</th><th>ROAS then</th><th>Extra revenue</th><th className="l">Limit</th>
              </tr></thead>
              <tbody>
                {plan.lines.map((l) => {
                  const add = l.plan - l.now;
                  return (
                    <tr key={l.p.key}>
                      <td className="l font-semibold" style={{ fontStretch: '100%' }}>
                        <Link href={productHref(l.p.key)} transitionTypes={['to-report']} className="link block max-w-[240px] truncate">{l.p.product}</Link>
                      </td>
                      <td className="l"><VerdictPill v={l.p.diag.verdict} size="sm" /></td>
                      <td className="text-ink-2">{F.money(l.now, { compact: true })}</td>
                      <td className="font-semibold">{F.money(l.plan, { compact: true })}</td>
                      <td className={add > 1 ? 'text-scale-ink' : 'text-ink-3'}>{add > 1 ? `+${F.money(add, { compact: true })} (+${Math.round((add / l.now) * 100)}%)` : 'No change'}</td>
                      {days ? <td><span className="text-ink-3">{F.money(l.now / days, { compact: true })} →</span> <b>{F.money(l.plan / days, { compact: true })}</b></td> : null}
                      <td>{F.x(l.roasNow)}</td>
                      <td className="font-semibold">{F.x(l.roasPlan)}</td>
                      <td className="font-semibold text-teal">{l.extraRev > 1 ? `+${F.money(l.extraRev, { compact: true })}` : '—'}</td>
                      <td className="l text-ink-2" style={{ fontStretch: '100%' }}>
                        {l.p.diag.verdict === 'relaunch' ? 'Switched off: turn it on first. ' : ''}
                        {l.limit === 'target' ? 'Reaches the target ROAS' : l.limit === 'raise' ? `Hit the ${maxRaise}× limit` : add > 1 ? 'Room left' : 'Next in line for more money'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <SideList title="Stop these" sub={moveStop ? 'Their money moves to the winners above.' : 'Still running on their own budget.'} empty="Nothing to stop."
          items={plan.stop.map((p) => ({ key: p.key, v: p.diag.verdict, name: p.product, a: F.money(p.spend, { compact: true }), b: `ROAS ${F.x(p.roas)}` }))} />
        <SideList title="Keep steady while you fix" sub="Same budget until the weak lever is fixed." empty="Nothing to fix."
          items={[...plan.hold].sort((x, y) => y.spend - x.spend).map((p) => ({ key: p.key, v: p.diag.verdict, name: p.product, a: F.money(p.spend, { compact: true }), b: `ROAS ${F.x(p.roas)}` }))} />
        <SideList title="Tests to fund" sub={fundTests ? 'Topped up first from the money above.' : 'Not funded. Tick the box to fund them first.'} empty="No test needs money."
          items={plan.tests.map((t) => ({ key: t.p.key, v: t.p.diag.verdict, name: t.p.product, a: `+${F.money(t.need, { compact: true })}`, b: `${F.money(t.p.spend, { compact: true })} so far` }))} />
      </div>
    </div>
  );
}

function Check({ checked, onChange, label, help }: { checked: boolean; onChange: (v: boolean) => void; label: React.ReactNode; help: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" className="mt-1 size-[18px] shrink-0 cursor-pointer accent-[var(--yellow)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="flex flex-col gap-0.5">
        <span className="text-[14px] font-semibold">{label}</span>
        <span className="text-[13px] text-ink-3">{help}</span>
      </span>
    </label>
  );
}

function SideList({ title, sub, items, empty }: { title: string; sub: string; empty: string; items: { key: string; v: Parameters<typeof VerdictLetter>[0]['v']; name: string; a: string; b: string }[] }) {
  return (
    <section className="panel panel-pad">
      <SectionHead title={title} sub={sub} />
      {items.length ? (
        <ul className="flex flex-col text-[14px]">
          {items.slice(0, 8).map((it) => (
            <li key={it.key} className="border-t border-line first:border-t-0">
              <Link href={productHref(it.key)} transitionTypes={['to-report']} className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2 no-underline hover:bg-raised">
                <VerdictLetter v={it.v} />
                <span className="min-w-0 flex-1 truncate font-semibold">{it.name}</span>
                <span className="t-num text-right">
                  <span className="block">{it.a}</span>
                  <span className="block text-[12px] text-ink-3">{it.b}</span>
                </span>
              </Link>
            </li>
          ))}
          {items.length > 8 && <li className="pt-2 text-[13px] text-ink-3">and {items.length - 8} more</li>}
        </ul>
      ) : <p className="text-[14px] text-ink-3">{empty}</p>}
    </section>
  );
}

export function budgetText(plan: BudgetPlan, model: Model): string {
  const d = plan.days, L: string[] = [];
  const per = (v: number) => (d ? ` (${F.money(v / d, { compact: true })}/day)` : '');
  L.push(`💰 Budget plan${model.range ? ` for ${d} days, like ${rangeText(model.range, false)}` : ''}`);
  L.push(`Place ${F.money(plan.placed + plan.toTests, { compact: true })}: about +${F.money(plan.gain, { compact: true })} revenue${plan.placed > 0 ? ` (ROAS ${F.x(plan.gain / plan.placed)} on the new money)` : ''}.`);
  const adds = plan.lines.filter((l) => l.plan - l.now > 1);
  if (adds.length) {
    L.push('', '🚀 Raise:');
    adds.forEach((l) => L.push(`• ${l.p.product}: ${F.money(l.now, { compact: true })} → ${F.money(l.plan, { compact: true })}${per(l.plan)}, ROAS ${F.x(l.roasNow)} → ${F.x(l.roasPlan)}${l.p.diag.verdict === 'relaunch' ? ' (turn it back on first)' : ''}`));
  }
  if (plan.stop.length && plan.freed > 0) {
    L.push('', '⛔ Stop:');
    plan.stop.slice(0, 10).forEach((p) => L.push(`• ${p.product}: ${F.money(p.spend, { compact: true })} at ROAS ${F.x(p.roas)}`));
  }
  if (plan.toTests > 0) {
    L.push('', '⏳ Fund tests:');
    plan.tests.forEach((t) => L.push(`• ${t.p.product}: +${F.money(t.need, { compact: true })}`));
  }
  if (plan.unplaced > 1) L.push('', `Unplaced: ${F.money(plan.unplaced, { compact: true })}. Keep it for new product tests.`);
  L.push('', 'Raise budgets 20 to 30% every 2 to 3 days, not all at once.');
  return L.join('\n');
}
