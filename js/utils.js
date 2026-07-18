/* ============================================================
   utils.js — formatting + small helpers (global: window.Utils)
   ============================================================ */
(function () {
  "use strict";

  var usd0 = new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", maximumFractionDigits: 0
  });
  var usd2 = new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2
  });

  function fmtUSD(n) {
    if (!isFinite(n)) return "$0";
    return usd0.format(Math.round(n));
  }

  // Exact-cents display for the itemized cost stack ("down to the last cent").
  // Negatives use a minus sign (-$1,234.56), never parens.
  function fmtUSDc(n) {
    if (!isFinite(n)) return "$0.00";
    var body = usd2.format(Math.abs(n));
    return n < 0 ? "-" + body : body;
  }

  // Compact for tight spots: $1.2M / $640K
  function fmtUSDshort(n) {
    if (!isFinite(n)) return "$0";
    var a = Math.abs(n), sign = n < 0 ? "-" : "";
    if (a >= 1e6) return sign + "$" + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + "M";
    if (a >= 1e3) return sign + "$" + Math.round(a / 1e3) + "K";
    return fmtUSD(n);
  }

  // Signed dollars: -$1,234 for negatives (owner prefers a minus over parens).
  // Name kept for call-site compatibility with the original repo.
  function fmtUSDparen(n) {
    if (!isFinite(n)) return "$0";
    var neg = n < 0;
    var body = usd0.format(Math.round(Math.abs(n)));
    return neg ? "-" + body : body;
  }

  function fmtPct(decimal, places) {
    if (!isFinite(decimal)) decimal = 0;
    return (decimal * 100).toFixed(places == null ? 1 : places) + "%";
  }

  function fmtSqft(n) {
    if (!isFinite(n)) n = 0;
    return Math.round(n).toLocaleString("en-US") + " sqft";
  }

  // Parse a possibly-formatted numeric string -> number (0 on failure)
  function parseNum(v) {
    if (typeof v === "number") return v;
    if (v == null) return 0;
    var n = parseFloat(String(v).replace(/[^0-9.\-]/g, ""));
    return isFinite(n) ? n : 0;
  }

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  // RFC4122-ish v4; crypto when available, Math.random fallback
  function uuid() {
    if (window.crypto && window.crypto.randomUUID) {
      try { return window.crypto.randomUUID(); } catch (e) {}
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  // Round a decimal (0.065) to a clean percent-input value (6.5) for display.
  function pctInput(dec) { return Math.round(parseNum(dec) * 100 * 1e4) / 1e4; }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  // Animates a headline number's text content from its last-set value to `to`,
  // easing out over ~250ms. First call on a given element just sets the value
  // (nothing to animate from yet). Respects prefers-reduced-motion.
  function animateNumber(el, to, fmt, ms) {
    if (!el || !isFinite(to)) return;
    ms = ms == null ? 250 : ms;
    var from = (typeof el._cuVal === "number" && isFinite(el._cuVal)) ? el._cuVal : to;
    el._cuVal = to;
    if (prefersReducedMotion() || from === to) { el.textContent = fmt(to); return; }
    var start = null;
    function step(ts) {
      if (start == null) start = ts;
      var t = Math.min(1, (ts - start) / ms);
      el.textContent = fmt(from + (to - from) * easeOutCubic(t));
      if (t < 1) requestAnimationFrame(step);
      else el.textContent = fmt(to);
    }
    requestAnimationFrame(step);
  }

  // Pairs a range input with an existing number input so dragging updates the
  // number (and fires its "input" listeners) and typing updates the slider.
  function pairSlider(numberInput, opts) {
    opts = opts || {};
    var min = opts.min != null ? opts.min : 0;
    var max = opts.max != null ? opts.max : 100;
    var step = opts.step != null ? opts.step : 0.1;
    var range = el("input", { type: "range", class: "field__slider", min: min, max: max, step: step });
    range.value = numberInput.value || 0;
    range.addEventListener("input", function () {
      numberInput.value = range.value;
      numberInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    numberInput.addEventListener("input", function () {
      var v = parseFloat(numberInput.value);
      if (isFinite(v)) range.value = clamp(v, min, max);
    });
    return range;
  }

  // Shared labeled-input builder used by Buy Box + Lot Finder field grids.
  // els: the module's id->element map to populate; prefix: id namespace (e.g. "bb", "lf").
  function field(els, prefix, key, label, opts) {
    opts = opts || {};
    var id = prefix + "_" + key;
    var control;
    if (opts.type === "select") {
      control = el("select", { id: id }, opts.options.map(function (o) {
        return el("option", { value: o[0], text: o[1] });
      }));
    } else {
      var attrs = { id: id, type: opts.text ? "text" : "number" };
      if (opts.placeholder) attrs.placeholder = opts.placeholder;
      if (!opts.text) { attrs.step = "any"; attrs.min = "0"; }
      control = el("input", attrs);
    }
    els[key] = control;

    var cls = "input-wrap", pre = null, post = null;
    if (opts.money) { cls += " has-pre"; pre = el("span", { class: "affix affix--pre", text: "$" }); }
    if (opts.pct) { cls += " has-post"; post = el("span", { class: "affix affix--post", text: "%" }); }
    if (opts.post) { cls += " has-post"; post = el("span", { class: "affix affix--post", text: opts.post }); }

    var slider = opts.pct ? pairSlider(control, { min: 0, max: opts.sliderMax || 100 }) : null;

    return el("div", { class: "field" + (opts.full ? " field--full" : "") }, [
      el("label", { for: id, text: label }),
      el("div", { class: cls }, [pre, control, post]),
      slider,
      opts.note ? el("div", { class: "field__note", id: id + "_note", text: opts.note }) : null
    ]);
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "class") node.className = attrs[k];
        else if (k === "html") node.innerHTML = attrs[k];
        else if (k === "text") node.textContent = attrs[k];
        else if (k.slice(0, 2) === "on" && typeof attrs[k] === "function") {
          node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        } else if (attrs[k] != null) {
          node.setAttribute(k, attrs[k]);
        }
      });
    }
    (children || []).forEach(function (c) {
      if (c == null) return;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  }

  window.Utils = {
    fmtUSD: fmtUSD,
    fmtUSDc: fmtUSDc,
    fmtUSDparen: fmtUSDparen,
    fmtUSDshort: fmtUSDshort,
    fmtPct: fmtPct,
    fmtSqft: fmtSqft,
    parseNum: parseNum,
    clamp: clamp,
    pctInput: pctInput,
    field: field,
    uuid: uuid,
    el: el,
    animateNumber: animateNumber,
    pairSlider: pairSlider,
    prefersReducedMotion: prefersReducedMotion
  };
})();
