'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CellFlag } from '@/lib/import/layout';
import { useEngine } from '@/lib/store';

/* After a screenshot or PDF is read, show what came out so the person can check it before it is analysed. */
export function ReviewDialog() {
  const { review, confirmReview, cancelReview, status } = useEngine();
  const router = useRouter();
  const [rows, setRows] = useState<string[][]>(() => review!.table.rows.map((r) => r.map((c) => String(c ?? ''))));
  const [flags, setFlags] = useState<CellFlag[][]>(() => review!.flags.map((r) => [...r]));
  const [showShot, setShowShot] = useState(false);
  const primary = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    primary.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') cancelReview(); };
    window.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', esc); document.body.style.overflow = ''; };
  }, [cancelReview]);

  const counts = useMemo(() => {
    let low = 0, fixed = 0;
    flags.forEach((r) => r.forEach((f) => { if (f === 'low') low++; else if (f === 'fixed') fixed++; }));
    return { low, fixed };
  }, [flags]);

  if (!review) return null;
  const headers = review.table.headers;
  const nameCol = headers.findIndex((h) => /name/i.test(h));

  const edit = (r: number, c: number, v: string) => {
    setRows((rs) => rs.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)));
    setFlags((fs) => fs.map((row, i) => (i === r ? row.map((x, j) => (j === c ? null : x)) : row)));
  };
  const remove = (r: number) => {
    setRows((rs) => rs.filter((_, i) => i !== r));
    setFlags((fs) => fs.filter((_, i) => i !== r));
  };
  const use = async () => {
    if (await confirmReview({ headers, rows })) router.push('/');
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-pitch/80 p-3 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-labelledby="review-title">
      <div className="panel flex max-h-[94vh] w-full max-w-[1400px] flex-col overflow-hidden shadow-2xl">
        <div className="border-b border-line px-5 py-4 sm:px-6">
          <h2 id="review-title" className="t-display text-[24px]">Check what was read from {review.name}</h2>
          <p className="mt-1 max-w-[90ch] text-[14px] text-ink-2">
            {rows.length} campaign{rows.length === 1 ? '' : 's'} found.{' '}
            {counts.low > 0 && <><b className="text-fix">{counts.low} amber cell{counts.low === 1 ? '' : 's'}</b> didn’t add up with the other columns; compare them with your screenshot and correct them. </>}
            {counts.fixed > 0 && <><b className="text-relaunch">{counts.fixed} blue cell{counts.fixed === 1 ? '' : 's'}</b> were corrected using the other columns (for example spend = impressions × CPM ÷ 1000). </>}
            {counts.low === 0 && 'Every row adds up. '}
            Remove any row that isn’t a campaign.
          </p>
          {review.previews.length > 0 && (
            <button className="mt-2 text-[13.5px] font-semibold underline underline-offset-2" onClick={() => setShowShot((s) => !s)} aria-expanded={showShot}>
              {showShot ? 'Hide the screenshot' : 'Show the screenshot to compare'}
            </button>
          )}
        </div>

        {showShot && (
          <div className="max-h-[38vh] shrink-0 overflow-auto border-b border-line bg-sunken p-3">
            {review.previews.map((u, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={u} src={u} alt={`Screenshot ${i + 1}`} className="mb-3 block max-w-none rounded-md border border-line last:mb-0" />
            ))}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th className="l w-8" aria-label="Remove row" />
                {headers.map((h) => <th key={h} className="l">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr key={r}>
                  <td className="l !px-2">
                    <button onClick={() => remove(r)} className="grid size-7 place-items-center rounded-md text-ink-3 hover:bg-stop-bg hover:text-stop-ink" aria-label={`Remove row ${r + 1}`} title="Remove this row">
                      <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                    </button>
                  </td>
                  {row.map((v, c) => {
                    const f = flags[r]?.[c];
                    const tone = f === 'low' ? 'bg-fix-bg border-fix/70 text-fix-ink' : f === 'fixed' ? 'bg-relaunch-bg border-relaunch/60 text-relaunch-ink' : 'bg-transparent border-transparent hover:border-line-strong';
                    return (
                      <td key={c} className="l !p-1">
                        <input
                          value={v} onChange={(e) => edit(r, c, e.target.value)}
                          aria-label={`${headers[c]}, row ${r + 1}${f === 'low' ? ', needs a check' : f === 'fixed' ? ', corrected automatically' : ''}`}
                          className={`t-num h-8 rounded-md border px-2 text-[13.5px] outline-none focus:border-yellow ${tone} ${c === nameCol ? 'w-[340px]' : 'w-[118px] text-right'}`}
                          style={c === nameCol ? { fontStretch: '100%' } : undefined}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4 sm:px-6">
          <p className="text-[13px] text-ink-3">Screenshots only include the rows that were on screen. For every campaign, export the table from Ads Manager.</p>
          <div className="flex gap-3">
            <button className="btn" onClick={cancelReview}>Cancel</button>
            <button ref={primary} className="btn btn-primary" onClick={use} disabled={!rows.length || status === 'working'}>
              Analyse {rows.length} campaign{rows.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
