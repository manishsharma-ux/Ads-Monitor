import type { Cell, Table } from '../engine/types';

/** Stack several tables (e.g. three screenshots or two CSVs) into one; identical rows are kept once. */
export function mergeTables(tables: Table[]): Table {
  const list = tables.filter((t) => t.headers.length && t.rows.length);
  if (list.length <= 1) return list[0] ?? { headers: [], rows: [] };
  const headers: string[] = [];
  const key = (h: string) => h.trim().toLowerCase();
  for (const t of list) for (const h of t.headers) if (h && !headers.some((x) => key(x) === key(h))) headers.push(h);
  const seen = new Set<string>();
  const rows: Cell[][] = [];
  for (const t of list) {
    const idx = headers.map((h) => t.headers.findIndex((x) => key(x) === key(h)));
    for (const r of t.rows) {
      const row = idx.map((i) => (i >= 0 ? r[i] ?? '' : ''));
      const sig = JSON.stringify(row);
      if (seen.has(sig)) continue;
      seen.add(sig);
      rows.push(row);
    }
  }
  return { headers, rows };
}
