/**
 * Research Administration Data Hub — platform-neutral engine.
 *
 * Everything under src/engine is plain JavaScript with no Google or Microsoft calls, so the same
 * code runs in Google Apps Script, in Node (tests) and, later, in the Excel edition.
 * The build step (tools/build.js) joins these files, in name order, into dist/google/Engine.gs.
 *
 * All engine code hangs off one global object, Engine, so nothing collides with the platform files.
 */
var Engine = Engine || {};

Engine.VERSION = '1.0.0';

Engine.util = (function () {
  /** Trim a value to text; null and undefined become ''. */
  function text(v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/\u00a0/g, ' ').trim();
  }

  /** Normalise a header or name for matching: lower case, single spaces, no punctuation differences. */
  function key(v) {
    return text(v).toLowerCase().replace(/[\s_]+/g, ' ').replace(/[^\w ]+/g, '').trim();
  }

  /** A file name or file-name text for matching: lower case, with spaces, underscores and hyphens treated alike. */
  function nameKey(v) { return text(v).toLowerCase().replace(/[\s_\-]+/g, ' '); }

  /** Parse a number from text such as "$1,234.50", "(200)" or "1.2E+3". Returns null when not a number. */
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = text(v);
    if (!s) return null;
    var neg = /^\(.*\)$/.test(s);
    s = s.replace(/[()$,\s]/g, '');
    if (s === '' || s === '-') return null;
    var n = Number(s);
    if (!isFinite(n)) return null;
    return neg ? -n : n;
  }

  /**
   * Parse a date from a Date, an ISO string, a US date (M/D/YYYY), "D-Mon-YY" or a spreadsheet serial.
   * Returns a Date at local midnight, or null.
   */
  var MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  function date(v) {
    if (v === null || v === undefined || v === '') return null;
    if (Object.prototype.toString.call(v) === '[object Date]') {
      return isNaN(v.getTime()) ? null : new Date(v.getFullYear(), v.getMonth(), v.getDate());
    }
    if (typeof v === 'number') {
      if (v < 1 || v > 2958465) return null;
      var ms = Math.round((v - 25569) * 86400000);
      var u = new Date(ms);
      return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate());
    }
    var s = text(v);
    var m;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return mk(+m[1], +m[2] - 1, +m[3]);
    if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(s))) return mk(yr(+m[3]), +m[1] - 1, +m[2]);
    if ((m = /^(\d{1,2})-([A-Za-z]{3})[A-Za-z]*-(\d{2,4})/.exec(s))) {
      var mo = MONTHS[m[2].toLowerCase()];
      return mo === undefined ? null : mk(yr(+m[3]), mo, +m[1]);
    }
    if ((m = /^([A-Za-z]{3})[A-Za-z]*[- ](\d{2,4})$/.exec(s))) {
      var mo2 = MONTHS[m[1].toLowerCase()];
      return mo2 === undefined ? null : mk(yr(+m[2]), mo2, 1);
    }
    return null;
  }
  function yr(y) { return y < 100 ? (y < 70 ? 2000 + y : 1900 + y) : y; }
  function mk(y, mo, d) {
    var dt = new Date(y, mo, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo || dt.getDate() !== d) return null;
    if (y < 1900) return null; // placeholder dates such as 0002-12-02 count as blank
    return dt;
  }

  /** Whole calendar days from a to b (b − a). */
  function daysBetween(a, b) {
    var x = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    var y = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((y - x) / 86400000);
  }

  /** Business days from a to b, not counting a, counting b; weekends and holidays (yyyy-mm-dd strings) skipped. */
  function businessDaysBetween(a, b, holidays) {
    var set = {};
    (holidays || []).forEach(function (h) { var d = date(h); if (d) set[iso(d)] = true; });
    var sign = 1, from = a, to = b;
    if (daysBetween(a, b) < 0) { sign = -1; from = b; to = a; }
    var n = 0, d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
    while (daysBetween(d, to) >= 0) {
      var w = d.getDay();
      if (w !== 0 && w !== 6 && !set[iso(d)]) n++;
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    }
    return sign * n;
  }

  function iso(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function pad(n) { return n < 10 ? '0' + n : String(n); }

  /** Median of numbers (null when empty). */
  function median(xs) {
    var a = xs.filter(function (x) { return typeof x === 'number' && isFinite(x); }).sort(function (p, q) { return p - q; });
    if (!a.length) return null;
    var h = Math.floor(a.length / 2);
    return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2;
  }

  /** The "base" of an identifier: text before the first "-" or "." (4015732-SP01 → 4015732). */
  function baseId(v) {
    var s = text(v);
    var m = /^[^-.]+/.exec(s);
    return m ? m[0] : s;
  }

  /** Column letter for a 1-based column number. */
  function colLetter(n) {
    var s = '';
    while (n > 0) { var r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }

  /** Quote a sheet name for a formula reference. */
  function sheetRef(name) {
    return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : "'" + String(name).replace(/'/g, "''") + "'";
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  return { text: text, key: key, nameKey: nameKey, num: num, date: date, daysBetween: daysBetween, businessDaysBetween: businessDaysBetween,
    iso: iso, median: median, baseId: baseId, colLetter: colLetter, sheetRef: sheetRef, clone: clone };
})();
