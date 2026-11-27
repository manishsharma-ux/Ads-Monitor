---
name: ADS Monitor
description: A cricket broadcast's score bug for Meta ad accounts; every product is an innings chasing the target ROAS.
colors:
  pitch: "#08122b"
  surface: "#0f1d42"
  raised: "#16295a"
  sunken: "#0b1734"
  ink: "#f3f6ff"
  ink-2: "#aab7da"
  ink-3: "#8594c4"
  line: "#1f3268"
  line-strong: "#2d4588"
  teal: "#22d3c5"
  teal-ink: "#04231f"
  yellow: "#ffc21a"
  yellow-lift: "#ffd04d"
  yellow-ink: "#241a00"
  scale: "#22d3c5"
  scale-bg: "#0d3340"
  scale-ink: "#5ff0e3"
  relaunch: "#6e9bff"
  relaunch-bg: "#15295e"
  relaunch-ink: "#a9c3ff"
  fix: "#ff8a3d"
  fix-bg: "#3a2216"
  fix-ink: "#ffb27f"
  fix-on: "#2b1203"
  stop: "#ff5a62"
  stop-bg: "#3a1424"
  stop-ink: "#ff9ba0"
  stop-on: "#2a0509"
  test: "#8594c4"
  test-bg: "#1a2a55"
  test-ink: "#c2cce8"
  zone-loss: "#3b1530"
  zone-ok: "#3a2618"
  zone-win: "#0d3440"
typography:
  score:
    fontFamily: "Saira, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "52px"
    fontWeight: 800
    lineHeight: 0.95
    letterSpacing: "-0.01em"
    fontFeature: "tnum"
    fontVariation: "'wdth' 72"
  display:
    fontFamily: "Saira, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "40px"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.015em"
    fontVariation: "'wdth' 78"
  headline:
    fontFamily: "Saira, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.005em"
    fontVariation: "'wdth' 85"
  strip:
    fontFamily: "Saira, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14.5px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.01em"
    fontVariation: "'wdth' 85"
  figure:
    fontFamily: "Saira, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "22px"
    fontWeight: 750
    fontFeature: "tnum"
    fontVariation: "'wdth' 78"
  body:
    fontFamily: "Saira, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.55
  table:
    fontFamily: "Saira, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
    fontFeature: "tnum"
    fontVariation: "'wdth' 88"
  label:
    fontFamily: "Saira, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.3
rounded:
  pill: "5px"
  tooltip: "6px"
  control: "8px"
  bug-fold: "10px"
  frame: "0px"
  full: "9999px"
spacing:
  bug-seam: "3px"
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  panel-x: "22px"
  panel-y: "20px"
  section: "24px"
  gutter-mobile: "20px"
  gutter: "32px"
components:
  button-primary:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.yellow-ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "38px"
  button-primary-hover:
    backgroundColor: "{colors.yellow-lift}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "38px"
  button-secondary-hover:
    backgroundColor: "{colors.raised}"
  button-quiet:
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "38px"
  field:
    backgroundColor: "{colors.sunken}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "38px"
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.frame}"
    padding: "20px 22px"
  strip:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    typography: "{typography.strip}"
    padding: "3px 22px 3px 12px"
    height: "30px"
  strip-teal:
    backgroundColor: "{colors.teal}"
    textColor: "{colors.teal-ink}"
  scorebug-lead:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    padding: "20px 28px"
  scorebug-score:
    backgroundColor: "{colors.teal}"
    textColor: "{colors.teal-ink}"
    typography: "{typography.score}"
    padding: "20px"
  scorebug-score-losing:
    backgroundColor: "{colors.stop}"
    textColor: "{colors.stop-on}"
  scorebug-target:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.yellow-ink}"
    typography: "{typography.score}"
    padding: "20px"
  verdict-pill-scale:
    backgroundColor: "{colors.scale-bg}"
    textColor: "{colors.scale-ink}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  verdict-pill-relaunch:
    backgroundColor: "{colors.relaunch-bg}"
    textColor: "{colors.relaunch-ink}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  verdict-pill-fix:
    backgroundColor: "{colors.fix-bg}"
    textColor: "{colors.fix-ink}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  verdict-pill-stop:
    backgroundColor: "{colors.stop-bg}"
    textColor: "{colors.stop-ink}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  verdict-pill-test:
    backgroundColor: "{colors.test-bg}"
    textColor: "{colors.test-ink}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  verdict-letter:
    backgroundColor: "{colors.scale-bg}"
    textColor: "{colors.scale-ink}"
    typography: "{typography.score}"
    size: "22px"
  issue-badge-fix:
    backgroundColor: "{colors.fix}"
    textColor: "{colors.fix-on}"
    rounded: "{rounded.tooltip}"
    typography: "{typography.score}"
    size: "36px"
  issue-badge-critical:
    backgroundColor: "{colors.stop}"
    textColor: "{colors.stop-on}"
    rounded: "{rounded.tooltip}"
    typography: "{typography.score}"
    size: "36px"
  nav-tab:
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    padding: "12px"
  nav-tab-active:
    textColor: "{colors.ink}"
  toast:
    backgroundColor: "{colors.teal}"
    textColor: "{colors.teal-ink}"
    rounded: "{rounded.tooltip}"
    padding: "8px 16px"
---

# Design System: ADS Monitor

## Overview

**Creative North Star: "Required Run Rate"**

ADS Monitor reads like the score bug on a night cricket broadcast. The ground is a deep pitch navy; the account's state sits in one full-width angled bar where the current ROAS is a teal block, the target is a broadcast-yellow block the buyer can drag, and the verdict count closes the bar. Every product is an innings chasing that target, drawn as a worm against the yellow "needed" line. The system is dark, dense and figure-led: numbers are the loudest thing on screen, set in a condensed heavy italic like stadium scoreboard digits, and everything else steps back into tinted navy.

Density is operator-grade. Panels are broadcast frames on the pitch: square-cornered navy frames whose whole right edge is cut on a 16px slant with a drawn diagonal, titled by a short slanted broadcast strip rather than a heading block; tables run tabular figures at a slightly narrowed width so long rows of money fit. Colour is semantic before it is decorative: teal means the score and winners, yellow means the target and the one primary action, red means a lost chase, and each verdict owns a dim fill plus a bright ink. Motion is a single authored moment, the score bug wiping in panel by panel and the scores ticking up once, plus a short yellow sting on any verdict count that changes when the target is dragged; all of it is removed under reduced motion.

The world refuses the SaaS dashboard: no sidebar, no row of identical KPI tiles, no purple chart.

**Key Characteristics:**
- One family, Saira, used at three widths through its `wdth` axis: condensed heavy italic for scores, narrow italic for headings and strips, normal width for reading.
- A full-width score bug with a slanted right end is the page's anchor on every route that has a score.
- Teal = score / winners, yellow = target / primary action, red = losing; verdict colour never travels without its icon and label.
- Flat, tonally layered navy surfaces; shadows only on things that float.
- Slants are the recurring silhouette: strip ends, the score bug end, the slanted right edge of every panel and tinted callout, and the verdict-letter chip.

## Colors

A night-broadcast palette: tinted navy neutrals, two broadcast accents with strictly separate jobs, and a five-verdict semantic set built as dim-fill / bright-ink pairs.

### Primary
- **Score Teal** (`teal`): the current ROAS block in the score bug, the "Returned" worm line and its 8% area fill, the teal section strip on the chase panel, the file-loaded status dot, progress bar and success toast. Text on it is **Deep Reef** (`teal-ink`).

### Secondary
- **Broadcast Yellow** (`yellow`): the target. The target block in the score bug, the dashed "Needed for target" worm line, the target tick on every mini ruler, the active-tab underline, the primary button, focus outlines, text selection and the caret. Hover lifts to **Floodlight Yellow** (`yellow-lift`). Text on it is **Night Umber** (`yellow-ink`).

### Tertiary (verdicts)
Each verdict is a triple: a solid mark colour (dots, chart points, bars), a dim fill (`-bg`) for pills and callouts, and a bright ink (`-ink`) for text on that fill or on navy. Fix and Stop, the two verdicts that also appear as solid blocks, add a dark on-fill ink (`-on`).
- **Scale** (`scale`, `scale-bg`, `scale-ink`): running winners; shares Score Teal on purpose.
- **Relaunch Blue** (`relaunch`, `relaunch-bg`, `relaunch-ink`): switched-off winners.
- **Fix Orange** (`fix`, `fix-bg`, `fix-ink`, `fix-on`): one or two weak levers; also the "weak" metric cell tint. **Kiln Brown** (`fix-on`) is the text on a solid Fix Orange fill (numbered fix badges).
- **Stop Red** (`stop`, `stop-bg`, `stop-ink`, `stop-on`): losing money; the break-even dotted worm line, the losing score-bug block, critical fix badges, error banners and "very weak" cells. **Oxblood** (`stop-on`) is the text on a solid Stop Red fill.
- **Need-data Slate** (`test`, `test-bg`, `test-ink`): too little spend to judge.
- **ROAS zones** (`zone-loss`, `zone-ok`, `zone-win`): the three bands of every ruler (below break-even, profitable, above target).

### Neutral
- **Pitch Navy** (`pitch`): page ground, sticky top bar at 85% with blur, html and scrollbar track. The body adds a faint teal radial glow at the top right (7% teal, 1200 by 500px).
- **Panel Navy** (`surface`): panels, table headers, secondary buttons, tooltip borders sit on it.
- **Raised Navy** (`raised`): hover rows, default strips, the score bug's lead block, the mark's tile.
- **Well Navy** (`sunken`): input wells and empty tracks.
- **Floodlight White** (`ink`), **Mist** (`ink-2`, secondary text and table headers), **Dusk** (`ink-3`, tertiary text, axis labels, placeholders; holds 4.5:1 on panels).
- **Seam** (`line`) for panel borders and row rules; **Seam Strong** (`line-strong`) for control borders, header rules and scrollbar thumbs.

### Named Rules
**The Two Accents Rule.** Teal is the score, yellow is the target. Never swap them, never use yellow for a winner or teal for a goal, and never add a third broadcast accent.

**The Ink-Rides-With-Fill Rule.** Text on a coloured fill always uses that colour's paired ink (`teal-ink` on teal, `yellow-ink` on yellow, `stop-on` on solid stop, `fix-on` on solid fix, `<verdict>-ink` on `<verdict>-bg`), never white.

**The Icon-And-Label Rule.** A verdict colour is never the only carrier of meaning: pills, legends and flags always show the icon and the word.

## Typography

**Display Font:** Saira (variable `wdth` axis, normal and italic, self-hosted via next/font) with system-ui fallback
**Body Font:** Saira at normal width
**Label/Mono Font:** none; figures use Saira with tabular numerals

**Character:** One sporty grotesque stretched three ways. The condensed heavy italic is the scoreboard; the narrow italic is the commentator's caption; the normal width is the plain-English explanation underneath.

### Hierarchy
- **Score** (800 italic, `wdth` 72, 44px mobile / 52px desktop in the score bug, 30-40px for secondary scores, 26px mobile / 30px desktop in the required-rate line, 18-24px for verdict tally counts, line-height 0.95, tabular): ROAS and money totals in score bugs and product reports; also the verdict letter (14px) and fix badge numbers (20px).
- **Display** (800 italic, `wdth` 78, 32px mobile / 40-42px desktop, line-height 1.02, balanced): page titles and product names; the wordmark at 20px.
- **Headline** (700 italic, `wdth` 85, 17-22px, line-height 1.15): sub-section and card headings.
- **Strip** (700 italic, `wdth` 85, 14.5px, +0.01em): section titles on broadcast strips.
- **Figure** (750 italic, `wdth` 78, 17-22px, tabular): inline ROAS in point-table rows and stat lists.
- **Body** (400, 15px, line-height 1.55, `text-wrap: pretty`): reading text; lead paragraphs 16-17px; held to 70-80ch.
- **Table** (400, `wdth` 88, 13.5px, tabular; headers 600 at 12.5px in Mist).
- **Label** (600, 12-13px, sentence case): segment labels, flags, legends, axis captions.

### Named Rules
**The Three Widths Rule.** Width and italic carry hierarchy, not new families. Scores are condensed and italic, headings narrow and italic, reading text normal and upright. Never add a second typeface.

**The Tabular Figures Rule.** Every number that can be compared (scores, table cells, axis ticks, status timings) uses tabular numerals.

**The Sentence Case Rule.** Labels and strips are sentence case at normal tracking; nothing in the system is set in spaced uppercase.

## Layout

A single centred column, max 1380px, with 20px side gutters on mobile and 32px from 640px up; main content starts 28px below the sticky top bar and ends 64px above the footer. Sections stack with a 24px gap.

The score bug runs full width at the top of scored routes. On desktop (768px+) it is a four-segment row at 1.9 : 1 : 1.2 : 1.7 (lead, score, target, verdicts) separated by 3px seams of pitch; on mobile it folds to a 10px-rounded two-column grid with the lead and verdict segments spanning both columns. The Overview verdict tally shows its spend bars only from 1280px; below that it is a single wrapping line of icon, count and label.

Below it, content pairs into asymmetric splits at 1280px: 1.3 : 1 on Overview (chase worm and points table; the points table moves above the chase below 1280px, and the chase panel lets the worm fill the height left beside the table, minimum 300px), 3 : 2 on a product report, 1.4 : 1 on Winners, with 24px gaps; everything stacks to one column below. Panels pad 20px by 22px, 16px under 640px. Wide tables scroll horizontally inside their panel with sticky headers. The top bar wraps on mobile so the tabs become a horizontally scrolling row under the wordmark and upload button.

## Elevation & Depth

Flat and tonal. Depth comes from stepping navy values (pitch, then well, panel, raised) and 1px seams, not shadows. Panels sit on the pitch with a Seam border and no shadow. Shadows appear only on elements that float above the page.

### Shadow Vocabulary
- **Float** (`box-shadow: 0 10px 30px rgb(0 0 0 / 0.45)`; toast uses 0.4): progress readout and success toast.
- **Tip** (`box-shadow: 0 8px 24px rgb(0 0 0 / 0.45)`): chart tooltips.
- **Thumb** (`box-shadow: 0 1px 3px rgb(0 0 0 / 0.35)`): the target slider thumb.

### Named Rules
**The Flat-Until-Floating Rule.** Anything in the document flow is flat. A shadow means the element is overlaid and temporary.

## Shapes

Square frames with slanted right edges, soft small parts. Every `.panel` is square-cornered with a 1px Seam border on top, left and bottom and no right border; its whole right edge is cut on a 16px slant (`clip-path: polygon(0 0, 100% 0, calc(100% - 16px) 100%, 0 100%)`) and the diagonal is redrawn by `::after` as a 1.5px Seam Strong line, so the frame reads as a broadcast graphic rather than a card. Tinted callouts and wells (formula notes, the headroom readout, best/worst notes, the Winners budget callout, the missing-columns alert) take `.slant`: square corners, a 12px slanted right edge and 22px right padding. Fix cards are panels whose border is tinted with the fix or stop colour at 45%. Small parts still round gently: the mobile score bug fold at 10px, controls and fields at 8px, tooltips, toasts, row hovers and badges at 6px, verdict pills at 5px, tally bars at 4px, rulers, dots and status lights fully round. Broadcast elements are slanted outright: section strips cut their right end with a 12px diagonal, the desktop score bug cuts its right end with a 22px diagonal, and the 22px verdict-letter chip cuts its right end with a 4px diagonal; the brand mark repeats the slant as a teal parallelogram crossed by a yellow target line. Charts use 2-3.5px round-capped strokes; target lines are dashed (9 6), break-even dotted (3 5). Radii stay on the scale above; no 12px+ or `rounded-xl` corners, and no radius on a frame.

## Components

### Buttons
Compact and solid, 38px tall.
- **Shape:** gently rounded (8px).
- **Primary:** Broadcast Yellow fill and border with Night Umber text at 700; one per view (Upload export, the main action of a page).
- **Secondary:** Panel Navy with a Seam Strong border, Floodlight White text at 600; hover moves to Raised Navy with a Dusk border.
- **Quiet:** transparent, no border; for tertiary actions.
- **Hover / Focus / Active:** 150ms colour transitions; press nudges down 1px; focus is a 2px yellow outline offset 2px; disabled drops to 45% opacity.

### Chips (verdict pills and flags)
- **Verdict pill:** dim verdict fill, bright verdict ink, 5px radius, 600 weight at `wdth` 88, the verdict icon leading the word (12.5px small, 13.5px default).
- **Flag:** text-only status (Strong, Normal, Weak, Very weak, No data) in the matching ink with an up, down or dot icon. In tables the same statuses tint the cell with the verdict fill at 70-75%.

### Cards / Containers
- **Corner Style:** square; the whole right edge is cut on a 16px slant with a 1.5px Seam Strong diagonal drawn along it. Tinted callouts and wells use the 12px `.slant` edge instead of a border.
- **Background:** Panel Navy on the pitch.
- **Shadow Strategy:** none (see Elevation).
- **Border:** 1px Seam on top, left and bottom (the diagonal stands in for the right). Fix cards tint it to Fix or Stop at 45%.
- **Internal Padding:** 20px by 22px, 16px on mobile.
- **Title:** a broadcast strip, never a bare heading.

### Inputs / Fields
- **Style:** 38px, Well Navy fill, Seam Strong 1px border, 8px radius, 14px text, Dusk placeholder.
- **Focus:** border turns Broadcast Yellow; no glow.
- **Hover:** border to Dusk.

### Navigation
Top bar only, sticky, Pitch Navy at 85% with a backdrop blur and a Seam bottom rule. Wordmark (mark plus display-voice name) at left, six text tabs (Overview, Products, Winners, Budget, Changes, Data & settings) at 14.5px 600 `wdth` 92 in Mist, active tab in Floodlight White with a 3px yellow underline that wipes in from the left (300ms, wipe easing). The loaded file name and parse time sit at right before the primary upload button. On mobile the tabs drop to a scrolling row.

### Section Strip (signature)
A short slanted label bar that titles every panel: Raised Navy by default, teal only for the panel that tells the score's own story (the chase); there is no other tone. 30px tall with the 12px slanted right end. An optional plain sub-line in Mist sits under it at 14px.

### Score Bug (signature)
The full-width angled bar: a Raised lead segment (spend and return or the product's identity), a teal score segment (turns Stop Red with Oxblood `stop-on` text when below break-even), a yellow target segment with a drag slider (Night Umber track at 28%, umber thumb ringed in yellow) that re-judges every product live, and a Panel Navy verdict segment. On Overview the verdict segment is a tally: from 1280px, five top-aligned columns of count (score voice, 24px), a bar whose height is that verdict's share of spend, icon, and a no-wrap label at `wdth` 78; below 1280px it is one wrapping line of icon, count (18px), label. On load each segment clip-wipes in from the left (620ms, 70ms stagger) and the scores tick up once over 750ms. When re-judging changes a count, that count stings: it flashes Broadcast Yellow and settles from 118% scale over 600ms.

### Points Table (signature)
Overview's verdict-grouped standings. Each group opens with a **Verdict Letter** (R, S, F, X, N in the score voice at 14px on a 22px chip of the verdict's dim fill and bright ink, right end slanted 4px) followed by the verdict label in its ink, the group count in Dusk, and a "+N more" link. Rows show a spend dot, product name and one-line reason, the ROAS figure over a mini ruler, and a signed "vs target" column (`+0.42` in teal, `−0.42` in Stop ink, tabular; a neutral Dusk dash for Need data rows; hidden below 640px). Rows hover to Raised Navy at 6px and glide between groups (400ms) when the target moves. The letter is decorative (`aria-hidden`); the label beside it carries the meaning.

### Required Rate Line
Under the chase worm, a Seam-ruled three-column readout: Returned (teal), Target needed (yellow), and Ahead by / Behind by (teal or Stop ink), each a 12.5px Mist label over a 26-30px score, with a plain sub-line under the third.

### Lever Bars (Changes page)
Why a ROAS moved between two uploads: one row per lever (CPM, CTR, conversion rate, order value), a 12px Well Navy track with a 1px Seam Strong centre line, and a bar growing right in teal when the change helped or left in Stop Red when it hurt, its length on a shared log scale. The signed effect sits at the right in the figure voice; a final ROAS row under a Seam Strong rule carries the total. The levers multiply exactly to the ROAS change.

### Rulers and Charts
- **Mini ruler:** a 5px rounded bar in the three ROAS zones with a 2px yellow target tick and a 9px white dot for the product.
- **Spend dot:** a Mist dot, 4-14px by square-root of spend, the same scale everywhere.
- **Chase worm:** cumulative return in a 3.5px teal line with 8% fill that draws itself left to right, yellow dashed target line, red dotted break-even, one point per product in its verdict colour ringed in Panel Navy.
- **Chart labels:** 12-12.5px SVG text on a halo (`.lbl`: `paint-order: stroke`, 5px round-joined stroke in the ground colour, Panel Navy by default, Pitch where the chart sits on the pitch) so lines and dots never strike through a label.
- **Tooltips:** Pitch fill, Seam Strong border, 6px radius, Tip shadow, 13px.

## Do's and Don'ts

### Do:
- **Do** anchor every scored route with the score bug, teal for the current number and yellow for the target.
- **Do** title panels with a broadcast strip and explain it in one plain sub-line.
- **Do** set every comparable number in tabular Saira, and scores in the condensed heavy italic (800, `wdth` 72).
- **Do** pair every verdict colour with its icon and label, and every coloured fill with its own ink.
- **Do** halo chart labels in the ground colour (`.lbl`) wherever they sit near a line or dot.
- **Do** keep panels flat on the pitch: square corners, a 1px Seam border on three sides and the right edge cut on a 16px slant with its drawn diagonal; give tinted callouts and wells the same edge with `.slant` (12px); use shadow only for toasts, tooltips and overlays.
- **Do** confine motion to the score-bug wipe, the score tick, the count sting, the worm draw, tab underline wipe and view-transition crossfades, all on `cubic-bezier(0.16, 1, 0.3, 1)`, and drop all of it under reduced motion.

### Don't:
- **Don't** build a sidebar, a row of identical KPI tiles or a purple chart.
- **Don't** use yellow for anything but the target, focus, the count sting and the single primary action, or teal for anything but the score, winners and success.
- **Don't** add a second typeface or set labels in spaced uppercase.
- **Don't** put white text on teal, yellow or a verdict fill.
- **Don't** add drop shadows to panels or rows in the document flow.
- **Don't** round a panel, callout or well; frames are square with a slanted right edge. Elsewhere, nothing past 10px except fully round dots and rulers.
