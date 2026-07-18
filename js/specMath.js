/* ============================================================
   specMath.js — RETest2 spec-home pro forma engine (window.SpecMath)
   Single source of truth for the build-to-sell deal model.
   ------------------------------------------------------------
   v2 changes vs the original RETest engine:
   - Build time is entered in DAYS (the builder frames 2,300+ sqft
     in ~60 days; 90–120 is the honest spec assumption with
     setbacks). Converted internally at 30.44 days/month.
   - Sponsor fee engine with the structures a first-deal
     negotiation might land on: flat $, % of construction cost,
     % of profit, or cost% + profit% hybrid — all subject to a
     minimum-fee floor (default $5,000 "for my time"). Cost-side
     fee sits in the cost stack; profit-side fee and any floor
     top-up are carved out of profit before the investor
     waterfall.
   - Waterfall runs on DISTRIBUTABLE profit (gross profit minus
     profit-fee minus floor top-up). Default split is 100% to
     investors above the pref — sponsor comp comes from the fee,
     promote is optional.
   All math is exact float; rounding happens only at display.
   ============================================================ */
(function () {
  "use strict";

  var U = window.Utils;
  var DAYS_PER_MONTH = 30.44;

  var SCENARIOS = {
    base:     { label: "Base",     arvMult: 1,    constructionMult: 1 },
    downside: { label: "Downside", arvMult: 0.90, constructionMult: 1.15 },
    upside:   { label: "Upside",   arvMult: 1.05, constructionMult: 0.95 }
  };

  // Tier presets pair an ALL-IN build budget $/sqft (the way costs are
  // actually quoted: vertical + site + soft + contingency) with the sale
  // $/sqft that finish level earns. STARTING presets — the owner edits them
  // to match real local spreads (persisted in localStorage). Key is
  // versioned: v1 tiers were vertical-only and must not carry over.
  var TIERS_KEY = "re2_tiers_v2";
  var DEFAULT_TIERS = {
    builder: { label: "Builder-grade", costPerSqft: 155, salePsf: 245 },
    mid:     { label: "Mid-spec",      costPerSqft: 180, salePsf: 305 },
    high:    { label: "High-end",      costPerSqft: 225, salePsf: 380 }
  };
  function getTiers() {
    try {
      var raw = localStorage.getItem(TIERS_KEY);
      if (raw) {
        var t = JSON.parse(raw);
        if (t && t.builder && t.mid && t.high) return t;
      }
    } catch (e) {}
    return JSON.parse(JSON.stringify(DEFAULT_TIERS));
  }
  function setTiers(t) {
    try { localStorage.setItem(TIERS_KEY, JSON.stringify(t)); } catch (e) {}
  }

  var FEE_MODES = {
    none:      { label: "No fee (margin stays in the deal)" },
    flat:      { label: "Flat $ (locked at signing)" },
    pctCost:   { label: "% of construction cost" },
    pctProfit: { label: "% of profit" },
    hybrid:    { label: "% of cost + % of profit" }
  };

  var HEALTH = { minAnnualized: 0.20, minProfitPct: 0.15 };

  var DEFAULTS = {
    meta: { projectName: "", address: "", zip: "" },
    land: {
      price: 100000, loanBalance: 0, acqClosingPct: 0.015,
      survey: 550, soilTest: 600, titleLegal: 400
    },
    soft: {
      plans: 2500, engineering: 1800, permits: 3500,
      impactTapFees: 5000, hoaFees: 350
    },
    site: {
      clearing: 5000, padGrading: 10000, utilityConnections: 4000,
      drivewayFlatwork: 8000, landscaping: 6000, demo: 0
    },
    // budgetBasis "allin": ONE build-budget number the way costs are quoted
    // (vertical + site + soft + contingency all inside the $/sqft), which is
    // also what the construction loan funds. "itemized": vertical-only
    // costPerSqft plus the separate soft/site/contingency line items.
    construction: { sqft: 2338, budgetBasis: "allin", allInPsf: 180, costPerSqft: 150, contingencyPct: 0.075, tier: "mid" },
    arv: { mode: "psf", salePsf: 305, direct: 715000, appreciationRate: 0.035 },
    timeline: { monthsToPermit: 1.5, buildDays: 120, monthsToSell: 3 },
    financing: {
      equityPct: 0.20, ltcCap: 0.85, ltvCap: 0.70, rate: 0.10, avgDrawPct: 0.55,
      originationPct: 0.015, appraisal: 650, drawInspections: 750,
      loanTermMonths: 12, extensionPct: 0.005
    },
    carry: {
      propertyTaxRate: 0.022, buildersRisk: 3500, glInsurance: 0,
      utilitiesMo: 250, dumpsterMo: 350, lawnMo: 200
    },
    selling: {
      commissionPct: 0.055, titlePolicyPct: 0.006, closingFlat: 1000,
      staging: 2500, concessions: 5000, warranty: 600, makeReady: 1500
    },
    sponsor: {
      feeMode: "pctCost", feeFlat: 15000, feePctCost: 0.10, feePctProfit: 0.20,
      feeMinimum: 5000, estAnnualIncome: 0, filingStatus: "mfj"
    },
    waterfall: { hurdleType: "prefPct", prefPct: 0.08, hurdleFlatAmount: 0, investorSplitPct: 1.00 },
    targets: { profitPctOfArv: 0.10, marketReturnPct: 0.12 }
  };

  function clone(s) { return JSON.parse(JSON.stringify(s)); }
  function n(v) { return U.parseNum(v); }

  // ---- compute -------------------------------------------------------
  // ov (optional): {arvMult, constructionMult, monthsToSell, landPrice, arvAbs}
  // — direct overrides used by the solvers; they replace the scenario
  // multipliers so sensitivity is always relative to the entered numbers.
  function compute(s, ov) {
    ov = ov || {};
    var scenario = SCENARIOS[s.scenario] || SCENARIOS.base;
    var arvMult = ov.arvMult != null ? ov.arvMult : scenario.arvMult;
    var conMult = ov.constructionMult != null ? ov.constructionMult : scenario.constructionMult;

    // ---- timeline (build entered in days) ----
    var mPermit = n(s.timeline.monthsToPermit);
    var buildDays = n(s.timeline.buildDays);
    var mBuild = buildDays / DAYS_PER_MONTH;
    var mSell = ov.monthsToSell != null ? n(ov.monthsToSell) : n(s.timeline.monthsToSell);
    var totalMonths = mPermit + mBuild + mSell;
    var holdYears = totalMonths / 12;

    // ---- ARV ----
    var sqft = n(s.construction.sqft);
    var apprFactor = Math.pow(1 + n(s.arv.appreciationRate), holdYears);
    var arvBase = s.arv.mode === "direct"
      ? n(s.arv.direct)
      : sqft * n(s.arv.salePsf) * apprFactor;
    var arv = ov.arvAbs != null ? n(ov.arvAbs) : arvBase * arvMult;

    // ---- land ----
    var landPrice = ov.landPrice != null ? n(ov.landPrice) : n(s.land.price);
    var landLoanBalance = n(s.land.loanBalance);
    var acqClosing = landPrice * n(s.land.acqClosingPct);
    var landDiligence = n(s.land.survey) + n(s.land.soilTest) + n(s.land.titleLegal);
    var landCostsTotal = acqClosing + landDiligence;          // excl. the price itself

    // ---- build budget: all-in (one number) or itemized ----
    // Legacy saved states predate budgetBasis — they were itemized.
    var basis = s.construction.budgetBasis || "itemized";
    var softTotal, siteTotal, construction, contingency, demoSeparate;
    if (basis === "allin") {
      construction = sqft * n(s.construction.allInPsf) * conMult;
      softTotal = 0; siteTotal = 0; contingency = 0;
      demoSeparate = n(s.site.demo);        // teardowns are never in a psf quote
    } else {
      softTotal = n(s.soft.plans) + n(s.soft.engineering) + n(s.soft.permits)
        + n(s.soft.impactTapFees) + n(s.soft.hoaFees);
      siteTotal = n(s.site.clearing) + n(s.site.padGrading)
        + n(s.site.utilityConnections) + n(s.site.drivewayFlatwork)
        + n(s.site.landscaping) + n(s.site.demo);
      construction = sqft * n(s.construction.costPerSqft) * conMult;
      contingency = n(s.construction.contingencyPct) * construction;
      demoSeparate = 0;                     // demo is inside siteTotal here
    }
    var hardTotal = construction + contingency + siteTotal + demoSeparate;
    var budgetCosts = hardTotal + softTotal;                   // lender-fundable budget

    // ---- down payment / loan sizing ----
    // Lenders test three limits and the WORST one wins: the equity rule,
    // the loan-to-COST cap, and the loan-to-VALUE cap against the appraised
    // completed value. Whichever binds is reported so the user knows what to
    // negotiate (or which appraisal to fight).
    var equityPct = n(s.financing.equityPct);
    var ltcCap = n(s.financing.ltcCap);
    var ltvCap = n(s.financing.ltvCap);
    var totalProject = landPrice + budgetCosts;
    var landEquity = landPrice - landLoanBalance;
    var requiredEquity = equityPct * totalProject;
    var cashFromEquityRule = Math.max(requiredEquity - landEquity, 0);
    var cashFromLtcCap = Math.max(totalProject - (ltcCap * totalProject) - landEquity, 0);
    var cashNeeded = Math.max(cashFromEquityRule, cashFromLtcCap, 0);
    var loanBeforeLtv = Math.max(totalProject - cashNeeded - landEquity, 0);
    var maxLoanByLtv = ltvCap > 0 ? ltvCap * arv : Infinity;
    var ltvShortfall = Math.max(0, loanBeforeLtv - maxLoanByLtv);
    var loanAmount = loanBeforeLtv - ltvShortfall;
    cashNeeded += ltvShortfall;                 // appraisal gap is filled with cash
    var bindingConstraint = ltvShortfall > 0 ? "ltv"
      : (cashNeeded > 0
          ? (cashFromEquityRule >= cashFromLtcCap ? "equity" : "ltc")
          : "landEquity");
    var effectiveLtc = totalProject > 0 ? loanAmount / totalProject : null;
    var effectiveLtv = arv > 0 ? loanAmount / arv : null;

    // ---- financing fees ----
    // The loan clock starts when construction closes (after permitting) and
    // runs through the sale. Blowing past the note's term costs an extension
    // fee — a real-world gotcha worth modeling explicitly.
    var loanMonths = mBuild + mSell;
    var loanTermMonths = n(s.financing.loanTermMonths);
    var extensionFee = (loanTermMonths > 0 && loanMonths > loanTermMonths)
      ? loanAmount * n(s.financing.extensionPct) : 0;
    var origination = loanAmount * n(s.financing.originationPct);
    var financingFees = origination + n(s.financing.appraisal)
      + n(s.financing.drawInspections) + extensionFee;

    // ---- interest: partial draws during build, FULL balance while unsold ----
    var rate = n(s.financing.rate);
    var avgDrawPct = n(s.financing.avgDrawPct);
    var monthlyFullInterest = loanAmount * rate / 12;
    var interestBuild = loanAmount * rate * (mBuild / 12) * avgDrawPct;
    var interestSell = monthlyFullInterest * mSell;
    var interestTotal = interestBuild + interestSell;

    // ---- carry (non-interest) ----
    var taxRate = n(s.carry.propertyTaxRate);
    var propTaxPreSale = landPrice * taxRate * ((mPermit + mBuild) / 12);
    var propTaxSale = arv * taxRate * (mSell / 12);
    var propTax = propTaxPreSale + propTaxSale;
    var insuranceCarry = n(s.carry.buildersRisk) + n(s.carry.glInsurance);
    var utilitiesCarry = n(s.carry.utilitiesMo) * (mBuild + mSell);
    var dumpsterCarry = n(s.carry.dumpsterMo) * mBuild;
    var lawnCarry = n(s.carry.lawnMo) * mSell;
    var carryTotal = propTax + insuranceCarry + utilitiesCarry + dumpsterCarry + lawnCarry;

    // ---- selling ----
    // Commissions + the owner's title policy scale with price (TX title rates
    // are value-based); escrow/recording/doc fees, staging, concessions,
    // warranty and punch-out are flat.
    var sellVarPct = n(s.selling.commissionPct) + n(s.selling.titlePolicyPct);
    var sellingVariable = arv * sellVarPct;
    var sellingFixed = n(s.selling.closingFlat) + n(s.selling.staging)
      + n(s.selling.concessions) + n(s.selling.warranty) + n(s.selling.makeReady);
    var sellingTotal = sellingVariable + sellingFixed;

    // ---- sponsor fee, cost side ----
    // flat and %-of-cost fees are project costs (they exist win or lose);
    // %-of-profit fee and the floor top-up are carved out of profit below.
    var feeMode = s.sponsor.feeMode;
    var costFee = 0;
    if (feeMode === "flat") costFee = n(s.sponsor.feeFlat);
    else if (feeMode === "pctCost" || feeMode === "hybrid") costFee = n(s.sponsor.feePctCost) * construction;

    // ---- total cost & deal profit (before profit-side fee) ----
    var totalCost = landPrice + landCostsTotal + softTotal + siteTotal
      + construction + contingency + demoSeparate + costFee
      + financingFees + interestTotal + carryTotal + sellingTotal;
    var grossProfit = arv - totalCost;
    var isLoss = grossProfit <= 0;
    var profitPctOfArv = arv > 0 ? grossProfit / arv : null;

    // ---- sponsor fee, profit side + minimum floor ----
    var profitFee = (feeMode === "pctProfit" || feeMode === "hybrid") && grossProfit > 0
      ? n(s.sponsor.feePctProfit) * grossProfit : 0;
    var feeMinimum = n(s.sponsor.feeMinimum);
    var feeBeforeFloor = costFee + profitFee;
    var feeFloorTopUp = feeMode === "none" ? 0 : Math.max(0, feeMinimum - feeBeforeFloor);
    var sponsorFee = feeBeforeFloor + feeFloorTopUp;

    // what's actually left to distribute to the money
    var distributable = grossProfit - profitFee - feeFloorTopUp;

    // ---- monthly bleed ----
    var bleedInterest = monthlyFullInterest;
    var bleedTax = arv * taxRate / 12;
    var bleedOther = n(s.carry.utilitiesMo) + n(s.carry.lawnMo);
    var monthlyBleed = bleedInterest + bleedTax + bleedOther;

    // ---- cash & deal-level returns ----
    var totalCashRequired = landPrice + landCostsTotal + cashNeeded + financingFees;
    var dealRoi = totalCashRequired > 0 ? grossProfit / totalCashRequired : null;
    var annualizedDealRoi = (dealRoi != null && totalMonths > 0) ? dealRoi * (12 / totalMonths) : null;

    // ---- waterfall on the distributable pool ----
    var investors = s.investors || [];
    var investorCapital = investors.reduce(function (sum, inv) { return sum + n(inv.capital); }, 0);
    var pool = Math.max(distributable, 0);
    var hurdleType = s.waterfall.hurdleType;
    var hurdleOwed = 0;
    if (hurdleType === "prefPct") hurdleOwed = investorCapital * n(s.waterfall.prefPct) * holdYears;
    else if (hurdleType === "flatDollar") hurdleOwed = n(s.waterfall.hurdleFlatAmount);
    var investorSplitPct = n(s.waterfall.investorSplitPct);

    var hurdlePaid = Math.min(hurdleOwed, pool);
    var profitAfterHurdle = Math.max(pool - hurdleOwed, 0);
    var investorSplitShare = profitAfterHurdle * investorSplitPct;
    var sponsorPromote = profitAfterHurdle * (1 - investorSplitPct);
    var investorTotal = hurdlePaid + investorSplitShare;
    var sponsorTotal = sponsorFee + sponsorPromote;

    // per-investor pro-rata by ownership %, taxed as ordinary dealer income
    var ownershipSum = investors.reduce(function (sum, inv) { return sum + n(inv.ownershipPct); }, 0);
    var TB = window.TaxBrackets;
    var investorResults = investors.map(function (inv) {
      var share = ownershipSum > 0
        ? n(inv.ownershipPct) / ownershipSum
        : (investors.length ? 1 / investors.length : 0);
      var distribution = investorTotal * share;
      var tax = TB ? TB.taxOnDistribution(inv.filingStatus, n(inv.estAnnualIncome), distribution) : 0;
      return Object.assign({}, inv, {
        share: share, distribution: distribution, tax: tax, netAfterTax: distribution - tax
      });
    });

    var sponsorBracketTax = TB ? TB.taxOnDistribution(s.sponsor.filingStatus, n(s.sponsor.estAnnualIncome), sponsorTotal) : 0;
    var sponsorSeTax = TB ? TB.seTax(sponsorTotal, n(s.sponsor.estAnnualIncome)) : 0;
    var sponsorNetAfterTax = sponsorTotal - sponsorBracketTax - sponsorSeTax;

    // ---- headline metrics ----
    var investorRoe = investorCapital > 0 ? investorTotal / investorCapital : null;
    var annualizedReturn = (investorRoe != null && totalMonths > 0) ? investorRoe * (12 / totalMonths) : null;
    var dealHealthy = annualizedReturn != null && annualizedReturn >= HEALTH.minAnnualized &&
      profitPctOfArv != null && profitPctOfArv >= HEALTH.minProfitPct;
    var capitalShortfall = totalCashRequired - investorCapital;

    // ---- break-evens (numeric, so the fee floor's kink is handled exactly) ----
    // Only solved on a plain top-level compute — solver/table calls pass ov
    // and don't need it (keeps MAO from nesting 48×48 iterations).
    var breakEvenArv = null;
    if (ov.arvAbs == null && ov.landPrice == null && ov.arvMult == null &&
        ov.constructionMult == null && ov.monthsToSell == null) {
      var lo = 0, hi = Math.max(arv * 2, totalCost * 2, 1);
      for (var i = 0; i < 48; i++) {
        var mid = (lo + hi) / 2;
        var dm = compute(s, { arvMult: arvMult, constructionMult: conMult, monthsToSell: mSell, landPrice: landPrice, arvAbs: mid });
        if (dm.grossProfit < 0) lo = mid; else hi = mid;
      }
      breakEvenArv = (lo + hi) / 2;
    }
    var breakEvenExtraMonths = (!isLoss && monthlyBleed > 0) ? grossProfit / monthlyBleed : 0;

    return {
      scenario: s.scenario,
      // timeline
      mPermit: mPermit, buildDays: buildDays, mBuild: mBuild, mSell: mSell,
      totalMonths: totalMonths, holdYears: holdYears,
      // value
      arv: arv, apprFactor: apprFactor, sqft: sqft,
      // cost groups
      landPrice: landPrice, acqClosing: acqClosing, landDiligence: landDiligence, landCostsTotal: landCostsTotal,
      softTotal: softTotal, siteTotal: siteTotal, budgetBasis: basis, demoSeparate: demoSeparate,
      construction: construction, contingency: contingency, hardTotal: hardTotal, budgetCosts: budgetCosts,
      // sponsor fee
      feeMode: feeMode, costFee: costFee, profitFee: profitFee,
      feeFloorTopUp: feeFloorTopUp, sponsorFee: sponsorFee,
      // financing
      totalProject: totalProject, landEquity: landEquity, requiredEquity: requiredEquity,
      cashFromEquityRule: cashFromEquityRule, cashFromLtcCap: cashFromLtcCap,
      cashNeeded: cashNeeded, loanAmount: loanAmount, effectiveLtc: effectiveLtc,
      effectiveLtv: effectiveLtv, ltvShortfall: ltvShortfall, bindingConstraint: bindingConstraint,
      origination: origination, financingFees: financingFees,
      loanMonths: loanMonths, loanTermMonths: loanTermMonths, extensionFee: extensionFee,
      interestBuild: interestBuild, interestSell: interestSell, interestTotal: interestTotal,
      monthlyFullInterest: monthlyFullInterest,
      // carry
      propTaxPreSale: propTaxPreSale, propTaxSale: propTaxSale, propTax: propTax,
      insuranceCarry: insuranceCarry, utilitiesCarry: utilitiesCarry,
      dumpsterCarry: dumpsterCarry, lawnCarry: lawnCarry, carryTotal: carryTotal,
      // selling
      sellingVariable: sellingVariable, sellingFixed: sellingFixed, sellingTotal: sellingTotal,
      // bottom line
      totalCost: totalCost, grossProfit: grossProfit, isLoss: isLoss, profitPctOfArv: profitPctOfArv,
      distributable: distributable,
      // bleed + break-evens
      monthlyBleed: monthlyBleed, bleedInterest: bleedInterest, bleedTax: bleedTax, bleedOther: bleedOther,
      breakEvenArv: breakEvenArv, breakEvenExtraMonths: breakEvenExtraMonths,
      // cash + returns
      totalCashRequired: totalCashRequired, dealRoi: dealRoi, annualizedDealRoi: annualizedDealRoi,
      capitalShortfall: capitalShortfall,
      // waterfall
      investorCapital: investorCapital, hurdleOwed: hurdleOwed, hurdlePaid: hurdlePaid,
      profitAfterHurdle: profitAfterHurdle, investorSplitShare: investorSplitShare,
      sponsorPromote: sponsorPromote, investorTotal: investorTotal, sponsorTotal: sponsorTotal,
      investorResults: investorResults, ownershipSum: ownershipSum,
      sponsorBracketTax: sponsorBracketTax, sponsorSeTax: sponsorSeTax, sponsorNetAfterTax: sponsorNetAfterTax,
      // headline
      investorRoe: investorRoe, annualizedReturn: annualizedReturn, dealHealthy: dealHealthy
    };
  }

  // ---- solvers / tables ------------------------------------------------

  function maxLandOffer(s, targetPct) {
    if (targetPct == null) targetPct = (s.targets && n(s.targets.profitPctOfArv)) || 0.10;
    var base = clone(s); base.scenario = "base";
    var atZero = compute(base, { landPrice: 0 });
    if (atZero.arv <= 0 || atZero.grossProfit < targetPct * atZero.arv) return null;
    var lo = 0, hi = atZero.arv;
    for (var i = 0; i < 48; i++) {
      var mid = (lo + hi) / 2;
      var d = compute(base, { landPrice: mid });
      if (d.grossProfit - targetPct * d.arv > 0) lo = mid; else hi = mid;
    }
    return lo;
  }

  function sensitivityGrid(s) {
    var arvMults = [1.05, 1.0, 0.95, 0.90];
    var costMults = [1.0, 1.10, 1.20];
    var base = clone(s); base.scenario = "base";
    var rows = arvMults.map(function (am) {
      return costMults.map(function (cm) {
        var d = compute(base, { arvMult: am, constructionMult: cm });
        return { arvMult: am, costMult: cm, grossProfit: d.grossProfit,
          profitPctOfArv: d.profitPctOfArv, healthy: d.dealHealthy, isLoss: d.isLoss };
      });
    });
    return { arvMults: arvMults, costMults: costMults, rows: rows };
  }

  function monthsToSellStrip(s, monthsList) {
    monthsList = monthsList || [1, 2, 3, 4, 6, 9];
    var base = clone(s); base.scenario = "base";
    return monthsList.map(function (m) {
      var d = compute(base, { monthsToSell: m });
      return { months: m, grossProfit: d.grossProfit, isLoss: d.isLoss,
        annualizedReturn: d.annualizedReturn, monthlyBleed: d.monthlyBleed };
    });
  }

  // ---- peak cash exposure -------------------------------------------------
  // Monthly out-of-pocket curve for the investors: land close, soft costs
  // floated through permitting (reimbursed at first draw), down payment +
  // loan fees at loan closing, interest/carry during build, full bleed while
  // listed, everything + profit back at sale. Simplified to whole months —
  // the point is the PEAK: the most cash the deal can demand and when.
  function cashCurve(s) {
    var base = clone(s); base.scenario = "base";
    var d = compute(base);
    var taxMoLand = d.landPrice * n(s.carry.propertyTaxRate) / 12;
    var pts = [];
    var cum = 0;
    function pt(m, note) { pts.push({ m: m, out: cum, note: note || "" }); }

    cum += d.landPrice + d.landCostsTotal;                 // month 0: land closes (cash)
    pt(0, "Land closes");

    var permitMo = Math.max(1, Math.ceil(d.mPermit));
    var softPerMo = d.softTotal / permitMo;                // plans/permits paid out of pocket
    for (var i = 1; i <= permitMo; i++) {
      cum += softPerMo + taxMoLand;
      pt(i, i === permitMo ? "Permitted" : "");
    }

    var buildMo = Math.max(1, Math.ceil(d.mBuild));
    var intPerMo = d.interestBuild / buildMo;
    for (var b = 1; b <= buildMo; b++) {
      if (b === 1) {
        // loan closes: down payment + fees in, floated soft costs reimbursed
        cum += d.cashNeeded + d.financingFees - d.softTotal;
      }
      cum += intPerMo + taxMoLand + n(s.carry.utilitiesMo) + n(s.carry.dumpsterMo)
           + (b === 1 ? d.insuranceCarry : 0);
      pt(permitMo + b, b === 1 ? "Loan closes · first draw" : (b === buildMo ? "Build complete" : ""));
    }

    var sellMo = Math.max(1, Math.ceil(d.mSell));
    for (var sm = 1; sm <= sellMo; sm++) {
      cum += d.monthlyBleed + (sm === 1 ? n(s.selling.staging) + n(s.selling.makeReady) : 0);
      pt(permitMo + buildMo + sm, "");
    }

    var peak = pts[0];
    pts.forEach(function (p) { if (p.out > peak.out) peak = p; });
    // sale closes: loan repaid from proceeds, cash + profit distributed
    pts.push({ m: permitMo + buildMo + sellMo, out: -d.grossProfit, note: "Sale closes — cash back + profit", recovery: true });

    return { points: pts, peak: peak.out, peakMonth: peak.m, capital: d.investorCapital,
      shortfall: peak.out - d.investorCapital };
  }

  function tierCompare(s) {
    var tiers = getTiers();
    return Object.keys(tiers).map(function (key) {
      var t = tiers[key];
      var s2 = clone(s); s2.scenario = "base";
      // tier build numbers are ALL-IN; apply to whichever basis is active
      if ((s2.construction.budgetBasis || "itemized") === "allin") s2.construction.allInPsf = t.costPerSqft;
      else s2.construction.costPerSqft = t.costPerSqft;
      s2.arv.mode = "psf";
      s2.arv.salePsf = t.salePsf;
      var d = compute(s2);
      return { key: key, label: t.label, costPerSqft: t.costPerSqft, salePsf: t.salePsf,
        arv: d.arv, grossProfit: d.grossProfit, profitPctOfArv: d.profitPctOfArv,
        investorRoe: d.investorRoe, annualizedReturn: d.annualizedReturn,
        healthy: d.dealHealthy, isLoss: d.isLoss };
    });
  }

  // "What would each fee structure pay me on THIS deal?" — the negotiation
  // table. Uses the entered flat/%/floor values for every structure.
  function feeCompare(s) {
    return ["flat", "pctCost", "pctProfit", "hybrid"].map(function (m) {
      var s2 = clone(s); s2.scenario = "base";
      s2.sponsor.feeMode = m;
      var d = compute(s2);
      var detail;
      if (m === "flat") detail = U.fmtUSD(n(s.sponsor.feeFlat)) + " locked";
      else if (m === "pctCost") detail = U.fmtPct(n(s.sponsor.feePctCost), 0) + " of construction";
      else if (m === "pctProfit") detail = U.fmtPct(n(s.sponsor.feePctProfit), 0) + " of profit";
      else detail = U.fmtPct(n(s.sponsor.feePctCost), 0) + " of cost + " + U.fmtPct(n(s.sponsor.feePctProfit), 0) + " of profit";
      return { mode: m, label: FEE_MODES[m].label, detail: detail,
        sponsorFee: d.sponsorFee, feeFloorTopUp: d.feeFloorTopUp,
        sponsorTotal: d.sponsorTotal, sponsorNetAfterTax: d.sponsorNetAfterTax,
        investorTotal: d.investorTotal, annualizedReturn: d.annualizedReturn,
        paidOnLoss: (m === "flat" || m === "pctCost" || m === "hybrid") };
    });
  }

  window.SpecMath = {
    SCENARIOS: SCENARIOS,
    DEFAULT_TIERS: DEFAULT_TIERS,
    getTiers: getTiers,
    setTiers: setTiers,
    FEE_MODES: FEE_MODES,
    HEALTH: HEALTH,
    DEFAULTS: DEFAULTS,
    DAYS_PER_MONTH: DAYS_PER_MONTH,
    compute: compute,
    maxLandOffer: maxLandOffer,
    sensitivityGrid: sensitivityGrid,
    monthsToSellStrip: monthsToSellStrip,
    tierCompare: tierCompare,
    feeCompare: feeCompare,
    cashCurve: cashCurve
  };
})();
