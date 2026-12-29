/**
 * Formula writing.
 *
 * Templates (see model.js) become real formulas here. The platform switch ("google" or "excel") is the
 * only place the two spreadsheet programs differ; both get plain row-by-row formulas and SUMIFS-style
 * block formulas, never QUERY, so a workbook built for one opens correctly in the other.
 */
Engine.formulas = (function () {
  var U = Engine.util;

  /** Named range for a setting. */
  function settingName(id) { return 'CFG_' + id; }

  /**
   * A layout says where every field lives: { tabName: [header, header, ...] }.
   * Returns helpers to find a field's column letter and whole-column reference.
   */
  function layout(tabs) {
    var idx = {};
    Object.keys(tabs).forEach(function (t) {
      idx[t] = {};
      tabs[t].forEach(function (h, i) { idx[t][h] = i + 1; });
    });
    function col(tab, field) {
      var n = idx[tab] && idx[tab][field];
      if (!n) throw new Error('No column "' + field + '" on tab "' + tab + '".');
      return U.colLetter(n);
    }
    function has(tab, field) { return !!(idx[tab] && idx[tab][field]); }
    function range(tab, field) {
      var c = col(tab, field);
      return U.sheetRef(tab) + '!$' + c + ':$' + c;
    }
    return { col: col, has: has, range: range, tabs: tabs };
  }

  /**
   * Expand a template for one row of a tab.
   *   [[Field]]      → C5 (same tab, same row)
   *   {{Tab|Field}}  → 'Tab'!$C:$C
   *   <<setting>>    → CFG_setting
   */
  function expand(template, tab, row, L) {
    var out = String(template);
    out = out.replace(/\{\{([^|}]+)\|([^}]+)\}\}/g, function (m, t, fld) { return L.range(t.trim(), fld.trim()); });
    out = out.replace(/\[\[([^\]]+)\]\]/g, function (m, fld) { return L.col(tab, fld.trim()) + row; });
    out = out.replace(/<<([^>]+)>>/g, function (m, id) { return settingName(id.trim()); });
    return out;
  }

  /** Fields a template reads on its own row (to order calculated columns). */
  function rowDeps(template) {
    var out = [], m, re = /\[\[([^\]]+)\]\]/g;
    while ((m = re.exec(template))) if (out.indexOf(m[1].trim()) < 0) out.push(m[1].trim());
    return out;
  }

  /** Tabs a template reads (to order the tabs' calculation). */
  function tabDeps(template) {
    var out = [], m, re = /\{\{([^|}]+)\|/g;
    while ((m = re.exec(template))) if (out.indexOf(m[1].trim()) < 0) out.push(m[1].trim());
    return out;
  }

  /** Spreadsheet text literal. */
  function str(v) { return '"' + String(v).replace(/"/g, '""') + '"'; }

  /** A criterion that matches exactly this text, with wildcards escaped. */
  function exact(v) {
    var s = String(v);
    if (s === '') return '""';
    return str('=' + s.replace(/[~*?]/g, '~$&'));
  }

  /** SUMIFS / COUNTIFS / AVERAGEIFS with [range, criterion] pairs. */
  function ifs(fn, valueRange, pairs) {
    var args = valueRange ? [valueRange] : [];
    pairs.forEach(function (p) { args.push(p[0], p[1]); });
    return fn + '(' + args.join(',') + ')';
  }

  /**
   * Median of the values matching conditions. Both platforms support FILTER now; IFERROR keeps empty sets blank.
   * conds: array of boolean expressions over whole columns, e.g. ["'Awards'!$Q:$Q=2026"].
   */
  function medianIf(valueRange, conds, platform) {
    var body = 'MEDIAN(FILTER(' + valueRange + ',' + conds.map(function (c) { return '(' + c + ')'; }).join('*') + '))';
    return 'IFERROR(' + body + ',"")';
  }

  return { settingName: settingName, layout: layout, expand: expand, rowDeps: rowDeps, tabDeps: tabDeps, str: str,
    exact: exact, ifs: ifs, medianIf: medianIf };
})();
