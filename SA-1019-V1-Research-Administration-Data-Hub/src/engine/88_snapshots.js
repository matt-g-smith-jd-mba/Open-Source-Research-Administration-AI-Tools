/**
 * Year-end snapshots: the numbers of a fiscal year as they stood when someone closed it.
 *
 * The Data Hub always shows live numbers, so a correction in a source system changes a past year. A snapshot keeps the
 * figures that were reported, for the university and for each college as it was then, and Checks shows what has changed.
 */
Engine.snapshots = (function () {
  var U = Engine.util;
  var TAB = 'Year-End Snapshots';
  var HEADERS = ['Fiscal Year', 'Saved on', 'Measure ID', 'Measure', 'Level', 'College Code', 'College Name', 'Value', 'Saved by'];
  var MEASURES = ['sub_count', 'sub_amount', 'pre_count', 'sub_awarded', 'sub_decided', 'sub_undecided', 'sub_success', 'awd_amount', 'awd_count', 'awd_new', 'exp_total', 'exp_direct', 'exp_indirect', 'exp_rate', 'exp_costshare'];
  /** The ones Checks compares: plain counts and sums, one formula each. */
  var CHECKED = ['sub_count', 'sub_amount', 'awd_amount', 'awd_count', 'exp_total', 'exp_costshare'];

  function test(fl, v) {
    var a = U.text(v), b = fl.value, na = Number(a), nb = Number(b), num = a !== '' && b !== '' && isFinite(na) && isFinite(nb);
    switch (fl.op) {
      case '=': return num ? na === nb : a.toLowerCase() === b.toLowerCase();
      case '<>': return num ? na !== nb : a.toLowerCase() !== b.toLowerCase();
      case '>': return num && na > nb; case '<': return num && na < nb;
      case '>=': return num && na >= nb; case '<=': return num && na <= nb;
    }
    return false;
  }

  /** One measure for a whole fiscal year, from tab values. tabs: { name: [header, ...rows] }; college '' = the university. */
  function value(id, all, tabs, fy, college) {
    var m = all[id];
    if (!m) return null;
    if (m.agg === 'Ratio') {
      var num = value(/^=/.test(m.value) ? m.value.slice(1) : Engine.measures.NUMERATOR[id], all, tabs, fy, college), den = value(m.second, all, tabs, fy, college);
      return den ? num / den : '';
    }
    var v = tabs[m.dataset] || [], extra = m.agg === 'Sum' && m.second ? value(m.second, all, tabs, fy, college) || 0 : 0;
    if (v.length < 2) return extra;
    var h = v[0].map(String), at = function (n) { return h.indexOf(n); }, y = at(m.yearField), cc = at('College Code'), x = at(m.value), fs = Engine.measures.parseFilters(m.filters);
    var rows = v.slice(1).filter(function (r) {
      return Number(r[y]) === fy && (!college || U.text(r[cc]) === college) && fs.every(function (f) { return test(f, r[at(f.field)]); });
    });
    if (m.agg === 'Count') return rows.filter(function (r) { return U.text(r[x]) !== ''; }).length;
    var nums = rows.map(function (r) { return r[x]; }).filter(function (n) { return typeof n === 'number'; });
    if (m.agg === 'Median') return nums.length ? U.median(nums) : '';
    return Math.round((nums.reduce(function (s, n) { return s + n; }, 0) + extra) * 100) / 100;
  }

  /** The rows of a new snapshot. colleges: [{ code, name }]. */
  function take(fy, all, tabs, colleges, savedOn, who) {
    var out = [];
    MEASURES.forEach(function (id) {
      if (!all[id]) return;
      [{ code: '', name: '' }].concat(colleges).forEach(function (c) {
        var v = value(id, all, tabs, fy, c.code);
        out.push([fy, savedOn, id, all[id].name, c.code ? 'College' : 'University', c.code, c.name, v === null ? '' : v, who || '']);
      });
    });
    return out;
  }

  /** The latest snapshot of each year: { fy: { id: value } }, university level only. */
  function latest(rows) {
    var out = {}, when = {};
    if (!rows || rows.length < 2) return out;
    var h = rows[0].map(String), at = function (n) { return h.indexOf(n); };
    rows.slice(1).forEach(function (r) {
      if (U.text(r[at('Level')]) !== 'University') return;
      var fy = Number(r[at('Fiscal Year')]), d = U.dateTime(r[at('Saved on')]), t = d ? d.getTime() : 0;
      if (!fy) return;
      if (!out[fy] || t > when[fy]) { out[fy] = {}; when[fy] = t; }
      if (t === when[fy]) out[fy][U.text(r[at('Measure ID')])] = Number(r[at('Value')]);
    });
    return out;
  }

  return { TAB: TAB, HEADERS: HEADERS, MEASURES: MEASURES, CHECKED: CHECKED, value: value, take: take, latest: latest };
})();
