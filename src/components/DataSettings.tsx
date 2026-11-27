'use client';
import { useRouter } from 'next/navigation';
import { FIELDS } from '@/lib/engine/parser';
import { fmt as F } from '@/lib/engine/format';
import type { FieldGroup, Settings } from '@/lib/engine/types';
import { rangeText } from '@/lib/plan';
import { useEngine } from '@/lib/store';
import { comparable } from './Changes';
import { UploadPanel } from './Upload';
import { SectionHead } from './ui';

const GROUP: Record<FieldGroup, { label: string; cls: string }> = {
  name: { label: 'Needed', cls: 'bg-stop-bg text-stop-ink' },
  required: { label: 'Needed', cls: 'bg-stop-bg text-stop-ink' },
  recommended: { label: 'Recommended', cls: 'bg-fix-bg text-fix-ink' },
  optional: { label: 'Optional', cls: 'bg-test-bg text-test-ink' },
};

export function DataSettings() {
  const { state, settings, updateSettings, updateMapping, resetMapping, clear, status, openSnapshot, forgetSnapshot, setCompare } = useEngine();
  const router = useRouter();
  const history = state?.history ?? [];
  const canCompare = new Set(comparable(history, state?.currentId ?? null).map((h) => h.id));
  const ctx = state?.model?.ctx;
  const nameMapped = !!state && (['campaign', 'adset', 'ad'] as const).some((k) => state.mapping[k]);

  return (
    <div className="flex flex-col gap-10">
      <h1 className="t-display text-[32px] sm:text-[40px]">Data & settings</h1>

      {state && state.missing.length > 0 && (
        <div role="alert" className="slant bg-stop-bg px-5 py-4 text-stop-ink">
          <b>These columns are missing:</b> {state.missing.join(', ')}. Pick them in the column list below, or export again with them ticked.
        </div>
      )}

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <UploadPanel compact />
          {state && (
            <div className="panel panel-pad flex flex-wrap items-center justify-between gap-3 text-[14px]">
              <span>
                <b>{state.fileName}</b>
                <span className="text-ink-2"> has {F.num(state.rowCount)} rows and {state.headers.length} columns{state.model ? `, ${state.model.products.length} products` : ''}.</span>
                {!state.persisted && <span className="block text-ink-3">This browser could not save it, so drop it again next time.</span>}
              </span>
              <button className="btn btn-quiet text-stop-ink" onClick={() => { if (window.confirm('Remove the open export and every saved upload from this computer?')) clear(); }} disabled={status === 'working'}>Remove all data</button>
            </div>
          )}
          {state && state.recommended.length > 0 && (
            <p className="text-[14px] text-ink-2">For a deeper diagnosis, also export: {state.recommended.join('; ')}.</p>
          )}
        </div>

        <div className="panel panel-pad">
          <SectionHead title="How to export from Ads Manager" />
          <ol className="flex list-decimal flex-col gap-2.5 pl-5 marker:font-semibold marker:text-ink-3">
            <li>Open <b>Ads Manager</b> and the <b>Campaigns</b> tab (or the <b>Ads</b> tab to compare creatives).</li>
            <li>Pick a date range such as <b>Last 30 days</b>, and use the same length every time so the <b>Changes</b> page compares like with like. Use <b>Maximum</b> for a one-off look at old winners.</li>
            <li><b>Columns → Customize columns</b>, then tick: Campaign name, Delivery, Starts, Amount spent, Impressions, Reach, Frequency, CPM, Link clicks, CTR (link click-through rate), Landing page views, Adds to cart, Checkouts initiated, Purchases, Purchases conversion value, Purchase ROAS, 3-second video plays, ThruPlays, and your custom Hook rate and Hold rate. Save it as a preset.</li>
            <li>Optional: <b>Breakdown → By time → Day</b> for day-by-day trends and fatigue checks.</li>
            <li>Click <b>Export → Export table data</b> and choose .csv or .xlsx.</li>
            <li>No export handy? A screenshot works too: keep the column names in view, then drop it or paste it with Ctrl/⌘+V. You’ll get a chance to check the numbers before they are analysed.</li>
            <li>Name campaigns like <code className="rounded bg-sunken px-1.5 py-0.5 text-[13px]">SKU_Product name_Buyer_Date</code> so each product’s campaigns are grouped together.</li>
          </ol>
        </div>
      </section>

      {history.length > 0 && (
        <section className="panel">
          <div className="panel-pad pb-0">
            <SectionHead title="Saved uploads" sub="Every export you load is kept in this browser, so the Changes page can compare them. Nothing is uploaded anywhere." />
          </div>
          <div className="scroll-x">
            <table className="tbl">
              <thead><tr><th className="l">Dates or file</th><th>Spend</th><th>ROAS</th><th>Products</th><th className="l">Saved</th><th className="l"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {history.map((h) => {
                  const open = h.id === state?.currentId;
                  const compared = h.id === state?.compareId;
                  return (
                    <tr key={h.id}>
                      <td className="l" style={{ fontStretch: '100%' }}>
                        <span className="block font-semibold">{h.range ? rangeText(h.range) : h.fileName}</span>
                        {h.range && <span className="block max-w-[320px] truncate text-[12px] text-ink-3">{h.fileName}</span>}
                      </td>
                      <td>{F.money(h.spend, { compact: true })}</td>
                      <td>{F.x(h.roas)}</td>
                      <td>{h.products}</td>
                      <td className="l text-ink-2">{new Date(h.savedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td>
                      <td className="l">
                        <span className="flex items-center gap-2">
                          {open ? <span className="rounded-[5px] bg-scale-bg px-2 py-0.5 text-[12.5px] font-semibold text-scale-ink">Open now</span>
                            : <button className="btn h-[32px] px-3 text-[13px]" disabled={status === 'working'} onClick={() => openSnapshot(h.id)}>Open</button>}
                          {compared ? <span className="rounded-[5px] bg-raised px-2 py-0.5 text-[12.5px] font-semibold text-ink-2">Compared with</span>
                            : canCompare.has(h.id) && <button className="btn h-[32px] px-3 text-[13px]" disabled={status === 'working'} onClick={() => { setCompare(h.id); router.push('/changes'); }}>Compare</button>}
                          {!open && <button className="btn btn-quiet h-[32px] px-2 text-[13px] text-ink-2 hover:text-stop-ink" disabled={status === 'working'} onClick={() => forgetSnapshot(h.id)} aria-label={`Delete the upload ${h.range ? rangeText(h.range) : h.fileName}`}>Delete</button>}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="panel panel-pad">
        <SectionHead title="Your numbers" sub="Every product is judged against these. Changes apply instantly." />
        <div className="grid gap-x-10 gap-y-6 md:grid-cols-2 xl:grid-cols-3">
          <NumField label="Break-even ROAS" help="Under this you lose money. It is 1 ÷ your profit margin before ads; a 33% margin gives 3.0."
            value={settings.breakEven} step={0.1} min={0.1} onCommit={(v) => updateSettings({ breakEven: v === '' ? 3 : v })} />
          <NumField label="Target ROAS" help={`Above this a product counts as a winner. Leave it empty to use your account median${ctx ? ` (now ${F.x(ctx.autoTarget)})` : ''}.`}
            value={settings.target} step={0.1} min={0} placeholder={ctx ? `Auto: ${F.x(ctx.autoTarget)}` : 'Auto'} onCommit={(v) => updateSettings({ target: v })} />
          <NumField label="Minimum spend to judge" help="Products that spent less are marked Need data."
            value={settings.minSpend} step={100} min={0} onCommit={(v) => updateSettings({ minSpend: v === '' ? 0 : v })} />
          <Field label="Scaling assumption" help="Used for the room-to-grow estimates and the Budget plan.">
            <select className="field" value={settings.decay} onChange={(e) => updateSettings({ decay: +e.target.value })}>
              <option value={0.35}>Careful: ROAS falls 22% per budget doubling</option>
              <option value={0.25}>Normal: ROAS falls 16% per budget doubling</option>
              <option value={0.15}>Optimistic: ROAS falls 10% per budget doubling</option>
            </select>
          </Field>
          <Field label="Group rows by" help="Product mode merges every campaign of the same SKU into one product.">
            <select className="field" value={settings.groupBy} onChange={(e) => updateSettings({ groupBy: e.target.value as Settings['groupBy'] })}>
              <option value="product">Product (SKU or name from the campaign name)</option>
              <option value="campaign">Each campaign separately</option>
            </select>
          </Field>
          <Field label="Country for research links" help="Two letters, such as IN, US or AE.">
            <input className="field uppercase" maxLength={2} defaultValue={settings.country} key={settings.country}
              onBlur={(e) => { const v = e.target.value.trim().toUpperCase(); if (/^[A-Z]{2}$/.test(v) && v !== settings.country) updateSettings({ country: v }); }} />
          </Field>
        </div>
      </section>

      {state && (
        <section className="panel">
          <div className="panel-pad pb-0">
            <SectionHead
              title="Columns in your file"
              sub="Detected automatically. Fix anything that is wrong; the choice is remembered for files with the same columns."
              right={<button className="btn" onClick={resetMapping}>Detect again</button>}
            />
          </div>
          <div className="scroll-x">
            <table className="tbl">
              <thead><tr><th className="l">What the tool needs</th><th className="l">Column in your file</th><th className="l">First row</th></tr></thead>
              <tbody>
                {FIELDS.map((f) => {
                  const cur = state.mapping[f.key] || '';
                  const i = state.headers.indexOf(cur);
                  return (
                    <tr key={f.key}>
                      <td className="l" style={{ fontStretch: '100%' }}>
                        {f.label}
                        {(() => {
                          const g = f.group === 'name'
                            ? (nameMapped ? { label: 'One of these', cls: 'bg-relaunch-bg text-relaunch-ink' } : { label: 'Needed: one of these', cls: GROUP.name.cls })
                            : GROUP[f.group];
                          return <span className={`ml-2 rounded-full px-2 py-0.5 text-[12px] font-semibold ${g.cls}`}>{g.label}</span>;
                        })()}
                      </td>
                      <td className="l">
                        <select className="field min-w-[240px]" value={cur} onChange={(e) => updateMapping(f.key, e.target.value)} aria-label={f.label}>
                          <option value="">Not in this file</option>
                          {state.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                        </select>
                      </td>
                      <td className="l max-w-[280px] truncate text-ink-2">{i >= 0 ? String(state.firstRow[i] ?? '').slice(0, 60) : ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function Field({ label, help, children }: { label: string; help: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[14px] font-semibold">{label}</span>
      {children}
      <span className="text-[13px] text-ink-3">{help}</span>
    </label>
  );
}

function NumField({ label, help, value, onCommit, step, min, placeholder }: {
  label: string; help: string; value: number | ''; step: number; min: number; placeholder?: string; onCommit: (v: number | '') => void;
}) {
  return (
    <Field label={label} help={help}>
      <input
        className="field t-num" type="number" inputMode="decimal" step={step} min={min} placeholder={placeholder}
        defaultValue={value} key={String(value)}
        onBlur={(e) => { const raw = e.target.value; const v = raw === '' ? '' : +raw; if (v !== value) onCommit(v); }}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      />
    </Field>
  );
}
