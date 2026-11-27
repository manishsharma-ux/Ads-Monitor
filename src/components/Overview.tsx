'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useMemo, useState } from 'react';
import { fmt as F, isNum, leverName } from '@/lib/engine/format';
import type { Ctx, Model, Product, Verdict } from '@/lib/engine/types';
import { SpendRoasMap } from './charts';
import { MiniRuler, SectionHead, V_DOT, V_ORDER, VERDICTS, VerdictIcon, VerdictPill, flagCell, roasDomain } from './ui';

export const productHref = (key: string) => `/products?key=${encodeURIComponent(key)}`;

export function stakeOf(p: Product): number {
  const d = p.diag;
  if (d.scale) return d.scale.headroom?.extraRev ?? 0;
  if (d.verdict === 'fix') return d.whatIf.length ? (d.whatIf[0].roas - (p.roas ?? 0)) * p.spend : 0;
  return p.spend;
}

function oneLiner(p: Product): string {
  const d = p.diag;
  if (d.scale) {
    const hr = d.scale.headroom;
    return `ROAS ${F.x(p.roas)} on ${F.money(p.spend, { compact: true })}` + (hr && hr.extraRev > 0 ? `. Room for about ${F.money(hr.extraRev, { compact: true })} more revenue.` : '.');
  }
  if (d.verdict === 'fix' && d.whatIf[0]) return `Fix ${leverName[d.whatIf[0].lever]}: ROAS ${F.x(p.roas)} to ${F.x(d.whatIf[0].roas)}.`;
  if (d.verdict === 'kill') return `ROAS ${F.x(p.roas)} after ${F.money(p.spend, { compact: true })}. ${d.headline}.`;
  return `${F.money(p.spend, { compact: true })} spent so far.`;
}

function summarySentence(counts: Record<Verdict, number>) {
  const bits: string[] = [];
  const n = (k: Verdict, one: string, many: string) => { if (counts[k]) bits.push(`${counts[k]} ${counts[k] === 1 ? one : many}`); };
  n('relaunch', 'winner is switched off', 'winners are switched off');
  n('scale', 'winner can take more budget', 'winners can take more budget');
  n('fix', 'product can be fixed', 'products can be fixed');
  n('kill', 'product should stop', 'products should stop');
  n('test', 'needs more data', 'need more data');
  if (!bits.length) return '';
  return bits.length === 1 ? bits[0] + '.' : bits.slice(0, -1).join(', ') + ' and ' + bits[bits.length - 1] + '.';
}

export function Overview({ model }: { model: Model }) {
  const router = useRouter();
  const { products, ctx, totals } = model;
  const counts = useMemo(() => {
    const c = { relaunch: 0, scale: 0, fix: 0, kill: 0, test: 0 } as Record<Verdict, number>;
    products.forEach((p) => c[p.diag.verdict]++);
    return c;
  }, [products]);
  const domain = useMemo(() => roasDomain(ctx), [ctx]);
  const open = (key: string) => router.push(productHref(key));

  return (
    <div className="flex flex-col gap-12">
      {/* Headline: the verdict for the whole account, in words */}
      <section>
        <h1 className="t-display max-w-[24ch] text-[34px] sm:text-[46px]">
          {F.money(totals.spend, { compact: true })} spent on {products.length} products brought back {F.money(totals.revenue, { compact: true })}.
        </h1>
        <p className="mt-4 max-w-[70ch] text-[18px] text-ink-2">
          Overall ROAS is <b className="t-num text-ink">{F.x(totals.roas)}</b> against your target of {F.x(ctx.target)} (break-even {F.x(ctx.be)}). {summarySentence(counts)}
        </p>
        <dl className="mt-8 grid grid-cols-2 gap-y-4 border-t border-line pt-5 sm:grid-cols-3 lg:grid-cols-5">
          {[
            ['Orders', F.num(totals.purchases)],
            ['Cost per order', F.money(totals.cpp)],
            ['Average order value', F.money(totals.aov)],
            ['CPM', F.money(totals.cpm)],
            ['CTR (link)', F.pct(totals.ctr)],
          ].map(([k, v]) => (
            <div key={k} className="pr-4 lg:border-r lg:border-line lg:last:border-0 lg:[&:not(:first-child)]:pl-5">
              <dt className="text-[13px] text-ink-2">{k}</dt>
              <dd className="t-big mt-0.5 text-[24px]">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <Triage products={products} ctx={ctx} counts={counts} domain={domain} />

      <section className="panel panel-pad">
        <SectionHead title="Every product on one map" sub="Each dot is a product; bigger dots had more orders. Click a dot to open its report." />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
          <SpendRoasMap products={products} ctx={ctx} onOpen={open} />
          <div className="flex flex-col gap-4 text-[14px] text-ink-2">
            <p>The background shows where each ROAS lands: red is losing money, amber is profitable but under target, green is winning.</p>
            <p>Dots high up on the left earned well on small budgets. Those are the cheapest growth you have.</p>
            <ul className="flex flex-col gap-2">
              {V_ORDER.map((v) => (
                <li key={v} className="flex items-center gap-2">
                  <span className={`size-3 rounded-full ${V_DOT[v]}`} aria-hidden="true" />
                  <span className="text-ink">{VERDICTS[v].label}</span>
                  <span className="t-num ml-auto text-ink-3">{counts[v]}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <ProductTable products={products} ctx={ctx} domain={domain} />
    </div>
  );
}

function Triage({ products, ctx, counts, domain }: { products: Product[]; ctx: Ctx; counts: Record<Verdict, number>; domain: [number, number] }) {
  const cols = V_ORDER.filter((v) => counts[v] > 0);
  const BORDER: Record<Verdict, string> = { relaunch: 'border-t-relaunch', scale: 'border-t-scale', fix: 'border-t-fix', kill: 'border-t-stop', test: 'border-t-test' };
  return (
    <section>
      <SectionHead title="What to do with each product" sub="Sorted by money at stake. The bar under each name is its ROAS against break-even and target." />
      <div className="panel grid overflow-hidden sm:grid-cols-2 xl:[grid-template-columns:repeat(var(--n),minmax(0,1fr))]" style={{ ['--n' as string]: cols.length }}>
        {cols.map((v) => {
          const list = products.filter((p) => p.diag.verdict === v).sort((a, b) => stakeOf(b) - stakeOf(a));
          return (
            <div key={v} className={`border-t-[3px] ${BORDER[v]} border-line p-5 sm:border-r sm:last:border-r-0 [&:not(:last-child)]:border-b sm:[&:not(:last-child)]:border-b-0`}>
              <div className="flex items-center gap-2">
                <VerdictIcon v={v} className="size-4" />
                <h3 className="t-head text-[16px]">{VERDICTS[v].label}</h3>
                <span className="t-num ml-auto text-[15px] text-ink-3">{list.length}</span>
              </div>
              <p className="mt-1 text-[13px] text-ink-2">{VERDICTS[v].desc}</p>
              <ul className="mt-4 flex flex-col">
                {list.slice(0, 6).map((p) => (
                  <li key={p.key} className="border-t border-line first:border-0">
                    <Link href={productHref(p.key)} className="-mx-2 block rounded-lg px-2 py-2.5 no-underline hover:bg-sunken">
                      <span className="block text-[14px] leading-snug font-semibold">{p.product}</span>
                      <MiniRuler roas={p.roas} ctx={ctx} domain={domain} className="my-2" />
                      <span className="block text-[13px] leading-snug text-ink-2">{oneLiner(p)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {list.length > 6 && (
                <Link href={`/products?v=${v}`} className="mt-2 inline-block text-[13px] font-semibold underline underline-offset-2">Show all {list.length}</Link>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

type SortKey = 'product' | 'verdict' | 'spend' | 'roas' | 'purchases' | 'cpp' | 'aov' | 'cpm' | 'hook' | 'hold' | 'ctr' | 'cvr';

export function ProductTable({ products, ctx, domain }: { products: Product[]; ctx: Ctx; domain: [number, number] }) {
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
      <button className={`font-semibold ${sort.k === k ? 'text-ink' : ''}`} onClick={() => setSort((s) => ({ k, dir: s.k === k ? (-s.dir as 1 | -1) : (['product', 'verdict', 'cpm', 'cpp'].includes(k) ? 1 : -1) }))}>
        {label}{sort.k === k ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}
      </button>
    </th>
  );

  return (
    <section className="panel">
      <div className="panel-pad pb-0">
        <SectionHead
          title="All products"
          sub="Shaded cells compare each number with your typical product: green is better, amber and red are weaker."
          right={<input className="field w-full sm:w-72" type="search" placeholder="Search product, SKU or buyer" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />}
        />
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by verdict">
          {(['', ...V_ORDER] as const).map((v) => (
            <button key={v || 'all'} onClick={() => setVf(v)} aria-pressed={vf === v}
              className={`rounded-full border px-3 py-1 text-[13px] font-medium ${vf === v ? 'border-ink bg-ink text-surface' : 'border-line-strong text-ink-2 hover:bg-sunken'}`}>
              {v ? VERDICTS[v].label : 'All'}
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
                <td className="l !font-sans" style={{ fontStretch: '100%' }}>
                  <span className="block max-w-[300px] truncate font-semibold">{p.product}</span>
                  <span className="block text-[12px] text-ink-3">{[p.sku, p.buyers.join(', ')].filter(Boolean).join(', ')}</span>
                </td>
                <td className="l"><VerdictPill v={p.diag.verdict} size="sm" /></td>
                {cols.map((c) => {
                  if (c.k === 'roas') return (
                    <td key={c.k}>
                      <span className={`font-semibold ${(p.roas ?? 0) >= ctx.target ? 'text-scale-ink' : (p.roas ?? 0) < ctx.be ? 'text-stop-ink' : ''}`}>{F.x(p.roas)}</span>
                      <MiniRuler roas={p.roas} ctx={ctx} domain={domain} className="mt-1 ml-auto w-16" />
                    </td>
                  );
                  const v = (p as unknown as Record<string, number | null>)[c.k];
                  const txt = c.k === 'purchases' ? F.num(v) : c.k === 'spend' ? F.money(v, { compact: true }) : F.metric(c.k as never, v);
                  return <td key={c.k} className={c.flag ? flagCell(p.diag.st[c.k as 'cpm']?.status) : ''}>{txt}</td>;
                })}
                <td className="l max-w-[220px] !whitespace-normal text-ink-2" style={{ fontStretch: '100%' }}>{p.diag.headline}</td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={cols.length + 3} className="l py-8 text-ink-3">No products match. Clear the search or pick another verdict.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
