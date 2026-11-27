# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A media buying team at an Indian e-commerce / affiliate business that runs Meta (Facebook / Instagram) ads for many single products. Primary users are the buyers who launch and manage campaigns (campaign names carry the buyer's name) and the person who leads them. They work on laptops, usually with Ads Manager open in another tab; phones are for glancing at results, not for the main work.

Their recurring job: after exporting (or screenshotting) the Ads Manager table, decide product by product what to do next — relaunch an old winner, give a running winner more budget, fix a weak lever, or stop spending — and know *why*, in terms they can act on the same day (hook, hold, CTR, CPM, conversion, order value).

## Product Purpose

ADS Monitor turns an Ads Manager export into a per-product diagnosis: a verdict (Relaunch, Scale, Fix, Stop, Need data), the reason, the steps to take, what made past winners work, and how much more a winner could have sold. Success is a buyer making a confident budget or creative decision in minutes instead of eyeballing a 200-row table.

## Positioning

- The diagnosis rests on an exact identity, ROAS = CTR × conversion rate × order value × 1000 ÷ CPM, so "what is fixing this lever worth" is arithmetic on the account's own numbers, not a guess or a generic benchmark.
- Every product is judged against the account's own typical product and its own winners.
- Free, no API keys, no login, no server: everything runs in the browser and the export never leaves the computer.
- Accepts whatever the buyer has: CSV/Excel/ODS/Numbers/JSON/PDF exports or a screenshot of the Ads Manager table (OCR with a review step).

## Operating Context

- Input comes from Meta Ads Manager (Campaigns or Ads tab), often with custom Hook rate / Hold rate columns, date range "Maximum", sometimes a daily breakdown.
- Campaign naming convention: `SKU_Product name_Buyer_Date`; products are grouped by SKU.
- Currency is ₹ (Indian number formatting, lakh / crore).
- Decisions get shared with the team in WhatsApp / Slack ("Copy action plan").
- Buyers research competitors in Meta Ad Library, Amazon, Flipkart, YouTube and Google Trends; the app links out to these.

## Capabilities and Constraints

- Pages: Overview (account summary, verdict triage, spend-vs-ROAS map, product table), Products (per-product report), Winners (what winners share, old winners to bring back, ROAS by price / keyword / month / buyer), Data & settings (upload, export how-to, break-even and target ROAS, column mapping).
- Engine runs in a Web Worker; last export cached in IndexedDB; OCR (Tesseract) and pdf.js load only when needed and are self-hosted.
- Next.js 16 static export, deployed on Vercel; must stay a static site with no backend.
- UI language: simple English using Ads Manager's own terms (ROAS, CPM, CTR, hook rate, hold rate).
- Settings that change judgments: break-even ROAS, target ROAS (auto = account median), minimum spend to judge, scaling assumption, grouping.
- The scaling estimate is a labelled assumption, never presented as a promise.

## Brand Commitments

- Name stays **ADS Monitor**. A new mark and identity are welcome (no company branding).
- Voice: plain, direct, practical, written for buyers; sentence case; numbers always next to their reference ("against your usual …").

## Evidence on Hand

- `src/lib/engine/sample.ts`: 20 made-up demo campaigns (no real business data). No customer logos, testimonials or usage numbers exist; do not invent them.
- Measured: screenshot OCR reads ~95% of numbers right on a real Ads Manager screenshot and flags 10 of 11 misreads.

## Product Principles

1. Verdict first: every screen leads with what to do, then why, then the numbers.
2. Every number stands next to its reference (the account's usual, its winners, break-even, target).
3. Trust is earned by showing the arithmetic, labelling estimates, and never inventing data.
4. Private by construction: nothing leaves the browser.
5. Fast to act: a buyer should reach a decision for a product in a few seconds and be able to share it.

## Accessibility & Inclusion

- Status and verdicts never rely on colour alone (icon + label).
- Readable numbers at laptop distance; respects reduced-motion settings; keyboard reachable.
