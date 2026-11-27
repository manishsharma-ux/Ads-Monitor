---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: ["src/app/products/page.tsx","src/app/winners/page.tsx","src/app/data/page.tsx"]
---

# Surface brief: ADS Monitor app (Overview, Products, Winners, Data)

Scope: the whole app shell and its four routes. Visitor mode: Operate. Audience: media buyers deciding, product by product, what to relaunch, scale, fix or stop. Constraint: static Next.js export, all data local, simple English with Ads Manager terms.

## Direction contract

THESIS: Every product is an innings chasing the account's target ROAS, and the screen reads like a cricket broadcast's score bug: current ROAS against the target, the chase drawn as a worm. It refuses the SaaS dashboard of a sidebar, a row of KPI tiles and a purple chart.

OWN-WORLD: Pitch-navy ground and panels, angled score-bug strips, teal for the current ROAS and winners, broadcast yellow for the target line, red for losses. Saira at three widths: condensed heavy italic for scores, normal for reading. Data in tabular figures; panels with a slanted right edge; verdict letters like a points table.

STORY: The buyer drops an export, sees in one glance whether the account is ahead of the target, which products are chasing it and which lost, opens one, learns which lever costs the chase, and copies the plan to the team.

FIRST VIEWPORT: Top bar (wordmark, four tabs, file, upload). Full-width score bug: spent and returned, current ROAS (teal), target (yellow, draggable), verdict count. Below, a 1.3 to 1 split: the chase worm (cumulative return against target and break-even across products) and the points table of products by verdict. Primary action: open a product row.

FORM: Required run rate, broadcast score bug; Impeccable's pick, my list position 1. seed:77b09fc309e4adc4

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Signature interaction and motion

Signature: drag the target in the score bug and every product is re-judged live; rows re-sort with a view transition. Motion grammar: on load the score bug wipes in panel by panel from the left (clip wipe, 60 ms stagger) and the scores tick up once; the worm draws itself left to right. Route changes cross-fade with a short slide. Reduced motion: no wipes or ticks, instant state.
