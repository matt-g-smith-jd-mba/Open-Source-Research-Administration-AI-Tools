/**
 * Loading an export: turn the export's rows into rows of the standard tab.
 *
 * The platform layer reads the file (CSV or spreadsheet) into a header row and data rows, calls
 * Engine.load.prepare, and writes the result. Source fields get typed values; calculated fields are
 * left for formulas (the platform writes them from Engine.load.calcFormulas).
 */
Engine.load = (function () {
  var U = Engine.util, F = Engine.fiscal;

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
    var res = Engine.presets.resolve(ds.id, headers, Engine.dictionary.names(config, ds.id), src);
    var problems = [];
    if (res.missing.length) {
      problems.push({ level: 'FAIL', message: 'Required column' + (res.missing.length > 1 ? 's' : '') + ' not found: ' + res.missing.join(', ') +
        '. Add the export\'s column name to "Your column name" on the Data Dictionary, or choose a preset in Set up.' });
      return { header: fields.map(function (x) { return x.name; }), rows: [], stats: { read: rows.length, kept: 0 }, problems: problems, used: res.used };
    }
    var header = fields.map(function (x) { return x.name; });
    var out = [];
    var stats = { read: 0, kept: 0, blank: 0, beforeFirstYear: 0, badDate: 0, badNumber: 0 };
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
        var ci = res.cols[fd.name];
        var raw = ci === undefined ? '' : r[ci];
        var v;
        if (fd.type === 'date') {
          v = U.date(raw);
          if (v === null) { if (U.text(raw) !== '' && !/^0*2-12-02|^0002/.test(U.text(raw))) { stats.badDate++; bad.date[fd.name] = (bad.date[fd.name] || 0) + 1; } v = ''; }
        } else if (fd.type === 'number') {
          v = U.num(raw);
          if (v === null) { if (U.text(raw) !== '') { stats.badNumber++; bad.number[fd.name] = (bad.number[fd.name] || 0) + 1; } v = fd.name === 'Amount' ? 0 : ''; }
        } else {
          v = U.text(raw);
        }
        o[j] = v;
        if (dateField && fd.name === dateField && v instanceof Date) {
          if (F.year(v, settings.fyStartMonth) < settings.firstFiscalYear) skip = true;
        }
      }
      if (skip) { stats.beforeFirstYear++; continue; }
      out.push(o);
    }
    stats.kept = out.length;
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
