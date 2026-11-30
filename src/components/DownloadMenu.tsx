'use client';
import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import type { ReportFormat, ReportMeta } from '@/lib/exportReport';
import { download } from '@/lib/plan';
import { useEngine } from '@/lib/store';
import { Icon } from './ui';

const OPTIONS: { f: ReportFormat; label: string; sub: string }[] = [
  { f: 'png', label: 'Image (PNG)', sub: 'One long picture for WhatsApp' },
  { f: 'pdf', label: 'PDF (A4 pages)', sub: 'For email or printing' },
];

/* "Download" with a two-item menu: the report as one picture, or as A4 PDF pages. */
export function DownloadMenu({ target, meta }: { target: RefObject<HTMLElement | null>; meta: ReportMeta }) {
  const { notify } = useEngine();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<ReportFormat | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    items.current[0]?.focus();
    const away = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const keys = (e: React.KeyboardEvent) => {
    const list = items.current.filter(Boolean) as HTMLButtonElement[];
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); btn.current?.focus(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
    } else if (e.key === 'Tab') setOpen(false);
  };

  const save = async (f: ReportFormat) => {
    setOpen(false);
    btn.current?.focus();
    if (!target.current) return;
    setBusy(f);
    try {
      const { saveReport } = await import('@/lib/exportReport');
      const blob = await saveReport(target.current, f, meta);
      download(`${meta.file}.${f}`, blob);
      notify(f === 'png' ? 'Report saved as an image' : 'Report saved as a PDF');
    } catch (err) {
      console.error(err);
      notify('Could not make the file here. Try again, or use Chrome on a computer.');
    } finally { setBusy(null); }
  };

  return (
    <div ref={wrap} className="relative" onKeyDown={keys}>
      <button ref={btn} className="btn" onClick={() => setOpen((o) => !o)} disabled={!!busy} aria-busy={!!busy}
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}>
        <Icon name="download" />
        {busy ? `Making ${busy === 'png' ? 'image' : 'PDF'}…` : 'Download'}
        {!busy && <Icon name="chevron-down" className="-mr-1 size-3.5 text-ink-2" />}
      </button>
      {open && (
        <div id={id} role="menu" aria-label="Download this report"
          className="absolute right-0 top-[calc(100%+6px)] z-30 flex w-[248px] flex-col rounded-lg border border-line-strong bg-surface p-1.5 shadow-[0_10px_30px_rgb(0_0_0/0.45)]">
          {OPTIONS.map((o, i) => (
            <button key={o.f} ref={(el) => { items.current[i] = el; }} role="menuitem" onClick={() => save(o.f)}
              className="flex flex-col items-start rounded-md px-3 py-2 text-left transition-colors hover:bg-raised focus-visible:bg-raised">
              <span className="text-[14px] font-semibold">{o.label}</span>
              <span className="text-[12.5px] text-ink-2">{o.sub}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
