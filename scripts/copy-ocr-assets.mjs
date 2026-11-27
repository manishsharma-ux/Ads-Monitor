// Copies the OCR (Tesseract) and PDF engines into public/ocr so screenshots and PDFs
// can be read fully offline. Runs automatically before `npm run dev` and `npm run build`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public', 'ocr');
const files = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'core/tesseract-core-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'core/tesseract-core-simd-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'core/tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'lang/eng.traineddata.gz'],
  ['node_modules/pdfjs-dist/build/pdf.worker.min.mjs', 'pdf.worker.min.mjs'],
];
let copied = 0;
for (const [from, to] of files) {
  const src = path.join(root, from), dst = path.join(out, to);
  if (!fs.existsSync(src)) { console.warn(`[ocr-assets] missing ${from} — run npm install`); continue; }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const s = fs.statSync(src);
  if (fs.existsSync(dst) && fs.statSync(dst).size === s.size) continue;
  fs.copyFileSync(src, dst);
  copied++;
}
console.log(`[ocr-assets] ${copied ? `copied ${copied} file(s)` : 'up to date'} in public/ocr`);
