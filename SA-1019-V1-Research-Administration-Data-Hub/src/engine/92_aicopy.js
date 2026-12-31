/**
 * The AI copy: a values-only copy of the Data Hub that the Data Hub Assistant answers from.
 *
 *   DATA   one table, the same columns on every row. Award and submission increments are one row each;
 *          expenditures are summarized to one row per project × fund × department × month × cost category × cost share.
 *          Column names are the Data Hub's own field names, so a measure's filters (Is NCE=No, Cost Group=Direct…)
 *          work on DATA exactly as they do on the Data Hub tabs.
 *   GUIDE  sections, each starting with a "[section] Name" row and a header row: About, Columns, Measures,
 *          Tabs, Notes, Checks, Monthly Summary.
 *   The other tabs of the Data Hub follow, one each (TABS_TOO): today's position of every award, projects, status history,
 *   service levels, data quality, snapshots, reference lists and any dataset the institution added.
 *
 * Only fields marked "Assistant sees = Yes" on the Data Dictionary reach the copy; the others are left blank and
 * named on GUIDE. Nothing here touches a spreadsheet: the Google layer reads the tabs and writes the result.
 */
Engine.aicopy = (function () {
  var U = Engine.util;
  var VERSION = 3;

  /**
   * DATA columns. src: the Data Hub field it comes from on each tab (missing = blank on that dataset).
   * via: a column derived from another column (names from the Org Map), hidden when that column is hidden.
   */
  var COLUMNS = [
    { name: 'Dataset', d: 'Awards, Submissions or Expenditures. Always filter on it: the datasets mean different things.' },
    { name: 'Data Hub row', d: 'Row of the record on its Data Hub tab (Awards or Submissions). Blank for expenditures, which are summarized.' },
    { name: 'Data Hub rows', d: 'How many Data Hub rows this row stands for (1 for awards and submissions; the expenditure rows summarized).' },
    { name: 'Proposal Key', src: { Awards: 'Proposal Key', Submissions: 'Proposal Key', Expenditures: 'Proposal Key' }, d: 'The award or proposal, used to match datasets. NOT FOUND for spending on a project with no award.' },
    { name: 'Proposal ID', src: { Awards: 'Proposal ID', Submissions: 'Proposal ID' }, d: 'The proposal system\'s record number as exported.' },
    { name: 'Award ID', src: { Awards: 'Award ID', Expenditures: 'Award ID' }, d: 'The financial system\'s award number.' },
    { name: 'Title', src: { Awards: 'Title', Submissions: 'Title' }, d: 'Project title.' },
    { name: 'Date', src: { Awards: 'Award Date', Submissions: 'Submission Date', Expenditures: 'Period' }, type: 'date',
      d: 'Award date, submission date, or the accounting month of the spending.' },
    { name: 'Fiscal Year', src: { Awards: 'Fiscal Year', Submissions: 'Fiscal Year', Expenditures: 'Fiscal Year' }, d: 'Named by the year it ends.' },
    { name: 'Fiscal Month', src: { Awards: 'Fiscal Month', Submissions: 'Fiscal Month', Expenditures: 'Fiscal Month' }, d: '1 = the first month of the fiscal year.' },
    { name: 'College Code', src: { Awards: 'College Code', Submissions: 'College Code', Expenditures: 'College Code' }, d: 'College of the lead department today (for spending, the award\'s college).' },
    { name: 'College Name', via: 'College Code', d: 'From the Org Map.' },
    { name: 'Department Code', src: { Awards: 'Department Code', Submissions: 'Department Code', Expenditures: 'Department Code' }, d: 'Lead department (for spending, the department charged).' },
    { name: 'Department Name', via: 'Department Code', d: 'From the Org Map.' },
    { name: 'Sponsor', src: { Awards: 'Sponsor', Submissions: 'Sponsor', Expenditures: 'Sponsor' }, d: 'Direct sponsor (for spending, from the award\'s latest increment).' },
    { name: 'Prime Sponsor', src: { Awards: 'Prime Sponsor', Submissions: 'Prime Sponsor' }, d: 'Originating sponsor of a flow-through.' },
    { name: 'Funding Source', src: { Awards: 'Funding Source', Submissions: 'Funding Source', Expenditures: 'Funding Source' }, d: 'Federal, state, private and so on.' },
    { name: 'PI', src: { Awards: 'PI', Submissions: 'PI', Expenditures: 'PI' }, d: 'Principal investigator (for spending, from the award\'s latest increment).' },
    { name: 'Co-PIs', src: { Awards: 'Co-PIs', Submissions: 'Co-PIs' }, d: 'Co-principal investigators, separated by "; " (for spending, from the award\'s latest increment). Every amount is the whole project\'s, not one person\'s share.' },
    { name: 'Program Type', src: { Awards: 'Program Type', Submissions: 'Program Type' }, d: 'As exported.' },
    { name: 'Research Group', src: { Awards: 'Research Group', Submissions: 'Research Group', Expenditures: 'Research Group' }, d: 'Research (basic + applied + development), or the program type.' },
    { name: 'Instrument Type', src: { Awards: 'Instrument Type', Submissions: 'Instrument Type' }, d: 'Grant, contract, cooperative agreement and so on.' },
    { name: 'Award Type', src: { Awards: 'Award Type' }, d: 'Increment type: initial, continuation, supplement, no-cost extension and so on.' },
    { name: 'Submission Type', src: { Submissions: 'Submission Type' }, d: 'New, resubmission, renewal and so on.' },
    { name: 'Status', src: { Awards: 'Status', Submissions: 'Status' }, d: 'Current status, from Status History.' },
    { name: 'Sub-status', src: { Awards: 'Sub-status', Submissions: 'Sub-status' }, d: 'Current sub-status, when the system has them.' },
    { name: 'Is NCE', src: { Awards: 'Is NCE' }, d: 'Yes for no-cost extensions.' },
    { name: 'Is Counted', src: { Awards: 'Is Counted', Submissions: 'Is Counted' }, d: 'Yes, No, Separately (pre-proposals) or Not defined (missing from the Statuses document, so not counted). The Statuses document decides.' },
    { name: 'Include Dollars', src: { Awards: 'Include Dollars', Submissions: 'Include Dollars' }, d: 'Yes when the amount is part of award dollars or the amount requested.' },
    { name: 'Outcome', src: { Submissions: 'Outcome' }, d: 'Won, Not won, Undecided or Leave out (such as withdrawn).' },
    { name: 'Decided', src: { Submissions: 'Decided' }, d: 'Yes once a submission is won or not won. The success rate uses only these.' },
    { name: 'Is Original', src: { Submissions: 'Is Original' }, d: 'Yes for counted submissions that are not supplements.' },
    { name: 'Is New', src: { Awards: 'Is New' }, d: 'Yes for the first increment of a new award.' },
    { name: 'Was Awarded', src: { Submissions: 'Was Awarded' }, d: 'Yes when the proposal has an award in Awards. For the success rate use Outcome.' },
    { name: 'Days to Award', src: { Submissions: 'Days to Award' }, d: 'Days from submission to the first award date.' },
    { name: 'Cost Category', src: { Expenditures: 'Cost Category' }, d: 'Expenditure category.' },
    { name: 'Cost Group', src: { Expenditures: 'Cost Group' }, d: 'Direct or Indirect (F&A).' },
    { name: 'Is Cost Share', src: { Expenditures: 'Is Cost Share' }, d: 'Yes for institutional cost share, from the Cost Share file or from cost share projects. Every spending measure leaves it out except cost share spent.' },
    { name: 'Amount', src: { Awards: 'Amount', Submissions: 'Amount', Expenditures: 'Amount' }, d: 'Dollars: awarded, requested, or spent.' },
    { name: 'Count', d: 'Awards and submissions: 1, or 0 for a row that counts leave out. Expenditures: 0. A shortcut; the measures count rows.' }
  ];
  var NAMES = COLUMNS.map(function (c) { return c.name; });
  var TABS = ['Awards', 'Submissions', 'Expenditures'];
  // Working columns that say nothing to a reader, and "Department" as exported (its code and name are there).
  var LEFT_OUT = { 'Department': 1, 'Status Rule': 1, 'Type Rule': 1, 'Outcome Rule': 1, 'Status Matched By': 1, 'Project Key': 1 };
  var MAX_CELLS = 7000000; // a Google Sheet holds 10 million

  /** DATA columns for this Data Hub: the standard ones, then every other field of the three tabs, added ones included. */
  function columnsFor(config, withoutExtraSpending) {
    var used = { Awards: {}, Submissions: {}, Expenditures: {} }, extra = [], at = {};
    COLUMNS.forEach(function (c) { Object.keys(c.src || {}).forEach(function (t) { used[t][c.src[t]] = true; }); });
    TABS.forEach(function (t) {
      if (t === 'Expenditures' && withoutExtraSpending) return;
      var ds = config && config.datasets && config.datasets[DS_ID[t]];
      (ds ? ds.fields : []).forEach(function (fd) {
        if (used[t][fd.name] || LEFT_OUT[fd.name] || NAMES.indexOf(fd.name) >= 0) return;
        var c = at[fd.name];
        if (!c) { c = at[fd.name] = { name: fd.name, src: {}, type: fd.type, d: U.text(fd.description) }; extra.push(c); }
        c.src[t] = fd.name;
      });
    });
    return COLUMNS.concat(extra);
  }

  /** The Data Hub's other tabs, copied as they are. year: the column that says which fiscal year a row belongs to. */
  var TABS_TOO = [
    { tab: 'Award Summary', d: 'One row per award, with its position when the copy was made: dates, Active, days left, budget, spent, balance, pace, financial status, PI and co-PIs. It holds every award loaded, including those from before the first fiscal year.' },
    { tab: 'Projects', d: 'One row per project in the financial system, with the award it belongs to.' },
    { tab: 'Status History', d: 'Every status of every proposal and award, with its date.' },
    { tab: 'Status Tracking', d: 'Records in a timed workflow now: where each one is, for how many days, and whether it is over its target.' },
    { tab: 'Finished Times', d: 'How long finished workflows and steps took. Level = Whole workflow or Step.' },
    { tab: 'Data Quality', d: 'What the Data Hub found to fix: one row per item, with the kind of problem under Issue.' },
    { tab: 'Year-End Snapshots', d: 'Figures as they stood when a year end was saved.' },
    { tab: 'ID List', d: 'Which proposal each award number belongs to.' },
    { tab: 'Org Map', d: 'Departments and the college each belongs to today.' },
    { tab: 'Fund List', d: 'Fund codes, and which are cost share.' },
    { tab: 'Statuses', d: 'What each status means and whether it counts, from the Statuses document.' },
    { tab: 'Types', d: 'What each award and submission type counts as, from the Statuses document.' },
    { tab: 'Workflows', d: 'The steps that are timed, their teams and targets, from the Statuses document.' }
  ];
  /** Every other tab the copy can hold, with the datasets this institution added. */
  function otherTabs() {
    return TABS_TOO.concat(Engine.model.DATASETS.filter(function (d) { return d.custom; }).map(function (d) { return { tab: d.tab, d: 'A dataset this institution added.' }; }));
  }
  // Columns of the technical tabs that are worked out from a field someone may have hidden: [dataset, field].
  var MADE_FROM = { 'Budget': ['Awards', 'Amount'], 'Unspent': ['Awards', 'Amount'], 'Overspent': ['Awards', 'Amount'], 'Pct Spent': ['Awards', 'Amount'], 'Pace': ['Awards', 'Amount'],
    'Spent': ['Expenditures', 'Amount'], 'Cost Share Spent': ['Expenditures', 'Amount'], 'First Start': ['Awards', 'Start Date'], 'Latest End': ['Awards', 'End Date'],
    'Active': ['Awards', 'End Date'], 'Days Left': ['Awards', 'End Date'], 'Ended FY': ['Awards', 'End Date'], 'Pct Time': ['Awards', 'End Date'], 'Latest Award Date': ['Awards', 'Award Date'] };

  /** True when a column of another tab must stay blank: hidden on its own tab, or hidden anywhere on the three main tabs. */
  function hiddenOn(tab, name, config, hid) {
    var ds = config && config.datasets && Engine.model.dataset(tab), own = ds && config.datasets[ds.id];
    if (own && own.fields.some(function (f) { return f.name === name && /^n/i.test(U.text(f.assistant)); })) return true;
    var n = name === 'College Name' ? 'College Code' : name === 'Department Name' ? 'Department Code' : name;
    if (tab === 'Org Map' ) return false;
    if (TABS.some(function (t) { return hid[t][n]; })) return true;
    var m = MADE_FROM[name];
    if (!m) return false;
    return !!hid[m[0]][m[1]] || (/^(Unspent|Overspent|Pct Spent|Pace)$/.test(name) && !!hid.Expenditures.Amount);
  }

  /**
   * One of the other tabs, ready to write: [header, ...rows], or null when the Data Hub has nothing on it.
   * input: { values: [header, ...rows], config, awards: [header, ...rows], orgMap: [header, ...rows] } (the last two for Award Summary).
   */
  function otherTab(tab, input) {
    var v = input.values || [], hid = hiddenFields(input.config);
    if (tab === 'Data Quality') v = issues(v, function (n) { return hiddenOn(tab, n, input.config, hid); });
    v = v.filter(function (r, i) { return i === 0 || r.some(function (x) { return x !== '' && x !== null && x !== undefined; }); });
    if (v.length < 2) return null;
    if (tab === 'Award Summary') v = describeAwards(v, input);
    var head = v[0].map(String), blank = head.map(function (n) { return hiddenOn(tab, n, input.config, hid); });
    if (!blank.some(Boolean)) return [head].concat(v.slice(1));
    return [head].concat(v.slice(1).map(function (r) { return r.map(function (x, i) { return blank[i] ? '' : x; }); }));
  }

  /** Award Summary with the names, co-PIs and status that sit on other tabs. */
  function describeAwards(v, input) {
    var s = idx(v[0]), aw = input.awards || [], a = aw.length ? idx(aw[0]) : null, names = orgNames(input.orgMap);
    var from = function (r, f) { var row = a && a(f) >= 0 ? aw[Number(r[s('Latest Increment Row')]) - 1] : null; return row ? row[a(f)] : ''; };
    var days = ['First Start', 'Latest End', 'Latest Award Date'].map(s).filter(function (i) { return i >= 0; });
    return [v[0].concat(['College Name', 'Department Name', 'Co-PIs', 'Status'])].concat(v.slice(1).map(function (r) {
      r = r.slice();
      days.forEach(function (i) { if (typeof r[i] === 'number' && r[i] > 0) r[i] = new Date(1899, 11, 30 + Math.floor(r[i])); }); // a formula's date can come as a number
      return r.concat([names.college[U.text(r[s('College Code')])] || '', names.dept[U.text(r[s('Department Code')])] || '', from(r, 'Co-PIs'), from(r, 'Status')]);
    }));
  }

  /** Data Quality has its lists side by side; here they are one list. */
  function issues(v, hidden) {
    var out = [['Issue', 'Item', 'Details']];
    if (v.length < 3) return out;
    for (var c = 0; c < v[0].length; c++) {
      var title = U.text(v[0][c]).replace(/ \((\d+|none)\)$/, '');
      if (!title) continue;
      var w = 1;
      while (c + w < v[1].length && U.text(v[1][c + w]) && !U.text(v[0][c + w])) w++;
      for (var r = 2; r < v.length; r++) {
        if (U.text(v[r][c]) === '' && (w < 2 || U.text(v[r][c + 1]) === '')) continue;
        var parts = [];
        for (var k = 0; k < w; k++) if (!hidden(U.text(v[1][c + k]))) parts.push(U.text(v[1][c + k]) + ': ' + U.text(v[r][c + k]));
        out.push([title, hidden(U.text(v[1][c])) ? '' : U.text(v[r][c]), parts.join('; ')]);
      }
    }
    return out;
  }

  function orgNames(om) {
    var college = {}, dept = {};
    if (om && om.length) {
      var o = idx(om[0]);
      om.slice(1).forEach(function (r) {
        if (o('College Code') >= 0) college[U.text(r[o('College Code')])] = U.text(r[o('College Name')]);
        if (o('Department Code') >= 0) dept[U.text(r[o('Department Code')])] = U.text(r[o('Department Name')]);
      });
    }
    return { college: college, dept: dept };
  }
  var DS_ID = { Awards: 'awards', Submissions: 'submissions', Expenditures: 'expenditures' };

  /** Fields marked "Assistant sees = No": { Awards: { PI: true }, ... }. */
  function hiddenFields(config) {
    var out = {};
    TABS.forEach(function (t) {
      out[t] = {};
      var ds = config && config.datasets && config.datasets[DS_ID[t]];
      (ds ? ds.fields : []).forEach(function (fd) { if (/^n/i.test(U.text(fd.assistant))) out[t][fd.name] = true; });
    });
    return out;
  }

  /** Which DATA columns are blank on which dataset because a field is hidden; columns hidden everywhere. */
  function visibility(config, cols) {
    var hid = hiddenFields(config), byCol = {};
    cols.forEach(function (c) {
      var src = c.via ? (cols.filter(function (x) { return x.name === c.via; })[0].src) : c.src;
      byCol[c.name] = {};
      if (!src) return;
      Object.keys(src).forEach(function (t) { if (hid[t][src[t]]) byCol[c.name][t] = true; });
    });
    return { hidden: hid, byCol: byCol };
  }

  function idx(header) {
    var h = header.map(String);
    return function (f) { return h.indexOf(f); };
  }

  /**
   * Build the copy.
   * input: { tabs: { Awards|Submissions|Expenditures: [header, ...rows] }, orgMap: [header, ...rows], config, measures,
   *          settings, notes: [[topic, note]], checks: [header, ...rows], monthly: [header, ...rows], madeAt: Date, version }
   *          others: [{ tab, rows, columns: [names] }] for the other tabs already written to the copy }
   * Returns { data: [header, ...rows], guide: [[...]], columns, counts: { Awards, Submissions, Expenditures, expenditureSource } }.
   */
  function build(input) {
    var res = build_(input, columnsFor(input.config));
    // An added spending column with a different value on every row would undo the summary: leave such columns out.
    if (res.data.length * res.data[0].length > MAX_CELLS) res = build_(input, columnsFor(input.config, true));
    return res;
  }

  function build_(input, COLUMNS) {
    var NAMES = COLUMNS.map(function (c) { return c.name; });
    var vis = visibility(input.config, COLUMNS);
    var org = orgNames(input.orgMap), college = org.college, dept = org.dept;
    // Spending gets its co-PIs from the award's latest increment, as it does its PI.
    var coPis = {};
    (function (aw) {
      if (aw.length < 2) return;
      var a = idx(aw[0]), ik = a('Proposal Key'), ic = a('Co-PIs'), id = a('Award Date');
      if (ik < 0 || ic < 0 || vis.byCol['Co-PIs'].Awards) return;
      aw.slice(1).forEach(function (r) {
        var k = U.text(r[ik]), d = U.date(r[id]), t = d ? d.getTime() : 0;
        if (k && (!coPis[k] || t >= coPis[k].t)) coPis[k] = { t: t, v: U.text(r[ic]) };
      });
    })((input.tabs && input.tabs.Awards) || []);
    var rows = [], counts = { expenditureSource: 0 };
    TABS.forEach(function (t) {
      var v = (input.tabs && input.tabs[t]) || [];
      counts[t] = 0;
      if (v.length < 2) return;
      // Cost share kept in its own file joins the expenditure rows here, marked "Is Cost Share = Yes".
      var cs = t === 'Expenditures' ? (input.tabs && input.tabs['Cost Share']) || [] : [];
      if (cs.length > 1) {
        var ch = cs[0].map(String), eh = v[0].map(String);
        v = v.concat(cs.slice(1).filter(function (r) { return r.some(function (x) { return x !== ''; }); }).map(function (r) {
          return eh.map(function (h) { if (h === 'Is Cost Share') return 'Yes'; var i = ch.indexOf(h); return i < 0 ? '' : r[i]; });
        }));
      }
      var c = idx(v[0]);
      var get = function (r, col) {
        if (col.name === 'College Name' || col.name === 'Department Name') {
          if (vis.byCol[col.name][t]) return '';
          var code = U.text(get(r, COLUMNS[NAMES.indexOf(col.via)]));
          return (col.name === 'College Name' ? college : dept)[code] || '';
        }
        if (col.name === 'Co-PIs' && t === 'Expenditures') return (coPis[U.text(r[c('Proposal Key')])] || { v: '' }).v;
        if (!col.src || !col.src[t] || vis.byCol[col.name][t]) return '';
        var i = c(col.src[t]);
        return i < 0 ? '' : r[i];
      };
      // Award history from before the first fiscal year completes budgets in the Data Hub; it is not part of the copy.
      var fyc = c('Fiscal Year'), first = Number((input.settings || {}).firstFiscalYear) || 0;
      var blank = function (r) {
        return r.every(function (x) { return x === '' || x === null || x === undefined; }) || (fyc >= 0 && Number(r[fyc]) > 1900 && Number(r[fyc]) < first);
      };
      if (t === 'Awards' || t === 'Submissions') {
        var nce = c('Is NCE'), cnt = c('Is Counted');
        v.slice(1).forEach(function (r, k) {
          if (blank(r)) return;
          rows.push(COLUMNS.map(function (col) {
            if (col.name === 'Dataset') return t;
            if (col.name === 'Data Hub row') return k + 2;
            if (col.name === 'Data Hub rows') return 1;
            if (col.name === 'Count') return (cnt >= 0 ? U.text(r[cnt]) !== 'Yes' : t === 'Awards' && nce >= 0 && U.text(r[nce]) === 'Yes') ? 0 : 1;
            return get(r, col);
          }));
          counts[t]++;
        });
        return;
      }
      // Expenditures: one row per award × department × month × cost category × cost share (and the award's details).
      var groups = {}, order = [], amt = c('Amount');
      v.slice(1).forEach(function (r) {
        if (blank(r)) return;
        counts.expenditureSource++;
        var vals = COLUMNS.map(function (col) {
          if (col.name === 'Dataset') return t;
          if (col.name === 'Data Hub row' || col.name === 'Data Hub rows' || col.name === 'Amount') return '';
          if (col.name === 'Count') return 0;
          if (col.name === 'Date') { var d = U.date(get(r, col)); return d ? U.iso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), 1))) : ''; }
          return get(r, col);
        });
        var key = vals.map(function (x) { return x instanceof Date ? U.iso(x) : String(x); }).join('\u0001');
        var g = groups[key];
        if (!g) { g = groups[key] = { vals: vals, amount: 0, n: 0 }; order.push(key); }
        g.amount += U.num(amt >= 0 ? r[amt] : 0) || 0;
        g.n++;
      });
      var ia = NAMES.indexOf('Amount'), irs = NAMES.indexOf('Data Hub rows'), idt = NAMES.indexOf('Date');
      order.forEach(function (k) {
        var g = groups[k], row = g.vals.slice();
        row[ia] = Math.round(g.amount * 100) / 100;
        row[irs] = g.n;
        if (row[idt]) row[idt] = U.date(row[idt]);
        rows.push(row);
        counts[t]++;
      });
    });
    return { data: [NAMES.slice()].concat(rows), guide: guide(input, vis, counts, COLUMNS), columns: COLUMNS, counts: counts };
  }

  /** How a measure is worked out on DATA, in words, or '' when it is not in the copy. */
  function recipe(m, measures, others) {
    var main = TABS.indexOf(m.dataset) >= 0;
    if (!main && (others || []).indexOf(m.dataset) < 0) return '';
    var conds = (main ? ['Dataset = ' + m.dataset] : []).concat(Engine.measures.parseFilters(m.filters).map(function (f) { return f.field + ' ' + f.op + ' ' + f.value; }));
    var where = (main ? '' : ' on the ' + m.dataset + ' tab') + (conds.length ? ' where ' + conds.join(' and ') : '');
    var year = main ? ' (by Fiscal Year and Fiscal Month)' : m.yearField ? ' (by ' + m.yearField + ')' : ' (as it stood when the copy was made)';
    switch (U.text(m.agg).toLowerCase()) {
      case 'sum': return 'Sum of ' + (m.value || 'Amount') + where + year;
      case 'count': return 'Count of rows' + where + year;
      case 'average': return 'Average of ' + m.value + where + year;
      case 'median': return 'Median of ' + m.value + where + year + ', one value per row';
      case 'ratio':
        var num = Engine.measures.NUMERATOR[m.id] || U.text(m.value).replace(/^=/, '');
        return (num ? num : 'this measure\'s numerator') + ' divided by ' + m.second + ', each worked out as above';
      default: return '';
    }
  }

  function section(title, header, rows) {
    return [['[section] ' + title], header].concat(rows, [['']]);
  }

  function guide(input, vis, counts, COLUMNS) {
    var s = input.settings || {}, out = [], others = input.others || [], names = others.map(function (o) { return o.tab; });
    var made = input.madeAt || new Date();
    var through = {};
    TABS.forEach(function (t) {
      var v = (input.tabs && input.tabs[t]) || [], c = v.length ? idx(v[0]) : null;
      var f = { Awards: 'Award Date', Submissions: 'Submission Date', Expenditures: 'Period' }[t];
      var best = null;
      if (c && c(f) >= 0) v.slice(1).forEach(function (r) { var d = U.date(r[c(f)]); if (d && (!best || d > best)) best = d; });
      through[t] = best ? U.iso(best) : '';
    });
    out = out.concat(section('About', ['Item', 'Value'], [
      ['What this is', 'A values-only copy of the Research Administration Data Hub for the Data Hub Assistant. It is rewritten each morning; do not edit it.'],
      ['Institution', U.text(s.institutionName)],
      ['Office', U.text(s.officeName)],
      ['Contact', U.text(s.contact)],
      ['Dashboard', U.text(s.dashboardUrl)],
      ['Made', U.iso(made) + ' ' + ('0' + made.getHours()).slice(-2) + ':' + ('0' + made.getMinutes()).slice(-2)],
      ['Copy format', 'AI copy version ' + VERSION + '; Data Hub ' + (input.version || Engine.VERSION)],
      ['Fiscal year', 'Starts in month ' + (s.fyStartMonth || 7) + ' and is named by the calendar year it ends in. Fiscal Month 1 is its first month.'],
      ['Awards through', through.Awards],
      ['Submissions through', through.Submissions],
      ['Expenditures through', through.Expenditures],
      ['DATA rows: Awards', counts.Awards],
      ['DATA rows: Submissions', counts.Submissions],
      ['DATA rows: Expenditures', counts.Expenditures + ' (summarizing ' + counts.expenditureSource + ' Data Hub rows)'],
      ['How to answer', 'Work numbers out with SUMIFS / COUNTIFS on the columns named under Measures. Awards, Submissions and Expenditures are on DATA: always filter on Dataset. Every other dataset is on its own tab, listed under Tabs. Year to date means Fiscal Month 1 through the latest month with data in the current fiscal year, compared with the same months of earlier years. Reconcile totals with Monthly Summary below.']
    ]));
    out = out.concat(section('Columns', ['Column', 'Description', 'In this copy'], COLUMNS.map(function (c) {
      var hid = Object.keys(vis.byCol[c.name]);
      return [c.name, c.d, hid.length ? 'Left blank for ' + hid.join(', ') + ' (Assistant sees = No)' : 'Yes'];
    })));
    var what = {};
    otherTabs().forEach(function (o) { what[o.tab] = o.d; });
    out = out.concat(section('Tabs', ['Tab', 'What it holds', 'Rows', 'Columns'], [['DATA', 'Awards, submissions and expenditures, one table.', counts.Awards + counts.Submissions + counts.Expenditures, 'See Columns']]
      .concat(others.map(function (o) { return [o.tab, what[o.tab] || '', o.rows, o.columns.join('; ')]; }))));
    var ms = input.measures || {};
    out = out.concat(section('Measures', ['Measure ID', 'Name', 'Description', 'Format', 'Dataset', 'Aggregation', 'Value column', 'Filters', 'Second measure', 'In this copy', 'How to work it out', 'Year column'],
      Object.keys(ms).filter(function (id) { return ms[id].on !== false; }).map(function (id) {
        var m = ms[id], how = recipe(m, ms, names);
        if (m.dataset === 'Cost Share') return [id, m.name, m.description, m.format, m.dataset, m.agg, U.text(m.value), m.filters, '', 'No: included in exp_costshare', '', ''];
        return [id, m.name, m.description, m.format, m.dataset, m.agg, U.text(m.value).replace(/^=/, ''), m.filters, /^ratio$/i.test(m.agg) ? m.second : '',
          how ? 'Yes' : 'No: see the dashboard (' + m.dataset + ')', how, U.text(m.yearField)];
      })));
    out = out.concat(section('Notes', ['Topic', 'Note'], (input.notes || []).filter(function (n) { return n[0]; }).map(function (n) { return [U.text(n[0]), U.text(n[1])]; })));
    var ch = input.checks || [];
    out = out.concat(section('Checks', ch.length ? ch[0].map(String) : ['Check'], ch.slice(1).filter(function (r) { return r[0]; })));
    var mo = withCostShare(input.monthly || []);
    out = out.concat(section('Monthly Summary', mo.length ? mo[0].map(String) : ['Dataset'], mo.slice(1).filter(function (r) { return r[0]; })));
    var hiddenList = [];
    Object.keys(vis.hidden).forEach(function (t) { Object.keys(vis.hidden[t]).forEach(function (f) { hiddenList.push([t, f]); }); });
    if (input.config) Object.keys(input.config.datasets || {}).forEach(function (id) {
      var ds = input.config.datasets[id];
      if (TABS.indexOf(ds.tab) < 0) ds.fields.forEach(function (f) { if (/^n/i.test(U.text(f.assistant))) hiddenList.push([ds.tab, f.name]); });
    });
    out = out.concat(section('Hidden fields', ['Dataset', 'Field'], hiddenList));
    var w = out.reduce(function (n, r) { return Math.max(n, r.length); }, 1);
    return out.map(function (r) { var x = r.slice(); while (x.length < w) x.push(''); return x; });
  }

  /** Monthly Summary with the Cost Share file's rows added to the Expenditures rows, as DATA has them. */
  function withCostShare(mo) {
    if (mo.length < 2) return mo;
    var c = idx(mo[0]), cs = {}, k = function (r) { return r[c('Fiscal Year')] + '|' + r[c('Fiscal Month')]; };
    mo.slice(1).forEach(function (r) { if (r[0] === 'Cost Share') cs[k(r)] = r; });
    return [mo[0]].concat(mo.slice(1).filter(function (r) { return r[0] !== 'Cost Share'; }).map(function (r) {
      var x = r[0] === 'Expenditures' && cs[k(r)];
      if (!x) return r;
      var o = r.slice();
      ['Rows', 'Amount', 'Cost Share'].forEach(function (n) { o[c(n)] = Math.round(((Number(r[c(n)]) || 0) + (Number(x[c(n)]) || 0)) * 100) / 100; });
      return o;
    }));
  }

  /** Read GUIDE back into sections: { About: [[...]], Measures: [header, ...rows], ... }. */
  function readGuide(rows) {
    var out = {}, cur = null;
    rows.forEach(function (r) {
      var a = U.text(r[0]);
      if (a.indexOf('[section] ') === 0) { cur = a.slice(10); out[cur] = []; return; }
      if (!cur) return;
      if (r.every(function (x) { return x === '' || x === null; })) return;
      out[cur].push(r);
    });
    return out;
  }

  return { VERSION: VERSION, COLUMNS: COLUMNS, NAMES: NAMES, otherTabs: otherTabs, otherTab: otherTab, build: build, recipe: recipe, hiddenFields: hiddenFields, readGuide: readGuide };
})();
