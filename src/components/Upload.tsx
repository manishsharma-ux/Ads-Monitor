'use client';
import { useRouter } from 'next/navigation';
import { useFilePicker } from './AppShell';
import { useEngine } from '@/lib/store';

export function UploadPanel({ compact = false }: { compact?: boolean }) {
  const { loadSample, status } = useEngine();
  const picker = useFilePicker();
  const router = useRouter();
  return (
    <div
      className={`panel relative overflow-hidden ${compact ? 'panel-pad' : 'px-6 py-12 sm:px-12 sm:py-16'}`}
      onClick={(e) => { if (e.target === e.currentTarget) picker.open(); }}
    >
      <div className="max-w-[60ch]">
        <h2 className={compact ? 't-head text-[19px]' : 't-display text-[30px] sm:text-[40px]'}>
          {compact ? 'Load an export' : 'Drop your Ads Manager export to see which products to relaunch, fix or stop.'}
        </h2>
        <p className="mt-3 text-[15px] text-ink-2">
          Any format works: CSV or Excel exported from Ads Manager, Google Sheets, Numbers, ODS, JSON, a PDF, or a screenshot of the Ads Manager table.
          Drop files anywhere on this page or paste a screenshot with Ctrl+V (⌘V on a Mac).
          Everything is read inside your browser and never uploaded.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button className="btn btn-ink" onClick={picker.open} disabled={status === 'working'}>Choose files</button>
          <button className="btn" disabled={status === 'working'} onClick={async () => { if (await loadSample()) router.push('/'); }}>
            Try the demo data
          </button>
          {picker.input}
        </div>
      </div>
      {!compact && <ZoneArt />}
    </div>
  );
}

/* Decorative zone strip echoing the ROAS ruler */
function ZoneArt() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute right-10 bottom-10 hidden w-[340px] lg:block">
      <div className="flex h-3 overflow-hidden rounded-full">
        <span className="w-[30%]" style={{ background: 'var(--zone-loss)' }} />
        <span className="w-[28%]" style={{ background: 'var(--zone-ok)' }} />
        <span className="flex-1" style={{ background: 'var(--zone-win)' }} />
      </div>
      <div className="relative mt-2 flex justify-between text-[12px] text-ink-3">
        <span>losing money</span><span>profitable</span><span>winning</span>
      </div>
      <span className="absolute -top-4 left-[78%] h-10 w-[3px] rounded-full bg-ink" />
    </div>
  );
}
