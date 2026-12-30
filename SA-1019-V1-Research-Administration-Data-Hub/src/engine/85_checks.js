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
  function auto(L, loaded, config, settings, snaps, measures, statusesProblem) {
    var out = [];
    if (statusesProblem) out.push({ id: 'AUTO-Statuses-document', name: 'The latest Statuses document has mistakes, so the last good version is in use', formula: '=1', expected: '0', kind: 'zero', level: 'REVIEW', fix: statusesProblem });
    var main = { awards: 'Proposal ID', submissions: 'Proposal ID', expenditures: 'Project Number', projects: 'Project Number', orgmap: 'Department Code', funds: 'Fund Code', idlist: 'Award ID',
      statuses: 'System status', types: 'System type', wfsteps: 'System status', history: 'Proposal ID', costshare: 'Project Number' };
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
        fix: 'Data Quality lists the projects. Their award is missing from the Awards export, or its number is missing from the ID List (or Projects).' });
      out.push({ id: 'AUTO-Expenditures-costshare', name: 'Expenditures: rows whose project is not in Projects',
        formula: '=COUNTIF(' + L.range('Expenditures', 'Is Cost Share') + ',"NOT FOUND")', expected: '0', kind: 'zero', level: 'REVIEW',
        fix: 'These rows count as sponsored spending (not cost share) until the project is in the Projects export.' });
    }
    if (L.has('Cost Share', 'Proposal Key')) {
      out.push({ id: 'AUTO-CostShare-award', name: 'Cost Share: spending on projects not linked to an award ($)',
        formula: '=SUMIFS(' + L.range('Cost Share', 'Amount') + ',' + L.range('Cost Share', 'Proposal Key') + ',"NOT FOUND")', expected: '0', kind: 'zero', level: 'REVIEW',
        fix: 'Their award is missing from the Awards export, or its number is missing from the ID List (or Projects).' });
      out.push({ id: 'AUTO-CostShare-twice', name: 'Cost share is in both the Cost Share file and Expenditures (rows in Expenditures)',
        formula: '=IF(COUNTA(' + L.range('Cost Share', 'Project Number') + ')>1,COUNTIF(' + L.range('Expenditures', 'Is Cost Share') + ',"Yes"),0)', expected: '0', kind: 'zero', level: 'REVIEW',
        fix: 'Leave cost share out of the Expenditures export, so it is not counted twice.' });
    }
    [['Submissions', 'proposals'], ['Awards', 'award increments']].forEach(function (x) {
      if (!L.has(x[0], 'Is Counted') || !L.has(x[0], 'Type Rule')) return;
      out.push({ id: 'AUTO-' + x[0] + '-undefined', name: x[0] + ': rows not counted because their status or type is not in the Statuses document',
        formula: '=COUNTIF(' + L.range(x[0], 'Is Counted') + ',"Not defined")', expected: '0', kind: 'zero', level: 'REVIEW',
        fix: 'Data Quality lists them. Add the status or type to your Statuses document; the next load picks it up.' });
      out.push({ id: 'AUTO-' + x[0] + '-nohistory', name: x[0] + ': rows whose record is not in Status History',
        formula: '=COUNTIFS(' + L.range(x[0], 'Proposal ID') + ',"?*",' + L.range(x[0], 'Status') + ',"")', expected: '0', kind: 'zero', level: 'REVIEW',
        fix: 'Data Quality lists them. The Status History export should cover every record in Awards and Submissions.' });
    });
    if (L.has('Award Summary', 'Budget') && L.has('Awards', 'Amount')) {
      out.push({ id: 'AUTO-AwardSummary-budget', name: 'Award Summary budgets add up to the Awards tab ($ difference)',
        formula: '=ROUND(SUM(' + L.range('Award Summary', 'Budget') + ')-SUM(' + L.range('Awards', 'Amount') + '),2)', expected: '0', kind: 'zero', level: 'FAIL',
        fix: 'Rebuild the summaries (Data Hub › Refresh summaries and checks).' });
    }
    ['Awards', 'Submissions', 'Expenditures', 'Cost Share'].forEach(function (tab) {
      if (!L.has('Monthly Summary', 'Amount') || !L.has(tab, 'Amount')) return;
      out.push({ id: 'AUTO-Monthly-' + tab, name: 'Monthly Summary matches the ' + tab + ' tab ($ difference)',
        formula: '=ROUND(SUMIFS(' + L.range('Monthly Summary', 'Amount') + ',' + L.range('Monthly Summary', 'Dataset') + ',"' + tab + '")-SUMIFS(' +
          L.range(tab, 'Amount') + ',' + L.range(tab, 'Fiscal Year') + ',">="&' + (settings ? settings.firstFiscalYear : 'CFG_firstFiscalYear') + '),2)', expected: '0', kind: 'zero', level: 'FAIL',
        fix: 'Rebuild the summaries (Data Hub › Refresh summaries and checks). If it persists, rows have dates outside the loaded fiscal years.' });
    });
    if (L.has('Data Quality', 'Unmapped status')) {
      out.push({ id: 'AUTO-Status-unmapped', name: 'Statuses in Status History that are not in the Statuses document',
        formula: '=MAX(0,COUNTA(' + L.range('Data Quality', 'Unmapped status') + ')-2)', expected: '0', kind: 'zero', level: 'REVIEW',
        fix: 'Data Quality lists them. Add a row for each to your Statuses document.' });
    }
    // Year-end snapshots: what the live number is now, less what was saved.
    var years = Object.keys(snaps || {}).sort().reverse();
    years.forEach(function (fy) {
      Engine.snapshots.CHECKED.forEach(function (id) {
        var m = (measures || {})[id], saved = snaps[fy][id];
        if (!m || saved === undefined || isNaN(saved)) return;
        out.push({ id: 'SNAP-FY' + fy + '-' + id, name: 'FY' + fy + ' snapshot: change in ' + m.name + ' since it was saved',
          formula: '=ROUND(' + Engine.dash.cell(m, measures, L, fy, { noDims: true, noMonths: true }).slice(1) + '-(' + saved + '),2)', expected: '0', kind: 'zero', level: 'REVIEW',
          fix: 'A record from that year was changed or corrected in the source system. If the change is right, nothing needs fixing; the saved figure stays on ' + Engine.snapshots.TAB + '.' });
      });
    });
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
   * unmapped: from Engine.status.undefinedIn.
   * Returns sections: [{ title, headers, rows }].
   */
  function dataQuality(tabs, unmapped, settings) {
    var out = [], cat = {};
    if (tabs.Types) { var tr = tabs.Types.header.indexOf('Rule'), tc = tabs.Types.header.indexOf('Category'); tabs.Types.rows.forEach(function (r) { cat[U.text(r[tr])] = U.text(r[tc]); }); }
    function typeCategory(rule) { return cat[U.text(rule)] || ''; }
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
    // Rows that no rule covers, and submissions that their status leaves out.
    var gone = {}, held = [], nohist = {};
    ['Submissions', 'Awards'].forEach(function (t) {
      if (!tabs[t]) return;
      var T = function (n) { return col(t, n); }, ty = t === 'Submissions' ? 'Submission Type' : 'Award Type';
      if (T('Is Counted') < 0) return;
      tabs[t].rows.forEach(function (r) {
        if (!U.text(r[T('Proposal ID')])) return;
        if (T('Type Rule') >= 0 && !U.text(r[T('Type Rule')])) { var k = t + '|Type|' + (U.text(r[T(ty)]) || '(blank)'); gone[k] = (gone[k] || 0) + 1; }
        if (!U.text(r[T('Status')])) nohist[t + '|' + U.text(r[T('Proposal ID')])] = true;
        if (t === 'Submissions' && r[T('Is Counted')] === 'No' && /^(Original|Resubmission|Renewal|Supplement)$/.test(typeCategory(r[T('Type Rule')]))) held.push([r[T('Proposal ID')], r[T('Status')], r[T('Fiscal Year')], r[T('Amount')]]);
      });
    });
    out.push({ title: 'Types not in the Statuses document', headers: ['Tab', 'Kind', 'As exported', 'Rows'], rows: Object.keys(gone).sort().map(function (k) { return k.split('|').concat([gone[k]]); }) });
    out.push({ title: 'Records not in Status History', headers: ['Tab', 'Proposal ID'], rows: Object.keys(nohist).sort().map(function (k) { return k.split('|'); }) });
    out.push({ title: 'Submissions not counted because of their status', headers: ['Proposal ID', 'Proposal status', 'Fiscal Year', 'Amount'], rows: held });
    // Sub-records (4015732-01) whose program type differs from the award's own record.
    var mixed = [], own = {}, seen = {};
    ['Awards', 'Submissions'].forEach(function (t) {
      var id = col(t, 'Proposal ID'), pt = col(t, 'Program Type');
      if (id < 0 || pt < 0) return;
      tabs[t].rows.forEach(function (r) { var k = U.text(r[id]); if (k && !(k in own)) own[k] = U.text(r[pt]); });
    });
    var keep = (settings && settings.ownIds) || {};
    Object.keys(own).sort().forEach(function (k) {
      var b = U.baseId(k);
      if (b !== k && !keep[k] && b in own && own[b] !== own[k] && !seen[k]) { seen[k] = true; mixed.push([k, own[k] || '(blank)', b, own[b] || '(blank)']); }
    });
    out.push({ title: 'Supplements whose program type differs from the original award', headers: ['Supplement ID', 'Its program type', 'Original ID', 'Original program type'], rows: mixed });
    out.push({ title: 'Statuses not in the Statuses document', headers: ['Unmapped status', 'Records'],
      rows: (unmapped || []).map(function (u) { return [u.status, u.count]; }) });
    return out;
  }

  return { HEADERS: HEADERS, auto: auto, rows: rows, statusFormula: statusFormula, dataQuality: dataQuality };
})();
