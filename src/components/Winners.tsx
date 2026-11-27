'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { METRICS, fmt as F } from '@/lib/engine/format';
import type { Ctx, GroupStat, Model } from '@/lib/engine/types';
import { productHref } from './Overview';
import { SectionHead, VerdictPill } from './ui';

const adv = (a: number) => (a >= 1.995 ? `${a.toFixed(1)}×` : `${Math.round((a - 1) * 100)}%`);

export function Winners({ model }: { model: Model }) {
  const router = useRouter();
  const { ctx, products } = model;
  const D = ctx.dna;
  if (ctx.pool.length < 4) {
    return (
      <section className="panel panel-pad max-w-[70ch]">
        <h1 className="t-head text-[22px]">Not enough products to compare yet</h1>
        <p className="mt-2 text-ink-2">Load an export with at least 4 products that each spent {F.money(ctx.minSpend)} or more. Then this page shows what your winners have in common.</p>
      </section>
    );
  }
  const byKey = new Map(products.map((p) => [p.key, p]));
  const opps = D.opportunities.map((k) => byKey.get(k)!).filter(Boolean);
  const s = D.spendRow;
  const roasX = ctx.W.roas && ctx.O.roas ? ctx.W.roas / ctx.O.roas : null;
  const spendX = s ? s.w / s.o : null;

  return (
    <div className="flex flex-col gap-12">
      <section>
        <h1 className="t-display max-w-[26ch] text-[32px] sm:text-[42px]">What your winning products have in common</h1>
        <p className="mt-4 max-w-[72ch] text-[17px] text-ink-2">
          {ctx.winnersAreTop ? 'Few products beat the target, so winners here are your top quarter by ROAS' : <>Winners are products with ROAS of {F.x(ctx.target)} or more</>}
          {' '}({ctx.winners.length} products), compared with the other {ctx.others.length}. Only products that spent {F.money(ctx.minSpend)} or more are counted.
        </p>
      </section>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="panel panel-pad">
          <SectionHead title="The winning formula in your account" sub="The steps where winners beat the rest by the widest margin, biggest first." />
          {D.formula.length ? (
            <ol className="flex list-decimal flex-col gap-3 pl-5 marker:font-semibold marker:text-ink-3">
              {D.formula.map((f) => <li key={f.m}>{f.text}</li>)}
            </ol>
          ) : <p className="text-ink-2">No single step clearly separates winners from the rest.</p>}
        </div>
        <div className="flex flex-col gap-6">
          {s && roasX && spendX && (
            <div className={`rounded-[14px] p-5 ${roasX >= 1.5 && spendX < roasX / 1.5 ? 'bg-relaunch-bg text-relaunch-ink' : 'panel'}`}>
              <h2 className="t-head text-[17px]">Did winners get the budget?</h2>
              <p className="mt-2 text-[15px]">
                Winners earned <b>{roasX.toFixed(1)}×</b> more per rupee but got a median of <b>{F.money(s.w)}</b> each, against <b>{F.money(s.o)}</b> for the rest ({spendX.toFixed(1)}× the budget).
                {roasX >= 1.5 && spendX < roasX / 1.5 && ' Under-funding winners is the biggest missed opportunity here.'}
              </p>
            </div>
          )}
          {D.notDrivers.length > 0 && (
            <div className="panel panel-pad">
              <h2 className="t-head text-[17px]">Not what drives ROAS here</h2>
              <ul className="mt-2 flex list-disc flex-col gap-2 pl-5 text-[14px] text-ink-2">{D.notDrivers.map((n) => <li key={n.m}>{n.text}</li>)}</ul>
            </div>
          )}
        </div>
      </section>

      <section className="panel panel-pad">
        <SectionHead title="Winners against the rest, step by step" sub="Median values. Each row has its own scale." />
        <div className="mb-3 flex gap-5 text-[13px] text-ink-2">
          <span className="flex items-center gap-2"><span className="h-2 w-5 rounded-full bg-teal" />Winners</span>
          <span className="flex items-center gap-2"><span className="h-2 w-5 rounded-full bg-line-strong" />The rest</span>
        </div>
        {D.rows.filter((r) => r.m !== 'spend').map((r) => {
          const max = Math.max(r.w, r.o) * 1.1 || 1;
          const good = (r.adv ?? 1) >= 1.15, notDriver = (r.adv ?? 1) <= 0.87;
          return (
            <div key={r.m} className="grid grid-cols-1 items-center gap-2 border-t border-line py-3 sm:grid-cols-[200px_minmax(0,1fr)_150px] sm:gap-5">
              <div>
                <div className="font-semibold">{METRICS[r.m].label}</div>
                <div className="text-[12.5px] text-ink-3">{METRICS[r.m].long}{METRICS[r.m].better === 'low' ? '. Lower is better.' : ''}</div>
              </div>
              <div className="flex flex-col gap-1.5">
                {[{ v: r.w, c: 'bg-teal' }, { v: r.o, c: 'bg-line-strong' }].map((b, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div className={`h-2.5 rounded-full ${b.c}`} style={{ width: `${(b.v / max) * 85}%` }} />
                    <span className="t-num text-[13px]">{F.metric(r.m, b.v)}</span>
                  </div>
                ))}
              </div>
              <div className={`text-[13.5px] font-semibold ${good ? 'text-scale-ink' : 'text-ink-2'}`}>
                {good ? `Winners ${adv(r.adv!)} better` : notDriver ? 'Not a driver' : 'About the same'}
              </div>
            </div>
          );
        })}
      </section>

      {opps.length > 0 && (
        <section className="panel">
          <div className="panel-pad pb-0">
            <SectionHead title="Winners to bring back or scale" sub={`Sorted by estimated extra revenue. The estimate assumes ROAS falls about ${Math.round((1 - 2 ** -ctx.decay) * 100)}% each time the budget doubles.`} />
          </div>
          <div className="scroll-x">
            <table className="tbl">
              <thead><tr>
                <th className="l">Product</th><th className="l">Verdict</th><th>Spent</th><th>ROAS</th><th>Could spend</th><th>ROAS then</th><th>Extra revenue</th><th className="l">Why it worked</th>
              </tr></thead>
              <tbody>
                {opps.map((p) => {
                  const hr = p.diag.scale?.headroom;
                  return (
                    <tr key={p.key} className="rowlink" tabIndex={0} onClick={() => router.push(productHref(p.key))} onKeyDown={(e) => { if (e.key === 'Enter') router.push(productHref(p.key)); }}>
                      <td className="l font-semibold" style={{ fontStretch: '100%' }}>{p.product}</td>
                      <td className="l"><VerdictPill v={p.diag.verdict} size="sm" /></td>
                      <td>{F.money(p.spend, { compact: true })}</td>
                      <td className="font-semibold text-scale-ink">{F.x(p.roas)}</td>
                      <td>{F.money(hr?.spend, { compact: true })}</td>
                      <td>{F.x(hr?.roas)}</td>
                      <td className="font-semibold">{hr ? `+${F.money(hr.extraRev, { compact: true })}` : '—'}</td>
                      <td className="l text-ink-2" style={{ fontStretch: '100%' }}>{p.diag.headline}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="grid gap-6 lg:grid-cols-2">
        <StatTable ctx={ctx} title="ROAS by price" sub="Which order-value range sells best with ads." list={D.bands} />
        <StatTable ctx={ctx} title="ROAS by word in the product name" sub="Words used in two or more products. Spot categories that work." list={D.keywords.slice(0, 14)} />
        {D.months.length > 1 && <StatTable ctx={ctx} title="ROAS by launch month" sub="When your launches worked." list={D.months} />}
        {D.buyers.length > 0 && <StatTable ctx={ctx} title="ROAS by buyer" sub="Taken from the third part of the campaign name." list={D.buyers} />}
      </section>
      <p className="text-[13px] text-ink-3">Want a single product’s story? Open it from <Link href="/products" className="underline">Products</Link>.</p>
    </div>
  );
}

function StatTable({ ctx, title, sub, list }: { ctx: Ctx; title: string; sub: string; list: GroupStat[] }) {
  const max = Math.max(...list.map((x) => x.roas), 0.01);
  const tone = (r: number) => (r >= ctx.target ? 'bg-scale' : r >= ctx.be ? 'bg-fix' : 'bg-stop');
  return (
    <div className="panel">
      <div className="panel-pad pb-0"><SectionHead title={title} sub={sub} /></div>
      {list.length ? (
        <div className="scroll-x">
          <table className="tbl">
            <thead><tr><th className="l">Group</th><th>Products</th><th>Winners</th><th>Spend</th><th className="l">ROAS</th></tr></thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.label}>
                  <td className="l" style={{ fontStretch: '100%' }}>{x.label}</td>
                  <td>{x.count}</td><td>{x.winners}</td><td>{F.money(x.spend, { compact: true })}</td>
                  <td className="l">
                    <span className="flex min-w-[150px] items-center gap-2">
                      <span className={`h-2 rounded-full ${tone(x.roas)}`} style={{ width: `${(x.roas / max) * 100}px` }} />
                      <b>{F.x(x.roas)}</b>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="panel-pad text-ink-3">Not enough data.</p>}
    </div>
  );
}
