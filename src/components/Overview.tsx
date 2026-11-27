'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useMemo, useState, ViewTransition } from 'react';
import { fmt as F, isNum, leverName } from '@/lib/engine/format';
import type { Ctx, Model, Product, Verdict } from '@/lib/engine/types';
import { accountText, copyText, download, productsCsv, rangeText } from '@/lib/plan';
import { useEngine } from '@/lib/store';
import { signedPct } from './Changes';
import { ChaseWorm, SpendRoasMap } from './charts';
import { ScoreBug } from './ScoreBug';
import { Icon, MiniRuler, SectionHead, SpendDot, V_DOT, V_ORDER, V_TEXT, VERDICTS, VerdictIcon, VerdictLetter, VerdictPill, flagCell, roasDomain } from './ui';

export const productHref = (key: string) => `/products?key=${encodeURIComponent(key)}`;

export function stakeOf(p: Product): number {
  const d = p.diag;
  if (d.scale) return d.scale.headroom?.extraRev ?? 0;
  if (d.verdict === 'fix') return d.whatIf.length ? (d.whatIf[0].roas - (p.roas ?? 0)) * p.spend : 0;
  return p.spend;
}

export function oneLiner(p: Product): string {
  const d = p.diag;
  if (d.scale) {
    const hr = d.scale.headroom;
    return hr && hr.extraRev > 0 ? `Room for about ${F.money(hr.extraRev, { compact: true })} more revenue` : d.headline;
  }
  if (d.verdict === 'fix' && d.whatIf[0]) return `Fix ${leverName[d.whatIf[0].lever]}: ${F.x(p.roas)} to ${F.x(d.whatIf[0].roas)}`;
  if (d.verdict === 'kill') return d.headline;
  return `${F.money(p.spend, { compact: true })} spent so far`;
}

export function Overview({ model }: { model: Model }) {
  const router = useRouter();
  const { products, ctx, totals } = model;
  const counts = useMemo(() => {
    const c = { relaunch: 0, scale: 0, fix: 0, kill: 0, test: 0 } as Record<Verdict, number>;
    const s = { relaunch: 0, scale: 0, fix: 0, kill: 0, test: 0 } as Record<Verdict, number>;
    products.forEach((p) => { c[p.diag.verdict]++; s[p.diag.verdict] += p.spend; });
    return { c, s };
  }, [products]);
  const domain = useMemo(() => roasDomain(ctx), [ctx]);
  const open = (key: string) => router.push(productHref(key));
  const maxSpend = Math.max(...products.map((p) => p.spend), 1);

  return (
    <div className="flex flex-col gap-8">
      <h1 className="sr-only">Account overview</h1>
      <ScoreBug
        ctx={ctx} roas={totals.roas} compactMobile
        lead={
          <div className="flex flex-wrap gap-x-10 gap-y-3">
            <div>
              <div className="text-[13px] font-semibold text-ink-2">Spent</div>
              <div className="t-score mt-1 text-[40px] md:text-[48px]">{F.money(totals.spend, { compact: true })}</div>
            </div>
            <div>
              <div className="text-[13px] font-semibold text-ink-2">Returned</div>
              <div className="t-score mt-1 text-[40px] text-teal md:text-[48px]">{F.money(totals.revenue, { compact: true })}</div>
            </div>
            <p className="w-full text-[13px] text-ink-2">
              {products.length} products, {F.num(totals.purchases)} orders at {F.money(totals.cpp)} each, {F.money(totals.aov)} average order.
            </p>
          </div>
        }
      >
        <Tally counts={counts.c} spend={counts.s} total={totals.spend} />
      </ScoreBug>

      <ShareBar model={model} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="panel panel-pad flex flex-col">
          <SectionHead
            title="The chase" tone="teal"
            sub={<>Each dot is a product in launch order. The teal line is what they returned together; the yellow line is what the target ROAS of {F.x(ctx.target)} needed.</>}
          />
          <div className="min-h-[300px] flex-1"><ChaseWorm products={products} ctx={ctx} onOpen={open} height="fill" /></div>
          <RequiredRate spend={totals.spend} revenue={totals.revenue} ctx={ctx} />
        </section>
        <div className="order-first xl:order-none"><PointsTable products={products} ctx={ctx} domain={domain} maxSpend={maxSpend} /></div>
      </div>

      <section className="panel panel-pad">
        <SectionHead title="Spend against ROAS" sub="Bigger dots had more orders. High on the left means it earned well on a small budget: the cheapest growth you have." />
        <SpendRoasMap products={products} ctx={ctx} onOpen={open} />
        <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[13.5px] text-ink-2" aria-label="Legend">
          {V_ORDER.map((v) => (
            <li key={v} className="flex items-center gap-2"><span aria-hidden="true" className={`size-3 rounded-full ${V_DOT[v]}`} />{VERDICTS[v].label} <span className="t-num text-ink-3">{counts.c[v]}</span></li>
          ))}
        </ul>
      </section>

      <ProductTable products={products} ctx={ctx} domain={domain} maxSpend={maxSpend} />
    </div>
  );
}

/* Under the score bug: what this export covers and how it moved since the last upload, plus the two ways to share it */
function ShareBar({ model }: { model: Model }) {
  const { state, notify } = useEngine();
  const cmp = state?.comparison ?? null;
  const r = cmp && isNum(cmp.account.before.roas) && isNum(cmp.account.after.roas) && cmp.account.before.roas > 0 ? cmp.account.after.roas / cmp.account.before.roas : null;
  const name = (state?.fileName ?? 'ads').replace(/\.[a-z0-9]+$/i, '').replace(/[^\w-]+/g, '-').slice(0, 40);
  const copy = async () => notify((await copyText(accountText(model, state?.fileName ?? '', cmp))) ? 'Team summary copied. Paste it in WhatsApp or Slack.' : 'Copy is blocked here. Select the text on the page instead.');
  const csv = () => { download(`ADS-Monitor-${name}.csv`, productsCsv(model)); notify('Action list downloaded'); };
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <p className="min-w-0 max-w-[90ch] text-[14px] text-ink-2">
        {model.range && <>This export covers <b className="text-ink">{rangeText(model.range)}</b>. </>}
        {cmp && r != null ? (
          <>
            Since the upload of {cmp.prev.range ? rangeText(cmp.prev.range) : cmp.prev.fileName}, ROAS went {F.x(cmp.account.before.roas)} to <b className={r >= 1 ? 'text-teal' : 'text-stop-ink'}>{F.x(cmp.account.after.roas)} ({signedPct(r)})</b>
            {cmp.moved.length ? <> and {cmp.moved.length} product{cmp.moved.length === 1 ? '' : 's'} changed verdict</> : null}.{' '}
            <Link href="/changes" transitionTypes={['nav']} className="link font-semibold text-ink">See what changed</Link>
          </>
        ) : !model.range ? 'Upload a newer export later to see what changed since this one.' : null}
      </p>
      <div className="flex shrink-0 gap-2">
        <button className="btn" onClick={copy}><Icon name="copy" />Copy team summary</button>
        <button className="btn" onClick={csv}><Icon name="down" />Download CSV</button>
      </div>
    </div>
  );
}

/* Verdict tally: each bar's height is that verdict's share of spend (raised from the acetate manual's extent tabs).
   A count flashes when re-judging changes it. Phones get the same counts on one line. */
function Tally({ counts, spend, total }: { counts: Record<Verdict, number>; spend: Record<Verdict, number>; total: number }) {
  return (
    <div>
      <div className="text-[13px] font-semibold text-ink-2">Verdicts</div>
      <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 xl:hidden" aria-label="Products per verdict">
        {V_ORDER.map((v) => (
          <li key={v} className="flex items-center gap-1.5 text-[13px]" title={`${VERDICTS[v].label}: ${counts[v]} products`}>
            <span className={V_TEXT[v]}><VerdictIcon v={v} className="size-3.5" /></span>
            <span key={counts[v]} className="t-score sting text-[18px]">{counts[v]}</span>
            <span className="text-ink-2">{VERDICTS[v].label}</span>
          </li>
        ))}
      </ul>
      <ul className="mt-2 hidden grid-cols-5 items-start gap-2 xl:grid" aria-label="Products per verdict">
        {V_ORDER.map((v) => {
          const share = total > 0 ? spend[v] / total : 0;
          return (
            <li key={v} className="flex flex-col items-center gap-1" title={`${VERDICTS[v].label}: ${counts[v]} products, ${Math.round(share * 100)}% of spend`}>
              <span key={counts[v]} className="t-score sting text-[24px]">{counts[v]}</span>
              <span className="flex h-11 w-full items-end rounded-sm bg-sunken">
                <span className={`w-full rounded-sm transition-[height] duration-500 ${V_DOT[v]}`} style={{ height: `${Math.max(4, share * 100)}%`, transitionTimingFunction: 'var(--wipe)' }} />
              </span>
              <span className={`mt-0.5 ${V_TEXT[v]}`}><VerdictIcon v={v} className="size-3.5" /></span>
              <span className="text-center text-[12px] leading-tight font-semibold whitespace-nowrap text-ink-2" style={{ fontStretch: '78%' }}>{VERDICTS[v].label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* The broadcast's "need N from M" line, for the whole account */
function RequiredRate({ spend, revenue, ctx }: { spend: number; revenue: number; ctx: Ctx }) {
  const need = spend * ctx.target, diff = revenue - need, ahead = diff >= 0;
  return (
    <dl className="mt-4 grid grid-cols-3 gap-4 border-t border-line pt-4">
      <div>
        <dt className="text-[12.5px] font-semibold text-ink-2">Returned</dt>
        <dd className="t-score mt-1 text-[26px] text-teal md:text-[30px]">{F.money(revenue, { compact: true })}</dd>
      </div>
      <div>
        <dt className="text-[12.5px] font-semibold text-ink-2">Target needed</dt>
        <dd className="t-score mt-1 text-[26px] text-yellow md:text-[30px]">{F.money(need, { compact: true })}</dd>
      </div>
      <div>
        <dt className="text-[12.5px] font-semibold text-ink-2">{ahead ? 'Ahead by' : 'Behind by'}</dt>
        <dd className={`t-score mt-1 text-[26px] md:text-[30px] ${ahead ? 'text-teal' : 'text-stop-ink'}`}>{F.money(Math.abs(diff), { compact: true })}</dd>
        <dd className="mt-0.5 text-[12.5px] text-ink-2">{ahead ? `${Math.round((revenue / need - 1) * 100)}% above the required rate` : `Needed from the same ${F.money(spend, { compact: true })} spend`}</dd>
      </div>
    </dl>
  );
}

/* Points table: every verdict present, the money at stake first; rows glide between groups when the target moves */
function PointsTable({ products, ctx, domain, maxSpend }: { products: Product[]; ctx: Ctx; domain: [number, number]; maxSpend: number }) {
  const groups = useMemo(() => V_ORDER
    .map((v) => ({ v, list: products.filter((p) => p.diag.verdict === v).sort((a, b) => stakeOf(b) - stakeOf(a)) }))
    .filter((g) => g.list.length), [products]);
  const per = groups.length >= 4 ? 2 : 3;
  return (
    <section className="panel flex h-full flex-col">
      <div className="panel-pad pb-1">
        <SectionHead title="Points table" sub="Every verdict, biggest money first. The last column is ROAS against your target." />
      </div>
      <div className="flex-1 px-3 pb-3">
        {groups.map((g, gi) => (
          <div key={g.v}>
            <div className="flex items-center gap-2 px-2 pt-2.5 pb-1">
              <VerdictLetter v={g.v} />
              <span className={`text-[13.5px] font-bold ${V_TEXT[g.v]}`} style={{ fontStretch: '88%' }}>{VERDICTS[g.v].label}</span>
              <span className="t-num text-[13px] text-ink-3">{g.list.length}</span>
              {g.list.length > per && (
                <Link href={`/products?v=${g.v}`} transitionTypes={['nav']} className="link ml-auto text-[12.5px] font-semibold text-ink-2">+{g.list.length - per} more</Link>
              )}
            </div>
            <ol>
              {g.list.slice(0, per).map((p, i) => {
                const vs = (p.roas ?? 0) - ctx.target;
                return (
                  <ViewTransition key={p.key} name={`pt-${p.key.replace(/[^a-zA-Z0-9_-]/g, '_')}`} share="row-move" update="row-move" default="none">
                    <li>
                      <Link href={productHref(p.key)} transitionTypes={['to-report']} data-first-row={gi === 0 && i === 0 ? '' : undefined}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-md px-2 py-2 no-underline transition-colors hover:bg-raised sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                        <span className="min-w-0">
                          <span className="flex items-center gap-2">
                            <SpendDot spend={p.spend} max={maxSpend} />
                            <span className="truncate text-[14.5px] font-semibold">{p.product}</span>
                          </span>
                          <span className="mt-0.5 block truncate text-[12.5px] text-ink-2">{oneLiner(p)}</span>
                        </span>
                        <span className="w-16 text-right">
                          <span className={`t-big block text-[18px] ${(p.roas ?? 0) >= ctx.target ? 'text-teal' : (p.roas ?? 0) < ctx.be ? 'text-stop-ink' : ''}`}>{F.x(p.roas)}</span>
                          <MiniRuler roas={p.roas} ctx={ctx} domain={domain} className="mt-1.5" />
                        </span>
                        {p.diag.verdict === 'test' ? (
                          <span className="t-num hidden w-14 text-right text-[13.5px] text-ink-3 sm:block" title="Not judged yet">—</span>
                        ) : (
                          <span className={`t-num hidden w-14 text-right text-[13.5px] font-semibold sm:block ${vs >= 0 ? 'text-teal' : 'text-stop-ink'}`} title="ROAS minus target">
                            {vs >= 0 ? '+' : '−'}{Math.abs(vs).toFixed(2)}
                          </span>
                        )}
                      </Link>
                    </li>
                  </ViewTransition>
                );
              })}
            </ol>
          </div>
        ))}
      </div>
      <div className="border-t border-line px-5 py-3 text-[13.5px]">
        <a href="#all-products" className="link font-semibold">See all {products.length} products</a>
      </div>
    </section>
  );
}

type SortKey = 'product' | 'verdict' | 'spend' | 'roas' | 'purchases' | 'cpp' | 'aov' | 'cpm' | 'hook' | 'hold' | 'ctr' | 'cvr';

export function ProductTable({ products, ctx, domain, maxSpend }: { products: Product[]; ctx: Ctx; domain: [number, number]; maxSpend: number }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [vf, setVf] = useState<Verdict | ''>('');
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: 'spend', dir: -1 });

  const cols: { k: SortKey; label: string; flag?: boolean }[] = [
    { k: 'spend', label: 'Spend' }, { k: 'roas', label: 'ROAS' }, { k: 'purchases', label: 'Orders' }, { k: 'cpp', label: 'Cost / order' },
    { k: 'aov', label: 'Order value' }, { k: 'cpm', label: 'CPM', flag: true },
    ...(ctx.has.hook ? [{ k: 'hook' as SortKey, label: 'Hook', flag: true }] : []),
    ...(ctx.has.hold ? [{ k: 'hold' as SortKey, label: 'Hold', flag: true }] : []),
    { k: 'ctr', label: 'CTR', flag: true }, { k: 'cvr', label: 'Conversion', flag: true },
  ];

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const get = (p: Product): number | string => {
      if (sort.k === 'product') return p.product.toLowerCase();
      if (sort.k === 'verdict') return VERDICTS[p.diag.verdict].order;
      const v = (p as unknown as Record<string, number | null>)[sort.k];
      return isNum(v) ? v : -Infinity;
    };
    return products
      .filter((p) => (!vf || p.diag.verdict === vf) && (!s || `${p.product} ${p.sku ?? ''} ${p.buyers.join(' ')}`.toLowerCase().includes(s)))
      .sort((a, b) => { const x = get(a), y = get(b); return (x > y ? 1 : x < y ? -1 : 0) * sort.dir; });
  }, [products, q, vf, sort]);

  const th = (k: SortKey, label: string, left = false) => (
    <th className={left ? 'l' : ''} aria-sort={sort.k === k ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined}>
      <button className={`inline-flex items-center gap-1 font-semibold hover:text-ink ${sort.k === k ? 'text-ink' : ''}`} onClick={() => setSort((s) => ({ k, dir: s.k === k ? (-s.dir as 1 | -1) : (['product', 'verdict', 'cpm', 'cpp'].includes(k) ? 1 : -1) }))}>
        {label}{sort.k === k && <svg viewBox="0 0 16 16" className={`size-3 ${sort.dir > 0 ? 'rotate-180' : ''}`} aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" /></svg>}
      </button>
    </th>
  );

  return (
    <section id="all-products" className="panel scroll-mt-24">
      <div className="panel-pad pb-0">
        <SectionHead
          title="All products"
          sub="Shaded cells compare each number with your typical product: teal is better, orange and red are weaker."
          right={
            <label className="relative w-full sm:w-72">
              <span className="sr-only">Search products</span>
              <svg viewBox="0 0 16 16" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden="true"><circle cx="7" cy="7" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.75" /><path d="m10.2 10.2 3.3 3.3" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" /></svg>
              <input className="field pl-9" type="search" placeholder="Search product, SKU or buyer" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
          }
        />
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by verdict">
          {(['', ...V_ORDER] as const).map((v) => (
            <button key={v || 'all'} onClick={() => setVf(v)} aria-pressed={vf === v}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1 text-[13px] font-semibold transition-colors ${vf === v ? 'border-yellow bg-yellow text-yellow-ink' : 'border-line-strong text-ink-2 hover:border-ink-3 hover:text-ink'}`}>
              {v && <VerdictIcon v={v} className="size-3" />}{v ? VERDICTS[v].label : 'All'}
            </button>
          ))}
        </div>
      </div>
      <div className="scroll-x max-h-[70vh]">
        <table className="tbl">
          <thead>
            <tr>
              {th('product', 'Product', true)}
              {th('verdict', 'Verdict', true)}
              {cols.map((c) => <Fragment key={c.k}>{th(c.k, c.label)}</Fragment>)}
              <th className="l">Main reason</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.key} className="rowlink" tabIndex={0} onClick={() => router.push(productHref(p.key))}
                onKeyDown={(e) => { if (e.key === 'Enter') router.push(productHref(p.key)); }}>
                <td className="l" style={{ fontStretch: '100%' }}>
                  <span className="flex items-center gap-2.5">
                    <span className="flex w-4 justify-center"><SpendDot spend={p.spend} max={maxSpend} /></span>
                    <span className="min-w-0">
                      <span className="block max-w-[280px] truncate font-semibold">{p.product}</span>
                      <span className="block text-[12px] text-ink-3">{[p.sku, p.buyers.join(', ')].filter(Boolean).join(', ')}</span>
                    </span>
                  </span>
                </td>
                <td className="l"><VerdictPill v={p.diag.verdict} size="sm" /></td>
                {cols.map((c) => {
                  if (c.k === 'roas') return (
                    <td key={c.k}>
                      <span className={`font-semibold ${(p.roas ?? 0) >= ctx.target ? 'text-teal' : (p.roas ?? 0) < ctx.be ? 'text-stop-ink' : ''}`}>{F.x(p.roas)}</span>
                      <MiniRuler roas={p.roas} ctx={ctx} domain={domain} className="mt-1.5 ml-auto w-16" />
                    </td>
                  );
                  const v = (p as unknown as Record<string, number | null>)[c.k];
                  const txt = c.k === 'purchases' ? F.num(v) : c.k === 'spend' ? F.money(v, { compact: true }) : F.metric(c.k as never, v);
                  return <td key={c.k} className={c.flag ? flagCell(p.diag.st[c.k as 'cpm']?.status) : ''}>{txt}</td>;
                })}
                <td className="l max-w-[220px] !whitespace-normal text-ink-2" style={{ fontStretch: '100%' }}>{p.diag.headline}</td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={cols.length + 3} className="l py-8 text-ink-2">No products match. Clear the search or pick another verdict.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
