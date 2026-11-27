# ADS Monitor — ROAS doctor for Meta ads

Free, offline tool. **No API, no login, no server.** Open `index.html` in Chrome, drop your Meta Ads Manager export, and get:

- **Overview** — every product on one chart (spend vs ROAS) with a verdict: *Relaunch / Scale / Fix / Stop / Need data*, plus a "What to do first" list.
- **Product doctor** — for any product: funnel health vs your own account, the exact ROAS what-if per lever, ranked problems with "why it happens" + "do this", scaling plan for winners, day-by-day trend, best vs worst ad, and one-click internet research links.
- **Winners DNA** — what your good products have in common (CPM, hook, hold, CTR, conversion, price range, product keywords, launch month, buyer), and which old winners to bring back with an estimate of how much more they could have sold.

## Kaise use karein (how to use)

1. `index.html` double-click karo (Chrome / Edge / Brave).
2. Pehle **"Try sample"** dabao — 20 demo campaigns load honge.
3. Real data ke liye Ads Manager se export karo:
   - Ads Manager → **Campaigns** (ya creative compare karne ke liye **Ads** tab)
   - Date range: **Maximum** (ya last 90 days)
   - **Columns → Customize columns**: Campaign name, Delivery, Starts, Amount spent, Impressions, Reach, Frequency, CPM, Link clicks, CTR (link click-through rate), Landing page views, Adds to cart, Checkouts initiated, Purchases, Purchases conversion value, Purchase ROAS, 3-second video plays, ThruPlays + aapke custom **Hook rate** aur **Hold rate**. Isse "ADS Monitor" naam se preset save kar lo.
   - Optional: **Breakdown → By time → Day** (trend + ad fatigue detection ke liye)
   - **Export → Export table data → .csv / .xlsx**
4. File ko page par drop karo.
5. **Data & settings** mein apna **Break-even ROAS** set karo (= 1 ÷ ads se pehle ka profit margin, e.g. 33% margin → 3.0).

Campaign naam `SKU_Product Name_Buyer_Date` jaisa rakho (e.g. `DEMO1001_Solar Wall Lamp_Riya_4 Oct`) — tool ek SKU ke saare campaigns ko ek product maan ke jodta hai.

## How it thinks

```
ROAS = CTR × Conversion rate × AOV × 1000 ÷ CPM
```

This is an exact identity (it reproduces Meta's ROAS for every row), so the tool can say *exactly* how much ROAS would change if one lever — CPM, CTR, conversion or AOV — reached your account's usual level. Hook rate and hold rate explain *why* CTR or CPM is weak (opening vs video body vs offer). Add-to-cart / checkout columns pinpoint which on-site step loses buyers.

Everything is compared with **your own account** (median product, and your winners), not generic internet benchmarks, because every account's normal is different.

The "how much more could we have sold" number is an **estimate**: it assumes ROAS falls ~16% each time the budget doubles (changeable in settings) and is capped at 10× the spend.

## Files

| Path | What |
|---|---|
| `index.html` | Open this |
| `js/parser.js` | Reads CSV / Excel, auto-detects Meta column names |
| `js/analysis.js` | Diagnosis engine, verdicts, recommendations, winners DNA |
| `js/app.js` | Pages and interactions |
| `js/charts.js` | Small SVG charts |
| `js/sample-data.js` | 20 made-up demo campaigns |
| `lib/xlsx.full.min.js` | SheetJS 0.18.5 (Excel reader, bundled so it works offline) |

Your file is processed only inside the browser tab. The last file is remembered in the browser's local storage on this computer (button "Remove data" clears it).
