'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { fmt as F } from '@/lib/engine/format';
import type { Model, Verdict } from '@/lib/engine/types';
import { productHref, stakeOf } from './Overview';
import { ProductReport } from './ProductReport';
import { MiniRuler, V_ORDER, VERDICTS, VerdictIcon, roasDomain } from './ui';

export function ProductsView({ model }: { model: Model }) {
  const params = useSearchParams();
  const router = useRouter();
  const { products, ctx } = model;
  const vParam = params.get('v') as Verdict | null;
  const [q, setQ] = useState('');
  const [vf, setVf] = useState<Verdict | ''>(vParam && V_ORDER.includes(vParam) ? vParam : '');
  const domain = useMemo(() => roasDomain(ctx), [ctx]);

  const groups = useMemo(() => {
    const s = q.trim().toLowerCase();
    return V_ORDER.filter((v) => !vf || v === vf).map((v) => ({
      v,
      list: products
        .filter((p) => p.diag.verdict === v && (!s || `${p.product} ${p.sku ?? ''} ${p.buyers.join(' ')}`.toLowerCase().includes(s)))
        .sort((a, b) => stakeOf(b) - stakeOf(a)),
    })).filter((g) => g.list.length);
  }, [products, q, vf]);

  const key = params.get('key');
  const selected = products.find((p) => p.key === key) ?? groups[0]?.list[0] ?? products[0];
  const go = (k: string) => router.replace(productHref(k), { scroll: false });

  return (
    <div className="grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-[84px] lg:max-h-[calc(100vh-110px)] lg:self-start">
        <div className="flex flex-col gap-3">
          <input className="field" type="search" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
          <select className="field" value={vf} onChange={(e) => setVf(e.target.value as Verdict | '')} aria-label="Filter by verdict">
            <option value="">All verdicts</option>
            {V_ORDER.map((v) => <option key={v} value={v}>{VERDICTS[v].label}</option>)}
          </select>
          {/* small screens: a simple picker instead of the long list */}
          <select className="field lg:hidden" value={selected?.key} onChange={(e) => go(e.target.value)} aria-label="Choose a product">
            {groups.flatMap((g) => g.list).map((p) => <option key={p.key} value={p.key}>{p.product} ({VERDICTS[p.diag.verdict].label}, ROAS {F.x(p.roas)})</option>)}
          </select>
        </div>
        <nav aria-label="Products" className="mt-4 hidden overflow-y-auto pr-1 lg:block lg:max-h-[calc(100vh-230px)]">
          {groups.map((g) => (
            <div key={g.v} className="mb-5">
              <h2 className="mb-1 flex items-center gap-1.5 text-[13px] font-semibold text-ink-2">
                <VerdictIcon v={g.v} className="size-3.5" />{VERDICTS[g.v].label}<span className="t-num ml-auto font-normal text-ink-3">{g.list.length}</span>
              </h2>
              <ul>
                {g.list.map((p) => {
                  const on = p.key === selected?.key;
                  return (
                    <li key={p.key}>
                      <button onClick={() => go(p.key)} aria-current={on ? 'true' : undefined}
                        className={`w-full rounded-md border px-3 py-2 text-left transition-colors ${on ? 'border-yellow/70 bg-raised' : 'border-transparent hover:bg-raised'}`}>
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[14px] font-medium">{p.product}</span>
                          <span className={`t-num shrink-0 text-[13px] ${on ? 'text-yellow' : 'text-ink-2'}`}>{F.x(p.roas)}</span>
                        </span>
                        <MiniRuler roas={p.roas} ctx={ctx} domain={domain} className="mt-2" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {!groups.length && <p className="text-[14px] text-ink-3">No products match.</p>}
        </nav>
      </aside>
      {selected ? <ProductReport p={selected} ctx={ctx} /> : <p className="text-ink-2">No products in this export.</p>}
    </div>
  );
}
