/**
 * Dashboard pages: which formula blocks each page needs, and the charts drawn from them.
 *
 * Each page becomes a DASH_<id> tab of formula blocks (see 95_dash.js). Each chart names the block it draws,
 * its style and the measure behind it; the Charts tab lists them so an institution can retitle, recaption or
 * switch off a chart without code. candidates: { 'Tab|Field': [distinct values] } read from the data.
 */
Engine.pages = (function () {

  function vals(c, key) { return (c && c[key]) || []; }

  var SIZE_EDGES = [0, 25000, 100000, 250000, 500000, 1000000];
  var SIZE_LABELS = ['Under $25K', '$25K–100K', '$100K–250K', '$250K–500K', '$500K–1M', '$1M and over'];
  var AWARD_COLS = ['Award ID', 'Title', 'Sponsor', 'PI', 'College Code', 'Department Code', 'First Start', 'Latest End', 'Budget', 'Spent', 'Pct Spent', 'Pct Time', 'Pace', 'Days Left'];

  /**
   * Page list. Each page: { id, title, blocks: [...], charts: [{ id, block, style, title, caption, measure, follows }] }.
   * style: tiles | stack-years | bars-years | lines-cumulative | heatmap | dot-bars | month-columns | scatter | table |
   *        columns-line | gantt | aging (service levels, not a formula block)
   */
  var context = { chartRows: null, measures: null };

  /** The Charts tab and measures in force, for charts added in the sheet (set when the configuration is read). */
  function useContext(ctx) { context = ctx || { chartRows: null, measures: null }; }

  function list(c) {
    var pages = builtIn(c);
    if (typeof Engine.custom === 'undefined') return pages;
    var ms = context.measures || Object.assign({}, Engine.measures.defaults(), Engine.custom.measures());
    return Engine.custom.addToPages(pages, c || {}, context.chartRows, ms);
  }

  function builtIn(c) {
    return [
      {
        id: 'Overview', title: 'Executive Overview',
        blocks: [
          { id: 'tiles', type: 'years', measures: ['sub_count', 'awd_amount', 'exp_total', 'exp_rate', 'exp_costshare', 'sub_amount', 'awd_count'] },
          { id: 'exp_stack', type: 'years', measures: ['exp_direct', 'exp_indirect'] },
          { id: 'awd_months', type: 'months', measure: 'awd_amount' },
          { id: 'sub_months', type: 'months', measure: 'sub_count' },
          { id: 'busy', type: 'months', measure: 'awd_count' },
          { id: 'top_sponsors', type: 'top', measure: 'awd_amount', field: 'Sponsor', candidates: vals(c, 'Awards|Sponsor'), n: 10 }
        ],
        charts: [
          { id: 'ov_tiles', block: 'tiles', style: 'tiles', title: 'Key figures', measure: 'sub_count, sub_amount, awd_count, awd_amount, exp_total, exp_rate, exp_costshare',
            labels: { sub_count: 'Proposals submitted (count)', sub_amount: 'Proposals submitted (dollars)', awd_count: 'Awards received (count)', awd_amount: 'Awards received (dollars)', exp_rate: 'Effective indirect cost rate' } },
          { id: 'ov_exp', block: 'exp_stack', style: 'stack-years', title: 'Sponsored expenditures by fiscal year', caption: 'Direct and indirect costs stacked. Cost share is left out and shown separately.', measure: 'exp_direct, exp_indirect' },
          { id: 'ov_cs', block: 'tiles', style: 'bars-years', row: 'exp_costshare', title: 'Cost share spent', caption: 'Institutional cost share on sponsored projects, same months each year.', measure: 'exp_costshare' },
          { id: 'ov_awd_progress', block: 'awd_months', style: 'lines-cumulative', title: 'Awards received through the year', caption: 'Running total of award dollars from the first month of the fiscal year.', measure: 'awd_amount', follows: 'No (whole year)' },
          { id: 'ov_sub_progress', block: 'sub_months', style: 'lines-cumulative', title: 'Proposals submitted through the year', caption: 'Running count of submissions from the first month of the fiscal year.', measure: 'sub_count', follows: 'No (whole year)' },
          { id: 'ov_busy', block: 'busy', style: 'heatmap', title: 'Busy months: award increments received each month', caption: 'Darker means more award increments. The Statuses document says which award types count.', measure: 'awd_count', follows: 'No (whole year)' },
          { id: 'ov_top', block: 'top_sponsors:top', style: 'dot-bars', title: 'Top 10 sponsors by awards received', caption: 'Ranked by the current year. Bars are this year; dots are the same months of earlier years.', measure: 'awd_amount' }
        ]
      },
      {
        id: 'Submissions', title: 'Proposal Submissions',
        blocks: [
          { id: 'tiles', type: 'years', measures: ['sub_count', 'sub_amount', 'sub_awarded', 'sub_decided', 'sub_undecided', 'sub_success', 'sub_days', 'pre_count'] },
          { id: 'by_college', type: 'categories', measure: 'sub_count', field: 'College Code', values: vals(c, 'Org Map|College Code') },
          { id: 'by_source', type: 'categories', measure: 'sub_amount', field: 'Funding Source', values: vals(c, 'Submissions|Funding Source') },
          { id: 'sub_months', type: 'months', measure: 'sub_count' },
          { id: 'top_sponsors', type: 'top', measure: 'sub_amount', field: 'Sponsor', candidates: vals(c, 'Submissions|Sponsor'), n: 10 }
        ],
        charts: [
          { id: 'sb_tiles', block: 'tiles', style: 'tiles', title: 'Key figures', measure: 'sub_count, sub_amount, sub_success, sub_undecided, sub_days' },
          { id: 'sb_years', block: 'tiles', style: 'bars-years', row: 'sub_count', title: 'Submissions by fiscal year', caption: 'Count of proposals submitted in the same months of each year.', measure: 'sub_count' },
          { id: 'sb_success', block: 'tiles', style: 'bars-years', row: 'sub_success', title: 'Success rate by fiscal year submitted', caption: 'Won, out of those decided (won or not won). Proposals still awaiting a decision and withdrawn ones are left out.', measure: 'sub_success' },
          { id: 'sb_college', block: 'by_college', style: 'dot-bars', title: 'Submissions by college', caption: 'Current year, with dots for the same months of earlier years.', measure: 'sub_count' },
          { id: 'sb_source', block: 'by_source', style: 'dot-bars', title: 'Amount requested by funding source', caption: 'Current year, with dots for earlier years.', measure: 'sub_amount' },
          { id: 'sb_progress', block: 'sub_months', style: 'lines-cumulative', title: 'Proposals submitted through the year', caption: 'Running count from the first month of the fiscal year.', measure: 'sub_count', follows: 'No (whole year)' },
          { id: 'sb_top', block: 'top_sponsors:top', style: 'dot-bars', title: 'Top 10 sponsors by amount requested', caption: 'Ranked by the current year.', measure: 'sub_amount' }
        ]
      },
      {
        id: 'Awards', title: 'Awards Received',
        blocks: [
          { id: 'tiles', type: 'years', measures: ['awd_amount', 'awd_count', 'awd_new', 'awd_median'] },
          { id: 'by_type', type: 'categories', measure: 'awd_amount', field: 'Research Group', values: vals(c, 'Awards|Research Group') },
          { id: 'by_source', type: 'categories', measure: 'awd_amount', field: 'Funding Source', values: vals(c, 'Awards|Funding Source') },
          { id: 'by_college', type: 'categories', measure: 'awd_amount', field: 'College Code', values: vals(c, 'Org Map|College Code') },
          { id: 'sizes', type: 'brackets', measure: 'awd_count', field: 'Amount', edges: SIZE_EDGES, labels: SIZE_LABELS },
          { id: 'top_pis', type: 'top', measure: 'awd_amount', field: 'PI', candidates: vals(c, 'Awards|PI'), n: 10 }
        ],
        charts: [
          { id: 'aw_tiles', block: 'tiles', style: 'tiles', title: 'Key figures', measure: 'awd_amount, awd_count, awd_new, awd_median' },
          { id: 'aw_type', block: 'by_type', style: 'stack-years', title: 'Award dollars by fiscal year and program type', caption: 'Research combines Basic, Applied and Development, as in the HERD Survey.', measure: 'awd_amount' },
          { id: 'aw_source', block: 'by_source', style: 'share-years', title: 'Funding source mix', caption: 'Share of award dollars, same months each year.', measure: 'awd_amount' },
          { id: 'aw_college', block: 'by_college', style: 'dot-bars', title: 'Awards by college', caption: 'Current year, with dots for earlier years. Click a college to focus the page on it.', measure: 'awd_amount' },
          { id: 'aw_sizes', block: 'sizes', style: 'bars-current', title: 'Award size', caption: 'Number of award increments in each size bracket this year, for the award types that count.', measure: 'awd_count' },
          { id: 'aw_pis', block: 'top_pis:top', style: 'dot-bars', title: 'Top 10 principal investigators by award dollars', caption: 'Ranked by the current year. The PI is the one named on each increment.', measure: 'awd_amount' }
        ]
      },
      {
        id: 'Expenditures', title: 'Expenditures',
        blocks: [
          { id: 'tiles', type: 'years', measures: ['exp_total', 'exp_direct', 'exp_indirect', 'exp_rate', 'exp_costshare'] },
          { id: 'by_month', type: 'months', measure: 'exp_total' },
          { id: 'by_category', type: 'categories', measure: 'exp_total', field: 'Cost Category', values: vals(c, 'Expenditures|Cost Category') },
          { id: 'by_college', type: 'categories', measure: 'exp_total', field: 'College Code', values: vals(c, 'Org Map|College Code') },
          { id: 'by_type', type: 'categories', measure: 'exp_total', field: 'Research Group', values: vals(c, 'Expenditures|Research Group') },
          { id: 'top_sponsors', type: 'top', measure: 'exp_total', field: 'Sponsor', candidates: vals(c, 'Expenditures|Sponsor'), n: 10 }
        ],
        charts: [
          { id: 'ex_tiles', block: 'tiles', style: 'tiles', title: 'Key figures', measure: 'exp_total, exp_direct, exp_indirect, exp_rate' },
          { id: 'ex_years', block: 'tiles', style: 'bars-years', row: 'exp_total', title: 'Spending by fiscal year', caption: 'Same months each year. Cost share is left out.', measure: 'exp_total' },
          { id: 'ex_months', block: 'by_month', style: 'month-columns', title: 'Monthly spending compared with earlier years', caption: 'Columns are this year\u2019s months; dots are the same month in earlier years.', measure: 'exp_total', follows: 'No (whole year)' },
          { id: 'ex_category', block: 'by_category', style: 'dot-bars', title: 'By cost category', caption: 'Current year, with dots for earlier years.', measure: 'exp_total' },
          { id: 'ex_college', block: 'by_college', style: 'dot-bars', title: 'By college', caption: 'College of each award\u2019s lead department. Click a college to focus the page on it.', measure: 'exp_total' },
          { id: 'ex_type', block: 'by_type', style: 'dot-bars', title: 'By expenditure type', caption: 'Research = Basic + Applied + Development.', measure: 'exp_total' },
          { id: 'ex_top', block: 'top_sponsors:top', style: 'dot-bars', title: 'Top 10 sponsors by spending', caption: 'Ranked by the current year.', measure: 'exp_total' }
        ]
      },
      {
        id: 'Health', title: 'Portfolio Health',
        blocks: [
          { id: 'now', type: 'single', measures: ['hl_active', 'hl_end30', 'hl_end60', 'hl_end90', 'hl_behind', 'hl_ahead', 'hl_budget_active'] },
          { id: 'pace', type: 'rank', dataset: 'Award Summary', sortField: 'Budget', filters: 'Active=Yes', columns: ['Award ID', 'Title', 'PI', 'Sponsor', 'College Code', 'Department Code', 'Pct Time', 'Pct Spent', 'Pace', 'Budget'], n: 400 },
          { id: 'ending', type: 'rank', dataset: 'Award Summary', sortField: 'Days Left', ascending: true, filters: 'Active=Yes; Days Left<=90',
            columns: ['Award ID', 'Title', 'PI', 'Sponsor', 'College Code', 'Department Code', 'Latest End', 'Days Left', 'Pct Spent', 'Budget'], n: 40 },
          { id: 'unspent', type: 'years', measures: ['hl_unspent', 'hl_unspent_pct', 'hl_unspent_n', 'hl_budget_closed', 'hl_overspent', 'hl_overspent_n'] },
          { id: 'under_top', type: 'rank', dataset: 'Award Summary', sortField: 'Unspent', filters: 'Financial Status=Closed; Unspent>0', yearField: 'Ended FY', yearOffset: 1,
            columns: ['Award ID', 'Title', 'PI', 'Sponsor', 'College Code', 'Department Code', 'Latest End', 'Budget', 'Unspent', 'Pct Spent'], n: 10 },
          { id: 'under_college', type: 'categories', measure: 'hl_unspent', field: 'College Code', values: vals(c, 'Org Map|College Code') },
          { id: 'under_dept', type: 'top', measure: 'hl_unspent', field: 'Department Code', candidates: vals(c, 'Award Summary|Department Code'), n: 10 },
          { id: 'under_sponsor', type: 'top', measure: 'hl_unspent', field: 'Sponsor', candidates: vals(c, 'Award Summary|Sponsor'), n: 10 },
          { id: 'over_list', type: 'rank', dataset: 'Award Summary', sortField: 'Overspent', filters: 'Financial Status=Closed; Overspent>0',
            columns: ['Award ID', 'Title', 'PI', 'Sponsor', 'College Code', 'Department Code', 'Latest End', 'Budget', 'Spent', 'Overspent'], n: 15 },
          { id: 'finish', type: 'categories', measure: 'sl_days', field: 'Type', values: vals(c, 'Finished Times|Type') },
          { id: 'finish_team', type: 'categories', measure: 'sl_team', field: 'Type', values: vals(c, 'Finished Times|Type') },
          { id: 'finish_hold', type: 'categories', measure: 'sl_hold', field: 'Type', values: vals(c, 'Finished Times|Type') },
          { id: 'step_team', type: 'categories', measure: 'sl_step', field: 'Team', values: vals(c, 'Finished Times|Team') }
        ],
        charts: [
          { id: 'hl_tiles', block: 'now', style: 'tiles-now', title: 'Today', measure: 'hl_active, hl_end30, hl_end60, hl_end90, hl_behind', follows: 'No (today)' },
          { id: 'hl_pace', block: 'pace', style: 'scatter', title: 'Spending pace of active awards', caption: 'Each mark is one award (the 400 largest). On the diagonal, spending keeps pace with time; lower right is behind.', measure: 'Award Summary', follows: 'No (today)' },
          { id: 'hl_ending', block: 'ending', style: 'table', title: 'Awards ending soon', caption: 'Latest awarded increment ends within the window.', measure: 'Award Summary', follows: 'No (today)' },
          { id: 'hl_unspent', block: 'unspent', style: 'columns-line', title: 'Unspent budget on closed awards', caption: 'Awards closed after the final invoice, by the fiscal year the award ended. Columns are dollars; the line is percent of budget. Balances under the Settings minimum are ignored.', measure: 'hl_unspent, hl_unspent_pct' },
          { id: 'hl_under_top', block: 'under_top', style: 'table', title: 'Largest unspent balances, awards that ended last fiscal year', caption: 'Closed awards only. Breakdowns below cover every year.', measure: 'Award Summary' },
          { id: 'hl_under_college', block: 'under_college', style: 'dot-bars', title: 'Unspent by college', caption: 'By fiscal year the award ended.', measure: 'hl_unspent' },
          { id: 'hl_under_dept', block: 'under_dept:top', style: 'dot-bars', title: 'Unspent by department (top 10)', caption: 'Ranked by the current year; dots are earlier years.', measure: 'hl_unspent' },
          { id: 'hl_under_sponsor', block: 'under_sponsor:top', style: 'dot-bars', title: 'Unspent by sponsor (top 10)', caption: 'Ranked by the current year; dots are earlier years.', measure: 'hl_unspent' },
          { id: 'hl_over', block: 'over_list', style: 'table', title: 'Overspent closed awards', caption: 'Spending above the awarded budget, all years.', measure: 'Award Summary' },
          { id: 'hl_sla', block: '', style: 'aging', title: 'Service levels: items waiting in each area today', caption: 'From Status History and your Workflows. Targets count only the days a team had the item; time on hold is shown apart.', measure: 'Status Tracking', follows: 'No (today)', needs: ['Status Tracking'] },
          { id: 'hl_finish', block: 'finish', style: 'dot-bars', title: 'Median days to finish, by type', caption: 'From the first workflow status to the last (for example, award received to awarded), for initial awards, supplements, continuations and so on. Builds up from go-live.', measure: 'sl_days', needs: ['Finished Times'] },
          // Placeholders: shown as "Coming soon" until their exports are part of the Data Hub.
          { id: 'hl_advance', block: '', style: 'coming-soon', title: 'Advance spending accounts', caption: 'Accounts opened so work can start before the award arrives: how long each has been open and how much has been spent.', needs: ['Advance Accounts'] },
          { id: 'hl_closeout', block: '', style: 'coming-soon', title: 'Award closeouts', caption: 'Awards past their end date with final reports and invoices due, by days until due and days overdue.', needs: ['Closeouts'] },
          { id: 'hl_ar', block: '', style: 'coming-soon', title: 'Accounts receivable', caption: 'Amounts billed to sponsors and not yet paid, by age: 0–30, 31–60, 61–90 and over 90 days.', needs: ['Receivables'] }
        ]
      },
      {
        id: 'Timeline', title: 'Timeline',
        blocks: [
          { id: 'active', type: 'rank', dataset: 'Award Summary', sortField: 'Days Left', ascending: true, filters: 'Active=Yes',
            columns: ['Award ID', 'Title', 'PI', 'Sponsor', 'College Code', 'Department Code', 'First Start', 'Latest End', 'Budget', 'Pct Spent'], n: 150 }
        ],
        charts: [
          { id: 'tl_gantt', block: 'active', style: 'gantt', title: 'Active awards', caption: 'Each bar runs from an award\u2019s first start to the end of its latest awarded increment, soonest ending first.', measure: 'Award Summary', follows: 'No (today)' }
        ]
      },
      {
        id: 'Check', title: 'Formula check', hidden: true,
        blocks: [
          { id: 'medians', type: 'years', measures: ['awd_median', 'sub_days'] },
          { id: 'health', type: 'single', measures: ['hl_active', 'hl_behind'] },
          { id: 'underspent', type: 'rank', dataset: 'Award Summary', sortField: 'Unspent', filters: 'Financial Status=Closed; Unspent>0',
            yearField: 'Ended FY', yearOffset: 1, columns: ['Sponsor', 'Unspent', 'Budget'], n: 5 }
        ],
        charts: []
      }
    ];
  }

  /** Pages with their blocks, for the DASH tabs. */
  function all(cfg, candidates) {
    return list(candidates).map(function (p) { return { id: p.id, blocks: p.blocks }; });
  }

  function expenditures(c) { return list(c).filter(function (p) { return p.id === 'Expenditures'; })[0]; }
  function formulaCheck() { return list({}).filter(function (p) { return p.id === 'Check'; })[0]; }

  /** Rows for the Charts tab. */
  function chartRows() {
    var rows = [Engine.template.CHART_HEADERS.slice()];
    list({}).forEach(function (p) {
      if (p.hidden) return;
      p.charts.forEach(function (ch, i) {
        rows.push([p.title, i + 1, ch.id, ch.title, ch.measure || '', ch.block, ch.style, '', ch.follows || 'Yes', ch.caption || '', 'Yes']);
      });
    });
    return rows;
  }

  /** Charts tab rows → overrides { chartId: { title, caption, on, order } }. */
  function chartOverrides(rows) {
    var out = {};
    if (!rows || rows.length < 2) return out;
    var h = rows[0].map(Engine.util.key);
    var c = function (n) { return h.indexOf(Engine.util.key(n)); };
    for (var i = 1; i < rows.length; i++) {
      var id = Engine.util.text(rows[i][c('Chart ID')]);
      if (!id) continue;
      out[id] = { title: Engine.util.text(rows[i][c('Title')]), caption: Engine.util.text(rows[i][c('Caption')]),
        on: !/^n/i.test(Engine.util.text(rows[i][c('On')])), order: Engine.util.num(rows[i][c('Order')]) };
    }
    return out;
  }

  /**
   * The datasets a chart needs: its block's dataset and the datasets of its measures (or the chart's own needs list).
   * The dashboard shows "Coming soon" while any of them has no rows.
   */
  function needs(page, chart, measures) {
    if (chart.needs) return chart.needs.slice();
    var ds = {}, base = String(chart.block || '').split(':')[0];
    (page.blocks || []).forEach(function (b) {
      if (b.id !== base) return;
      if (b.dataset) ds[b.dataset] = true;
      (b.measures || (b.measure ? [b.measure] : [])).forEach(function (id) { var m = measures[id]; if (m && m.dataset) ds[m.dataset] = true; });
    });
    String(chart.measure || '').split(/\s*,\s*/).forEach(function (id) { var m = measures[id]; if (m && m.dataset) ds[m.dataset] = true; });
    return Object.keys(ds);
  }

  return { list: list, builtIn: builtIn, useContext: useContext, all: all, needs: needs, expenditures: expenditures, formulaCheck: formulaCheck, chartRows: chartRows, chartOverrides: chartOverrides,
    AWARD_COLS: AWARD_COLS };
})();
