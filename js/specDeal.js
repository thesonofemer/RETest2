/* ============================================================
   specDeal.js — RETest2 "Deal Analyzer" tab (window.SpecDeal)
   Full spec-home pro forma: land, soft costs, site work,
   construction, 3-phase financing (permit → build-in-days →
   sell), carry, selling — plus the sponsor-fee negotiation
   table, investor waterfall, sensitivity tables and the
   printable one-pager. All math lives in specMath.js.
   Cost-stack rows display exact cents; headlines round.
   ============================================================ */
(function () {
  "use strict";

  var U = window.Utils;
  var SM = window.SpecMath;
  var STORE_KEY = "re2_deals";

  var FILING_STATUS_OPTIONS = [["mfj", "Married — joint"], ["single", "Single"]];

  function defaultInvestor(n) {
    return {
      id: U.uuid(), name: "Investor " + n, capital: 60000, ownershipPct: 50,
      estAnnualIncome: 250000, filingStatus: "mfj"
    };
  }

  function freshState() {
    var s = JSON.parse(JSON.stringify(SM.DEFAULTS));
    s.investors = [defaultInvestor(1), defaultInvestor(2)];
    s.comps = [];               // comp-helper rows: {id, price, sqft}
    s.scenario = "base";
    return s;
  }

  var state = freshState();

  // ---- field definitions ----
  var FIELD_DEFS = [
    { g: "meta", k: "projectName", kind: "text", label: "Project name", opts: { text: true, placeholder: "e.g. Oak St spec #1" } },
    { g: "meta", k: "address", kind: "text", label: "Address", opts: { text: true, full: true, placeholder: "123 Oak St, Houston, TX" } },
    { g: "meta", k: "zip", kind: "text", label: "ZIP", opts: { text: true, placeholder: "77008", note: "Sets the appreciation default" } },

    { g: "land", k: "price", kind: "money", label: "Land price (as listed)", opts: { money: true, note: "The number you start from" } },
    { g: "land", k: "loanBalance", kind: "money", label: "Land loan balance", opts: { money: true, note: "0 for free-and-clear" } },
    { g: "land", k: "acqClosingPct", kind: "pct", label: "Acquisition closing", opts: { pct: true, sliderMax: 5, note: "Title, escrow, recording — % of land price. Typ. 1–2%" } },
    { g: "land", k: "survey", kind: "money", label: "Survey", opts: { money: true, note: "Boundary + topo. Typ. $400–800" } },
    { g: "land", k: "soilTest", kind: "money", label: "Soil test", opts: { money: true, note: "Geotech boring for slab design. Typ. $500–800" } },
    { g: "land", k: "titleLegal", kind: "money", label: "Title / legal", opts: { money: true } },

    { g: "soft", k: "plans", kind: "money", label: "Plans / architecture", opts: { money: true, note: "Stock plans $1.5–3K; custom 3–8× that" } },
    { g: "soft", k: "engineering", kind: "money", label: "Engineering", opts: { money: true, note: "Structural + slab. Typ. $1.5–2.5K" } },
    { g: "soft", k: "permits", kind: "money", label: "Building + trade permits", opts: { money: true, note: "City/county dependent. Houston metro typ. $2–5K" } },
    { g: "soft", k: "impactTapFees", kind: "money", label: "Impact / tap fees", opts: { money: true, note: "Water-sewer taps, or well + septic if rural" } },
    { g: "soft", k: "hoaFees", kind: "money", label: "HOA / deed review", opts: { money: true, note: "ACC review fee where deed-restricted" } },

    { g: "site", k: "clearing", kind: "money", label: "Clearing / tree removal", opts: { money: true } },
    { g: "site", k: "padGrading", kind: "money", label: "Pad, fill & grading", opts: { money: true, note: "Dirt is the classic surprise — bid it early" } },
    { g: "site", k: "utilityConnections", kind: "money", label: "Utility connections", opts: { money: true, note: "Trenching + meter sets" } },
    { g: "site", k: "drivewayFlatwork", kind: "money", label: "Driveway / flatwork", opts: { money: true } },
    { g: "site", k: "landscaping", kind: "money", label: "Landscaping & sod", opts: { money: true, note: "Final grade, sod, shrubs — buyers expect a finished yard" } },
    { g: "site", k: "demo", kind: "money", label: "Demolition", opts: { money: true, note: "0 unless there's a teardown on the lot" } },

    { g: "construction", k: "sqft", kind: "num", label: "Build size", opts: { post: "sqft" } },
    { g: "construction", k: "allInPsf", kind: "money", label: "All-in build budget / sqft", opts: { money: true, note: "The number the way it's actually quoted: vertical + site work + permits/soft costs + contingency — everything the construction loan funds" } },
    { g: "construction", k: "costPerSqft", kind: "money", label: "Vertical build cost / sqft", opts: { money: true, note: "Structure only — site work, soft costs and contingency are itemized in their own cards below" } },
    { g: "construction", k: "contingencyPct", kind: "pct", label: "Contingency", opts: { pct: true, sliderMax: 25, note: "% of vertical construction. 5–10% is honest; 0% is a fantasy" } },

    { g: "arv", k: "salePsf", kind: "money", label: "Sale price / sqft (comps)", opts: { money: true, note: "What FINISHED new builds sell for nearby" } },
    { g: "arv", k: "appreciationRate", kind: "pct", label: "Appreciation / yr", opts: { pct: true, sliderMax: 10 } },
    { g: "arv", k: "direct", kind: "money", label: "Sale price (direct $)", opts: { money: true, full: true, note: "Used when you already know the target list price" } },

    { g: "timeline", k: "monthsToPermit", kind: "num", label: "Months to permit", opts: { post: "mo", note: "Land is carried, loan not yet drawing" } },
    { g: "timeline", k: "buildDays", kind: "num", label: "Estimated build time", opts: { post: "days", note: "You frame in ~60 — 90–120 days is the honest spec assumption with setbacks" } },
    { g: "timeline", k: "monthsToSell", kind: "num", label: "Months to sell", opts: { post: "mo", note: "Loan is 100% drawn here — the bleed months" } },

    { g: "financing", k: "equityPct", kind: "pct", label: "Required equity (down payment rule)", opts: { pct: true, sliderMax: 50 } },
    { g: "financing", k: "ltcCap", kind: "pct", label: "Max loan-to-cost", opts: { pct: true } },
    { g: "financing", k: "ltvCap", kind: "pct", label: "Max loan-to-value (appraised)", opts: { pct: true, note: "Lender takes the LESSER of the cost- and value-based limits. Typ. 65–75% of completed value" } },
    { g: "financing", k: "rate", kind: "pct", label: "Construction loan rate", opts: { pct: true, sliderMax: 20, note: "Spec builders typ. prime + 1–2%" } },
    { g: "financing", k: "avgDrawPct", kind: "pct", label: "Avg % drawn during build", opts: { pct: true, note: "Industry avg ~55%; drawing late pushes it toward 40–50%" } },
    { g: "financing", k: "originationPct", kind: "pct", label: "Origination points", opts: { pct: true, sliderMax: 5, note: "Typ. 1–2 points on the loan" } },
    { g: "financing", k: "appraisal", kind: "money", label: "Appraisal", opts: { money: true } },
    { g: "financing", k: "drawInspections", kind: "money", label: "Draw inspection fees", opts: { money: true, note: "~$150 per draw × 4–6 draws" } },
    { g: "financing", k: "loanTermMonths", kind: "num", label: "Loan term", opts: { post: "mo", note: "Construction notes are usually 12 mo from closing" } },
    { g: "financing", k: "extensionPct", kind: "pct", label: "Extension fee if you run long", opts: { pct: true, sliderMax: 3, note: "Charged on the loan when build+sell exceeds the term. Typ. 0.5–1 pt" } },

    { g: "carry", k: "propertyTaxRate", kind: "pct", label: "Property tax rate", opts: { pct: true, sliderMax: 5, note: "On land value during the build, on full value once listed" } },
    { g: "carry", k: "buildersRisk", kind: "money", label: "Builder's risk policy", opts: { money: true, note: "Course-of-construction insurance, whole build" } },
    { g: "carry", k: "glInsurance", kind: "money", label: "General liability (this deal's share)", opts: { money: true, note: "Not required in TX; if your company already carries annual GL, leave 0" } },
    { g: "carry", k: "utilitiesMo", kind: "money", label: "Utilities", opts: { money: true, post: "/mo", note: "Temp power + water, then full utilities while listed" } },
    { g: "carry", k: "dumpsterMo", kind: "money", label: "Dumpster + porta-john", opts: { money: true, post: "/mo", note: "Build months only" } },
    { g: "carry", k: "lawnMo", kind: "money", label: "Lawn / listing upkeep", opts: { money: true, post: "/mo", note: "Sale months only" } },

    { g: "selling", k: "commissionPct", kind: "pct", label: "Agent commissions", opts: { pct: true, sliderMax: 10, note: "Both sides. Post-NAR this is negotiable" } },
    { g: "selling", k: "titlePolicyPct", kind: "pct", label: "Owner's title policy", opts: { pct: true, sliderMax: 3, note: "TX rates are value-based (promulgated) — this part really is a %" } },
    { g: "selling", k: "closingFlat", kind: "money", label: "Flat closing fees", opts: { money: true, note: "Escrow, recording, doc prep — flat, not % of price" } },
    { g: "selling", k: "staging", kind: "money", label: "Staging", opts: { money: true } },
    { g: "selling", k: "concessions", kind: "money", label: "Buyer concessions", opts: { money: true, note: "Rate buydown / closing help — common on new builds" } },
    { g: "selling", k: "warranty", kind: "money", label: "3rd-party structural warranty", opts: { money: true, note: "2-10 style 10-yr structural, ~$500–800. Trades back their own work free — set 0 to rely on that" } },
    { g: "selling", k: "makeReady", kind: "money", label: "Punch-out & make-ready", opts: { money: true, note: "Final clean, touch-up, blue-tape items before listing" } },

    { g: "sponsor", k: "feeMode", kind: "select", label: "Your fee structure", opts: { type: "select", full: true, options: [
      ["pctCost", "% of construction cost"],
      ["flat", "Flat $ — locked at signing"],
      ["pctProfit", "% of profit"],
      ["hybrid", "Cost % + profit %"],
      ["none", "No fee"]
    ], note: "Whichever structure your investors are comfortable with — the table on the right prices all four" } },
    { g: "sponsor", k: "feeFlat", kind: "money", label: "Flat fee $", opts: { money: true, note: "Locked at signing — doesn't move if costs move" } },
    { g: "sponsor", k: "feePctCost", kind: "pct", label: "Fee % of construction", opts: { pct: true, sliderMax: 25, note: "Hired-GC market rate is 10–15%" } },
    { g: "sponsor", k: "feePctProfit", kind: "pct", label: "Fee % of profit", opts: { pct: true, note: "Taken off the top before the investor split" } },
    { g: "sponsor", k: "feeMinimum", kind: "money", label: "Minimum fee (your floor)", opts: { money: true, note: "Your \"at least $5K for my time\" — tops up whichever structure" } },
    { g: "sponsor", k: "estAnnualIncome", kind: "money", label: "Your est. annual income", opts: { money: true, note: "Other income this year — YTD baseline for tax" } },
    { g: "sponsor", k: "filingStatus", kind: "select", label: "Your filing status", opts: { type: "select", options: FILING_STATUS_OPTIONS } },

    { g: "waterfall", k: "hurdleType", kind: "select", label: "Hurdle type", opts: { type: "select", full: true, options: [
      ["none", "None — straight split"],
      ["prefPct", "Preferred return %"],
      ["flatDollar", "Flat dollar amount"]
    ], note: "Pref = investors earn this on their capital before any split" } },
    { g: "waterfall", k: "prefPct", kind: "pct", label: "Preferred return (annualized)", opts: { pct: true, sliderMax: 20 } },
    { g: "waterfall", k: "hurdleFlatAmount", kind: "money", label: "Hurdle amount (flat $)", opts: { money: true } },
    { g: "waterfall", k: "investorSplitPct", kind: "pct", label: "Investor split above hurdle", opts: { pct: true, note: "100% = no promote; your comp is the fee. Lower it if you negotiate a profit share on top" } },

    { g: "targets", k: "profitPctOfArv", kind: "pct", label: "Target profit (% of sale price)", opts: { pct: true, sliderMax: 30, note: "Drives the max-land-offer number" } },
    { g: "targets", k: "marketReturnPct", kind: "pct", label: "Market benchmark return", opts: { pct: true, sliderMax: 30, note: "What your investors' money would make in the market instead — for the comparison line" } }
  ];

  var els = {};
  var wraps = {};
  var investorRowRefs = [];
  var investorListHost = null;
  var resultHost = null;
  var savedHost = null;
  var scenarioBtns = {};
  var tierBtns = {};
  var arvModeBtns = {};
  var subtotalEls = {};
  var lastMetricVals = {};

  function fieldFor(def) { return U.field(els, "sd", def.g + "_" + def.k, def.label, def.opts); }
  function defsFor(group) { return FIELD_DEFS.filter(function (d) { return d.g === group; }); }

  // ---- state <-> inputs -----------------------------------------------
  function readState() {
    FIELD_DEFS.forEach(function (def) {
      var node = els[def.g + "_" + def.k];
      if (!node) return;
      var v = node.value;
      if (def.kind === "pct") state[def.g][def.k] = U.parseNum(v) / 100;
      else if (def.kind === "money" || def.kind === "num") state[def.g][def.k] = U.parseNum(v);
      else state[def.g][def.k] = v;
    });
    state.investors = investorRowRefs.map(function (r) {
      return {
        id: r.id,
        name: r.els.name.value,
        capital: U.parseNum(r.els.capital.value),
        ownershipPct: U.parseNum(r.els.ownershipPct.value),
        estAnnualIncome: U.parseNum(r.els.estAnnualIncome.value),
        filingStatus: r.els.filingStatus.value
      };
    });
    return state;
  }

  function setInputsFromState() {
    FIELD_DEFS.forEach(function (def) {
      var node = els[def.g + "_" + def.k];
      if (!node) return;
      var v = state[def.g][def.k];
      if (def.kind === "pct") node.value = U.pctInput(v);
      else node.value = v == null ? "" : v;
    });
    updateConditionalVisibility();
    updateTierButtons();
    updateArvModeButtons();
    updateBasisButtons();
  }

  function setHidden(el, hide) { if (el) el.classList.toggle("is-hidden", !!hide); }

  function updateConditionalVisibility() {
    var mode = els.sponsor_feeMode.value;
    setHidden(wraps.feeFlat, mode !== "flat");
    setHidden(wraps.feePctCost, mode !== "pctCost" && mode !== "hybrid");
    setHidden(wraps.feePctProfit, mode !== "pctProfit" && mode !== "hybrid");
    setHidden(wraps.feeMinimum, mode === "none");

    var hurdle = els.waterfall_hurdleType.value;
    setHidden(wraps.prefPct, hurdle !== "prefPct");
    setHidden(wraps.hurdleFlatAmount, hurdle !== "flatDollar");

    var psf = state.arv.mode !== "direct";
    setHidden(wraps.salePsf, !psf);
    setHidden(wraps.appreciationRate, !psf);
    setHidden(wraps.tierRow, !psf);
    setHidden(wraps.direct, psf);

    // budget basis: all-in (one quoted number) vs itemized line items
    var allin = state.construction.budgetBasis !== "itemized";
    setHidden(wraps.allInPsf, !allin);
    setHidden(wraps.costPerSqft, allin);
    setHidden(wraps.contingency, allin);
    setHidden(wraps.softCard, allin);
    setHidden(wraps.siteCard, allin);
  }

  // ---- budget basis toggle ----------------------------------------------
  var basisBtns = {};
  function setBasis(mode) {
    state.construction.budgetBasis = mode;
    updateBasisButtons();
    updateConditionalVisibility();
    recalc();
  }
  function updateBasisButtons() {
    Object.keys(basisBtns).forEach(function (k) {
      basisBtns[k].classList.toggle("is-active", k === state.construction.budgetBasis);
    });
  }
  function buildBasisToggle() {
    var wrap = U.el("div", { class: "segmented" });
    [["allin", "All-in $/sqft (how it's quoted)"], ["itemized", "Itemized line items"]].forEach(function (o) {
      var btn = U.el("button", { type: "button", onclick: function () { setBasis(o[0]); } }, [o[1]]);
      basisBtns[o[0]] = btn;
      wrap.appendChild(btn);
    });
    return U.el("div", { class: "field field--full" }, [
      U.el("label", { text: "Build budget basis" }), wrap,
      U.el("div", { class: "field__note", text: "All-in matches how costs are quoted (and what the loan funds). Switch to Itemized when you have real line-item bids — that detail also feeds the Projects tab." })
    ]);
  }

  // ---- quality tiers (YOUR presets — editable, persisted) ----------------
  // A generic build-cost → sale-psf pairing can't be accurate for a specific
  // submarket, so the presets are starting points the owner tunes to real
  // local spreads. Stored via SpecMath.setTiers (localStorage).
  function activePsfEl() {
    return state.construction.budgetBasis !== "itemized"
      ? els.construction_allInPsf : els.construction_costPerSqft;
  }
  function setTier(key) {
    state.construction.tier = key;
    var t = SM.getTiers()[key];
    if (t) {
      activePsfEl().value = t.costPerSqft;   // tier build numbers are all-in
      els.arv_salePsf.value = t.salePsf;
    }
    updateTierButtons();
    recalc();
  }
  function updateTierButtons() {
    Object.keys(tierBtns).forEach(function (k) {
      tierBtns[k].classList.toggle("is-active", k === state.construction.tier);
    });
  }
  function tierBtnTitle(t) { return "$" + t.costPerSqft + " build → $" + t.salePsf + " sale / sqft"; }
  function refreshTierButtons() {
    var tiers = SM.getTiers();
    Object.keys(tiers).forEach(function (key) {
      if (tierBtns[key]) {
        tierBtns[key].textContent = tiers[key].label;
        tierBtns[key].title = tierBtnTitle(tiers[key]);
      }
    });
  }
  var tierEditorHost = null;
  function buildTierEditor() {
    tierEditorHost = U.el("div", { class: "sd-tier-editor is-hidden" });
    var tiers = SM.getTiers();
    var refs = {};
    Object.keys(tiers).forEach(function (key) {
      var t = tiers[key];
      var cost = U.el("input", { type: "number", step: "any", min: "0", value: t.costPerSqft });
      var sale = U.el("input", { type: "number", step: "any", min: "0", value: t.salePsf });
      refs[key] = { cost: cost, sale: sale };
      tierEditorHost.appendChild(U.el("div", { class: "sd-tier-editor__row" }, [
        U.el("span", { class: "sd-tier-editor__name", text: t.label }),
        U.el("span", { class: "sd-tier-editor__lbl", text: "build $" }), cost,
        U.el("span", { class: "sd-tier-editor__lbl", text: "→ sale $" }), sale
      ]));
    });
    var saveBtn = U.el("button", { class: "btn btn--primary", type: "button", onclick: function () {
      var t = SM.getTiers();
      Object.keys(refs).forEach(function (key) {
        t[key].costPerSqft = U.parseNum(refs[key].cost.value);
        t[key].salePsf = U.parseNum(refs[key].sale.value);
      });
      SM.setTiers(t);
      refreshTierButtons();
      if (SM.getTiers()[state.construction.tier]) setTier(state.construction.tier);
      else recalc();
      if (window.App) window.App.toast("Tier presets saved");
    } }, ["Save presets"]);
    var resetBtn = U.el("button", { class: "btn btn--ghost", type: "button", onclick: function () {
      SM.setTiers(JSON.parse(JSON.stringify(SM.DEFAULT_TIERS)));
      var t = SM.getTiers();
      Object.keys(refs).forEach(function (key) {
        refs[key].cost.value = t[key].costPerSqft;
        refs[key].sale.value = t[key].salePsf;
      });
      refreshTierButtons();
      recalc();
    } }, ["Reset defaults"]);
    tierEditorHost.appendChild(U.el("div", { class: "sd-tier-editor__actions" }, [saveBtn, resetBtn]));
    tierEditorHost.appendChild(U.el("p", { class: "field__note", text:
      "Make these YOUR numbers: what a finish level actually costs you to build, and what it actually sells for in your target areas. The buttons and the \"what should you build\" table both use them." }));
    return tierEditorHost;
  }
  function buildTierToggle() {
    var wrap = U.el("div", { class: "segmented sd-tier-toggle" });
    var tiers = SM.getTiers();
    Object.keys(tiers).forEach(function (key) {
      var t = tiers[key];
      var btn = U.el("button", { type: "button", title: tierBtnTitle(t),
        onclick: function () { setTier(key); } }, [t.label]);
      tierBtns[key] = btn;
      wrap.appendChild(btn);
    });
    var custom = U.el("button", { type: "button", onclick: function () { setTier("custom"); } }, ["Custom"]);
    tierBtns.custom = custom;
    wrap.appendChild(custom);
    var editBtn = U.el("button", { class: "btn btn--ghost sd-tier-editbtn", type: "button", onclick: function () {
      tierEditorHost.classList.toggle("is-hidden");
    } }, ["Edit presets…"]);
    return U.el("div", { class: "field field--full" }, [
      U.el("label", { text: "Your quality-tier presets (all-in build $ + sale $/sqft together)" }),
      wrap, editBtn, buildTierEditor()
    ]);
  }

  // ---- ARV mode ---------------------------------------------------------
  function setArvMode(mode) {
    state.arv.mode = mode;
    updateArvModeButtons();
    updateConditionalVisibility();
    recalc();
  }
  function updateArvModeButtons() {
    Object.keys(arvModeBtns).forEach(function (k) {
      arvModeBtns[k].classList.toggle("is-active", k === state.arv.mode);
    });
  }
  function buildArvModeToggle() {
    var wrap = U.el("div", { class: "segmented" });
    [["psf", "$/sqft × comps"], ["direct", "Direct $"]].forEach(function (o) {
      var btn = U.el("button", { type: "button", onclick: function () { setArvMode(o[0]); } }, [o[1]]);
      arvModeBtns[o[0]] = btn;
      wrap.appendChild(btn);
    });
    return U.el("div", { class: "field field--full" }, [
      U.el("label", { text: "Sale price basis" }), wrap
    ]);
  }

  // ---- listing-link autofill ------------------------------------------
  // Parses the URL TEXT only (no network, no scraping): Zillow/HAR/Realtor
  // links carry the address + ZIP in their path. ZIP then drives the
  // appreciation default (ZipDefaults) and county permitting estimates
  // (CountyDefaults). Price and comps can NOT be read from a link — that
  // needs MLS access or a data API — so those stay manual.
  var mlsEls = { input: null, status: null };
  function titleCase(str) {
    return str.replace(/\w\S*/g, function (w) { return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); });
  }
  function parseListingUrl(raw) {
    var url = String(raw || "").trim();
    if (!url) return null;
    var decoded;
    try { decoded = decodeURIComponent(url); } catch (e) { decoded = url; }
    var segs = decoded.split(/[\/?#]/).filter(Boolean);
    var best = null;
    segs.forEach(function (seg) {
      var m = seg.match(/^(\d{1,6})[-_](.+?)[-_]tx[-_.]?(\d{5})/i);
      if (m) best = { num: m[1], body: m[2], zip: m[3] };
    });
    if (best) {
      var addr = titleCase((best.num + " " + best.body.replace(/[-_]+/g, " ")).replace(/\s+/g, " ").trim());
      return { address: addr + ", TX " + best.zip, zip: best.zip };
    }
    var z = decoded.match(/\b(7[0-9]{4})\b/);
    return z ? { address: "", zip: z[1] } : null;
  }
  function fillFromListing() {
    if (!mlsEls.input) return;
    var parsed = parseListingUrl(mlsEls.input.value);
    if (!parsed) {
      mlsEls.status.textContent = "Couldn't read an address or ZIP from that link — check it's a listing URL (Zillow, HAR, Realtor).";
      mlsEls.status.className = "sd-mls__status is-neg";
      return;
    }
    var filled = [];
    if (parsed.address) { els.meta_address.value = parsed.address; filled.push("address"); }
    if (parsed.zip) {
      els.meta_zip.value = parsed.zip; filled.push("ZIP " + parsed.zip);
      if (window.ZipDefaults) {
        var zres = window.ZipDefaults.lookup(parsed.zip);
        els.arv_appreciationRate.value = U.pctInput(zres.rate);
        filled.push("appreciation " + U.fmtPct(zres.rate) + (zres.area ? " (" + zres.area + ")" : ""));
      }
      if (window.CountyDefaults) {
        var c = window.CountyDefaults.lookup(parsed.zip);
        if (c) {
          els.timeline_monthsToPermit.value = c.permitMonths;
          var allinNow = state.construction.budgetBasis !== "itemized";
          if (!allinNow) els.soft_permits.value = c.permitCost;
          filled.push(c.county + (c.guessed ? " (best guess)" : "") + " — permit ~" + c.permitMonths +
            " mo, ~" + U.fmtUSD(c.permitCost) +
            (allinNow ? " (info only — already inside your all-in $/sqft)" : "") +
            " (" + c.note + ")");
        }
      }
    }
    mlsEls.status.textContent = "Filled: " + filled.join(" · ") +
      ". Land price and comps can't be read from a link (no MLS access) — enter those manually or use the comp helper below.";
    mlsEls.status.className = "sd-mls__status";
    recalc();
  }
  // ---- RentCast comps (OPT-IN, secondary, YOUR OWN account only) --------
  // Never wired to anyone else's backend or key. The key is entered by the
  // user, stored only in this browser's localStorage, and calls hit
  // RentCast's API directly under the user's own free-tier quota.
  var RC_KEY = "re2_rentcast_key";
  function getRentcastKey(forcePrompt) {
    var k = "";
    try { k = localStorage.getItem(RC_KEY) || ""; } catch (e) {}
    if (!k || forcePrompt) {
      k = (window.prompt(
        "Enter YOUR RentCast API key (free tier at rentcast.io — made under your own account; " +
        "this app is not connected to anyone else's account or card):") || "").trim();
      if (k) { try { localStorage.setItem(RC_KEY, k); } catch (e) {} }
    }
    return k;
  }
  function mlsStatus(msg, bad) {
    if (!mlsEls.status) return;
    mlsEls.status.textContent = msg;
    mlsEls.status.className = "sd-mls__status" + (bad ? " is-neg" : "");
  }
  function pullRentcastComps() {
    var addr = els.meta_address.value.trim();
    if (!addr) { mlsStatus("Need an address first — paste a link and “Fill from link”, or type it into Address.", true); return; }
    var key = getRentcastKey(false);
    if (!key) { mlsStatus("No key entered — comps stay manual (which is fine).", true); return; }
    mlsStatus("Pulling comps from RentCast on YOUR account (1 lookup against your own quota)…");
    fetch("https://api.rentcast.io/v1/avm/value?address=" + encodeURIComponent(addr), {
      headers: { "X-Api-Key": key, "accept": "application/json" }
    }).then(function (r) {
      if (r.status === 401 || r.status === 403) throw new Error("badkey");
      if (r.status === 429) throw new Error("quota");
      if (!r.ok) throw new Error("http" + r.status);
      return r.json();
    }).then(function (j) {
      var comps = (j.comparables || []).filter(function (c) {
        return c && c.price > 0 && c.squareFootage > 0;
      }).slice(0, 6);
      if (!comps.length) { mlsStatus("RentCast returned no usable comps for that address — enter them manually.", true); return; }
      state.comps = comps.map(function (c) {
        return { id: U.uuid(), price: c.price, sqft: c.squareFootage };
      });
      rebuildCompRows();
      mlsStatus("Loaded " + comps.length + " comps" +
        (j.price ? " · RentCast AVM ≈ " + U.fmtUSD(j.price) : "") +
        ". Review them below, then click “Use median → sale $/sqft”.");
    }).catch(function (e) {
      if (e && e.message === "badkey") {
        try { localStorage.removeItem(RC_KEY); } catch (x) {}
        mlsStatus("RentCast rejected the key — click the button again to re-enter it.", true);
      } else if (e && e.message === "quota") {
        mlsStatus("Your RentCast monthly quota is used up — comps stay manual until it resets.", true);
      } else {
        mlsStatus("Couldn't reach RentCast from the browser (network/CORS). Comps stay manual — no charge occurred.", true);
      }
    });
  }
  function buildMlsCard() {
    mlsEls.input = U.el("input", { type: "text", class: "sd-mls__input",
      placeholder: "Paste a Zillow / HAR / Realtor listing link (optional — everything works manually too)" });
    var btn = U.el("button", { class: "btn btn--primary", type: "button", onclick: fillFromListing }, ["Fill from link"]);
    var rcBtn = U.el("button", { class: "btn", type: "button", onclick: pullRentcastComps,
      title: "Optional second step — uses YOUR RentCast API key (free tier), never anyone else's account" },
      ["Pull comps (your RentCast key)"]);
    mlsEls.input.addEventListener("keydown", function (e) { if (e.key === "Enter") fillFromListing(); });
    mlsEls.status = U.el("div", { class: "sd-mls__status" });
    return U.el("div", { class: "panel sd-mls" }, [
      U.el("div", { class: "sd-mls__row" }, [mlsEls.input, btn, rcBtn]),
      mlsEls.status
    ]);
  }

  // ---- comp helper -------------------------------------------------------
  // Paste 3–6 nearby FINISHED new-build sales (price + sqft); it computes
  // each $/sqft and the median, one click fills the sale-$/sqft field.
  var compListHost = null, compMedianEl = null;
  function compPsfVals() {
    return (state.comps || []).map(function (c) {
      var p = U.parseNum(c.price), s = U.parseNum(c.sqft);
      return s > 0 ? p / s : 0;
    }).filter(function (v) { return v > 0; });
  }
  function compMedian() {
    var vals = compPsfVals().sort(function (a, b) { return a - b; });
    if (!vals.length) return null;
    var mid = Math.floor(vals.length / 2);
    return vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
  }
  function refreshCompMedian() {
    if (!compMedianEl) return;
    var m = compMedian();
    compMedianEl.textContent = m != null
      ? "Median: " + U.fmtUSD(m) + "/sqft (" + compPsfVals().length + " comps)"
      : "Add sale price + sqft of nearby finished new builds";
  }
  function buildCompRow(c) {
    var price = U.el("input", { type: "number", step: "any", min: "0", placeholder: "Sale price $" });
    var sqft = U.el("input", { type: "number", step: "any", min: "0", placeholder: "sqft" });
    price.value = c.price || "";
    sqft.value = c.sqft || "";
    var psf = U.el("span", { class: "sd-comp__psf" });
    function upd() {
      c.price = U.parseNum(price.value); c.sqft = U.parseNum(sqft.value);
      psf.textContent = c.sqft > 0 && c.price > 0 ? U.fmtUSD(c.price / c.sqft) + "/sf" : "—";
      refreshCompMedian();
    }
    price.addEventListener("input", upd);
    sqft.addEventListener("input", upd);
    upd();
    var del = U.el("button", { class: "btn btn--danger", type: "button", onclick: function () {
      state.comps = state.comps.filter(function (x) { return x.id !== c.id; });
      rebuildCompRows();
    } }, ["✕"]);
    return U.el("div", { class: "sd-comp__row" }, [price, sqft, psf, del]);
  }
  function rebuildCompRows() {
    if (!compListHost) return;
    compListHost.innerHTML = "";
    (state.comps || []).forEach(function (c) { compListHost.appendChild(buildCompRow(c)); });
    refreshCompMedian();
  }
  function buildCompHelper() {
    compListHost = U.el("div", { class: "sd-comp__list" });
    compMedianEl = U.el("span", { class: "sd-comp__median" });
    var addBtn = U.el("button", { class: "btn", type: "button", onclick: function () {
      state.comps = state.comps || [];
      state.comps.push({ id: U.uuid(), price: 0, sqft: 0 });
      rebuildCompRows();
    } }, ["+ Add comp"]);
    var useBtn = U.el("button", { class: "btn btn--primary", type: "button", onclick: function () {
      var m = compMedian();
      if (m == null) return;
      els.arv_salePsf.value = Math.round(m);
      recalc();
      if (window.App) window.App.toast("Sale $/sqft set to comp median");
    } }, ["Use median → sale $/sqft"]);
    return U.el("div", { class: "field field--full sd-comp" }, [
      U.el("label", { text: "Comp helper (from Zillow sold listings or an agent's CMA)" }),
      compListHost,
      U.el("div", { class: "sd-comp__actions" }, [addBtn, useBtn, compMedianEl]),
      U.el("div", { class: "field__note", text:
        "Comps can't be pulled automatically without MLS access or a paid data API — type in 3–6 recent nearby finished sales and use the median." })
    ]);
  }

  function setZipNote() {
    var note = document.getElementById("sd_meta_zip_note");
    if (!note || !window.ZipDefaults) return;
    var zip = els.meta_zip.value.trim();
    if (!zip) { note.textContent = "Sets the appreciation default"; return; }
    var res = window.ZipDefaults.lookup(zip);
    els.arv_appreciationRate.value = U.pctInput(res.rate);
    note.textContent = res.fallback
      ? "Not in table — using " + U.fmtPct(res.rate) + " default"
      : res.area + " — default " + U.fmtPct(res.rate);
    recalc();
  }

  // ---- investor rows ------------------------------------------------------
  function buildInvestorRow(inv) {
    var rowEls = {};
    var nameField = U.field(rowEls, "sdinv" + inv.id, "name", "Name", { text: true });
    var capitalField = U.field(rowEls, "sdinv" + inv.id, "capital", "Capital contributed", { money: true });
    var ownField = U.field(rowEls, "sdinv" + inv.id, "ownershipPct", "Ownership %", { post: "%" });
    var incomeField = U.field(rowEls, "sdinv" + inv.id, "estAnnualIncome", "Est. annual income",
      { money: true, note: "Their YTD baseline — spec profit stacks on top" });
    var filingField = U.field(rowEls, "sdinv" + inv.id, "filingStatus", "Filing status",
      { type: "select", options: FILING_STATUS_OPTIONS });
    rowEls.name.value = inv.name;
    rowEls.capital.value = inv.capital;
    rowEls.ownershipPct.value = inv.ownershipPct;
    rowEls.estAnnualIncome.value = inv.estAnnualIncome;
    rowEls.filingStatus.value = inv.filingStatus;

    var removeBtn = U.el("button", {
      class: "btn btn--danger", type: "button", title: "Remove investor",
      onclick: function () { removeInvestor(inv.id); }
    }, ["✕"]);

    [rowEls.name, rowEls.capital, rowEls.ownershipPct, rowEls.estAnnualIncome].forEach(function (node) {
      node.addEventListener("input", recalc);
    });
    rowEls.filingStatus.addEventListener("change", recalc);

    investorRowRefs.push({ id: inv.id, els: rowEls });
    return U.el("div", { class: "sd-investor-row" }, [nameField, capitalField, ownField, incomeField, filingField, removeBtn]);
  }

  function rebuildInvestorRows() {
    investorRowRefs = [];
    investorListHost.innerHTML = "";
    state.investors.forEach(function (inv) { investorListHost.appendChild(buildInvestorRow(inv)); });
  }

  function addInvestor() {
    state.investors.push(defaultInvestor(state.investors.length + 1));
    rebuildInvestorRows();
    recalc();
  }

  function removeInvestor(id) {
    if (state.investors.length <= 1) return;
    state.investors = state.investors.filter(function (inv) { return inv.id !== id; });
    rebuildInvestorRows();
    recalc();
  }

  // ---- rendering helpers ---------------------------------------------------
  function row(label, value, opts) {
    opts = opts || {};
    var cls = "bb-row" + (opts.strong ? " bb-row--strong" : "") + (opts.sub ? " bb-row--sub" : "");
    return U.el("div", { class: cls }, [
      U.el("span", { class: "bb-row__k", text: label }),
      U.el("span", { class: "bb-row__v" + (opts.neg ? " is-neg" : "") + (opts.pos ? " is-pos" : ""), text: value })
    ]);
  }
  // exact-cents subtraction line for the cost stack
  function centRow(label, amount, opts) {
    return row(label, amount > 0 ? U.fmtUSDc(-amount) : U.fmtUSDc(amount), opts);
  }
  function metric(label, rawValue, fmt, opts) {
    opts = opts || {};
    var v = U.el("div", { class: "metric__value" + (opts.neg ? " is-neg" : "") + (opts.pos ? " is-pos" : "") });
    if (rawValue != null && isFinite(rawValue)) {
      v._cuVal = lastMetricVals[label];
      U.animateNumber(v, rawValue, fmt, 250);
      lastMetricVals[label] = rawValue;
    } else {
      v.textContent = "—";
      delete lastMetricVals[label];
    }
    return U.el("div", { class: "metric" + (opts.accent ? " metric--accent" : "") },
      [U.el("div", { class: "metric__label", text: label }), v]);
  }
  function chip(label, value, tone) {
    return U.el("div", { class: "bb-chip" + (tone ? " bb-chip--" + tone : "") }, [
      U.el("span", { class: "label-cap", text: label }),
      U.el("strong", { text: value })
    ]);
  }

  function buildStackBar(d) {
    var segments = [
      { key: "land", label: "Land", value: d.landPrice + d.landCostsTotal },
      { key: "prep", label: "Soft + site", value: d.softTotal + d.siteTotal },
      { key: "construction", label: d.budgetBasis === "allin" ? "Build budget" : "Construction",
        value: d.construction + d.contingency + d.demoSeparate },
      { key: "fee", label: "Your fee", value: d.sponsorFee },
      { key: "carry", label: "Financing + carry", value: d.financingFees + d.interestTotal + d.carryTotal },
      { key: "selling", label: "Selling costs", value: d.sellingTotal }
    ];
    var netProfit = d.distributable;
    if (netProfit <= 0) segments.push({ key: "loss", label: "Shortfall", value: -netProfit });
    else segments.push({ key: "profit", label: "Profit to split", value: netProfit });
    var total = Math.max(d.arv, d.totalCost, 1);

    var bar = U.el("div", { class: "sd-bar" });
    segments.forEach(function (seg) {
      if (seg.value <= 0) return;
      var pct = U.clamp(seg.value / total * 100, 0, 100);
      bar.appendChild(U.el("div", {
        class: "sd-bar__seg sd-bar__seg--" + seg.key,
        style: "width:" + pct + "%",
        title: seg.label + " — " + U.fmtUSD(seg.value)
      }));
    });
    var legend = U.el("div", { class: "meter__legend" },
      segments.filter(function (seg) { return seg.value > 0; }).map(function (seg) {
        return U.el("span", {}, [
          U.el("i", { class: "swatch sd-swatch--" + seg.key }),
          seg.label + " " + U.fmtUSDshort(seg.value)
        ]);
      }));
    return U.el("div", { class: "sd-bar-wrap" }, [bar, legend]);
  }

  function buildBleedCallout(d) {
    var wrap = U.el("div", { class: "sd-bleed" });
    wrap.appendChild(U.el("div", { class: "sd-bleed__head" }, [
      U.el("div", {}, [
        U.el("div", { class: "label-cap", text: "Cost of every month it sits unsold (loan fully drawn)" }),
        U.el("div", { class: "sd-bleed__big", text: U.fmtUSD(d.monthlyBleed) + "/mo" })
      ]),
      U.el("div", { class: "sd-bleed__be" }, [
        U.el("div", { class: "label-cap", text: "Profit fully gone after" }),
        U.el("div", { class: "sd-bleed__bev", text: d.isLoss ? "—" :
          "+" + (Math.round(d.breakEvenExtraMonths * 10) / 10) + " extra mo" })
      ])
    ]));
    wrap.appendChild(U.el("div", { class: "sd-bleed__detail", text:
      "Interest " + U.fmtUSD(d.bleedInterest) + " · property tax " + U.fmtUSD(d.bleedTax) +
      " · utilities/upkeep " + U.fmtUSD(d.bleedOther) +
      " — plan assumes " + d.mSell + " month(s) on market (" + U.fmtUSD(d.interestSell) + " interest already in the cost stack)." }));
    return wrap;
  }

  // peak cash exposure — the most the deal can demand, and when
  function buildCashCurve() {
    var cc = SM.cashCurve(state);
    var wrap = U.el("div", { class: "sd-cash" });
    var short = cc.shortfall > 0;
    wrap.appendChild(U.el("div", { class: "sd-bleed__head" }, [
      U.el("div", {}, [
        U.el("div", { class: "label-cap", text: "Peak cash the deal will need (month " + cc.peakMonth + ")" }),
        U.el("div", { class: "sd-bleed__big" + (short ? " is-neg" : ""), text: U.fmtUSD(cc.peak) })
      ]),
      U.el("div", { class: "sd-bleed__be" }, [
        U.el("div", { class: "label-cap", text: "Investor capital" }),
        U.el("div", { class: "sd-bleed__bev", text: U.fmtUSD(cc.capital) })
      ])
    ]));
    // monthly cumulative bars; red above the capital line
    var chart = U.el("div", { class: "sd-cash__chart" });
    var maxV = Math.max(cc.peak, cc.capital, 1);
    cc.points.forEach(function (p) {
      var col = U.el("div", { class: "sd-cash__col", title: "Month " + p.m + " — " +
        (p.recovery ? "cash returned + profit " + U.fmtUSD(-p.out) : U.fmtUSD(p.out) + " out of pocket") +
        (p.note ? " · " + p.note : "") });
      var h = U.clamp(Math.abs(p.out) / maxV * 100, 1, 100);
      var bar = U.el("div", { class: "sd-cash__bar" +
        (p.recovery ? " is-recovery" : (p.out > cc.capital ? " is-over" : "")),
        style: "height:" + h + "%" });
      col.appendChild(bar);
      col.appendChild(U.el("span", { class: "sd-cash__m", text: String(p.m) }));
      chart.appendChild(col);
    });
    var capLine = U.el("div", { class: "sd-cash__cap", style: "bottom:" + U.clamp(cc.capital / maxV * 100, 0, 100) + "%" });
    var chartWrap = U.el("div", { class: "sd-cash__chartwrap" }, [chart, capLine]);
    wrap.appendChild(chartWrap);
    wrap.appendChild(U.el("div", { class: "sd-bleed__detail", text: (short
      ? "⚠ Peak exceeds the raise by " + U.fmtUSD(cc.shortfall) + " — interest and carry are paid along the way, on top of closing cash. Fix: raise more, have a credit line ready, or add an interest reserve to the loan (lender funds interest from the loan itself)."
      : "The raise covers the peak with " + U.fmtUSD(-cc.shortfall) + " to spare.") +
      " Simplified monthly model; final green bar is the sale — all cash back plus profit." }));
    return wrap;
  }

  // "what kills this deal" — per-line headroom before profit hits zero
  function buildKillTable(d) {
    if (d.isLoss) return null;
    var lines = [
      { label: "Land price", amount: d.landPrice },
      { label: "Soft costs & permits", amount: d.softTotal },
      { label: "Site work & landscaping", amount: d.siteTotal },
      { label: d.budgetBasis === "allin" ? "Build budget (all-in)" : "Construction + contingency",
        amount: d.construction + d.contingency + d.demoSeparate },
      { label: "Financing (fees + interest)", amount: d.financingFees + d.interestTotal },
      { label: "Carry", amount: d.carryTotal },
      { label: "Selling costs", amount: d.sellingTotal }
    ].filter(function (l) { return l.amount > 0; });
    lines.forEach(function (l) {
      l.multiple = 1 + d.grossProfit / l.amount;      // how far it can grow before profit = 0
      l.killsAt = l.amount + d.grossProfit;
    });
    lines.sort(function (a, b) { return a.multiple - b.multiple; });

    var head = U.el("tr", {}, [
      U.el("th", { text: "Line (most fragile first)" }), U.el("th", { text: "Budget" }),
      U.el("th", { text: "Deal dies at" }), U.el("th", { text: "Headroom" })
    ]);
    var body = lines.map(function (l) {
      var tone = l.multiple < 1.25 ? "bad" : (l.multiple < 2 ? "warn" : "ok");
      var overPct = l.multiple - 1;
      return U.el("tr", {}, [
        U.el("td", { text: l.label }),
        U.el("td", { text: U.fmtUSD(l.amount) }),
        U.el("td", { text: U.fmtUSD(l.killsAt) }),
        U.el("td", { class: "sens--" + tone, text: overPct >= 1
          ? (Math.round(l.multiple * 10) / 10) + "× headroom"
          : "+" + U.fmtPct(overPct, 0) + " kills it" })
      ]);
    });
    // the sale price is its own kill switch — exact, from the break-even solver
    var arvDrop = d.breakEvenArv != null ? 1 - d.breakEvenArv / d.arv : null;
    if (arvDrop != null) {
      var tone2 = arvDrop < 0.05 ? "bad" : (arvDrop < 0.10 ? "warn" : "ok");
      body.unshift(U.el("tr", {}, [
        U.el("td", { text: "SALE PRICE (the big one)" }),
        U.el("td", { text: U.fmtUSD(d.arv) }),
        U.el("td", { text: U.fmtUSD(d.breakEvenArv) }),
        U.el("td", { class: "sens--" + tone2, text: "−" + U.fmtPct(arvDrop) + " kills it" })
      ]));
    }
    var table = U.el("div", { class: "sd-table-wrap" }, [
      U.el("table", { class: "sd-table" }, [U.el("thead", {}, [head]), U.el("tbody", {}, body)])
    ]);
    return U.el("div", {}, [table, U.el("div", { class: "tax-note", text:
      "Each line alone, everything else on plan. Cost lines are linear headroom (slightly optimistic — a bigger budget also means a bigger loan); the sale-price row is exact from the break-even solver." })]);
  }

  function buildMonthsStrip(d) {
    var data = SM.monthsToSellStrip(state);
    var head = U.el("tr", {}, [U.el("th", { text: "Months on market" })].concat(
      data.map(function (c) {
        return U.el("th", { class: c.months === d.mSell ? "is-current" : "", text: c.months + " mo" });
      })));
    var profitRow = U.el("tr", {}, [U.el("td", { text: "Gross profit" })].concat(
      data.map(function (c) {
        return U.el("td", { class: (c.isLoss ? "is-neg " : "") + (c.months === d.mSell ? "is-current" : ""),
          text: U.fmtUSDparen(c.grossProfit) });
      })));
    var annRow = U.el("tr", {}, [U.el("td", { text: "Investor annualized" })].concat(
      data.map(function (c) {
        return U.el("td", { class: c.months === d.mSell ? "is-current" : "",
          text: c.annualizedReturn != null ? U.fmtPct(c.annualizedReturn) : "—" });
      })));
    return U.el("div", { class: "sd-table-wrap" }, [
      U.el("table", { class: "sd-table" }, [U.el("thead", {}, [head]), U.el("tbody", {}, [profitRow, annRow])])
    ]);
  }

  function buildSensitivity() {
    var g = SM.sensitivityGrid(state);
    var head = U.el("tr", {}, [U.el("th", { text: "Sale price ↓ / Build cost →" })].concat(
      g.costMults.map(function (cm) {
        return U.el("th", { text: cm === 1 ? "On budget" : "+" + Math.round((cm - 1) * 100) + "%" });
      })));
    var body = g.rows.map(function (cells, i) {
      var am = g.arvMults[i];
      var label = am === 1 ? "As entered" : (am > 1 ? "+" : "") + Math.round((am - 1) * 100) + "%";
      return U.el("tr", {}, [U.el("td", { text: label })].concat(cells.map(function (c) {
        var tone = c.isLoss ? "bad" : (c.healthy ? "ok" : "warn");
        return U.el("td", { class: "sens--" + tone }, [
          U.el("div", { class: "sens__profit", text: U.fmtUSDparen(c.grossProfit) }),
          U.el("div", { class: "sens__pct", text: c.profitPctOfArv != null ? U.fmtPct(c.profitPctOfArv) + " of price" : "—" })
        ]);
      })));
    });
    return U.el("div", { class: "sd-table-wrap" }, [
      U.el("table", { class: "sd-table sd-table--sens" }, [U.el("thead", {}, [head]), U.el("tbody", {}, body)])
    ]);
  }

  function buildTierTable() {
    if (state.arv.mode === "direct") return null;
    var rows = SM.tierCompare(state);
    var head = U.el("tr", {}, [
      U.el("th", { text: "Finish level" }), U.el("th", { text: "Build → sale $/sqft" }),
      U.el("th", { text: "Gross profit" }), U.el("th", { text: "% of price" }), U.el("th", { text: "Investor ann." })
    ]);
    var body = rows.map(function (t) {
      var current = state.construction.tier === t.key;
      return U.el("tr", { class: current ? "is-current" : "" }, [
        U.el("td", { text: t.label + (current ? " ←" : "") }),
        U.el("td", { text: "$" + t.costPerSqft + " → $" + t.salePsf }),
        U.el("td", { class: t.isLoss ? "is-neg" : "", text: U.fmtUSDparen(t.grossProfit) }),
        U.el("td", { text: t.profitPctOfArv != null ? U.fmtPct(t.profitPctOfArv) : "—" }),
        U.el("td", { text: t.annualizedReturn != null ? U.fmtPct(t.annualizedReturn) : "—" })
      ]);
    });
    return U.el("div", { class: "sd-table-wrap" }, [
      U.el("table", { class: "sd-table" }, [U.el("thead", {}, [head]), U.el("tbody", {}, body)])
    ]);
  }

  // the negotiation table: what each fee structure pays you on THIS deal
  function buildFeeTable(d) {
    var rows = SM.feeCompare(state);
    var head = U.el("tr", {}, [
      U.el("th", { text: "Structure" }), U.el("th", { text: "Terms" }),
      U.el("th", { text: "You (fee + promote)" }), U.el("th", { text: "You after tax" }),
      U.el("th", { text: "Investors get" }), U.el("th", { text: "Investor ann." })
    ]);
    var body = rows.map(function (r) {
      var current = state.sponsor.feeMode === r.mode;
      return U.el("tr", { class: current ? "is-current" : "" }, [
        U.el("td", { text: (r.mode === "flat" ? "Flat $" : r.mode === "pctCost" ? "% of cost" :
          r.mode === "pctProfit" ? "% of profit" : "Hybrid") + (current ? " ←" : "") }),
        U.el("td", { text: r.detail + (r.feeFloorTopUp > 0 ? " (floor kicks in)" : "") }),
        U.el("td", { text: U.fmtUSD(r.sponsorTotal) }),
        U.el("td", { text: U.fmtUSD(r.sponsorNetAfterTax) }),
        U.el("td", { text: U.fmtUSD(r.investorTotal) }),
        U.el("td", { text: r.annualizedReturn != null ? U.fmtPct(r.annualizedReturn) : "—" })
      ]);
    });
    var note = U.el("div", { class: "tax-note", text:
      "All structures respect your " + U.fmtUSD(U.parseNum(state.sponsor.feeMinimum)) + " minimum. " +
      "Flat and %-of-cost fees are earned even if the deal loses money; %-of-profit pays only the floor on a loss. " +
      "Numbers include any promote from the waterfall split." });
    return U.el("div", {}, [
      U.el("div", { class: "sd-table-wrap" }, [
        U.el("table", { class: "sd-table" }, [U.el("thead", {}, [head]), U.el("tbody", {}, body)])
      ]), note]);
  }

  function subhead(text) { return U.el("div", { class: "sd-subhead", text: text }); }

  function feeLabel(d) {
    var m = d.feeMode;
    if (m === "none") return "No fee";
    if (m === "flat") return "Flat " + U.fmtUSD(U.parseNum(state.sponsor.feeFlat));
    if (m === "pctCost") return U.fmtPct(U.parseNum(state.sponsor.feePctCost), 0) + " of construction";
    if (m === "pctProfit") return U.fmtPct(U.parseNum(state.sponsor.feePctProfit), 0) + " of profit";
    return U.fmtPct(U.parseNum(state.sponsor.feePctCost), 0) + " of cost + " + U.fmtPct(U.parseNum(state.sponsor.feePctProfit), 0) + " of profit";
  }

  function renderResult() {
    if (!resultHost) return;
    var d = SM.compute(state);
    resultHost.innerHTML = "";

    // deal health
    var healthClass = d.dealHealthy ? "bb-chip--ok" : "bb-chip--warn";
    var healthText = d.dealHealthy
      ? "Clears both targets (annualized ≥" + Math.round(SM.HEALTH.minAnnualized * 100) + "% and profit ≥" + Math.round(SM.HEALTH.minProfitPct * 100) + "% of price)"
      : (d.isLoss ? "Loses money at current inputs" : "Below target on return or profit cushion — thin deal");
    var health = U.el("div", { class: "bb-chip " + (d.isLoss ? "bb-chip--bad" : healthClass) }, [
      U.el("span", { class: "label-cap", text: "Deal health" }),
      U.el("strong", { text: healthText })
    ]);

    // headline metrics — investor return shown two ways: the plain "on their
    // cash, this deal, this year" number AND the annualized pace (which looks
    // huge on fast deals precisely because the deal is fast).
    var mo = Math.round(d.totalMonths * 10) / 10;
    var headline = U.el("div", { class: "metrics sd-headline" }, [
      metric("Gross profit", d.grossProfit, U.fmtUSDparen, { accent: true, neg: d.isLoss, pos: !d.isLoss }),
      metric("Your total take", d.sponsorTotal, U.fmtUSDparen, { accent: true, pos: d.sponsorTotal > 0 }),
      metric("Investor return — this deal (" + mo + " mo)", d.investorRoe, U.fmtPct,
        { accent: true, pos: d.investorRoe != null && d.investorRoe > 0, neg: d.investorRoe != null && d.investorRoe < 0 }),
      metric("Annualized pace (if capital redeployed)", d.annualizedReturn, U.fmtPct, { accent: true })
    ]);
    // plain-English market comparison — the sentence the investors need
    var mkt = U.parseNum(state.targets.marketReturnPct);
    var mktGain = d.investorCapital * mkt;
    var marketNote = U.el("div", { class: "sd-market-note", text:
      "Market alternative: the same " + U.fmtUSD(d.investorCapital) + " at " + U.fmtPct(mkt, 0) +
      " in the market ≈ " + U.fmtUSD(mktGain) + " over a full year. This deal projects " +
      U.fmtUSD(d.investorTotal) + " (" + (d.investorRoe != null ? U.fmtPct(d.investorRoe) : "—") +
      " on their cash) in " + mo + " months" +
      (d.investorTotal > mktGain ? " — it beats the market's full year with time to spare." : ".") });

    // key chips
    var mao = SM.maxLandOffer(state);
    var target = U.parseNum(state.targets.profitPctOfArv);
    var chips = U.el("div", { class: "bb-chips" }, [
      chip("Max land offer @ " + U.fmtPct(target, 0) + " profit",
        mao != null ? U.fmtUSDshort(mao) : "—",
        mao != null && d.landPrice <= mao ? "ok" : "bad"),
      chip("Break-even sale price", d.breakEvenArv != null ? U.fmtUSDshort(d.breakEvenArv) : "—",
        d.breakEvenArv != null && d.breakEvenArv < d.arv ? "ok" : "bad"),
      chip("Cash required", U.fmtUSDshort(d.totalCashRequired),
        d.capitalShortfall > 0 ? "warn" : "ok"),
      chip("Construction loan", U.fmtUSDshort(d.loanAmount) + " (" +
        (d.effectiveLtc != null ? U.fmtPct(d.effectiveLtc, 0) : "—") + " LTC)"),
      chip("Profit cushion", d.profitPctOfArv != null ? U.fmtPct(d.profitPctOfArv) : "—",
        d.isLoss ? "bad" : (d.profitPctOfArv >= SM.HEALTH.minProfitPct ? "ok" : "warn")),
      chip("Build", Math.round(d.buildDays) + " days (~" + (Math.round(d.mBuild * 10) / 10) + " mo)"),
      d.extensionFee > 0 ? chip("Loan term", "over by " +
        (Math.round((d.loanMonths - d.loanTermMonths) * 10) / 10) + " mo → " +
        U.fmtUSDshort(d.extensionFee) + " ext. fee", "warn") : null
    ]);

    var capitalNote = d.capitalShortfall > 0
      ? U.el("div", { class: "tax-note", text: "⚠ Investor capital (" + U.fmtUSD(d.investorCapital) +
          ") is " + U.fmtUSD(d.capitalShortfall) + " short of the cash this deal needs (" +
          U.fmtUSD(d.totalCashRequired) + " = land + closing + down payment + loan fees)." })
      : null;

    // financing rows
    var bindingLabels = {
      equity: "Equity rule (down payment %)",
      ltc: "Loan-to-cost cap",
      ltv: "APPRAISED VALUE (LTV cap) — the gap is filled with cash",
      landEquity: "None — land equity covers everything"
    };
    var finRows = U.el("div", { class: "bb-rows" }, [
      row("Total project (land + build budget)", U.fmtUSD(d.totalProject)),
      row("Land equity (value − loan balance)", U.fmtUSD(d.landEquity)),
      row("Sizing limit that binds", bindingLabels[d.bindingConstraint] || "—",
        { neg: d.bindingConstraint === "ltv" }),
      d.ltvShortfall > 0 ? row("Appraisal gap (loan cut by LTV cap)", U.fmtUSDparen(-d.ltvShortfall), { neg: true }) : null,
      row("Cash needed at loan closing", U.fmtUSD(d.cashNeeded)),
      row("Construction loan (" + (d.effectiveLtc != null ? U.fmtPct(d.effectiveLtc, 0) : "—") + " LTC · " +
        (d.effectiveLtv != null ? U.fmtPct(d.effectiveLtv, 0) : "—") + " LTV)", U.fmtUSD(d.loanAmount), { strong: true }),
      row("Origination (" + U.fmtPct(state.financing.originationPct) + ") + appraisal + inspections", U.fmtUSDparen(-d.financingFees)),
      row("Interest during build (" + Math.round(d.buildDays) + " days @ " + U.fmtPct(state.financing.avgDrawPct, 0) + " avg drawn)", U.fmtUSDparen(-d.interestBuild)),
      row("Interest while unsold (" + d.mSell + " mo @ 100% drawn)", U.fmtUSDparen(-d.interestSell)),
      d.extensionFee > 0 ? row("Loan extension fee (" + (Math.round(d.loanMonths * 10) / 10) +
        " mo on a " + d.loanTermMonths + "-mo note)", U.fmtUSDparen(-d.extensionFee), { neg: true }) : null,
      row("Total investor cash required", U.fmtUSD(d.totalCashRequired), { strong: true })
    ]);

    // cost stack — exact cents
    var costRows = U.el("div", { class: "bb-rows" }, [
      row("Sale price (" + (state.arv.mode === "psf"
        ? U.fmtSqft(d.sqft) + " × " + U.fmtUSD(state.arv.salePsf) + "/sqft, +appr over " + (Math.round(d.totalMonths * 10) / 10) + " mo"
        : "direct") + ")", U.fmtUSDc(d.arv), { strong: true }),
      centRow("− Land price", d.landPrice),
      centRow("− Land closing + diligence (survey, soil, title)", d.landCostsTotal),
      d.softTotal > 0 ? centRow("− Soft costs (plans, engineering, permits, fees)", d.softTotal) : null,
      d.siteTotal > 0 ? centRow("− Site work (clearing, pad, utilities, driveway)", d.siteTotal) : null,
      centRow(d.budgetBasis === "allin"
        ? "− Build budget, all-in (" + U.fmtSqft(d.sqft) + " × " + U.fmtUSD(state.construction.allInPsf) + " — incl. site, soft, contingency)"
        : "− Construction (" + U.fmtSqft(d.sqft) + " × " + U.fmtUSD(state.construction.costPerSqft) + ")", d.construction),
      d.contingency > 0 ? centRow("− Contingency (" + U.fmtPct(state.construction.contingencyPct) + ")", d.contingency) : null,
      d.demoSeparate > 0 ? centRow("− Demolition (teardown — never inside a psf quote)", d.demoSeparate) : null,
      d.costFee > 0 ? centRow("− Your fee, cost side (" + feeLabel(d) + ")", d.costFee) : null,
      centRow("− Financing fees", d.financingFees),
      centRow("− Loan interest (build + unsold months)", d.interestTotal),
      centRow("− Carry (property tax, insurance, utilities, dumpster, lawn)", d.carryTotal),
      centRow("− Selling (commissions, title, closing, staging, concessions)", d.sellingTotal),
      row("= Total cost", U.fmtUSDc(d.totalCost), { sub: true }),
      row("= Gross profit", U.fmtUSDc(d.grossProfit), { strong: true, neg: d.isLoss, pos: !d.isLoss })
    ]);
    if (d.isLoss) {
      costRows.appendChild(U.el("div", { class: "tax-note", text:
        "This deal loses money at current inputs — investors receive nothing; " +
        (d.sponsorFee > 0 ? "your " + U.fmtUSD(d.sponsorFee) + " fee is still owed (from capital)." : "no fee is taken.") }));
    }

    // waterfall
    var waterfallRows = U.el("div", { class: "bb-rows" }, [
      row("Gross profit", U.fmtUSDc(d.grossProfit), { neg: d.isLoss }),
      d.profitFee > 0 ? centRow("− Your profit-side fee (" + U.fmtPct(U.parseNum(state.sponsor.feePctProfit), 0) + ")", d.profitFee) : null,
      d.feeFloorTopUp > 0 ? centRow("− Fee floor top-up (to your " + U.fmtUSD(U.parseNum(state.sponsor.feeMinimum)) + " minimum)", d.feeFloorTopUp) : null,
      row("= Distributable to the money", U.fmtUSDc(d.distributable), { sub: true, neg: d.distributable < 0, pos: d.distributable > 0 }),
      row("Investor capital (all investors)", U.fmtUSD(d.investorCapital)),
      row("Preferred/hurdle owed", U.fmtUSD(d.hurdleOwed)),
      row("Preferred/hurdle paid", U.fmtUSD(d.hurdlePaid)),
      row("Remaining after hurdle", U.fmtUSD(d.profitAfterHurdle), { sub: true }),
      row("Investor split (" + U.fmtPct(U.parseNum(state.waterfall.investorSplitPct), 0) + ")", U.fmtUSD(d.investorSplitShare)),
      U.parseNum(state.waterfall.investorSplitPct) < 1 ? row("Your promote (" + U.fmtPct(1 - U.parseNum(state.waterfall.investorSplitPct), 0) + ")", U.fmtUSD(d.sponsorPromote)) : null,
      row("= Investor total", U.fmtUSD(d.investorTotal), { strong: true }),
      row("= Your total (fee" + (d.sponsorPromote > 0 ? " + promote" : "") + ")", U.fmtUSD(d.sponsorTotal), { strong: true })
    ]);

    // per-investor + tax
    var taxRows = U.el("div", { class: "bb-rows" });
    d.investorResults.forEach(function (inv) {
      taxRows.appendChild(row((inv.name || "Investor") + " — " + U.fmtPct(inv.share, 0) + " ownership", U.fmtUSD(inv.distribution)));
      taxRows.appendChild(row("  Est. tax (ordinary income, stacked on their salary)", U.fmtUSDparen(-inv.tax)));
      taxRows.appendChild(row("  = Net after tax", U.fmtUSDparen(inv.netAfterTax), { sub: true, neg: inv.netAfterTax < 0 }));
    });
    taxRows.appendChild(row("You — total (" + feeLabel(d) + (d.sponsorPromote > 0 ? " + promote" : "") + ")", U.fmtUSD(d.sponsorTotal), { strong: true }));
    taxRows.appendChild(row("  Est. bracket tax", U.fmtUSDparen(-d.sponsorBracketTax)));
    taxRows.appendChild(row("  Self-employment tax (active dealer income)", U.fmtUSDparen(-d.sponsorSeTax)));
    taxRows.appendChild(row("  = Net after tax", U.fmtUSDparen(d.sponsorNetAfterTax), { strong: true, neg: d.sponsorNetAfterTax < 0 }));
    var taxDisclaimer = U.el("div", { class: "tax-note", text: window.TaxBrackets ? window.TaxBrackets.DISCLAIMER :
      "Estimates only, not tax advice." });

    var actions = U.el("div", { class: "input-actions" }, [
      U.el("button", { class: "btn btn--primary", type: "button", onclick: saveDeal }, ["＋ Save deal"]),
      U.el("button", { class: "btn", type: "button", onclick: printReport }, ["🖨 Investor one-pager"]),
      U.el("button", { class: "btn", type: "button", onclick: copyPitchNumbers,
        title: "Copies the DEAL block for pitch.html — paste it over the one in that file" }, ["📋 Copy pitch numbers"]),
      U.el("span", { id: "sd_flash", class: "flash" })
    ]);

    resultHost.appendChild(health);
    resultHost.appendChild(headline);
    resultHost.appendChild(marketNote);
    resultHost.appendChild(buildStackBar(d));
    resultHost.appendChild(buildBleedCallout(d));
    resultHost.appendChild(chips);
    if (capitalNote) resultHost.appendChild(capitalNote);
    resultHost.appendChild(subhead("Cash the deal will need, month by month"));
    resultHost.appendChild(buildCashCurve());
    var killTable = buildKillTable(d);
    if (killTable) {
      resultHost.appendChild(subhead("What kills this deal"));
      resultHost.appendChild(killTable);
    }
    resultHost.appendChild(subhead("Fee negotiation — what each structure pays you on this deal"));
    resultHost.appendChild(buildFeeTable(d));
    resultHost.appendChild(subhead("If it sells slower…"));
    resultHost.appendChild(buildMonthsStrip(d));
    resultHost.appendChild(subhead("Sensitivity — sale price vs. build cost"));
    resultHost.appendChild(buildSensitivity());
    var tierTable = buildTierTable();
    if (tierTable) {
      resultHost.appendChild(subhead("What should you build on this lot?"));
      resultHost.appendChild(tierTable);
    }
    resultHost.appendChild(subhead("Financing"));
    resultHost.appendChild(finRows);
    resultHost.appendChild(subhead("Cost stack & profit (exact cents)"));
    resultHost.appendChild(costRows);
    resultHost.appendChild(subhead("Distribution waterfall"));
    resultHost.appendChild(waterfallRows);
    resultHost.appendChild(subhead("Who gets what (after tax)"));
    resultHost.appendChild(taxRows);
    resultHost.appendChild(taxDisclaimer);
    resultHost.appendChild(actions);
  }

  function updateSubtotals() {
    var d = SM.compute(state);
    var map = {
      land: d.landPrice + d.landCostsTotal,
      soft: d.softTotal,
      site: d.siteTotal,
      construction: d.construction + d.contingency + d.demoSeparate,
      financing: d.financingFees + d.interestTotal,
      carry: d.carryTotal,
      selling: d.sellingTotal,
      sponsor: d.sponsorFee
    };
    Object.keys(subtotalEls).forEach(function (k) {
      if (map[k] != null) subtotalEls[k].textContent = U.fmtUSDshort(map[k]);
    });
  }

  function recalc() {
    readState();
    var t = SM.getTiers()[state.construction.tier];
    var activePsf = state.construction.budgetBasis !== "itemized"
      ? state.construction.allInPsf : state.construction.costPerSqft;
    if (t && (U.parseNum(activePsf) !== t.costPerSqft ||
              U.parseNum(state.arv.salePsf) !== t.salePsf)) {
      state.construction.tier = "custom";
      updateTierButtons();
    }
    updateConditionalVisibility();
    updateSubtotals();
    renderResult();
  }

  // ---- scenario toggle ------------------------------------------------------
  function setScenario(key) {
    state.scenario = key;
    Object.keys(scenarioBtns).forEach(function (k) {
      scenarioBtns[k].classList.toggle("is-active", k === key);
    });
    recalc();
  }
  function buildScenarioToggle() {
    var wrap = U.el("div", { class: "segmented sd-scenario-toggle" });
    Object.keys(SM.SCENARIOS).forEach(function (key) {
      var btn = U.el("button", {
        class: key === state.scenario ? "is-active" : "",
        type: "button", onclick: function () { setScenario(key); }
      }, [SM.SCENARIOS[key].label]);
      scenarioBtns[key] = btn;
      wrap.appendChild(btn);
    });
    return wrap;
  }

  // ---- saved deals ----------------------------------------------------------
  function listSaved() {
    try { var a = JSON.parse(localStorage.getItem(STORE_KEY) || "[]"); return Array.isArray(a) ? a : []; }
    catch (e) { return []; }
  }
  function writeSaved(a) { try { localStorage.setItem(STORE_KEY, JSON.stringify(a)); } catch (e) {} }
  function delSaved(id) { writeSaved(listSaved().filter(function (r) { return r.id !== id; })); drawSaved(); }

  function saveDeal() {
    readState();
    var d = SM.compute(state);
    var rec = {
      id: U.uuid(), createdAt: new Date().toISOString(),
      state: JSON.parse(JSON.stringify(state)),
      derived: {
        arv: d.arv, totalCost: d.totalCost, grossProfit: d.grossProfit,
        profitPctOfArv: d.profitPctOfArv, investorRoe: d.investorRoe,
        annualizedReturn: d.annualizedReturn, totalCashRequired: d.totalCashRequired,
        monthlyBleed: d.monthlyBleed, sponsorTotal: d.sponsorTotal,
        dealHealthy: d.dealHealthy, isLoss: d.isLoss
      }
    };
    var arr = listSaved(); arr.push(rec); writeSaved(arr);
    drawSaved(); flash("Saved");
    if (window.Compare) window.Compare.refresh();
  }

  function loadDeal(rec) {
    var merged = freshState();
    var st = rec.state || {};
    Object.keys(merged).forEach(function (k) {
      if (st[k] == null) return;
      if (Array.isArray(merged[k]) || typeof merged[k] !== "object") merged[k] = st[k];
      else Object.assign(merged[k], st[k]);
    });
    if (Array.isArray(st.investors) && st.investors.length) merged.investors = st.investors;
    // deals saved before the basis existed were itemized — never reinterpret them
    if (!st.construction || !st.construction.budgetBasis) merged.construction.budgetBasis = "itemized";
    state = merged;
    rebuildInvestorRows();
    rebuildCompRows();
    setInputsFromState();
    setScenario(state.scenario || "base");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function savedCard(r) {
    var v = r.derived || {};
    var name = (r.state && r.state.meta && (r.state.meta.projectName || r.state.meta.address)) || "Unnamed deal";
    var status = r.project && r.project.status;
    var statusLabel = status && window.Projects ? window.Projects.statusLabel(status) : null;
    return U.el("div", { class: "card" }, [
      U.el("div", { class: "card__top" }, [
        U.el("div", {}, [
          U.el("div", { class: "card__zip" + (v.isLoss ? " is-neg" : " is-pos"), text: U.fmtUSDparen(v.grossProfit || 0) }),
          U.el("div", { class: "card__label", text: name }),
          statusLabel ? U.el("div", { class: "card__status", text: "▸ " + statusLabel }) : null
        ]),
        U.el("span", { class: "card__flag " + (v.dealHealthy ? "card__flag--ok" : (v.isLoss ? "card__flag--over" : "")),
          text: v.dealHealthy ? "✓ Healthy" : (v.isLoss ? "✗ Loss" : "△ Thin") })
      ]),
      U.el("div", { class: "card__rows" }, [
        crow("Sale price", U.fmtUSD(v.arv || 0)),
        crow("Profit % of price", v.profitPctOfArv != null ? U.fmtPct(v.profitPctOfArv) : "—"),
        crow("Investor return (deal)", v.investorRoe != null ? U.fmtPct(v.investorRoe) : "—"),
        crow("Your take", U.fmtUSD(v.sponsorTotal || 0)),
        crow("Cash required", U.fmtUSD(v.totalCashRequired || 0))
      ]),
      U.el("div", { class: "card__actions" }, [
        U.el("button", { class: "btn", type: "button", onclick: function () { loadDeal(r); } }, ["Load"]),
        U.el("button", { class: "btn", type: "button", title: "Open in the Project tracker",
          onclick: function () {
            if (window.App) window.App.activate("projects");
            if (window.Projects) window.Projects.open(r.id);
          } }, ["Track"]),
        U.el("button", { class: "btn btn--danger", type: "button", onclick: function () { delSaved(r.id); } }, ["✕"])
      ])
    ]);
  }
  function crow(k, val) {
    return U.el("div", { class: "card__row" }, [
      U.el("span", { class: "k", text: k }), U.el("span", { class: "v", text: val })
    ]);
  }

  function drawSaved() {
    if (!savedHost) return;
    savedHost.innerHTML = "";
    var arr = listSaved().slice().sort(function (a, b) { return (b.createdAt || "").localeCompare(a.createdAt || ""); });
    savedHost.appendChild(U.el("div", { class: "section-title" }, [
      U.el("h2", { text: "Saved deals" }),
      U.el("span", { class: "label-cap", text: arr.length + (arr.length === 1 ? " deal" : " deals") })
    ]));
    if (!arr.length) {
      savedHost.appendChild(U.el("div", { class: "empty", text: "Price a deal above and hit “Save deal” to keep and compare it." }));
      return;
    }
    savedHost.appendChild(U.el("div", { class: "cards" }, arr.map(savedCard)));
  }

  var flashTimer = null;
  function flash(msg) {
    var n = document.getElementById("sd_flash"); if (!n) return;
    n.textContent = msg; n.classList.add("is-on");
    clearTimeout(flashTimer);
    flashTimer = setTimeout(function () { n.classList.remove("is-on"); n.textContent = ""; }, 1600);
  }

  function printReport() {
    readState();
    if (window.InvestorReport) window.InvestorReport.print(state);
  }

  // ---- pitch-deck export --------------------------------------------------
  // Builds the DEAL block pitch.html expects; paste it over the one in that
  // file and every slide, chart and table updates to this deal.
  function buildPitchBlock() {
    readState();
    var d = SM.compute(state);
    var down = SM.compute(Object.assign(JSON.parse(JSON.stringify(state)), { scenario: "downside" }));
    var g = SM.sensitivityGrid(state);
    var r1 = function (n) { return Math.round(n * 10) / 10; };
    var deal = {
      projectName: state.meta.projectName || "Spec home project",
      address: state.meta.address || "Houston, TX",
      date: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      sqft: Math.round(d.sqft),
      buildDays: Math.round(d.buildDays),
      totalMonths: r1(d.totalMonths),
      arv: Math.round(d.arv),
      totalCost: Math.round(d.totalCost),
      grossProfit: Math.round(d.grossProfit),
      profitPct: Math.round((d.profitPctOfArv || 0) * 1000) / 1000,
      capital: Math.round(d.investorCapital),
      cash: Math.round(d.totalCashRequired),
      loan: Math.round(d.loanAmount),
      ltc: Math.round((d.effectiveLtc || 0) * 100) / 100,
      interestTotal: Math.round(d.interestTotal),
      invTotal: Math.round(d.investorTotal),
      roe: Math.round((d.investorRoe || 0) * 1000) / 1000,
      ann: Math.round((d.annualizedReturn || 0) * 1000) / 1000,
      marketPct: U.parseNum(state.targets.marketReturnPct),
      hurdle: Math.round(d.hurdleOwed),
      prefLabel: state.waterfall.hurdleType === "prefPct" ? U.fmtPct(U.parseNum(state.waterfall.prefPct), 0) : "—",
      splitLabel: U.parseNum(state.waterfall.investorSplitPct) >= 1
        ? "100% of remaining profit to investors — my comp is the fee"
        : U.fmtPct(U.parseNum(state.waterfall.investorSplitPct), 0) + " to investors / " +
          U.fmtPct(1 - U.parseNum(state.waterfall.investorSplitPct), 0) + " to me above the pref",
      feeLabel: feeLabel(d) + " (" + U.fmtUSD(d.sponsorFee) + "; " + U.fmtUSD(U.parseNum(state.sponsor.feeMinimum)) + " minimum)",
      bleed: Math.round(d.monthlyBleed),
      beArv: Math.round(d.breakEvenArv || 0),
      beMo: r1(d.breakEvenExtraMonths),
      downProfit: Math.round(down.grossProfit),
      costs: [
        { label: "Land + closing & diligence", amount: Math.round(d.landPrice + d.landCostsTotal) },
        { label: "Soft costs & permits", amount: Math.round(d.softTotal) },
        { label: "Site work & landscaping", amount: Math.round(d.siteTotal) },
        { label: d.budgetBasis === "allin" ? "Build budget (all-in)" : "Construction + contingency",
          amount: Math.round(d.construction + d.contingency + d.demoSeparate) },
        { label: "My fee", amount: Math.round(d.sponsorFee), role: "fee" },
        { label: "Loan fees + interest + carry", amount: Math.round(d.financingFees + d.interestTotal + d.carryTotal) },
        { label: "Selling costs", amount: Math.round(d.sellingTotal) }
      ].filter(function (c) { return c.amount > 0; }),
      sens: {
        priceRows: g.arvMults.map(function (m) { return m === 1 ? "As projected" : (m > 1 ? "+" : "−") + Math.round(Math.abs(m - 1) * 100) + "%"; }),
        costCols: g.costMults.map(function (m) { return m === 1 ? "On budget" : "Cost +" + Math.round((m - 1) * 100) + "%"; }),
        cells: g.rows.map(function (r) { return r.map(function (c) { return Math.round(c.grossProfit); }); })
      },
      timeline: [
        { label: "Permit & prep", months: r1(d.mPermit), cls: "p1" },
        { label: "Build — " + Math.round(d.buildDays) + " days", months: r1(d.mBuild), cls: "p2" },
        { label: "List & sell", months: r1(d.mSell), cls: "p3" }
      ]
    };
    return "var DEAL = " + JSON.stringify(deal, null, 2) + ";";
  }
  function copyPitchNumbers() {
    var text = buildPitchBlock();
    var done = function () { flash("Pitch numbers copied"); };
    var fail = function () {
      var ta = U.el("textarea", { style: "position:fixed;opacity:0;" });
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { flash("Copy failed"); }
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fail);
    } else fail();
  }

  // ---- input cards ----------------------------------------------------------
  function inputCard(title, key, bodyChildren, startCollapsed) {
    var body = U.el("div", { class: "sd-card__body" }, bodyChildren);
    var cardEl = U.el("div", { class: "panel sd-card" + (startCollapsed ? " is-collapsed" : "") });
    var subtotal = null;
    if (key) {
      subtotal = U.el("span", { class: "sd-card__subtotal" });
      subtotalEls[key] = subtotal;
    }
    var head = U.el("button", { type: "button", class: "sd-card__head" }, [
      U.el("h3", { text: title }),
      subtotal,
      U.el("span", { class: "sd-card__chev" })
    ]);
    head.addEventListener("click", function () { cardEl.classList.toggle("is-collapsed"); });
    cardEl.appendChild(head);
    cardEl.appendChild(body);
    return cardEl;
  }

  // ---- init --------------------------------------------------------------
  function init(panel) {
    var fieldNodes = {};
    FIELD_DEFS.forEach(function (def) { fieldNodes[def.g + "_" + def.k] = fieldFor(def); });
    function grid(group, extras, skip) {
      skip = skip || [];
      var kids = defsFor(group).filter(function (d) { return skip.indexOf(d.k) === -1; })
        .map(function (d) { return fieldNodes[d.g + "_" + d.k]; });
      return U.el("div", { class: "field-grid" }, (extras || []).concat(kids));
    }

    wraps.feeFlat = fieldNodes.sponsor_feeFlat;
    wraps.feePctCost = fieldNodes.sponsor_feePctCost;
    wraps.feePctProfit = fieldNodes.sponsor_feePctProfit;
    wraps.feeMinimum = fieldNodes.sponsor_feeMinimum;
    wraps.prefPct = fieldNodes.waterfall_prefPct;
    wraps.hurdleFlatAmount = fieldNodes.waterfall_hurdleFlatAmount;
    wraps.salePsf = fieldNodes.arv_salePsf;
    wraps.appreciationRate = fieldNodes.arv_appreciationRate;
    wraps.direct = fieldNodes.arv_direct;
    wraps.allInPsf = fieldNodes.construction_allInPsf;
    wraps.costPerSqft = fieldNodes.construction_costPerSqft;
    wraps.contingency = fieldNodes.construction_contingencyPct;
    wraps.tierRow = buildTierToggle();
    var arvModeRow = buildArvModeToggle();
    var basisRow = buildBasisToggle();

    var inputCards = U.el("div", { class: "sd-input-cards" }, [
      U.el("div", { class: "panel-head sd-intro" }, [
        U.el("h2", { text: "Deal inputs" }),
        U.el("p", { text: "Live estimate — every keystroke recalculates. Every line is editable; defaults are Houston-area planning numbers." })
      ]),
      buildMlsCard(),
      inputCard("Project & timeline", null, [grid("meta"), grid("timeline")]),
      inputCard("Land", "land", [grid("land")]),
      inputCard("Build budget & sale price", "construction", [
        grid("construction", [basisRow, wraps.tierRow]),
        U.el("div", { class: "field-grid" }, [fieldNodes.site_demo]),
        arvModeRow,
        grid("arv"),
        buildCompHelper()
      ]),
      (wraps.softCard = inputCard("Soft costs & permits (itemized mode)", "soft", [grid("soft")])),
      (wraps.siteCard = inputCard("Site work (itemized mode)", "site", [grid("site", null, ["demo"])])),
      inputCard("Financing", "financing", [grid("financing")]),
      inputCard("Carry costs", "carry", [grid("carry")], true),
      inputCard("Selling costs", "selling", [grid("selling")]),
      inputCard("Your fee", "sponsor", [grid("sponsor")]),
      inputCard("Waterfall & targets", null, [
        U.el("div", { class: "field-grid" }, [
          fieldNodes.waterfall_hurdleType, wraps.prefPct, wraps.hurdleFlatAmount,
          fieldNodes.waterfall_investorSplitPct, fieldNodes.targets_profitPctOfArv
        ])
      ]),
      (function () {
        investorListHost = U.el("div", { class: "sd-investor-list" });
        var addBtn = U.el("button", { class: "btn", type: "button", onclick: addInvestor }, ["+ Add investor"]);
        return inputCard("Investors", null, [investorListHost, addBtn]);
      })()
    ]);

    resultHost = U.el("div", { class: "sd-result" });
    var resultPanel = U.el("section", { class: "panel results-panel" }, [
      U.el("div", { class: "results-head" }, [
        U.el("h2", { text: "Projected outcome" }),
        buildScenarioToggle()
      ]),
      resultHost
    ]);

    var grid2 = U.el("div", { class: "calc-grid" }, [inputCards, resultPanel]);
    savedHost = U.el("div", { id: "sd_saved" });
    panel.appendChild(grid2);
    panel.appendChild(savedHost);

    rebuildInvestorRows();
    rebuildCompRows();
    setInputsFromState();

    Object.keys(els).forEach(function (k) {
      els[k].addEventListener("input", recalc);
      if (els[k].tagName === "SELECT") els[k].addEventListener("change", recalc);
    });
    els.meta_zip.addEventListener("blur", setZipNote);

    recalc();
    drawSaved();
  }

  window.SpecDeal = {
    listSaved: listSaved,
    loadDeal: loadDeal,
    refreshSaved: drawSaved,
    getState: function () { return JSON.parse(JSON.stringify(readState())); },
    STORE_KEY: STORE_KEY,
    tab: { id: "specdeal", label: "Deal Analyzer", init: init }
  };
})();
