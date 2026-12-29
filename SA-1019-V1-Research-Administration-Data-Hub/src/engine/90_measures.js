/**
 * Measures: every number on the dashboard is a row on the Measures tab.
 *
 * Columns: Measure ID | Name | Dataset | Aggregation | Value field | Filters | Second measure | Year field |
 *          Format | Description | Target | Warning level | Better when | Unit | On
 * Aggregations: Sum · Count · Average · Median · Ratio (this measure's numerator over the Second measure) ·
 *               Latest (a snapshot tab with no fiscal year, such as Award Summary or Status).
 * Filters: "Field=Value; Field<>Value; Field>=Value" — every condition must hold.
 */
Engine.measures = (function () {
  var U = Engine.util;

  var HEADERS = ['Measure ID', 'Name', 'Dataset', 'Aggregation', 'Value field', 'Filters', 'Second measure', 'Year field',
    'Format', 'Description', 'Target', 'Warning level', 'Better when', 'Unit', 'On'];

  function m(id, name, dataset, agg, value, filters, desc, o) {
    o = o || {};
    return { id: id, name: name, dataset: dataset, agg: agg, value: value || '', filters: filters || '', second: o.second || '',
      yearField: o.yearField || (dataset === 'Award Summary' || dataset === 'Status Tracking' ? '' : 'Fiscal Year'),
      format: o.format || (agg === 'Count' ? 'count' : agg === 'Ratio' ? 'percent' : 'money'), description: desc,
      target: o.target === undefined ? '' : o.target, warning: o.warning === undefined ? '' : o.warning, better: o.better || '', unit: o.unit || '', on: o.on === false ? 'No' : 'Yes' };
  }

  var DEFAULTS = [
    m('sub_count', 'Proposals submitted', 'Submissions', 'Count', 'Proposal ID', '', 'Proposals with a submission date in the period.'),
    m('sub_amount', 'Amount requested', 'Submissions', 'Sum', 'Amount', '', 'Total sponsor costs requested in the period.'),
    m('sub_awarded', 'Submissions later awarded', 'Submissions', 'Count', 'Proposal ID', 'Was Awarded=Yes', 'Submissions whose proposal later received an award.'),
    m('sub_success', 'Success rate', 'Submissions', 'Ratio', '', '', 'Share of submissions whose proposal later received an award.', { second: 'sub_count', format: 'percent' }),
    m('sub_days', 'Median days to award', 'Submissions', 'Median', 'Days to Award', 'Was Awarded=Yes', 'Median days from submission to the first award date of the same proposal.', { format: 'days' }),
    m('awd_amount', 'Awards received', 'Awards', 'Sum', 'Amount', '', 'Total of award increments received in the period.'),
    m('awd_count', 'Award increments', 'Awards', 'Count', 'Proposal ID', 'Is NCE=No', 'Award increments received in the period, not counting no-cost extensions.'),
    m('awd_new', 'New awards', 'Awards', 'Count', 'Proposal ID', 'Is New=Yes', 'First increments of new awards.'),
    m('awd_median', 'Median award increment', 'Awards', 'Median', 'Amount', 'Is NCE=No', 'Middle award increment by amount, not counting no-cost extensions.'),
    m('exp_total', 'Expenditures (direct + indirect)', 'Expenditures', 'Sum', 'Amount', 'Is Cost Share<>Yes', 'Spending on sponsored projects, excluding cost share.'),
    m('exp_direct', 'Direct costs', 'Expenditures', 'Sum', 'Amount', 'Is Cost Share<>Yes; Cost Group=Direct', 'Direct spending, excluding cost share.'),
    m('exp_indirect', 'Indirect costs (F&A)', 'Expenditures', 'Sum', 'Amount', 'Is Cost Share<>Yes; Cost Group=Indirect', 'Indirect (F&A) costs, excluding cost share.'),
    m('exp_costshare', 'Cost share spent', 'Expenditures', 'Sum', 'Amount', 'Is Cost Share=Yes', 'Institutional cost share spent on sponsored projects.'),
    m('exp_rate', 'Effective indirect rate', 'Expenditures', 'Ratio', '', 'Is Cost Share<>Yes; Cost Group=Indirect', 'Indirect (F&A) costs divided by direct costs, excluding cost share.', { second: 'exp_direct', format: 'percent' }),
    m('hl_active', 'Active awards', 'Award Summary', 'Count', 'Proposal Key', 'Active=Yes', 'Awards whose latest awarded increment ends today or later.'),
    m('hl_end30', 'Ending in 30 days', 'Award Summary', 'Count', 'Proposal Key', 'Active=Yes; Days Left<=30', 'Active awards whose latest awarded increment ends within 30 days.'),
    m('hl_end60', 'Ending in 60 days', 'Award Summary', 'Count', 'Proposal Key', 'Active=Yes; Days Left<=60', 'Active awards whose latest awarded increment ends within 60 days.'),
    m('hl_end90', 'Ending in 90 days', 'Award Summary', 'Count', 'Proposal Key', 'Active=Yes; Days Left<=90', 'Active awards whose latest awarded increment ends within 90 days.'),
    m('hl_ahead', 'Ahead of time', 'Award Summary', 'Count', 'Proposal Key', 'Pace=Ahead', 'Active awards spending faster than time elapsed, beyond the tolerance.'),
    m('hl_budget_active', 'Budget of active awards', 'Award Summary', 'Sum', 'Budget', 'Active=Yes', 'Total awarded to date on active awards.'),
    m('hl_overspent', 'Overspent on closed awards', 'Award Summary', 'Sum', 'Overspent', 'Financial Status=Closed', 'Spending above budget on awards closed in the financial system.', { yearField: 'Ended FY' }),
    m('hl_behind', 'Behind on spending', 'Award Summary', 'Count', 'Proposal Key', 'Pace=Behind', 'Active awards spending more slowly than time elapsed, beyond the tolerance.'),
    m('hl_unspent', 'Unspent on closed awards', 'Award Summary', 'Sum', 'Unspent', 'Financial Status=Closed', 'Budget left on awards closed in the financial system, by the fiscal year the award ended.', { yearField: 'Ended FY' }),
    m('hl_unspent_n', 'Closed awards with unspent budget', 'Award Summary', 'Count', 'Proposal Key', 'Financial Status=Closed; Unspent>0', 'Closed awards that left budget unspent.', { yearField: 'Ended FY' }),
    m('hl_budget_closed', 'Budget of closed awards', 'Award Summary', 'Sum', 'Budget', 'Financial Status=Closed', 'Total budget of awards closed in the financial system.', { yearField: 'Ended FY' }),
    m('hl_unspent_pct', 'Unspent as % of budget', 'Award Summary', 'Ratio', '', 'Financial Status=Closed', 'Unspent budget divided by the budget of closed awards.', { second: 'hl_budget_closed', yearField: 'Ended FY', format: 'percent' }),
    m('hl_overspent_n', 'Overspent closed awards', 'Award Summary', 'Count', 'Proposal Key', 'Financial Status=Closed; Overspent>0', 'Closed awards that spent more than their budget.', { yearField: 'Ended FY' })
  ];
  // A Ratio's numerator is the measure with the same filters and value; the ones above borrow these.
  var NUMERATOR = { sub_success: 'sub_awarded', exp_rate: 'exp_indirect', hl_unspent_pct: 'hl_unspent' };

  function templateRows() {
    var rows = [HEADERS.slice()];
    DEFAULTS.forEach(function (d) {
      rows.push([d.id, d.name, d.dataset, d.agg, d.value || (NUMERATOR[d.id] ? '=' + NUMERATOR[d.id] : ''), d.filters, d.second, d.yearField,
        d.format, d.description, d.target, d.warning, d.better, d.unit, d.on]);
    });
    return rows;
  }

  function parse(rows) {
    var hdr = rows[0].map(U.key), out = {};
    function g(r, n) { var i = hdr.indexOf(U.key(n)); return i >= 0 ? r[i] : ''; }
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i], id = U.text(g(r, 'Measure ID'));
      if (!id) continue;
      out[id] = { id: id, name: U.text(g(r, 'Name')), dataset: U.text(g(r, 'Dataset')), agg: U.text(g(r, 'Aggregation')) || 'Sum',
        value: U.text(g(r, 'Value field')), filters: U.text(g(r, 'Filters')), second: U.text(g(r, 'Second measure')),
        yearField: U.text(g(r, 'Year field')), format: U.text(g(r, 'Format')) || 'number', description: U.text(g(r, 'Description')),
        target: U.num(g(r, 'Target')), warning: U.num(g(r, 'Warning level')), better: U.text(g(r, 'Better when')), unit: U.text(g(r, 'Unit')),
        on: !/^n/i.test(U.text(g(r, 'On'))) };
    }
    return out;
  }

  function defaults() {
    var o = {};
    templateRows().slice(1).forEach(function (r) { o[r[0]] = true; });
    return parse(templateRows());
  }

  /** "Field=Value; Field<>Value" → [{field, op, value}]. */
  function parseFilters(s) {
    var out = [];
    U.text(s).split(/\s*;\s*/).forEach(function (part) {
      if (!part) return;
      var mm = /^(.+?)\s*(<>|>=|<=|=|>|<)\s*(.*)$/.exec(part);
      if (mm) out.push({ field: mm[1].trim(), op: mm[2], value: mm[3].trim() });
    });
    return out;
  }

  /** SUMIFS criterion text for a filter. */
  function criterion(fl) {
    var v = fl.value;
    if (fl.op === '=' && v === '') return '""';
    if (fl.op === '<>' && v === '') return '"<>"';
    if (/^-?\d+(\.\d+)?$/.test(v) && fl.op !== '=' && fl.op !== '<>') return '"' + fl.op + v + '"';
    return Engine.formulas.str(fl.op + v.replace(/[~*?]/g, '~$&'));
  }

  /** Boolean array expression for a filter (for MEDIAN(FILTER(...))). */
  function boolExpr(fl, range) {
    var v = /^-?\d+(\.\d+)?$/.test(fl.value) ? fl.value : Engine.formulas.str(fl.value);
    return range + fl.op + v;
  }

  /** Status of a value against a measure's target: On target | Watch | Off target | '' (no target). */
  function slaStatus(meas, value) {
    if (meas.target === null || meas.target === undefined || value === null || value === '' || isNaN(value)) return '';
    var lowerBetter = !/^h/i.test(meas.better);
    var t = meas.target, w = meas.warning === null || meas.warning === undefined ? t : meas.warning;
    if (lowerBetter) return value <= t ? 'On target' : value <= w ? 'Watch' : 'Off target';
    return value >= t ? 'On target' : value >= w ? 'Watch' : 'Off target';
  }

  return { HEADERS: HEADERS, DEFAULTS: DEFAULTS, NUMERATOR: NUMERATOR, templateRows: templateRows, parse: parse, defaults: defaults,
    parseFilters: parseFilters, criterion: criterion, boolExpr: boolExpr, slaStatus: slaStatus };
})();
