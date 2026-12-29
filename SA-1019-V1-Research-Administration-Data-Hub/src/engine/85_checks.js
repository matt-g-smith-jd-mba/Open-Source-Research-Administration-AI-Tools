/**
 * Checks (visible Checks tab) and Data Quality (hidden tab).
 *
 * Checks are formulas, so anyone can see how each result is worked out. Status words:
 *   PASS (as expected) · REVIEW (look at it; numbers may be affected) · FAIL (fix before trusting the pages) · INFO.
 * Data Quality lists the rows behind the checks so they can be fixed in the source system.
 */
Engine.checks = (function () {
  var U = Engine.util, X = Engine.formulas;

  var HEADERS = ['Check ID', 'Check', 'Result', 'Expected', 'Status', 'How to fix'];

  /**
   * Automatic checks for the loaded tabs.
   * L: formula layout; loaded: { datasetId: rowsLoaded }; config: parsed dictionary.
   * Each check: { id, name, formula, expected, kind: zero | positive | info, level: FAIL | REVIEW, fix }.
   */
  function auto(L, loaded, config) {
    var out = [];
    var main = { awards: 'Proposal ID', submissions: 'Proposal ID', expenditures: 'Project Number', projects: 'Project Number',
      orgmap: 'Department Code', funds: 'Fund Code', status: 'Record ID' };
    Engine.model.DATASETS.forEach(function (ds) {
      if (!L.has(ds.tab, main[ds.id])) return;
      var first = L.range(ds.tab, main[ds.id]);
      var isOptional = ds.optional;
      out.push({ id: 'AUTO-' + ds.tab + '-rows', name: ds.tab + ': rows loaded', formula: '=MAX(0,COUNTA(' + first + ')-1)',
        expected: isOptional ? 'Any (optional dataset)' : 'More than 0', kind: isOptional ? 'info' : 'positive', level: 'FAIL',
        fix: 'Load the ' + ds.tab + ' export from Set up › Load, or check its folder and file name on Settings.' });
      var calc = config.datasets[ds.id].fields.filter(function (x) { return x.calc; });
      if (calc.length) {
        var counts = calc.map(function (x) { return 'COUNTA(' + L.range(ds.tab, x.name) + ')'; });
        out.push({ id: 'AUTO-' + ds.tab + '-formulas', name: ds.tab + ': every row has its calculated columns',
          formula: '=MAX(0,COUNTA(' + first + ')-MIN(' + counts.join(',') + '))', expected: '0', kind: 'zero', level: 'FAIL',
          fix: 'Reload this export (Data Hub › Reload one export). A load that stops part way leaves rows without formulas.' });
      }
      if (L.has(ds.tab, 'Department Code')) {
        out.push({ id: 'AUTO-' + ds.tab + '-dept', name: ds.tab + ': departments not in the Org Map',
          formula: '=COUNTIF(' + L.range(ds.tab, 'Department Code') + ',"NOT FOUND")', expected: '0', kind: 'zero', level: 'REVIEW',
          fix: 'Add the missing departments to the Org Map (Data Quality lists them), then refresh.' });
      }
    });
    if (L.has('Expenditures', 'Proposal Key')) {
      out.push({ id: 'AUTO-Expenditures-award', name: 'Expenditures: spending on projects not linked to an award ($)',
        formula: '=SUMIFS(' + L.range('Expenditures', 'Amount') + ',' + L.range('Expenditures', 'Proposal Key') + ',"NOT FOUND")', expected: '0', kind: 'zero', level: 'REVIEW',
        fix: 'Data Quality lists the projects. Add them to the Projects export, or give their award a Proposal ID.' });
      out.push({ id: 'AUTO-Expenditures-costshare', name: 'Expenditures: rows whose project is not in Projects',
        formula: '=COUNTIF(' + L.range('Expenditures', 'Is Cost Share') + ',"NOT FOUND")', expected: '0', kind: 'zero', level: 'REVIEW',
        fix: 'These rows count as sponsored spending (not cost share) until the project is in the Projects export.' });
    }
    if (L.has('Award Summary', 'Budget') && L.has('Awards', 'Amount')) {
      out.push({ id: 'AUTO-AwardSummary-budget', name: 'Award Summary budgets add up to the Awards tab ($ difference)',
        formula: '=ROUND(SUM(' + L.range('Award Summary', 'Budget') + ')-SUM(' + L.range('Awards', 'Amount') + '),2)', expected: '0', kind: 'zero', level: 'FAIL',
        fix: 'Rebuild the summaries (Data Hub › Refresh now).' });
    }
    ['Awards', 'Submissions', 'Expenditures'].forEach(function (tab) {
      if (!L.has('Monthly Summary', 'Amount') || !L.has(tab, 'Amount')) return;
      out.push({ id: 'AUTO-Monthly-' + tab, name: 'Monthly Summary matches the ' + tab + ' tab ($ difference)',
        formula: '=ROUND(SUMIFS(' + L.range('Monthly Summary', 'Amount') + ',' + L.range('Monthly Summary', 'Dataset') + ',"' + tab + '")-SUMIFS(' +
          L.range(tab, 'Amount') + ',' + L.range(tab, 'Fiscal Year') + ',">="&CFG_firstFiscalYear),2)', expected: '0', kind: 'zero', level: 'FAIL',
        fix: 'Rebuild the summaries (Data Hub › Refresh now). If it persists, rows have dates outside the loaded fiscal years.' });
    });
    if (L.has('Data Quality', 'Unmapped status')) {
      out.push({ id: 'AUTO-Status-unmapped', name: 'Statuses missing from the Workflows table',
        formula: '=MAX(0,COUNTA(' + L.range('Data Quality', 'Unmapped status') + ')-2)', expected: '0', kind: 'zero', level: 'REVIEW',
        fix: 'Add each listed status to the Workflows section of the Data Dictionary, with its area or "Ends the workflow".' });
    }
    return out;
  }

  /** Status formula for a check row at sheet row r (Result in C, Expected in D). */
  function statusFormula(chk, r) {
    var c = 'C' + r;
    if (chk.kind === 'zero') return '=IF(ISERROR(' + c + '),"FAIL",IF(' + c + '=0,"PASS","' + chk.level + '"))';
    if (chk.kind === 'positive') return '=IF(ISERROR(' + c + '),"FAIL",IF(' + c + '>0,"PASS","' + chk.level + '"))';
    return '=IF(ISERROR(' + c + '),"REVIEW","INFO")';
  }

  /** Rows for the Checks tab (header first). custom: rows typed by the institution below the automatic ones. */
  function rows(checks) {
    var out = [HEADERS.slice()];
    checks.forEach(function (chk, i) {
      var r = i + 2;
      out.push([chk.id, chk.name, chk.formula, chk.expected, statusFormula(chk, r), chk.fix]);
    });
    return out;
  }

  /**
   * Data Quality lists, worked out from tab values (header + rows).
   * tabs: { Awards: {header, rows}, Expenditures: ..., Projects: ..., 'Award Summary': ..., Status: ... }
   * unmapped: from Engine.workflows.snapshot.
   * Returns sections: [{ title, headers, rows }].
   */
  function dataQuality(tabs, unmapped) {
    var out = [];
    function col(t, f) { return tabs[t] ? tabs[t].header.indexOf(f) : -1; }
    // Departments not in the Org Map.
    var dept = {};
    ['Awards', 'Submissions', 'Expenditures'].forEach(function (t) {
      var dc = col(t, 'Department Code'), d = col(t, 'Department');
      if (dc < 0 || d < 0) return;
      tabs[t].rows.forEach(function (r) {
        if (r[dc] === 'NOT FOUND') { var k = t + '|' + U.text(r[d]); dept[k] = (dept[k] || 0) + 1; }
      });
    });
    out.push({ title: 'Departments not in the Org Map', headers: ['Tab', 'Department as exported', 'Rows'],
      rows: Object.keys(dept).sort().map(function (k) { var p = k.split('|'); return [p[0], p.slice(1).join('|'), dept[k]]; }) });
    // Projects with spending but no award.
    var proj = {};
    if (tabs.Expenditures) {
      var pk = col('Expenditures', 'Proposal Key'), pn = col('Expenditures', 'Project Number'), am = col('Expenditures', 'Amount');
      tabs.Expenditures.rows.forEach(function (r) {
        if (r[pk] === 'NOT FOUND') { var k = U.text(r[pn]); proj[k] = (proj[k] || 0) + (Number(r[am]) || 0); }
      });
    }
    out.push({ title: 'Projects with spending that are not linked to an award', headers: ['Project Number', 'Amount'],
      rows: Object.keys(proj).sort().map(function (k) { return [k, Math.round(proj[k] * 100) / 100]; }) });
    // Active awards without projects.
    var nop = [];
    if (tabs['Award Summary']) {
      var s = tabs['Award Summary'];
      var fs = s.header.indexOf('Financial Status'), act = s.header.indexOf('Active'), key = s.header.indexOf('Proposal Key'), sp = s.header.indexOf('Sponsor');
      s.rows.forEach(function (r) { if (r[fs] === 'No projects' && r[act] === 'Yes') nop.push([r[key], r[sp]]); });
    }
    out.push({ title: 'Active awards with no projects in the financial system', headers: ['Proposal Key', 'Sponsor'], rows: nop });
    out.push({ title: 'Statuses missing from the Workflows table', headers: ['Unmapped status', 'Records'],
      rows: (unmapped || []).map(function (u) { return [u.status, u.count]; }) });
    return out;
  }

  return { HEADERS: HEADERS, auto: auto, rows: rows, statusFormula: statusFormula, dataQuality: dataQuality };
})();
