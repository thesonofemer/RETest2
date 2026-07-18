/* ============================================================
   projects.js — RETest2 "Projects" tab (window.Projects)
   Takes a saved deal through the real build:
   - pipeline status (watching → offered → under contract →
     building → listed → sold)
   - budget vs ACTUAL per cost line, with a live profit
     re-forecast (actual where known, estimate where not)
   - draw log: date + amount per draw → interest accrued and
     your real average-draw-% vs the assumption
   - sale reconciliation: actual sale price + closing date →
     final profit vs the original projection
   Everything persists into the same saved-deal records
   (localStorage re2_deals) the Deal Analyzer writes.
   ============================================================ */
(function () {
  "use strict";

  var U = window.Utils;
  var SM = window.SpecMath;
  var STORE_KEY = "re2_deals";
  var MS_DAY = 86400000;

  var STATUSES = [
    ["watching", "Watching"],
    ["offered", "Offer made"],
    ["underContract", "Under contract"],
    ["building", "Building"],
    ["listed", "Listed"],
    ["sold", "Sold"]
  ];
  function statusLabel(key) {
    for (var i = 0; i < STATUSES.length; i++) if (STATUSES[i][0] === key) return STATUSES[i][1];
    return key;
  }

  // Budget lines mirror the engine's COST STACK exactly (they sum to
  // totalCost), so forecast profit stays on the same gross-profit basis as
  // the analyzer. Note: only the COST-side fee lives here — a %-of-profit
  // fee is carved out of profit, not a build cost.
  var BUDGET_LINES = [
    { key: "landPrice", label: "Land price" },
    { key: "landCostsTotal", label: "Land closing + diligence" },
    { key: "softTotal", label: "Soft costs & permits" },
    { key: "siteTotal", label: "Site work" },
    { key: "construction", label: "Build budget" },
    { key: "contingency", label: "Contingency spend" },
    { key: "demoSeparate", label: "Demolition" },
    { key: "costFee", label: "Your fee (cost-side only)" },
    { key: "financingFees", label: "Financing fees" },
    { key: "interestTotal", label: "Loan interest" },
    { key: "carryTotal", label: "Carry" },
    { key: "sellingTotal", label: "Selling costs" }
  ];
  // only lines that exist in this deal's basis (zero-budget lines with no
  // actual entered are noise — all-in deals hide the itemized rows entirely)
  function linesFor(proj, budget) {
    return BUDGET_LINES.filter(function (l) {
      return (budget[l.key] || 0) > 0 ||
        (proj.actuals && proj.actuals[l.key] != null && proj.actuals[l.key] !== "");
    });
  }

  var panelHost = null;
  var currentId = null;

  // ---- storage ---------------------------------------------------------
  function readDeals() {
    try { var a = JSON.parse(localStorage.getItem(STORE_KEY) || "[]"); return Array.isArray(a) ? a : []; }
    catch (e) { return []; }
  }
  function writeDeals(a) { try { localStorage.setItem(STORE_KEY, JSON.stringify(a)); } catch (e) {} }
  function getDeal(id) {
    var deals = readDeals();
    for (var i = 0; i < deals.length; i++) if (deals[i].id === id) return deals[i];
    return null;
  }
  function ensureProject(rec) {
    if (!rec.project) rec.project = { status: "watching", actuals: {}, draws: [], sale: { actualPrice: 0, closedDate: "" } };
    if (!rec.project.actuals) rec.project.actuals = {};
    if (!rec.project.draws) rec.project.draws = [];
    if (!rec.project.sale) rec.project.sale = { actualPrice: 0, closedDate: "" };
    return rec.project;
  }
  function saveDeal(rec) {
    var deals = readDeals();
    for (var i = 0; i < deals.length; i++) if (deals[i].id === rec.id) deals[i] = rec;
    writeDeals(deals);
    if (window.SpecDeal && window.SpecDeal.refreshSaved) window.SpecDeal.refreshSaved();
  }

  // ---- derived ----------------------------------------------------------
  function budgetFor(rec) { return SM.compute(rec.state); }

  function endDate(proj) {
    if (proj.sale && proj.sale.closedDate) {
      var d = new Date(proj.sale.closedDate);
      if (!isNaN(d)) return d;
    }
    return new Date();
  }

  function drawStats(rec, proj, budget) {
    var rate = U.parseNum(rec.state.financing.rate);
    var end = endDate(proj);
    var totalDrawn = 0, interest = 0, weighted = 0, firstMs = null;
    proj.draws.forEach(function (dr) {
      var amt = U.parseNum(dr.amount);
      if (amt <= 0 || !dr.date) return;
      var d0 = new Date(dr.date);
      if (isNaN(d0)) return;
      var days = Math.max(0, (end - d0) / MS_DAY);
      totalDrawn += amt;
      interest += amt * rate * days / 365;
      weighted += amt * days;
      if (firstMs == null || d0.getTime() < firstMs) firstMs = d0.getTime();
    });
    var spanDays = firstMs != null ? Math.max(1, (end - firstMs) / MS_DAY) : 0;
    var avgDrawPct = (budget.loanAmount > 0 && spanDays > 0)
      ? weighted / (budget.loanAmount * spanDays) : null;
    return { totalDrawn: totalDrawn, interest: interest, avgDrawPct: avgDrawPct,
      spanDays: spanDays, pctOfLoan: budget.loanAmount > 0 ? totalDrawn / budget.loanAmount : 0 };
  }

  // The IN-BALANCE test — the mechanic that actually freezes builders' draws.
  // The lender checks: undrawn loan ≥ remaining cost to complete the FUNDED
  // budget (soft + site + construction + contingency). Since draws pay for
  // completed work, that reduces to: loan ≥ forecast funded cost. Overruns
  // put you out of balance, and the lender requires a cash deposit to cure
  // before releasing another draw.
  var FUNDED_KEYS = ["softTotal", "siteTotal", "construction", "contingency", "demoSeparate"];
  function inBalanceFor(rec, proj, budget) {
    var actuals = proj.actuals || {};
    var funded = 0;
    FUNDED_KEYS.forEach(function (k) {
      funded += (actuals[k] != null && actuals[k] !== "") ? U.parseNum(actuals[k]) : (budget[k] || 0);
    });
    // funding sources = the loan + the equity cash deposited at closing
    var sources = budget.loanAmount + budget.cashNeeded;
    return { funded: funded, sources: sources, gap: sources - funded, ok: sources >= funded + 0.01 || Math.abs(sources - funded) < 0.01 };
  }

  function forecastFor(rec, proj, budget) {
    var actuals = proj.actuals || {};
    var cost = 0, spent = 0, anyActual = false;
    BUDGET_LINES.forEach(function (line) {
      var a = actuals[line.key];
      if (a != null && a !== "") {
        cost += U.parseNum(a);
        spent += U.parseNum(a);
        anyActual = true;
      } else {
        cost += budget[line.key] || 0;
      }
    });
    var sale = (proj.sale && U.parseNum(proj.sale.actualPrice) > 0)
      ? U.parseNum(proj.sale.actualPrice) : budget.arv;
    var profit = sale - cost;
    return { cost: cost, sale: sale, profit: profit, spent: spent, anyActual: anyActual,
      delta: profit - budget.grossProfit, saleIsActual: proj.sale && U.parseNum(proj.sale.actualPrice) > 0 };
  }

  // ---- UI helpers --------------------------------------------------------
  function metric(label, value, opts) {
    opts = opts || {};
    return U.el("div", { class: "metric" + (opts.accent ? " metric--accent" : "") }, [
      U.el("div", { class: "metric__label", text: label }),
      U.el("div", { class: "metric__value" + (opts.neg ? " is-neg" : "") + (opts.pos ? " is-pos" : ""), text: value })
    ]);
  }
  function subhead(text) { return U.el("div", { class: "sd-subhead", text: text }); }

  // ---- render ------------------------------------------------------------
  function draw() {
    if (!panelHost) return;
    panelHost.innerHTML = "";
    var deals = readDeals().slice().sort(function (a, b) { return (b.createdAt || "").localeCompare(a.createdAt || ""); });

    panelHost.appendChild(U.el("div", { class: "section-title" }, [U.el("h2", { text: "Project tracker" })]));

    if (!deals.length) {
      panelHost.appendChild(U.el("div", { class: "empty",
        text: "Save a deal in the Deal Analyzer first — then track it here from offer to closing." }));
      return;
    }

    if (!currentId || !getDeal(currentId)) currentId = deals[0].id;
    var rec = getDeal(currentId);
    var proj = ensureProject(rec);
    var budget = budgetFor(rec);
    var ds = drawStats(rec, proj, budget);
    var fc = forecastFor(rec, proj, budget);
    var refreshBalanceHook = null;   // set once the in-balance banner exists below

    // picker
    var sel = U.el("select", {});
    deals.forEach(function (r) {
      var name = (r.state && r.state.meta && (r.state.meta.projectName || r.state.meta.address)) || "Unnamed deal";
      var opt = U.el("option", { value: r.id, text: name + " · " + statusLabel(ensureProject(r).status) });
      if (r.id === currentId) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener("change", function () { currentId = sel.value; draw(); });

    // status pipeline
    var statusRow = U.el("div", { class: "pj-status" });
    STATUSES.forEach(function (st) {
      var btn = U.el("button", { type: "button", class: proj.status === st[0] ? "is-active" : "",
        onclick: function () { proj.status = st[0]; saveDeal(rec); draw(); } }, [st[1]]);
      statusRow.appendChild(btn);
    });

    var left = U.el("div", { class: "panel pj-picker" }, [
      U.el("div", { class: "panel-head" }, [
        U.el("h2", { text: "Deal" }),
        U.el("p", { text: "Everything you type here saves instantly into the deal record." })
      ]),
      sel,
      statusRow,
      U.el("div", { class: "pj-note", text:
        "Budget numbers come from the deal as saved. To change assumptions, Load it in the Deal Analyzer, adjust, and re-save." })
    ]);

    // forecast metrics
    var metrics = U.el("div", { class: "metrics sd-headline" }, [
      metric("Budget profit", U.fmtUSDparen(budget.grossProfit), { accent: true, pos: budget.grossProfit > 0, neg: budget.grossProfit < 0 }),
      metric("Forecast profit (actuals + estimates)", U.fmtUSDparen(fc.profit), { accent: true, pos: fc.profit > 0, neg: fc.profit < 0 }),
      metric("Vs. plan", U.fmtUSDparen(fc.delta), { accent: true, pos: fc.delta > 0, neg: fc.delta < 0 }),
      metric("Spent so far (actuals entered)", U.fmtUSD(fc.spent), { accent: true })
    ]);

    // budget vs actual table
    var head = U.el("tr", {}, [
      U.el("th", { text: "Cost line" }), U.el("th", { text: "Budget" }),
      U.el("th", { text: "Actual (blank = still estimate)" }), U.el("th", { text: "Δ vs budget" })
    ]);
    var body = linesFor(proj, budget).map(function (line) {
      var budgetVal = budget[line.key] || 0;
      var input = U.el("input", { type: "number", step: "any", min: "0" });
      input.value = proj.actuals[line.key] != null ? proj.actuals[line.key] : "";
      var deltaCell = U.el("td", {});
      function refreshDelta() {
        if (input.value === "") { deltaCell.textContent = "—"; deltaCell.className = ""; return; }
        var d = U.parseNum(input.value) - budgetVal;
        deltaCell.textContent = U.fmtUSDparen(d);
        deltaCell.className = d > 0 ? "pj-delta--over" : (d < 0 ? "pj-delta--under" : "");
      }
      input.addEventListener("input", function () {
        if (input.value === "") delete proj.actuals[line.key];
        else proj.actuals[line.key] = U.parseNum(input.value);
        saveDeal(rec);
        refreshDelta();
        refreshForecast();
        if (typeof refreshBalanceHook === "function") refreshBalanceHook();
      });
      refreshDelta();
      return U.el("tr", {}, [
        U.el("td", { text: line.label }),
        U.el("td", { text: U.fmtUSDc(budgetVal) }),
        U.el("td", {}, [input]),
        deltaCell
      ]);
    });
    var totalRow = U.el("tr", { class: "is-current" }, [
      U.el("td", { text: "Total cost" }),
      U.el("td", { text: U.fmtUSDc(budget.totalCost) }),
      U.el("td", { id: "pj_fc_cost", text: U.fmtUSDc(fc.cost) }),
      U.el("td", { id: "pj_fc_delta", text: U.fmtUSDparen(fc.cost - budget.totalCost) })
    ]);
    body.push(totalRow);
    var budgetTable = U.el("div", { class: "sd-table-wrap" }, [
      U.el("table", { class: "sd-table pj-table" }, [U.el("thead", {}, [head]), U.el("tbody", {}, body)])
    ]);

    // draw log
    var drawHead = U.el("tr", {}, [
      U.el("th", { text: "Draw date" }), U.el("th", { text: "Amount" }),
      U.el("th", { text: "Days out" }), U.el("th", { text: "Interest so far" }), U.el("th", { text: "" })
    ]);
    var end = endDate(proj);
    var rate = U.parseNum(rec.state.financing.rate);
    var drawBody = proj.draws.map(function (dr) {
      var dateIn = U.el("input", { type: "date" });
      dateIn.value = dr.date || "";
      var amtIn = U.el("input", { type: "number", step: "any", min: "0" });
      amtIn.value = dr.amount || "";
      var daysCell = U.el("td", {});
      var intCell = U.el("td", {});
      function refreshRow() {
        var d0 = dr.date ? new Date(dr.date) : null;
        var days = d0 && !isNaN(d0) ? Math.max(0, Math.round((end - d0) / MS_DAY)) : null;
        daysCell.textContent = days != null ? String(days) : "—";
        intCell.textContent = (days != null && U.parseNum(dr.amount) > 0)
          ? U.fmtUSDc(U.parseNum(dr.amount) * rate * days / 365) : "—";
      }
      dateIn.addEventListener("input", function () { dr.date = dateIn.value; saveDeal(rec); refreshRow(); refreshDrawSummary(); });
      amtIn.addEventListener("input", function () { dr.amount = U.parseNum(amtIn.value); saveDeal(rec); refreshRow(); refreshDrawSummary(); });
      refreshRow();
      var del = U.el("button", { class: "btn btn--danger", type: "button", onclick: function () {
        proj.draws = proj.draws.filter(function (x) { return x.id !== dr.id; });
        saveDeal(rec); draw();
      } }, ["✕"]);
      return U.el("tr", {}, [
        U.el("td", {}, [dateIn]), U.el("td", {}, [amtIn]), daysCell, intCell, U.el("td", {}, [del])
      ]);
    });
    var addDrawBtn = U.el("button", { class: "btn", type: "button", onclick: function () {
      proj.draws.push({ id: U.uuid(), date: new Date().toISOString().slice(0, 10), amount: 0 });
      saveDeal(rec); draw();
    } }, ["+ Add draw"]);
    // in-balance banner — recomputed whenever actuals change
    var balanceBanner = U.el("div", {});
    function refreshBalance() {
      var ib = inBalanceFor(rec, proj, budget);
      balanceBanner.innerHTML = "";
      balanceBanner.appendChild(U.el("div", { class: "pj-recon" + (ib.ok ? "" : " is-neg"), html: ib.ok
        ? "<strong>IN BALANCE</strong> — funding sources (" + U.fmtUSD(ib.sources) + " loan + equity deposit) cover the forecast build budget (" +
          U.fmtUSD(ib.funded) + ")" + (ib.gap > 1 ? " with " + U.fmtUSD(ib.gap) + " spare." : ".")
        : "<strong>OUT OF BALANCE by " + U.fmtUSD(-ib.gap) + "</strong> — forecast build budget (" + U.fmtUSD(ib.funded) +
          ") exceeds funding sources (" + U.fmtUSD(ib.sources) + "). The lender will freeze draws until that cash is deposited. Cure it: cut scope, reallocate budget, or wire the difference." }));
    }
    refreshBalance();
    refreshBalanceHook = refreshBalance;

    var drawSummary = U.el("div", { class: "pj-note" });
    function refreshDrawSummary() {
      var s = drawStats(rec, proj, budget);
      drawSummary.textContent = proj.draws.length
        ? "Drawn " + U.fmtUSD(s.totalDrawn) + " (" + U.fmtPct(s.pctOfLoan, 0) + " of the " + U.fmtUSD(budget.loanAmount) + " loan)" +
          " · interest accrued " + U.fmtUSDc(s.interest) +
          (s.avgDrawPct != null ? " · your real avg-draw so far: " + U.fmtPct(s.avgDrawPct, 0) +
            " (plan assumed " + U.fmtPct(U.parseNum(rec.state.financing.avgDrawPct), 0) + ")" : "") +
          " — put the accrued total in the Loan-interest actual above when the loan pays off."
        : "Log each draw as you take it — this proves what your late-draw strategy saves, and gives you a real avg-draw % for the next deal's assumption.";
    }
    refreshDrawSummary();
    var drawTable = U.el("div", { class: "sd-table-wrap" }, [
      U.el("table", { class: "sd-table pj-table" }, [U.el("thead", {}, [drawHead]), U.el("tbody", {}, drawBody)])
    ]);

    // sale / reconciliation
    var priceIn = U.el("input", { type: "number", step: "any", min: "0", placeholder: "Actual sale price" });
    priceIn.value = U.parseNum(proj.sale.actualPrice) > 0 ? proj.sale.actualPrice : "";
    var dateIn = U.el("input", { type: "date" });
    dateIn.value = proj.sale.closedDate || "";
    priceIn.addEventListener("input", function () {
      proj.sale.actualPrice = U.parseNum(priceIn.value);
      saveDeal(rec); refreshForecast(); refreshRecon();
    });
    dateIn.addEventListener("input", function () {
      proj.sale.closedDate = dateIn.value;
      saveDeal(rec); refreshRecon();
    });
    var saleRow = U.el("div", { class: "sd-comp__row" }, [priceIn, dateIn]);
    var recon = U.el("div", {});
    function refreshRecon() {
      recon.innerHTML = "";
      if (proj.status !== "sold" || U.parseNum(proj.sale.actualPrice) <= 0) {
        recon.appendChild(U.el("div", { class: "pj-note", text:
          "When it closes: set status to Sold, enter the settlement's sale price and date, and fill the Actuals column from the closing statement. You'll get a final projected-vs-actual scorecard." }));
        return;
      }
      var f = forecastFor(rec, proj, budget);
      var pctOff = budget.grossProfit !== 0 ? Math.abs(f.profit - budget.grossProfit) / Math.abs(budget.grossProfit) : null;
      var good = f.profit >= 0;
      recon.appendChild(U.el("div", { class: "pj-recon" + (good ? "" : " is-neg"), html:
        "<strong>Final: " + U.fmtUSDparen(f.profit) + " profit</strong> vs " +
        U.fmtUSDparen(budget.grossProfit) + " projected (" + U.fmtUSDparen(f.delta) + " difference" +
        (pctOff != null ? ", projection within " + U.fmtPct(pctOff) : "") + "). " +
        "Two or three of these scorecards make your next investor pitch: “my projections land within X%.”" }));
    }
    refreshRecon();

    function refreshForecast() {
      var f = forecastFor(rec, proj, budget);
      var costCell = document.getElementById("pj_fc_cost");
      var deltaCell = document.getElementById("pj_fc_delta");
      if (costCell) costCell.textContent = U.fmtUSDc(f.cost);
      if (deltaCell) deltaCell.textContent = U.fmtUSDparen(f.cost - budget.totalCost);
      // headline metric values (index 1 = forecast, 2 = vs plan, 3 = spent)
      var vals = metrics.querySelectorAll(".metric__value");
      if (vals[1]) { vals[1].textContent = U.fmtUSDparen(f.profit); vals[1].className = "metric__value " + (f.profit > 0 ? "is-pos" : "is-neg"); }
      if (vals[2]) { vals[2].textContent = U.fmtUSDparen(f.delta); vals[2].className = "metric__value " + (f.delta > 0 ? "is-pos" : (f.delta < 0 ? "is-neg" : "")); }
      if (vals[3]) vals[3].textContent = U.fmtUSD(f.spent);
    }

    var right = U.el("div", {}, [
      metrics,
      subhead("Budget vs. actual (fill from invoices / the closing statement)"),
      budgetTable,
      subhead("Lender in-balance test"),
      balanceBanner,
      subhead("Draw log (proves your late-draw strategy)"),
      drawTable, addDrawBtn, drawSummary,
      subhead("Sale & final scorecard"),
      saleRow, recon
    ]);

    panelHost.appendChild(U.el("div", { class: "pj-grid" }, [left, right]));
  }

  function open(id) {
    currentId = id;
    if (panelHost) draw();
  }

  function init(panel) { panelHost = panel; draw(); }

  window.Projects = {
    statusLabel: statusLabel,
    open: open,
    refresh: function () { if (panelHost) draw(); },
    tab: { id: "projects", label: "Projects", init: init }
  };
})();
