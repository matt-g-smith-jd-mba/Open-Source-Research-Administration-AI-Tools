/**
 * Dashboard formula blocks (the DASH_<page> tabs).
 *
 * Each DASH tab starts with FILTER CELLS: column B holds the choice, column C the criterion the formulas use.
 * The script types the viewer's choices into column B, the Sheet recalculates, and the script reads the blocks.
 * Below the filters are BLOCKS, one per chart or table: a marker row "[block] <id>" in column A, a header row,
 * then data rows. The same formulas, pointed at a copy of the rows, make each chart's Download workbook.
 */
Engine.dash = (function () {
  var U = Engine.util, X = Engine.formulas, MS = Engine.measures;

  var ALL = 'All';
  var MATCH_ALL = '<>~ALL~'; // a criterion that matches every value, blanks included
  var R = { title: 1, fy: 4, maxYears: 10, from: 14, to: 15, college: 16, department: 17, sponsor: 18, pi: 19, fundingSource: 20, type: 21, today: 22, costGroup: 23 };
  var BLOCK_START = 25;

  /** Which column each filter uses (same standard names on every dataset that has them). */
  var DIMS = [
    { id: 'college', row: R.college, field: 'College Code', label: 'College' },
    { id: 'department', row: R.department, field: 'Department Code', label: 'Department' },
    { id: 'sponsor', row: R.sponsor, field: 'Sponsor', label: 'Sponsor' },
    { id: 'pi', row: R.pi, field: 'PI', label: 'Principal investigator' },
    { id: 'fundingSource', row: R.fundingSource, field: 'Funding Source', label: 'Funding source' },
    { id: 'type', row: R.type, field: 'Research Group', label: 'Expenditure type' },
    { id: 'costGroup', row: R.costGroup, field: 'Cost Group', label: 'Cost group (Direct / Indirect)' }
  ];

  /** Formula giving an exact-match criterion for the text in a cell. */
  function critOf(ref) { return '="="&SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(' + ref + ',"~","~~"),"*","~*"),"?","~?")'; }

  function crit(row) { return '=IF(OR(B' + row + '="",B' + row + '="' + ALL + '"),"' + MATCH_ALL + '","="&SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(B' + row + ',"~","~~"),"*","~*"),"?","~?"))'; }

  /** The filter-cell rows: { rowNumber: [A, B, C, D] }. */
  function filterRows(years) {
    var rows = {};
    rows[R.title] = ['Dashboard formulas. Change a choice in column B to recalculate; the dashboard does this for you.', '', '', ''];
    rows[3] = ['Filter', 'Choice', 'Criterion used by the formulas', 'How to use'];
    rows[R.fy] = ['Current fiscal year', '', '=B' + R.fy, 'The year the dashboard is showing (set from the data, or Settings › Dashboard fiscal year).'];
    for (var k = 1; k < R.maxYears; k++) {
      rows[R.fy + k] = ['Fiscal year − ' + k, '', k < years ? '=C' + R.fy + '-' + k : '', k < years ? 'Earlier year for comparisons.' : ''];
    }
    rows[R.from] = ['First fiscal month', 1, '=B' + R.from, '1 = first month of the fiscal year.'];
    rows[R.to] = ['Last fiscal month', 12, '=B' + R.to, 'The same months are used for every year.'];
    DIMS.forEach(function (d) { rows[d.row] = [d.label, ALL, crit(d.row), 'A value exactly as in the data, or All.']; });
    rows[R.today] = ['Today', '', '=CFG_today', 'Snapshot measures (active awards, ending soon) use this date.'];
    return rows;
  }

  /** Reference to the criterion cell of year index i (0 = oldest) among n years. */
  function yearRef(i, n) { return '$C$' + (R.fy + (n - 1 - i)); }

  function hasField(L, tab, f) { return L.has(tab, f); }

  /** SUMIFS-style [range, criterion] pairs for a measure in one year (yearCell may be null for snapshots). */
  function pairs(meas, L, yearCell, opts) {
    opts = opts || {};
    var tab = meas.dataset, out = [];
    if (yearCell && meas.yearField) out.push([L.range(tab, meas.yearField), '"="&' + yearCell]);
    if (yearCell && meas.yearField === 'Fiscal Year' && hasField(L, tab, 'Fiscal Month') && !opts.noMonths) {
      if (opts.month) out.push([L.range(tab, 'Fiscal Month'), '"="&' + opts.month]);
      else {
        out.push([L.range(tab, 'Fiscal Month'), '">="&$C$' + R.from]);
        out.push([L.range(tab, 'Fiscal Month'), '"<="&$C$' + R.to]);
      }
    }
    DIMS.forEach(function (d) {
      if (opts.skipDim === d.id || opts.noDims) return;
      if (hasField(L, tab, d.field)) out.push([L.range(tab, d.field), '$C$' + d.row]);
    });
    MS.parseFilters(meas.filters).forEach(function (fl) { out.push([L.range(tab, fl.field), MS.criterion(fl)]); });
    (opts.extra || []).forEach(function (p) { out.push(p); });
    return out;
  }

  /** Boolean expressions matching the same rows (for MEDIAN and ranked lists). */
  function bools(meas, L, yearCell, opts) {
    opts = opts || {};
    var tab = meas.dataset, out = [];
    if (yearCell && meas.yearField) out.push(L.range(tab, meas.yearField) + '=' + yearCell);
    if (yearCell && meas.yearField === 'Fiscal Year' && hasField(L, tab, 'Fiscal Month') && !opts.noMonths) {
      if (opts.month) out.push(L.range(tab, 'Fiscal Month') + '=' + opts.month);
      else { out.push(L.range(tab, 'Fiscal Month') + '>=$C$' + R.from); out.push(L.range(tab, 'Fiscal Month') + '<=$C$' + R.to); }
    }
    DIMS.forEach(function (d) {
      if (opts.skipDim === d.id) return;
      if (hasField(L, tab, d.field)) out.push('(($B$' + d.row + '="' + ALL + '")+($B$' + d.row + '="")+(' + L.range(tab, d.field) + '=$B$' + d.row + ')>0)');
    });
    MS.parseFilters(meas.filters).forEach(function (fl) { out.push(MS.boolExpr(fl, L.range(tab, fl.field))); });
    (opts.extraBools || []).forEach(function (b) { out.push(b); });
    return out;
  }

  /** The same extra conditions, pointed at the same fields of another tab. */
  function onTab(opts, L, from, to) {
    if (!opts || !opts.extra) return opts;
    var fields = L.tabs[from];
    return Object.assign({}, opts, { extra: opts.extra.map(function (p) {
      var f = fields.filter(function (x) { return L.range(from, x) === p[0]; })[0];
      return f && L.has(to, f) ? [L.range(to, f), p[1]] : p;
    }) });
  }

  /** Formula for one measure value. */
  function cell(meas, all, L, yearCell, opts) {
    var tab = meas.dataset;
    switch (meas.agg) {
      case 'Sum': {
        // A second measure is added: cost share from its own file, on top of cost share inside Expenditures.
        var other = meas.second && all[meas.second], plus = other ? cell(other, all, L, yearCell, onTab(opts, L, tab, other.dataset)).slice(1) : '';
        return '=' + X.ifs('SUMIFS', L.range(tab, meas.value), pairs(meas, L, yearCell, opts)) + (plus ? '+' + plus : '');
      }
      case 'Count': {
        var p = pairs(meas, L, yearCell, opts);
        var v = L.range(tab, meas.value);
        p.push([v, '"?*"'], [v, X.str('<>' + meas.value)]);
        return '=' + X.ifs('COUNTIFS', null, p);
      }
      case 'Average': return '=IFERROR(' + X.ifs('AVERAGEIFS', L.range(tab, meas.value), pairs(meas, L, yearCell, opts)) + ',"")';
      case 'Median': return '=' + X.medianIf(L.range(tab, meas.value), bools(meas, L, yearCell, opts));
      case 'Ratio': {
        var numId = /^=/.test(meas.value) ? meas.value.slice(1) : MS.NUMERATOR[meas.id];
        var num = all[numId], den = all[meas.second];
        if (!num || !den) return '="(set Value field to =<measure> and Second measure)"';
        return '=IFERROR(' + cell(num, all, L, yearCell, opts).slice(1) + '/' + cell(den, all, L, yearCell, opts).slice(1) + ',"")';
      }
      default: return '="Unknown aggregation ' + meas.agg + '"';
    }
  }

  /**
   * Build a DASH tab from a page's blocks.
   * blocks: [{ id, type, ... }] (see below); ctx: { L, measures, years, platform }.
   * Types:
   *   years      { measures: [ids] }                         one row per measure, a column per year
   *   categories { measure, field, values: [..] }            one row per value, a column per year
   *   months     { measure }                                 one row per fiscal month, a column per year
   *   top        { measure, field, candidates: [..], n }     ranked by the current year, a column per year
   *   single     { measures: [ids] }                         snapshot values (no year)
   *   rank       { dataset, sortField, filters, columns, n, ascending }  a ranked list of rows (Award Summary)
   * Returns { cells: { row: [values] }, index: { id: { row, header, rows } } }.
   */
  function build(blocks, ctx) {
    var n = ctx.years, L = ctx.L, all = ctx.measures;
    var cells = filterRows(n), index = {};
    var r = BLOCK_START;
    var yearHdr = [];
    for (var i = 0; i < n; i++) yearHdr.push('=C' + (R.fy + (n - 1 - i)));
    blocks.forEach(function (b) {
      cells[r] = ['[block] ' + b.id, b.type, b.title || '', ''];
      var hdrRow = r + 1, first = r + 2, rows = 0;
      var put = function (row) { cells[first + rows] = row; rows++; };
      var meas = function (id) { var mm = all[id]; if (!mm) throw new Error('Block ' + b.id + ': no measure "' + id + '" on the Measures tab.'); return mm; };
      if (b.type === 'years') {
        cells[hdrRow] = ['Measure', 'Measure ID'].concat(yearHdr);
        b.measures.forEach(function (id) {
          var mm = meas(id), row = [mm.name, id];
          for (var i = 0; i < n; i++) row.push(cell(mm, all, L, yearRef(i, n)));
          put(row);
        });
      } else if (b.type === 'categories') {
        var mm = meas(b.measure);
        cells[hdrRow] = [b.field, 'Criterion'].concat(yearHdr);
        b.values.forEach(function (v) {
          var row = [v, critOf('$A$' + (first + rows))];
          var critCell = '$B$' + (first + rows);
          for (var i = 0; i < n; i++) row.push(cell(mm, all, L, yearRef(i, n), { extra: [[L.range(mm.dataset, b.field), critCell]], extraBools: [L.range(mm.dataset, b.field) + '=$A$' + (first + rows)] }));
          put(row);
        });
      } else if (b.type === 'months') {
        var mo = meas(b.measure);
        cells[hdrRow] = ['Fiscal month', 'Month'].concat(yearHdr);
        for (var fm = 1; fm <= 12; fm++) {
          var row = [fm, Engine.fiscal.monthShort(fm, ctx.fyStartMonth || 7)];
          for (var i = 0; i < n; i++) row.push(cell(mo, all, L, yearRef(i, n), { month: '$A$' + (first + fm - 1) }));
          put(row);
        }
      } else if (b.type === 'top') {
        var mt = meas(b.measure), cand = b.candidates || [];
        // Step 1: every candidate's current-year value (plus a tiny tie-breaker so LARGE/MATCH is exact).
        cells[hdrRow] = [b.field, 'Criterion', 'Current year (ranking)', 'Tie-break'];
        var helperFirst = first;
        cand.forEach(function (v, k) {
          var rr = first + rows;
          var v0 = cell(mt, all, L, yearRef(n - 1, n), { extra: [[L.range(mt.dataset, b.field), '$B$' + rr]], extraBools: [L.range(mt.dataset, b.field) + '=$A$' + rr] });
          put([v, critOf('$A$' + rr), v0, '=IF(N(C' + rr + ')=0,"",C' + rr + '+' + (cand.length - k) + '/1E9)']);
        });
        var helperLast = first + rows - 1;
        // Step 2: the top N, with every year's value.
        var topMarker = first + rows;
        cells[topMarker] = ['[block] ' + b.id + ':top', 'top', '', ''];
        cells[topMarker + 1] = ['Rank', b.field].concat(yearHdr);
        var tFirst = topMarker + 2;
        var hv = '$D$' + helperFirst + ':$D$' + Math.max(helperFirst, helperLast), hn = '$A$' + helperFirst + ':$A$' + Math.max(helperFirst, helperLast);
        for (var k = 1; k <= (b.n || 10); k++) {
          var tr = tFirst + k - 1;
          var row = [k, cand.length ? '=IFERROR(INDEX(' + hn + ',MATCH(LARGE(' + hv + ',' + k + '),' + hv + ',0)),"")' : ''];
          for (var i = 0; i < n; i++) {
            row.push('=IF($B$' + tr + '="","",' + cell(mt, all, L, yearRef(i, n), { extra: [[L.range(mt.dataset, b.field), '"="&SUBSTITUTE(SUBSTITUTE(SUBSTITUTE($B$' + tr + ',"~","~~"),"*","~*"),"?","~?")']], extraBools: [L.range(mt.dataset, b.field) + '=$B$' + tr] }).slice(1) + ')');
          }
          cells[tr] = row;
        }
        index[b.id + ':top'] = { row: topMarker, header: topMarker + 1, first: tFirst, rows: b.n || 10, type: 'top' };
        rows = (tFirst + (b.n || 10)) - first; // so the next block starts after the top list
      } else if (b.type === 'brackets') {
        var mb = meas(b.measure), edges = b.edges;
        cells[hdrRow] = ['Bracket', 'From'].concat(yearHdr);
        for (var e = 0; e < edges.length; e++) {
          var lo = edges[e], hi = e + 1 < edges.length ? edges[e + 1] : null;
          var rng = L.range(mb.dataset, b.field);
          var ex = [[rng, '">=' + lo + '"']], exb = [rng + '>=' + lo];
          if (hi !== null) { ex.push([rng, '"<' + hi + '"']); exb.push(rng + '<' + hi); }
          var rowb = [b.labels ? b.labels[e] : (hi === null ? lo + '+' : lo + '–' + hi), lo];
          for (var i = 0; i < n; i++) rowb.push(cell(mb, all, L, yearRef(i, n), { extra: ex, extraBools: exb }));
          put(rowb);
        }
      } else if (b.type === 'single') {
        cells[hdrRow] = ['Measure', 'Measure ID', 'Value'];
        b.measures.forEach(function (id) { var ms = meas(id); put([ms.name, id, cell(ms, all, L, null)]); });
      } else if (b.type === 'rank') {
        var tab = b.dataset, nn = b.n || 10;
        var pseudo = { dataset: tab, filters: b.filters || '', yearField: b.yearField || '' };
        var yc = b.yearField ? yearRef(n - 1 - (b.yearOffset || 0), n) : null;
        var cond = bools(pseudo, L, yc, { noMonths: true });
        var keyR = L.range(tab, b.key || 'Proposal Key'), sortR = L.range(tab, b.sortField);
        var filtered = function (rg) { return 'FILTER(' + rg + ',' + cond.map(function (c) { return '(' + c + ')'; }).join('*') + ')'; };
        var sorted = ctx.platform === 'excel'
          ? 'SORTBY(' + filtered(keyR) + ',' + filtered(sortR) + ',' + (b.ascending ? 1 : -1) + ')'
          : 'SORT(' + filtered(keyR) + ',' + filtered(sortR) + ',' + (b.ascending ? 'TRUE' : 'FALSE') + ')';
        cells[hdrRow] = ['Rank', b.key || 'Proposal Key'].concat(b.columns);
        for (var k2 = 1; k2 <= nn; k2++) {
          var rr2 = first + rows;
          var row2 = [k2, '=IFERROR(INDEX(' + sorted + ',' + k2 + '),"")'];
          b.columns.forEach(function (c) {
            row2.push('=IF($B$' + rr2 + '="","",IFERROR(INDEX(' + L.range(tab, c) + ',MATCH($B$' + rr2 + ',' + keyR + ',0)),""))');
          });
          put(row2);
        }
      } else {
        throw new Error('Unknown block type "' + b.type + '" in ' + b.id);
      }
      index[b.id] = { row: r, header: hdrRow, first: first, rows: b.type === 'top' ? (b.candidates || []).length : rows, type: b.type };
      r = first + rows + 1;
    });
    return { cells: cells, index: index, lastRow: r };
  }

  /** Column B choices for a dashboard state. */
  function choices(state, years, currentFy) {
    var s = state || {};
    var out = {};
    out[R.fy] = currentFy;
    out[R.from] = s.from || 1;
    out[R.to] = s.to || 12;
    DIMS.forEach(function (d) { out[d.row] = s[d.id] === undefined || s[d.id] === null || s[d.id] === '' ? ALL : String(s[d.id]); });
    return out;
  }

  return { ALL: ALL, MATCH_ALL: MATCH_ALL, ROWS: R, BLOCK_START: BLOCK_START, DIMS: DIMS, filterRows: filterRows, cell: cell,
    pairs: pairs, bools: bools, build: build, choices: choices, yearRef: yearRef };
})();
