/**
 * Loading an export: turn the export's rows into rows of the standard tab.
 *
 * The platform layer reads the file (CSV or spreadsheet) into a header row and data rows, calls
 * Engine.load.prepare, and writes the result. Source fields get typed values; calculated fields are
 * left for formulas (the platform writes them from Engine.load.calcFormulas).
 */
Engine.load = (function () {
  var U = Engine.util, F = Engine.fiscal;

  /** Column names to look for: the Data Dictionary's, then the chosen preset's (so new preset names work in older copies). */
  function namesFor(id, config, settings) {
    var names = Engine.dictionary.names(config, id), p = Engine.presets.byId(settings['preset_' + id]), out = {};
    Object.keys(names).forEach(function (k) { out[k] = names[k].slice(); });
    if (p) Object.keys(p.map).forEach(function (k) { out[k] = (out[k] || []).concat(p.map[k]); });
    return out;
  }

  /**
   * headers: export header row; rows: export data rows (arrays).
   * config: Engine.dictionary.parse(...); settings: Engine.settings.parse(...).
   * Returns { header, rows, stats, problems } where header is the standard tab's header row and rows hold
   * typed source values with '' in calculated columns.
   */
  function prepare(datasetId, headers, rows, config, settings) {
    var ds = Engine.model.dataset(datasetId);
    var fields = config.datasets[ds.id].fields;
    var src = fields.filter(function (x) { return !x.calc; });
    if (ds.id === 'orgmap') {
      // An indented hierarchy is turned into the four Org Map columns first.
      var tree = Engine.hierarchy.toOrgMap([headers].concat(rows), settings.collegeLevel);
      if (tree) { headers = tree[0]; rows = tree.slice(1); }
    }
    var res = Engine.presets.resolve(ds.id, headers, namesFor(ds.id, config, settings), src);
    var problems = [];
    if (res.missing.length) {
      problems.push({ level: 'FAIL', message: 'Required column' + (res.missing.length > 1 ? 's' : '') + ' not found: ' + res.missing.join(', ') +
        '. Add the export\'s column name to "Your column name" on the Data Dictionary, or choose a preset in Set up.' });
      return { header: fields.map(function (x) { return x.name; }), rows: [], stats: { read: rows.length, kept: 0 }, problems: problems, used: res.used };
    }
    var header = fields.map(function (x) { return x.name; });
    var out = [];
    var stats = { read: 0, kept: 0, blank: 0, beforeFirstYear: 0, badDate: 0, badNumber: 0, errors: 0 };
    var history = settings.loadHistory && (ds.id === 'awards' || ds.id === 'expenditures' || ds.id === 'costshare');
    var dateField = ds.date;
    var bad = { date: {}, number: {} };
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r || r.every(function (v) { return U.text(v) === ''; })) { stats.blank++; continue; }
      stats.read++;
      var o = new Array(fields.length);
      var skip = false;
      for (var j = 0; j < fields.length; j++) {
        var fd = fields[j];
        if (fd.calc) { o[j] = ''; continue; }
        if (fd.fill) { o[j] = ''; continue; } // filled in by Engine.status
        var ci = res.cols[fd.name];
        var raw = ci === undefined ? '' : r[ci];
        if (U.isError(raw)) { stats.errors++; raw = ''; }
        var v;
        if (fd.type === 'date' || fd.type === 'datetime') {
          v = fd.type === 'date' ? U.date(raw) : U.dateTime(raw);
          if (v === null) { if (U.text(raw) !== '' && !/^0*2-12-02|^0002/.test(U.text(raw))) { stats.badDate++; bad.date[fd.name] = (bad.date[fd.name] || 0) + 1; } v = ''; }
        } else if (fd.type === 'number') {
          v = U.num(raw);
          if (v === null) { if (U.text(raw) !== '') { stats.badNumber++; bad.number[fd.name] = (bad.number[fd.name] || 0) + 1; } v = fd.name === 'Amount' ? 0 : ''; }
        } else {
          v = fd.name === 'Co-PIs' ? U.names(raw) : U.text(raw);
        }
        o[j] = v;
        if (dateField && fd.name === dateField && v instanceof Date) {
          if (!history && F.year(v, settings.fyStartMonth) < settings.firstFiscalYear) skip = true;
        }
      }
      if (skip) { stats.beforeFirstYear++; continue; }
      out.push(o);
    }
    stats.kept = out.length;
    if (stats.errors) problems.push({ level: 'REVIEW', message: stats.errors + ' cell(s) hold a spreadsheet error such as #N/A; they were left blank.' });
    Object.keys(bad.date).forEach(function (k) {
      problems.push({ level: 'REVIEW', message: bad.date[k] + ' row(s) have a "' + k + '" that is not a date; it was left blank.' });
    });
    Object.keys(bad.number).forEach(function (k) {
      problems.push({ level: 'REVIEW', message: bad.number[k] + ' row(s) have a "' + k + '" that is not a number; it was set to ' + (k === 'Amount' ? '0' : 'blank') + '.' });
    });
    if (dateField && res.cols[dateField] !== undefined) {
      var noDate = out.filter(function (o) { return !(o[header.indexOf(dateField)] instanceof Date); }).length;
      if (noDate) problems.push({ level: 'REVIEW', message: noDate + ' row(s) have no ' + dateField + ', so they have no fiscal year and are left out of the charts.' });
    }
    return { header: header, rows: out, stats: stats, problems: problems, used: res.used };
  }

  /** Formulas for the calculated columns of one row: [{col (1-based), formula}]. */
  function calcFormulas(datasetId, config, L, row) {
    var ds = Engine.model.dataset(datasetId);
    var fields = config.datasets[ds.id].fields;
    var out = [];
    fields.forEach(function (fd, j) {
      if (fd.calc && fd.formula) out.push({ col: j + 1, field: fd.name, formula: Engine.formulas.expand(fd.formula, ds.tab, row, L) });
    });
    return out;
  }

  /** The latest date in a dataset's date column (the "data through" date). */
  function latestDate(prepared, datasetId) {
    var ds = Engine.model.dataset(datasetId);
    var i = prepared.header.indexOf(ds.date);
    var best = null;
    prepared.rows.forEach(function (r) { var d = r[i]; if (d instanceof Date && (!best || d > best)) best = d; });
    return best;
  }

  return { prepare: prepare, calcFormulas: calcFormulas, latestDate: latestDate };
})();
