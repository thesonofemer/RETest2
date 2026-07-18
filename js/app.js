/* ============================================================
   app.js — RETest2 tab router + shell (window.App)
   Two tabs: Deal Analyzer (default) and Compare.
   ============================================================ */
(function () {
  "use strict";

  var U = window.Utils;
  var tabBar, panelHost, toastEl;
  var tabs = {};
  var order = [];

  function registerTab(id, label, initFn) {
    var btn = U.el("button", {
      class: "tab", type: "button", role: "tab", "data-tab": id
    }, [label]);
    btn.addEventListener("click", function () { activate(id); });
    tabBar.appendChild(btn);

    var panel = U.el("section", { class: "tab-panel", id: "panel-" + id, role: "tabpanel" });
    panelHost.appendChild(panel);

    tabs[id] = { id: id, label: label, initFn: initFn, btn: btn, panel: panel, initialized: false };
    order.push(id);
  }

  function activate(id) {
    var t = tabs[id];
    if (!t) return;

    order.forEach(function (oid) {
      var ot = tabs[oid];
      var on = oid === id;
      ot.btn.classList.toggle("tab--active", on);
      ot.panel.classList.toggle("tab-panel--active", on);
    });

    if (!t.initialized) {
      try { t.initFn(t.panel); } catch (e) { console.error("Tab init failed:", id, e); }
      t.initialized = true;
    } else if (id === "compare" && window.Compare) {
      window.Compare.refresh();
    } else if (id === "projects" && window.Projects) {
      window.Projects.refresh(); // saved deals may have changed since last visit
    }

    if (history.replaceState) history.replaceState(null, "", "#" + id);
  }

  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = U.el("div", { class: "toast" });
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("is-on"); }, 1800);
  }

  function init() {
    tabBar = document.getElementById("tabBar");
    panelHost = document.getElementById("tabPanels");

    registerTab(window.SpecDeal.tab.id, window.SpecDeal.tab.label,
      function (panel) { window.SpecDeal.tab.init(panel); });
    if (window.Projects) {
      registerTab(window.Projects.tab.id, window.Projects.tab.label,
        function (panel) { window.Projects.tab.init(panel); });
    }
    registerTab(window.Compare.tab.id, window.Compare.tab.label,
      function (panel) { window.Compare.tab.init(panel); });

    var hashId = (location.hash || "").replace("#", "");
    activate(tabs[hashId] ? hashId : order[0]);
  }

  window.App = { registerTab: registerTab, activate: activate, toast: toast };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
