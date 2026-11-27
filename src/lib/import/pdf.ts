/* Read tables out of a PDF in the browser (pdf.js, served from /ocr).
   Text PDFs are read exactly; scanned pages fall back to OCR. */
import type { Worker as TWorker } from 'tesseract.js';
import { buildTable, detectLayout, type Extracted, type Word } from './layout';
import { makeWorkers, prepareCanvas, readCanvas, type Progress } from './ocr';

export async function readPdf(buf: ArrayBuffer, name: string, onProgress: Progress): Promise<Extracted[]> {
  onProgress(`Opening ${name}`, 2);
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/ocr/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  const out: Extracted[] = [];
  let header: Word[] | null = null;
  let ocr: TWorker[] | null = null;
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const share = 96 / doc.numPages, p0 = 3 + share * (n - 1);
      onProgress(`Reading page ${n} of ${doc.numPages}`, p0);
      const page = await doc.getPage(n);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const words: Word[] = [];
      let run = 0;
      for (const it of tc.items) {
        run++;
        if (!('str' in it) || !it.str.trim()) continue;
        const [, , , d, x, yBase] = it.transform as number[];
        const hgt = it.height || Math.abs(d) || 10;
        const y1 = vp.height - yBase, y0 = y1 - hgt;
        // split runs into words, spreading the width by character count
        const parts = it.str.split(/(\s+)/);
        const per = it.width / Math.max(1, it.str.length);
        let cx = x;
        for (const part of parts) {
          const w = part.length * per;
          if (part.trim()) words.push({ t: part, x0: cx, x1: cx + w, y0, y1, c: 100, g: run });
          cx += w;
        }
      }

      if (words.length < 15) {
        // scanned page: render it and read it with OCR
        const canvas = document.createElement('canvas');
        const view = page.getViewport({ scale: 3 });
        canvas.width = view.width; canvas.height = view.height;
        await page.render({ canvas, viewport: view }).promise;
        ocr ??= await makeWorkers(2, onProgress);
        out.push(await readCanvas(prepareCanvas(canvas).canvas, ocr, `page ${n}`, onProgress, [p0, p0 + share]));
        continue;
      }

      let layout = detectLayout(words, vp.width);
      if (!layout && header) {
        // later pages often repeat no header: borrow the first page's, placed above this page
        const top = Math.min(...words.map((w) => w.y0));
        const hb = Math.max(...header.map((w) => w.y1));
        const shifted = header.map((w) => ({ ...w, y0: w.y0 - hb + top - 30, y1: w.y1 - hb + top - 30 }));
        layout = detectLayout([...shifted, ...words], vp.width);
        if (layout) words.push(...shifted);
      }
      if (!layout) continue;
      if (!header) header = words.filter((w) => w.y1 <= layout!.headerBottom + 1 && w.y0 >= layout!.headerBottom - layout!.h * 3);
      out.push(await buildTable(words, layout));
    }
  } finally {
    if (ocr) await Promise.all(ocr.map((w) => w.terminate().catch(() => undefined)));
  }
  if (!out.length) throw new Error(`Couldn't find an Ads Manager table in ${name}. Use a PDF that shows the column names (Campaign, Amount spent, Impressions…), or export a CSV instead.`);
  return out;
}
