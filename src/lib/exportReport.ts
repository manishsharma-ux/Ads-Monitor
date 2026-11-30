/* Save a report as one long PNG or as A4 PDF pages, entirely in the browser.
   The browser itself draws the page (SVG foreignObject via modern-screenshot), so the Saira
   font, the slanted frames and the charts come out exactly as on screen. Both libraries load
   only when someone clicks Download. Anything marked data-export="skip" is left out. */

export type ReportFormat = 'png' | 'pdf';
export interface ReportMeta { file: string; title: string; note: string }

const SKIP = '[data-export="skip"]';
const MAX_AREA = 16_000_000; // stays under iOS Safari's 16,777,216 px canvas limit
const A4 = { w: 595.28, h: 841.89 }; // points
const PAD = 32, HEAD = 44, FOOT = 30; // css px around the report on each page / picture
const MIN_W = 720; // a phone export is laid out this wide so it reads like a page, not a strip

export async function saveReport(node: HTMLElement, format: ReportFormat, meta: ReportMeta): Promise<Blob> {
  await document.fonts.ready;
  const css = getComputedStyle(document.documentElement);
  const tone = (n: string, d: string) => css.getPropertyValue(n).trim() || d;
  const T = { bg: tone('--pitch', '#08122b'), ink: tone('--ink', '#f3f6ff'), ink3: tone('--ink-3', '#8594c4'), teal: tone('--teal', '#22d3c5'), yellow: tone('--yellow', '#ffc21a'), raised: tone('--raised', '#16295a'), line: tone('--line', '#1f3268') };
  const family = getComputedStyle(node).fontFamily;

  // Lay a copy out off-screen without the skipped parts, so the layout closes up around them
  // (no empty band where the buttons were) and the live page never flickers. Entrance
  // animations are switched off in the copy, or it would be captured mid-wipe.
  const w = Math.max(MIN_W, Math.ceil(node.getBoundingClientRect().width));
  const copy = node.cloneNode(true) as HTMLElement;
  copy.querySelectorAll(SKIP).forEach((e) => e.remove());
  [copy, ...copy.querySelectorAll<HTMLElement>('[style*="view-transition"]')].forEach((e) => e.style.removeProperty('view-transition-name'));
  const holder = document.createElement('div');
  holder.setAttribute('aria-hidden', 'true');
  holder.className = 'export-stage';
  holder.style.cssText = `position:fixed;left:-100000px;top:0;width:${w}px;pointer-events:none`;
  const still = document.createElement('style');
  still.textContent = '.export-stage *, .export-stage *::before, .export-stage *::after { animation: none !important; transition: none !important; }';
  holder.append(still, copy);
  document.body.append(holder);

  const { domToCanvas } = await import('modern-screenshot');
  let shot: HTMLCanvasElement, h: number, breaks: ReturnType<typeof breakPoints>;
  try {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const box = copy.getBoundingClientRect();
    h = Math.ceil(box.height);
    breaks = breakPoints(copy, box.top, h);
    const outerW = w + PAD * 2, outerH = h + PAD * 2 + HEAD;
    const scale = Math.min(3, Math.max(2, 1800 / w), Math.sqrt(MAX_AREA / (outerW * outerH)));
    shot = await domToCanvas(copy, { scale, backgroundColor: T.bg });
  } finally {
    holder.remove();
  }
  const k = shot.width / w; // real pixels per css px
  const outerW = w + PAD * 2, outerH = h + PAD * 2 + HEAD;

  const brand = (g: CanvasRenderingContext2D, width: number, right: string) => {
    g.save(); g.scale(k, k);
    const y = PAD + 14;
    // the score-bug mark: teal parallelogram crossed by the yellow target line
    g.fillStyle = T.raised; roundRect(g, PAD, y - 12, 24, 24, 5); g.fill();
    g.fillStyle = T.teal; g.beginPath(); g.moveTo(PAD + 4.5, y - 4.5); g.lineTo(PAD + 18, y - 4.5); g.lineTo(PAD + 15.75, y + 4.5); g.lineTo(PAD + 4.5, y + 4.5); g.closePath(); g.fill();
    g.strokeStyle = T.yellow; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(PAD + 13.1, y - 7.5); g.lineTo(PAD + 13.1, y + 7.5); g.stroke();
    g.textBaseline = 'middle';
    g.fillStyle = T.ink; g.font = `italic 800 17px ${family}`; g.fontStretch = 'condensed'; g.fillText('ADS Monitor', PAD + 33, y + 1);
    g.fillStyle = T.ink3; g.font = `500 12.5px ${family}`; g.fontStretch = 'normal'; g.textAlign = 'right';
    g.fillText(fit(g, right, width - PAD * 2 - 160), width - PAD, y + 1);
    g.fillStyle = T.line; g.fillRect(PAD, PAD + HEAD - 14, width - PAD * 2, 1);
    g.restore();
  };

  if (format === 'png') {
    const out = canvas(outerW * k, outerH * k);
    const g = out.getContext('2d')!;
    g.fillStyle = T.bg; g.fillRect(0, 0, out.width, out.height);
    brand(g, outerW, meta.note);
    g.drawImage(shot, Math.round(PAD * k), Math.round((PAD + HEAD) * k));
    return toBlob(out, 'image/png');
  }

  // PDF: A4 pages at the report's own width, cut between sections rather than through them.
  const pageW = outerW, pageH = pageW * (A4.h / A4.w);
  const room = pageH - PAD * 2 - HEAD - FOOT;
  const cuts = paginate(breaks, h, room);
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait', compress: true });
  pdf.setProperties({ title: meta.title, creator: 'ADS Monitor' });
  cuts.forEach(([from, to], i) => {
    const page = canvas(pageW * k, pageH * k);
    const g = page.getContext('2d')!;
    g.fillStyle = T.bg; g.fillRect(0, 0, page.width, page.height);
    brand(g, pageW, meta.note);
    const sy = Math.round(from * k), sh = Math.round((to - from) * k);
    g.drawImage(shot, 0, sy, shot.width, sh, Math.round(PAD * k), Math.round((PAD + HEAD) * k), shot.width, sh);
    g.save(); g.scale(k, k);
    g.fillStyle = T.ink3; g.font = `500 11.5px ${family}`; g.textBaseline = 'middle';
    g.textAlign = 'left'; g.fillText(fit(g, meta.title, pageW - PAD * 2 - 90), PAD, pageH - PAD - 4);
    g.textAlign = 'right'; g.fillText(`Page ${i + 1} of ${cuts.length}`, pageW - PAD, pageH - PAD - 4);
    g.restore();
    if (i) pdf.addPage();
    pdf.addImage(page.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, A4.w, A4.h, undefined, 'FAST');
    page.width = page.height = 0; // free the memory before the next page
  });
  return pdf.output('blob');
}

/* Where a page may end: the top of a section or fix card first, then a table or funnel row, list item or paragraph.
   A section's first fix card is left out so its heading never sits alone at the foot of a page. */
function breakPoints(node: HTMLElement, top: number, h: number) {
  const at = (sel: string) => [...node.querySelectorAll<HTMLElement>(sel)]
    .map((e) => Math.round(e.getBoundingClientRect().top - top))
    .filter((y) => y > 0 && y < h);
  return {
    major: [...new Set(at(':scope > *, :scope > div > section, :scope > section > ol > li:not(:first-child)'))].sort((a, b) => a - b),
    minor: [...new Set(at('tr, [role="row"], li, p, h3, dl'))].sort((a, b) => a - b),
  };
}

function paginate({ major, minor }: { major: number[]; minor: number[] }, h: number, room: number): [number, number][] {
  const pages: [number, number][] = [];
  let y = 0;
  while (h - y > room) {
    const limit = y + room;
    const pick = (list: number[], min: number) => list.filter((b) => b > y + room * min && b <= limit).pop();
    const cut = pick(major, 0.45) ?? pick(minor, 0.3) ?? limit;
    pages.push([y, cut]);
    y = cut;
  }
  pages.push([y, h]);
  return pages;
}

function canvas(w: number, h: number) {
  return Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });
}

function toBlob(c: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('Canvas export failed'))), type));
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

/* shorten text with an ellipsis so it never runs into the other side of the line */
function fit(g: CanvasRenderingContext2D, text: string, max: number) {
  if (g.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && g.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}
