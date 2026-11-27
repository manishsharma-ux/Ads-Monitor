/* Read an Ads Manager screenshot in the browser with Tesseract (free, offline; the
   OCR engine is served from /ocr, nothing is uploaded).
   Pass 1 reads the whole image to find the header, columns and rows.
   Pass 2 re-reads every number cell on its own, digits only, which is far more accurate. */
import type { Worker as TWorker } from 'tesseract.js';
import { buildTable, detectLayout, NUMERIC, type Col, type Extracted, type Word } from './layout';

export type Progress = (label: string, pct: number) => void;

const OPTS = { workerPath: '/ocr/worker.min.js', corePath: '/ocr/core', langPath: '/ocr/lang', gzip: true, workerBlobURL: false };

async function bitmapOf(src: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(src);
  } catch {
    throw new Error('This browser cannot open that image format. Save the screenshot as PNG or JPG and try again.');
  }
}

/** Enlarge, grey-scale, fix dark mode and raise contrast: Tesseract reads small UI text much better this way. */
export function prepareCanvas(src: CanvasImageSource & { width: number; height: number }): { canvas: HTMLCanvasElement; scale: number } {
  const scale = src.width < 2200 ? 3 : src.width < 3800 ? 2 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(src.width * scale);
  canvas.height = Math.round(src.height * scale);
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, canvas.width, canvas.height);
  const img = g.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) { const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; d[i] = y; sum += y; }
  const invert = sum / (d.length / 4) < 110; // dark-mode screenshot
  for (let i = 0; i < d.length; i += 4) {
    let y = invert ? 255 - d[i] : d[i];
    y = Math.max(0, Math.min(255, (y - 35) * 1.25));
    d[i] = d[i + 1] = d[i + 2] = y;
  }
  g.putImageData(img, 0, 0);
  return { canvas, scale };
}

function crop(src: HTMLCanvasElement, x: number, y: number, w: number, h: number): HTMLCanvasElement {
  const pad = 14;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)) + pad * 2;
  c.height = Math.max(1, Math.round(h)) + pad * 2;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, x, y, w, h, pad, pad, w, h);
  return c;
}

async function makeWorkers(n: number, onLoad: Progress): Promise<TWorker[]> {
  onLoad('Starting the reader (first time takes a few seconds)', 2);
  const T = await import('tesseract.js');
  return Promise.all(Array.from({ length: n }, () => T.createWorker('eng', T.OEM.LSTM_ONLY, OPTS)));
}

/** OCR one prepared canvas into a table. Shared by screenshots and scanned PDF pages. */
export async function readCanvas(canvas: HTMLCanvasElement, workers: TWorker[], label: string, onProgress: Progress, span: [number, number]): Promise<Extracted> {
  const [p0, p1] = span;
  const mid = p0 + (p1 - p0) * 0.45;
  const w1 = workers[0];
  await w1.setParameters({ tessedit_pageseg_mode: '11' as never, preserve_interword_spaces: '1', user_defined_dpi: '300', tessedit_char_whitelist: '' });
  onProgress(`${label}: finding the table`, p0);
  const ticker = setInterval(() => onProgress(`${label}: finding the table`, Math.min(mid - 1, p0 + (mid - p0) * 0.9)), 1500);
  let words: Word[] = [];
  try {
    const { data } = await w1.recognize(canvas, {}, { blocks: true });
    for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) for (const w of l.words) {
      words.push({ t: w.text, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1, c: w.confidence });
    }
  } finally { clearInterval(ticker); }
  words = words.filter((w) => w.t.trim());

  const layout = detectLayout(words, canvas.width);
  if (!layout) {
    throw new Error(`Couldn't find the Ads Manager table in ${label}. Make sure the column names (Campaign, Amount spent, Impressions…) are visible in the screenshot.`);
  }

  // pass 2: every number cell, digits only
  const cells: { r: number; col: Col }[] = [];
  layout.rows.forEach((_, r) => layout.cols.forEach((col) => { if (NUMERIC.includes(col.kind)) cells.push({ r, col }); }));
  await Promise.all(workers.map((w) => w.setParameters({ tessedit_pageseg_mode: '7' as never, tessedit_char_whitelist: '0123456789.,%', user_defined_dpi: '300' })));
  const results = new Map<string, { text: string; conf: number }>();
  let done = 0, next = 0;
  const h = layout.h;
  await Promise.all(workers.map(async (w) => {
    while (next < cells.length) {
      const { r, col } = cells[next++];
      const row = layout.rows[r];
      const x = Math.max(0, col.left), right = Math.min(canvas.width, col.right);
      const y = Math.max(0, row.top - h * 0.2), bottom = Math.min(canvas.height, row.bottom + h * 0.12);
      if (right - x > 4 && bottom - y > 4) {
        const { data } = await w.recognize(crop(canvas, x, y, right - x, bottom - y));
        results.set(`${r}:${col.kind}`, { text: data.text.trim(), conf: data.confidence });
      }
      done++;
      if (done % 4 === 0) onProgress(`${label}: reading numbers (${done}/${cells.length})`, mid + ((p1 - mid) * done) / cells.length);
    }
  }));
  return buildTable(words, layout, async (r, col) => results.get(`${r}:${col.kind}`) ?? null);
}

export async function readScreenshots(files: Blob[], names: string[], onProgress: Progress): Promise<Extracted[]> {
  const workers = await makeWorkers(2, onProgress);
  try {
    const out: Extracted[] = [];
    for (let i = 0; i < files.length; i++) {
      const bmp = await bitmapOf(files[i]);
      const { canvas } = prepareCanvas(bmp);
      bmp.close();
      const share = 96 / files.length;
      out.push(await readCanvas(canvas, workers, files.length > 1 ? `Screenshot ${i + 1} of ${files.length}` : names[i] || 'the screenshot', onProgress, [3 + share * i, 3 + share * (i + 1)]));
    }
    return out;
  } finally {
    await Promise.all(workers.map((w) => w.terminate().catch(() => undefined)));
  }
}

export { makeWorkers };
