/* ============================================================
   taxBrackets.js — federal ordinary-income bracket data + walker
   (window.TaxBrackets)
   ------------------------------------------------------------
   Spec/flip profit is dealer-style ordinary income, not §121
   capital gain (see calculator.js/buybox.js for that model).
   Rates are data, not logic — update BRACKETS/SE each tax year.
   Federal only: no state tax, no NIIT, no additional 0.9% Medicare
   surtax above the threshold. Treats the income passed in as
   already-taxable income (standard deduction not separately
   modeled) — a deliberate simplification for a "likely tax cost"
   estimate, not a return preparer.
   ============================================================ */
(function () {
  "use strict";

  var YEAR = 2025;

  // {from, upTo, rate} — upTo: null means "and above"
  var BRACKETS = {
    single: [
      { from: 0,      upTo: 11925,  rate: 0.10 },
      { from: 11925,  upTo: 48475,  rate: 0.12 },
      { from: 48475,  upTo: 103350, rate: 0.22 },
      { from: 103350, upTo: 197300, rate: 0.24 },
      { from: 197300, upTo: 250525, rate: 0.32 },
      { from: 250525, upTo: 626350, rate: 0.35 },
      { from: 626350, upTo: null,   rate: 0.37 }
    ],
    mfj: [
      { from: 0,      upTo: 23850,  rate: 0.10 },
      { from: 23850,  upTo: 96950,  rate: 0.12 },
      { from: 96950,  upTo: 206700, rate: 0.22 },
      { from: 206700, upTo: 394600, rate: 0.24 },
      { from: 394600, upTo: 501050, rate: 0.32 },
      { from: 501050, upTo: 751600, rate: 0.35 },
      { from: 751600, upTo: null,   rate: 0.37 }
    ]
  };

  // Self-employment tax: OASDI (12.4%, capped at the wage base) + Medicare (2.9%, uncapped).
  var SE = { ssRate: 0.124, medicareRate: 0.029, wageBase: 176100 };

  function marginalTax(filingStatus, income) {
    income = Math.max(0, income || 0);
    var brackets = BRACKETS[filingStatus] || BRACKETS.mfj;
    var tax = 0;
    for (var i = 0; i < brackets.length; i++) {
      var b = brackets[i];
      if (income <= b.from) break;
      var top = b.upTo == null ? Infinity : b.upTo;
      tax += (Math.min(income, top) - b.from) * b.rate;
    }
    return tax;
  }

  // Incremental tax a distribution adds on top of income already earned this year.
  function taxOnDistribution(filingStatus, ytdIncome, distribution) {
    return marginalTax(filingStatus, ytdIncome + distribution) - marginalTax(filingStatus, ytdIncome);
  }

  // SE tax on `income`, given `ytdWages` already earned (and thus already counted against the SS wage base).
  function seTax(income, ytdWages) {
    income = Math.max(0, income || 0);
    ytdWages = Math.max(0, ytdWages || 0);
    var remainingWageBase = Math.max(SE.wageBase - ytdWages, 0);
    var ssTaxable = Math.min(income, remainingWageBase);
    return ssTaxable * SE.ssRate + income * SE.medicareRate;
  }

  window.TaxBrackets = {
    YEAR: YEAR,
    BRACKETS: BRACKETS,
    SE: SE,
    marginalTax: marginalTax,
    taxOnDistribution: taxOnDistribution,
    seTax: seTax,
    DISCLAIMER: YEAR + " federal brackets only — no state tax, NIIT, or the additional 0.9% Medicare " +
      "surtax modeled. Treats entered income as taxable income already. Estimates only, not tax advice."
  };
})();
