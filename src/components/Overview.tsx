'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useMemo, useState, ViewTransition } from 'react';
import { fmt as F, isNum, leverName } from '@/lib/engine/format';
import type { Ctx, Model, Product, Verdict } from '@/lib/engine/types';
import { ChaseWorm, SpendRoasMap } from './charts';
import { ScoreBug } from './ScoreBug';
import { MiniRuler, SectionHead, SpendDot, V_DOT, V_ORDER, V_TEXT, VERDICTS, VerdictIcon, VerdictPill, flagCell, roasDomain } from './ui';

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

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="panel panel-pad">
          <SectionHead
            title="The chase" tone="teal"
            sub={<>Each dot is a product in launch order. The teal line is what they returned together; the yellow line is what the target ROAS of {F.x(ctx.target)} needed.</>}
          />
          <ChaseWorm products={products} ctx={ctx} onOpen={open} height={340} />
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

/* Verdict tally: each bar's height is that verdict's share of spend (raised from the acetate manual's extent tabs) */
function Tally({ counts, spend, total }: { counts: Record<Verdict, number>; spend: Record<Verdict, number>; total: number }) {
  return (
    <div>
      <div className="text-[13px] font-semibold text-ink-2">Verdicts</div>
      <ul className="mt-2 grid grid-cols-5 items-end gap-2" aria-label="Products per verdict">
        {V_ORDER.map((v) => {
          const share = total > 0 ? spend[v] / total : 0;
          return (
            <li key={v} className="flex flex-col items-center gap-1.5" title={`${VERDICTS[v].label}: ${counts[v]} products, ${Math.round(share * 100)}% of spend`}>
              <span className="t-score text-[24px]">{counts[v]}</span>
              <span className="flex h-12 w-full items-end rounded-sm bg-sunken">
                <span className={`w-full rounded-sm ${V_DOT[v]}`} style={{ height: `${Math.max(4, share * 100)}%` }} />
              </span>
              <span className="flex items-center gap-1 text-[12px] font-semibold whitespace-nowrap text-ink-2" style={{ fontStretch: '80%' }}>
                <VerdictIcon v={v} className="size-3" />{VERDICTS[v].label}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* Points table: products in verdict order; rows glide to their new place when the target moves */
function PointsTable({ products, ctx, domain, maxSpend }: { products: Product[]; ctx: Ctx; domain: [number, number]; maxSpend: number }) {
  const rows = useMemo(() => [...products].sort((a, b) => VERDICTS[a.diag.verdict].order - VERDICTS[b.diag.verdict].order || stakeOf(b) - stakeOf(a)), [products]);
  const shown = rows.slice(0, 9);
  return (
    <section className="panel flex h-full flex-col">
      <div className="panel-pad pb-2">
        <SectionHead title="Points table" sub="Verdict first, then the money at stake. Open a product for the full read." />
      </div>
      <ol className="flex-1 px-3 pb-2">
        {shown.map((p, i) => (
          <ViewTransition key={p.key} name={`pt-${p.key.replace(/[^a-zA-Z0-9_-]/g, '_')}`} share="row-move" update="row-move" default="none">
            <li>
              <Link href={productHref(p.key)} transitionTypes={['to-report']}
                className="grid grid-cols-[18px_minmax(0,1fr)_auto_auto] items-center gap-x-2.5 sm:grid-cols-[22px_minmax(0,1fr)_auto_auto] sm:gap-x-3 rounded-md px-2 py-2.5 no-underline transition-colors hover:bg-raised">
                <span className="t-num text-right text-[13px] text-ink-3">{i + 1}</span>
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
                <span className="hidden sm:block"><VerdictPill v={p.diag.verdict} size="sm" /></span>
                <span className={`sm:hidden ${V_TEXT[p.diag.verdict]}`} title={VERDICTS[p.diag.verdict].label}><VerdictIcon v={p.diag.verdict} className="size-4" /><span className="sr-only">{VERDICTS[p.diag.verdict].label}</span></span>
              </Link>
            </li>
          </ViewTransition>
        ))}
      </ol>
      {rows.length > shown.length && (
        <div className="border-t border-line px-5 py-3 text-[13.5px]">
          <a href="#all-products" className="link font-semibold">See all {rows.length} products</a>
        </div>
      )}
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
