/**
 * Chart downloads: which data rows sit behind a chart under the current filters.
 *
 * A download holds the chart's formula block at its original addresses, plus the data rows those formulas read,
 * as values, so the workbook is self-contained. Rows are kept when they fall in the fiscal years shown, in the
 * period's months, and match every filter. Measure-specific conditions (cost share, no-cost extensions…) are not
 * applied here: the formulas apply them, so the downloaded rows show what was counted and what was left out.
 */
Engine.download = (function () {
  var U = Engine.util;
  var TABS = ['Awards', 'Submissions', 'Expenditures', 'Cost Share', 'Projects', 'Award Summary', 'Org Map', 'Fund List', 'Statuses', 'Types', 'Finished Times'];
  var DIM_FIELDS = { college: 'College Code', department: 'Department Code', sponsor: 'Sponsor', pi: 'PI',
    fundingSource: 'Funding Source', type: 'Research Group', costGroup: 'Cost Group' };

  /** The data tabs a block's formulas read. */
  function tabsIn(formulaText) {
    return TABS.filter(function (t) { return formulaText.indexOf(U.sheetRef(t) + '!') >= 0; });
  }

  /**
   * A row test for one data tab. ctx: { state, years: [fy...], from, to, allMonths, yearField }.
   * Award Summary has no fiscal month; it is filtered by the filters (and by Ended FY when the chart uses it).
   */
  function rowFilter(tab, header, ctx) {
    var col = function (f) { return header.indexOf(f); };
    var tests = [];
    var yf = tab === 'Award Summary' ? (ctx.yearField || '') : 'Fiscal Year';
    if (yf && col(yf) >= 0 && ctx.years && ctx.years.length) {
      var yi = col(yf), set = {};
      ctx.years.forEach(function (y) { set[String(y)] = true; });
      tests.push(function (r) { return set[String(r[yi])] === true; });
    }
    if (tab !== 'Award Summary' && !ctx.allMonths && col('Fiscal Month') >= 0) {
      var mi = col('Fiscal Month'), lo = ctx.from || 1, hi = ctx.to || 12;
      tests.push(function (r) { var m = Number(r[mi]); return m >= lo && m <= hi; });
    }
    Object.keys(DIM_FIELDS).forEach(function (k) {
      var v = ctx.state && ctx.state[k];
      if (v === undefined || v === null || v === '' || v === 'All') return;
      var ci = col(DIM_FIELDS[k]);
      if (ci < 0) return;
      tests.push(function (r) { return String(r[ci]) === String(v); });
    });
    return function (r) { for (var i = 0; i < tests.length; i++) if (!tests[i](r)) return false; return true; };
  }

  /** Rows of one tab that belong in a download, each with its Data Hub row number appended. */
  function select(tab, values, ctx) {
    if (!values || values.length < 1) return { header: [], rows: [] };
    var header = values[0].map(String);
    var keep = rowFilter(tab, header, ctx);
    var rows = [];
    for (var i = 1; i < values.length; i++) {
      var r = values[i];
      if (r.every(function (x) { return x === '' || x === null; })) continue;
      if (keep(r)) rows.push(r.concat([i + 1]));
    }
    return { header: header.concat(['Data Hub row']), rows: rows };
  }

  /** Rows of a tab whose Proposal Key is one of keys (award detail behind Portfolio Health and Timeline). */
  function byKeys(values, keys) {
    if (!values || values.length < 1) return { header: [], rows: [] };
    var header = values[0].map(String), ki = header.indexOf('Proposal Key'), set = {};
    keys.forEach(function (k) { set[String(k)] = true; });
    var rows = [];
    for (var i = 1; i < values.length; i++) if (ki >= 0 && set[String(values[i][ki])]) rows.push(values[i].concat([i + 1]));
    return { header: header.concat(['Data Hub row']), rows: rows };
  }

  return { TABS: TABS, tabsIn: tabsIn, rowFilter: rowFilter, select: select, byKeys: byKeys };
})();
