'use client';
import { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { setCurrency } from './engine/format';
import type { EngineState, FieldKey, Product, Settings, Table } from './engine/types';
import type { CellFlag } from './import/layout';
import type { EngineRequest, EngineResponse } from './worker/engine.worker';

export const DEFAULT_SETTINGS: Settings = { breakEven: 3, target: '', minSpend: 2000, decay: 0.25, country: 'IN', groupBy: 'product' };

type Status = 'booting' | 'ready' | 'working';
type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type Req = DistOmit<EngineRequest, 'id'>;

export interface Review {
  name: string;
  table: Table;
  flags: CellFlag[][];
  previews: string[]; // object URLs of the screenshots, to compare against
}

const isImage = (f: File) => f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|avif|heic|heif|tiff?)$/i.test(f.name);
const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

/* stack extracted tables (with their per-cell flags) into one */
function stack(parts: { table: Table; flags?: CellFlag[][] }[]): { table: Table; flags: CellFlag[][] } {
  const headers: string[] = [];
  const key = (h: string) => h.trim().toLowerCase();
  for (const p of parts) for (const h of p.table.headers) if (h && !headers.some((x) => key(x) === key(h))) headers.push(h);
  const rows: Table['rows'] = [], flags: CellFlag[][] = [], seen = new Set<string>();
  for (const p of parts) {
    const idx = headers.map((h) => p.table.headers.findIndex((x) => key(x) === key(h)));
    p.table.rows.forEach((r, ri) => {
      const row = idx.map((i) => (i >= 0 ? r[i] ?? '' : ''));
      const sig = JSON.stringify(row);
      if (seen.has(sig)) return;
      seen.add(sig);
      rows.push(row);
      flags.push(idx.map((i) => (i >= 0 ? p.flags?.[ri]?.[i] ?? null : null)));
    });
  }
  return { table: { headers, rows }, flags };
}

interface EngineApi {
  status: Status;
  progress: { label: string; pct: number } | null;
  review: Review | null;
  loadFiles: (files: File[]) => Promise<boolean>;
  loadText: (text: string) => Promise<boolean>;
  confirmReview: (table: Table) => Promise<boolean>;
  cancelReview: () => void;
  state: EngineState | null;
  error: string;
  lastMs: number | null;
  settings: Settings;
  byKey: Map<string, Product>;
  loadFile: (f: File) => Promise<boolean>;
  loadSample: () => Promise<boolean>;
  updateSettings: (patch: Partial<Settings>, opts?: { animate?: boolean; quiet?: boolean }) => void;
  updateMapping: (key: FieldKey, header: string) => void;
  resetMapping: () => void;
  clear: () => void;
  setCompare: (id: string) => void;
  openSnapshot: (id: string) => Promise<boolean>;
  forgetSnapshot: (id: string) => void;
  dismissError: () => void;
  toast: string;
  notify: (msg: string) => void;
}

const Ctx = createContext<EngineApi | null>(null);

function readSettings(): Settings {
  try {
    const raw = localStorage.getItem('adsmon.settings');
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
  } catch { return DEFAULT_SETTINGS; }
}

export function EngineProvider({ children }: { children: React.ReactNode }) {
  const worker = useRef<Worker | null>(null);
  const pending = useRef(new Map<number, (r: EngineResponse) => void>());
  const seq = useRef(0);
  const [status, setStatus] = useState<Status>('booting');
  const [state, setState] = useState<EngineState | null>(null);
  const [error, setError] = useState('');
  const [lastMs, setLastMs] = useState<number | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [toast, setToast] = useState('');
  const [progress, setProgress] = useState<{ label: string; pct: number } | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [importing, setImporting] = useState(false);
  const settingsRef = useRef(settings);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2400);
  }, []);

  const call = useCallback((req: Req, opts: { animate?: boolean } = {}): Promise<EngineResponse> => {
    const w = worker.current;
    if (!w) return Promise.resolve({ id: -1, ok: false, error: 'The engine is still starting. Try again in a second.' });
    const id = ++seq.current;
    setStatus('working');
    return new Promise((resolve) => {
      pending.current.set(id, (r) => {
        if (r.ok) {
          if (r.state !== undefined) {
            if (r.state) setCurrency(r.state.currency);
            // re-judging after a settings change animates rows into their new places
            if (opts.animate) startTransition(() => setState(r.state ?? null)); else setState(r.state);
            setLastMs(r.ms);
          }
          setError('');
        } else setError(r.error);
        if (pending.current.size === 0) setStatus('ready');
        resolve(r);
      });
      const transfer = 'buf' in req ? [req.buf] : [];
      w.postMessage({ ...req, id }, transfer);
    });
  }, []);

  useEffect(() => {
    const w = new Worker(new URL('./worker/engine.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    w.onmessage = (e: MessageEvent<EngineResponse>) => {
      const cb = pending.current.get(e.data.id);
      pending.current.delete(e.data.id);
      cb?.(e.data);
    };
    w.onerror = (e) => {
      e.preventDefault();
      pending.current.clear();
      setError('The analysis engine stopped unexpectedly. Reload the page and drop the file again.');
      setStatus('ready');
    };
    const s = readSettings();
    settingsRef.current = s;
    setSettings(s);
    // ?sample in the URL opens the demo data (handy for sharing a demo link)
    const wantSample = /[?&]sample\b/.test(window.location.search);
    call(wantSample ? { type: 'sample', settings: s } : { type: 'restore', settings: s }).then(() => setStatus('ready'));
    return () => {
      // Requests sent to this worker will never be answered once it is gone; forget them,
      // otherwise the app stays stuck in "Analysing…" (happens in dev, where effects run twice).
      w.terminate();
      worker.current = null;
      pending.current.clear();
    };
  }, [call]);

  const loadFile = useCallback(async (f: File) => {
    const buf = await f.arrayBuffer();
    const r = await call({ type: 'file', name: f.name, buf, settings: settingsRef.current });
    if (r.ok) notify(r.state?.model ? `Loaded ${r.state.rowCount.toLocaleString('en-IN')} rows` : 'Loaded. Check the column mapping');
    return r.ok;
  }, [call, notify]);

  /* Any format: spreadsheets go to the worker; screenshots and PDFs are read here first and shown for review */
  const loadFiles = useCallback(async (files: File[]) => {
    if (!files.length) return false;
    const visual = files.filter((f) => isImage(f) || isPdf(f));
    const sheets = files.filter((f) => !visual.includes(f));
    if (!visual.length) {
      if (sheets.length === 1) return loadFile(sheets[0]);
      const list = await Promise.all(sheets.map(async (f) => ({ name: f.name, buf: await f.arrayBuffer() })));
      const r = await call({ type: 'files', files: list, settings: settingsRef.current });
      if (r.ok) notify(`Loaded ${sheets.length} files`);
      return r.ok;
    }
    setImporting(true);
    setError('');
    try {
      const onProgress = (label: string, pct: number) => setProgress({ label, pct: Math.round(pct) });
      const parts: { table: Table; flags?: CellFlag[][] }[] = [];
      const images = visual.filter(isImage);
      if (images.length) {
        const { readScreenshots } = await import('./import/ocr');
        (await readScreenshots(images, images.map((f) => f.name), onProgress)).forEach((x) => parts.push(x));
      }
      for (const f of visual.filter(isPdf)) {
        const { readPdf } = await import('./import/pdf');
        (await readPdf(await f.arrayBuffer(), f.name, onProgress)).forEach((x) => parts.push(x));
      }
      if (sheets.length) {
        const list = await Promise.all(sheets.map(async (f) => ({ name: f.name, buf: await f.arrayBuffer() })));
        const r = await call({ type: 'parse', files: list });
        if (r.ok && r.tables) r.tables.forEach((t) => parts.push({ table: t }));
        else if (!r.ok) return false;
      }
      const merged = stack(parts);
      if (!merged.table.rows.length) throw new Error('No campaign rows were found. Make sure the screenshot shows the table rows under the column names.');
      setReview({
        name: files.length > 1 ? `${files.length} files` : files[0].name,
        ...merged,
        previews: images.map((f) => URL.createObjectURL(f)),
      });
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setProgress(null);
      setImporting(false);
    }
  }, [call, loadFile, notify]);

  const loadText = useCallback(async (text: string) => {
    const r = await call({ type: 'text', name: 'Pasted table', text, settings: settingsRef.current });
    if (r.ok) notify('Pasted table loaded');
    return r.ok;
  }, [call, notify]);

  const closeReview = useCallback(() => {
    setReview((rv) => { rv?.previews.forEach((u) => URL.revokeObjectURL(u)); return null; });
  }, []);

  const confirmReview = useCallback(async (table: Table) => {
    if (!review) return false;
    const r = await call({ type: 'table', name: review.name, table, settings: settingsRef.current });
    if (r.ok) { notify(`Loaded ${table.rows.length} campaigns from ${review.name}`); closeReview(); }
    return r.ok;
  }, [call, closeReview, notify, review]);

  const loadSample = useCallback(async () => {
    const r = await call({ type: 'sample', settings: settingsRef.current });
    if (r.ok) notify('Sample loaded');
    return r.ok;
  }, [call, notify]);

  const updateSettings = useCallback((patch: Partial<Settings>, opts: { animate?: boolean; quiet?: boolean } = {}) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    try { localStorage.setItem('adsmon.settings', JSON.stringify(next)); } catch { /* storage blocked: keep in memory */ }
    call({ type: 'analyze', settings: next }, { animate: opts.animate });
  }, [call]);

  const updateMapping = useCallback((key: FieldKey, header: string) => {
    if (!state) return;
    call({ type: 'analyze', settings: settingsRef.current, mapping: { ...state.mapping, [key]: header } });
  }, [call, state]);

  const resetMapping = useCallback(() => {
    call({ type: 'analyze', settings: settingsRef.current, resetMapping: true }).then((r) => r.ok && notify('Column mapping reset'));
  }, [call, notify]);

  const clear = useCallback(() => { call({ type: 'clear' }).then(() => notify('Data and saved uploads removed')); }, [call, notify]);

  const setCompare = useCallback((id: string) => { call({ type: 'compare', settings: settingsRef.current, compareId: id }); }, [call]);
  const openSnapshot = useCallback(async (id: string) => {
    const r = await call({ type: 'open', settings: settingsRef.current, snapId: id });
    if (r.ok) notify(`Opened ${r.state?.fileName ?? 'the saved upload'}`);
    return r.ok;
  }, [call, notify]);
  const forgetSnapshot = useCallback((id: string) => {
    call({ type: 'forget', settings: settingsRef.current, snapId: id }).then((r) => r.ok && notify('Saved upload deleted'));
  }, [call, notify]);

  const byKey = useMemo(() => new Map((state?.model?.products ?? []).map((p) => [p.key, p])), [state]);

  const api: EngineApi = {
    status: importing && status !== 'booting' ? 'working' : status, progress, review,
    loadFiles, loadText, confirmReview, cancelReview: closeReview,
    state, error, lastMs, settings, byKey, toast, notify,
    loadFile, loadSample, updateSettings, updateMapping, resetMapping, clear,
    setCompare, openSnapshot, forgetSnapshot,
    dismissError: () => setError(''),
  };
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useEngine() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useEngine must be used inside EngineProvider');
  return c;
}
