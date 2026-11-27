'use client';
import Link from 'next/link';
import type { Model } from '@/lib/engine/types';
import { useEngine } from '@/lib/store';
import { UploadPanel } from './Upload';
import { Loading } from './ui';

/* Shows the page only when an analysed export is ready; otherwise guides the person to load one. */
export function Gate({ children }: { children: (m: Model) => React.ReactNode }) {
  const { state, status } = useEngine();
  if (status === 'booting') return <Loading />;
  if (state?.model) return <>{children(state.model)}</>;
  if (state && !state.model) {
    return (
      <div className="panel panel-pad max-w-[70ch]">
        <h1 className="t-head text-[22px]">The export loaded, but some columns are missing</h1>
        <p className="mt-2 text-ink-2">{state.missing.length ? `Missing: ${state.missing.join(', ')}.` : 'No row has spend or impressions.'} Pick the right columns on the data page.</p>
        <Link href="/data" className="btn btn-primary mt-5 no-underline">Open Data & settings</Link>
      </div>
    );
  }
  return <UploadPanel />;
}
