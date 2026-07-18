# RETest2 — Spec Home Deal Analyzer

A standalone, zero-backend deal analyzer for a spec home builder raising money from
private investors. Enter a piece of land's listed price and a build plan, and get the
full build-to-sell pro forma — every cost from soil test to staging, computed at full
precision (the cost stack displays exact cents) — plus investor returns, a fee
negotiation table, sensitivity analysis, and a printable one-page investor pro forma.

No accounts, no server, no build step. **Double-click `index.html`** (works over
`file://`) or serve statically / deploy to GitHub Pages.

> ⚠️ **Planning estimates only — not tax, legal, or investment advice.** Spec profit is
> ordinary dealer income; confirm treatment with a CPA. A raise from passive investors is
> likely a security — talk to a lawyer before taking outside money.

---

## What it answers

0. **Start from a listing link (optional).** Paste a Zillow/HAR/Realtor URL — the app
   parses the address + ZIP out of the link text (no scraping, no network), sets the
   appreciation default, and looks up the **county → typical permit time and cost**
   (`js/countyDefaults.js`). Price and comps can't be read from a link (that needs MLS
   access or a data API) — the **comp helper** lets you type 3–6 nearby finished sales
   and fills sale-$/sqft from their median.
1. **Is this land worth it?** Gross profit at the listed price + **max land offer** at
   your target margin (bisection-solved), break-even sale price, cash required.
2. **What should I build?** Quality-tier presets that move build cost and sale $/sqft
   together — **editable and persisted** ("Edit presets…"), because generic pairings
   can't be accurate for your submarket — plus a same-lot tier comparison table.

**Budget basis (important):** the default is **All-in $/sqft** — one build-budget
number the way costs are actually quoted (vertical + site work + soft costs/permits +
contingency, i.e., everything the construction loan funds). Demolition stays separate
(teardowns are never in a psf quote). Switch to **Itemized** for vertical-only $/sqft
plus the full soft-cost/site-work line items — that detail feeds the Projects tab's
budget-vs-actual. Tier presets are all-in numbers. In all-in mode the MLS county fill
reports permit cost as info-only (it's already inside your number) but still sets the
permit timeline. Deals saved before this change are automatically treated as itemized.
3. **What should my fee be?** The **fee negotiation table** prices all four structures
   on the current deal — flat $, % of construction cost, % of profit, cost% + profit%
   hybrid — showing your take (before and after tax) next to the investors' return for
   each, all respecting a **minimum-fee floor** (default $5,000 "for my time", paid even
   on %-of-profit deals that go bad).
4. **What's the risk?** Monthly bleed once built-but-unsold, months-on-market table,
   sale-price × build-cost sensitivity grid, explicit downside scenario.
5. **What does everyone make?** Waterfall (capital back → pref → split) on
   *distributable* profit (gross profit minus profit-side fee), per-investor
   distributions taxed as ordinary income stacked on their salaries, sponsor
   bracket + self-employment tax.
6. **What kills it, and how much cash can it demand?** The kill-switch table ranks
   every line by how far it can move before profit hits zero (sale-price row exact
   from the break-even solver). The **peak-cash-exposure curve** shows month-by-month
   out-of-pocket — the headline is the peak vs. the raise, because interest and carry
   paid along the way stack on top of closing cash. Loan sizing now takes the lesser
   of the **LTC and LTV (appraised value) caps** and reports which limit binds; the
   Projects tab runs the lender **in-balance test** (funding sources vs. forecast
   build budget) and flags the deposit required when overruns trip it.
7. **How does it compare to the market?** Investor return is shown two ways — the
   plain "on their cash, this deal" number and the annualized pace — plus a
   plain-English line comparing the projected distribution to the same cash at an
   editable market benchmark (default 12%/yr) for a full year.

**Conventions:** profits render green, losses red, negatives use a minus sign
(-$69,446), and the cost stack shows exact cents. The inputs column and the results
column scroll independently on wide screens. Also modeled: loan **extension fee**
when build+sell runs past the note's term, landscaping/sod, punch-out & make-ready,
and TX-style selling costs (value-based title policy % + flat closing fees).

## Projects tab — deal lifecycle tracking

Every saved deal can be tracked from offer to closing (the **Track** button on a
saved card, or the Projects tab):

- **Pipeline status:** watching → offer made → under contract → building → listed → sold.
- **Budget vs. actual:** every cost-stack line takes an actual (from invoices / the
  closing statement); forecast profit re-computes live as actuals + remaining
  estimates, with a green/red "vs. plan" delta.
- **Draw log:** date + amount per draw → interest accrued to date and your *real*
  time-weighted average-draw % vs. the plan's assumption — proof of what drawing
  late saves, and a better assumption for the next deal.
- **Final scorecard:** on Sold + actual sale price, a projected-vs-actual summary
  ("projection within X%") — ammunition for the next investor pitch.

## Data & third-party accounts (important)

- **This app is connected to NO backend and NO one else's account.** The original
  RETest repo talks to its author's Supabase/RentCast setup; RETest2 shares none of
  that wiring and makes no network calls by default.
- **"Pull comps (your RentCast key)"** is an optional second button: it calls
  RentCast's API directly with a key YOU create (free tier, ~50 lookups/mo on your
  own account), stored only in this browser. Bad key / quota / blocked network all
  fail safely with comps staying manual.
- **Why comps can't be free-scraped in Texas:** TX is a *non-disclosure state* —
  actual sold prices are not public record. County appraisal districts (HCAD etc.)
  publish assessed values, not sale prices, and portals like Zillow/HAR license or
  model their sold data and block automated scraping. Realistic sources: your own
  reading of sold listings (comp helper), an agent's CMA, or a data API like
  RentCast under your own account.

## Model notes

- **Build time is entered in days** (default 120). The builder frames 2,300+ sqft in
  ~60 days; 90–120 days is the honest spec assumption with setbacks. Converted at
  30.44 days/month. Faster builds directly cut draw interest.
- **Three-phase timeline:** permit (land carried, no draws) → build (interest on
  ~55% average drawn balance; late draws push it toward 40–50%) → sell (**interest on
  100% of the loan** — the "bleed" months).
- **Fee accounting:** flat and %-of-cost fees are project costs (earned win or lose);
  %-of-profit fees and any floor top-up are carved out of profit before the investor
  split. The waterfall's default split is 100% to investors — sponsor comp comes from
  the fee; lower the split only if a promote is negotiated on top.
- **Defaults** are 2026 Houston-area planning numbers; every line is editable. Tier
  $/sqft pairs assume infill new-build spreads — tune `TIERS` in `js/specMath.js` to
  your submarket.
- Bracket tables in `js/taxBrackets.js` are data — update each tax year.

## Project structure

```
market-analysis.html  standalone NW-Houston market report (July 2026, sourced) —
                      companion to the pitch: margin-recession thesis, corridor
                      verdicts, the acreage lane, engine-run deal box
pitch.html            standalone investor slide deck (10 slides, ←/→ keys, printable).
                      Update its numbers with the analyzer's "Copy pitch numbers" button.
handbook.html         The Spec Builder's Handbook — lifecycle, diligence, financing,
                      permits, costs, TX selling/taxes, investor conversation, glossary
index.html            entry + 3-tab shell (Deal Analyzer | Projects | Compare)
js/
  specMath.js         PURE pro forma engine (window.SpecMath) — all deal math
  specDeal.js         Deal Analyzer tab UI (window.SpecDeal) + MLS box + comp helper
  projects.js         Project tracker: status, actuals, draws, scorecard
  investorReport.js   printable one-pager (window.InvestorReport)
  compare.js          side-by-side saved-deal comparison
  countyDefaults.js   Houston-metro ZIP -> county permit time/cost defaults
  taxBrackets.js      federal brackets + SE tax (data)
  zipDefaults.js      Houston ZIP -> appreciation defaults
  utils.js            formatting (incl. exact-cents fmtUSDc) + DOM helpers
  app.js              tab router
css/                  design tokens + component styles + print one-pager
```

**localStorage key:** `re2_deals` (saved deals, full input state — reloadable and
recomputed live in Compare).

## Lineage

Rebuilt from scratch using the RETest repo (`Desktop/test/RETest-main`) as reference.
Differences: standalone (no Supabase/Buy Box/Lot Finder/§121 tabs), day-based build
input, the sponsor-fee negotiation engine with minimum-fee floor, exact-cents cost
stack, and waterfall-on-distributable accounting.
