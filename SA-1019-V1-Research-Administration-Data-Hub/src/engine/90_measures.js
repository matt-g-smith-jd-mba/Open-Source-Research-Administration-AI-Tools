/**
 * Measures: every number on the dashboard is a row on the Measures tab.
 *
 * Columns: Measure ID | Name | Dataset | Aggregation | Value field | Filters | Second measure | Year field |
 *          Format | Description | Target | Warning level | Better when | Unit | On
 * Aggregations: Sum (plus the Second measure, when there is one) · Count · Average · Median · Ratio (this measure's numerator over the Second measure) ·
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
    m('sub_count', 'Proposals submitted', 'Submissions', 'Count', 'Proposal ID', 'Is Counted=Yes', 'Proposals submitted in the period. The Statuses document says which statuses and types count.'),
    m('sub_amount', 'Amount requested', 'Submissions', 'Sum', 'Amount', 'Is Counted=Yes; Include Dollars=Yes', 'Total sponsor costs requested by the proposals counted in the period.'),
    m('sub_awarded', 'Submissions won', 'Submissions', 'Count', 'Proposal ID', 'Is Counted=Yes; Outcome=Won', 'Counted submissions whose status says the sponsor said yes.'),
    m('sub_decided', 'Submissions decided', 'Submissions', 'Count', 'Proposal ID', 'Is Counted=Yes; Decided=Yes', 'Counted submissions that were won or not won. Withdrawn proposals and others marked "Leave out" are not part of it.'),
    m('sub_undecided', 'Awaiting a decision', 'Submissions', 'Count', 'Proposal ID', 'Is Counted=Yes; Outcome=Undecided', 'Counted submissions with no decision yet. They are left out of the success rate until there is one.'),
    m('sub_success', 'Success rate', 'Submissions', 'Ratio', '', '', 'Submissions won divided by submissions decided (won or not won). Undecided and withdrawn proposals are left out.', { second: 'sub_decided', format: 'percent' }),
    m('pre_count', 'Pre-proposals submitted', 'Submissions', 'Count', 'Proposal ID', 'Is Counted=Separately', 'Pre-proposals and letters of intent, counted apart from proposals so that nothing is counted twice.'),
    m('pre_amount', 'Pre-proposal amount', 'Submissions', 'Sum', 'Amount', 'Is Counted=Separately; Include Dollars=Yes', 'Total sponsor costs on pre-proposals. Not part of the amount requested.'),
    m('sub_days', 'Median days to award', 'Submissions', 'Median', 'Days to Award', 'Is Original=Yes; Was Awarded=Yes', 'Median days from submission to the first award date, for the submission types that the Statuses document includes (usually not supplements).', { format: 'days' }),
    m('awd_amount', 'Awards received', 'Awards', 'Sum', 'Amount', 'Include Dollars=Yes', 'Total of award increments received in the period.'),
    m('awd_count', 'Award increments', 'Awards', 'Count', 'Proposal ID', 'Is Counted=Yes', 'Award increments received in the period. The Statuses document says which award types count (usually not no-cost extensions or corrections).'),
    m('awd_new', 'New awards', 'Awards', 'Count', 'Proposal ID', 'Is New=Yes', 'First increments of new awards.'),
    m('awd_median', 'Median award increment', 'Awards', 'Median', 'Amount', 'Is Counted=Yes', 'Middle award increment by amount, for the award types that count.'),
    m('exp_total', 'Expenditures (direct + indirect)', 'Expenditures', 'Sum', 'Amount', 'Is Cost Share<>Yes', 'Spending on sponsored projects, excluding cost share.'),
    m('exp_direct', 'Direct costs', 'Expenditures', 'Sum', 'Amount', 'Is Cost Share<>Yes; Cost Group=Direct', 'Spending in every cost category that is not indirect, excluding cost share.'),
    m('exp_indirect', 'Indirect costs (F&A)', 'Expenditures', 'Sum', 'Amount', 'Is Cost Share<>Yes; Cost Group=Indirect', 'Indirect (F&A) costs, excluding cost share. The "Indirect cost categories" setting says which cost categories are indirect.'),
    m('exp_costshare', 'Cost share spent', 'Expenditures', 'Sum', 'Amount', 'Is Cost Share=Yes', 'Institutional cost share spent on sponsored projects. Never part of sponsored spending.', { second: 'cs_file' }),
    m('cs_file', 'Cost share from its own file', 'Cost Share', 'Sum', 'Amount', '', 'Cost share spending loaded from the Cost Share file. Included in Cost share spent.'),
    m('exp_rate', 'Effective indirect rate', 'Expenditures', 'Ratio', '', 'Is Cost Share<>Yes; Cost Group=Indirect', 'Indirect (F&A) costs divided by direct costs, excluding cost share.', { second: 'exp_direct', format: 'percent' }),
    m('hl_active', 'Active awards', 'Award Summary', 'Count', 'Proposal Key', 'Active=Yes', 'Awards whose latest end date, across all increments, is today or later. The award\'s status is not used.'),
    m('hl_end30', 'Ending in 30 days', 'Award Summary', 'Count', 'Proposal Key', 'Active=Yes; Days Left<=30', 'Active awards whose latest awarded increment ends within 30 days.'),
    m('hl_end60', 'Ending in 60 days', 'Award Summary', 'Count', 'Proposal Key', 'Active=Yes; Days Left<=60', 'Active awards whose latest awarded increment ends within 60 days.'),
    m('hl_end90', 'Ending in 90 days', 'Award Summary', 'Count', 'Proposal Key', 'Active=Yes; Days Left<=90', 'Active awards whose latest awarded increment ends within 90 days.'),
    m('hl_ahead', 'Ahead of time', 'Award Summary', 'Count', 'Proposal Key', 'Pace=Ahead', 'Active awards whose % of budget spent is more than the tolerance above their % of time elapsed. The tolerance is the "Spending pace tolerance (points)" setting: 15 percentage points unless changed on the Settings tab. Example: with 40% of the time gone, an award is ahead once more than 55% of its budget is spent.'),
    m('hl_budget_active', 'Budget of active awards', 'Award Summary', 'Sum', 'Budget', 'Active=Yes', 'Total awarded to date on active awards.'),
    m('hl_overspent', 'Overspent on closed awards', 'Award Summary', 'Sum', 'Overspent', 'Financial Status=Closed', 'Spending above budget on awards closed in the financial system, by the fiscal year the award ended. Amounts under "Ignore balances under ($)" on the Settings tab ($100 unless changed) are treated as zero.', { yearField: 'Ended FY' }),
    m('hl_behind', 'Behind on spending', 'Award Summary', 'Count', 'Proposal Key', 'Pace=Behind', 'Active awards whose % of budget spent is more than the tolerance below their % of time elapsed. The tolerance is the "Spending pace tolerance (points)" setting: 15 percentage points unless changed on the Settings tab. Example: with 40% of the time gone, an award is behind while less than 25% of its budget is spent.'),
    m('hl_unspent', 'Unspent on closed awards', 'Award Summary', 'Sum', 'Unspent', 'Financial Status=Closed', 'Budget left on awards closed in the financial system, by the fiscal year the award ended. Balances under "Ignore balances under ($)" on the Settings tab ($100 unless changed) are treated as zero.', { yearField: 'Ended FY' }),
    m('hl_unspent_n', 'Closed awards with unspent budget', 'Award Summary', 'Count', 'Proposal Key', 'Financial Status=Closed; Unspent>0', 'Closed awards that left budget unspent.', { yearField: 'Ended FY' }),
    m('hl_budget_closed', 'Budget of closed awards', 'Award Summary', 'Sum', 'Budget', 'Financial Status=Closed', 'Total budget of awards closed in the financial system.', { yearField: 'Ended FY' }),
    m('hl_unspent_pct', 'Unspent as % of budget', 'Award Summary', 'Ratio', '', 'Financial Status=Closed', 'Unspent budget divided by the budget of closed awards.', { second: 'hl_budget_closed', yearField: 'Ended FY', format: 'percent' }),
    m('sl_days', 'Median days to finish', 'Finished Times', 'Median', 'Days', 'Level=Whole workflow', 'Median days from a workflow\'s first timed status to its last, by the date it finished. Team time and time on hold together.', { format: 'days' }),
    m('sl_team', 'Median team days', 'Finished Times', 'Median', 'Team Days', 'Level=Whole workflow', 'Median days the clock was running, for workflows finished in the period. Time on hold is left out.', { format: 'days' }),
    m('sl_hold', 'Median days on hold', 'Finished Times', 'Median', 'Hold Days', 'Level=Whole workflow', 'Median days spent waiting on someone else, for workflows finished in the period.', { format: 'days' }),
    m('sl_step', 'Median days in a step', 'Finished Times', 'Median', 'Team Days', 'Level=Step; Clock=Running', 'Median days a team had a record before passing it on.', { format: 'days' }),
    m('sl_count', 'Records finished', 'Finished Times', 'Count', 'Record ID', 'Level=Whole workflow', 'Records that finished a workflow in the period.'),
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
