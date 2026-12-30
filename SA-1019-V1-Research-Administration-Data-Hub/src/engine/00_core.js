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

  /** Several people in one cell, one per line or separated by semicolons, as "Name; Name" (each once). A comma can be part of a name. */
  function names(v) {
    var seen = {};
    return String(v === null || v === undefined ? '' : v).split(/[\r\n;|]+/).map(function (x) { return text(x).replace(/\s+/g, ' '); }).filter(function (x) {
      var k = x.toLowerCase();
      if (!x || seen[k]) return false;
      return (seen[k] = true);
    }).join('; ');
  }

  /** Normalise a header or name for matching: lower case, single spaces, no punctuation differences. */
  function key(v) {
    return text(v).toLowerCase().replace(/[\s_]+/g, ' ').replace(/[^\w ]+/g, '').trim();
  }

  /** A file name or file-name text for matching: lower case, with spaces, underscores and hyphens treated alike. */
  function nameKey(v) { return text(v).toLowerCase().replace(/[\s_\-]+/g, ' '); }

  /**
   * Parse a number from text such as "$1,234.50", "(200)", "$(200.00)", "-$5" or "1.2E+3". Accounting formats write
   * a credit as "$(4,220.00)" and zero as "$ -". Returns null when it is not a number.
   */
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = text(v);
    if (!s) return null;
    if (/^-?\s*\$\s*-+$/.test(s)) return 0;
    var neg = /^[-$\s]*\(.*\)$/.test(s);
    s = s.replace(/[()$,\s]/g, '');
    if (s === '' || s === '-') return null;
    var n = Number(s);
    if (!isFinite(n)) return null;
    return neg ? -Math.abs(n) : n;
  }

  /** A spreadsheet error left in an export by a lookup (#N/A, #REF! and so on). */
  function isError(v) { return /^#(N\/A|REF!|VALUE!|NAME\?|DIV\/0!|NUM!|NULL!|ERROR!)$/i.test(text(v)); }

  /** The date in a file name ("Awards_06-30-2026.csv", "Awards 2026-06-30.csv"), or null. */
  function nameDate(name) {
    var s = text(name), m;
    if ((m = /(?:^|\D)(20\d{2})[-_. ](\d{1,2})[-_. ](\d{1,2})(?!\d)/.exec(s))) return mk(+m[1], +m[2] - 1, +m[3]);
    if ((m = /(?:^|\D)(\d{1,2})[-_. ](\d{1,2})[-_. ](20\d{2})(?!\d)/.exec(s))) return mk(+m[3], +m[1] - 1, +m[2]);
    return null;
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

  /** A date with its time of day, from a Date, "2026-01-31 14:05", "1/31/2026 2:05 PM" or a spreadsheet serial; or null. */
  function dateTime(v) {
    if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v.getTime()) || v.getFullYear() < 1900 ? null : new Date(v.getTime());
    var d = date(v);
    if (!d) return null;
    var mins = 0, secs = 0;
    if (typeof v === 'number') { secs = Math.round((v - Math.floor(v)) * 86400); }
    else {
      var m = /[T ](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*([AaPp])?/.exec(text(v));
      if (m) {
        var h = +m[1];
        if (m[4]) h = h % 12 + (/p/i.test(m[4]) ? 12 : 0);
        mins = h * 60 + +m[2]; secs = +(m[3] || 0);
      }
    }
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, mins, secs);
  }

  /** Business days from a to b, not counting a, counting b; weekends and holidays (yyyy-mm-dd strings) skipped. */
  function businessDaysBetween(a, b, holidays) {
    var set = {};
    (holidays || []).forEach(function (h) { var d = date(h); if (d) set[iso(d)] = true; });
    var sign = 1, from = a, to = b;
    if (daysBetween(a, b) < 0) { sign = -1; from = b; to = a; }
    // Whole weeks have five weekdays; count the days left over, then take off the holidays that fall on weekdays.
    var total = daysBetween(from, to), n = Math.floor(total / 7) * 5, start = from.getDay();
    for (var i = 1; i <= total % 7; i++) { var w = (start + i) % 7; if (w !== 0 && w !== 6) n++; }
    Object.keys(set).forEach(function (k) {
      var h = date(k), wd = h.getDay();
      if (wd !== 0 && wd !== 6 && daysBetween(from, h) > 0 && daysBetween(h, to) >= 0) n--;
    });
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

  /**
   * The base number of an identifier. Systems number their records differently, so Settings says how:
   *   parts = 1  4015732-SP01 → 4015732 (InfoEd, Kuali); parts = 2  26-0001-P0001 → 26-0001 (Cayuse); parts = 0  the whole ID;
   *   length > 0 the first characters, whatever they are. Parts are separated by "-" or ".".
   */
  var ID_RULE = { parts: 1, length: 0 };
  function setIdRule(parts, length) { ID_RULE = { parts: Math.max(0, Math.min(3, Math.round(Number(parts)) || 0)), length: Math.max(0, Math.round(Number(length)) || 0) }; }
  function baseId(v, rule) {
    var s = text(v), r = rule || ID_RULE;
    if (r.length > 0) return s.slice(0, r.length);
    if (!r.parts) return s;
    for (var i = 0, n = 0; i < s.length; i++) if ((s.charAt(i) === '-' || s.charAt(i) === '.') && ++n === r.parts) return s.slice(0, i) || s;
    return s;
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

  /** Is a value on a Settings list? A whole entry, or containing an entry of five or more letters (as the ON_LIST formulas do). */
  function onList(v, list) {
    var s = text(v).toLowerCase();
    return !!s && (list || []).some(function (x) { var t = text(x).toLowerCase(); return t && (s === t || (t.length > 4 && s.indexOf(t) >= 0)); });
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  return { text: text, names: names, key: key, nameKey: nameKey, num: num, isError: isError, nameDate: nameDate, date: date, dateTime: dateTime, setIdRule: setIdRule, daysBetween: daysBetween, businessDaysBetween: businessDaysBetween,
    iso: iso, median: median, baseId: baseId, colLetter: colLetter, sheetRef: sheetRef, onList: onList, clone: clone };
})();
