'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useEngine } from '@/lib/store';
import { ReviewDialog } from './ReviewDialog';

const NAV = [
  { href: '/', label: 'Overview' },
  { href: '/products', label: 'Products' },
  { href: '/winners', label: 'Winners' },
  { href: '/data', label: 'Data & settings' },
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
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur supports-[backdrop-filter]:bg-paper/75">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5 no-underline">
            <Mark />
            <span className="t-display text-[17px]">ADS Monitor</span>
          </Link>
          <nav aria-label="Pages" className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto md:order-none md:w-auto">
            {NAV.map((n) => (
              <Link
                key={n.href} href={n.href} aria-current={active(n.href) ? 'page' : undefined}
                className={`rounded-lg px-3 py-1.5 text-[14px] font-medium whitespace-nowrap no-underline transition-colors ${active(n.href) ? 'bg-ink text-surface' : 'text-ink-2 hover:bg-sunken hover:text-ink'}`}
              >{n.label}</Link>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-3">
            {state && (
              <span className="hidden min-w-0 truncate text-[13px] text-ink-2 lg:inline" title={state.fileName}>
                {status === 'working' ? (progress ? progress.label : 'Analysing…') : state.fileName}
                {status !== 'working' && lastMs != null && <span className="text-ink-3"> ({Math.max(1, Math.round(lastMs))} ms)</span>}
              </span>
            )}
            <button className="btn btn-ink" onClick={picker.open} disabled={status === 'working'}>
              <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true"><path d="M8 11V2.5M4.5 6 8 2.5 11.5 6M3 13.5h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              Upload export
            </button>
            {picker.input}
          </div>
        </div>
      </header>

      {progress && (
        <div role="status" aria-live="polite" className="fixed inset-x-0 top-0 z-40">
          <div className="h-1 bg-relaunch transition-[width] duration-300" style={{ width: `${Math.max(3, progress.pct)}%` }} />
          <div className="mx-auto mt-[66px] w-fit max-w-[92vw] rounded-full bg-ink px-4 py-2 text-[13.5px] text-surface shadow-lg">
            {progress.label} <span className="t-num opacity-70">{progress.pct}%</span>
          </div>
        </div>
      )}
      {review && <ReviewDialog />}

      {error && (
        <div role="alert" className="mx-auto mt-4 flex max-w-[1380px] items-start justify-between gap-4 rounded-xl bg-stop-bg px-5 py-3 text-[14px] text-stop-ink sm:mx-8 xl:mx-auto">
          <span>{error}</span>
          <button className="font-semibold underline" onClick={dismissError}>Dismiss</button>
        </div>
      )}

      <main className="mx-auto max-w-[1380px] px-5 pt-8 pb-16 sm:px-8">{children}</main>

      <footer className="mx-auto max-w-[1380px] px-5 pb-10 text-[13px] text-ink-3 sm:px-8">
        Runs entirely in your browser. Your export never leaves this computer.
      </footer>

      {dragging && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="panel panel-pad t-head text-[18px]">Drop files to analyse them: spreadsheet, PDF or screenshot</div>
        </div>
      )}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center">
        {toast && <div className="rounded-full bg-ink px-4 py-2 text-[14px] text-surface">{toast}</div>}
      </div>
    </>
  );
}

/* Brand mark: three zone bars with a pin — the same motif as the ROAS ruler */
function Mark() {
  return (
    <svg viewBox="0 0 28 28" className="size-7" aria-hidden="true">
      <rect width="28" height="28" rx="8" fill="var(--ink)" />
      <rect x="5" y="16" width="5" height="4" rx="1" fill="var(--stop)" />
      <rect x="11.5" y="16" width="5" height="4" rx="1" fill="var(--fix)" />
      <rect x="18" y="16" width="5" height="4" rx="1" fill="var(--scale)" />
      <path d="M20.5 7v7" stroke="var(--surface)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="20.5" cy="7" r="2.2" fill="var(--surface)" />
    </svg>
  );
}
