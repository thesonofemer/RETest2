/* ============================================================
   countyDefaults.js — Houston-metro ZIP -> county, with typical
   permitting time + cost for that jurisdiction.
   (window.CountyDefaults)
   ------------------------------------------------------------
   Planning defaults, not quotes: unincorporated Harris/Montgomery
   moves fast (no zoning); City of Houston is slower; MUD/HOA
   review can add weeks anywhere. Update as you learn your real
   cycle times. SOURCE YEAR: 2026.
   ============================================================ */
(function () {
  "use strict";

  var COUNTIES = {
    harris:     { label: "Harris County",     permitMonths: 1.5, permitCost: 3500,
      note: "City of Houston adds plan review time; unincorporated Harris is faster" },
    montgomery: { label: "Montgomery County", permitMonths: 1.0, permitCost: 2500,
      note: "Mostly unincorporated — fast; MUD/HOA review is the usual delay" },
    fortbend:   { label: "Fort Bend County",  permitMonths: 1.5, permitCost: 3000,
      note: "Cities (Sugar Land, Katy side) slower than unincorporated" },
    brazoria:   { label: "Brazoria County",   permitMonths: 1.0, permitCost: 2500,
      note: "Unincorporated is quick; Pearland is city-permitted" },
    galveston:  { label: "Galveston County",  permitMonths: 1.5, permitCost: 3000,
      note: "Coastal: windstorm (TDI WPI-8) engineering + inspections add time" },
    waller:     { label: "Waller County",     permitMonths: 1.0, permitCost: 2000,
      note: "Light-touch county permitting" },
    liberty:    { label: "Liberty County",    permitMonths: 1.0, permitCost: 2000,
      note: "Light-touch county permitting" },
    chambers:   { label: "Chambers County",   permitMonths: 1.0, permitCost: 2200,
      note: "Light-touch county permitting" }
  };

  // Explicit ZIP -> county for common Houston-metro build ZIPs; extend freely.
  var ZIP_TO_COUNTY = {
    // Harris — inner loop / Heights / Oak Forest / Spring Branch / Memorial
    "77002": "harris", "77004": "harris", "77005": "harris", "77006": "harris",
    "77007": "harris", "77008": "harris", "77009": "harris", "77018": "harris",
    "77019": "harris", "77024": "harris", "77025": "harris", "77055": "harris",
    "77080": "harris", "77092": "harris", "77098": "harris",
    // Harris — north/northwest (Spring, Klein, Cypress, Tomball, Humble, Kingwood)
    "77014": "harris", "77068": "harris", "77069": "harris", "77070": "harris",
    "77079": "harris", "77338": "harris", "77339": "harris", "77345": "harris",
    "77373": "harris", "77375": "harris", "77377": "harris", "77379": "harris",
    "77388": "harris", "77389": "harris", "77429": "harris", "77433": "harris",
    "77447": "waller",  "77449": "harris", "77450": "harris", "77493": "harris",
    "77494": "fortbend", "77084": "harris", "77095": "harris",
    // Montgomery — Woodlands, Conroe, Magnolia, Montgomery
    "77301": "montgomery", "77302": "montgomery", "77303": "montgomery",
    "77304": "montgomery", "77316": "montgomery", "77318": "montgomery",
    "77354": "montgomery", "77355": "montgomery", "77356": "montgomery",
    "77362": "montgomery", "77380": "montgomery", "77381": "montgomery",
    "77382": "montgomery", "77384": "montgomery", "77385": "montgomery",
    "77386": "montgomery",
    // Fort Bend — Sugar Land, Richmond, Missouri City, Fulshear
    "77406": "fortbend", "77407": "fortbend", "77441": "fortbend",
    "77459": "fortbend", "77469": "fortbend", "77479": "fortbend",
    "77498": "fortbend",
    // Brazoria — Pearland, Manvel, Alvin
    "77578": "brazoria", "77581": "brazoria", "77583": "brazoria", "77584": "brazoria",
    // Galveston — League City, Friendswood, Dickinson, Galveston
    "77539": "galveston", "77546": "galveston", "77550": "galveston",
    "77551": "galveston", "77563": "galveston", "77573": "galveston",
    "77590": "galveston", "77591": "galveston",
    // Liberty / Chambers
    "77327": "liberty", "77535": "liberty", "77520": "chambers", "77523": "chambers"
  };

  function lookup(zip) {
    var key = String(zip || "").trim();
    var countyKey = ZIP_TO_COUNTY[key] || null;
    if (!countyKey && /^77\d{3}$/.test(key)) countyKey = "harris"; // metro fallback
    if (!countyKey) return null;
    var c = COUNTIES[countyKey];
    return {
      zip: key, countyKey: countyKey, county: c.label,
      permitMonths: c.permitMonths, permitCost: c.permitCost, note: c.note,
      guessed: !ZIP_TO_COUNTY[key]
    };
  }

  window.CountyDefaults = { COUNTIES: COUNTIES, ZIP_TO_COUNTY: ZIP_TO_COUNTY, lookup: lookup };
})();
