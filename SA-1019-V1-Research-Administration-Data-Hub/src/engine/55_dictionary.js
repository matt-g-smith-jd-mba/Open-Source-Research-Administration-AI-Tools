/**
 * The Data Dictionary tab: one row per field of every dataset.
 * It is both documentation and configuration. The script reads "Your column name" to load exports,
 * and "Formula template" to write calculated columns. Institutions can add rows for fields of their own.
 */
Engine.dictionary = (function () {
  var U = Engine.util, M = Engine.model;

  var HEADERS = ['Dataset', 'Standard field', 'Your column name', 'Type', 'Calculated', 'Formula template', 'Description',
    'Required', 'Key', 'Joins to', 'Assistant sees', 'Note'];

  /** Rows for a fresh Data Dictionary, filled from presets (presetIds: {datasetId: presetId}). */
  function templateRows(presetIds) {
    var rows = [HEADERS.slice()];
    M.DATASETS.forEach(function (ds) {
      var p = presetIds && presetIds[ds.id] ? Engine.presets.byId(presetIds[ds.id]) : null;
      M.fields(ds.id).forEach(function (fd) {
        var yours = '';
        if (!fd.calc && p && p.map[fd.name]) {
          yours = p.map[fd.name].filter(function (c) { return typeof c === 'string'; }).join(' | ');
          if (p.map[fd.name].some(function (c) { return c && c.after; })) yours += (yours ? ' | ' : '') + '(blank header after ' + p.map[fd.name].filter(function (c) { return c && c.after; })[0].after + ')';
        }
        rows.push([ds.tab, fd.name, fd.calc ? '' : yours, fd.type, fd.calc ? 'Yes' : 'No', fd.formula, fd.description,
          fd.required ? 'Yes' : 'No', fd.key, fd.joins, fd.assistant, fd.note]);
      });
    });
    return rows;
  }

  /**
   * Read the tab back into a configuration:
   * { datasets: { id: { tab, fields: [ {name, type, calc, formula, yours: [names], required, assistant, custom} ] } } }
   */
  function parse(rows) {
    var hdr = rows[0].map(U.key);
    function ci(name) { return hdr.indexOf(U.key(name)); }
    var c = { ds: ci('Dataset'), field: ci('Standard field'), yours: ci('Your column name'), type: ci('Type'), calc: ci('Calculated'),
      formula: ci('Formula template'), desc: ci('Description'), req: ci('Required'), ai: ci('Assistant sees') };
    var out = {};
    M.DATASETS.forEach(function (ds) { out[ds.id] = { tab: ds.tab, fields: [] }; });
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i];
      var ds = M.dataset(U.text(r[c.ds]));
      var name = U.text(r[c.field]);
      if (!ds || !name) continue;
      var base = M.fields(ds.id).filter(function (x) { return x.name === name; })[0];
      var formula = c.formula >= 0 ? U.text(r[c.formula]) : '';
      var calc = c.calc >= 0 ? /^y/i.test(U.text(r[c.calc])) || (!!formula && !U.text(r[c.yours])) : (base ? base.calc : !!formula);
      var yoursText = c.yours >= 0 ? U.text(r[c.yours]) : '';
      var yours = [];
      yoursText.split(/\s*\|\s*/).forEach(function (s) {
        if (!s) return;
        var m = /^\(blank header after (.+)\)$/i.exec(s);
        yours.push(m ? { after: m[1] } : s);
      });
      out[ds.id].fields.push({
        name: name, type: normType(U.text(r[c.type])) || (base ? base.type : 'text'), calc: calc, formula: calc ? (formula || (base ? base.formula : '')) : '',
        yours: yours, required: base ? base.required : /^y/i.test(U.text(r[c.req])), description: U.text(r[c.desc]) || (base ? base.description : ''),
        fill: !!(base && base.fill), assistant: c.ai >= 0 ? (U.text(r[c.ai]) || 'Yes') : 'Yes', custom: !base
      });
    }
    // Standard fields missing from the tab are added back, so a deleted row never breaks a formula.
    M.DATASETS.forEach(function (ds) {
      var have = {};
      out[ds.id].fields.forEach(function (x) { have[x.name] = true; });
      M.fields(ds.id).forEach(function (fd) {
        if (!have[fd.name]) out[ds.id].fields.push({ name: fd.name, type: fd.type, calc: fd.calc, formula: fd.formula, yours: [],
          required: fd.required, description: fd.description, fill: fd.fill, assistant: fd.assistant, custom: false, restored: true });
      });
      // Source fields first (the order they are loaded), then calculated fields in dependency order.
      var src = out[ds.id].fields.filter(function (x) { return !x.calc; });
      var calc = orderCalc(out[ds.id].fields.filter(function (x) { return x.calc; }), src);
      out[ds.id].fields = src.concat(calc);
    });
    return { datasets: out };
  }

  /** text, number or date, from what people type (money, currency and dollars are numbers). */
  function normType(t) {
    t = String(t || '').toLowerCase();
    if (!t) return '';
    if (/date ?time|date and time/.test(t)) return 'datetime';
    if (/date/.test(t)) return 'date';
    if (/money|number|amount|currency|dollar|numeric|integer|decimal/.test(t)) return 'number';
    return 'text';
  }

  /** Order calculated fields so each comes after the fields it reads on its own row. */
  function orderCalc(calc, src) {
    var done = {}, out = [], guard = 0;
    src.forEach(function (s) { done[s.name] = true; });
    var left = calc.slice();
    while (left.length && guard++ < 100) {
      for (var i = 0; i < left.length; i++) {
        var deps = Engine.formulas.rowDeps(left[i].formula);
        if (deps.every(function (d) { return done[d] || !left.some(function (x) { return x.name === d; }); })) {
          done[left[i].name] = true; out.push(left[i]); left.splice(i, 1); i--;
        }
      }
    }
    return out.concat(left);
  }

  /** Column headers of a dataset's tab, in order. */
  function headers(config, datasetId) {
    return config.datasets[datasetId].fields.map(function (x) { return x.name; });
  }

  /** The column-name candidates for resolving an export's headers. */
  function names(config, datasetId) {
    var o = {};
    config.datasets[datasetId].fields.forEach(function (x) { if (!x.calc && x.yours.length) o[x.name] = x.yours; });
    return o;
  }

  return { HEADERS: HEADERS, templateRows: templateRows, parse: parse, headers: headers, names: names };
})();
