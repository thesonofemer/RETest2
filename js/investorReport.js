/* ============================================================
   investorReport.js — RETest2 printable investor one-pager
   (window.InvestorReport)
   Honest by design: the sponsor fee (whatever structure was
   negotiated) is a visible line, the downside scenario and the
   monthly bleed are on the page before anyone asks.
   ============================================================ */
(function () {
  "use strict";

  var U = window.Utils;
  var SM = window.SpecMath;

  function el(tag, cls, children, text) {
    var attrs = {};
    if (cls) attrs.class = cls;
    if (text != null) attrs.text = text;
    return U.el(tag, attrs, children || []);
  }

  function kv(label, value, strong) {
    return el("div", "ir-kv" + (strong ? " ir-kv--strong" : ""), [
      el("span", "ir-kv__k", null, label),
      el("span", "ir-kv__v", null, value)
    ]);
  }

  function metricBox(label, value, accent) {
    return el("div", "ir-metric" + (accent ? " ir-metric--accent" : ""), [
      el("div", "ir-metric__label", null, label),
      el("div", "ir-metric__value", null, value)
    ]);
  }

  function feeTerms(state, d) {
    var m = d.feeMode;
    var base;
    if (m === "none") base = "No sponsor fee";
    else if (m === "flat") base = U.fmtUSD(U.parseNum(state.sponsor.feeFlat)) + " flat, locked at signing";
    else if (m === "pctCost") base = U.fmtPct(U.parseNum(state.sponsor.feePctCost), 0) + " of construction cost";
    else if (m === "pctProfit") base = U.fmtPct(U.parseNum(state.sponsor.feePctProfit), 0) + " of profit";
    else base = U.fmtPct(U.parseNum(state.sponsor.feePctCost), 0) + " of cost + " + U.fmtPct(U.parseNum(state.sponsor.feePctProfit), 0) + " of profit";
    if (m !== "none") base += " (min " + U.fmtUSD(U.parseNum(state.sponsor.feeMinimum)) + ")";
    return base;
  }

  function stackBar(d) {
    var segments = [
      { key: "land", label: "Land", value: d.landPrice + d.landCostsTotal },
      { key: "prep", label: "Soft + site", value: d.softTotal + d.siteTotal },
      { key: "construction", label: "Construction", value: d.construction + d.contingency },
      { key: "fee", label: "Sponsor fee", value: d.sponsorFee },
      { key: "carry", label: "Financing + carry", value: d.financingFees + d.interestTotal + d.carryTotal },
      { key: "selling", label: "Selling", value: d.sellingTotal },
      d.distributable <= 0 ? { key: "loss", label: "Shortfall", value: -d.distributable }
                           : { key: "profit", label: "Profit to split", value: d.distributable }
    ];
    var total = Math.max(d.arv, d.totalCost, 1);
    var bar = el("div", "sd-bar");
    segments.forEach(function (seg) {
      if (seg.value <= 0) return;
      bar.appendChild(U.el("div", {
        class: "sd-bar__seg sd-bar__seg--" + seg.key,
        style: "width:" + U.clamp(seg.value / total * 100, 0, 100) + "%"
      }));
    });
    var legend = el("div", "ir-legend", segments.filter(function (s) { return s.value > 0; }).map(function (seg) {
      return el("span", null, [
        U.el("i", { class: "swatch sd-swatch--" + seg.key }),
        document.createTextNode(seg.label + " " + U.fmtUSDshort(seg.value))
      ]);
    }));
    return el("div", "ir-bar", [bar, legend]);
  }

  function build(state) {
    var d = SM.compute(state);
    var meta = state.meta || {};
    var title = meta.projectName || meta.address || "Spec home project";
    var dateStr = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
    var down = SM.compute(Object.assign(JSON.parse(JSON.stringify(state)), { scenario: "downside" }));

    var root = el("div", "ir");

    root.appendChild(el("div", "ir-head", [
      el("div", null, [
        el("div", "ir-title", null, title),
        meta.address && meta.projectName ? el("div", "ir-sub", null, meta.address) : null,
        el("div", "ir-sub", null, "Spec home investment pro forma · " + dateStr)
      ].filter(Boolean)),
      el("div", "ir-brandmark", null, "RETest2")
    ]));

    root.appendChild(el("div", "ir-metrics", [
      metricBox("Projected investor return", d.investorRoe != null ? U.fmtPct(d.investorRoe) : "—", true),
      metricBox("Annualized", d.annualizedReturn != null ? U.fmtPct(d.annualizedReturn) : "—", true),
      metricBox("Projected deal profit", U.fmtUSDparen(d.grossProfit)),
      metricBox("Profit cushion (% of sale)", d.profitPctOfArv != null ? U.fmtPct(d.profitPctOfArv) : "—"),
      metricBox("Timeline", Math.round(d.buildDays) + "-day build · " + (Math.round(d.totalMonths * 10) / 10) + " mo total")
    ]));

    var sources = el("div", "ir-col", [
      el("h3", null, null, "Sources & uses"),
      kv("Investor cash (land, closing, down payment, loan fees)", U.fmtUSD(d.totalCashRequired)),
      kv("Construction loan (" + (d.effectiveLtc != null ? U.fmtPct(d.effectiveLtc, 0) : "—") + " of cost)", U.fmtUSD(d.loanAmount)),
      kv("Total sources", U.fmtUSD(d.totalCashRequired + d.loanAmount), true),
      el("div", "ir-gap"),
      kv("Land + closing & diligence", U.fmtUSD(d.landPrice + d.landCostsTotal)),
      kv("Build budget (soft, site, construction, contingency)", U.fmtUSD(d.budgetCosts)),
      kv("Loan fees (points, appraisal, inspections)", U.fmtUSD(d.financingFees)),
      kv("Total uses", U.fmtUSD(d.landPrice + d.landCostsTotal + d.budgetCosts + d.financingFees), true)
    ]);

    var prefLabel = state.waterfall.hurdleType === "prefPct"
      ? U.fmtPct(U.parseNum(state.waterfall.prefPct)) + " preferred return (annualized)"
      : (state.waterfall.hurdleType === "flatDollar" ? U.fmtUSD(U.parseNum(state.waterfall.hurdleFlatAmount)) + " flat hurdle" : "No hurdle — straight split");
    var splitPct = U.parseNum(state.waterfall.investorSplitPct);
    var terms = el("div", "ir-col", [
      el("h3", null, null, "Investment terms & projected distribution"),
      kv("Investor capital", U.fmtUSD(d.investorCapital)),
      kv("Preferred return", prefLabel),
      kv("Split above hurdle (investor / sponsor)",
        U.fmtPct(splitPct, 0) + " / " + U.fmtPct(1 - splitPct, 0)),
      kv("Sponsor fee", feeTerms(state, d)),
      kv("Projected investor distribution", U.fmtUSD(d.investorTotal), true),
      kv("Return on invested cash — this deal (" + (Math.round(d.totalMonths * 10) / 10) + " mo)",
        d.investorRoe != null ? U.fmtPct(d.investorRoe) : "—", true),
      kv("Same cash in the market at " + U.fmtPct(U.parseNum(state.targets.marketReturnPct), 0) + " for a full year",
        U.fmtUSD(d.investorCapital * U.parseNum(state.targets.marketReturnPct))),
      kv("Projected sponsor comp (fee" + (d.sponsorPromote > 0 ? " + promote" : "") + ")", U.fmtUSD(d.sponsorTotal)),
      el("div", "ir-note", null,
        "Sponsor compensation is shown, not buried — it is a line item like lumber or interest. Capital is returned before any profit split.")
    ]);
    root.appendChild(el("div", "ir-cols", [sources, terms]));

    root.appendChild(el("h3", null, null, "Where the sale price goes"));
    root.appendChild(stackBar(d));

    var costs = el("div", "ir-col", [
      el("h3", null, null, "Cost summary"),
      kv("Projected sale price", U.fmtUSD(d.arv), true),
      kv("Land + closing & diligence", U.fmtUSDparen(-(d.landPrice + d.landCostsTotal))),
      kv("Soft costs & permits", U.fmtUSDparen(-d.softTotal)),
      kv("Site work", U.fmtUSDparen(-d.siteTotal)),
      kv("Construction + contingency", U.fmtUSDparen(-(d.construction + d.contingency))),
      d.costFee > 0 ? kv("Sponsor fee (cost side)", U.fmtUSDparen(-d.costFee)) : null,
      kv("Loan fees + interest", U.fmtUSDparen(-(d.financingFees + d.interestTotal))),
      kv("Carry (taxes, insurance, utilities)", U.fmtUSDparen(-d.carryTotal)),
      kv("Selling costs", U.fmtUSDparen(-d.sellingTotal)),
      kv("Projected gross profit", U.fmtUSDparen(d.grossProfit), true),
      d.profitFee + d.feeFloorTopUp > 0 ? kv("Sponsor fee from profit" + (d.feeFloorTopUp > 0 ? " (incl. floor)" : ""), U.fmtUSDparen(-(d.profitFee + d.feeFloorTopUp))) : null,
      kv("Distributable to investors + split", U.fmtUSDparen(d.distributable), true)
    ].filter(Boolean));

    var risk = el("div", "ir-col", [
      el("h3", null, null, "Risk, stated plainly"),
      kv("Downside case (price −10%, cost +15%)", U.fmtUSDparen(down.grossProfit), true),
      kv("Break-even sale price", d.breakEvenArv != null ? U.fmtUSD(d.breakEvenArv) : "—"),
      kv("Cost of each unsold month (loan fully drawn)", U.fmtUSD(d.monthlyBleed) + "/mo", true),
      kv("Months on market before profit is gone", d.isLoss ? "—" : "+" + (Math.round(d.breakEvenExtraMonths * 10) / 10) + " beyond plan"),
      el("div", "ir-timeline", [
        el("span", "ir-tl ir-tl--permit", null, "Permit " + d.mPermit + "mo"),
        el("span", "ir-tl ir-tl--build", null, "Build " + Math.round(d.buildDays) + " days"),
        el("span", "ir-tl ir-tl--sell", null, "Sell " + d.mSell + "mo")
      ]),
      el("div", "ir-note", null,
        "Interest accrues on drawn funds only during the build (" + U.fmtPct(U.parseNum(state.financing.avgDrawPct), 0) +
        " average assumed), then on the full " + U.fmtUSD(d.loanAmount) + " once complete. The plan already carries " +
        d.mSell + " month(s) of full-balance interest.")
    ]);
    root.appendChild(el("div", "ir-cols", [costs, risk]));

    var g = SM.sensitivityGrid(state);
    var table = el("table", "ir-sens");
    var thead = el("thead", null, [el("tr", null, [el("th", null, null, "Sale price ↓ / Build cost →")].concat(
      g.costMults.map(function (cm) { return el("th", null, null, cm === 1 ? "On budget" : "+" + Math.round((cm - 1) * 100) + "%"); })
    ))]);
    var tbody = el("tbody", null, g.rows.map(function (cells, i) {
      var am = g.arvMults[i];
      return el("tr", null, [el("td", null, null, am === 1 ? "As projected" : (am > 1 ? "+" : "") + Math.round((am - 1) * 100) + "%")]
        .concat(cells.map(function (c) {
          return el("td", "ir-sens--" + (c.isLoss ? "bad" : (c.healthy ? "ok" : "warn")), null, U.fmtUSDparen(c.grossProfit));
        })));
    }));
    table.appendChild(thead); table.appendChild(tbody);
    root.appendChild(el("h3", null, null, "Profit under stress"));
    root.appendChild(el("div", "ir-sens-wrap", [table]));

    root.appendChild(el("div", "ir-foot", null,
      "Projections, not promises. Figures are planning estimates prepared by the sponsor; sale price, costs and timeline are not guaranteed. " +
      "Profit is taxed as ordinary income to each recipient (dealer treatment). " +
      (window.TaxBrackets ? window.TaxBrackets.DISCLAIMER : "Not tax, legal, or investment advice.")));

    return root;
  }

  var host = null;
  function cleanup() {
    document.body.classList.remove("print-report");
    if (host && host.parentNode) host.parentNode.removeChild(host);
    host = null;
  }

  function print(state) {
    cleanup();
    host = U.el("div", { id: "investorReport" });
    host.appendChild(build(state));
    document.body.appendChild(host);
    document.body.classList.add("print-report");
    window.addEventListener("afterprint", cleanup, { once: true });
    window.print();
  }

  window.InvestorReport = { print: print, build: build };
})();
