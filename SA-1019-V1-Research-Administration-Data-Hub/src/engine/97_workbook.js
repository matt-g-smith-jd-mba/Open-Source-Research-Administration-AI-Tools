/**
 * Workbook plan: everything the platform layer writes, worked out without touching a spreadsheet.
 *
 * Engine.workbook.plan(...) returns { sheets: [...], names: {...}, dataThrough } where each sheet is
 *   { name, rows: [[value | '=formula']], hidden, textCols: [1-based], dateCols: [...], moneyCols, pctCols, freeze }
 * Google (SheetIO.gs) and the Excel edition both write this plan; the tests write it with openpyxl and
 * recalculate it in LibreOffice.
 */
Engine.workbook = (function () {
  var U = Engine.util, M = Engine.model;

  var HIDDEN = ['Award Summary', 'Monthly Summary', 'Data Quality', 'Log', 'Status Tracking', 'Finished Times'];
  var LIST_COL = 6; // Settings lists start in column F

  /** Settings tab rows plus named ranges. platform: google | excel | values. */
  function settingsSheet(settings, platform, today) {
    var rows = [['Setting', 'Value', 'What it does', 'Section']];
    var names = {};
    var lists = [];
    Engine.settings.DEFS.forEach(function (d) {
      var v = settings[d.id];
      var shown = d.type === 'yesno' ? (v ? 'Yes' : 'No') : d.type === 'list' ? (v || []).join(', ') : d.type === 'asof' ? (v || 'Today') :
        d.type === 'firstyear' && settings.firstFiscalYearAuto ? 'Auto' : v;
      rows.push([d.name, shown, d.help, d.group]);
      var r = rows.length;
      if (d.type === 'list') lists.push({ id: d.id, row: r, items: v || [] });
      else names[Engine.formulas.settingName(d.id)] = 'Settings!$B$' + r;
    });
    var asOf = names.CFG_asOf.replace('Settings!', '');
    rows.push(['Today (used by formulas)', platform === 'values' && today ? today : '=IF(ISNUMBER(' + asOf + '),' + asOf + ',TODAY())', 'Active awards, ending soon and spending pace use this date.', 'Internal']);
    names.CFG_today = 'Settings!$B$' + rows.length;
    // Lists: one column each from F, items in rows 2–41.
    var width = LIST_COL - 1 + lists.length;
    rows.forEach(function (r) { while (r.length < width) r.push(''); });
    for (var k = rows.length; k < 41; k++) { var e = []; while (e.length < width) e.push(''); rows.push(e); }
    lists.forEach(function (l, j) {
      var c = LIST_COL + j, letter = U.colLetter(c);
      rows[0][c - 1] = 'List: ' + l.id;
      if (platform === 'google') rows[1][c - 1] = '=IFERROR(ARRAYFORMULA(TRIM(TRANSPOSE(SPLIT($B$' + l.row + ',",;")))),"")';
      else if (platform === 'excel') rows[1][c - 1] = '=IFERROR(TRIM(TEXTSPLIT($B$' + l.row + ',,{",",";"})),"")';
      else l.items.forEach(function (it, i) { rows[1 + i][c - 1] = it; });
      names[Engine.formulas.settingName(l.id)] = 'Settings!$' + letter + '$2:$' + letter + '$41';
    });
    return { name: 'Settings', rows: rows, names: names, freeze: 1 };
  }

  /**
   * prepared: { datasetId: Engine.load.prepare(...) result } for each loaded dataset.
   * opts: { platform, today (Date, for platform 'values'), measuresRows, workflowsRows, dash: [blocks] , years }
   */
  function plan(prepared, config, settings, opts) {
    opts = opts || {};
    var platform = opts.platform || 'google';
    var sheets = [], names = {};
    var st = settingsSheet(settings, platform, opts.today);
    sheets.push(st);
    Object.keys(st.names).forEach(function (k) { names[k] = st.names[k]; });

    // Data tabs (header from the dictionary even when not loaded, so formulas always resolve).
    var tabs = {};
    M.DATASETS.forEach(function (ds) { tabs[ds.tab] = Engine.dictionary.headers(config, ds.id); });
    tabs['Award Summary'] = Engine.summaries.AWARD_HEADERS;
    tabs['Monthly Summary'] = Engine.summaries.MONTHLY_HEADERS;
    tabs['Data Quality'] = ['Unmapped status', 'Records'];
    tabs['Finished Times'] = Engine.workflows.FINISHED_HEADERS;
    var L = Engine.formulas.layout(tabs);

    M.DATASETS.forEach(function (ds) {
      if (opts.skipData) return;
      var p = prepared[ds.id];
      var header = tabs[ds.tab];
      var rows = [header.slice()];
      if (p) {
        p.rows.forEach(function (r, i) {
          var row = r.slice();
          Engine.load.calcFormulas(ds.id, config, L, i + 2).forEach(function (cf) { row[cf.col - 1] = cf.formula; });
          rows.push(row);
        });
      }
      var fields = config.datasets[ds.id].fields;
      sheets.push({ name: ds.tab, rows: rows, hidden: false, freeze: 1,
        textCols: idx(fields, function (f) { return f.type === 'text' && !f.calc; }),
        dateCols: idx(fields, function (f) { return f.type === 'date'; }),
        moneyCols: idx(fields, function (f) { return f.name === 'Amount'; }) });
    });

    // Award Summary.
    var aw = prepared.awards || { header: tabs.Awards, rows: [] };
    var asRows = Engine.summaries.awardRows(aw.header, aw.rows, settings, L);
    sheets.push({ name: 'Award Summary', rows: asRows, hidden: true, freeze: 1,
      textCols: [1], dateCols: [12, 13, 14], moneyCols: [16, 17, 18, 28, 29], pctCols: [23, 24] });

    // Monthly Summary over the loaded fiscal years.
    var through = opts.dataThrough || null;
    ['awards', 'submissions', 'expenditures', 'costshare'].forEach(function (id) {
      if (!prepared[id] || opts.dataThrough) return;
      var d = Engine.load.latestDate(prepared[id], id);
      if (d && (!through || d > through)) through = d;
    });
    var cur = through ? Engine.fiscal.year(through, settings.fyStartMonth) : settings.firstFiscalYear;
    var years = [];
    for (var y = settings.firstFiscalYear; y <= cur; y++) years.push(y);
    sheets.push({ name: 'Monthly Summary', rows: Engine.summaries.monthlyRows(years, settings, L), hidden: true, freeze: 1, moneyCols: [6, 7, 8, 9] });

    // Data Quality starts with the unmapped-status column (filled by the platform after loading Status).
    sheets.push({ name: 'Data Quality', rows: [['Statuses not in the Statuses document', ''], ['Unmapped status', 'Records']], hidden: true });

    // Checks.
    var chks = Engine.checks.auto(L, {}, config, settings, opts.snapshots, opts.measures || Engine.measures.defaults(), opts.statusesProblem);
    sheets.push({ name: 'Checks', rows: Engine.checks.rows(chks), freeze: 1 });

    // Dashboard formula tabs.
    (opts.dash || []).forEach(function (pg) {
      var res = Engine.dash.build(pg.blocks, { L: L, measures: opts.measures || Engine.measures.defaults(), years: settings.yearsShown,
        platform: platform, fyStartMonth: settings.fyStartMonth });
      var rows = [];
      var maxRow = 0, maxCol = 0;
      Object.keys(res.cells).forEach(function (r) { maxRow = Math.max(maxRow, +r); maxCol = Math.max(maxCol, res.cells[r].length); });
      for (var r = 1; r <= maxRow; r++) {
        var row = (res.cells[r] || []).slice();
        while (row.length < maxCol) row.push('');
        rows.push(row);
      }
      var ch = Engine.dash.choices(pg.state || {}, settings.yearsShown, opts.currentFy || cur);
      Object.keys(ch).forEach(function (r) { rows[r - 1][1] = ch[r]; });
      sheets.push({ name: 'DASH_' + pg.id, rows: rows, hidden: true, index: res.index });
    });

    return { sheets: sheets, names: names, dataThrough: through, currentFy: cur, layout: tabs };
  }

  function idx(fields, pred) {
    var out = [];
    fields.forEach(function (f, i) { if (pred(f)) out.push(i + 1); });
    return out;
  }

  return { HIDDEN: HIDDEN, plan: plan, settingsSheet: settingsSheet };
})();
