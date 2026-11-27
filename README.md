# ADS Monitor

Free ROAS doctor for Meta ads. Drop an Ads Manager export and it tells you, product by product, what to **relaunch, scale, fix or stop**, why, and what to do next. No API, no login, no server: everything runs in your browser and your file never leaves your computer.

## Run it

```bash
npm install        # first time only
npm run dev        # open http://localhost:3000
```

Open `http://localhost:3000/?sample` to load 20 made-up demo campaigns.

To share it with the team, build the static site and host the `out/` folder anywhere (Vercel, Netlify, Cloudflare Pages, or any web server). It is plain HTML/JS, so free hosting is enough.

```bash
npm run build      # creates out/
npm run preview    # serves out/ on http://localhost:3000
```

The older single-file version is still in `legacy/`. Open `legacy/index.html` by double-clicking when there is no internet and no Node.

## Formats it reads

Drop one or several files anywhere on the page, use **Upload export**, or paste with **Ctrl+V / ⌘V**. Several files are merged into one table.

| Format | How |
|---|---|
| CSV, TSV, TXT | Parsed directly (comma, semicolon or tab) |
| Excel (.xlsx, .xlsm, .xlsb, .xls), ODS, Numbers, HTML tables, Excel XML, DBF and other spreadsheets | SheetJS, inside a Web Worker |
| JSON | Plain rows, or Meta Marketing API insights (`actions`, `action_values`, `purchase_roas` are mapped to Ads Manager columns) |
| PDF | Text PDFs are read exactly with pdf.js; scanned pages fall back to OCR |
| Screenshots (PNG, JPG, WebP, GIF, BMP; HEIC in Safari) | OCR with Tesseract, then a **review screen** before anything is analysed |
| Pasted text | Rows copied from Google Sheets / Excel (with the header row) |

### How screenshots are read

1. The image is enlarged and cleaned up (grey-scale, contrast, dark mode inverted).
2. A first OCR pass finds the header row, the columns and the rows.
3. Every number cell is read again on its own, digits only.
4. Ads Manager columns are tied together (spend = impressions × CPM ÷ 1000, revenue = ROAS × spend, spend = results × cost per result, revenue = results × order value), so each row is checked. A misread ₹ sign or digit is corrected when the other columns agree; anything that still doesn't add up is shown **amber** on the review screen, and values worked out from other columns are **blue**.

On a real Ads Manager screenshot (20 campaigns, 220 numbers) 95% of numbers were read right, and 10 of the 11 misreads were highlighted amber. CTR can't be cross-checked, so glance at that column. A screenshot only holds the rows on screen, so for every campaign an export is still better.

The OCR engine (~15 MB) and pdf.js are copied into `public/ocr` by `scripts/copy-ocr-assets.mjs` (runs before `dev` and `build`) and only download when an image or PDF is opened. Nothing is sent to a server.

## Pages

| Page | What it answers |
|---|---|
| Overview | How the whole account is doing, which products to relaunch / scale / fix / stop, the spend-vs-ROAS map, and the full product table |
| Products | One product's report: ROAS ruler, funnel check against your usual and your winners, what each fix is worth, the fixes in order, why a winner worked and how to scale it, day-by-day trend, best vs worst ad, research links |
| Winners | What your winning products have in common, which old winners to bring back, and ROAS by price, product keyword, launch month and buyer |
| Data & settings | Upload, how to export from Ads Manager, break-even / target ROAS, column mapping |

## How it thinks

```
ROAS = CTR × conversion rate × order value × 1000 ÷ CPM
```

This identity reproduces Meta's ROAS exactly, so the tool can say how much ROAS changes if one lever (CPM, CTR, conversion, order value) reaches your account's typical level. Hook and hold rate explain *why* CTR or CPM is weak; add-to-cart and checkout columns show which step on the site loses buyers. Everything is compared with **your own account** (your median product and your winners), not generic benchmarks.

The "how much more could it have sold" number is an estimate: it assumes ROAS falls about 16% each time the budget doubles (changeable in settings) and is capped at 10× the spend.

## Exporting from Ads Manager

1. Ads Manager → Campaigns (or Ads, to compare creatives). Date range: Maximum.
2. Columns → Customize columns: Campaign name, Delivery, Starts, Amount spent, Impressions, Reach, Frequency, CPM, Link clicks, CTR (link click-through rate), Landing page views, Adds to cart, Checkouts initiated, Purchases, Purchases conversion value, Purchase ROAS, 3-second video plays, ThruPlays, plus your custom Hook rate and Hold rate. Save as a preset.
3. Optional: Breakdown → By time → Day (trends and fatigue checks).
4. Export → Export table data → .csv or .xlsx, then drop it on the page.

Name campaigns `SKU_Product name_Buyer_Date` so each product's campaigns are grouped.

## Why it is fast

- Parsing and analysis run in a **Web Worker**, so a large Excel file never freezes the page.
- The spreadsheet reader (SheetJS, ~380 KB) is loaded only inside that worker; the OCR and PDF engines load only when an image or PDF is opened.
- The last export is cached in **IndexedDB**, so reopening the app shows your data instantly.
- Pages are pre-built static HTML (Next.js static export); there is no server round trip.

## Code map

| Path | What |
|---|---|
| `src/lib/engine/parser.ts` | Reads CSV / Excel and detects Meta column names |
| `src/lib/engine/analysis.ts` | Verdicts, fixes, what-ifs, scaling estimate, winners DNA |
| `src/lib/worker/engine.worker.ts` | Runs the engine off the main thread and caches in IndexedDB |
| `src/lib/import/` | Screenshot OCR (`ocr.ts`), PDF (`pdf.ts`), table rebuilding and cross-checks (`layout.ts`) |
| `src/components/ReviewDialog.tsx` | Review screen for screenshots and PDFs |
| `src/lib/store.tsx` | React state shared by all pages |
| `src/components/` | Pages and charts (ROAS ruler, map, trend lines) |
| `src/app/globals.css` | Design tokens: colours, type widths, light and dark |
