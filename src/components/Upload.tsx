'use client';
import { useRouter } from 'next/navigation';
import { useFilePicker } from './AppShell';
import { useEngine } from '@/lib/store';
import { Icon } from './ui';

const FORMATS = ['CSV', 'Excel', 'Numbers', 'ODS', 'JSON', 'PDF', 'Screenshot'];

export function UploadPanel({ compact = false }: { compact?: boolean }) {
  const { loadSample, status } = useEngine();
  const picker = useFilePicker();
  const router = useRouter();
  const buttons = (
    <div className="mt-6 flex flex-wrap gap-3">
      <button className="btn btn-primary h-11 px-5 text-[15px]" onClick={picker.open} disabled={status === 'working'}><Icon name="upload" />Choose files</button>
      <button className="btn h-11 px-5 text-[15px]" disabled={status === 'working'} onClick={async () => { if (await loadSample()) router.push('/'); }}>
        Try the demo data
      </button>
      {picker.input}
    </div>
  );

  if (compact) {
    return (
      <div className="panel panel-pad">
        <h2 className="t-head text-[20px]">Load an export</h2>
        <p className="mt-2 text-[14.5px] text-ink-2">Drop files anywhere on the page or paste a screenshot with Ctrl+V (⌘V on a Mac). Everything is read in your browser.</p>
        {buttons}
      </div>
    );
  }

  return (
    <section className="grid items-center gap-10 py-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:py-14">
      <div className="max-w-[60ch]">
        <h1 className="t-display text-[40px] sm:text-[58px]">Every product is chasing your target ROAS. See who is winning.</h1>
        <p className="mt-5 text-[17px] text-ink-2">
          Drop the table you export from Ads Manager, or a screenshot of it. ADS Monitor tells you which products to relaunch, scale, fix or stop, and exactly which lever is costing the chase.
        </p>
        {buttons}
        <ul className="mt-7 flex flex-wrap gap-2" aria-label="Formats it reads">
          {FORMATS.map((f) => <li key={f} className="rounded-md border border-line-strong px-2.5 py-1 text-[12.5px] font-semibold text-ink-2" style={{ fontStretch: '88%' }}>{f}</li>)}
        </ul>
        <p className="mt-4 text-[13.5px] text-ink-3">Paste a screenshot with Ctrl+V (⌘V on a Mac). Your file is read inside this browser and never uploaded.</p>
      </div>
      <DemoBug />
    </section>
  );
}

/* What the read-out looks like: a still of the score bug with demo numbers */
function DemoBug() {
  const seg = (i: number) => ({ ['--i' as string]: i + 2 });
  return (
    <figure aria-label="Example: a score bug with demo numbers" className="select-none">
      <div className="grid grid-cols-[1.5fr_1fr_1fr] gap-[3px] [clip-path:polygon(0_0,100%_0,calc(100%-18px)_100%,0_100%)]">
        <div className="wipe bg-raised px-5 py-4" style={seg(0)}>
          <div className="text-[12px] font-semibold text-ink-2">Spent, returned</div>
          <div className="t-score mt-1 text-[30px]">₹1.12 L <span className="text-teal">₹11.7 L</span></div>
        </div>
        <div className="wipe bg-teal px-4 py-4 text-teal-ink" style={seg(1)}>
          <div className="text-[12px] font-semibold opacity-80">Current ROAS</div>
          <div className="t-score mt-1 text-[34px]">10.43</div>
        </div>
        <div className="wipe bg-yellow px-4 py-4 pr-7 text-yellow-ink" style={seg(2)}>
          <div className="text-[12px] font-semibold opacity-80">Target</div>
          <div className="t-score mt-1 text-[34px]">8.00</div>
        </div>
      </div>
      <ol className="mt-3 grid gap-[3px]">
        {[
          ['Solar Wall Lamp', '26.57', 'Scale', 'bg-scale-bg text-scale-ink'],
          ['Foldable Laptop Stand', '16.59', 'Relaunch', 'bg-relaunch-bg text-relaunch-ink'],
          ['Electric Lunch Box', '4.23', 'Fix CTR', 'bg-fix-bg text-fix-ink'],
          ['Waterproof Shoe Covers', '0.31', 'Stop', 'bg-stop-bg text-stop-ink'],
        ].map(([n, r, v, c], i) => (
          <li key={n} className="wipe grid grid-cols-[minmax(0,1fr)_64px_92px] items-center gap-3 bg-surface px-4 py-2.5" style={seg(3 + i)}>
            <span className="truncate text-[14px] font-semibold">{n}</span>
            <span className="t-big text-right text-[17px]">{r}</span>
            <span className={`rounded-[5px] px-2 py-0.5 text-center text-[12.5px] font-semibold ${c}`}>{v}</span>
          </li>
        ))}
      </ol>
      <figcaption className="mt-2 text-[12.5px] text-ink-3">Demo numbers</figcaption>
    </figure>
  );
}
