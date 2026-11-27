/// <reference lib="webworker" />
/* Runs off the main thread: reads spreadsheets / text / JSON, normalises, analyses, caches in IndexedDB.
   The spreadsheet library only lives in this worker, so the page itself stays light.
   (Screenshots and PDFs are read on the page with OCR / pdf.js and arrive here as a ready table.) */
import { read as readXlsx, utils as xlsxUtils } from 'xlsx';
import { mergeTables } from '../import/merge';
import { analyze } from '../engine/analysis';
import { compareModels } from '../engine/compare';
import { hash, setCurrency } from '../engine/format';
import { autoMap, normalize, parseCSV, tableFromRows } from '../engine/parser';
import { SAMPLE_NAME, SAMPLE_PREV_NAME, sampleCurrentCsv, samplePreviousCsv } from '../engine/sample';
import type { Cell, Comparison, EngineState, Mapping, Model, Settings, SnapshotMeta, Table } from '../engine/types';

export type EngineRequest =
  | { id: number; type: 'restore'; settings: Settings }
  | { id: number; type: 'file'; name: string; buf: ArrayBuffer; settings: Settings }
  | { id: number; type: 'files'; files: { name: string; buf: ArrayBuffer }[]; settings: Settings }
  | { id: number; type: 'parse'; files: { name: string; buf: ArrayBuffer }[] }
  | { id: number; type: 'text'; name: string; text: string; settings: Settings }
  | { id: number; type: 'table'; name: string; table: Table; settings: Settings }
  | { id: number; type: 'sample'; settings: Settings }
  | { id: number; type: 'analyze'; settings: Settings; mapping?: Mapping; resetMapping?: boolean }
  | { id: number; type: 'compare'; settings: Settings; compareId: string | null }
  | { id: number; type: 'open'; settings: Settings; snapId: string }
  | { id: number; type: 'forget'; settings: Settings; snapId: string }
  | { id: number; type: 'clear' };

export type EngineResponse =
  | { id: number; ok: true; state?: EngineState | null; tables?: Table[]; ms: number }
  | { id: number; ok: false; error: string };

/* ---------- tiny IndexedDB key/value store ---------- */
const DB = 'ads-monitor', STORE = 'kv';
function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  try {
    const d = await db();
    return await new Promise<T>((res, rej) => {
      const tx = d.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      req.onsuccess = () => res(req.result as T);
      req.onerror = () => rej(req.error);
    });
  } catch {
    return undefined; // private mode / blocked storage: the tool still works, it just won't remember
  }
}
const kvGet = <T,>(k: string) => idb<T>('readonly', (s) => s.get(k));
const kvSet = (k: string, v: unknown) => idb<IDBValidKey>('readwrite', (s) => s.put(v, k)).then((r) => r !== undefined);
const kvDel = (k: string) => idb('readwrite', (s) => s.delete(k));

/* ---------- state kept in the worker ---------- */
let table: Table | null = null;
let fileName = '';
let isSample = false;
let mapping: Mapping | null = null;
let persisted = false;
let currentId: string | null = null;
let compareId: string | null = null;
let noRemember = false; // the current upload was deleted from history on purpose

const sigOf = (headers: string[]) => 'map:' + hash(headers.map((h) => h.toLowerCase()).join('|'));

async function useTable(t: Table, name: string, sample: boolean, save: boolean, id: string | null = null) {
  if (!t.headers.length || !t.rows.length) throw new Error('No rows found in this file. Export the table again from Ads Manager and make sure it is not empty.');
  table = t; fileName = name; isSample = sample; currentId = id; compareId = null; noRemember = false;
  mapping = (await kvGet<Mapping>(sigOf(t.headers))) || autoMap(t.headers);
  persisted = save ? await kvSet('table', { table: t, fileName: name, isSample: sample, id }) : persisted;
}

/* ---------- upload history: every export you load is kept on this computer to compare with later ---------- */
type Entry = SnapshotMeta & { sig: string };
const MAX_HISTORY = 15;
let history: Entry[] | null = null;
const snapCache = new Map<string, Table>();

async function getHistory(): Promise<Entry[]> {
  if (!history) history = (await kvGet<Entry[]>('history')) ?? [];
  return history;
}
async function putHistory(h: Entry[]) { history = h; await kvSet('history', h); }

async function snapTable(id: string): Promise<Table | null> {
  if (snapCache.has(id)) return snapCache.get(id)!;
  const t = await kvGet<Table>('snap:' + id);
  if (t) snapCache.set(id, t);
  return t ?? null;
}

/* Save the loaded table as a history entry (once per distinct table) and mark it as the current one */
async function remember(model: Model, demo = false, savedAt = Date.now()): Promise<string> {
  const t = table!, sig = hash(JSON.stringify(t));
  let h = await getHistory();
  if (!demo) h = h.filter((e) => !e.demo || e.sig === sig); // real data replaces the demo months
  const meta = { savedAt, fileName, range: model.range, spend: model.totals.spend, roas: model.totals.roas, products: model.products.length, ...(demo ? { demo: true } : {}) };
  const same = h.find((e) => e.sig === sig);
  let id: string;
  if (same) { id = same.id; h = [{ ...same, ...meta, savedAt: demo ? same.savedAt : savedAt }, ...h.filter((e) => e !== same)]; }
  else {
    id = savedAt.toString(36) + Math.random().toString(36).slice(2, 6);
    await kvSet('snap:' + id, t);
    snapCache.set(id, t);
    h = [{ id, sig, ...meta }, ...h];
  }
  h.sort((a, b) => b.savedAt - a.savedAt);
  for (const old of h.slice(MAX_HISTORY)) { await kvDel('snap:' + old.id); snapCache.delete(old.id); }
  await putHistory(h.slice(0, MAX_HISTORY));
  currentId = id;
  await kvSet('table', { table: t, fileName, isSample, id });
  return id;
}

/* Which earlier upload to compare with: the one picked, else the newest one older than the current */
function pickCompare(h: Entry[]): Entry | null {
  const cur = h.find((e) => e.id === currentId);
  const pool = h.filter((e) => e.id !== currentId && !!e.demo === !!cur?.demo);
  if (compareId) { const c = pool.find((e) => e.id === compareId); if (c) return c; }
  const older = pool.filter((e) => !cur || endOf(e) < endOf(cur) || (endOf(e) === endOf(cur) && e.savedAt < cur.savedAt));
  return older[0] ?? pool[0] ?? null;
}
const endOf = (e: SnapshotMeta) => (e.range ? +new Date(e.range.to) : e.savedAt);

async function comparison(model: Model, settings: Settings): Promise<Comparison | null> {
  const h = await getHistory();
  const prev = pickCompare(h.slice().sort((a, b) => endOf(b) - endOf(a) || b.savedAt - a.savedAt));
  if (!prev) return null;
  const t = await snapTable(prev.id);
  if (!t) return null;
  const map = (await kvGet<Mapping>(sigOf(t.headers))) || autoMap(t.headers);
  const norm = normalize(t, map);
  if (!norm.rows.length || norm.missing.length) return null;
  // judge the older upload against today's bar, so a verdict only changes when the product changed
  const prevModel = analyze(norm.rows, { ...settings, target: model.ctx.target }, norm.currency);
  setCurrency(model.currency);
  const { sig: _sig, ...meta } = prev;
  void _sig;
  return compareModels(prevModel, model, meta);
}

const EXPORT_HELP = 'Drop a CSV, Excel, Numbers, ODS, JSON, PDF or screenshot of the Ads Manager table.';
const SHEET_EXT = /\.(xlsx|xlsm|xlsb|xls|xla|xlt|ods|fods|numbers|dbf|sylk|slk|dif|prn|wk[1-4]|wq[12]|wb[1-3]|qpw|eth|123)$/i;

/* Catch files that are clearly not tables (e.g. a Word file renamed) with a useful message */
function notATable(name: string, buf: ArrayBuffer): string | null {
  const b = new Uint8Array(buf.slice(0, 8));
  const kind =
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e ? 'an image' :
    b[0] === 0xff && b[1] === 0xd8 ? 'an image' :
    b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 ? 'a PDF' :
    /\.(docx?|pptx?|key|pages|zip|rar|7z|mp4|mov)$/i.test(name) ? 'not a table' : null;
  return kind ? `“${name}” is ${kind} that could not be read as a table. ${EXPORT_HELP}` : null;
}

/* Meta Marketing API style JSON → flat rows with Ads Manager column names */
const PURCHASE = ['omni_purchase', 'purchase', 'offsite_conversion.fb_pixel_purchase', 'onsite_web_purchase'];
const ACTION_COL: [string[], string][] = [
  [PURCHASE, 'Purchases'],
  [['landing_page_view', 'omni_landing_page_view'], 'Landing page views'],
  [['omni_add_to_cart', 'add_to_cart', 'offsite_conversion.fb_pixel_add_to_cart'], 'Adds to cart'],
  [['omni_initiated_checkout', 'initiate_checkout', 'offsite_conversion.fb_pixel_initiate_checkout'], 'Checkouts initiated'],
  [['video_view'], '3-second video plays'],
  [['link_click'], 'Link clicks'],
];
const API_COL: Record<string, string> = {
  campaign_name: 'Campaign name', adset_name: 'Ad set name', ad_name: 'Ad name', spend: 'Amount spent', impressions: 'Impressions',
  reach: 'Reach', frequency: 'Frequency', cpm: 'CPM', inline_link_clicks: 'Link clicks', inline_link_click_ctr: 'CTR (link click-through rate)',
  effective_status: 'Delivery', status: 'Delivery', date_start: 'Starts', created_time: 'Starts', start_time: 'Starts',
};
type Json = Record<string, unknown>;
function pick(list: unknown, types: string[]): string | null {
  if (!Array.isArray(list)) return null;
  for (const t of types) { const a = list.find((x: Json) => x && x.action_type === t) as Json | undefined; if (a) return String(a.value ?? ''); }
  return null;
}
function jsonTable(text: string): Table {
  let j: unknown = JSON.parse(text);
  if (!Array.isArray(j) && j && typeof j === 'object') {
    const o = j as Json;
    j = o.data ?? o.rows ?? o.results ?? o.items ?? Object.values(o).find(Array.isArray);
  }
  if (!Array.isArray(j) || !j.length) throw new Error('This JSON file has no list of rows in it.');
  if (Array.isArray(j[0])) return tableFromRows(j as Cell[][]);
  const daily = (j as Json[]).every((r) => r.date_start && r.date_start === r.date_stop);
  const rows = (j as Json[]).map((o) => {
    const r: Record<string, string> = {};
    for (const [k, v] of Object.entries(o)) {
      if (k === 'actions') { for (const [types, col] of ACTION_COL) { const x = pick(v, types); if (x != null) r[col] = x; } continue; }
      if (k === 'action_values') { const x = pick(v, PURCHASE); if (x != null) r['Purchases conversion value'] = x; continue; }
      if (/purchase_roas$/.test(k)) { const x = pick(v, PURCHASE); if (x != null) r['Purchase ROAS'] = x; continue; }
      if (k === 'video_thruplay_watched_actions') { const x = pick(v, ['video_view']); if (x != null) r['ThruPlays'] = x; continue; }
      if (k === 'date_start' && daily) { r['Day'] = String(v); continue; }
      if (k === 'date_start') { r['Reporting starts'] = String(v); if (!('Starts' in r)) r['Starts'] = String(v); continue; }
      if (k === 'date_stop') { r['Reporting ends'] = String(v); continue; }
      const col = API_COL[k] ?? k;
      if (v && typeof v === 'object') { for (const [k2, v2] of Object.entries(v as Json)) if (typeof v2 !== 'object') r[`${col} ${k2}`] = String(v2 ?? ''); }
      else if (!(col in r)) r[col] = String(v ?? '');
    }
    return r;
  });
  const headers: string[] = [];
  for (const r of rows) for (const k of Object.keys(r)) if (!headers.includes(k)) headers.push(k);
  return { headers, rows: rows.map((r) => headers.map((h) => r[h] ?? '')) };
}

function sheetTable(wbData: Uint8Array | string): Table {
  const wb = typeof wbData === 'string' ? readXlsx(wbData, { type: 'string' }) : readXlsx(wbData, { type: 'array', cellDates: false });
  let best: { t: Table; score: number } | null = null;
  for (const n of wb.SheetNames) {
    const rows = xlsxUtils.sheet_to_json<Cell[]>(wb.Sheets[n], { header: 1, raw: false, defval: '' });
    const t = tableFromRows(rows);
    const score = t.rows.length + (/impressions|amount spent/i.test(t.headers.join('|')) ? 1e6 : 0);
    if (!best || score > best.score) best = { t, score };
  }
  if (!best) throw new Error('This spreadsheet has no sheets.');
  return best.t;
}

export function textTable(text: string): Table {
  const s = text.replace(/^﻿/, '').trim();
  if (!s) throw new Error('The file is empty.');
  if (s[0] === '{' || s[0] === '[') { try { return jsonTable(s); } catch (e) { if (s[0] === '{') throw e; } }
  if (s[0] === '<') return sheetTable(s); // HTML table or Excel XML
  const t = tableFromRows(parseCSV(s));
  if (t.headers.filter((h) => h.trim()).length >= 3) return t;
  try { const t2 = sheetTable(s); if (t2.headers.length > t.headers.length) return t2; } catch { /* keep the CSV reading */ }
  return t;
}

function readFile(name: string, buf: ArrayBuffer): Table {
  const bad = notATable(name, buf);
  if (bad) throw new Error(bad);
  const b = new Uint8Array(buf.slice(0, 4));
  const isZipOrOle = (b[0] === 0x50 && b[1] === 0x4b) || (b[0] === 0xd0 && b[1] === 0xcf);
  const t = SHEET_EXT.test(name) || isZipOrOle ? sheetTable(new Uint8Array(buf)) : textTable(decodeText(buf));
  const cols = t.headers.filter((h) => h.trim()).length;
  if (cols < 3) throw new Error(`“${name}” has only ${cols} column${cols === 1 ? '' : 's'}, so it doesn't look like the Ads Manager table. ${EXPORT_HELP}`);
  return t;
}

function decodeText(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf.slice(0, 2));
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf); // Excel "Unicode text"
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(buf);
  return new TextDecoder('utf-8').decode(buf);
}

async function compute(settings: Settings): Promise<EngineState | null> {
  if (!table || !mapping) return null;
  const norm = normalize(table, mapping);
  setCurrency(norm.currency);
  const model = norm.rows.length && !norm.missing.length ? analyze(norm.rows, settings, norm.currency) : null;
  if (model && !currentId && !isSample && !noRemember) await remember(model);
  let cmp: Comparison | null = null;
  if (model && currentId) { try { cmp = await comparison(model, settings); } catch { cmp = null; } }
  const h = await getHistory();
  return {
    fileName, isSample, headers: table.headers, firstRow: table.rows[0] || [], rowCount: table.rows.length,
    mapping, missing: norm.missing, recommended: norm.recommended, currency: norm.currency, model, persisted,
    history: h.map(({ sig: _s, ...m }) => (void _s, m)), currentId, compareId: cmp?.prev.id ?? null, comparison: cmp,
  };
}

/* The demo loads with an earlier month already in the history */
async function loadSample(settings: Settings) {
  const now = Date.now();
  await useTable(tableFromRows(parseCSV(samplePreviousCsv())), SAMPLE_PREV_NAME, true, false);
  const prevNorm = normalize(table!, mapping!);
  await remember(analyze(prevNorm.rows, settings, prevNorm.currency), true, now - 1000);
  await useTable(tableFromRows(parseCSV(sampleCurrentCsv())), SAMPLE_NAME, true, true);
  const norm = normalize(table!, mapping!);
  await remember(analyze(norm.rows, settings, norm.currency), true, now);
  return compute(settings);
}

async function handle(msg: EngineRequest): Promise<EngineState | null> {
  switch (msg.type) {
    case 'parse':
      return null; // handled in onmessage (returns tables, not state)
    case 'restore': {
      const saved = await kvGet<{ table: Table; fileName: string; isSample: boolean; id?: string | null }>('table');
      if (!saved?.table?.headers) return null;
      persisted = true;
      const h = await getHistory();
      const id = saved.id && h.some((e) => e.id === saved.id) ? saved.id : h.find((e) => e.sig === hash(JSON.stringify(saved.table)))?.id ?? null;
      await useTable(saved.table, saved.fileName, saved.isSample, false, id);
      return compute(msg.settings);
    }
    case 'file':
      await useTable(readFile(msg.name, msg.buf), msg.name, false, true);
      return compute(msg.settings);
    case 'files': {
      const t = mergeTables(msg.files.map((f) => readFile(f.name, f.buf)));
      await useTable(t, msg.files.length > 1 ? `${msg.files.length} files (${msg.files[0].name}, …)` : msg.files[0].name, false, true);
      return compute(msg.settings);
    }
    case 'text': {
      const t = textTable(msg.text);
      if (t.headers.filter((h) => h.trim()).length < 3) throw new Error('The pasted text is not a table. Copy the rows including the header row, or paste a screenshot instead.');
      await useTable(t, msg.name, false, true);
      return compute(msg.settings);
    }
    case 'table':
      await useTable(msg.table, msg.name, false, true);
      return compute(msg.settings);
    case 'sample':
      return loadSample(msg.settings);
    case 'compare':
      compareId = msg.compareId;
      return compute(msg.settings);
    case 'open': {
      const e = (await getHistory()).find((x) => x.id === msg.snapId);
      const t = e && (await snapTable(e.id));
      if (!e || !t) throw new Error('That upload is no longer saved on this computer.');
      await useTable(t, e.fileName, !!e.demo, true, e.id);
      return compute(msg.settings);
    }
    case 'forget': {
      await putHistory((await getHistory()).filter((x) => x.id !== msg.snapId));
      await kvDel('snap:' + msg.snapId);
      snapCache.delete(msg.snapId);
      if (compareId === msg.snapId) compareId = null;
      if (currentId === msg.snapId) { currentId = null; noRemember = true; }
      return table ? compute(msg.settings) : null;
    }
    case 'analyze':
      if (table && msg.resetMapping) { await kvDel(sigOf(table.headers)); mapping = autoMap(table.headers); }
      else if (table && msg.mapping) { mapping = msg.mapping; await kvSet(sigOf(table.headers), mapping); }
      return compute(msg.settings);
    case 'clear':
      table = null; mapping = null; fileName = ''; persisted = false; currentId = null; compareId = null;
      await kvDel('table');
      for (const e of await getHistory()) await kvDel('snap:' + e.id);
      snapCache.clear();
      await putHistory([]);
      return null;
  }
}

self.onmessage = async (e: MessageEvent<EngineRequest>) => {
  const t0 = performance.now();
  try {
    if (e.data.type === 'parse') {
      const tables = e.data.files.map((f) => readFile(f.name, f.buf));
      (self as unknown as Worker).postMessage({ id: e.data.id, ok: true, tables, ms: performance.now() - t0 } satisfies EngineResponse);
      return;
    }
    const state = await handle(e.data);
    (self as unknown as Worker).postMessage({ id: e.data.id, ok: true, state, ms: performance.now() - t0 } satisfies EngineResponse);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id: e.data.id, ok: false, error: err instanceof Error ? err.message : String(err) } satisfies EngineResponse);
  }
};
