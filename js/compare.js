/* ============================================================
   compare.js — RETest2 side-by-side deal comparison
   (window.Compare.tab) — saved Deal Analyzer deals, recomputed
   through SpecMath. Up to 4 columns; favorable extreme per row
   is highlighted.
   ============================================================ */
(function () {
  "use strict";

  var U = window.Utils;
  var MAX = 4;
  var selected = [];
  var panelHost = null;

  function fmtPct1(v) { return v == null || !isFinite(v) ? "—" : U.fmtPct(v); }
  var ROWS = [
    { key: "arv", label: "Projected sale price", fmt: U.fmtUSD, goal: "max" },
    { key: "totalCost", label: "Total cost (all-in)", fmt: U.fmtUSD, goal: "min" },
    { key: "grossProfit", label: "Gross profit", fmt: U.fmtUSDparen, goal: "max" },
    { key: "profitPctOfArv", label: "Profit % of price", fmt: fmtPct1, goal: "max" },
    { key: "investorRoe", label: "Investor return (this deal)", fmt: fmtPct1, goal: "max" },
    { key: "annualizedReturn", label: "Annualized pace", fmt: fmtPct1, goal: "max" },
    { key: "sponsorTotal", label: "Your take (fee + promote)", fmt: U.fmtUSD, goal: "max" },
    { key: "totalCashRequired", label: "Cash required", fmt: U.fmtUSD, goal: "min" },
    { key: "monthlyBleed", label: "Monthly bleed if unsold", fmt: U.fmtUSD, goal: "min" },
    { key: "totalMonths", label: "Timeline (months)", fmt: function (v) { return (Math.round(v * 10) / 10) + ""; }, goal: "min" }
  ];

  function list() {
    return (window.SpecDeal ? window.SpecDeal.listSaved() : []).map(function (r) {
      return { id: r.id, createdAt: r.createdAt, rec: r,
        title: (r.state && r.state.meta && (r.state.meta.projectName || r.state.meta.address)) || "Unnamed deal" };
    });
  }

  function syncSelection(items) {
    var ids = items.map(function (i) { return i.id; });
    selected = selected.filter(function (id) { return ids.indexOf(id) !== -1; });
    if (!selected.length) {
      var sorted = items.slice().sort(function (a, b) {
        return (b.createdAt || "").localeCompare(a.createdAt || "");
      });
      selected = sorted.slice(0, MAX).map(function (i) { return i.id; });
    }
  }
  function toggle(id) {
    var i = selected.indexOf(id);
    if (i !== -1) selected.splice(i, 1);
    else if (selected.length < MAX) selected.push(id);
    draw();
  }

  function pickers(items) {
    var wrap = U.el("div", { class: "compare-pickers" });
    items.forEach(function (item) {
      var on = selected.indexOf(item.id) !== -1;
      var full = !on && selected.length >= MAX;
      var b = U.el("button", {
        class: "compare-pick" + (on ? " is-on" : ""),
        type: "button",
        onclick: function () { toggle(item.id); }
      }, [(on ? "✓ " : "") + item.title]);
      if (full) b.disabled = true;
      wrap.appendChild(b);
    });
    return wrap;
  }

  function table(items) {
    var computed = items.map(function (item) {
      return { item: item, d: window.SpecMath.compute(item.rec.state) };
    });

    var headCells = [U.el("th", {}, [U.el("span", { text: "Metric" })])];
    computed.forEach(function (c) {
      var remove = U.el("button", { class: "compare-remove", type: "button", title: "Remove",
        onclick: function () { toggle(c.item.id); } }, ["✕"]);
      headCells.push(U.el("th", {}, [U.el("span", { text: c.item.title }), remove]));
    });
    var thead = U.el("thead", {}, [U.el("tr", {}, headCells)]);

    var bodyRows = ROWS.map(function (rdef) {
      var vals = computed.map(function (c) { return c.d[rdef.key]; });
      var finite = vals.filter(function (v) { return v != null && isFinite(v); });
      var best = finite.length
        ? (rdef.goal === "min" ? Math.min.apply(null, finite) : Math.max.apply(null, finite))
        : null;
      var cells = [U.el("td", { text: rdef.label })];
      vals.forEach(function (v) {
        var isBest = computed.length > 1 && v != null && isFinite(v) && v === best;
        cells.push(U.el("td", { class: isBest ? "best" : "", text: rdef.fmt(v) }));
      });
      return U.el("tr", {}, cells);
    });

    var flagCells = [U.el("td", { text: "Deal health" })];
    computed.forEach(function (c) {
      flagCells.push(U.el("td", {
        class: c.d.isLoss ? "flag-over" : (c.d.dealHealthy ? "flag-ok" : ""),
        text: c.d.isLoss ? "✗ Loss" : (c.d.dealHealthy ? "✓ Healthy" : "△ Thin")
      }));
    });
    bodyRows.push(U.el("tr", {}, flagCells));

    var tbody = U.el("tbody", {}, bodyRows);
    return U.el("div", { class: "compare-wrap" }, [
      U.el("table", { class: "compare-table" }, [thead, tbody])
    ]);
  }

  function draw() {
    if (!panelHost) return;
    panelHost.innerHTML = "";
    var items = list();

    panelHost.appendChild(U.el("div", { class: "section-title" }, [U.el("h2", { text: "Compare deals" })]));

    if (!items.length) {
      panelHost.appendChild(U.el("p", { class: "compare-intro",
        text: "Save a few deals in the Deal Analyzer tab, then pick up to 4 here to compare side by side." }));
      panelHost.appendChild(U.el("div", { class: "empty", text: "Nothing saved yet." }));
      return;
    }

    syncSelection(items);
    panelHost.appendChild(U.el("p", { class: "compare-intro",
      text: "Pick up to " + MAX + ". Best value in each row is highlighted." }));
    panelHost.appendChild(pickers(items));

    var chosen = items.filter(function (i) { return selected.indexOf(i.id) !== -1; });
    if (!chosen.length) {
      panelHost.appendChild(U.el("div", { class: "empty", text: "Select at least one above." }));
      return;
    }
    panelHost.appendChild(table(chosen));
  }

  function init(panel) { panelHost = panel; draw(); }

  window.Compare = {
    refresh: function () { if (panelHost) draw(); },
    tab: { id: "compare", label: "Compare", init: init }
  };
})();
