/**
 * Datasets an institution adds in the sheet, with no code.
 *
 * On the Data Dictionary, rows whose Dataset is a new name (for example "Receivables") define a new dataset:
 * one row per column, with "Your column name" (the export's header), Type (text, number, money or date) and,
 * in the Key column, the role of a few columns:
 *   Date        sets Fiscal Year and Fiscal Month (needed for fiscal-year charts)
 *   Amount      the dollars that measures add up
 *   Record ID   one value per record (counts use it)
 *   Award       a proposal or award number, matched to Awards: brings in College, Department, Sponsor and PI
 *   Department  a department code or name, matched to the Org Map: brings in Department Code and College Code
 * Rows with a Formula template become calculated columns, as on the built-in datasets.
 *
 * The dataset then loads like the others (Settings › "<Dataset> file name contains", default its name), gets two
 * measures (<id>_count and <id>_amount) and three standard charts, and replaces the matching "Coming soon" card.
 * More charts can be added on the Charts tab with a new Chart ID.
 */
Engine.custom = (function () {
  var U = Engine.util, M = Engine.model;
  var ROLES = { date: 'Date', amount: 'Amount', 'record id': 'Record ID', record: 'Record ID', id: 'Record ID', award: 'Award', department: 'Department', dept: 'Department' };
  var NF = '"NOT FOUND"';
  var registered = [];

  function slug(name) { return 'x_' + U.text(name).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30); }
  function isBuiltIn(name) { return M.DATASETS.some(function (d) { return !d.custom && (U.key(d.tab) === U.key(name) || d.id === name); }); }

  /** Custom dataset definitions from Data Dictionary rows (header first). */
  function fromDictionary(rows) {
    if (!rows || rows.length < 2) return [];
    var h = rows[0].map(U.key), ci = function (n) { return h.indexOf(U.key(n)); };
    var c = { ds: ci('Dataset'), field: ci('Standard field'), yours: ci('Your column name'), type: ci('Type'), formula: ci('Formula template'),
      desc: ci('Description'), req: ci('Required'), key: ci('Key'), ai: ci('Assistant sees') };
    if (c.ds < 0 || c.field < 0) return [];
    var by = {}, order = [];
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i], name = U.text(r[c.ds]), field = U.text(r[c.field]);
      if (!name || !field || isBuiltIn(name) || /^\[/.test(name)) continue;
      if (!by[name]) { by[name] = { tab: name, id: slug(name), fields: [], roles: {} }; order.push(name); }
      var type = U.text(c.type >= 0 ? r[c.type] : '').toLowerCase();
      type = /date/.test(type) ? 'date' : /money|number|amount|currency|dollar/.test(type) ? 'number' : 'text';
      var role = ROLES[U.text(c.key >= 0 ? r[c.key] : '').toLowerCase()] || '';
      var formula = c.formula >= 0 ? U.text(r[c.formula]) : '';
      by[name].fields.push({ name: field, type: type, required: c.req >= 0 && /^y/i.test(U.text(r[c.req])), calc: !!formula && !(c.yours >= 0 && U.text(r[c.yours])),
        formula: formula, description: c.desc >= 0 ? U.text(r[c.desc]) : '', key: role, joins: '', assistant: c.ai >= 0 && /^n/i.test(U.text(r[c.ai])) ? 'No' : 'Yes', note: '' });
      if (role && !by[name].roles[role]) by[name].roles[role] = field;
    }
    return order.map(function (n) { return by[n]; });
  }

  function has(fields, name) { return fields.some(function (f) { return f.name === name; }); }
  function calc(name, type, formula, d) { return { name: name, type: type, required: false, calc: true, formula: formula, description: d, key: '', joins: '', assistant: 'Yes', note: 'Added for this dataset' }; }

  /** The full field list: the institution's columns plus the calculated columns their roles bring. */
  function fieldsFor(def) {
    var f = def.fields.slice(), R = def.roles;
    var fsm = '<<fyStartMonth>>';
    if (R.Date && !has(f, 'Fiscal Year')) f.push(calc('Fiscal Year', 'number', '=IF([[' + R.Date + ']]="","",YEAR([[' + R.Date + ']])+IF(' + fsm + '=1,0,IF(MONTH([[' + R.Date + ']])>=' + fsm + ',1,0)))', 'From ' + R.Date + '.'));
    if (R.Date && !has(f, 'Fiscal Month')) f.push(calc('Fiscal Month', 'number', '=IF([[' + R.Date + ']]="","",MOD(MONTH([[' + R.Date + ']])-' + fsm + '+12,12)+1)', 'From ' + R.Date + '.'));
    if (R.Award && !has(f, 'Proposal Key')) {
      f.push(calc('Proposal Key', 'text', '=IF([[' + R.Award + ']]="","",IF(<<joinOnBase>>="Yes",LEFT([[' + R.Award + ']],MIN(FIND("-",[[' + R.Award + ']]&"-"),FIND(".",[[' + R.Award + ']]&"."))-1),[[' + R.Award + ']]&""))', 'The award this row belongs to.'));
    }
    var AS = function (fld, dflt) { return '=IFERROR(INDEX({{Award Summary|' + fld + '}},MATCH([[Proposal Key]],{{Award Summary|Proposal Key}},0)),' + dflt + ')'; };
    if (R.Department) {
      var D = '[[' + R.Department + ']]';
      if (!has(f, 'Department Code')) f.push(calc('Department Code', 'text', '=IF(' + D + '="","",IF(ISNUMBER(MATCH(' + D + '&"",{{Org Map|Department Code}},0)),' + D + '&"",' +
        'IF(ISNUMBER(MATCH(LEFT(' + D + ',FIND(" ",' + D + '&" ")-1),{{Org Map|Department Code}},0)),LEFT(' + D + ',FIND(" ",' + D + '&" ")-1),' +
        'IFERROR(INDEX({{Org Map|Department Code}},MATCH(' + D + ',{{Org Map|Department Name}},0)),' + NF + '))))', 'From ' + R.Department + ', matched to the Org Map.'));
      if (!has(f, 'College Code')) f.push(calc('College Code', 'text', '=IF([[Department Code]]="","",IFERROR(INDEX({{Org Map|College Code}},MATCH([[Department Code]],{{Org Map|Department Code}},0)),' + NF + '))', 'College of the department today.'));
    } else if (R.Award) {
      if (!has(f, 'Department Code')) f.push(calc('Department Code', 'text', AS('Department Code', NF), 'Lead department of the award.'));
      if (!has(f, 'College Code')) f.push(calc('College Code', 'text', AS('College Code', NF), 'College of the award\'s lead department.'));
    }
    if (R.Award) {
      if (!has(f, 'Sponsor')) f.push(calc('Sponsor', 'text', AS('Sponsor', '""'), 'From the award\'s latest increment.'));
      if (!has(f, 'PI')) f.push(calc('PI', 'text', AS('PI', '""'), 'From the award\'s latest increment.'));
    }
    return f;
  }

  /**
   * Make the custom datasets part of the model (replacing any registered before) and fill in their settings.
   * Call before Engine.dictionary.parse. Returns the definitions.
   */
  function register(defs, settings) {
    registered.forEach(function (d) {
      var i = M.DATASETS.indexOf(d.ds);
      if (i >= 0) M.DATASETS.splice(i, 1);
      delete M.FIELDS[d.id];
    });
    registered = [];
    (defs || []).forEach(function (def) {
      if (M.dataset(def.id) || M.dataset(def.tab)) return;
      var ds = { id: def.id, tab: def.tab, kind: def.roles.Date ? 'transactions' : 'snapshot', optional: true, custom: true,
        grain: 'One row per record', date: def.roles.Date || '', amount: def.roles.Amount || '', key: def.roles['Record ID'] || '',
        description: 'Added on the Data Dictionary.' };
      M.DATASETS.push(ds);
      M.FIELDS[def.id] = fieldsFor(def);
      registered.push({ id: def.id, ds: ds, def: def });
    });
    if (settings) applySettings(settings);
    return registered.map(function (r) { return r.def; });
  }

  /** Settings rows for each custom dataset: "<Dataset> file name contains" (default the dataset name) and "<Dataset> folder". */
  function applySettings(settings) {
    var extra = settings.extra || {};
    var get = function (name) { var k = Object.keys(extra).filter(function (x) { return U.key(x) === U.key(name); })[0]; return k === undefined ? undefined : extra[k]; };
    registered.forEach(function (r) {
      var file = get(r.def.tab + ' file name contains');
      settings['file_' + r.id] = file === undefined ? r.def.tab : U.text(file);
      settings['folder_' + r.id] = U.text(get(r.def.tab + ' folder') || '');
      settings['preset_' + r.id] = 'Custom';
    });
  }

  function list() { return registered.map(function (r) { return r.def; }); }

  /** Built-in-style measures for each custom dataset: a count, and a sum of its Amount column. */
  function measures() {
    var out = {};
    registered.forEach(function (r) {
      var d = r.def, yf = d.roles.Date ? 'Fiscal Year' : '';
      var countBy = d.roles['Record ID'] || d.fields.filter(function (f) { return !f.calc; })[0].name;
      out[d.id + '_count'] = { id: d.id + '_count', name: d.tab + ' (count)', dataset: d.tab, agg: 'Count', value: countBy, filters: '', second: '', yearField: yf,
        format: 'count', description: 'Rows of ' + d.tab + (yf ? ' dated in the period.' : '.'), target: '', warning: '', better: '', unit: '', on: 'Yes', custom: true };
      if (d.roles.Amount) {
        out[d.id + '_amount'] = { id: d.id + '_amount', name: d.tab + ' (dollars)', dataset: d.tab, agg: 'Sum', value: d.roles.Amount, filters: '', second: '', yearField: yf,
          format: 'money', description: 'Total ' + d.roles.Amount + ' of ' + d.tab + (yf ? ' dated in the period.' : '.'), target: '', warning: '', better: '', unit: '', on: 'Yes', custom: true };
      }
    });
    return out;
  }

  /** Measures tab rows for the custom measures (same columns as Engine.measures.templateRows). */
  function measureRows() {
    var ms = measures();
    return Object.keys(ms).map(function (id) {
      var d = ms[id];
      return [d.id, d.name, d.dataset, d.agg, d.value, d.filters, d.second, d.yearField, d.format, d.description, d.target, d.warning, d.better, d.unit, d.on];
    });
  }

  var STYLES = ['tiles', 'bars-years', 'stack-years', 'lines-cumulative', 'month-columns', 'heatmap', 'dot-bars'];

  /** A formula block for a chart drawn from measures (custom charts on the Charts tab and the automatic ones). */
  function blockFor(id, style, ids, spec, n, candidates, allMeasures) {
    var first = ids[0], m = allMeasures[first] || {};
    var snapshot = !m.yearField;
    if (style === 'dot-bars') {
      var field = (/^by\s+(.+)$/i.exec(U.text(spec)) || [])[1] || 'Department Code';
      return { id: id, type: 'top', measure: first, field: field, candidates: (candidates && candidates[m.dataset + '|' + field]) || [], n: n || 10 };
    }
    if (/^(lines-cumulative|month-columns|heatmap)$/.test(style)) return { id: id, type: 'months', measure: first };
    return { id: id, type: snapshot ? 'single' : 'years', measures: ids };
  }

  /** The automatic charts for a custom dataset. */
  function autoCharts(def, c, allMeasures) {
    var s = def.id, amount = def.roles.Amount ? s + '_amount' : null, main = amount || s + '_count';
    var ids = [s + '_count'].concat(amount ? [amount] : []);
    var snapshot = !def.roles.Date;
    var blocks = [blockFor(s + '_y', 'tiles', ids, '', 0, c, allMeasures)];
    var charts = [{ id: s + '_tiles', block: s + '_y', style: 'tiles', title: def.tab + ': key figures', measure: ids.join(', '), auto: def.tab }];
    if (!snapshot) charts.push({ id: s + '_years', block: s + '_y', style: 'bars-years', row: main, title: def.tab + ' by fiscal year', caption: 'Same months each year.', measure: main, auto: def.tab });
    if (has(M.FIELDS[s] || [], 'Department Code')) {
      blocks.push(blockFor(s + '_dept', 'dot-bars', [main], 'by Department Code', 10, c, allMeasures));
      charts.push({ id: s + '_dept', block: s + '_dept:top', style: 'dot-bars', title: def.tab + ': top 10 departments', caption: 'Ranked by the current year.', measure: main, auto: def.tab });
    }
    return { blocks: blocks, charts: charts };
  }

  /**
   * Add custom charts to the built-in page list: each custom dataset's automatic charts (in place of the
   * matching Coming soon card, or on a "More data" page), and any new chart on the Charts tab.
   * chartRows: the Charts tab (header first); allMeasures: the measures in force.
   */
  function addToPages(pages, c, chartRows, allMeasures) {
    var defs = list();
    var builtInIds = {};
    pages.forEach(function (p) { p.charts.forEach(function (ch) { builtInIds[ch.id] = true; }); });
    var more = { id: 'More', title: 'More data', blocks: [], charts: [] };
    defs.forEach(function (def) {
      var auto = autoCharts(def, c, allMeasures);
      var home = null, at = -1;
      pages.forEach(function (p) {
        p.charts.forEach(function (ch, i) {
          if (ch.style === 'coming-soon' && (ch.needs || []).some(function (n) { return U.nameKey(n) === U.nameKey(def.tab); })) { home = p; at = i; }
        });
      });
      if (home) {
        home.charts.splice.apply(home.charts, [at, 1].concat(auto.charts));
        home.blocks = home.blocks.concat(auto.blocks);
      } else {
        more.charts = more.charts.concat(auto.charts);
        more.blocks = more.blocks.concat(auto.blocks);
      }
    });
    // New charts on the Charts tab.
    if (chartRows && chartRows.length > 1) {
      var h = chartRows[0].map(U.key), ci = function (n) { return h.indexOf(U.key(n)); };
      chartRows.slice(1).forEach(function (r, k) {
        var id = U.text(r[ci('Chart ID')]);
        if (!id || builtInIds[id] || /^x_.*_(tiles|years|dept)$/.test(id) && defs.some(function (d) { return id.indexOf(d.id + '_') === 0; })) return;
        var style = U.text(r[ci('Chart style')]).toLowerCase();
        var ids = U.text(r[ci('Measures')]).split(/\s*,\s*/).filter(function (x) { return allMeasures[x]; });
        if (STYLES.indexOf(style) < 0 || !ids.length) return;
        var pageName = U.text(r[ci('Page')]);
        var page = pages.filter(function (p) { return U.key(p.title) === U.key(pageName) || U.key(p.id) === U.key(pageName); })[0] || more;
        var bid = 'c_' + id.replace(/[^\w]/g, '_');
        var blk = blockFor(bid, style, ids, r[ci('Formula block')], U.num(r[ci('Top N')]), c, allMeasures);
        page.blocks.push(blk);
        page.charts.push({ id: id, block: blk.type === 'top' ? bid + ':top' : bid, style: style, row: style === 'bars-years' ? ids[0] : undefined,
          title: U.text(r[ci('Title')]) || id, caption: U.text(r[ci('Caption')]), measure: ids.join(', '), follows: 'Yes', custom: true });
      });
    }
    if (more.charts.length) pages.push(more);
    return pages;
  }

  return { ROLES: ROLES, fromDictionary: fromDictionary, register: register, applySettings: applySettings, list: list, measures: measures,
    measureRows: measureRows, addToPages: addToPages, STYLES: STYLES, slug: slug };
})();
