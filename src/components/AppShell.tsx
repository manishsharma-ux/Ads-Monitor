'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useEngine } from '@/lib/store';
import { ReviewDialog } from './ReviewDialog';
import { Icon } from './ui';

const NAV: { href: string; label: string; short?: string }[] = [
  { href: '/', label: 'Overview' },
  { href: '/products', label: 'Products' },
  { href: '/winners', label: 'Winners' },
  { href: '/budget', label: 'Budget' },
  { href: '/changes', label: 'Changes' },
  { href: '/data', label: 'Data & settings', short: 'Data' },
];

/* Every format: spreadsheets, text, JSON, PDF and screenshots. Several files at once are merged. */
export function useFilePicker() {
  const { loadFiles, review } = useEngine();
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const input = (
    <input
      ref={ref} type="file" hidden multiple
      onChange={async (e) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        const isVisual = files.some((f) => f.type.startsWith('image/') || f.type === 'application/pdf' || /\.(pdf|png|jpe?g|webp|gif|bmp|heic)$/i.test(f.name));
        if (files.length && (await loadFiles(files)) && !isVisual && !review) router.push('/');
      }}
    />
  );
  return { open: () => ref.current?.click(), input };
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { state, status, error, dismissError, toast, loadFiles, loadText, lastMs, progress, review } = useEngine();
  const picker = useFilePicker();
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let depth = 0;
    const enter = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); depth++; setDragging(true); } };
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    const leave = () => { depth = Math.max(0, depth - 1); if (!depth) setDragging(false); };
    const drop = async (e: DragEvent) => {
      e.preventDefault(); depth = 0; setDragging(false);
      const files = Array.from(e.dataTransfer?.files ?? []);
      const visual = files.some((f) => f.type.startsWith('image/') || f.type === 'application/pdf');
      if (files.length && (await loadFiles(files)) && !visual) router.push('/');
    };
    // paste a screenshot (or copied table rows) anywhere outside a text field
    const paste = async (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest('input, textarea, select, [contenteditable="true"]'))) return;
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) { e.preventDefault(); await loadFiles(files.map((f, i) => (f.name && f.name !== 'image.png' ? f : new File([f], `Pasted screenshot ${i + 1}.png`, { type: f.type })))); return; }
      const text = e.clipboardData?.getData('text/plain') ?? '';
      if (text.split(/\r?\n/).filter(Boolean).length >= 2 && /[\t,;]/.test(text)) { e.preventDefault(); if (await loadText(text)) router.push('/'); }
    };
    window.addEventListener('paste', paste);
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
      window.removeEventListener('paste', paste);
    };
  }, [loadFiles, loadText, router]);

  const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-pitch/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center gap-x-8 gap-y-1 px-5 pt-3 sm:px-8 md:pt-0">
          <Link href="/" transitionTypes={['nav']} className="flex items-center gap-2.5 no-underline md:py-3.5">
            <Mark />
            <span className="t-display text-[20px]">ADS Monitor</span>
          </Link>
          <nav aria-label="Pages" className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto md:order-none md:w-auto md:self-stretch">
            {NAV.map((n) => {
              const on = active(n.href);
              return (
                <Link
                  key={n.href} href={n.href} transitionTypes={['nav']} aria-current={on ? 'page' : undefined}
                  className={`relative flex items-center px-3 py-3 text-[14.5px] font-semibold whitespace-nowrap no-underline transition-colors ${on ? 'text-ink' : 'text-ink-2 hover:text-ink'}`}
                  style={{ fontStretch: '92%' }}
                >
                  {n.short ? <><span className="sm:hidden">{n.short}</span><span className="hidden sm:inline">{n.label}</span></> : n.label}
                  <span aria-hidden="true" className={`absolute inset-x-2 bottom-0 h-[3px] origin-left bg-yellow transition-transform duration-300 ${on ? 'scale-x-100' : 'scale-x-0'}`} style={{ transitionTimingFunction: 'var(--wipe)' }} />
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-3 md:py-2.5">
            {state && (
              <span className="hidden min-w-0 items-center gap-2 truncate text-[13px] text-ink-2 lg:flex" title={state.fileName}>
                <span aria-hidden="true" className={`size-2 rounded-full ${status === 'working' ? 'animate-pulse bg-yellow' : 'bg-teal'}`} />
                <span className="truncate">{status === 'working' ? (progress ? progress.label : 'Analysing…') : state.fileName}</span>
                {status !== 'working' && lastMs != null && <span className="t-num shrink-0 text-ink-3">{Math.max(1, Math.round(lastMs))} ms</span>}
              </span>
            )}
            <button className="btn btn-primary" onClick={picker.open} disabled={status === 'working'}>
              <Icon name="upload" />
              Upload export
            </button>
            {picker.input}
          </div>
        </div>
      </header>

      {progress && (
        <div role="status" aria-live="polite" className="fixed inset-x-0 top-0 z-40">
          <div className="h-[3px] bg-teal transition-[width] duration-300" style={{ width: `${Math.max(3, progress.pct)}%` }} />
          <div className="mx-auto mt-[70px] w-fit max-w-[92vw] rounded-md border border-line-strong bg-surface px-4 py-2 text-[13.5px] text-ink shadow-[0_10px_30px_rgb(0_0_0/0.45)]">
            {progress.label} <span className="t-num text-teal">{progress.pct}%</span>
          </div>
        </div>
      )}
      {review && <ReviewDialog />}

      {error && (
        <div role="alert" className="slant mx-5 mt-4 flex items-start justify-between gap-4 bg-stop-bg px-5 py-3 text-[14px] text-stop-ink sm:mx-8 xl:mx-auto xl:max-w-[1316px]">
          <span className="flex gap-2"><Icon name="alert" className="mt-0.5 size-4 shrink-0" />{error}</span>
          <button className="shrink-0 font-semibold underline underline-offset-2" onClick={dismissError}>Dismiss</button>
        </div>
      )}

      <main className="mx-auto max-w-[1380px] px-5 pt-7 pb-16 sm:px-8">{children}</main>

      <footer className="mx-auto flex max-w-[1380px] flex-wrap items-center gap-x-3 gap-y-1 px-5 pb-10 text-[13px] text-ink-3 sm:px-8">
        <Mark small />
        Runs entirely in your browser. Your export never leaves this computer.
      </footer>

      {dragging && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="panel panel-pad text-center">
            <div className="t-display text-[26px]">Drop to read it</div>
            <p className="mt-1 text-ink-2">Spreadsheet, PDF or a screenshot of the Ads Manager table</p>
          </div>
        </div>
      )}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center">
        {toast && <div className="wipe flex items-center gap-2 rounded-md bg-teal px-4 py-2 text-[14px] font-semibold text-teal-ink shadow-[0_10px_30px_rgb(0_0_0/0.4)]"><Icon name="check" />{toast}</div>}
      </div>
    </>
  );
}

/* Brand mark: a score bug, the slanted teal score with the yellow target line through it */
export function Mark({ small = false }: { small?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className={small ? 'size-5' : 'size-8'} aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="var(--raised)" />
      <path d="M6 10h18l-3 12H6z" fill="var(--teal)" />
      <path d="M17.5 6v20" stroke="var(--yellow)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
