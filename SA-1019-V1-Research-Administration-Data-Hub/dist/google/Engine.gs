// Built from src/engine by tools/build.js. Edit the source, not this file.

// ---- 00_core.js ----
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


// ---- 10_settings.js ----
/**
 * Settings: every institution choice lives on the Settings tab as one row (Setting, Value, What it does).
 * The engine reads them through Engine.settings.parse(rows) and always gets a complete object back,
 * with defaults for anything left blank.
 */
Engine.settings = (function () {
  var U = Engine.util;

  /**
   * id: the key code uses; name: the label on the Settings tab; type: text | number | month | yesno | list | color | url;
   * group: the Set up panel section it belongs to.
   */
  var DEFS = [
    { id: 'institutionName', name: 'Institution name', type: 'text', def: 'Example University', group: 'Branding',
      help: 'Shown in the dashboard header, page headlines and the AI copy.' },
    { id: 'officeName', name: 'Office name', type: 'text', def: 'Office of Research Administration', group: 'Branding',
      help: 'Shown under the institution name.' },
    { id: 'contact', name: 'Contact for questions', type: 'text', def: '', group: 'Branding',
      help: 'An email address or team name. The assistant tells users to contact it.' },
    { id: 'logoUrl', name: 'Logo link', type: 'url', def: '', group: 'Branding',
      help: 'A public link to a PNG or SVG logo, or a Drive file ID. Leave blank for no logo.' },
    { id: 'brandColor', name: 'Brand color', aliases: ['Brand colour'], type: 'color', def: '#332288', group: 'Branding',
      help: 'Used for the header, buttons and the first chart series. Type a HEX value (#0033A0) or RGB (0, 51, 160) from your brand guide; Pantone numbers are print inks, so use the screen value the guide lists beside them.' },
    { id: 'accentColor', name: 'Second brand color', type: 'color', def: '', allowBlank: true, group: 'Branding',
      help: 'Optional, for two-color brands. Shown in the header stripe, tab and tile accents, and as the second chart series when it stays distinct for color-blind readers. Use the screen (HEX or RGB) value from your brand guide.' },
    { id: 'currentYearColor', name: 'Current-year color', aliases: ['Current-year colour'], type: 'color', def: '#332288', group: 'Branding',
      help: 'Charts draw the current fiscal year in this color and earlier years in lighter tints of it.' },

    { id: 'fyStartMonth', name: 'Fiscal year starts in', type: 'month', def: 7, group: 'Fiscal year', options: [7, 10, 1],
      help: 'July (July 1 – June 30), October (October 1 – September 30) or January (January 1 – December 31).' },
    { id: 'firstFiscalYear', name: 'First fiscal year to load', type: 'firstyear', def: 'Auto', group: 'Fiscal year',
      help: 'Auto = one year before the years shown, moving on by itself each fiscal year. Or type a year such as 2021. Earlier submissions are skipped.' },
    { id: 'yearsShown', name: 'Fiscal years shown', type: 'number', def: 5, group: 'Fiscal year',
      help: 'The current year and the years before it, oldest first.' },
    { id: 'asOf', name: 'As-of date', type: 'asof', def: 'Today', group: 'Fiscal year',
      help: 'Today, or a fixed date such as 2026-06-30 to check the Data Hub against a report from that day. Active awards, ending soon, pace and service levels use it.' },
    { id: 'loadHistory', name: 'Load earlier award history', type: 'yesno', def: 'Yes', group: 'Fiscal year',
      help: 'Yes = awards and expenditures from before the first fiscal year are loaded too, so each award\'s budget, spending, sponsor, and PI are as complete as possible. They are never charted by year.' },

    { id: 'researchProgramTypes', name: 'Research program types', type: 'list', def: 'Research-Basic, Research-Applied, Research-Development', group: 'Counting rules',
      help: 'Program types grouped as Research (the HERD Survey grouping). Separate with commas.' },
    { id: 'faCategories', name: 'Indirect cost categories', type: 'list', def: 'Facilities and Administration, F&A, Indirect Costs', group: 'Counting rules',
      help: 'Expenditure categories that are indirect (F&A) costs. Every other category is direct.' },
    { id: 'costShareText', name: 'Cost share fund text', type: 'text', def: 'Cost Share', group: 'Counting rules',
      help: 'When projects have no Cost Share column, a fund whose description contains this text is cost share.' },
    { id: 'closedProjectStatuses', name: 'Closed project statuses', type: 'list', def: 'Closed', group: 'Counting rules',
      help: 'Used with a Projects export: project statuses that mean closed after the final invoice. An award is closed when all its projects are; cost share projects are not considered.' },
    { id: 'cancelledProjectStatuses', name: 'Canceled project statuses', aliases: ['Cancelled project statuses'], type: 'list', def: 'Cancelled, Canceled', group: 'Counting rules',
      help: 'Canceled projects are ignored when deciding whether an award is closed.' },
    { id: 'idParts', name: 'Parts in a base number', type: 'number', def: 1, group: 'Counting rules', options: [1, 2, 3, 0],
      help: 'How many parts of a proposal ID, separated by "-" or ".", make up the number that its supplements and continuations share. 1: 4015732-01 belongs to 4015732 (InfoEd, Kuali). 2: 26-0001-P0001 belongs to 26-0001 (Cayuse). 0: the whole ID. An ID with its own line on the ID List always stays separate.' },
    { id: 'idLength', name: 'Characters in a base number', type: 'number', def: 0, group: 'Counting rules',
      help: 'Only when IDs have no separators: how many characters at the start make up the base number. 0 = use the parts above.' },
    { id: 'sameIds', name: 'Award numbers can equal proposal IDs', type: 'yesno', def: 'No', group: 'Counting rules',
      help: 'Yes when your two systems use the same number for the same award. Used after the ID List, to link spending to awards when there is no Projects export.' },

    { id: 'endingSoonDays', name: 'Ending soon windows (days)', type: 'list', def: '30, 60, 90', group: 'Portfolio health',
      help: 'The windows you can choose on the Awards ending soon table. The three tiles are fixed at 30, 60 and 90 days; to change one, edit its Filters on the Measures tab.' },
    { id: 'burnTolerance', name: 'Spending pace tolerance (points)', type: 'number', def: 15, group: 'Portfolio health',
      help: 'An active award is on pace when its % of budget spent is within this many percentage points of its % of time elapsed. Above that it is Ahead of time; below it, Behind on spending. Example with 15: at 40% of the time, on pace is 25% to 55% spent.' },
    { id: 'underspendMinimum', name: 'Ignore balances under ($)', type: 'number', def: 100, group: 'Portfolio health',
      help: 'On closed awards, an unspent or overspent amount smaller than this counts as zero.' },

    { id: 'businessDays', name: 'Count business days', type: 'yesno', def: 'No', group: 'Service levels',
      help: 'No = calendar days (default). Yes = weekdays only, skipping the holiday list. Applies to every service level.' },
    { id: 'holidays', name: 'Holiday list', type: 'list', def: '', group: 'Service levels',
      help: 'Dates (yyyy-mm-dd) skipped when counting business days. Separate with commas.' },
    { id: 'agingBuckets', name: 'Aging buckets (days)', type: 'list', def: '15, 30, 60', group: 'Service levels',
      help: 'Upper limits of the age groups: 0–15, 16–30, 31–60 and over 60 days.' },

    { id: 'dataFolder', name: 'Exports folder', type: 'url', def: '', group: 'Data',
      help: 'The Drive folder (link or ID) holding the exports. Each dataset can name its own folder below.' },
    { id: 'file_idlist', name: 'ID List file name contains', type: 'text', def: 'ID List', allowBlank: true, group: 'Data', dataset: 'idlist',
      help: 'The newest file in the exports folder whose name contains this text is loaded as ID List. Leave blank if you do not use it.' },
    { id: 'folder_idlist', name: 'ID List folder', type: 'url', def: '', group: 'Data', dataset: 'idlist',
      help: 'Optional: a different Drive folder for ID List. Blank = the exports folder.' },
    { id: 'preset_idlist', name: 'ID List preset', type: 'text', def: 'id-list', group: 'Data', dataset: 'idlist',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'file_awards', name: 'Awards file name contains', type: 'text', def: 'Award', allowBlank: true, group: 'Data', dataset: 'awards',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Awards.' },
    { id: 'folder_awards', name: 'Awards folder', type: 'url', def: '', group: 'Data', dataset: 'awards',
      help: 'Optional: a different Drive folder for Awards. Blank = the exports folder.' },
    { id: 'preset_awards', name: 'Awards preset', type: 'text', def: 'infoed-awards', group: 'Data', dataset: 'awards',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'file_submissions', name: 'Submissions file name contains', type: 'text', def: 'Submission', allowBlank: true, group: 'Data', dataset: 'submissions',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Submissions.' },
    { id: 'folder_submissions', name: 'Submissions folder', type: 'url', def: '', group: 'Data', dataset: 'submissions',
      help: 'Optional: a different Drive folder for Submissions. Blank = the exports folder.' },
    { id: 'preset_submissions', name: 'Submissions preset', type: 'text', def: 'infoed-submissions', group: 'Data', dataset: 'submissions',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'file_expenditures', name: 'Expenditures file name contains', type: 'text', def: 'Expenditure', allowBlank: true, group: 'Data', dataset: 'expenditures',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Expenditures.' },
    { id: 'folder_expenditures', name: 'Expenditures folder', type: 'url', def: '', group: 'Data', dataset: 'expenditures',
      help: 'Optional: a different Drive folder for Expenditures. Blank = the exports folder.' },
    { id: 'preset_expenditures', name: 'Expenditures preset', type: 'text', def: 'oracle-expenditures', group: 'Data', dataset: 'expenditures',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'file_projects', name: 'Projects file name contains', type: 'text', def: 'Project', allowBlank: true, group: 'Data', dataset: 'projects',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Projects.' },
    { id: 'folder_projects', name: 'Projects folder', type: 'url', def: '', group: 'Data', dataset: 'projects',
      help: 'Optional: a different Drive folder for Projects. Blank = the exports folder.' },
    { id: 'preset_projects', name: 'Projects preset', type: 'text', def: 'oracle-projects', group: 'Data', dataset: 'projects',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'file_orgmap', name: 'Org Map file name contains', type: 'text', def: 'Org Map', allowBlank: true, group: 'Data', dataset: 'orgmap',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Org Map.' },
    { id: 'folder_orgmap', name: 'Org Map folder', type: 'url', def: '', group: 'Data', dataset: 'orgmap',
      help: 'Optional: a different Drive folder for Org Map. Blank = the exports folder.' },
    { id: 'preset_orgmap', name: 'Org Map preset', type: 'text', def: 'org-map', group: 'Data', dataset: 'orgmap',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'tab_orgmap', name: 'Org Map tab', type: 'text', def: 'Department', allowBlank: true, group: 'Data', dataset: 'orgmap',
      help: 'When the Org Map file is a spreadsheet with several tabs, the name of the tab to read. The first tab is used if there is none with this name.' },
    { id: 'collegeLevel', name: 'College level in the hierarchy', type: 'number', def: 4, group: 'Data', dataset: 'orgmap',
      help: 'Only when the Org Map file is an indented hierarchy: the level that is the college or division, counting the top as 1.' },
    { id: 'file_funds', name: 'Fund List file name contains', type: 'text', def: 'Fund', allowBlank: true, group: 'Data', dataset: 'funds',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Fund List. Leave blank if you do not use it.' },
    { id: 'folder_funds', name: 'Fund List folder', type: 'url', def: '', group: 'Data', dataset: 'funds',
      help: 'Optional: a different Drive folder for Fund List. Blank = the exports folder.' },
    { id: 'preset_funds', name: 'Fund List preset', type: 'text', def: 'fund-list', group: 'Data', dataset: 'funds',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'file_statuses', name: 'Statuses file name contains', type: 'text', def: 'Statuses', allowBlank: true, group: 'Data', dataset: 'statuses',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Statuses, Workflows and Types (one spreadsheet with three tabs). It decides what counts.' },
    { id: 'folder_statuses', name: 'Statuses folder', type: 'url', def: '', group: 'Data', dataset: 'statuses',
      help: 'Optional: a different Drive folder for Statuses. Blank = the exports folder.' },
    { id: 'preset_statuses', name: 'Statuses preset', type: 'text', def: 'statuses', group: 'Data', dataset: 'statuses',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'file_history', name: 'Status History file name contains', type: 'text', def: 'Status History', allowBlank: true, group: 'Data', dataset: 'history',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Status History. Leave blank if you do not use it.' },
    { id: 'folder_history', name: 'Status History folder', type: 'url', def: '', group: 'Data', dataset: 'history',
      help: 'Optional: a different Drive folder for Status History. Blank = the exports folder.' },
    { id: 'preset_history', name: 'Status History preset', type: 'text', def: 'status-history', group: 'Data', dataset: 'history',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'historyFile', name: 'Status History file holds', type: 'text', def: 'Full history', group: 'Data', dataset: 'history', options: ['Full history', 'Current status only'],
      help: '"Full history" = every status each record has had; each file replaces the last. "Current status only" = one row per record; the Data Hub adds each change it sees, so the history builds up from the first load.' },
    { id: 'file_costshare', name: 'Cost Share file name contains', type: 'text', def: 'Cost Share', allowBlank: true, group: 'Data', dataset: 'costshare',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Cost Share. Leave blank if you do not use it.' },
    { id: 'folder_costshare', name: 'Cost Share folder', type: 'url', def: '', group: 'Data', dataset: 'costshare',
      help: 'Optional: a different Drive folder for Cost Share. Blank = the exports folder.' },
    { id: 'preset_costshare', name: 'Cost Share preset', type: 'text', def: 'oracle-cost-share', group: 'Data', dataset: 'costshare',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'dashboardYear', name: 'Dashboard fiscal year', type: 'text', def: 'Current', group: 'Dashboard',
      help: '"Current" follows the latest data. A year such as 2026 pins the dashboard to that year.' },
    { id: 'refreshHour', name: 'Daily refresh hour', type: 'number', def: 6, group: 'Schedule',
      help: 'Hour of the day (0–23, the Sheet\'s time zone) for the morning load and refresh.' },
    { id: 'dashboardUrl', name: 'Dashboard link', type: 'url', def: '', group: 'Dashboard',
      help: 'The web app link from Deploy › New deployment. Shown on Start Here and given to the assistant.' },
    { id: 'assistantUrl', name: 'Assistant link', type: 'url', def: '', group: 'Dashboard',
      help: 'Optional: where people open the AI assistant that reads the AI copy.' },
    { id: 'aiCopy', name: 'Write the AI copy', type: 'yesno', def: 'Yes', group: 'Dashboard',
      help: 'Yes = after each load and refresh, write the values-only AI copy that the Data Hub Assistant answers from.' },
    { id: 'aiCopyFile', name: 'AI copy file', type: 'url', def: '', group: 'Dashboard', allowBlank: true,
      help: 'Filled in the first time the AI copy is written (next to this Data Hub). Share that file, view only, with the people or assistant who use it.' },
    { id: 'sampleData', name: 'Sample data loaded', type: 'yesno', def: 'No', group: 'Internal',
      help: 'Yes while the made-up sample data is in this copy. The first real load replaces it and clears sample history.' },
    { id: 'releaseRepo', name: 'Update source', type: 'text', def: 'matt-g-smith-jd-mba/Open-Source-Research-Administration-AI-Tools', group: 'Updates',
      help: 'GitHub repository checked by "Check for updates".' }
  ];

  var BY_ID = {}, BY_NAME = {};
  DEFS.forEach(function (d) { BY_ID[d.id] = d; BY_NAME[U.key(d.name)] = d; (d.aliases || []).forEach(function (a) { BY_NAME[U.key(a)] = d; }); });

  function coerce(d, raw) {
    var s = U.text(raw);
    if (s === '') return d.allowBlank ? (d.type === 'list' ? [] : '') : defaultValue(d);
    switch (d.type) {
      case 'number': { var n = U.num(s); return n === null ? defaultValue(d) : n; }
      case 'month': {
        var mn = U.num(s);
        if (mn === null) {
          var names = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
          var i = names.indexOf(s.toLowerCase().split(/[\s(]/)[0]);
          mn = i >= 0 ? i + 1 : null;
        }
        return mn >= 1 && mn <= 12 ? mn : defaultValue(d);
      }
      case 'yesno': return /^(y|yes|true|1)$/i.test(s);
      case 'firstyear': { var fy = U.num(s); return fy !== null && fy > 1900 ? fy : 'Auto'; }
      case 'asof': return U.date(raw) || U.date(s) || ''; // '' = today
      case 'list': return s.split(/\s*[,;\n]\s*/).map(U.text).filter(Boolean);
      case 'color': { var c = Engine.colors.parse(s); return typeof c === 'string' ? c : (d.allowBlank ? '' : defaultValue(d)); }
      default: return s;
    }
  }

  function defaultValue(d) {
    if (d.type === 'yesno') return /^y/i.test(d.def);
    if (d.type === 'asof') return '';
    if (d.type === 'list') return U.text(d.def) ? String(d.def).split(/\s*,\s*/) : [];
    return d.def;
  }

  /** rows: [[Setting, Value, ...], ...] (header optional). Unknown rows are kept under .extra. */
  function parse(rows) {
    var out = {}, extra = {}, canonical = {};
    DEFS.forEach(function (d) { out[d.id] = defaultValue(d); });
    (rows || []).forEach(function (r) {
      if (!r || r.length < 2) return;
      var d = BY_NAME[U.key(r[0])] || BY_ID[U.text(r[0])];
      if (d) {
        // A row under the current name always wins over a row under an old name (such as "Brand colour").
        var isCanonical = U.key(r[0]) === U.key(d.name) || U.text(r[0]) === d.id;
        if (isCanonical || !canonical[d.id]) out[d.id] = coerce(d, r[1]);
        if (isCanonical) canonical[d.id] = true;
      } else if (U.text(r[0]) && U.key(r[0]) !== 'setting') extra[U.text(r[0])] = r[1];
    });
    out.extra = extra;
    // The Statuses document is one spreadsheet with three tabs, so its other two tabs come from the same file.
    Engine.model.DATASETS.forEach(function (d) {
      if (!d.from) return;
      ['file_', 'folder_'].forEach(function (k) { out[k + d.id] = out[k + d.from]; });
      out['preset_' + d.id] = d.id;
    });
    Engine.model.DATASETS.forEach(function (d) { if (d.fileTab) out['tab_' + d.id] = d.fileTab; });
    out.joinOnBase = out.idParts > 0 || out.idLength > 0;
    U.setIdRule(out.idParts, out.idLength);
    out.historyCurrentOnly = /current/i.test(out.historyFile);
    // "Auto" becomes a year here, so everything else can treat the first fiscal year as a number.
    out.firstFiscalYearAuto = out.firstFiscalYear === 'Auto';
    if (out.firstFiscalYearAuto) out.firstFiscalYear = Engine.fiscal.year(out.asOf || new Date(), out.fyStartMonth) - out.yearsShown;
    return out;
  }

  /** The rows a fresh Settings tab starts with. */
  function templateRows() {
    var rows = [['Setting', 'Value', 'What it does', 'Section']];
    DEFS.forEach(function (d) { rows.push([d.name, d.def, d.help, d.group]); });
    return rows;
  }

  /** The setting a Settings row belongs to (by its current or an old name), or null. */
  function defFor(name) { return BY_NAME[U.key(name)] || BY_ID[U.text(name)] || null; }

  return { DEFS: DEFS, parse: parse, templateRows: templateRows, byId: BY_ID, defFor: defFor };
})();


// ---- 20_fiscal.js ----
/**
 * Fiscal years and periods.
 *
 * A fiscal year is named by the calendar year it ends in. With a July start, FY2026 runs from
 * July 1, 2025 to June 30, 2026. Fiscal month 1 is the first month of the fiscal year.
 * Every period compares the same fiscal months across years ("earlier years use the same months").
 */
Engine.fiscal = (function () {
  var MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  var PERIODS = [
    { id: 'ytd', label: 'Year to date' },
    { id: 'full', label: 'Full fiscal year' },
    { id: 'q1', label: 'Q1' }, { id: 'q2', label: 'Q2' }, { id: 'q3', label: 'Q3' }, { id: 'q4', label: 'Q4' },
    { id: 'latest', label: 'Latest month' }
  ];

  function checkStart(start) {
    if (start !== 1 && start !== 7 && start !== 10) throw new Error('Fiscal year must start in January, July or October (got ' + start + ').');
    return start;
  }

  /** Fiscal year of a date. */
  function year(d, start) {
    checkStart(start);
    var m = d.getMonth() + 1;
    return start === 1 ? d.getFullYear() : d.getFullYear() + (m >= start ? 1 : 0);
  }

  /** Fiscal month (1–12) of a date. */
  function month(d, start) {
    checkStart(start);
    return ((d.getMonth() + 1 - start + 12) % 12) + 1;
  }

  /** First day of a fiscal year. */
  function startDate(fy, start) {
    checkStart(start);
    return start === 1 ? new Date(fy, 0, 1) : new Date(fy - 1, start - 1, 1);
  }

  /** Last day of a fiscal year. */
  function endDate(fy, start) {
    var s = startDate(fy, start);
    return new Date(s.getFullYear() + 1, s.getMonth(), 0);
  }

  /** Calendar month index (0–11) of a fiscal month. */
  function calMonth(fm, start) { return (start - 1 + fm - 1) % 12; }

  function monthShort(fm, start) { return MONTH_SHORT[calMonth(fm, start)]; }
  function monthLong(fm, start) { return MONTH_LONG[calMonth(fm, start)]; }

  /** Fiscal months (1–12) a period covers, given the latest fiscal month with data in the current year. */
  function periodMonths(period, throughFm) {
    var all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    switch (period) {
      case 'full': return all;
      case 'q1': return [1, 2, 3];
      case 'q2': return [4, 5, 6];
      case 'q3': return [7, 8, 9];
      case 'q4': return [10, 11, 12];
      case 'latest': return [throughFm];
      default: return all.slice(0, throughFm);
    }
  }

  /** Lowest and highest fiscal month of a period (formulas filter Fiscal Month between them). */
  function periodRange(period, throughFm) {
    var ms = periodMonths(period, throughFm);
    return { from: ms[0], to: ms[ms.length - 1] };
  }

  /** The fiscal years shown, oldest first. */
  function window(currentFy, n) {
    var out = [];
    for (var y = currentFy - (n || 5) + 1; y <= currentFy; y++) out.push(y);
    return out;
  }

  /** The current fiscal year and month implied by the data-through date. */
  function current(dataThrough, start) {
    return { fy: year(dataThrough, start), fm: month(dataThrough, start) };
  }

  /** Is the period still running in the current year (so its label says "to date")? */
  function unfinished(period, dataThrough, start) {
    var cur = current(dataThrough, start);
    var ms = periodMonths(period, cur.fm);
    var lastFm = ms[ms.length - 1];
    if (lastFm > cur.fm) return true;
    if (lastFm < cur.fm) return false;
    // Same month: unfinished unless the data runs to the month's last day.
    var lastDay = new Date(dataThrough.getFullYear(), dataThrough.getMonth() + 1, 0).getDate();
    return dataThrough.getDate() < lastDay;
  }

  function fmtDay(d) { return MONTH_SHORT[d.getMonth()] + ' ' + d.getDate(); }

  /**
   * Label for the current year's period, e.g. "FY2027 to date (Jul 1 – Dec 24)", "Q1 FY2027 (Jul–Sep)",
   * "December 2026 to date".
   */
  function periodLabel(period, dataThrough, start) {
    var cur = current(dataThrough, start);
    var ms = periodMonths(period, cur.fm);
    var open = unfinished(period, dataThrough, start);
    var fy = 'FY' + cur.fy;
    var first = startDate(cur.fy, start);
    var firstOfPeriod = new Date(first.getFullYear(), first.getMonth() + ms[0] - 1, 1);
    var lastOfPeriod = new Date(first.getFullYear(), first.getMonth() + ms[ms.length - 1], 0);
    var endShown = open && dataThrough < lastOfPeriod ? dataThrough : lastOfPeriod;
    if (period === 'latest') {
      return monthLong(cur.fm, start) + ' ' + dataThrough.getFullYear() + (open ? ' to date' : '');
    }
    var span = fmtDay(firstOfPeriod) + ' – ' + fmtDay(endShown);
    if (period === 'ytd') return fy + (open ? ' to date' : ' through ' + monthShort(cur.fm, start)) + ' (' + span + ')';
    if (period === 'full') return fy + (open ? ' to date (' + span + ')' : '');
    return period.toUpperCase() + ' ' + fy + (open ? ' to date' : '') + ' (' + span + ')';
  }

  /** Label for the same months of an earlier year, e.g. "FY2026, Jul–Dec". */
  function comparisonLabel(period, fy, throughFm, start) {
    var ms = periodMonths(period, throughFm);
    if (ms.length === 12) return 'FY' + fy;
    var a = monthShort(ms[0], start), b = monthShort(ms[ms.length - 1], start);
    return 'FY' + fy + ', ' + (a === b ? a : a + '–' + b);
  }

  /** Quarter number (1–4) of a fiscal month. */
  function quarter(fm) { return Math.ceil(fm / 3); }

  return { PERIODS: PERIODS, year: year, month: month, startDate: startDate, endDate: endDate, monthShort: monthShort,
    monthLong: monthLong, periodMonths: periodMonths, periodRange: periodRange, window: window, current: current,
    unfinished: unfinished, periodLabel: periodLabel, comparisonLabel: comparisonLabel, quarter: quarter, calMonth: calMonth };
})();


// ---- 30_model.js ----
/**
 * The standard data model.
 *
 * Every export is loaded into a tab with the STANDARD column names below, whatever the source system
 * calls them. The Data Dictionary tab records, for each standard field, "your column name" (filled by a
 * preset or typed by the institution). Calculated fields are spreadsheet formulas written from templates:
 *   [[Field]]            the same row's value of Field on this tab
 *   {{Tab|Field}}        the whole column of Field on another tab (or this one)
 *   <<setting>>          a Settings value, through its named range CFG_<setting>
 * Formula templates live on the Data Dictionary too, so an institution can change a rule without code.
 */
Engine.model = (function () {
  var NF = '"NOT FOUND"';

  /** kind: transactions | reference | snapshot. */
  var DATASETS = [
    { id: 'idlist', tab: 'ID List', kind: 'reference', grain: 'One row per proposal and award number', key: 'Award ID', optional: true,
      description: 'Optional. Which proposal each financial-system award number belongs to, when neither system\'s export says so.' },
    { id: 'awards', tab: 'Awards', kind: 'transactions', grain: 'One row per award increment', date: 'Award Date', amount: 'Amount',
      description: 'Award increments from the proposal system (for example InfoEd). Counts are increments.' },
    { id: 'submissions', tab: 'Submissions', kind: 'transactions', grain: 'One row per proposal submission', date: 'Submission Date', amount: 'Amount',
      description: 'Proposal submissions from the proposal system.' },
    { id: 'expenditures', tab: 'Expenditures', kind: 'transactions', grain: 'One row per project × cost category × month', date: 'Period', amount: 'Amount',
      description: 'Spending on sponsored projects from the financial system (for example Oracle PPM).' },
    { id: 'projects', tab: 'Projects', kind: 'reference', grain: 'One row per financial-system project', key: 'Project Number', derivable: true,
      description: 'Projects and the award each belongs to. One award can have many projects. With no Projects export, it is built from Expenditures, the ID List and each award\'s status.' },
    { id: 'orgmap', tab: 'Org Map', kind: 'reference', grain: 'One row per department', key: 'Department Code',
      description: 'Departments and the college each belongs to today.' },
    { id: 'funds', tab: 'Fund List', kind: 'reference', grain: 'One row per fund', key: 'Fund Code', optional: true,
      description: 'Optional. Fund descriptions, used to tell which projects are cost share when projects have no Cost Share column.' },
    { id: 'statuses', tab: 'Statuses', kind: 'reference', grain: 'One row per status or sub-status', key: 'System status', fileTab: 'Statuses',
      description: 'From your Statuses document: what each status means, whether it counts, whether the award is open and whether the proposal was won.' },
    { id: 'types', tab: 'Types', kind: 'reference', grain: 'One row per submission or award type', key: 'System type', from: 'statuses', fileTab: 'Types',
      description: 'From your Statuses document: which submission and award types count.' },
    { id: 'wfsteps', tab: 'Workflows', kind: 'reference', grain: 'One row per workflow step', key: 'System status', from: 'statuses', fileTab: 'Workflows', optional: true,
      description: 'From your Statuses document: the steps of each workflow, who has the record, and the target days.' },
    { id: 'history', tab: 'Status History', kind: 'history', grain: 'One row per status a record has had', key: 'Proposal ID', optional: true, derivable: true,
      description: 'Every status each proposal or award has had, with dates. The only source of a record\'s status. With no export, the Data Hub starts its own from the statuses in Awards and Submissions.' },
    { id: 'costshare', tab: 'Cost Share', kind: 'transactions', grain: 'One row per project × cost category × month', date: 'Period', amount: 'Amount', optional: true,
      description: 'Optional. Institutional cost share spending, in its own file. Never added to sponsored spending.' }
  ];

  /** Helper to declare a field. */
  function f(name, type, opts) {
    var o = opts || {};
    return { name: name, type: type, required: !!o.req, calc: !!o.formula, formula: o.formula || '', description: o.d || '',
      fill: !!o.fill, key: o.key || '', joins: o.joins || '', assistant: o.ai === false ? 'No' : 'Yes', note: o.note || '' };
  }

  // Shared formula pieces ------------------------------------------------------------------
  var FY = function (dateField) {
    return '=IF([[' + dateField + ']]="","",YEAR([[' + dateField + ']])+IF(<<fyStartMonth>>=1,0,IF(MONTH([[' + dateField + ']])>=<<fyStartMonth>>,1,0)))';
  };
  var FM = function (dateField) {
    return '=IF([[' + dateField + ']]="","",MOD(MONTH([[' + dateField + ']])-<<fyStartMonth>>+12,12)+1)';
  };
  // The same rule as Engine.util.baseId: the first characters, or the text before the separator that ends the base number.
  var BASE = function (idField) {
    var id = '[[' + idField + ']]';
    return 'IF(<<idLength>>>0,LEFT(' + id + ',<<idLength>>),IF(<<idParts>>=0,' + id + '&"",LEFT(' + id + ',FIND("|",SUBSTITUTE(SUBSTITUTE(' + id + ',".","-")&"---","-","|",<<idParts>>))-1)))';
  };
  var KEY = function (idField) { return '=[[' + idField + ']]&""'; };
  // A proposal with its own line on the ID List (such as 4015732.M beside 4015732) keeps its full ID.
  var PKEY = function (idField) {
    return '=IF([[' + idField + ']]="","",IF(ISNUMBER(MATCH([[' + idField + ']]&"",{{ID List|Proposal ID}},0)),[[' + idField + ']]&"",' + BASE(idField) + '))';
  };
  // A column of the Statuses or Types row that applies to this record (its rule is filled in when the data is loaded).
  var RULE = function (tab, ruleField, column) { return 'INDEX({{' + tab + '|' + column + '}},MATCH([[' + ruleField + ']],{{' + tab + '|Rule}},0))'; };
  var FILL = function (name, d) { return f(name, 'text', { fill: true, d: d }); };
  // Department code: the exported value itself, or its first word, or the code whose name matches.
  var DEPT = '=IF([[Department]]="","",IF(ISNUMBER(MATCH([[Department]]&"",{{Org Map|Department Code}},0)),[[Department]]&"",' +
    'IF(ISNUMBER(MATCH(LEFT([[Department]],FIND(" ",[[Department]]&" ")-1),{{Org Map|Department Code}},0)),LEFT([[Department]],FIND(" ",[[Department]]&" ")-1),' +
    'IFERROR(INDEX({{Org Map|Department Code}},MATCH([[Department]],{{Org Map|Department Name}},0)),' + NF + '))))';
  var COLLEGE = '=IF([[Department Code]]="","",IFERROR(INDEX({{Org Map|College Code}},MATCH([[Department Code]],{{Org Map|Department Code}},0)),' + NF + '))';
  var RESEARCH = '=IF([[Program Type]]="","Unspecified",IF(ISNUMBER(MATCH([[Program Type]],<<researchProgramTypes>>,0)),"Research",[[Program Type]]))';

  var FIELDS = {
    awards: [
      f('Proposal ID', 'text', { req: true, key: 'Award', joins: 'Submissions, Projects, Status', d: 'The proposal or award record number. One award has one Proposal ID and many increments.' }),
      f('Award ID', 'text', { d: 'The financial system\'s award number, if the proposal system stores it. Otherwise it comes from Projects.', joins: 'Projects, Expenditures' }),
      f('Increment Number', 'number', { d: 'The increment\'s sequence number, if exported.' }),
      f('Title', 'text', { d: 'Project title.' }),
      f('Status', 'text', { d: 'Current status. From Status History; the export\'s own column is used only until there is one.' }),
      f('Sponsor', 'text', { req: true, d: 'Direct sponsor (who pays the institution).' }),
      f('Prime Sponsor', 'text', { d: 'Originating sponsor when the award is a flow-through.' }),
      f('Funding Source', 'text', { d: 'Federal, federal flow-through, state, private and so on.' }),
      f('Department', 'text', { req: true, d: 'Lead department as exported (code, name, or "code name").', joins: 'Org Map' }),
      f('PI', 'text', { d: 'Principal investigator on this increment. Can change over time; pages use the latest increment.' }),
      f('Co-PIs', 'text', { d: 'Optional. Co-principal investigators, separated by semicolons or line breaks. Not used on the dashboard; the assistant uses it to connect people to projects.' }),
      f('Program Type', 'text', { d: 'Research-Basic, Research-Applied, Research-Development, Instruction, Other Sponsored Activities and so on.' }),
      f('Instrument Type', 'text', { d: 'Grant, contract, cooperative agreement and so on.' }),
      f('Award Type', 'text', { d: 'The increment type: initial, continuation, supplement, no-cost extension and so on.' }),
      f('Award Date', 'date', { req: true, d: 'Date the increment was awarded. Sets the fiscal year.' }),
      f('Start Date', 'date', { d: 'Start of the increment\'s period of performance.' }),
      f('End Date', 'date', { d: 'End of the increment\'s period of performance.' }),
      f('Amount', 'number', { req: true, d: 'Total sponsor costs awarded in the increment (direct + indirect).' }),
      f('Status Date', 'date', { d: 'Date the current status was set. From Status History.' }),
      f('Sub-status', 'text', { d: 'Current sub-status. From Status History.' }),
      FILL('Status Rule', 'The Statuses row that applies to the current status.'),
      FILL('Type Rule', 'The Types row in effect on the award date.'),
      f('Proposal Key', 'text', { formula: PKEY('Proposal ID'), d: 'The number used to match records: the base number of the Proposal ID (see "Parts in a base number" on Settings), or the full ID when it has its own line on the ID List.' }),
      f('Fiscal Year', 'number', { formula: FY('Award Date'), d: 'Fiscal year of the award date, named by the year it ends.' }),
      f('Fiscal Month', 'number', { formula: FM('Award Date'), d: '1 = first month of the fiscal year.' }),
      f('Department Code', 'text', { formula: DEPT, d: 'Department code found in the Org Map. NOT FOUND is listed on Data Quality.' }),
      f('College Code', 'text', { formula: COLLEGE, d: 'College of the department today (from the Org Map).' }),
      f('Research Group', 'text', { formula: RESEARCH, d: 'Research (Basic + Applied + Development, as in the HERD Survey), or the program type.' }),
      f('Type Category', 'text', { formula: '=IF([[Type Rule]]="","Not defined",' + RULE('Types', 'Type Rule', 'Category') + ')', d: 'What the award type is, from the Types tab.' }),
      f('Is NCE', 'text', { formula: '=IF([[Type Category]]="No-cost extension","Yes","No")', d: 'Yes for no-cost extensions.' }),
      f('Is Counted', 'text', { formula: '=IF([[Type Rule]]="","Not defined",' + RULE('Types', 'Type Rule', 'Counts') + ')', d: 'From the Types tab. "Not defined" = the type is missing there, so the row is not counted.' }),
      f('Include Dollars', 'text', { formula: '=IF([[Type Rule]]="","Not defined",' + RULE('Types', 'Type Rule', 'Include dollars') + ')', d: 'From the Types tab: whether the amount is part of award dollars.' }),
      f('Is New', 'text', { formula: '=IF(AND([[Is Counted]]="Yes",[[Type Category]]="Original"),"Yes","No")', d: 'Yes for the first increment of a new award.' })
    ],
    submissions: [
      f('Proposal ID', 'text', { req: true, key: 'Submission', joins: 'Awards' }),
      f('Title', 'text', {}),
      f('Status', 'text', { d: 'Current status. From Status History; the export\'s own column is used only until there is one.' }),
      f('Sponsor', 'text', { req: true }),
      f('Prime Sponsor', 'text', {}),
      f('Funding Source', 'text', {}),
      f('Department', 'text', { req: true, joins: 'Org Map' }),
      f('PI', 'text', {}),
      f('Co-PIs', 'text', { d: 'Optional. Co-principal investigators, separated by semicolons or line breaks. Used by the assistant only.' }),
      f('Program Type', 'text', {}),
      f('Instrument Type', 'text', {}),
      f('Submission Type', 'text', { d: 'New, resubmission, renewal, supplement and so on.' }),
      f('Submission Date', 'date', { req: true, d: 'Date the proposal was submitted. Sets the fiscal year.' }),
      f('Start Date', 'date', {}),
      f('End Date', 'date', {}),
      f('Amount', 'number', { req: true, d: 'Total sponsor costs requested.' }),
      f('Status Date', 'date', { d: 'Date the current status was set. From Status History.' }),
      f('Action Number', 'text', { d: 'Optional. The increment or action number, which ties a submission to its own statuses.' }),
      f('Sub-status', 'text', { d: 'Current sub-status. From Status History.' }),
      FILL('Status Rule', 'The Statuses row for this submission\'s own latest status, as in effect on the submission date.'),
      FILL('Outcome Rule', 'The Statuses row that decided this submission (won, not won or left out). Blank = undecided.'),
      FILL('Type Rule', 'The Types row in effect on the submission date.'),
      FILL('Status Matched By', 'How this submission was tied to its statuses: Action number, Date, or Latest status of the record.'),
      f('Proposal Key', 'text', { formula: PKEY('Proposal ID') }),
      f('Fiscal Year', 'number', { formula: FY('Submission Date') }),
      f('Fiscal Month', 'number', { formula: FM('Submission Date') }),
      f('Department Code', 'text', { formula: DEPT }),
      f('College Code', 'text', { formula: COLLEGE }),
      f('Research Group', 'text', { formula: RESEARCH }),
      f('Is Counted', 'text', { formula: '=IF(OR([[Type Rule]]="",[[Status Rule]]=""),"Not defined",IF(' + RULE('Statuses', 'Status Rule', 'Counts as submitted') + '<>"Yes","No",' + RULE('Types', 'Type Rule', 'Counts') + '))',
        d: 'Yes when both its status and its type count. "Separately" = a pre-proposal. "Not defined" = its status or type is missing from the Statuses document.' }),
      f('Include Dollars', 'text', { formula: '=IF(OR([[Is Counted]]="Yes",[[Is Counted]]="Separately"),' + RULE('Types', 'Type Rule', 'Include dollars') + ',[[Is Counted]])', d: 'From the Types tab: whether the amount is part of the dollars requested.' }),
      f('Is Original', 'text', { formula: '=IF([[Is Counted]]<>"Yes","No",IF(' + RULE('Types', 'Type Rule', 'Include in days to award') + '="Yes","Yes","No"))',
        d: 'Yes for counted submissions whose type is part of the median days to award (supplements usually are not).' }),
      f('Outcome', 'text', { formula: '=IF([[Is Counted]]="Not defined","Not defined",IF([[Outcome Rule]]="","Undecided",' + RULE('Statuses', 'Outcome Rule', 'Outcome') + '))',
        d: 'Won, Not won, Leave out or Undecided, from the last status that decided this submission.' }),
      f('Decided', 'text', { formula: '=IF(OR([[Outcome]]="Won",[[Outcome]]="Not won"),"Yes","No")', d: 'Yes once the submission is won or not won. The success rate uses only these.' }),
      f('Was Awarded', 'text', { formula: '=IF([[Proposal Key]]="","",IF(COUNTIF({{Awards|Proposal Key}},[[Proposal Key]])>0,"Yes","No"))',
        d: 'Yes when the same proposal has an award in Awards. Used for the days to award.' }),
      f('Days to Award', 'number', { formula: '=IF([[Was Awarded]]<>"Yes","",IFERROR(MINIFS({{Awards|Award Date}},{{Awards|Proposal Key}},[[Proposal Key]])-[[Submission Date]],""))',
        d: 'Days from submission to the first award date of the same proposal.' })
    ],
    expenditures: [
      f('Project Number', 'text', { req: true, joins: 'Projects', d: 'The financial system\'s project number.' }),
      f('Award ID', 'text', { d: 'Financial-system award number.', joins: 'Projects' }),
      f('Department', 'text', { d: 'Organization charged, as exported.', joins: 'Org Map' }),
      f('Fund Code', 'text', { joins: 'Fund List', d: 'The fund charged.' }),
      f('Cost Category', 'text', { req: true, d: 'Expenditure category (salaries, supplies, F&A and so on).' }),
      f('Period', 'date', { req: true, d: 'Accounting month. Sets the fiscal year.' }),
      f('Amount', 'number', { req: true, d: 'Amount spent (credits are negative).' }),
      f('Project Key', 'text', { formula: KEY('Project Number'), d: 'The project number as text, used for matching.' }),
      f('Proposal Key', 'text', { formula: '=IFERROR(INDEX({{Projects|Proposal Key}},MATCH([[Project Key]],{{Projects|Project Key}},0)),' + NF + ')',
        d: 'The award (proposal) this spending belongs to, through Projects.' }),
      f('Fiscal Year', 'number', { formula: FY('Period') }),
      f('Fiscal Month', 'number', { formula: FM('Period') }),
      f('Department Code', 'text', { formula: DEPT }),
      f('College Code', 'text', { formula: '=IFERROR(INDEX({{Award Summary|College Code}},MATCH([[Proposal Key]],{{Award Summary|Proposal Key}},0)),' +
        'IF([[Department Code]]="","",IFERROR(INDEX({{Org Map|College Code}},MATCH([[Department Code]],{{Org Map|Department Code}},0)),' + NF + ')))',
        d: 'College of the award\'s lead department (latest increment); the charged organization when the award is not found.' }),
      f('Sponsor', 'text', { formula: '=IFERROR(INDEX({{Award Summary|Sponsor}},MATCH([[Proposal Key]],{{Award Summary|Proposal Key}},0)),"")', d: 'From the award\'s latest increment.' }),
      f('PI', 'text', { formula: '=IFERROR(INDEX({{Award Summary|PI}},MATCH([[Proposal Key]],{{Award Summary|Proposal Key}},0)),"")', d: 'From the award\'s latest increment.' }),
      f('Funding Source', 'text', { formula: '=IFERROR(INDEX({{Award Summary|Funding Source}},MATCH([[Proposal Key]],{{Award Summary|Proposal Key}},0)),"")', d: 'From the award\'s latest increment.' }),
      f('Research Group', 'text', { formula: '=IFERROR(INDEX({{Award Summary|Research Group}},MATCH([[Proposal Key]],{{Award Summary|Proposal Key}},0)),"Unspecified")', d: 'From the award\'s latest increment.' }),
      f('Cost Group', 'text', { formula: '=IF(ISNUMBER(MATCH([[Cost Category]],<<faCategories>>,0)),"Indirect","Direct")', d: 'Indirect = the F&A categories; Direct = every other category.' }),
      f('Is Cost Share', 'text', { formula: '=IFERROR(INDEX({{Projects|Is Cost Share}},MATCH([[Project Key]],{{Projects|Project Key}},0)),' + NF + ')',
        d: 'Cost share spending is left out of the expenditure pages and shown separately.' })
    ],
    projects: [
      f('Project Number', 'text', { req: true, key: 'Project', d: 'The financial system\'s project number.' }),
      f('Award ID', 'text', { req: true, d: 'Financial-system award number. One award can have many projects.' }),
      f('Proposal ID', 'text', { d: 'Proposal ID of the award in the proposal system. Needed to link spending to awards unless Awards carries Award ID.' }),
      f('Title', 'text', {}),
      f('Project Status', 'text', { req: true, d: 'Open, Closed (after the final invoice), Canceled and so on.' }),
      f('Department', 'text', {}),
      f('Fund Code', 'text', { joins: 'Fund List', d: 'The fund charged.' }),
      f('Cost Share', 'text', { d: 'Optional Yes/No column. When it is not mapped, the Fund List decides.' }),
      f('PI', 'text', {}),
      f('Start Date', 'date', {}),
      f('End Date', 'date', {}),
      f('Close Date', 'date', { d: 'Date the project was closed in the financial system.' }),
      f('Project Key', 'text', { formula: KEY('Project Number'), d: 'The project number as text, used for matching.' }),
      f('Proposal Key', 'text', { formula: '=IF([[Proposal ID]]<>"",' + PKEY('Proposal ID').slice(1) + ',IFERROR(INDEX({{Awards|Proposal Key}},MATCH([[Award ID]],{{Awards|Award ID}},0)),' + NF + '))',
        d: 'The award this project belongs to.' }),
      f('Is Cost Share', 'text', { formula: '=IF([[Cost Share]]<>"",IF(OR([[Cost Share]]="Yes",[[Cost Share]]="Y",[[Cost Share]]=TRUE),"Yes","No"),' +
        'IF([[Fund Code]]="","No",IFERROR(INDEX({{Fund List|Is Cost Share}},MATCH([[Fund Code]]&"",{{Fund List|Fund Code}},0)),"No")))' }),
      f('Is Closed', 'text', { formula: '=IF(ISNUMBER(MATCH([[Project Status]],<<closedProjectStatuses>>,0)),"Yes",IF(ISNUMBER(MATCH([[Project Status]],<<cancelledProjectStatuses>>,0)),"Canceled","No"))', d: 'Yes, No or Canceled, from the project statuses listed on Settings.' })
    ],
    idlist: [
      f('Proposal ID', 'text', { req: true, joins: 'Awards, Submissions' }),
      f('Award ID', 'text', { req: true, key: 'Award', joins: 'Expenditures' })
    ],
    statuses: [
      f('System status', 'text', { req: true, key: 'Status', d: 'Exactly as your system exports it.' }),
      f('System sub-status', 'text', { d: 'Blank on the row for the status itself.' }),
      f('Dashboard status', 'text', { d: 'The name the dashboard shows. Blank = the system status.' }),
      f('Dashboard sub-status', 'text', { d: 'The name the dashboard shows for the sub-status. Blank = the system sub-status.' }),
      f('Meaning', 'text', { d: 'What the status means, for the people who read the document.' }),
      f('Stage', 'text', { d: 'Where the status falls in the life of a record. For readers; not used in counting.' }),
      f('Counts as submitted', 'text', { req: true, d: 'Yes or No.' }),
      f('Award state', 'text', { req: true, d: 'None, Pending, Open or Closed.' }),
      f('Outcome', 'text', { req: true, d: 'Undecided, Won, Not won or Leave out.' }),
      f('In use', 'text', { d: 'Whether the status is still used in your system. For readers; not used in counting.' }),
      f('Effective from', 'date', { d: 'Blank = always. Records dated before this keep the earlier row.' }),
      f('Effective to', 'date', { d: 'Blank = still in effect.' }),
      f('Notes', 'text', { d: 'Anything worth remembering.' }),
      FILL('Rule', 'The name records use to point at this row.')
    ],
    types: [
      f('Record', 'text', { req: true, d: 'Submission or Award.' }),
      f('System type', 'text', { req: true, key: 'Type', d: 'Exactly as exported. "(blank)" = no type.' }),
      f('Category', 'text', { req: true, d: 'What kind of type it is: Original, Resubmission, Renewal, Supplement, Continuation, Pre-proposal, No-cost extension, Correction or Other.' }),
      f('Counts', 'text', { req: true, d: 'Yes, No or Separately (pre-proposals).' }),
      f('Include dollars', 'text', { req: true, d: 'Yes = the amount is part of the dollar totals.' }),
      f('Include in days to award', 'text', { d: 'Yes = the type is part of the median days to award.' }),
      f('Effective from', 'date', { d: 'Blank = always. The first day the row applies.' }),
      f('Effective to', 'date', { d: 'Blank = still in effect. The last day the row applies.' }),
      f('Notes', 'text', { d: 'Anything worth remembering.' }),
      FILL('Rule', 'The name records use to point at this row.')
    ],
    wfsteps: [
      f('Workflow', 'text', { req: true, d: 'The name of the workflow, for example Award setup.' }),
      f('Step', 'text', { d: 'The step\'s number or name.' }),
      f('System status', 'text', { req: true, d: 'The status that puts a record in this step.' }),
      f('System sub-status', 'text', { d: 'The sub-status, when the step has its own.' }),
      f('Team', 'text', { d: 'The team that has the record at this step.' }),
      f('Clock', 'text', { req: true, d: 'Running, On hold or Stopped.' }),
      f('Waiting on', 'text', { d: 'Who the record is waiting on while the clock is on hold.' }),
      f('Target days', 'number', { d: 'How many days the step should take. Blank = timed with no target.' }),
      f('Next steps', 'text', { d: 'The steps that can follow. For readers.' }),
      f('Ends the workflow', 'text', { req: true, d: 'Yes = the workflow is finished when a record reaches this status.' }),
      f('Effective from', 'date', { d: 'Blank = always. The first day the row applies.' }),
      f('Effective to', 'date', { d: 'Blank = still in effect. The last day the row applies.' }),
      f('Notes', 'text', { d: 'Anything worth remembering.' })
    ],
    history: [
      f('Proposal ID', 'text', { req: true, key: 'Record', joins: 'Awards, Submissions' }),
      f('Action Number', 'text', { d: 'The increment or action the status belongs to. Blank = matched by date.' }),
      f('Action Type', 'text', { d: 'Supplement, continuation, no-cost extension and so on.' }),
      f('Status', 'text', { req: true }),
      f('Sub-status', 'text', {}),
      f('Status Date', 'datetime', { req: true, d: 'When the record entered the status, with the time if there is one.' }),
      f('Sequence', 'number', { d: 'Order of the statuses, for ones set at the same time.' }),
      FILL('Source', 'Blank = from the export. Otherwise when the Data Hub first saw the status.')
    ],
    orgmap: [
      f('Department Code', 'text', { req: true, key: 'Department' }),
      f('Department Name', 'text', { req: true, d: 'The department\'s name.' }),
      f('College Code', 'text', { req: true, d: 'The college or division the department belongs to today.' }),
      f('College Name', 'text', { req: true, d: 'The college or division\'s name.' })
    ],
    funds: [
      f('Fund Code', 'text', { req: true, key: 'Fund', d: 'The fund\'s code, as in Projects or Expenditures.' }),
      f('Fund Description', 'text', { req: true, d: 'The fund\'s name. It is cost share when it contains the "Cost share fund text" on Settings.' }),
      f('Is Cost Share', 'text', { formula: '=IF(ISNUMBER(SEARCH(<<costShareText>>,[[Fund Description]])),"Yes","No")' })
    ]
  };

  // A column described on one tab keeps that description on the others.
  var SAID = {};
  Object.keys(FIELDS).forEach(function (id) { FIELDS[id].forEach(function (x) { if (x.description && !SAID[x.name]) SAID[x.name] = x.description; }); });
  var OWN = { 'submissions|Start Date': 'Start of the period requested.', 'submissions|End Date': 'End of the period requested.', 'submissions|PI': 'Principal investigator on the proposal. It keeps the name on the proposal record.',
    'submissions|Fiscal Year': 'Fiscal year of the submission date, named by the year it ends.', 'expenditures|Fiscal Year': 'Fiscal year of the accounting month, named by the year it ends.', 'submissions|Sponsor': 'Direct sponsor the proposal went to.',
    'projects|Department': 'Department that owns the project, as exported.', 'projects|PI': 'Principal investigator on the project.', 'projects|Start Date': 'Start of the project.', 'projects|End Date': 'End of the project.', 'projects|Is Cost Share': 'Yes for cost share projects, from the Cost Share column or else the Fund List.',
    'submissions|Proposal ID': 'The proposal record number.', 'idlist|Proposal ID': 'The proposal system\'s number.', 'idlist|Award ID': 'The financial system\'s award number for the same award.', 'history|Proposal ID': 'The same ID as in Awards and Submissions.',
    'history|Status': 'The status the record entered.', 'history|Sub-status': 'The sub-status, if there is one.', 'orgmap|Department Code': 'The department\'s code.', 'funds|Is Cost Share': 'Yes when the description contains the "Cost share fund text" on Settings.' };
  Object.keys(FIELDS).forEach(function (id) { FIELDS[id].forEach(function (x) { if (!x.description) x.description = OWN[id + '|' + x.name] || SAID[x.name] || ''; }); });

  // Cost Share has the same columns as Expenditures; every row is cost share.
  FIELDS.costshare = FIELDS.expenditures.filter(function (x) { return x.name !== 'Is Cost Share'; });

  function dataset(id) {
    for (var i = 0; i < DATASETS.length; i++) if (DATASETS[i].id === id || DATASETS[i].tab === id) return DATASETS[i];
    return null;
  }

  function fields(id) { return FIELDS[dataset(id).id]; }
  function sourceFields(id) { return fields(id).filter(function (x) { return !x.calc; }); }
  function calcFields(id) { return fields(id).filter(function (x) { return x.calc; }); }

  return { BASE: BASE, DATASETS: DATASETS, FIELDS: FIELDS, dataset: dataset, fields: fields, sourceFields: sourceFields, calcFields: calcFields };
})();


// ---- 40_presets.js ----
/**
 * Mapping presets: which export column fills each standard field, for known systems.
 * A preset lists, for each standard field, one or more column names to look for (first match wins).
 * Adding a system is adding an entry here, or typing the column names on the Data Dictionary tab:
 * no other code changes.
 *
 * Special column rules:
 *   { after: 'Column name' }  the column immediately to the right of that column (for reports that
 *                             leave a header blank, as InfoEd's status report does for the status date).
 */
Engine.presets = (function () {
  var U = Engine.util;

  var PRESETS = [
    {
      id: 'infoed-awards', dataset: 'awards', system: 'InfoEd', label: 'InfoEd award increments',
      note: 'An InfoEd report with one row per awarded increment.',
      map: {
        'Proposal ID': ['Institution Number', 'Proposal Number', 'Proposal ID'],
        'Award ID': ['Oracle Award Number', 'Award Number'],
        'Increment Number': ['Awarded Increment Award Counter(DataBase)', 'Awarded Increment Award Counter', 'Increment Number'],
        'Title': ['Project Title', 'Title'],
        'Status': ['Current Proposal Status', 'Proposal Status'],
        'Sponsor': ['Sponsor/Scheme Name', 'Sponsor Name', 'Sponsor'],
        'Prime Sponsor': ['Originating Sponsor/Scheme Name', 'Originating Sponsor', 'Prime Sponsor'],
        'Funding Source': ['Funding Source', 'Sponsor Type'],
        'Department': ['Associated Department - Proposal Primary', 'Department', 'Lead Department'],
        'PI': ['Contact PI Full Name (PT Awarded)', 'PI Full Name', 'PI Name', 'Principal Investigator'],
        'Co-PIs': ['Co-Principal Investigators', 'Co-Principal Investigator', 'Co-PIs', 'Co-PI', 'Co-PI Full Name', 'Co-Investigators', 'Co-Investigator'],
        'Program Type': ['Program Type'],
        'Instrument Type': ['Instrument Type', 'Contract Type'],
        'Award Type': ['Award Increment Award Type', 'Award Type'],
        'Award Date': ['Awarded Increment Award Date', 'Award Increment Award Date', 'Award Date'],
        'Start Date': ['Award Increment Start Date', 'Start Date'],
        'End Date': ['Award Increment End Date', 'End Date'],
        'Amount': ['Award Increment Total Sponsor Costs', 'Total Sponsor Costs', 'Amount'],
        'Status Date': ['Current Proposal Status Date', 'Status Date']
      }
    },
    {
      id: 'infoed-submissions', dataset: 'submissions', system: 'InfoEd', label: 'InfoEd submissions',
      note: 'An InfoEd report with one row per submitted proposal (requested increment).',
      map: {
        'Proposal ID': ['Institution Number', 'Proposal Number', 'Proposal ID'],
        'Title': ['Project Title', 'Title'],
        'Status': ['Current Proposal Status', 'Proposal Status'],
        'Sponsor': ['Sponsor/Scheme Name', 'Sponsor Name', 'Sponsor'],
        'Prime Sponsor': ['Originating Sponsor/Scheme Name', 'Originating Sponsor', 'Prime Sponsor'],
        'Funding Source': ['Funding Source', 'Sponsor Type'],
        'Department': ['Associated Department - Proposal Primary', 'Department', 'Lead Department'],
        'PI': ['PI Full Name', 'PI Name', 'Principal Investigator'],
        'Co-PIs': ['Co-Principal Investigators', 'Co-Principal Investigator', 'Co-PIs', 'Co-PI', 'Co-PI Full Name', 'Co-Investigators', 'Co-Investigator'],
        'Program Type': ['Program Type'],
        'Instrument Type': ['Instrument Type'],
        'Submission Type': ['Submission Type', 'Proposal Type'],
        'Action Number': ['Action Number', 'Increment Number', 'Requested Increment Number'],
        'Submission Date': ['Requested Increment Processed Date', 'Submission Processed Date', 'Submission Date', 'Submitted Date'],
        'Start Date': ['Requested Increment Period Start Date', 'Start Date'],
        'End Date': ['Requested Increment Period End Date', 'End Date'],
        'Amount': ['Requested Increment Total Sponsor Costs', 'Requested Increment Amount', 'Total Sponsor Costs', 'Amount Requested', 'Amount'],
        'Status Date': ['Current Proposal Status Date', 'Status Date']
      }
    },
    {
      id: 'oracle-expenditures', dataset: 'expenditures', system: 'Oracle PPM', label: 'Oracle PPM expenditures',
      note: 'One row per project × expenditure category × accounting period.',
      map: {
        'Project Number': ['Project Number', 'Project'],
        'Award ID': ['Award Number', 'Award'],
        'Department': ['Expenditure Org Code', 'Expenditure Organization', 'Organization'],
        'Fund Code': ['Fund Code', 'Fund'],
        'Cost Category': ['Expenditure Category', 'Cost Category'],
        'Period': ['Period', 'Accounting Period', 'GL Period'],
        'Amount': ['Amount', 'Burdened Cost', 'Expenditure Amount']
      }
    },
    {
      id: 'oracle-cost-share', dataset: 'costshare', system: 'Oracle PPM', label: 'Oracle PPM cost share',
      note: 'Cost share only. One row per project × expenditure category × accounting period.',
      map: {
        'Project Number': ['Project Number', 'Project'],
        'Award ID': ['Award Number', 'Award'],
        'Department': ['Expenditure Org Code', 'Expenditure Organization', 'Organization'],
        'Fund Code': ['Fund Code', 'Fund'],
        'Cost Category': ['Expenditure Category', 'Cost Category'],
        'Period': ['Period', 'Accounting Period', 'GL Period'],
        'Amount': ['Amount', 'Burdened Cost', 'Expenditure Amount']
      }
    },
    {
      id: 'oracle-projects', dataset: 'projects', system: 'Oracle PPM', label: 'Oracle PPM project list',
      note: 'One row per project, with its award and status.',
      map: {
        'Project Number': ['Project Number', 'Project'],
        'Award ID': ['Award Number', 'Award'],
        'Proposal ID': ['Proposal Number', 'Proposal ID', 'Institution Number'],
        'Title': ['Project Title', 'Project Name'],
        'Project Status': ['Project Status', 'Status'],
        'Department': ['Award Department', 'Project Organization', 'Organization'],
        'Fund Code': ['Fund Code', 'Fund'],
        'Cost Share': ['Cost Share', 'Is Cost Share'],
        'PI': ['Project PI Full Name', 'Project Manager', 'PI'],
        'Start Date': ['Project Start Date', 'Start Date'],
        'End Date': ['Project Completion Date', 'Project End Date', 'End Date'],
        'Close Date': ['Project Close Date', 'Close Date']
      }
    },
    {
      id: 'org-map', dataset: 'orgmap', system: 'Any', label: 'Department and college list',
      map: {
        'Department Code': ['Department Code', 'Dept Code', 'Org Code'],
        'Department Name': ['Department Name', 'Dept Name', 'Department'],
        'College Code': ['College Code'],
        'College Name': ['College Name', 'College']
      }
    },
    {
      id: 'id-list', dataset: 'idlist', system: 'Any', label: 'Proposal and award number list',
      map: { 'Proposal ID': ['Proposal ID', 'Proposal Number', 'Institution Number'], 'Award ID': ['Award Number', 'Award ID', 'Oracle Award Number'] }
    },
    { id: 'statuses', dataset: 'statuses', system: 'Any', label: 'Statuses document (Statuses tab)', map: { 'System status': ['System status', 'Status'], 'System sub-status': ['System sub-status', 'Sub-status'] } },
    { id: 'types', dataset: 'types', system: 'Any', label: 'Statuses document (Types tab)', map: { 'System type': ['System type', 'Type'] } },
    { id: 'wfsteps', dataset: 'wfsteps', system: 'Any', label: 'Statuses document (Workflows tab)', map: { 'System status': ['System status', 'Status'], 'System sub-status': ['System sub-status', 'Sub-status'] } },
    {
      id: 'status-history', dataset: 'history', system: 'Any', label: 'Status History (one row per status)',
      map: {
        'Proposal ID': ['Proposal ID', 'Institution Number', 'Proposal Number', 'Record ID', 'Award ID'],
        'Action Number': ['Action Number', 'Increment Number', 'Amendment Number', 'Modification Number'],
        'Action Type': ['Action Type', 'Award Type', 'Increment Type'],
        'Status': ['Status', 'Proposal Status', 'Current Proposal Status'],
        'Sub-status': ['Sub-status', 'Substatus', 'Status Detail'],
        'Status Date': ['Status Date', 'Proposal Status Date', 'Current Proposal Status Date', 'Status Changed Date', { after: 'Current Proposal Status' }],
        'Sequence': ['Sequence', 'Sequence Number', 'Status Order']
      }
    },
    {
      id: 'fund-list', dataset: 'funds', system: 'Any', label: 'Fund list',
      map: { 'Fund Code': ['Fund Code', 'Fund'], 'Fund Description': ['Fund Description', 'Description', 'Fund Name'] }
    }
  ];

  function byId(id) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
    return null;
  }

  function forDataset(ds) { return PRESETS.filter(function (p) { return p.dataset === ds; }); }

  /**
   * Find each standard field's column in a header row.
   * names: { field: [candidates] } (a preset's map, or the Data Dictionary's "your column name", which may
   * hold several names separated by " | "). Unlisted fields are matched on their standard name.
   * Returns { cols: {field: index}, missing: [required fields not found], used: {field: header} }.
   */
  function resolve(datasetId, headers, names, fieldList) {
    var keys = headers.map(U.key);
    var cols = {}, used = {}, missing = [];
    (fieldList || Engine.model.sourceFields(datasetId)).forEach(function (fd) {
      var cands = (names && names[fd.name]) || [];
      if (typeof cands === 'string') cands = cands.split(/\s*\|\s*/);
      cands = cands.concat([fd.name]);
      var idx = -1;
      for (var i = 0; i < cands.length && idx < 0; i++) {
        var c = cands[i];
        if (!c) continue;
        if (typeof c === 'object' && c.after) {
          var a = keys.indexOf(U.key(c.after));
          if (a >= 0 && a + 1 < headers.length && (U.text(headers[a + 1]) === '' || /^column\s*\d+$/i.test(U.text(headers[a + 1])))) idx = a + 1;
        } else {
          idx = keys.indexOf(U.key(c));
        }
      }
      if (idx >= 0) { cols[fd.name] = idx; used[fd.name] = U.text(headers[idx]) || '(blank header to the right of ' + (cands.filter(function (x) { return x && x.after; })[0] || {}).after + ')'; }
      else if (fd.required) missing.push(fd.name);
    });
    return { cols: cols, missing: missing, used: used };
  }

  /** Pick the preset whose required fields all resolve and that matches the most columns. */
  function detect(datasetId, headers) {
    var best = null;
    forDataset(datasetId).forEach(function (p) {
      var r = resolve(datasetId, headers, p.map);
      var score = Object.keys(r.cols).length - 100 * r.missing.length;
      if (!best || score > best.score) best = { preset: p, score: score, result: r };
    });
    return best;
  }

  return { PRESETS: PRESETS, byId: byId, forDataset: forDataset, resolve: resolve, detect: detect };
})();


// ---- 45_files.js ----
/**
 * Which export file belongs to which dataset, and which one is newest.
 *
 * A file belongs to the dataset whose "file name contains" text it matches; when several match ("Award Projects.csv"
 * contains both "Award" and "Project"), the longest text wins. The newest file is the one with the latest date in its
 * name ("Awards_06-30-2026.csv"), so re-saving an old export never makes it current. A file with no date in its name
 * is dated by when it was last changed.
 */
Engine.files = (function () {
  var U = Engine.util;

  function textFor(id, settings) { return U.nameKey(settings['file_' + id]); }

  /** files: [{ name, updated (Date), folder (optional) }]. Files that belong to a dataset. */
  function matching(id, files, settings) {
    var text = textFor(id, settings);
    if (!text) return [];
    var folder = function (x) { return U.text(settings['folder_' + x]); };
    return files.filter(function (f) {
      var n = U.nameKey(f.name);
      if (n.indexOf(text) < 0) return false;
      return !Engine.model.DATASETS.some(function (d) {
        var t = textFor(d.id, settings);
        // A cost share file is never taken for sponsored spending, whatever else its name says ("Cost Share Expenditures.csv").
        if (id === 'costshare' && d.id === 'expenditures') return false;
        return d.id !== id && (t.length > text.length || (id === 'expenditures' && d.id === 'costshare' && t)) && n.indexOf(t) >= 0 && folder(d.id) === folder(id);
      });
    });
  }

  function stamp(f) {
    var d = U.nameDate(f.name), up = f.updated ? new Date(f.updated).getTime() : 0;
    return { day: d ? d.getTime() : up, up: up };
  }

  function newest(files) {
    var best = null, bs = null;
    files.forEach(function (f) {
      var s = stamp(f);
      if (!best || s.day > bs.day || (s.day === bs.day && s.up > bs.up)) { best = f; bs = s; }
    });
    return best;
  }

  return { matching: matching, newest: newest };
})();

/**
 * An indented hierarchy (each level one column further right, the description in the last column) turned into the
 * Org Map's four columns. Departments are the entries with nothing under them.
 */
Engine.hierarchy = (function () {
  var U = Engine.util;
  var HEAD = ['Department Code', 'Department Name', 'College Code', 'College Name'];

  /** rows: the whole tab, title rows included. Returns [header, ...rows], or null when it is not a hierarchy. */
  function toOrgMap(rows, level) {
    rows = (rows || []).filter(function (r) { return r.some(function (v) { return U.text(v) !== ''; }); }); // sheets often have blank rows below
    if (rows.length < 5) return null;
    var width = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
    var depthOf = function (r) { for (var i = 0; i < width - 1; i++) if (U.text(r[i]) !== '') return i; return -1; };
    // The entries: one code, further left than the description, and nothing between them.
    var items = [], maxDepth = 0;
    rows.forEach(function (r) {
      var d = depthOf(r), name = U.text(r[width - 1]);
      if (d < 0 || !name || r[width - 1] instanceof Date) return;
      for (var i = d + 1; i < width - 1; i++) if (U.text(r[i]) !== '') return;
      items.push({ depth: d, code: U.text(r[d]), name: name });
      maxDepth = Math.max(maxDepth, d);
    });
    if (items.length < 4 || maxDepth < 2 || items.length < rows.length * 0.5) return null;
    var top = items.findIndex(function (x) { return x.depth === 0; });
    if (top < 0) return null;
    items = items.slice(top);
    var out = [HEAD.slice()], path = [], want = Math.max(1, Number(level) || 4) - 1;
    items.forEach(function (it, k) {
      path = path.slice(0, it.depth);
      path[it.depth] = it;
      var next = items[k + 1];
      if (next && next.depth > it.depth) return; // a group
      if (it.depth === 0) return;
      var up = path.filter(function (x, i) { return x && i < it.depth; });
      var college = path[want] && want < it.depth ? path[want] : up[up.length - 1];
      out.push([it.code, it.name, college.code, college.name]);
    });
    return out.length > 1 ? out : null;
  }

  return { toOrgMap: toOrgMap, HEAD: HEAD };
})();


// ---- 50_formulas.js ----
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


// ---- 55_dictionary.js ----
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


// ---- 60_load.js ----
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


// ---- 65_link.js ----
/**
 * Linking the financial system to the proposal system when neither export carries the other's number.
 *
 * The ID List says which proposal each award number belongs to. When the two systems use the same number for newer
 * awards (Settings › "Award numbers can equal proposal IDs"), a number that is not on the list is looked for in Awards.
 * The list always comes first. An award number that leads to no award stays unlinked, so Checks and Data Quality show it.
 */
Engine.link = (function () {
  var U = Engine.util;

  /** Read a prepared or loaded ID List: { byAward: { award: proposal }, own: { 'proposal IDs with "-" or "."': true } }. */
  function index(header, rows) {
    var out = { byAward: {}, own: {} };
    var p = (header || []).indexOf('Proposal ID'), a = (header || []).indexOf('Award ID');
    if (p < 0 || a < 0) return out;
    (rows || []).forEach(function (r) {
      var pid = U.text(r[p]), aid = U.text(r[a]);
      if (!pid) return;
      if (U.baseId(pid) !== pid) out.own[pid] = true;
      if (aid && !(aid in out.byAward)) out.byAward[aid] = pid;
    });
    return out;
  }

  /** A finder: award number → proposal ID in Awards, or ''. */
  function finder(awards, ids, settings) {
    var known = {}, base = {}, byAward = {};
    var p = awards.header.indexOf('Proposal ID'), a = awards.header.indexOf('Award ID');
    awards.rows.forEach(function (r) {
      var pid = U.text(r[p]);
      if (!pid) return;
      known[pid] = true;
      if (!ids.own[pid]) base[U.baseId(pid)] = true;
      var aid = a >= 0 ? U.text(r[a]) : '';
      if (aid && !(aid in byAward)) byAward[aid] = pid;
    });
    var ok = function (id) { return known[id] ? id : settings.joinOnBase && base[id] ? id : ''; };
    return function (award) {
      var x = U.text(award), b = settings.joinOnBase ? U.baseId(x) : x;
      if (!x) return '';
      var listed = ids.byAward[x] || ids.byAward[b];
      if (listed) return ok(listed);
      if (byAward[x] || byAward[b]) return byAward[x] || byAward[b];
      return settings.sameIds ? ok(x) || ok(b) : '';
    };
  }

  /**
   * A Projects dataset worked out from the others, in the same shape as Engine.load.prepare returns: one row per project,
   * its award, the proposal the award belongs to, and that proposal's current status as the project status.
   */
  function projects(expenditures, awards, ids, config, settings, R) {
    var fields = config.datasets.projects.fields, header = fields.map(function (f) { return f.name; });
    var ec = function (n) { return expenditures.header.indexOf(n); }, ac = function (n) { return awards.header.indexOf(n); };
    var find = finder(awards, ids, settings), latest = {};
    Engine.summaries.awardKeys(awards.header, awards.rows, Object.assign({}, settings, { ownIds: ids.own })).forEach(function (k) { latest[k.key] = awards.rows[k.row - 2]; });
    var span = {};
    awards.rows.forEach(function (r) {
      var id = U.text(r[ac('Proposal ID')]), s = r[ac('Start Date')], e = r[ac('End Date')], x = span[id] = span[id] || {};
      if (s && (!x.s || s < x.s)) x.s = s;
      if (e && (!x.e || e > x.e)) x.e = e;
    });
    var seen = {}, rows = [], unlinked = 0;
    expenditures.rows.forEach(function (r, i) {
      var pn = U.text(r[ec('Project Number')]);
      if (!pn) return;
      var aid = U.text(r[ec('Award ID')]);
      if (seen[pn]) { if (aid && !seen[pn].aid) seen[pn].aid = aid; return; }
      // A project seen only in the Cost Share file is a cost share project.
      seen[pn] = { cs: expenditures.costShareFrom !== undefined && i >= expenditures.costShareFrom, pn: pn, aid: aid, fund: U.text(r[ec('Fund Code')]), dept: U.text(r[ec('Department')]) };
    });
    Object.keys(seen).forEach(function (pn) {
      var x = seen[pn], pid = find(x.aid), key = pid && (ids.own[pid] || !settings.joinOnBase ? pid : U.baseId(pid));
      var a = key ? latest[key] : null, g = function (n) { return a && ac(n) >= 0 ? a[ac(n)] : ''; }, sp = span[pid] || {};
      if (!pid) unlinked++;
      // The Statuses document says which statuses close an award; the project then reads "Closed" whatever the status is called.
      var state = a && R ? R.status(g('Status'), g('Sub-status'), settings.asOf || new Date()) : null, closed = state && state.state === 'Closed';
      var v = { 'Cost Share': x.cs ? 'Yes' : '', 'Project Number': pn, 'Award ID': x.aid, 'Proposal ID': pid, 'Title': g('Title'), 'Project Status': !pid ? 'Not linked' : closed ? 'Closed' : state && settings.closedProjectStatuses.indexOf(g('Status')) >= 0 ? 'Open: ' + g('Status') : g('Status') || 'No status',
        'Department': x.dept, 'Fund Code': x.fund, 'PI': g('PI'), 'Start Date': sp.s || '', 'End Date': sp.e || '' };
      rows.push(header.map(function (h, i) { return fields[i].calc ? '' : v[h] === undefined ? '' : v[h]; }));
    });
    var problems = unlinked ? [{ level: 'REVIEW', message: unlinked + ' project(s) belong to an award that is not in Awards (Data Quality lists those with spending).' }] : [];
    return { header: header, rows: rows, stats: { read: rows.length, kept: rows.length, unlinked: unlinked }, problems: problems, used: {} };
  }

  /** A Projects export without proposal IDs: fill the blank ones from the ID List. */
  function fillProjects(prepared, awards, ids, settings) {
    var p = prepared.header.indexOf('Proposal ID'), a = prepared.header.indexOf('Award ID');
    if (p < 0 || a < 0) return prepared;
    var find = finder(awards, ids, settings);
    prepared.rows.forEach(function (r) { if (!U.text(r[p])) r[p] = find(r[a]); });
    return prepared;
  }

  /**
   * Today's status of every record, from the status columns of Awards and Submissions. Used only until there is a Status
   * History export. Awards wins when both have the record. Returns [{ id, status, sub, date }].
   */
  function statusReport(awards, submissions) {
    var by = {}, order = [];
    [[submissions, 'Submission Date'], [awards, 'Award Date']].forEach(function (x) {
      var t = x[0];
      if (!t || !t.header) return;
      var c = function (n) { return t.header.indexOf(n); };
      if (c('Status') < 0) return;
      var latest = {};
      t.rows.forEach(function (r) {
        var id = U.text(r[c('Proposal ID')]), st = U.text(r[c('Status')]);
        if (!id || !st) return;
        var when = U.date(r[c(x[1])]), w = when ? when.getTime() : 0;
        if (latest[id] !== undefined && w < latest[id]) return;
        latest[id] = w;
        if (!by[id]) order.push(id);
        by[id] = { id: id, status: st, sub: c('Sub-status') >= 0 ? U.text(r[c('Sub-status')]) : '', date: (c('Status Date') >= 0 && U.date(r[c('Status Date')])) || '' };
      });
    });
    return order.map(function (id) { return by[id]; });
  }

  /** The spending rows Projects is worked out from: sponsored spending, then cost share. */
  function spending(expenditures, costShare) {
    if (!costShare || !costShare.rows.length) return expenditures;
    var at = expenditures.header.map(function (h) { return costShare.header.indexOf(h); });
    return { header: expenditures.header, rows: expenditures.rows.concat(costShare.rows.map(function (r) { return at.map(function (i) { return i < 0 ? '' : r[i]; }); })), costShareFrom: expenditures.rows.length };
  }

  /** The Org Map with the hand-typed additions: departments the file does not have. additions: [header, ...rows]. */
  function addDepartments(prepared, additions) {
    if (!additions || additions.length < 2) return prepared;
    var h = additions[0].map(U.key), have = {}, c = prepared.header.indexOf('Department Code');
    prepared.rows.forEach(function (r) { have[U.text(r[c])] = true; });
    additions.slice(1).forEach(function (r) {
      var row = prepared.header.map(function (n) { var i = h.indexOf(U.key(n)); return i < 0 ? '' : U.text(r[i]); });
      if (!row[c] || have[row[c]]) return;
      have[row[c]] = true;
      prepared.rows.push(row);
    });
    prepared.stats.kept = prepared.rows.length;
    return prepared;
  }

  return { index: index, finder: finder, projects: projects, fillProjects: fillProjects, statusReport: statusReport, spending: spending, addDepartments: addDepartments };
})();


// ---- 66_status.js ----
/**
 * Statuses: what each status and type means, and which of a record's statuses applies.
 *
 * Two sources, kept apart:
 *   the Statuses document   definitions, kept by hand (tabs Statuses, Types and Workflows)
 *   Status History          every status each record has had, with dates (exported, or built up by the Data Hub)
 * Status History is the only source of a record's status. The Statuses document is the only source of what counts.
 *
 * When Awards and Submissions are loaded, each row is given the name ("Rule") of the Statuses and Types rows that apply to
 * it, as in effect on its award or submission date. The formulas look the answer up there, so a person can follow it, and
 * a rule that changes from a date leaves earlier records as they were.
 */
Engine.status = (function () {
  var U = Engine.util;
  var FOREVER = 8.64e15;
  var CHOICES = {
    statuses: { 'Counts as submitted': ['Yes', 'No'], 'Award state': ['None', 'Pending', 'Open', 'Closed'], 'Outcome': ['Undecided', 'Won', 'Not won', 'Leave out'] },
    types: { 'Record': ['Submission', 'Award'], 'Counts': ['Yes', 'No', 'Separately'], 'Include dollars': ['Yes', 'No'], 'Include in days to award': ['Yes', 'No'],
      'Category': ['Original', 'Resubmission', 'Renewal', 'Supplement', 'Continuation', 'Pre-proposal', 'No-cost extension', 'Correction', 'Other'] },
    wfsteps: { 'Clock': ['Running', 'On hold', 'Stopped'], 'Ends the workflow': ['Yes', 'No'] }
  };
  /** Columns a sub-status row takes from its status row when they are left blank. */
  var INHERIT = ['Dashboard status', 'Stage', 'Counts as submitted', 'Award state', 'Outcome'];

  function cols(p) { var h = p.header; return function (n) { return h.indexOf(n); }; }
  function low(v) { return U.text(v).toLowerCase(); }
  /** Statuses and types match on their text, ignoring capitals, extra spaces and a trailing "*". */
  function nameKey(v) { return low(v).replace(/\s+/g, ' ').replace(/\s*\*+$/, ''); }
  function span(r, c) {
    var f = U.date(r[c('Effective from')]), t = U.date(r[c('Effective to')]);
    return { from: f ? f.getTime() : -FOREVER, to: t ? t.getTime() + 86399999 : FOREVER, f: f, t: t };
  }
  function overlap(a, b) { return a.from <= b.to && b.from <= a.to; }

  /**
   * Check and complete the three tabs of the Statuses document, in place.
   * docs: { statuses, types, wfsteps } as Engine.load.prepare returns them.
   * Returns [{ level, message }]: a FAIL means the document must not be used.
   */
  function complete(docs) {
    var out = [], fail = function (m) { out.push({ level: 'FAIL', message: m }); }, review = function (m) { out.push({ level: 'REVIEW', message: m }); };
    ['statuses', 'types', 'wfsteps'].forEach(function (id) {
      var p = docs[id];
      if (!p) return;
      var c = cols(p), tab = Engine.model.dataset(id).tab;
      Object.keys(CHOICES[id]).forEach(function (n) {
        var ok = CHOICES[id][n], bad = {};
        p.rows.forEach(function (r) {
          var v = low(r[c(n)]);
          if (!v) return;
          var m = ok.filter(function (x) { return x.toLowerCase() === v; })[0];
          if (m) r[c(n)] = m; else bad[U.text(r[c(n)])] = true;
        });
        if (Object.keys(bad).length) fail(tab + ': "' + n + '" must be ' + ok.join(', ') + '. Found: ' + Object.keys(bad).slice(0, 5).join(', ') + '.');
      });
      p.rows.forEach(function (r) { var s = span(r, c); if (s.from > s.to) fail(tab + ': "Effective from" is after "Effective to" for ' + U.text(r[c(id === 'types' ? 'System type' : 'System status')]) + '.'); });
    });
    // Statuses: one rule per status and sub-status at a time; sub-status rows borrow from their status.
    var S = docs.statuses, c = cols(S), main = {}, seen = {}, names = {};
    if (!S.rows.length) fail('The Statuses tab has no rows.');
    S.rows.forEach(function (r) { if (!U.text(r[c('System sub-status')])) (main[nameKey(r[c('System status')])] = main[nameKey(r[c('System status')])] || []).push(r); });
    var dup = [], blank = [];
    S.rows.forEach(function (r) {
      var st = U.text(r[c('System status')]), sub = U.text(r[c('System sub-status')]), k = nameKey(st) + '\u0001' + nameKey(sub), s = span(r, c), label = st + (sub ? ' › ' + sub : '');
      if ((seen[k] || []).some(function (x) { return overlap(x, s); })) dup.push(label);
      (seen[k] = seen[k] || []).push(s);
      if (sub) {
        var up = (main[nameKey(st)] || []).filter(function (m) { return overlap(span(m, c), s); }).sort(function (a, b) { return span(b, c).from - span(a, c).from; })[0];
        INHERIT.forEach(function (n) { if (up && !U.text(r[c(n)])) r[c(n)] = up[c(n)]; });
      }
      if (!U.text(r[c('Dashboard status')])) r[c('Dashboard status')] = st;
      if (['Counts as submitted', 'Award state', 'Outcome'].some(function (n) { return !U.text(r[c(n)]); })) blank.push(label);
      var rule = label + (s.f ? ' (from ' + U.iso(s.f) + ')' : '');
      if (names[rule]) rule += ' (row ' + (names[rule]++ + 1) + ')'; else names[rule] = 1;
      r[c('Rule')] = rule;
    });
    if (dup.length) fail('Statuses: more than one row in effect at the same time for ' + dup.slice(0, 5).join('; ') + '. End the old row with "Effective to".');
    if (blank.length) fail('Statuses: fill in "Counts as submitted", "Award state" and "Outcome" for ' + blank.slice(0, 5).join('; ') + '.');
    // Types.
    var T = docs.types, t = cols(T), tseen = {}, tdup = [], tblank = [], tn = {};
    if (!T.rows.length) fail('The Types tab has no rows.');
    T.rows.forEach(function (r) {
      var rec = U.text(r[t('Record')]), ty = U.text(r[t('System type')]), k = low(rec) + '\u0001' + nameKey(ty), s = span(r, t);
      if ((tseen[k] || []).some(function (x) { return overlap(x, s); })) tdup.push(rec + ' › ' + ty);
      (tseen[k] = tseen[k] || []).push(s);
      if (['Record', 'Category', 'Counts', 'Include dollars'].some(function (n) { return !U.text(r[t(n)]); })) tblank.push(rec + ' › ' + ty);
      var rule = rec + ' › ' + ty + (s.f ? ' (from ' + U.iso(s.f) + ')' : '');
      if (tn[rule]) rule += ' (row ' + (tn[rule]++ + 1) + ')'; else tn[rule] = 1;
      r[t('Rule')] = rule;
    });
    if (tdup.length) fail('Types: more than one row in effect at the same time for ' + tdup.slice(0, 5).join('; ') + '. End the old row with "Effective to".');
    if (tblank.length) fail('Types: fill in "Category", "Counts" and "Include dollars" for ' + tblank.slice(0, 5).join('; ') + '.');
    // Workflows: a step nobody can reach is a spelling mistake.
    if (docs.wfsteps) {
      var W = docs.wfsteps, w = cols(W), lost = {};
      W.rows.forEach(function (r) { if (!seen[nameKey(r[w('System status')]) + '\u0001' + nameKey(r[w('System sub-status')])]) lost[U.text(r[w('System status')]) + (U.text(r[w('System sub-status')]) ? ' › ' + U.text(r[w('System sub-status')]) : '')] = true; });
      if (Object.keys(lost).length) review('Workflows: not on the Statuses tab: ' + Object.keys(lost).slice(0, 5).join('; ') + '.');
    }
    return out;
  }

  /**
   * The rules as lookups. statuses and types: { header, rows } (completed, or as read back from the tabs).
   * Returns { status(name, sub, date), type(record, name, date) }; each gives the rule object or null.
   */
  function rules(statuses, types) {
    var S = {}, T = {};
    if (statuses && statuses.rows) {
      var c = cols(statuses);
      statuses.rows.forEach(function (r) {
        if (!U.text(r[c('System status')])) return;
        var s = span(r, c), k = nameKey(r[c('System status')]);
        (S[k] = S[k] || []).push({ rule: U.text(r[c('Rule')]), sub: nameKey(r[c('System sub-status')]), from: s.from, to: s.to, dash: U.text(r[c('Dashboard status')]) || U.text(r[c('System status')]),
          dashSub: U.text(r[c('Dashboard sub-status')]) || U.text(r[c('System sub-status')]), counts: U.text(r[c('Counts as submitted')]), state: U.text(r[c('Award state')]), outcome: U.text(r[c('Outcome')]) });
      });
    }
    if (types && types.rows) {
      var t = cols(types);
      types.rows.forEach(function (r) {
        if (!U.text(r[t('System type')])) return;
        var s = span(r, t), k = low(r[t('Record')]) + '\u0001' + nameKey(r[t('System type')]);
        (T[k] = T[k] || []).push({ rule: U.text(r[t('Rule')]), from: s.from, to: s.to, category: U.text(r[t('Category')]), counts: U.text(r[t('Counts')]) });
      });
    }
    var on = function (list, when) { return list.filter(function (x) { return x.from <= when && when <= x.to; })[0] || null; };
    var ms = function (d) { return d instanceof Date ? d.getTime() : typeof d === 'number' ? d : (d && d.getTime ? d.getTime() : Date.now()); };
    return {
      size: Object.keys(S).length,
      status: function (name, sub, date) {
        var list = S[nameKey(name)], w = ms(date), k = nameKey(sub);
        if (!list) return null;
        return (k && on(list.filter(function (x) { return x.sub === k; }), w)) || on(list.filter(function (x) { return !x.sub; }), w);
      },
      /** Is this exact status and sub-status in the document, at any date? */
      knows: function (name, sub) { var list = S[nameKey(name)], k = nameKey(sub); return !!list && (!k || list.some(function (x) { return x.sub === k; })); },
      type: function (record, name, date) { var list = T[low(record) + '\u0001' + (nameKey(name) || '(blank)')]; return list ? on(list, ms(date)) : null; }
    };
  }

  /** Sort Status History by record and time, drop repeats, and number the statuses of each record in order. */
  function tidyHistory(p) {
    var c = cols(p), id = c('Proposal ID'), dt = c('Status Date'), sq = c('Sequence'), st = c('Status'), rows = [], noDate = 0;
    p.rows.forEach(function (r, i) {
      if (!U.text(r[id]) || !U.text(r[st])) return;
      if (!r[dt]) { noDate++; return; }
      rows.push({ r: r, i: i, id: U.text(r[id]), t: r[dt].getTime(), s: typeof r[sq] === 'number' ? r[sq] : null });
    });
    // A report listing the newest status first, with no sequence, has same-day statuses in reverse order.
    var up = 0, down = 0;
    for (var i = 1; i < rows.length; i++) if (rows[i].id === rows[i - 1].id) { if (rows[i].t > rows[i - 1].t) up++; else if (rows[i].t < rows[i - 1].t) down++; }
    var dir = down > up ? -1 : 1, seen = {}, n = {}, out = [];
    rows.sort(function (a, b) {
      return a.id < b.id ? -1 : a.id > b.id ? 1 : (a.t - b.t) || (a.s !== null && b.s !== null ? a.s - b.s : 0) || dir * (a.i - b.i);
    });
    rows.forEach(function (x) {
      var k = [x.id, U.text(x.r[c('Action Number')]), low(x.r[st]), low(x.r[c('Sub-status')]), x.t].join('\u0001');
      if (seen[k]) return;
      seen[k] = true;
      n[x.id] = (n[x.id] || 0) + 1;
      x.r[sq] = n[x.id];
      out.push(x.r);
    });
    if (noDate) p.problems.push({ level: 'REVIEW', message: noDate + ' status(es) have no date and were left out.' });
    p.rows = out;
    p.stats.kept = out.length;
    return p;
  }

  /**
   * Status History built up by the Data Hub, for systems that can only say what the status is now.
   * existing: the tab as it is; report: [{ id, status, sub, date, type }]; day: today or the as-of date.
   * A status is added when it differs from the record's last one.
   */
  function observe(existing, report, day, fields) {
    var header = fields.map(function (f) { return f.name; }), p = { header: header, rows: [], stats: { read: report.length, kept: 0 }, problems: [], used: {} };
    var c = cols(p), last = {}, count = {}, added = 0;
    (existing && existing.rows || []).forEach(function (r) {
      var o = header.map(function (h) { var i = existing.header.indexOf(h); return i < 0 ? '' : r[i]; });
      var id = U.text(o[c('Proposal ID')]);
      if (!id) return;
      o[c('Status Date')] = U.dateTime(o[c('Status Date')]) || '';
      last[id] = o; count[id] = (count[id] || 0) + 1;
      p.rows.push(o);
    });
    report.forEach(function (x) {
      var id = U.text(x.id), prev = last[id];
      if (!id || !U.text(x.status)) return;
      if (prev && nameKey(prev[c('Status')]) === nameKey(x.status) && nameKey(prev[c('Sub-status')]) === nameKey(x.sub)) return;
      var d = x.date || null, o = header.map(function () { return ''; });
      if (prev && d && prev[c('Status Date')] && d < prev[c('Status Date')]) d = null; // an older date than the last status: use today
      o[c('Proposal ID')] = id; o[c('Status')] = U.text(x.status); o[c('Sub-status')] = U.text(x.sub);
      o[c('Status Date')] = d || day; o[c('Sequence')] = count[id] = (count[id] || 0) + 1;
      o[c('Source')] = prev ? (d ? 'Added by the Data Hub' : 'Added by the Data Hub, dated when seen') : (d ? 'First status seen' : 'First status seen, dated when seen');
      last[id] = o; added++;
      p.rows.push(o);
    });
    p.stats.kept = p.rows.length; p.stats.added = added;
    return tidyHistory(p);
  }

  /** Status History as { id: [entries, oldest first] }, up to the as-of date. */
  function index(p, asOf) {
    var by = {}, n = 0, end = asOf ? new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate(), 23, 59, 59).getTime() : FOREVER;
    if (p && p.rows && p.rows.length) {
      var c = cols(p), g = {};
      ['Proposal ID', 'Action Number', 'Action Type', 'Status', 'Sub-status', 'Status Date', 'Sequence', 'Source'].forEach(function (x) { g[x] = c(x); });
      p.rows.forEach(function (r) {
        var id = U.text(r[g['Proposal ID']]), d = U.dateTime(r[g['Status Date']]);
        if (!id || !d || d.getTime() > end) return;
        (by[id] = by[id] || []).push({ action: U.text(r[g['Action Number']]), type: U.text(r[g['Action Type']]).replace(/\s*\*+$/, ''), status: U.text(r[g.Status]), sub: U.text(r[g['Sub-status']]),
          t: d.getTime(), date: d, seq: Number(r[g.Sequence]) || 0, source: g.Source >= 0 ? U.text(r[g.Source]) : '' });
        n++;
      });
      Object.keys(by).forEach(function (id) { by[id].sort(function (a, b) { return (a.t - b.t) || (a.seq - b.seq); }); });
    }
    return { by: by, count: n, get: function (id) { return by[id] || by[U.baseId(id)] || []; } };
  }

  function day(d) { return d && d.getTime ? new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() : null; }

  /**
   * Give every submission its status, its rules and what decided it, in place.
   * A submission's own statuses are the ones with its action number; without one, the statuses from its date up to the
   * record's next submission. Its outcome is the last of them that says won, not won or left out.
   */
  function fillSubmissions(p, hist, R) {
    var c = cols(p), by = {}, missing = {}, noType = {}, noStatus = {};
    p.rows.forEach(function (r) { var id = U.text(r[c('Proposal ID')]); (by[id] = by[id] || []).push(r); });
    Object.keys(by).forEach(function (id) {
      var all = hist.get(id), last = all[all.length - 1], group = by[id].slice();
      var dates = group.map(function (r) { return day(r[c('Submission Date')]); }).filter(function (x) { return x !== null; }).sort(function (a, b) { return a - b; });
      // With action numbers in the history, an action's statuses stay together: they belong to the submission in whose
      // time the action began, and an original award always belongs to the first submission.
      var starts = null;
      if (all.some(function (e) { return e.action; })) {
        starts = {};
        all.forEach(function (e) {
          if (!(e.action in starts)) starts[e.action] = e.t;
          var k = e.type && (R.type('Award', e.type, e.t) || R.type('Submission', e.type, e.t));
          if (k && k.category === 'Original') starts[e.action] = dates.length ? dates[0] : e.t;
        });
      }
      group.forEach(function (r) {
        var when = day(r[c('Submission Date')]), own = [], how = '', no = c('Action Number') >= 0 ? U.text(r[c('Action Number')]) : '';
        var ty = R.type('Submission', r[c('Submission Type')], when === null ? undefined : when);
        r[c('Type Rule')] = ty ? ty.rule : '';
        if (!ty) noType[U.text(r[c('Submission Type')]) || '(blank)'] = true;
        ['Status', 'Sub-status', 'Status Date', 'Status Rule', 'Outcome Rule', 'Status Matched By'].forEach(function (n) { r[c(n)] = ''; });
        if (!last) { missing[id] = true; return; }
        r[c('Status')] = last.status; r[c('Sub-status')] = last.sub; r[c('Status Date')] = U.date(last.date);
        if (no) { own = all.filter(function (e) { return e.action === no; }); how = 'Action number'; }
        if (!own.length && when !== null) {
          var next = dates.filter(function (x) { return x > when; })[0], from = when === dates[0] ? -FOREVER : when;
          var inside = function (t) { return t >= from && (next === undefined || t < next); };
          own = all.filter(function (e) { return inside(starts ? starts[e.action] : e.t); }); how = 'Date';
        }
        if (!own.length) { own = [last]; how = 'Latest status of the record'; }
        var tail = own[own.length - 1], sr = R.status(tail.status, tail.sub, when === null ? undefined : when);
        r[c('Status Rule')] = sr ? sr.rule : '';
        r[c('Status Matched By')] = how;
        if (!sr) noStatus[tail.status] = true;
        for (var i = own.length - 1; i >= 0; i--) {
          var d = R.status(own[i].status, own[i].sub, when === null ? undefined : when);
          if (d && d.outcome && d.outcome !== 'Undecided') { r[c('Outcome Rule')] = d.rule; break; }
        }
      });
    });
    note(p, missing, noType, noStatus, 'submission');
    return p;
  }

  /** Give every award row the record's current status and its rules, in place. */
  function fillAwards(p, hist, R, today) {
    var c = cols(p), missing = {}, noType = {}, noStatus = {};
    p.rows.forEach(function (r) {
      var id = U.text(r[c('Proposal ID')]), all = hist.get(id), last = all[all.length - 1], ty = R.type('Award', r[c('Award Type')], day(r[c('Award Date')]) || undefined);
      r[c('Type Rule')] = ty ? ty.rule : '';
      if (!ty) noType[U.text(r[c('Award Type')]) || '(blank)'] = true;
      ['Status', 'Sub-status', 'Status Date', 'Status Rule'].forEach(function (n) { r[c(n)] = ''; });
      if (!last) { missing[id] = true; return; }
      var sr = R.status(last.status, last.sub, today);
      r[c('Status')] = last.status; r[c('Sub-status')] = last.sub; r[c('Status Date')] = U.date(last.date); r[c('Status Rule')] = sr ? sr.rule : '';
      if (!sr) noStatus[last.status] = true;
    });
    note(p, missing, noType, noStatus, 'award');
    return p;
  }

  function note(p, missing, noType, noStatus, what) {
    var say = function (o, text) { var k = Object.keys(o); if (k.length) p.problems.push({ level: 'REVIEW', message: text(k.length, k.slice(0, 5).join('; ') + (k.length > 5 ? ' and ' + (k.length - 5) + ' more' : '')) }); };
    say(missing, function (n, l) { return n + ' record(s) are not in Status History' + (what === 'submission' ? ', so they are not counted' : '') + ': ' + l + '.'; });
    say(noType, function (n, l) { return n + ' ' + what + ' type(s) are not on the Types tab, so they are not counted: ' + l + '.'; });
    say(noStatus, function (n, l) { return n + ' status(es) are not on the Statuses tab' + (what === 'submission' ? ', so their submissions are not counted' : '') + ': ' + l + '.'; });
  }

  /** Statuses in Status History that the Statuses document does not define: [{ status, count }]. */
  function undefinedIn(hist, R) {
    var o = {};
    Object.keys(hist.by).forEach(function (id) {
      hist.by[id].forEach(function (e) { if (!R.knows(e.status, e.sub)) { var k = e.status + (e.sub ? ' › ' + e.sub : ''); o[k] = (o[k] || 0) + 1; } });
    });
    return Object.keys(o).sort().map(function (k) { return { status: k, count: o[k] }; });
  }

  /**
   * What changed in the Statuses document since it was last loaded, in words. before, after: { header, rows } per tab.
   * A changed answer on a row that is not a new period is marked, because it changes past numbers too.
   */
  function changes(before, after) {
    var out = [], past = [];
    ['statuses', 'types'].forEach(function (id) {
      var b = before[id], a = after[id];
      if (!b || !a || !b.rows.length) return;
      var watch = id === 'statuses' ? ['Counts as submitted', 'Award state', 'Outcome'] : ['Category', 'Counts', 'Include dollars', 'Include in days to award'];
      var read = function (p) { var c = cols(p), o = {}; p.rows.forEach(function (r) { var k = U.text(r[c('Rule')]); if (k) o[k] = watch.map(function (w) { return U.text(r[c(w)]); }); }); return o; };
      var B = read(b), A = read(a);
      Object.keys(A).forEach(function (k) {
        if (!B[k]) { out.push('added ' + k); return; }
        watch.forEach(function (w, i) { if (A[k][i] !== B[k][i]) { var m = k + ': ' + w + ' was ' + (B[k][i] || 'blank') + ', now ' + (A[k][i] || 'blank'); out.push(m); past.push(m); } });
      });
      Object.keys(B).forEach(function (k) { if (!A[k]) out.push('removed ' + k); });
    });
    return { all: out, past: past };
  }

  return { CHOICES: CHOICES, nameKey: nameKey, complete: complete, rules: rules, tidyHistory: tidyHistory, observe: observe, index: index, fillSubmissions: fillSubmissions, fillAwards: fillAwards,
    undefinedIn: undefinedIn, changes: changes };
})();


// ---- 70_summaries.js ----
/**
 * Award Summary and Monthly Summary: hidden helper tabs built from formulas.
 *
 * Award Summary has one row per award (Proposal Key). Its money columns follow the data rules:
 *   budget = all increments awarded to date; spent = spending on the award's non-cost-share projects;
 *   closed = every non-cost-share, non-canceled project is closed; active = latest end date is today or later.
 * Monthly Summary totals every dataset by fiscal year and month; checks and the assistant reconcile to it.
 */
Engine.summaries = (function () {
  var U = Engine.util, X = Engine.formulas;

  var AWARD_HEADERS = ['Proposal Key', 'Latest Increment Row', 'Award ID', 'Title', 'Sponsor', 'PI', 'Funding Source', 'Program Type',
    'Research Group', 'Department Code', 'College Code', 'First Start', 'Latest End', 'Latest Award Date', 'Increments', 'Budget',
    'Spent', 'Cost Share Spent', 'Projects', 'Closed Projects', 'Financial Status', 'Ended FY', 'Pct Spent', 'Pct Time', 'Active',
    'Days Left', 'Pace', 'Unspent', 'Overspent'];

  /**
   * Choose each award's latest increment (latest Award Date; on a tie, the last row).
   * awards: { header, rows } as written to the Awards tab (rows start at sheet row 2).
   * Returns [{ key, row }] sorted by key.
   */
  function latestIncrements(header, rows) {
    var k = header.indexOf('Proposal ID'), d = header.indexOf('Award Date');
    var best = {};
    for (var i = 0; i < rows.length; i++) {
      var key = U.text(rows[i][k]);
      if (!key) continue;
      var dt = rows[i][d];
      var t = dt instanceof Date ? dt.getTime() : -Infinity;
      var b = best[key];
      if (!b || t >= b.t) best[key] = { t: t, row: i + 2 };
    }
    return best;
  }

  /** Group latest increments by Proposal Key (base number when joining on base). */
  function awardKeys(header, rows, settings) {
    var k = header.indexOf('Proposal ID'), d = header.indexOf('Award Date');
    var best = {}, own = settings.ownIds || {};
    for (var i = 0; i < rows.length; i++) {
      var id = U.text(rows[i][k]);
      if (!id) continue;
      var key = settings.joinOnBase && !own[id] ? U.baseId(id) : id;
      var dt = rows[i][d];
      var t = U.date(dt) ? U.date(dt).getTime() : -Infinity;
      var b = best[key];
      // The award's own rows describe it; rows of a sub-record (4015732-01) do so only when it has none of its own.
      var exact = id === key;
      if (!b || (exact && !b.exact) || (exact === b.exact && t >= b.t)) best[key] = { t: t, row: i + 2, exact: exact };
    }
    return Object.keys(best).sort().map(function (key) { return { key: key, row: best[key].row }; });
  }

  /** The formula row for one award at sheet row r. */
  function awardRow(a, r, L) {
    var A = function (f) { return L.range('Awards', f); };
    var P = function (f) { return L.range('Projects', f); };
    var E = function (f) { return L.range('Expenditures', f); };
    var K = function (f) { return L.range('Cost Share', f); };
    var c = function (f) { return L.col('Award Summary', f) + r; };
    var latest = function (f) { return '=IFERROR(INDEX(' + A(f) + ',' + c('Latest Increment Row') + ')&"","")'; };
    var key = c('Proposal Key');
    return [
      a.key,
      a.row,
      '=IFERROR(INDEX(' + P('Award ID') + ',MATCH(' + key + ',' + P('Proposal Key') + ',0))&"",IFERROR(INDEX(' + A('Award ID') + ',' + c('Latest Increment Row') + ')&"",""))',
      latest('Title'),
      latest('Sponsor'),
      latest('PI'),
      latest('Funding Source'),
      latest('Program Type'),
      latest('Research Group'),
      latest('Department Code'),
      latest('College Code'),
      '=IFERROR(1/(1/MINIFS(' + A('Start Date') + ',' + A('Proposal Key') + ',' + key + ')),"")',
      '=IFERROR(1/(1/MAXIFS(' + A('End Date') + ',' + A('Proposal Key') + ',' + key + ')),"")',
      '=IFERROR(1/(1/MAXIFS(' + A('Award Date') + ',' + A('Proposal Key') + ',' + key + ')),"")',
      '=COUNTIFS(' + A('Proposal Key') + ',' + key + ',' + A('Is Counted') + ',"Yes")',
      '=SUMIFS(' + A('Amount') + ',' + A('Proposal Key') + ',' + key + ')',
      '=SUMIFS(' + E('Amount') + ',' + E('Proposal Key') + ',' + key + ',' + E('Is Cost Share') + ',"No")',
      '=SUMIFS(' + E('Amount') + ',' + E('Proposal Key') + ',' + key + ',' + E('Is Cost Share') + ',"Yes")+SUMIFS(' + K('Amount') + ',' + K('Proposal Key') + ',' + key + ')',
      '=COUNTIFS(' + P('Proposal Key') + ',' + key + ',' + P('Is Cost Share') + ',"No",' + P('Is Closed') + ',"<>Cancel*")', // "Canceled" now; copies made by older versions wrote "Cancelled"
      '=COUNTIFS(' + P('Proposal Key') + ',' + key + ',' + P('Is Cost Share') + ',"No",' + P('Is Closed') + ',"Yes")',
      '=IF(' + c('Projects') + '=0,"No projects",IF(' + c('Closed Projects') + '=' + c('Projects') + ',"Closed","Open"))',
      '=IF(' + c('Latest End') + '="","",YEAR(' + c('Latest End') + ')+IF(CFG_fyStartMonth=1,0,IF(MONTH(' + c('Latest End') + ')>=CFG_fyStartMonth,1,0)))',
      '=IF(' + c('Budget') + '>0,' + c('Spent') + '/' + c('Budget') + ',"")',
      '=IF(OR(' + c('First Start') + '="",' + c('Latest End') + '="",' + c('Latest End') + '<=' + c('First Start') + '),"",MAX(0,MIN(1,(CFG_today-' + c('First Start') + ')/(' + c('Latest End') + '-' + c('First Start') + '))))',
      '=IF(' + c('Latest End') + '="","No",IF(' + c('Latest End') + '>=CFG_today,"Yes","No"))',
      '=IF(' + c('Active') + '="Yes",' + c('Latest End') + '-CFG_today,"")',
      '=IF(OR(' + c('Active') + '<>"Yes",' + c('Pct Spent') + '="",' + c('Pct Time') + '=""),"",IF(ROUND((' + c('Pct Spent') + '-' + c('Pct Time') + ')*100,6)<-CFG_burnTolerance,"Behind",IF(ROUND((' + c('Pct Spent') + '-' + c('Pct Time') + ')*100,6)>CFG_burnTolerance,"Ahead","On pace")))',
      '=IF(' + c('Financial Status') + '<>"Closed","",IF(' + c('Budget') + '-' + c('Spent') + '>=CFG_underspendMinimum,' + c('Budget') + '-' + c('Spent') + ',0))',
      '=IF(' + c('Financial Status') + '<>"Closed","",IF(' + c('Spent') + '-' + c('Budget') + '>=CFG_underspendMinimum,' + c('Spent') + '-' + c('Budget') + ',0))'
    ];
  }

  /** Award Summary rows (header first). */
  function awardRows(awardsHeader, awardsRows, settings, L) {
    var keys = awardKeys(awardsHeader, awardsRows, settings);
    var out = [AWARD_HEADERS.slice()];
    keys.forEach(function (a, i) { out.push(awardRow(a, i + 2, L)); });
    return out;
  }

  var MONTHLY_HEADERS = ['Dataset', 'Fiscal Year', 'Fiscal Month', 'Month', 'Rows', 'Amount', 'Direct', 'Indirect', 'Cost Share', 'Counted'];

  /** Monthly Summary rows for the given fiscal years (header first). */
  function monthlyRows(years, settings, L) {
    var out = [MONTHLY_HEADERS.slice()];
    var r = 2;
    ['Awards', 'Submissions', 'Expenditures', 'Cost Share'].forEach(function (tab) {
      years.forEach(function (fy) {
        for (var fm = 1; fm <= 12; fm++) {
          var c = function (f) { return L.col('Monthly Summary', f) + r; };
          var R = function (f) { return L.range(tab, f); };
          var base = [[R('Fiscal Year'), c('Fiscal Year')], [R('Fiscal Month'), c('Fiscal Month')]];
          var row = [tab, fy, fm, Engine.fiscal.monthShort(fm, settings.fyStartMonth),
            '=' + X.ifs('COUNTIFS', null, base), '=' + X.ifs('SUMIFS', R('Amount'), base)];
          if (tab === 'Expenditures') {
            row.push('=' + X.ifs('SUMIFS', R('Amount'), base.concat([[R('Cost Group'), '"Direct"'], [R('Is Cost Share'), '"No"']])));
            row.push('=' + X.ifs('SUMIFS', R('Amount'), base.concat([[R('Cost Group'), '"Indirect"'], [R('Is Cost Share'), '"No"']])));
            row.push('=' + X.ifs('SUMIFS', R('Amount'), base.concat([[R('Is Cost Share'), '"Yes"']])));
            row.push('');
          } else if (tab === 'Cost Share') {
            row.push('', '', '=' + X.ifs('SUMIFS', R('Amount'), base), '');
          } else {
            row.push('', '', '', '=' + X.ifs('COUNTIFS', null, base.concat([[R('Is Counted'), '"Yes"']])));
          }
          out.push(row);
          r++;
        }
      });
    });
    return out;
  }

  return { AWARD_HEADERS: AWARD_HEADERS, MONTHLY_HEADERS: MONTHLY_HEADERS, awardKeys: awardKeys, awardRows: awardRows, monthlyRows: monthlyRows, latestIncrements: latestIncrements };
})();


// ---- 80_workflows.js ----
/**
 * Workflows and service levels, worked out from Status History.
 *
 * The Statuses document's Workflows tab lists each workflow's steps: the status (and sub-status), the team that has the
 * record, whether the clock is running, on hold or stopped, and the target days. Every record's statuses are walked in
 * order, so the times are the same however often the Data Hub is refreshed:
 *   Status Tracking   the records in a step now, with the days there: total, with the team, and on hold
 *   Finished Times    one row for every step that has ended, and one for every workflow that has finished
 * An "area" is the dashboard status: the steps that share one are shown together.
 */
Engine.workflows = (function () {
  var U = Engine.util;

  var HEADERS = ['Workflow', 'Step', 'System status', 'System sub-status', 'Team', 'Clock', 'Waiting on', 'Target days', 'Next steps', 'Ends the workflow', 'Effective from', 'Effective to', 'Notes'];
  var TRACK_HEADERS = ['Record ID', 'Action', 'Type', 'Workflow', 'Status', 'Sub-status', 'Status Date', 'Area', 'Team', 'Hold reason', 'Area Entered', 'Days in Status', 'Days in Area',
    'Team Days', 'Hold Days', 'Age Group', 'Target days', 'Over Target', 'Status target days', 'Over Status Target', 'Workflow Entered', 'Timed by'];
  var FINISHED_HEADERS = ['Record ID', 'Action', 'Type', 'Workflow', 'Level', 'Status', 'Sub-status', 'Team', 'Clock', 'Waiting on', 'Entered', 'Left', 'Days', 'Team Days', 'Hold Days',
    'How it left', 'Timed by', 'Fiscal Year', 'Fiscal Month'];
  var WHOLE = 'Whole workflow', STEP = 'Step';

  /** Read the Workflows tab. R: Engine.status.rules(...), which gives each status its dashboard name. */
  function parse(rows, R) {
    var hdr = (rows[0] || []).map(U.key), at = {}, byStatus = {}, areas = {}, wfs = [];
    HEADERS.forEach(function (h) { at[h] = hdr.indexOf(U.key(h)); });
    var g = function (r, n) { return at[n] < 0 ? '' : r[at[n]]; };
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i], st = U.text(g(r, 'System status'));
      if (!st) continue;
      var f = U.date(g(r, 'Effective from')), t = U.date(g(r, 'Effective to')), rule = R && R.status(st, g(r, 'System sub-status'), f || undefined);
      var e = { workflow: U.text(g(r, 'Workflow')) || 'Default', status: st, sub: U.text(g(r, 'System sub-status')), team: U.text(g(r, 'Team')), clock: U.text(g(r, 'Clock')) || 'Running',
        waiting: U.text(g(r, 'Waiting on')), target: U.num(g(r, 'Target days')), ends: /^y/i.test(U.text(g(r, 'Ends the workflow'))), area: (rule && rule.dash) || st,
        from: f ? f.getTime() : -8.64e15, to: t ? t.getTime() + 86399999 : 8.64e15, now: !t || t.getTime() >= Date.now() - 86400000 };
      var k = Engine.status.nameKey(st);
      (byStatus[k] = byStatus[k] || []).push(e);
      if (wfs.indexOf(e.workflow) < 0) wfs.push(e.workflow);
      if (e.ends || e.clock === 'Stopped' || !e.now) continue;
      var ak = e.workflow + '|' + e.area, a = areas[ak] = areas[ak] || { workflow: e.workflow, area: e.area, target: null, order: Object.keys(areas).length, main: 0 };
      // The area's own target comes from its one running row without a sub-status.
      if (!e.sub && e.clock === 'Running') { a.main++; a.target = a.main === 1 ? e.target : null; }
    }
    return { byStatus: byStatus, areas: areas, workflows: wfs };
  }

  /** The step for a status: the workflow the record is already in first, the sub-status's own row before the status's. */
  function lookup(map, status, sub, workflow, when) {
    var list = (map.byStatus[Engine.status.nameKey(status)] || []).filter(function (e) { return when === undefined || (e.from <= when && when <= e.to); });
    if (!list.length) return null;
    var k = Engine.status.nameKey(sub), nk = Engine.status.nameKey;
    var exact = k ? list.filter(function (e) { return nk(e.sub) === k; }) : [], plain = list.filter(function (e) { return !e.sub; });
    var pick = function (l) { return (workflow && l.filter(function (e) { return e.workflow === workflow; })[0]) || null; };
    return pick(exact) || pick(plain) || exact[0] || plain[0] || null;
  }

  function days(from, to, settings) {
    return settings.businessDays ? U.businessDaysBetween(from, to, settings.holidays) : U.daysBetween(from, to);
  }

  function groups(buckets) {
    var b = buckets.map(Number), out = [], lo = 0;
    b.forEach(function (x) { out.push(lo + '–' + x + ' days'); lo = x + 1; });
    out.push('Over ' + b[b.length - 1] + ' days');
    return out;
  }
  function ageGroup(d, buckets) {
    var b = buckets.map(Number), gs = groups(buckets);
    for (var i = 0; i < b.length; i++) if (d <= b[i]) return gs[i];
    return gs[b.length];
  }
  function bucketsOf(settings) { return settings.agingBuckets && settings.agingBuckets.length ? settings.agingBuckets : ['15', '30', '60']; }

  /**
   * Time every record.
   * hist: Engine.status.index(...); map: parse(...); R: the rules; today: Date;
   * dated: { id: [{ t, record: 'Award' | 'Submission', type }] }, used to name the type when the history has none.
   */
  function run(hist, map, R, today, settings, dated) {
    var tracking = [], finished = [], buckets = bucketsOf(settings), end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    var category = function (type, when) { var x = type && (R.type('Award', type, when) || R.type('Submission', type, when)); return x ? x.category : type; };
    var typeNear = function (id, from, to) {
      var list = (dated && (dated[id] || dated[U.baseId(id)])) || [], best = null;
      list.forEach(function (x) { if (x.t < from - 7 * 86400000 || x.t > to + 14 * 86400000) return; var gap = Math.abs(x.t - to); if (!best || gap < best.gap) best = { gap: gap, x: x }; });
      return best ? category(best.x.type, best.x.t) : '';
    };
    Object.keys(hist.by).forEach(function (id) {
      var byAction = {}, order = [];
      hist.by[id].forEach(function (e) { if (!byAction[e.action]) { byAction[e.action] = []; order.push(e.action); } byAction[e.action].push(e); });
      order.forEach(function (action) {
        var list = byAction[action], how = action ? 'Action number' : 'Date', named = '';
        list.forEach(function (e) { if (e.type) named = e.type; });
        var cur = null; // the workflow the record is in
        var row = function (x) {
          x['Record ID'] = id; x.Action = action; x.Workflow = cur.workflow; x['Timed by'] = how;
          x.Type = named ? category(named, cur.start) : typeNear(id, cur.start, x.Left.getTime());
          x['Fiscal Year'] = Engine.fiscal.year(x.Left, settings.fyStartMonth); x['Fiscal Month'] = Engine.fiscal.month(x.Left, settings.fyStartMonth);
          finished.push(x);
        };
        list.forEach(function (e, i) {
          var def = lookup(map, e.status, e.sub, cur && cur.workflow, e.t), at = U.date(e.date), next = list[i + 1], left = next ? U.date(next.date) : end;
          if (!def || (cur && def.workflow !== cur.workflow)) cur = null; // moved on to something that is not in this workflow
          if (!def) return;
          if (def.ends) {
            if (cur && !cur.partial && cur.timed) {
              row({ Level: WHOLE, Status: e.status, 'Sub-status': e.sub, Team: '', Clock: '', 'Waiting on': '', Entered: cur.from, Left: at, Days: days(cur.from, at, settings), 'Team Days': cur.team, 'Hold Days': cur.hold, 'How it left': 'Finished (' + e.status + ')' });
            }
            cur = null;
            return;
          }
          var first = /^First status seen/.test(e.source), guessed = /dated when seen$/.test(e.source);
          if (!cur) cur = { workflow: def.workflow, start: e.t, from: at, team: 0, hold: 0, partial: first, timed: false, area: '', areaFrom: at, areaTeam: 0, areaHold: 0, step: null };
          if (def.clock !== 'Stopped' && !cur.timed) { cur.timed = true; cur.from = at; }
          if (cur.area !== def.area) { cur.area = def.area; cur.areaFrom = at; cur.areaTeam = 0; cur.areaHold = 0; }
          var same = cur.step && cur.step.def === def, n = days(at, left, settings), run = def.clock === 'Running' ? n : 0, held = def.clock === 'On hold' ? n : 0;
          if (!same) cur.step = { def: def, from: at, days: 0, guessed: guessed && first };
          cur.step.days += n; cur.team += run; cur.hold += held; cur.areaTeam += run; cur.areaHold += held;
          if (def.clock === 'Stopped') return;
          if (next) {
            var nd = lookup(map, next.status, next.sub, cur.workflow, next.t);
            if (nd === def) return; // the same step set again: carry on counting
            if (!cur.step.guessed) row({ Level: STEP, Status: e.status, 'Sub-status': e.sub, Team: def.team, Clock: def.clock, 'Waiting on': def.waiting, Entered: cur.step.from, Left: left, Days: cur.step.days,
              'Team Days': def.clock === 'Running' ? cur.step.days : 0, 'Hold Days': def.clock === 'On hold' ? cur.step.days : 0, 'How it left': 'Moved to ' + next.status + (next.sub ? ' › ' + next.sub : '') });
            return;
          }
          var a = map.areas[cur.workflow + '|' + def.area] || {}, dA = days(cur.areaFrom, end, settings), target = a.target === undefined ? null : a.target;
          tracking.push({ 'Record ID': id, 'Action': action, 'Type': named ? category(named, cur.start) : typeNear(id, cur.start, end.getTime()), 'Workflow': cur.workflow, 'Status': e.status, 'Sub-status': e.sub, 'Status Date': at,
            'Area': def.area, 'Team': def.team, 'Hold reason': def.clock === 'On hold' ? (def.waiting ? 'Waiting on ' + def.waiting : 'On hold') : '', 'Area Entered': cur.areaFrom, 'Days in Status': cur.step.days, 'Days in Area': dA,
            'Team Days': cur.areaTeam, 'Hold Days': cur.areaHold, 'Age Group': ageGroup(dA, buckets), 'Target days': target === null ? '' : target, 'Over Target': target === null ? '' : cur.areaTeam > target ? 'Yes' : 'No',
            'Status target days': def.target === null ? '' : def.target, 'Over Status Target': def.target === null ? '' : cur.step.days > def.target ? 'Yes' : 'No', 'Workflow Entered': cur.from, 'Timed by': how });
        });
      });
    });
    return { tracking: tracking, finished: finished };
  }

  /** Current aging per area: counts by age group, median days, over target (days with the team), by hold reason. */
  function aging(tracking, map, settings) {
    var gs = groups(bucketsOf(settings)), out = [];
    Object.keys(map.areas).sort(function (x, y) { return map.areas[x].order - map.areas[y].order; }).forEach(function (k) {
      var a = map.areas[k];
      var items = tracking.filter(function (t) { return t['Workflow'] === a.workflow && t['Area'] === a.area; });
      var byGroup = gs.map(function (g) { return items.filter(function (t) { return t['Age Group'] === g; }).length; });
      var holds = {};
      items.forEach(function (t) { if (t['Hold reason']) holds[t['Hold reason']] = (holds[t['Hold reason']] || 0) + 1; });
      var over = a.target === null ? null : items.filter(function (t) { return Number(t['Team Days']) > a.target; }).length;
      var timed = items.filter(function (t) { return U.text(t['Status target days']) !== ''; });
      out.push({ workflow: a.workflow, area: a.area, target: a.target, statusTimed: timed.length,
        statusOver: timed.filter(function (t) { return U.text(t['Over Status Target']) === 'Yes'; }).length, count: items.length, groups: gs, byGroup: byGroup,
        median: U.median(items.map(function (t) { return t['Days in Area']; })), team: U.median(items.map(function (t) { return Number(t['Team Days']); })), over: over, holds: holds });
    });
    return out;
  }

  /** Award and submission dates by record, so a finished workflow can be given its type. */
  function datedTypes(awards, submissions) {
    var out = {};
    [[awards, 'Award', 'Award Date', 'Award Type'], [submissions, 'Submission', 'Submission Date', 'Submission Type']].forEach(function (x) {
      var p = x[0];
      if (!p || !p.rows) return;
      var id = p.header.indexOf('Proposal ID'), d = p.header.indexOf(x[2]), t = p.header.indexOf(x[3]);
      if (id < 0 || d < 0 || t < 0) return;
      p.rows.forEach(function (r) { var k = U.text(r[id]), w = U.date(r[d]); if (k && w && U.text(r[t])) (out[k] = out[k] || []).push({ t: w.getTime(), record: x[1], type: U.text(r[t]).replace(/\s*\*+$/, '') }); });
    });
    return out;
  }

  return { WHOLE: WHOLE, STEP: STEP, HEADERS: HEADERS, TRACK_HEADERS: TRACK_HEADERS, FINISHED_HEADERS: FINISHED_HEADERS, parse: parse, lookup: lookup,
    run: run, aging: aging, ageGroup: ageGroup, groups: groups, datedTypes: datedTypes };
})();


// ---- 85_checks.js ----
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


// ---- 88_snapshots.js ----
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


// ---- 90_measures.js ----
/**
 * Measures: every number on the dashboard is a row on the Measures tab.
 *
 * Columns: Measure ID | Name | Dataset | Aggregation | Value field | Filters | Second measure | Year field |
 *          Format | Description | Target | Warning level | Better when | Unit | On
 * Aggregations: Sum (plus the Second measure, when there is one) · Count · Average · Median · Ratio (this measure's numerator over the Second measure) ·
 *               Latest (a snapshot tab with no fiscal year, such as Award Summary or Status).
 * Filters: "Field=Value; Field<>Value; Field>=Value" — every condition must hold.
 */
Engine.measures = (function () {
  var U = Engine.util;

  var HEADERS = ['Measure ID', 'Name', 'Dataset', 'Aggregation', 'Value field', 'Filters', 'Second measure', 'Year field',
    'Format', 'Description', 'Target', 'Warning level', 'Better when', 'Unit', 'On'];

  function m(id, name, dataset, agg, value, filters, desc, o) {
    o = o || {};
    return { id: id, name: name, dataset: dataset, agg: agg, value: value || '', filters: filters || '', second: o.second || '',
      yearField: o.yearField || (dataset === 'Award Summary' || dataset === 'Status Tracking' ? '' : 'Fiscal Year'),
      format: o.format || (agg === 'Count' ? 'count' : agg === 'Ratio' ? 'percent' : 'money'), description: desc,
      target: o.target === undefined ? '' : o.target, warning: o.warning === undefined ? '' : o.warning, better: o.better || '', unit: o.unit || '', on: o.on === false ? 'No' : 'Yes' };
  }

  var DEFAULTS = [
    m('sub_count', 'Proposals submitted', 'Submissions', 'Count', 'Proposal ID', 'Is Counted=Yes', 'Proposals submitted in the period. The Statuses document says which statuses and types count.'),
    m('sub_amount', 'Amount requested', 'Submissions', 'Sum', 'Amount', 'Is Counted=Yes; Include Dollars=Yes', 'Total sponsor costs requested by the proposals counted in the period.'),
    m('sub_awarded', 'Submissions won', 'Submissions', 'Count', 'Proposal ID', 'Is Counted=Yes; Outcome=Won', 'Counted submissions whose status says the sponsor said yes.'),
    m('sub_decided', 'Submissions decided', 'Submissions', 'Count', 'Proposal ID', 'Is Counted=Yes; Decided=Yes', 'Counted submissions that were won or not won. Withdrawn proposals and others marked "Leave out" are not part of it.'),
    m('sub_undecided', 'Awaiting a decision', 'Submissions', 'Count', 'Proposal ID', 'Is Counted=Yes; Outcome=Undecided', 'Counted submissions with no decision yet. They are left out of the success rate until there is one.'),
    m('sub_success', 'Success rate', 'Submissions', 'Ratio', '', '', 'Submissions won divided by submissions decided (won or not won). Undecided and withdrawn proposals are left out.', { second: 'sub_decided', format: 'percent' }),
    m('pre_count', 'Pre-proposals submitted', 'Submissions', 'Count', 'Proposal ID', 'Is Counted=Separately', 'Pre-proposals and letters of intent, counted apart from proposals so that nothing is counted twice.'),
    m('pre_amount', 'Pre-proposal amount', 'Submissions', 'Sum', 'Amount', 'Is Counted=Separately; Include Dollars=Yes', 'Total sponsor costs on pre-proposals. Not part of the amount requested.'),
    m('sub_days', 'Median days to award', 'Submissions', 'Median', 'Days to Award', 'Is Original=Yes; Was Awarded=Yes', 'Median days from submission to the first award date, for the submission types that the Statuses document includes (usually not supplements).', { format: 'days' }),
    m('awd_amount', 'Awards received', 'Awards', 'Sum', 'Amount', 'Include Dollars=Yes', 'Total of award increments received in the period.'),
    m('awd_count', 'Award increments', 'Awards', 'Count', 'Proposal ID', 'Is Counted=Yes', 'Award increments received in the period. The Statuses document says which award types count (usually not no-cost extensions or corrections).'),
    m('awd_new', 'New awards', 'Awards', 'Count', 'Proposal ID', 'Is New=Yes', 'First increments of new awards.'),
    m('awd_median', 'Median award increment', 'Awards', 'Median', 'Amount', 'Is Counted=Yes', 'Middle award increment by amount, for the award types that count.'),
    m('exp_total', 'Expenditures (direct + indirect)', 'Expenditures', 'Sum', 'Amount', 'Is Cost Share<>Yes', 'Spending on sponsored projects, excluding cost share.'),
    m('exp_direct', 'Direct costs', 'Expenditures', 'Sum', 'Amount', 'Is Cost Share<>Yes; Cost Group=Direct', 'Spending in every cost category that is not indirect, excluding cost share.'),
    m('exp_indirect', 'Indirect costs (F&A)', 'Expenditures', 'Sum', 'Amount', 'Is Cost Share<>Yes; Cost Group=Indirect', 'Indirect (F&A) costs, excluding cost share. The "Indirect cost categories" setting says which cost categories are indirect.'),
    m('exp_costshare', 'Cost share spent', 'Expenditures', 'Sum', 'Amount', 'Is Cost Share=Yes', 'Institutional cost share spent on sponsored projects. Never part of sponsored spending.', { second: 'cs_file' }),
    m('cs_file', 'Cost share from its own file', 'Cost Share', 'Sum', 'Amount', '', 'Cost share spending loaded from the Cost Share file. Included in Cost share spent.'),
    m('exp_rate', 'Effective indirect rate', 'Expenditures', 'Ratio', '', 'Is Cost Share<>Yes; Cost Group=Indirect', 'Indirect (F&A) costs divided by direct costs, excluding cost share.', { second: 'exp_direct', format: 'percent' }),
    m('hl_active', 'Active awards', 'Award Summary', 'Count', 'Proposal Key', 'Active=Yes', 'Awards whose latest end date, across all increments, is today or later. The award\'s status is not used.'),
    m('hl_end30', 'Ending in 30 days', 'Award Summary', 'Count', 'Proposal Key', 'Active=Yes; Days Left<=30', 'Active awards whose latest awarded increment ends within 30 days.'),
    m('hl_end60', 'Ending in 60 days', 'Award Summary', 'Count', 'Proposal Key', 'Active=Yes; Days Left<=60', 'Active awards whose latest awarded increment ends within 60 days.'),
    m('hl_end90', 'Ending in 90 days', 'Award Summary', 'Count', 'Proposal Key', 'Active=Yes; Days Left<=90', 'Active awards whose latest awarded increment ends within 90 days.'),
    m('hl_ahead', 'Ahead of time', 'Award Summary', 'Count', 'Proposal Key', 'Pace=Ahead', 'Active awards whose % of budget spent is more than the tolerance above their % of time elapsed. The tolerance is the "Spending pace tolerance (points)" setting: 15 percentage points unless changed on the Settings tab. Example: with 40% of the time gone, an award is ahead once more than 55% of its budget is spent.'),
    m('hl_budget_active', 'Budget of active awards', 'Award Summary', 'Sum', 'Budget', 'Active=Yes', 'Total awarded to date on active awards.'),
    m('hl_overspent', 'Overspent on closed awards', 'Award Summary', 'Sum', 'Overspent', 'Financial Status=Closed', 'Spending above budget on awards closed in the financial system, by the fiscal year the award ended. Amounts under "Ignore balances under ($)" on the Settings tab ($100 unless changed) are treated as zero.', { yearField: 'Ended FY' }),
    m('hl_behind', 'Behind on spending', 'Award Summary', 'Count', 'Proposal Key', 'Pace=Behind', 'Active awards whose % of budget spent is more than the tolerance below their % of time elapsed. The tolerance is the "Spending pace tolerance (points)" setting: 15 percentage points unless changed on the Settings tab. Example: with 40% of the time gone, an award is behind while less than 25% of its budget is spent.'),
    m('hl_unspent', 'Unspent on closed awards', 'Award Summary', 'Sum', 'Unspent', 'Financial Status=Closed', 'Budget left on awards closed in the financial system, by the fiscal year the award ended. Balances under "Ignore balances under ($)" on the Settings tab ($100 unless changed) are treated as zero.', { yearField: 'Ended FY' }),
    m('hl_unspent_n', 'Closed awards with unspent budget', 'Award Summary', 'Count', 'Proposal Key', 'Financial Status=Closed; Unspent>0', 'Closed awards that left budget unspent.', { yearField: 'Ended FY' }),
    m('hl_budget_closed', 'Budget of closed awards', 'Award Summary', 'Sum', 'Budget', 'Financial Status=Closed', 'Total budget of awards closed in the financial system.', { yearField: 'Ended FY' }),
    m('hl_unspent_pct', 'Unspent as % of budget', 'Award Summary', 'Ratio', '', 'Financial Status=Closed', 'Unspent budget divided by the budget of closed awards.', { second: 'hl_budget_closed', yearField: 'Ended FY', format: 'percent' }),
    m('sl_days', 'Median days to finish', 'Finished Times', 'Median', 'Days', 'Level=Whole workflow', 'Median days from a workflow\'s first timed status to its last, by the date it finished. Team time and time on hold together.', { format: 'days' }),
    m('sl_team', 'Median team days', 'Finished Times', 'Median', 'Team Days', 'Level=Whole workflow', 'Median days the clock was running, for workflows finished in the period. Time on hold is left out.', { format: 'days' }),
    m('sl_hold', 'Median days on hold', 'Finished Times', 'Median', 'Hold Days', 'Level=Whole workflow', 'Median days spent waiting on someone else, for workflows finished in the period.', { format: 'days' }),
    m('sl_step', 'Median days in a step', 'Finished Times', 'Median', 'Team Days', 'Level=Step; Clock=Running', 'Median days a team had a record before passing it on.', { format: 'days' }),
    m('sl_count', 'Records finished', 'Finished Times', 'Count', 'Record ID', 'Level=Whole workflow', 'Records that finished a workflow in the period.'),
    m('hl_overspent_n', 'Overspent closed awards', 'Award Summary', 'Count', 'Proposal Key', 'Financial Status=Closed; Overspent>0', 'Closed awards that spent more than their budget.', { yearField: 'Ended FY' })
  ];
  // A Ratio's numerator is the measure with the same filters and value; the ones above borrow these.
  var NUMERATOR = { sub_success: 'sub_awarded', exp_rate: 'exp_indirect', hl_unspent_pct: 'hl_unspent' };

  function templateRows() {
    var rows = [HEADERS.slice()];
    DEFAULTS.forEach(function (d) {
      rows.push([d.id, d.name, d.dataset, d.agg, d.value || (NUMERATOR[d.id] ? '=' + NUMERATOR[d.id] : ''), d.filters, d.second, d.yearField,
        d.format, d.description, d.target, d.warning, d.better, d.unit, d.on]);
    });
    return rows;
  }

  function parse(rows) {
    var hdr = rows[0].map(U.key), out = {};
    function g(r, n) { var i = hdr.indexOf(U.key(n)); return i >= 0 ? r[i] : ''; }
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i], id = U.text(g(r, 'Measure ID'));
      if (!id) continue;
      out[id] = { id: id, name: U.text(g(r, 'Name')), dataset: U.text(g(r, 'Dataset')), agg: U.text(g(r, 'Aggregation')) || 'Sum',
        value: U.text(g(r, 'Value field')), filters: U.text(g(r, 'Filters')), second: U.text(g(r, 'Second measure')),
        yearField: U.text(g(r, 'Year field')), format: U.text(g(r, 'Format')) || 'number', description: U.text(g(r, 'Description')),
        target: U.num(g(r, 'Target')), warning: U.num(g(r, 'Warning level')), better: U.text(g(r, 'Better when')), unit: U.text(g(r, 'Unit')),
        on: !/^n/i.test(U.text(g(r, 'On'))) };
    }
    return out;
  }

  function defaults() {
    var o = {};
    templateRows().slice(1).forEach(function (r) { o[r[0]] = true; });
    return parse(templateRows());
  }

  /** "Field=Value; Field<>Value" → [{field, op, value}]. */
  function parseFilters(s) {
    var out = [];
    U.text(s).split(/\s*;\s*/).forEach(function (part) {
      if (!part) return;
      var mm = /^(.+?)\s*(<>|>=|<=|=|>|<)\s*(.*)$/.exec(part);
      if (mm) out.push({ field: mm[1].trim(), op: mm[2], value: mm[3].trim() });
    });
    return out;
  }

  /** SUMIFS criterion text for a filter. */
  function criterion(fl) {
    var v = fl.value;
    if (fl.op === '=' && v === '') return '""';
    if (fl.op === '<>' && v === '') return '"<>"';
    if (/^-?\d+(\.\d+)?$/.test(v) && fl.op !== '=' && fl.op !== '<>') return '"' + fl.op + v + '"';
    return Engine.formulas.str(fl.op + v.replace(/[~*?]/g, '~$&'));
  }

  /** Boolean array expression for a filter (for MEDIAN(FILTER(...))). */
  function boolExpr(fl, range) {
    var v = /^-?\d+(\.\d+)?$/.test(fl.value) ? fl.value : Engine.formulas.str(fl.value);
    return range + fl.op + v;
  }

  /** Status of a value against a measure's target: On target | Watch | Off target | '' (no target). */
  function slaStatus(meas, value) {
    if (meas.target === null || meas.target === undefined || value === null || value === '' || isNaN(value)) return '';
    var lowerBetter = !/^h/i.test(meas.better);
    var t = meas.target, w = meas.warning === null || meas.warning === undefined ? t : meas.warning;
    if (lowerBetter) return value <= t ? 'On target' : value <= w ? 'Watch' : 'Off target';
    return value >= t ? 'On target' : value >= w ? 'Watch' : 'Off target';
  }

  return { HEADERS: HEADERS, DEFAULTS: DEFAULTS, NUMERATOR: NUMERATOR, templateRows: templateRows, parse: parse, defaults: defaults,
    parseFilters: parseFilters, criterion: criterion, boolExpr: boolExpr, slaStatus: slaStatus };
})();


// ---- 91_colors.js ----
/**
 * Brand colors: reading what people type, and a chart palette that carries the brand without losing
 * the color-blind-friendly design.
 *
 * Accepted: #0033A0, 0033A0, #03A, "0, 51, 160", rgb(0, 51, 160). Pantone (PMS) numbers are print inks with no
 * single screen equivalent, so they are not converted: brand guides list the screen (HEX or RGB) value for
 * each Pantone color, and that is the value to use.
 *
 * Chart palette: the muted palette by Paul Tol (designed to stay distinct for the common kinds of color
 * blindness). The brand color takes the first place and the second brand color the second, but only when each
 * stays distinct from the other under simulated protanopia, deuteranopia and tritanopia and is dark enough to
 * see on white; palette colors too close to a brand color are dropped.
 */
Engine.colors = (function () {
  var TOL = ['#332288', '#44AA99', '#CC6677', '#DDCC77', '#88CCEE', '#882255', '#117733', '#AA4499', '#999933', '#DDDDDD'];
  var MIN_DE = 20;        // smallest color difference (CIE76) between two series, in every simulation
  var MIN_GRAPHIC = 2.2;  // smallest contrast with white for a chart mark (light tints are still used for earlier years)

  /** '#rrggbb', or null. { pantone: true } when the text is a Pantone number. */
  function parse(v) {
    var s = String(v === undefined || v === null ? '' : v).trim();
    if (!s) return null;
    if (/pantone|pms|\b\d{3,4}\s*[cu]\b/i.test(s)) return { pantone: true };
    var m = /^#?([0-9a-f]{6})$/i.exec(s);
    if (m) return '#' + m[1].toLowerCase();
    m = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s);
    if (m) return ('#' + m[1] + m[1] + m[2] + m[2] + m[3] + m[3]).toLowerCase();
    m = /^(?:rgb\s*\()?\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*\)?$/i.exec(s);
    if (m && +m[1] <= 255 && +m[2] <= 255 && +m[3] <= 255) return '#' + [m[1], m[2], m[3]].map(function (x) { var h = (+x).toString(16); return h.length < 2 ? '0' + h : h; }).join('');
    return null;
  }

  function rgb(hex) { var c = String(hex).replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(c.substr(i, 2), 16) / 255; }); }
  function lin(x) { return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }
  function unlin(x) { x = Math.max(0, Math.min(1, x)); return x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; }

  // Color-blindness simulation (Viénot, Brettel & Mollon 1999 for protan/deutan; Brettel-style matrix for tritan), on linear RGB.
  var SIM = {
    protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]]
  };

  function simulate(hex, kind) {
    var c = rgb(hex).map(lin);
    if (!kind) return c;
    var M = SIM[kind];
    return M.map(function (row) { return Math.max(0, Math.min(1, row[0] * c[0] + row[1] * c[1] + row[2] * c[2])); });
  }

  function lab(linRgb) {
    var r = linRgb[0], g = linRgb[1], b = linRgb[2];
    var X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
    var f = function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; };
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
  }

  /** Smallest CIE76 difference between two colors, for normal vision and the three simulations. */
  function difference(a, b) {
    var worst = Infinity;
    [null, 'protanopia', 'deuteranopia', 'tritanopia'].forEach(function (k) {
      var x = lab(simulate(a, k)), y = lab(simulate(b, k));
      var d = Math.sqrt(Math.pow(x[0] - y[0], 2) + Math.pow(x[1] - y[1], 2) + Math.pow(x[2] - y[2], 2));
      if (d < worst) worst = d;
    });
    return worst;
  }

  function contrastWhite(hex) {
    var v = rgb(hex).map(lin);
    var L = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    return 1.05 / (L + 0.05);
  }

  /**
   * The chart palette and the reasons for it.
   * Returns { palette: [...10 colors], usesBrand, usesAccent, notes: [plain-language notes] }.
   */
  function palette(brand, accent) {
    brand = typeof parse(brand) === 'string' ? parse(brand) : null;
    accent = typeof parse(accent) === 'string' ? parse(accent) : null;
    var notes = [], lead = [];
    if (brand) {
      if (contrastWhite(brand) >= MIN_GRAPHIC) lead.push(brand);
      else notes.push('The brand color is too light to draw chart marks on white, so charts start with the standard palette.');
    }
    if (accent) {
      var ok = contrastWhite(accent) >= MIN_GRAPHIC, d = lead.length ? difference(lead[0], accent) : Infinity;
      if (!ok) notes.push('The second brand color is too light to draw chart marks on white, so charts use the standard palette for the second series.');
      else if (d < MIN_DE) notes.push('The two brand colors look too alike for people with some kinds of color blindness, so charts use the standard palette for the second series. The header still shows both.');
      else lead.push(accent);
    }
    var out = lead.slice();
    TOL.forEach(function (c) {
      if (out.indexOf(c.toLowerCase()) >= 0 || out.indexOf(c) >= 0) return;
      if (lead.some(function (l) { return difference(l, c) < MIN_DE; })) return;
      out.push(c);
    });
    if (brand && accent && lead.length === 2) notes.push('Charts with two or more series use the brand color, then the second brand color, then the color-blind-friendly palette.');
    return { palette: out.slice(0, 10), usesBrand: lead.indexOf(brand) >= 0, usesAccent: !!accent && lead.indexOf(accent) >= 0, notes: notes };
  }

  return { TOL: TOL, parse: parse, difference: difference, contrastWhite: contrastWhite, palette: palette, simulate: simulate };
})();


// ---- 92_aicopy.js ----
/**
 * The AI copy: a values-only copy of the Data Hub that the Data Hub Assistant answers from.
 *
 *   DATA   one table, the same columns on every row. Award and submission increments are one row each;
 *          expenditures are summarized to one row per project × fund × department × month × cost category × cost share.
 *          Column names are the Data Hub's own field names, so a measure's filters (Is NCE=No, Cost Group=Direct…)
 *          work on DATA exactly as they do on the Data Hub tabs.
 *   GUIDE  sections, each starting with a "[section] Name" row and a header row: About, Columns, Measures,
 *          Tabs, Notes, Checks, Monthly Summary.
 *   The other tabs of the Data Hub follow, one each (TABS_TOO): today's position of every award, projects, status history,
 *   service levels, data quality, snapshots, reference lists and any dataset the institution added.
 *
 * Only fields marked "Assistant sees = Yes" on the Data Dictionary reach the copy; the others are left blank and
 * named on GUIDE. Nothing here touches a spreadsheet: the Google layer reads the tabs and writes the result.
 */
Engine.aicopy = (function () {
  var U = Engine.util;
  var VERSION = 3;

  /**
   * DATA columns. src: the Data Hub field it comes from on each tab (missing = blank on that dataset).
   * via: a column derived from another column (names from the Org Map), hidden when that column is hidden.
   */
  var COLUMNS = [
    { name: 'Dataset', d: 'Awards, Submissions or Expenditures. Always filter on it: the datasets mean different things.' },
    { name: 'Data Hub row', d: 'Row of the record on its Data Hub tab (Awards or Submissions). Blank for expenditures, which are summarized.' },
    { name: 'Data Hub rows', d: 'How many Data Hub rows this row stands for (1 for awards and submissions; the expenditure rows summarized).' },
    { name: 'Proposal Key', src: { Awards: 'Proposal Key', Submissions: 'Proposal Key', Expenditures: 'Proposal Key' }, d: 'The award or proposal, used to match datasets. NOT FOUND for spending on a project with no award.' },
    { name: 'Proposal ID', src: { Awards: 'Proposal ID', Submissions: 'Proposal ID' }, d: 'The proposal system\'s record number as exported.' },
    { name: 'Award ID', src: { Awards: 'Award ID', Expenditures: 'Award ID' }, d: 'The financial system\'s award number.' },
    { name: 'Title', src: { Awards: 'Title', Submissions: 'Title' }, d: 'Project title.' },
    { name: 'Date', src: { Awards: 'Award Date', Submissions: 'Submission Date', Expenditures: 'Period' }, type: 'date',
      d: 'Award date, submission date, or the accounting month of the spending.' },
    { name: 'Fiscal Year', src: { Awards: 'Fiscal Year', Submissions: 'Fiscal Year', Expenditures: 'Fiscal Year' }, d: 'Named by the year it ends.' },
    { name: 'Fiscal Month', src: { Awards: 'Fiscal Month', Submissions: 'Fiscal Month', Expenditures: 'Fiscal Month' }, d: '1 = the first month of the fiscal year.' },
    { name: 'College Code', src: { Awards: 'College Code', Submissions: 'College Code', Expenditures: 'College Code' }, d: 'College of the lead department today (for spending, the award\'s college).' },
    { name: 'College Name', via: 'College Code', d: 'From the Org Map.' },
    { name: 'Department Code', src: { Awards: 'Department Code', Submissions: 'Department Code', Expenditures: 'Department Code' }, d: 'Lead department (for spending, the department charged).' },
    { name: 'Department Name', via: 'Department Code', d: 'From the Org Map.' },
    { name: 'Sponsor', src: { Awards: 'Sponsor', Submissions: 'Sponsor', Expenditures: 'Sponsor' }, d: 'Direct sponsor (for spending, from the award\'s latest increment).' },
    { name: 'Prime Sponsor', src: { Awards: 'Prime Sponsor', Submissions: 'Prime Sponsor' }, d: 'Originating sponsor of a flow-through.' },
    { name: 'Funding Source', src: { Awards: 'Funding Source', Submissions: 'Funding Source', Expenditures: 'Funding Source' }, d: 'Federal, state, private and so on.' },
    { name: 'PI', src: { Awards: 'PI', Submissions: 'PI', Expenditures: 'PI' }, d: 'Principal investigator (for spending, from the award\'s latest increment).' },
    { name: 'Co-PIs', src: { Awards: 'Co-PIs', Submissions: 'Co-PIs' }, d: 'Co-principal investigators, separated by "; " (for spending, from the award\'s latest increment). Every amount is the whole project\'s, not one person\'s share.' },
    { name: 'Program Type', src: { Awards: 'Program Type', Submissions: 'Program Type' }, d: 'As exported.' },
    { name: 'Research Group', src: { Awards: 'Research Group', Submissions: 'Research Group', Expenditures: 'Research Group' }, d: 'Research (basic + applied + development), or the program type.' },
    { name: 'Instrument Type', src: { Awards: 'Instrument Type', Submissions: 'Instrument Type' }, d: 'Grant, contract, cooperative agreement and so on.' },
    { name: 'Award Type', src: { Awards: 'Award Type' }, d: 'Increment type: initial, continuation, supplement, no-cost extension and so on.' },
    { name: 'Submission Type', src: { Submissions: 'Submission Type' }, d: 'New, resubmission, renewal and so on.' },
    { name: 'Status', src: { Awards: 'Status', Submissions: 'Status' }, d: 'Current status, from Status History.' },
    { name: 'Sub-status', src: { Awards: 'Sub-status', Submissions: 'Sub-status' }, d: 'Current sub-status, when the system has them.' },
    { name: 'Is NCE', src: { Awards: 'Is NCE' }, d: 'Yes for no-cost extensions.' },
    { name: 'Is Counted', src: { Awards: 'Is Counted', Submissions: 'Is Counted' }, d: 'Yes, No, Separately (pre-proposals) or Not defined (missing from the Statuses document, so not counted). The Statuses document decides.' },
    { name: 'Include Dollars', src: { Awards: 'Include Dollars', Submissions: 'Include Dollars' }, d: 'Yes when the amount is part of award dollars or the amount requested.' },
    { name: 'Outcome', src: { Submissions: 'Outcome' }, d: 'Won, Not won, Undecided or Leave out (such as withdrawn).' },
    { name: 'Decided', src: { Submissions: 'Decided' }, d: 'Yes once a submission is won or not won. The success rate uses only these.' },
    { name: 'Is Original', src: { Submissions: 'Is Original' }, d: 'Yes for counted submissions that are not supplements.' },
    { name: 'Is New', src: { Awards: 'Is New' }, d: 'Yes for the first increment of a new award.' },
    { name: 'Was Awarded', src: { Submissions: 'Was Awarded' }, d: 'Yes when the proposal has an award in Awards. For the success rate use Outcome.' },
    { name: 'Days to Award', src: { Submissions: 'Days to Award' }, d: 'Days from submission to the first award date.' },
    { name: 'Cost Category', src: { Expenditures: 'Cost Category' }, d: 'Expenditure category.' },
    { name: 'Cost Group', src: { Expenditures: 'Cost Group' }, d: 'Direct or Indirect (F&A).' },
    { name: 'Is Cost Share', src: { Expenditures: 'Is Cost Share' }, d: 'Yes for institutional cost share, from the Cost Share file or from cost share projects. Every spending measure leaves it out except cost share spent.' },
    { name: 'Amount', src: { Awards: 'Amount', Submissions: 'Amount', Expenditures: 'Amount' }, d: 'Dollars: awarded, requested, or spent.' },
    { name: 'Count', d: 'Awards and submissions: 1, or 0 for a row that counts leave out. Expenditures: 0. A shortcut; the measures count rows.' }
  ];
  var NAMES = COLUMNS.map(function (c) { return c.name; });
  var TABS = ['Awards', 'Submissions', 'Expenditures'];
  // Working columns that say nothing to a reader, and "Department" as exported (its code and name are there).
  var LEFT_OUT = { 'Department': 1, 'Status Rule': 1, 'Type Rule': 1, 'Outcome Rule': 1, 'Status Matched By': 1, 'Project Key': 1 };
  var MAX_CELLS = 7000000; // a Google Sheet holds 10 million

  /** DATA columns for this Data Hub: the standard ones, then every other field of the three tabs, added ones included. */
  function columnsFor(config, withoutExtraSpending) {
    var used = { Awards: {}, Submissions: {}, Expenditures: {} }, extra = [], at = {};
    COLUMNS.forEach(function (c) { Object.keys(c.src || {}).forEach(function (t) { used[t][c.src[t]] = true; }); });
    TABS.forEach(function (t) {
      if (t === 'Expenditures' && withoutExtraSpending) return;
      var ds = config && config.datasets && config.datasets[DS_ID[t]];
      (ds ? ds.fields : []).forEach(function (fd) {
        if (used[t][fd.name] || LEFT_OUT[fd.name] || NAMES.indexOf(fd.name) >= 0) return;
        var c = at[fd.name];
        if (!c) { c = at[fd.name] = { name: fd.name, src: {}, type: fd.type, d: U.text(fd.description) }; extra.push(c); }
        c.src[t] = fd.name;
      });
    });
    return COLUMNS.concat(extra);
  }

  /** The Data Hub's other tabs, copied as they are. year: the column that says which fiscal year a row belongs to. */
  var TABS_TOO = [
    { tab: 'Award Summary', d: 'One row per award, with its position when the copy was made: dates, Active, days left, budget, spent, balance, pace, financial status, PI and co-PIs. It holds every award loaded, including those from before the first fiscal year.' },
    { tab: 'Projects', d: 'One row per project in the financial system, with the award it belongs to.' },
    { tab: 'Status History', d: 'Every status of every proposal and award, with its date.' },
    { tab: 'Status Tracking', d: 'Records in a timed workflow now: where each one is, for how many days, and whether it is over its target.' },
    { tab: 'Finished Times', d: 'How long finished workflows and steps took. Level = Whole workflow or Step.' },
    { tab: 'Data Quality', d: 'What the Data Hub found to fix: one row per item, with the kind of problem under Issue.' },
    { tab: 'Year-End Snapshots', d: 'Figures as they stood when a year end was saved.' },
    { tab: 'ID List', d: 'Which proposal each award number belongs to.' },
    { tab: 'Org Map', d: 'Departments and the college each belongs to today.' },
    { tab: 'Fund List', d: 'Fund codes, and which are cost share.' },
    { tab: 'Statuses', d: 'What each status means and whether it counts, from the Statuses document.' },
    { tab: 'Types', d: 'What each award and submission type counts as, from the Statuses document.' },
    { tab: 'Workflows', d: 'The steps that are timed, their teams and targets, from the Statuses document.' }
  ];
  /** Every other tab the copy can hold, with the datasets this institution added. */
  function otherTabs() {
    return TABS_TOO.concat(Engine.model.DATASETS.filter(function (d) { return d.custom; }).map(function (d) { return { tab: d.tab, d: 'A dataset this institution added.' }; }));
  }
  // Columns of the technical tabs that are worked out from a field someone may have hidden: [dataset, field].
  var MADE_FROM = { 'Budget': ['Awards', 'Amount'], 'Unspent': ['Awards', 'Amount'], 'Overspent': ['Awards', 'Amount'], 'Pct Spent': ['Awards', 'Amount'], 'Pace': ['Awards', 'Amount'],
    'Spent': ['Expenditures', 'Amount'], 'Cost Share Spent': ['Expenditures', 'Amount'], 'First Start': ['Awards', 'Start Date'], 'Latest End': ['Awards', 'End Date'],
    'Active': ['Awards', 'End Date'], 'Days Left': ['Awards', 'End Date'], 'Ended FY': ['Awards', 'End Date'], 'Pct Time': ['Awards', 'End Date'], 'Latest Award Date': ['Awards', 'Award Date'] };

  /** True when a column of another tab must stay blank: hidden on its own tab, or hidden anywhere on the three main tabs. */
  function hiddenOn(tab, name, config, hid) {
    var ds = config && config.datasets && Engine.model.dataset(tab), own = ds && config.datasets[ds.id];
    if (own && own.fields.some(function (f) { return f.name === name && /^n/i.test(U.text(f.assistant)); })) return true;
    var n = name === 'College Name' ? 'College Code' : name === 'Department Name' ? 'Department Code' : name;
    if (tab === 'Org Map' ) return false;
    if (TABS.some(function (t) { return hid[t][n]; })) return true;
    var m = MADE_FROM[name];
    if (!m) return false;
    return !!hid[m[0]][m[1]] || (/^(Unspent|Overspent|Pct Spent|Pace)$/.test(name) && !!hid.Expenditures.Amount);
  }

  /**
   * One of the other tabs, ready to write: [header, ...rows], or null when the Data Hub has nothing on it.
   * input: { values: [header, ...rows], config, awards: [header, ...rows], orgMap: [header, ...rows] } (the last two for Award Summary).
   */
  function otherTab(tab, input) {
    var v = input.values || [], hid = hiddenFields(input.config);
    if (tab === 'Data Quality') v = issues(v, function (n) { return hiddenOn(tab, n, input.config, hid); });
    v = v.filter(function (r, i) { return i === 0 || r.some(function (x) { return x !== '' && x !== null && x !== undefined; }); });
    if (v.length < 2) return null;
    if (tab === 'Award Summary') v = describeAwards(v, input);
    var head = v[0].map(String), blank = head.map(function (n) { return hiddenOn(tab, n, input.config, hid); });
    if (!blank.some(Boolean)) return [head].concat(v.slice(1));
    return [head].concat(v.slice(1).map(function (r) { return r.map(function (x, i) { return blank[i] ? '' : x; }); }));
  }

  /** Award Summary with the names, co-PIs and status that sit on other tabs. */
  function describeAwards(v, input) {
    var s = idx(v[0]), aw = input.awards || [], a = aw.length ? idx(aw[0]) : null, names = orgNames(input.orgMap);
    var from = function (r, f) { var row = a && a(f) >= 0 ? aw[Number(r[s('Latest Increment Row')]) - 1] : null; return row ? row[a(f)] : ''; };
    var days = ['First Start', 'Latest End', 'Latest Award Date'].map(s).filter(function (i) { return i >= 0; });
    return [v[0].concat(['College Name', 'Department Name', 'Co-PIs', 'Status'])].concat(v.slice(1).map(function (r) {
      r = r.slice();
      days.forEach(function (i) { if (typeof r[i] === 'number' && r[i] > 0) r[i] = new Date(1899, 11, 30 + Math.floor(r[i])); }); // a formula's date can come as a number
      return r.concat([names.college[U.text(r[s('College Code')])] || '', names.dept[U.text(r[s('Department Code')])] || '', from(r, 'Co-PIs'), from(r, 'Status')]);
    }));
  }

  /** Data Quality has its lists side by side; here they are one list. */
  function issues(v, hidden) {
    var out = [['Issue', 'Item', 'Details']];
    if (v.length < 3) return out;
    for (var c = 0; c < v[0].length; c++) {
      var title = U.text(v[0][c]).replace(/ \((\d+|none)\)$/, '');
      if (!title) continue;
      var w = 1;
      while (c + w < v[1].length && U.text(v[1][c + w]) && !U.text(v[0][c + w])) w++;
      for (var r = 2; r < v.length; r++) {
        if (U.text(v[r][c]) === '' && (w < 2 || U.text(v[r][c + 1]) === '')) continue;
        var parts = [];
        for (var k = 0; k < w; k++) if (!hidden(U.text(v[1][c + k]))) parts.push(U.text(v[1][c + k]) + ': ' + U.text(v[r][c + k]));
        out.push([title, hidden(U.text(v[1][c])) ? '' : U.text(v[r][c]), parts.join('; ')]);
      }
    }
    return out;
  }

  function orgNames(om) {
    var college = {}, dept = {};
    if (om && om.length) {
      var o = idx(om[0]);
      om.slice(1).forEach(function (r) {
        if (o('College Code') >= 0) college[U.text(r[o('College Code')])] = U.text(r[o('College Name')]);
        if (o('Department Code') >= 0) dept[U.text(r[o('Department Code')])] = U.text(r[o('Department Name')]);
      });
    }
    return { college: college, dept: dept };
  }
  var DS_ID = { Awards: 'awards', Submissions: 'submissions', Expenditures: 'expenditures' };

  /** Fields marked "Assistant sees = No": { Awards: { PI: true }, ... }. */
  function hiddenFields(config) {
    var out = {};
    TABS.forEach(function (t) {
      out[t] = {};
      var ds = config && config.datasets && config.datasets[DS_ID[t]];
      (ds ? ds.fields : []).forEach(function (fd) { if (/^n/i.test(U.text(fd.assistant))) out[t][fd.name] = true; });
    });
    return out;
  }

  /** Which DATA columns are blank on which dataset because a field is hidden; columns hidden everywhere. */
  function visibility(config, cols) {
    var hid = hiddenFields(config), byCol = {};
    cols.forEach(function (c) {
      var src = c.via ? (cols.filter(function (x) { return x.name === c.via; })[0].src) : c.src;
      byCol[c.name] = {};
      if (!src) return;
      Object.keys(src).forEach(function (t) { if (hid[t][src[t]]) byCol[c.name][t] = true; });
    });
    return { hidden: hid, byCol: byCol };
  }

  function idx(header) {
    var h = header.map(String);
    return function (f) { return h.indexOf(f); };
  }

  /**
   * Build the copy.
   * input: { tabs: { Awards|Submissions|Expenditures: [header, ...rows] }, orgMap: [header, ...rows], config, measures,
   *          settings, notes: [[topic, note]], checks: [header, ...rows], monthly: [header, ...rows], madeAt: Date, version }
   *          others: [{ tab, rows, columns: [names] }] for the other tabs already written to the copy }
   * Returns { data: [header, ...rows], guide: [[...]], columns, counts: { Awards, Submissions, Expenditures, expenditureSource } }.
   */
  function build(input) {
    var res = build_(input, columnsFor(input.config));
    // An added spending column with a different value on every row would undo the summary: leave such columns out.
    if (res.data.length * res.data[0].length > MAX_CELLS) res = build_(input, columnsFor(input.config, true));
    return res;
  }

  function build_(input, COLUMNS) {
    var NAMES = COLUMNS.map(function (c) { return c.name; });
    var vis = visibility(input.config, COLUMNS);
    var org = orgNames(input.orgMap), college = org.college, dept = org.dept;
    // Spending gets its co-PIs from the award's latest increment, as it does its PI.
    var coPis = {};
    (function (aw) {
      if (aw.length < 2) return;
      var a = idx(aw[0]), ik = a('Proposal Key'), ic = a('Co-PIs'), id = a('Award Date');
      if (ik < 0 || ic < 0 || vis.byCol['Co-PIs'].Awards) return;
      aw.slice(1).forEach(function (r) {
        var k = U.text(r[ik]), d = U.date(r[id]), t = d ? d.getTime() : 0;
        if (k && (!coPis[k] || t >= coPis[k].t)) coPis[k] = { t: t, v: U.text(r[ic]) };
      });
    })((input.tabs && input.tabs.Awards) || []);
    var rows = [], counts = { expenditureSource: 0 };
    TABS.forEach(function (t) {
      var v = (input.tabs && input.tabs[t]) || [];
      counts[t] = 0;
      if (v.length < 2) return;
      // Cost share kept in its own file joins the expenditure rows here, marked "Is Cost Share = Yes".
      var cs = t === 'Expenditures' ? (input.tabs && input.tabs['Cost Share']) || [] : [];
      if (cs.length > 1) {
        var ch = cs[0].map(String), eh = v[0].map(String);
        v = v.concat(cs.slice(1).filter(function (r) { return r.some(function (x) { return x !== ''; }); }).map(function (r) {
          return eh.map(function (h) { if (h === 'Is Cost Share') return 'Yes'; var i = ch.indexOf(h); return i < 0 ? '' : r[i]; });
        }));
      }
      var c = idx(v[0]);
      var get = function (r, col) {
        if (col.name === 'College Name' || col.name === 'Department Name') {
          if (vis.byCol[col.name][t]) return '';
          var code = U.text(get(r, COLUMNS[NAMES.indexOf(col.via)]));
          return (col.name === 'College Name' ? college : dept)[code] || '';
        }
        if (col.name === 'Co-PIs' && t === 'Expenditures') return (coPis[U.text(r[c('Proposal Key')])] || { v: '' }).v;
        if (!col.src || !col.src[t] || vis.byCol[col.name][t]) return '';
        var i = c(col.src[t]);
        return i < 0 ? '' : r[i];
      };
      // Award history from before the first fiscal year completes budgets in the Data Hub; it is not part of the copy.
      var fyc = c('Fiscal Year'), first = Number((input.settings || {}).firstFiscalYear) || 0;
      var blank = function (r) {
        return r.every(function (x) { return x === '' || x === null || x === undefined; }) || (fyc >= 0 && Number(r[fyc]) > 1900 && Number(r[fyc]) < first);
      };
      if (t === 'Awards' || t === 'Submissions') {
        var nce = c('Is NCE'), cnt = c('Is Counted');
        v.slice(1).forEach(function (r, k) {
          if (blank(r)) return;
          rows.push(COLUMNS.map(function (col) {
            if (col.name === 'Dataset') return t;
            if (col.name === 'Data Hub row') return k + 2;
            if (col.name === 'Data Hub rows') return 1;
            if (col.name === 'Count') return (cnt >= 0 ? U.text(r[cnt]) !== 'Yes' : t === 'Awards' && nce >= 0 && U.text(r[nce]) === 'Yes') ? 0 : 1;
            return get(r, col);
          }));
          counts[t]++;
        });
        return;
      }
      // Expenditures: one row per award × department × month × cost category × cost share (and the award's details).
      var groups = {}, order = [], amt = c('Amount');
      v.slice(1).forEach(function (r) {
        if (blank(r)) return;
        counts.expenditureSource++;
        var vals = COLUMNS.map(function (col) {
          if (col.name === 'Dataset') return t;
          if (col.name === 'Data Hub row' || col.name === 'Data Hub rows' || col.name === 'Amount') return '';
          if (col.name === 'Count') return 0;
          if (col.name === 'Date') { var d = U.date(get(r, col)); return d ? U.iso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), 1))) : ''; }
          return get(r, col);
        });
        var key = vals.map(function (x) { return x instanceof Date ? U.iso(x) : String(x); }).join('\u0001');
        var g = groups[key];
        if (!g) { g = groups[key] = { vals: vals, amount: 0, n: 0 }; order.push(key); }
        g.amount += U.num(amt >= 0 ? r[amt] : 0) || 0;
        g.n++;
      });
      var ia = NAMES.indexOf('Amount'), irs = NAMES.indexOf('Data Hub rows'), idt = NAMES.indexOf('Date');
      order.forEach(function (k) {
        var g = groups[k], row = g.vals.slice();
        row[ia] = Math.round(g.amount * 100) / 100;
        row[irs] = g.n;
        if (row[idt]) row[idt] = U.date(row[idt]);
        rows.push(row);
        counts[t]++;
      });
    });
    return { data: [NAMES.slice()].concat(rows), guide: guide(input, vis, counts, COLUMNS), columns: COLUMNS, counts: counts };
  }

  /** How a measure is worked out on DATA, in words, or '' when it is not in the copy. */
  function recipe(m, measures, others) {
    var main = TABS.indexOf(m.dataset) >= 0;
    if (!main && (others || []).indexOf(m.dataset) < 0) return '';
    var conds = (main ? ['Dataset = ' + m.dataset] : []).concat(Engine.measures.parseFilters(m.filters).map(function (f) { return f.field + ' ' + f.op + ' ' + f.value; }));
    var where = (main ? '' : ' on the ' + m.dataset + ' tab') + (conds.length ? ' where ' + conds.join(' and ') : '');
    var year = main ? ' (by Fiscal Year and Fiscal Month)' : m.yearField ? ' (by ' + m.yearField + ')' : ' (as it stood when the copy was made)';
    switch (U.text(m.agg).toLowerCase()) {
      case 'sum': return 'Sum of ' + (m.value || 'Amount') + where + year;
      case 'count': return 'Count of rows' + where + year;
      case 'average': return 'Average of ' + m.value + where + year;
      case 'median': return 'Median of ' + m.value + where + year + ', one value per row';
      case 'ratio':
        var num = Engine.measures.NUMERATOR[m.id] || U.text(m.value).replace(/^=/, '');
        return (num ? num : 'this measure\'s numerator') + ' divided by ' + m.second + ', each worked out as above';
      default: return '';
    }
  }

  function section(title, header, rows) {
    return [['[section] ' + title], header].concat(rows, [['']]);
  }

  function guide(input, vis, counts, COLUMNS) {
    var s = input.settings || {}, out = [], others = input.others || [], names = others.map(function (o) { return o.tab; });
    var made = input.madeAt || new Date();
    var through = {};
    TABS.forEach(function (t) {
      var v = (input.tabs && input.tabs[t]) || [], c = v.length ? idx(v[0]) : null;
      var f = { Awards: 'Award Date', Submissions: 'Submission Date', Expenditures: 'Period' }[t];
      var best = null;
      if (c && c(f) >= 0) v.slice(1).forEach(function (r) { var d = U.date(r[c(f)]); if (d && (!best || d > best)) best = d; });
      through[t] = best ? U.iso(best) : '';
    });
    out = out.concat(section('About', ['Item', 'Value'], [
      ['What this is', 'A values-only copy of the Research Administration Data Hub for the Data Hub Assistant. It is rewritten each morning; do not edit it.'],
      ['Institution', U.text(s.institutionName)],
      ['Office', U.text(s.officeName)],
      ['Contact', U.text(s.contact)],
      ['Dashboard', U.text(s.dashboardUrl)],
      ['Made', U.iso(made) + ' ' + ('0' + made.getHours()).slice(-2) + ':' + ('0' + made.getMinutes()).slice(-2)],
      ['Copy format', 'AI copy version ' + VERSION + '; Data Hub ' + (input.version || Engine.VERSION)],
      ['Fiscal year', 'Starts in month ' + (s.fyStartMonth || 7) + ' and is named by the calendar year it ends in. Fiscal Month 1 is its first month.'],
      ['Awards through', through.Awards],
      ['Submissions through', through.Submissions],
      ['Expenditures through', through.Expenditures],
      ['DATA rows: Awards', counts.Awards],
      ['DATA rows: Submissions', counts.Submissions],
      ['DATA rows: Expenditures', counts.Expenditures + ' (summarizing ' + counts.expenditureSource + ' Data Hub rows)'],
      ['How to answer', 'Work numbers out with SUMIFS / COUNTIFS on the columns named under Measures. Awards, Submissions and Expenditures are on DATA: always filter on Dataset. Every other dataset is on its own tab, listed under Tabs. Year to date means Fiscal Month 1 through the latest month with data in the current fiscal year, compared with the same months of earlier years. Reconcile totals with Monthly Summary below.']
    ]));
    out = out.concat(section('Columns', ['Column', 'Description', 'In this copy'], COLUMNS.map(function (c) {
      var hid = Object.keys(vis.byCol[c.name]);
      return [c.name, c.d, hid.length ? 'Left blank for ' + hid.join(', ') + ' (Assistant sees = No)' : 'Yes'];
    })));
    var what = {};
    otherTabs().forEach(function (o) { what[o.tab] = o.d; });
    out = out.concat(section('Tabs', ['Tab', 'What it holds', 'Rows', 'Columns'], [['DATA', 'Awards, submissions and expenditures, one table.', counts.Awards + counts.Submissions + counts.Expenditures, 'See Columns']]
      .concat(others.map(function (o) { return [o.tab, what[o.tab] || '', o.rows, o.columns.join('; ')]; }))));
    var ms = input.measures || {};
    out = out.concat(section('Measures', ['Measure ID', 'Name', 'Description', 'Format', 'Dataset', 'Aggregation', 'Value column', 'Filters', 'Second measure', 'In this copy', 'How to work it out', 'Year column'],
      Object.keys(ms).filter(function (id) { return ms[id].on !== false; }).map(function (id) {
        var m = ms[id], how = recipe(m, ms, names);
        if (m.dataset === 'Cost Share') return [id, m.name, m.description, m.format, m.dataset, m.agg, U.text(m.value), m.filters, '', 'No: included in exp_costshare', '', ''];
        return [id, m.name, m.description, m.format, m.dataset, m.agg, U.text(m.value).replace(/^=/, ''), m.filters, /^ratio$/i.test(m.agg) ? m.second : '',
          how ? 'Yes' : 'No: see the dashboard (' + m.dataset + ')', how, U.text(m.yearField)];
      })));
    out = out.concat(section('Notes', ['Topic', 'Note'], (input.notes || []).filter(function (n) { return n[0]; }).map(function (n) { return [U.text(n[0]), U.text(n[1])]; })));
    var ch = input.checks || [];
    out = out.concat(section('Checks', ch.length ? ch[0].map(String) : ['Check'], ch.slice(1).filter(function (r) { return r[0]; })));
    var mo = withCostShare(input.monthly || []);
    out = out.concat(section('Monthly Summary', mo.length ? mo[0].map(String) : ['Dataset'], mo.slice(1).filter(function (r) { return r[0]; })));
    var hiddenList = [];
    Object.keys(vis.hidden).forEach(function (t) { Object.keys(vis.hidden[t]).forEach(function (f) { hiddenList.push([t, f]); }); });
    if (input.config) Object.keys(input.config.datasets || {}).forEach(function (id) {
      var ds = input.config.datasets[id];
      if (TABS.indexOf(ds.tab) < 0) ds.fields.forEach(function (f) { if (/^n/i.test(U.text(f.assistant))) hiddenList.push([ds.tab, f.name]); });
    });
    out = out.concat(section('Hidden fields', ['Dataset', 'Field'], hiddenList));
    var w = out.reduce(function (n, r) { return Math.max(n, r.length); }, 1);
    return out.map(function (r) { var x = r.slice(); while (x.length < w) x.push(''); return x; });
  }

  /** Monthly Summary with the Cost Share file's rows added to the Expenditures rows, as DATA has them. */
  function withCostShare(mo) {
    if (mo.length < 2) return mo;
    var c = idx(mo[0]), cs = {}, k = function (r) { return r[c('Fiscal Year')] + '|' + r[c('Fiscal Month')]; };
    mo.slice(1).forEach(function (r) { if (r[0] === 'Cost Share') cs[k(r)] = r; });
    return [mo[0]].concat(mo.slice(1).filter(function (r) { return r[0] !== 'Cost Share'; }).map(function (r) {
      var x = r[0] === 'Expenditures' && cs[k(r)];
      if (!x) return r;
      var o = r.slice();
      ['Rows', 'Amount', 'Cost Share'].forEach(function (n) { o[c(n)] = Math.round(((Number(r[c(n)]) || 0) + (Number(x[c(n)]) || 0)) * 100) / 100; });
      return o;
    }));
  }

  /** Read GUIDE back into sections: { About: [[...]], Measures: [header, ...rows], ... }. */
  function readGuide(rows) {
    var out = {}, cur = null;
    rows.forEach(function (r) {
      var a = U.text(r[0]);
      if (a.indexOf('[section] ') === 0) { cur = a.slice(10); out[cur] = []; return; }
      if (!cur) return;
      if (r.every(function (x) { return x === '' || x === null; })) return;
      out[cur].push(r);
    });
    return out;
  }

  return { VERSION: VERSION, COLUMNS: COLUMNS, NAMES: NAMES, otherTabs: otherTabs, otherTab: otherTab, build: build, recipe: recipe, hiddenFields: hiddenFields, readGuide: readGuide };
})();


// ---- 95_dash.js ----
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


// ---- 96_download.js ----
/**
 * Chart downloads: which data rows sit behind a chart under the current filters.
 *
 * A download holds the chart's formula block at its original addresses, plus the data rows those formulas read,
 * as values, so the workbook is self-contained. Rows are kept when they fall in the fiscal years shown, in the
 * period's months, and match every filter. Measure-specific conditions (cost share, no-cost extensions…) are not
 * applied here: the formulas apply them, so the downloaded rows show what was counted and what was left out.
 */
Engine.download = (function () {
  var U = Engine.util;
  var TABS = ['Awards', 'Submissions', 'Expenditures', 'Cost Share', 'Projects', 'Award Summary', 'Org Map', 'Fund List', 'Statuses', 'Types', 'Finished Times'];
  var DIM_FIELDS = { college: 'College Code', department: 'Department Code', sponsor: 'Sponsor', pi: 'PI',
    fundingSource: 'Funding Source', type: 'Research Group', costGroup: 'Cost Group' };

  /** The data tabs a block's formulas read. */
  function tabsIn(formulaText) {
    return TABS.filter(function (t) { return formulaText.indexOf(U.sheetRef(t) + '!') >= 0; });
  }

  /**
   * A row test for one data tab. ctx: { state, years: [fy...], from, to, allMonths, yearField }.
   * Award Summary has no fiscal month; it is filtered by the filters (and by Ended FY when the chart uses it).
   */
  function rowFilter(tab, header, ctx) {
    var col = function (f) { return header.indexOf(f); };
    var tests = [];
    var yf = tab === 'Award Summary' ? (ctx.yearField || '') : 'Fiscal Year';
    if (yf && col(yf) >= 0 && ctx.years && ctx.years.length) {
      var yi = col(yf), set = {};
      ctx.years.forEach(function (y) { set[String(y)] = true; });
      tests.push(function (r) { return set[String(r[yi])] === true; });
    }
    if (tab !== 'Award Summary' && !ctx.allMonths && col('Fiscal Month') >= 0) {
      var mi = col('Fiscal Month'), lo = ctx.from || 1, hi = ctx.to || 12;
      tests.push(function (r) { var m = Number(r[mi]); return m >= lo && m <= hi; });
    }
    Object.keys(DIM_FIELDS).forEach(function (k) {
      var v = ctx.state && ctx.state[k];
      if (v === undefined || v === null || v === '' || v === 'All') return;
      var ci = col(DIM_FIELDS[k]);
      if (ci < 0) return;
      tests.push(function (r) { return String(r[ci]) === String(v); });
    });
    return function (r) { for (var i = 0; i < tests.length; i++) if (!tests[i](r)) return false; return true; };
  }

  /** Rows of one tab that belong in a download, each with its Data Hub row number appended. */
  function select(tab, values, ctx) {
    if (!values || values.length < 1) return { header: [], rows: [] };
    var header = values[0].map(String);
    var keep = rowFilter(tab, header, ctx);
    var rows = [];
    for (var i = 1; i < values.length; i++) {
      var r = values[i];
      if (r.every(function (x) { return x === '' || x === null; })) continue;
      if (keep(r)) rows.push(r.concat([i + 1]));
    }
    return { header: header.concat(['Data Hub row']), rows: rows };
  }

  /** Rows of a tab whose Proposal Key is one of keys (award detail behind Portfolio Health and Timeline). */
  function byKeys(values, keys) {
    if (!values || values.length < 1) return { header: [], rows: [] };
    var header = values[0].map(String), ki = header.indexOf('Proposal Key'), set = {};
    keys.forEach(function (k) { set[String(k)] = true; });
    var rows = [];
    for (var i = 1; i < values.length; i++) if (ki >= 0 && set[String(values[i][ki])]) rows.push(values[i].concat([i + 1]));
    return { header: header.concat(['Data Hub row']), rows: rows };
  }

  return { TABS: TABS, tabsIn: tabsIn, rowFilter: rowFilter, select: select, byKeys: byKeys };
})();


// ---- 97_workbook.js ----
/**
 * Workbook plan: everything the platform layer writes, worked out without touching a spreadsheet.
 *
 * Engine.workbook.plan(...) returns { sheets: [...], names: {...}, dataThrough } where each sheet is
 *   { name, rows: [[value | '=formula']], hidden, textCols: [1-based], dateCols: [...], moneyCols, pctCols, freeze }
 * Google (SheetIO.gs) and the Excel edition both write this plan; the tests write it with openpyxl and
 * recalculate it in LibreOffice.
 */
Engine.workbook = (function () {
  var U = Engine.util, M = Engine.model;

  var HIDDEN = ['Award Summary', 'Monthly Summary', 'Data Quality', 'Log', 'Status Tracking', 'Finished Times'];
  var LIST_COL = 6; // Settings lists start in column F

  /** Settings tab rows plus named ranges. platform: google | excel | values. */
  function settingsSheet(settings, platform, today) {
    var rows = [['Setting', 'Value', 'What it does', 'Section']];
    var names = {};
    var lists = [];
    Engine.settings.DEFS.forEach(function (d) {
      var v = settings[d.id];
      var shown = d.type === 'yesno' ? (v ? 'Yes' : 'No') : d.type === 'list' ? (v || []).join(', ') : d.type === 'asof' ? (v || 'Today') :
        d.type === 'firstyear' && settings.firstFiscalYearAuto ? 'Auto' : v;
      rows.push([d.name, shown, d.help, d.group]);
      var r = rows.length;
      if (d.type === 'list') lists.push({ id: d.id, row: r, items: v || [] });
      else names[Engine.formulas.settingName(d.id)] = 'Settings!$B$' + r;
    });
    var asOf = names.CFG_asOf.replace('Settings!', '');
    rows.push(['Today (used by formulas)', platform === 'values' && today ? today : '=IF(ISNUMBER(' + asOf + '),' + asOf + ',TODAY())', 'Active awards, ending soon and spending pace use this date.', 'Internal']);
    names.CFG_today = 'Settings!$B$' + rows.length;
    // Lists: one column each from F, items in rows 2–41.
    var width = LIST_COL - 1 + lists.length;
    rows.forEach(function (r) { while (r.length < width) r.push(''); });
    for (var k = rows.length; k < 41; k++) { var e = []; while (e.length < width) e.push(''); rows.push(e); }
    lists.forEach(function (l, j) {
      var c = LIST_COL + j, letter = U.colLetter(c);
      rows[0][c - 1] = 'List: ' + l.id;
      if (platform === 'google') rows[1][c - 1] = '=IFERROR(ARRAYFORMULA(TRIM(TRANSPOSE(SPLIT($B$' + l.row + ',",;")))),"")';
      else if (platform === 'excel') rows[1][c - 1] = '=IFERROR(TRIM(TEXTSPLIT($B$' + l.row + ',,{",",";"})),"")';
      else l.items.forEach(function (it, i) { rows[1 + i][c - 1] = it; });
      names[Engine.formulas.settingName(l.id)] = 'Settings!$' + letter + '$2:$' + letter + '$41';
    });
    return { name: 'Settings', rows: rows, names: names, freeze: 1 };
  }

  /**
   * prepared: { datasetId: Engine.load.prepare(...) result } for each loaded dataset.
   * opts: { platform, today (Date, for platform 'values'), measuresRows, workflowsRows, dash: [blocks] , years }
   */
  function plan(prepared, config, settings, opts) {
    opts = opts || {};
    var platform = opts.platform || 'google';
    var sheets = [], names = {};
    var st = settingsSheet(settings, platform, opts.today);
    sheets.push(st);
    Object.keys(st.names).forEach(function (k) { names[k] = st.names[k]; });

    // Data tabs (header from the dictionary even when not loaded, so formulas always resolve).
    var tabs = {};
    M.DATASETS.forEach(function (ds) { tabs[ds.tab] = Engine.dictionary.headers(config, ds.id); });
    tabs['Award Summary'] = Engine.summaries.AWARD_HEADERS;
    tabs['Monthly Summary'] = Engine.summaries.MONTHLY_HEADERS;
    tabs['Data Quality'] = ['Unmapped status', 'Records'];
    tabs['Finished Times'] = Engine.workflows.FINISHED_HEADERS;
    var L = Engine.formulas.layout(tabs);

    M.DATASETS.forEach(function (ds) {
      if (opts.skipData) return;
      var p = prepared[ds.id];
      var header = tabs[ds.tab];
      var rows = [header.slice()];
      if (p) {
        p.rows.forEach(function (r, i) {
          var row = r.slice();
          Engine.load.calcFormulas(ds.id, config, L, i + 2).forEach(function (cf) { row[cf.col - 1] = cf.formula; });
          rows.push(row);
        });
      }
      var fields = config.datasets[ds.id].fields;
      sheets.push({ name: ds.tab, rows: rows, hidden: false, freeze: 1,
        textCols: idx(fields, function (f) { return f.type === 'text' && !f.calc; }),
        dateCols: idx(fields, function (f) { return f.type === 'date'; }),
        moneyCols: idx(fields, function (f) { return f.name === 'Amount'; }) });
    });

    // Award Summary.
    var aw = prepared.awards || { header: tabs.Awards, rows: [] };
    var asRows = Engine.summaries.awardRows(aw.header, aw.rows, settings, L);
    sheets.push({ name: 'Award Summary', rows: asRows, hidden: true, freeze: 1,
      textCols: [1], dateCols: [12, 13, 14], moneyCols: [16, 17, 18, 28, 29], pctCols: [23, 24] });

    // Monthly Summary over the loaded fiscal years.
    var through = opts.dataThrough || null;
    ['awards', 'submissions', 'expenditures', 'costshare'].forEach(function (id) {
      if (!prepared[id] || opts.dataThrough) return;
      var d = Engine.load.latestDate(prepared[id], id);
      if (d && (!through || d > through)) through = d;
    });
    var cur = through ? Engine.fiscal.year(through, settings.fyStartMonth) : settings.firstFiscalYear;
    var years = [];
    for (var y = settings.firstFiscalYear; y <= cur; y++) years.push(y);
    sheets.push({ name: 'Monthly Summary', rows: Engine.summaries.monthlyRows(years, settings, L), hidden: true, freeze: 1, moneyCols: [6, 7, 8, 9] });

    // Data Quality starts with the unmapped-status column (filled by the platform after loading Status).
    sheets.push({ name: 'Data Quality', rows: [['Statuses not in the Statuses document', ''], ['Unmapped status', 'Records']], hidden: true });

    // Checks.
    var chks = Engine.checks.auto(L, {}, config, settings, opts.snapshots, opts.measures || Engine.measures.defaults(), opts.statusesProblem);
    sheets.push({ name: 'Checks', rows: Engine.checks.rows(chks), freeze: 1 });

    // Dashboard formula tabs.
    (opts.dash || []).forEach(function (pg) {
      var res = Engine.dash.build(pg.blocks, { L: L, measures: opts.measures || Engine.measures.defaults(), years: settings.yearsShown,
        platform: platform, fyStartMonth: settings.fyStartMonth });
      var rows = [];
      var maxRow = 0, maxCol = 0;
      Object.keys(res.cells).forEach(function (r) { maxRow = Math.max(maxRow, +r); maxCol = Math.max(maxCol, res.cells[r].length); });
      for (var r = 1; r <= maxRow; r++) {
        var row = (res.cells[r] || []).slice();
        while (row.length < maxCol) row.push('');
        rows.push(row);
      }
      var ch = Engine.dash.choices(pg.state || {}, settings.yearsShown, opts.currentFy || cur);
      Object.keys(ch).forEach(function (r) { rows[r - 1][1] = ch[r]; });
      sheets.push({ name: 'DASH_' + pg.id, rows: rows, hidden: true, index: res.index });
    });

    return { sheets: sheets, names: names, dataThrough: through, currentFy: cur, layout: tabs };
  }

  function idx(fields, pred) {
    var out = [];
    fields.forEach(function (f, i) { if (pred(f)) out.push(i + 1); });
    return out;
  }

  return { HIDDEN: HIDDEN, plan: plan, settingsSheet: settingsSheet };
})();


// ---- 98_template.js ----
/**
 * The template: which tabs a fresh Data Hub has, in what order, and the words on its guide tabs.
 * The platform layer (Setup.gs on Google) creates the tabs from this list; nothing here touches a spreadsheet.
 */
Engine.template = (function () {

  /** Tabs in order. kind: guide | config | data | derived. hidden: only shown by "Show technical tabs". */
  var TABS = [
    { name: 'Start Here', kind: 'guide', hidden: false, purpose: 'What this workbook is, how to set it up and how to use it.' },
    { name: 'Settings', kind: 'config', hidden: false, purpose: 'Institution, branding, fiscal year, export folders and presets, counting rules, schedule.' },
    { name: 'Data Dictionary', kind: 'config', hidden: false, purpose: 'Every field of every dataset: your column names, types, formulas; then Notes.' },
    { name: 'Measures', kind: 'config', hidden: false, purpose: 'Every number on the dashboard, with its definition and any service-level target.' },
    { name: 'Charts', kind: 'config', hidden: false, purpose: 'Every chart: its page, order, measure, breakdown and caption.' },
    { name: 'Checks', kind: 'derived', hidden: false, purpose: 'Automatic checks (PASS / REVIEW / FAIL) after every load.' },
    { name: 'Awards', kind: 'data', hidden: false, purpose: 'Award increments from the proposal system.' },
    { name: 'Submissions', kind: 'data', hidden: false, purpose: 'Proposal submissions.' },
    { name: 'Expenditures', kind: 'data', hidden: false, purpose: 'Spending on sponsored projects.' },
    { name: 'Projects', kind: 'data', hidden: false, purpose: 'Financial-system projects and their awards (built from Expenditures when there is no Projects export).' },
    { name: 'ID List', kind: 'data', hidden: false, purpose: 'Optional: which proposal each award number belongs to.' },
    { name: 'Org Map', kind: 'data', hidden: false, purpose: 'Departments and colleges.' },
    { name: 'Org Map Additions', kind: 'config', hidden: false, purpose: 'Departments your exports use that the Org Map file does not have, typed by hand. Added to the Org Map on each load.' },
    { name: 'Fund List', kind: 'data', hidden: false, purpose: 'Optional: fund descriptions (cost share).' },
    { name: 'Cost Share', kind: 'data', hidden: false, purpose: 'Optional: institutional cost share spending, from its own file.' },
    { name: 'Statuses', kind: 'data', hidden: false, purpose: 'From your Statuses document: what each status means and whether it counts. Edit the document, not this tab.' },
    { name: 'Types', kind: 'data', hidden: false, purpose: 'From your Statuses document: which submission and award types count.' },
    { name: 'Workflows', kind: 'data', hidden: false, purpose: 'From your Statuses document: workflow steps, teams and target days.' },
    { name: 'Status History', kind: 'data', hidden: false, purpose: 'Every status each record has had, with dates.' },
    { name: 'Year-End Snapshots', kind: 'config', hidden: false, purpose: 'The figures of each fiscal year as they stood when you saved them (Data Hub › Save year-end snapshot…).' },
    { name: 'Data Quality', kind: 'derived', hidden: true, purpose: 'Rows to fix in the source systems.' },
    { name: 'Award Summary', kind: 'derived', hidden: true, purpose: 'One row per award: budget, spending, status, pace.' },
    { name: 'Monthly Summary', kind: 'derived', hidden: true, purpose: 'Totals by dataset, fiscal year and month, for reconciliation.' },
    { name: 'Status Tracking', kind: 'derived', hidden: true, purpose: 'Records waiting in each workflow area today.' },
    { name: 'Finished Times', kind: 'derived', hidden: true, purpose: 'Time each record spent in each workflow step, worked out from Status History.' },
    { name: 'Log', kind: 'derived', hidden: true, purpose: 'Every load, refresh and setting change.' }
  ];

  var CHART_HEADERS = ['Page', 'Order', 'Chart ID', 'Title', 'Measures', 'Formula block', 'Chart style', 'Top N', 'Follows filters', 'Caption', 'On'];

  var NOTE_HEADERS = ['Topic', 'Note', 'Applies to'];
  var NOTES = [
    ['What counts', 'The Statuses document decides which statuses and types count (tabs Statuses and Types). A status or type that is not in it is not counted, and Checks says so.', 'All'],
    ['Changing a rule', 'To change what counts without changing past numbers, end the old row with "Effective to" and add a new row with "Effective from". Each record keeps the rule in effect on its submission or award date.', 'All'],
    ['Current status', 'Always the latest entry in Status History, up to the as-of date. The status columns of Awards and Submissions are used only until there is a Status History file.', 'All'],
    ['Award counts', 'Award counts are increments, for the award types that count.', 'Awards'],
    ['Success rate', 'Won ÷ (won + not won). Proposals awaiting a decision and withdrawn proposals are left out.', 'Submissions'],
    ['Pre-proposals', 'Counted apart from proposals, so a pre-proposal and its full proposal are never counted as two proposals.', 'Submissions'],
    ['Days to award', 'The submission types the Types tab includes. Supplements often come after the first award, which would give negative days.', 'Submissions'],
    ['Submission PI', 'Submissions keep the PI on the proposal record. Awards and spending use the award\'s current PI.', 'All'],
    ['Co-PIs', 'Counts and dollars follow the lead PI on the dashboard. When the assistant lists a co-PI\'s projects, each amount is the whole project\'s, so totals for different people overlap and must not be added together.', 'All'],
    ['Research', 'Research combines Research-Basic, Research-Applied and Research-Development, as the HERD Survey does.', 'All'],
    ['Cost share', 'Cost share is never added to sponsored spending. It is shown separately on the Executive Overview, from the Cost Share file (or from cost share projects in Expenditures).', 'Expenditures'],
    ['Indirect costs', 'Indirect = the F&A categories on Settings. Direct = every other category. Effective rate = indirect ÷ direct, excluding cost share.', 'Expenditures'],
    ['Award details on spending', 'Spending takes its sponsor, PI, funding source and college from the award\'s latest increment.', 'Expenditures'],
    ['Award budget', 'An award\'s budget is the total of its increments awarded to date.', 'Portfolio Health'],
    ['Closed awards', 'An award is closed when all of its non-cost-share projects are closed in the financial system (after the final invoice).', 'Portfolio Health'],
    ['Unspent and overspent', 'Only closed awards count. Balances under the Settings minimum are ignored. Grouped by the fiscal year the award ended.', 'Portfolio Health'],
    ['Year-end snapshots', 'Pages always show live numbers. A snapshot keeps a year as it was reported, and Checks shows what has changed since.', 'All'],
    ['Periods', 'Every period compares the same fiscal months across years. A period still running is labeled "to date".', 'All'],
    ['Service levels', 'Targets count the days a team had the record. Time on hold is tracked separately. Calendar days unless "Count business days" is Yes.', 'Service levels']
  ];

  /** Start Here: [text, style] rows. style: title | h | p | step | small. */
  /**
   * The Start Here tab: rows of [text, style]. Styles: title, small, p, h, h2, step, ok, todo, note, tip.
   * info: { dataThrough, lastLoad, checks, setup: { branding, fiscal, folder, orgMap, loaded, schedule, dashboard, aiCopy, assistant },
   *         refreshHour, update, aiCopyUrl }
   */
  function startHere(settings, info) {
    info = info || {};
    var su = info.setup || {};
    var name = settings.institutionName || 'Example University';
    var repo = 'https://github.com/' + (settings.releaseRepo || '') + '/tree/main/SA-1019-V1-Research-Administration-Data-Hub/docs';
    var rows = [
      ['Research Administration Data Hub', 'title'],
      [name + (settings.officeName ? ' · ' + settings.officeName : ''), 'small'],
      ['', 'p'],
      ['This workbook loads your proposal-system and financial-system exports every morning, checks them, and feeds a dashboard and an AI assistant. Every number on the dashboard is a formula in this workbook, so you can always see how it was worked out. Everything is run from the Data Hub menu at the top of the screen.', 'p'],
      ['', 'p']
    ];
    if (settings.sampleData) {
      rows.push(['This copy holds made-up sample data for "Example University" so you can try everything. Your first real load replaces it.', 'note']);
      rows.push(['', 'p']);
    }
    if (info.update) {
      rows.push(['Version ' + info.update + ' is available (this copy is ' + Engine.VERSION + '). Install it with Data Hub › Install update…', 'note']);
      rows.push(['', 'p']);
    }

    rows.push(['Status', 'h']);
    rows.push(['Data through: ' + (info.dataThrough || 'not loaded yet') + '    ·    Last load: ' + (info.lastLoad || '—') + '    ·    Checks: ' + (info.checks || '—'), 'p']);
    rows.push(['Morning refresh: ' + (su.schedule ? 'on, about ' + (info.refreshHour || settings.refreshHour) + ':00 each day' : 'off (Set up › Schedule)'), 'p']);
    if (settings.dashboardUrl) rows.push(['Dashboard: ' + settings.dashboardUrl, 'p']);
    if (info.aiCopyUrl) rows.push(['AI copy (for the assistant): ' + info.aiCopyUrl, 'p']);
    if (settings.contact) rows.push(['Questions: ' + settings.contact, 'p']);
    rows.push(['', 'p']);

    rows.push(['Setup checklist', 'h']);
    rows.push(['Open Data Hub › Set up… and work down the steps. Each line turns green when it is done. Allow about an hour, most of it waiting for the first load.', 'p']);
    var chk = function (done, text) { rows.push([(done ? '✓  ' : '○  ') + text, done ? 'ok' : 'todo']); };
    chk(su.branding, 'Branding: your institution\'s name, office, contact, logo and colors (Set up › Branding).');
    chk(su.fiscal, 'Fiscal year: the month it starts and the first year to load (Set up › Fiscal year).');
    chk(su.folder, 'Exports folder: the Google Drive folder your exports land in, and which file is which (Set up › Data).');
    chk(su.statuses, 'Statuses document: which statuses and types count, and your workflow steps, in a spreadsheet you own (made from Statuses template.xlsx, in the exports folder).');
    chk(su.orgMap, 'Org Map: every department with its college, so pages can roll up by college (Set up › Org Map).');
    chk(su.loaded, 'First load: reads every export and builds the summaries, checks and dashboard tabs (Set up › Load; 20–70 minutes).');
    chk(su.schedule, 'Morning refresh: loads new exports each morning (Set up › Schedule).');
    chk(su.dashboard, 'Dashboard: Extensions › Apps Script › Deploy › New deployment › Web app, then paste its link into Settings › Dashboard link.');
    chk(su.aiCopy, 'AI copy: written after the first load next to this workbook. Share it, view only, with the people who use the assistant.');
    chk(su.assistant, 'Assistant: set up the Data Hub Assistant in Claude, then paste its link into Settings › Assistant link (setup guide, part 6).');
    rows.push(['', 'p']);

    rows.push(['What happens every day', 'h']);
    rows.push(['Each morning the Data Hub looks in the exports folder. If any export is new, it loads it; otherwise it refreshes the summaries so "today" moves on. It then runs the checks, rebuilds the dashboard tabs and writes the AI copy. Nobody needs to be signed in.', 'p']);
    rows.push(['To see how it went: the Status line above, the Checks tab (PASS, REVIEW or FAIL), and Data Hub › Load status. Rows to correct in the source systems are on the Data Quality tab (Data Hub › Show technical tabs).', 'p']);
    rows.push(['If a load fails, the previous data is put back, so the dashboard keeps working. The Log tab says what went wrong; most often a column was renamed in the export.', 'p']);
    rows.push(['', 'p']);

    rows.push(['How to…', 'h']);
    var how = function (title, text) { rows.push([title, 'h2']); rows.push([text, 'p']); };
    how('Load new exports now', 'Drop the files in the exports folder, then Data Hub › Load all exports now. To reload one export only, use Data Hub › Reload one export…. A large load runs in the background; Data Hub › Load status shows how far it has got.');
    how('Update the Data Hub to a new version', 'Data Hub › Check for updates says whether a new version is out (Start Here also shows it). Data Hub › Install update… installs it: it saves a backup of the current code, installs the new code and republishes the dashboard at the same address. Data Hub › Undo last update puts the old code back. The first time, turn on the Google Apps Script API for your account at script.google.com/home/usersettings. Your data and settings are never touched.');
    how('Rename, re-caption, reorder or hide a chart', 'On the Charts tab, change its Title, Caption or Order, or set On to No. The dashboard shows the change after the next refresh (Data Hub › Refresh summaries and checks).');
    how('Change how a number is worked out', 'On the Measures tab, change the measure\'s Filters (for example "Is Counted=Yes"), its Description or its target. Every chart and tile that uses it changes with it, and so does the AI copy.');
    how('Load a column the export has but the Data Hub does not', 'On the Data Dictionary, add a row: the Dataset, a Standard field name of your choosing, the export\'s column header under "Your column name", and its Type (text, number, money or date). It loads from the next load on and can be used in Measures filters.');
    how('Add a whole new dataset (for example advance accounts, closeouts or receivables)', 'On the Data Dictionary, add one row per column with a new name in the Dataset column (for example "Receivables"). Under Key, mark the column that holds the date (Date), the dollars (Amount), the record number (Record ID), and the award number (Award) or the department (Department) if it has them. Put the export in the exports folder with the dataset\'s name in its file name (or set "<Dataset> file name contains" on Settings), and load it. The Data Hub adds Fiscal Year, college, department, sponsor and PI columns, two measures and three charts. If the name matches a "Coming soon" card (Advance Accounts, Closeouts, Receivables), its charts take that card\'s place; otherwise they appear on a "More data" page.');
    how('Add a chart', 'On the Charts tab, add a row with a new Chart ID: the Page (as titled on the dashboard), a Title, the Measures (IDs from the Measures tab, separated by commas) and a Chart style: tiles, bars-years, stack-years, lines-cumulative, month-columns, heatmap or dot-bars. For dot-bars, write "by" and a column under Formula block (for example "by Sponsor") and a number under Top N. Then Data Hub › Refresh summaries and checks.');
    how('Change branding', 'Data Hub › Set up… › Branding. Colors take HEX (#0033A0) or RGB (0, 51, 160) from your brand guide; Pantone numbers are print inks, so use the screen value the guide lists beside them. A second brand color is optional.');
    how('Share the dashboard and the assistant', 'Share the dashboard link with colleagues (the web app is open to your Google Workspace domain). For the assistant, share the AI copy view only; never share this workbook more widely than the people who maintain it.');
    rows.push(['', 'p']);

    rows.push(['If something goes wrong', 'h']);
    var fix = function (problem, answer) { rows.push(['•  ' + problem + ' — ' + answer, 'p']); };
    fix('The Data Hub menu is missing', 'reload the page; if it is still missing, open Extensions › Apps Script once and run onOpen.');
    fix('A load seems stuck', 'Data Hub › Load status. A long load continues by itself every few minutes; if it has not moved for 15 minutes, use Data Hub › Resume load.');
    fix('"Required column not found"', 'the export\'s column was renamed. Put the new header under "Your column name" on the Data Dictionary (several names can be listed, separated by |), then reload that export.');
    fix('The dashboard says the Data Hub is refreshing', 'a load or refresh is running; pages come back when it finishes.');
    fix('A number looks wrong', 'use Download on the chart: the workbook shows every formula and every row behind it. Then look at the Checks and Data Quality tabs.');
    fix('Install update says the Apps Script API is off', 'turn it on at script.google.com/home/usersettings, wait a minute and try again, or paste the files by hand as the release notes describe.');
    rows.push(['', 'p']);

    rows.push(['Where things are', 'h']);
    TABS.forEach(function (t) { if (!t.hidden) rows.push([t.name + ' — ' + t.purpose, 'p']); });
    rows.push(['Technical tabs (Data Hub › Show technical tabs): Data Quality, Award Summary, Monthly Summary, Status Tracking, Finished Times, Log and the DASH_ formula tabs. They are rebuilt automatically; do not edit them.', 'small']);
    rows.push(['', 'p']);
    rows.push(['Guides: the setup and administration guide, the user guide and the reference (every tab, number and assumption) are at ' + repo, 'p']);
    rows.push(['Version ' + Engine.VERSION + ' · MIT license · Smith-Atlas LLC · github.com/' + (settings.releaseRepo || ''), 'small']);
    return rows;
  }


  /**
   * Read a folder's file list and say which dataset each file would load as.
   * files: [{ name, headers }] (headers may be null when unread). Returns per dataset: the newest match,
   * the detected preset and any missing required columns.
   */
  function scan(files, settings) {
    var out = [];
    Engine.model.DATASETS.forEach(function (ds) {
      if (ds.from) return; // another tab of a file already listed
      var text = Engine.util.nameKey(settings['file_' + ds.id]);
      var matches = text ? Engine.files.matching(ds.id, files, settings) : [];
      var f = Engine.files.newest(matches);
      var row = { dataset: ds.id, tab: ds.tab, optional: !!ds.optional || !!ds.derivable, derivable: !!ds.derivable, file: f ? f.name : '', matches: matches.length, preset: '', missing: [], found: {} };
      if (f && f.headers) {
        var chosen = settings['preset_' + ds.id];
        var p = chosen && chosen !== 'Custom' ? Engine.presets.byId(chosen) : null;
        var res = p ? { preset: p, result: Engine.presets.resolve(ds.id, f.headers, p.map) } : Engine.presets.detect(ds.id, f.headers);
        if (res) { row.preset = res.preset.id; row.missing = res.result.missing; row.found = res.result.used; }
      }
      out.push(row);
    });
    return out;
  }

  /** Light and dark tints of a color for earlier years (oldest lightest): returns n colors, current last. */
  function yearColors(hex, n) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '#332288'));
    var c = m ? m[1] : '332288';
    var rgb = [0, 2, 4].map(function (i) { return parseInt(c.substr(i, 2), 16); });
    var out = [];
    for (var k = 0; k < n; k++) {
      var t = n === 1 ? 0 : (n - 1 - k) / (n - 1) * 0.78; // mix toward white
      out.push('#' + rgb.map(function (v) { var x = Math.round(v + (255 - v) * t); return (x < 16 ? '0' : '') + x.toString(16); }).join(''));
    }
    return out;
  }

  /** WCAG contrast ratio between two hex colors. */
  function contrast(a, b) {
    function lum(h) {
      var m = /^#?([0-9a-f]{6})$/i.exec(h); if (!m) return 0;
      var v = [0, 2, 4].map(function (i) { var x = parseInt(m[1].substr(i, 2), 16) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
      return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    }
    var x = lum(a), y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  return { TABS: TABS, CHART_HEADERS: CHART_HEADERS, NOTE_HEADERS: NOTE_HEADERS, NOTES: NOTES, startHere: startHere, scan: scan,
    yearColors: yearColors, contrast: contrast };
})();


// ---- 99_pages.js ----
/**
 * Dashboard pages: which formula blocks each page needs, and the charts drawn from them.
 *
 * Each page becomes a DASH_<id> tab of formula blocks (see 95_dash.js). Each chart names the block it draws,
 * its style and the measure behind it; the Charts tab lists them so an institution can retitle, recaption or
 * switch off a chart without code. candidates: { 'Tab|Field': [distinct values] } read from the data.
 */
Engine.pages = (function () {

  function vals(c, key) { return (c && c[key]) || []; }

  var SIZE_EDGES = [0, 25000, 100000, 250000, 500000, 1000000];
  var SIZE_LABELS = ['Under $25K', '$25K–100K', '$100K–250K', '$250K–500K', '$500K–1M', '$1M and over'];
  var AWARD_COLS = ['Award ID', 'Title', 'Sponsor', 'PI', 'College Code', 'Department Code', 'First Start', 'Latest End', 'Budget', 'Spent', 'Pct Spent', 'Pct Time', 'Pace', 'Days Left'];

  /**
   * Page list. Each page: { id, title, blocks: [...], charts: [{ id, block, style, title, caption, measure, follows }] }.
   * style: tiles | stack-years | bars-years | lines-cumulative | heatmap | dot-bars | month-columns | scatter | table |
   *        columns-line | gantt | aging (service levels, not a formula block)
   */
  var context = { chartRows: null, measures: null };

  /** The Charts tab and measures in force, for charts added in the sheet (set when the configuration is read). */
  function useContext(ctx) { context = ctx || { chartRows: null, measures: null }; }

  function list(c) {
    var pages = builtIn(c);
    if (typeof Engine.custom === 'undefined') return pages;
    var ms = context.measures || Object.assign({}, Engine.measures.defaults(), Engine.custom.measures());
    return Engine.custom.addToPages(pages, c || {}, context.chartRows, ms);
  }

  function builtIn(c) {
    return [
      {
        id: 'Overview', title: 'Executive Overview',
        blocks: [
          { id: 'tiles', type: 'years', measures: ['sub_count', 'awd_amount', 'exp_total', 'exp_rate', 'exp_costshare', 'sub_amount', 'awd_count'] },
          { id: 'exp_stack', type: 'years', measures: ['exp_direct', 'exp_indirect'] },
          { id: 'awd_months', type: 'months', measure: 'awd_amount' },
          { id: 'sub_months', type: 'months', measure: 'sub_count' },
          { id: 'busy', type: 'months', measure: 'awd_count' },
          { id: 'top_sponsors', type: 'top', measure: 'awd_amount', field: 'Sponsor', candidates: vals(c, 'Awards|Sponsor'), n: 10 }
        ],
        charts: [
          { id: 'ov_tiles', block: 'tiles', style: 'tiles', title: 'Key figures', measure: 'sub_count, sub_amount, awd_count, awd_amount, exp_total, exp_rate, exp_costshare',
            labels: { sub_count: 'Proposals submitted (count)', sub_amount: 'Proposals submitted (dollars)', awd_count: 'Awards received (count)', awd_amount: 'Awards received (dollars)', exp_rate: 'Effective indirect cost rate' } },
          { id: 'ov_exp', block: 'exp_stack', style: 'stack-years', title: 'Sponsored expenditures by fiscal year', caption: 'Direct and indirect costs stacked. Cost share is left out and shown separately.', measure: 'exp_direct, exp_indirect' },
          { id: 'ov_cs', block: 'tiles', style: 'bars-years', row: 'exp_costshare', title: 'Cost share spent', caption: 'Institutional cost share on sponsored projects, same months each year.', measure: 'exp_costshare' },
          { id: 'ov_awd_progress', block: 'awd_months', style: 'lines-cumulative', title: 'Awards received through the year', caption: 'Running total of award dollars from the first month of the fiscal year.', measure: 'awd_amount', follows: 'No (whole year)' },
          { id: 'ov_sub_progress', block: 'sub_months', style: 'lines-cumulative', title: 'Proposals submitted through the year', caption: 'Running count of submissions from the first month of the fiscal year.', measure: 'sub_count', follows: 'No (whole year)' },
          { id: 'ov_busy', block: 'busy', style: 'heatmap', title: 'Busy months: award increments received each month', caption: 'Darker means more award increments. The Statuses document says which award types count.', measure: 'awd_count', follows: 'No (whole year)' },
          { id: 'ov_top', block: 'top_sponsors:top', style: 'dot-bars', title: 'Top 10 sponsors by awards received', caption: 'Ranked by the current year. Bars are this year; dots are the same months of earlier years.', measure: 'awd_amount' }
        ]
      },
      {
        id: 'Submissions', title: 'Proposal Submissions',
        blocks: [
          { id: 'tiles', type: 'years', measures: ['sub_count', 'sub_amount', 'sub_awarded', 'sub_decided', 'sub_undecided', 'sub_success', 'sub_days', 'pre_count'] },
          { id: 'by_college', type: 'categories', measure: 'sub_count', field: 'College Code', values: vals(c, 'Org Map|College Code') },
          { id: 'by_source', type: 'categories', measure: 'sub_amount', field: 'Funding Source', values: vals(c, 'Submissions|Funding Source') },
          { id: 'sub_months', type: 'months', measure: 'sub_count' },
          { id: 'top_sponsors', type: 'top', measure: 'sub_amount', field: 'Sponsor', candidates: vals(c, 'Submissions|Sponsor'), n: 10 }
        ],
        charts: [
          { id: 'sb_tiles', block: 'tiles', style: 'tiles', title: 'Key figures', measure: 'sub_count, sub_amount, sub_success, sub_undecided, sub_days' },
          { id: 'sb_years', block: 'tiles', style: 'bars-years', row: 'sub_count', title: 'Submissions by fiscal year', caption: 'Count of proposals submitted in the same months of each year.', measure: 'sub_count' },
          { id: 'sb_success', block: 'tiles', style: 'bars-years', row: 'sub_success', title: 'Success rate by fiscal year submitted', caption: 'Won, out of those decided (won or not won). Proposals still awaiting a decision and withdrawn ones are left out.', measure: 'sub_success' },
          { id: 'sb_college', block: 'by_college', style: 'dot-bars', title: 'Submissions by college', caption: 'Current year, with dots for the same months of earlier years.', measure: 'sub_count' },
          { id: 'sb_source', block: 'by_source', style: 'dot-bars', title: 'Amount requested by funding source', caption: 'Current year, with dots for earlier years.', measure: 'sub_amount' },
          { id: 'sb_progress', block: 'sub_months', style: 'lines-cumulative', title: 'Proposals submitted through the year', caption: 'Running count from the first month of the fiscal year.', measure: 'sub_count', follows: 'No (whole year)' },
          { id: 'sb_top', block: 'top_sponsors:top', style: 'dot-bars', title: 'Top 10 sponsors by amount requested', caption: 'Ranked by the current year.', measure: 'sub_amount' }
        ]
      },
      {
        id: 'Awards', title: 'Awards Received',
        blocks: [
          { id: 'tiles', type: 'years', measures: ['awd_amount', 'awd_count', 'awd_new', 'awd_median'] },
          { id: 'by_type', type: 'categories', measure: 'awd_amount', field: 'Research Group', values: vals(c, 'Awards|Research Group') },
          { id: 'by_source', type: 'categories', measure: 'awd_amount', field: 'Funding Source', values: vals(c, 'Awards|Funding Source') },
          { id: 'by_college', type: 'categories', measure: 'awd_amount', field: 'College Code', values: vals(c, 'Org Map|College Code') },
          { id: 'sizes', type: 'brackets', measure: 'awd_count', field: 'Amount', edges: SIZE_EDGES, labels: SIZE_LABELS },
          { id: 'top_pis', type: 'top', measure: 'awd_amount', field: 'PI', candidates: vals(c, 'Awards|PI'), n: 10 }
        ],
        charts: [
          { id: 'aw_tiles', block: 'tiles', style: 'tiles', title: 'Key figures', measure: 'awd_amount, awd_count, awd_new, awd_median' },
          { id: 'aw_type', block: 'by_type', style: 'stack-years', title: 'Award dollars by fiscal year and program type', caption: 'Research combines Basic, Applied and Development, as in the HERD Survey.', measure: 'awd_amount' },
          { id: 'aw_source', block: 'by_source', style: 'share-years', title: 'Funding source mix', caption: 'Share of award dollars, same months each year.', measure: 'awd_amount' },
          { id: 'aw_college', block: 'by_college', style: 'dot-bars', title: 'Awards by college', caption: 'Current year, with dots for earlier years. Click a college to focus the page on it.', measure: 'awd_amount' },
          { id: 'aw_sizes', block: 'sizes', style: 'bars-current', title: 'Award size', caption: 'Number of award increments in each size bracket this year, for the award types that count.', measure: 'awd_count' },
          { id: 'aw_pis', block: 'top_pis:top', style: 'dot-bars', title: 'Top 10 principal investigators by award dollars', caption: 'Ranked by the current year. The PI is the one named on each increment.', measure: 'awd_amount' }
        ]
      },
      {
        id: 'Expenditures', title: 'Expenditures',
        blocks: [
          { id: 'tiles', type: 'years', measures: ['exp_total', 'exp_direct', 'exp_indirect', 'exp_rate', 'exp_costshare'] },
          { id: 'by_month', type: 'months', measure: 'exp_total' },
          { id: 'by_category', type: 'categories', measure: 'exp_total', field: 'Cost Category', values: vals(c, 'Expenditures|Cost Category') },
          { id: 'by_college', type: 'categories', measure: 'exp_total', field: 'College Code', values: vals(c, 'Org Map|College Code') },
          { id: 'by_type', type: 'categories', measure: 'exp_total', field: 'Research Group', values: vals(c, 'Expenditures|Research Group') },
          { id: 'top_sponsors', type: 'top', measure: 'exp_total', field: 'Sponsor', candidates: vals(c, 'Expenditures|Sponsor'), n: 10 }
        ],
        charts: [
          { id: 'ex_tiles', block: 'tiles', style: 'tiles', title: 'Key figures', measure: 'exp_total, exp_direct, exp_indirect, exp_rate' },
          { id: 'ex_years', block: 'tiles', style: 'bars-years', row: 'exp_total', title: 'Spending by fiscal year', caption: 'Same months each year. Cost share is left out.', measure: 'exp_total' },
          { id: 'ex_months', block: 'by_month', style: 'month-columns', title: 'Monthly spending compared with earlier years', caption: 'Columns are this year\u2019s months; dots are the same month in earlier years.', measure: 'exp_total', follows: 'No (whole year)' },
          { id: 'ex_category', block: 'by_category', style: 'dot-bars', title: 'By cost category', caption: 'Current year, with dots for earlier years.', measure: 'exp_total' },
          { id: 'ex_college', block: 'by_college', style: 'dot-bars', title: 'By college', caption: 'College of each award\u2019s lead department. Click a college to focus the page on it.', measure: 'exp_total' },
          { id: 'ex_type', block: 'by_type', style: 'dot-bars', title: 'By expenditure type', caption: 'Research = Basic + Applied + Development.', measure: 'exp_total' },
          { id: 'ex_top', block: 'top_sponsors:top', style: 'dot-bars', title: 'Top 10 sponsors by spending', caption: 'Ranked by the current year.', measure: 'exp_total' }
        ]
      },
      {
        id: 'Health', title: 'Portfolio Health',
        blocks: [
          { id: 'now', type: 'single', measures: ['hl_active', 'hl_end30', 'hl_end60', 'hl_end90', 'hl_behind', 'hl_ahead', 'hl_budget_active'] },
          { id: 'pace', type: 'rank', dataset: 'Award Summary', sortField: 'Budget', filters: 'Active=Yes', columns: ['Award ID', 'Title', 'PI', 'Sponsor', 'College Code', 'Department Code', 'Pct Time', 'Pct Spent', 'Pace', 'Budget'], n: 400 },
          { id: 'ending', type: 'rank', dataset: 'Award Summary', sortField: 'Days Left', ascending: true, filters: 'Active=Yes; Days Left<=90',
            columns: ['Award ID', 'Title', 'PI', 'Sponsor', 'College Code', 'Department Code', 'Latest End', 'Days Left', 'Pct Spent', 'Budget'], n: 40 },
          { id: 'unspent', type: 'years', measures: ['hl_unspent', 'hl_unspent_pct', 'hl_unspent_n', 'hl_budget_closed', 'hl_overspent', 'hl_overspent_n'] },
          { id: 'under_top', type: 'rank', dataset: 'Award Summary', sortField: 'Unspent', filters: 'Financial Status=Closed; Unspent>0', yearField: 'Ended FY', yearOffset: 1,
            columns: ['Award ID', 'Title', 'PI', 'Sponsor', 'College Code', 'Department Code', 'Latest End', 'Budget', 'Unspent', 'Pct Spent'], n: 10 },
          { id: 'under_college', type: 'categories', measure: 'hl_unspent', field: 'College Code', values: vals(c, 'Org Map|College Code') },
          { id: 'under_dept', type: 'top', measure: 'hl_unspent', field: 'Department Code', candidates: vals(c, 'Award Summary|Department Code'), n: 10 },
          { id: 'under_sponsor', type: 'top', measure: 'hl_unspent', field: 'Sponsor', candidates: vals(c, 'Award Summary|Sponsor'), n: 10 },
          { id: 'over_list', type: 'rank', dataset: 'Award Summary', sortField: 'Overspent', filters: 'Financial Status=Closed; Overspent>0',
            columns: ['Award ID', 'Title', 'PI', 'Sponsor', 'College Code', 'Department Code', 'Latest End', 'Budget', 'Spent', 'Overspent'], n: 15 },
          { id: 'finish', type: 'categories', measure: 'sl_days', field: 'Type', values: vals(c, 'Finished Times|Type') },
          { id: 'finish_team', type: 'categories', measure: 'sl_team', field: 'Type', values: vals(c, 'Finished Times|Type') },
          { id: 'finish_hold', type: 'categories', measure: 'sl_hold', field: 'Type', values: vals(c, 'Finished Times|Type') },
          { id: 'step_team', type: 'categories', measure: 'sl_step', field: 'Team', values: vals(c, 'Finished Times|Team') }
        ],
        charts: [
          { id: 'hl_tiles', block: 'now', style: 'tiles-now', title: 'Today', measure: 'hl_active, hl_end30, hl_end60, hl_end90, hl_behind', follows: 'No (today)' },
          { id: 'hl_pace', block: 'pace', style: 'scatter', title: 'Spending pace of active awards', caption: 'Each mark is one award (the 400 largest). On the diagonal, spending keeps pace with time; lower right is behind.', measure: 'Award Summary', follows: 'No (today)' },
          { id: 'hl_ending', block: 'ending', style: 'table', title: 'Awards ending soon', caption: 'Latest awarded increment ends within the window.', measure: 'Award Summary', follows: 'No (today)' },
          { id: 'hl_unspent', block: 'unspent', style: 'columns-line', title: 'Unspent budget on closed awards', caption: 'Awards closed after the final invoice, by the fiscal year the award ended. Columns are dollars; the line is percent of budget. Balances under the Settings minimum are ignored.', measure: 'hl_unspent, hl_unspent_pct' },
          { id: 'hl_under_top', block: 'under_top', style: 'table', title: 'Largest unspent balances, awards that ended last fiscal year', caption: 'Closed awards only. Breakdowns below cover every year.', measure: 'Award Summary' },
          { id: 'hl_under_college', block: 'under_college', style: 'dot-bars', title: 'Unspent by college', caption: 'By fiscal year the award ended.', measure: 'hl_unspent' },
          { id: 'hl_under_dept', block: 'under_dept:top', style: 'dot-bars', title: 'Unspent by department (top 10)', caption: 'Ranked by the current year; dots are earlier years.', measure: 'hl_unspent' },
          { id: 'hl_under_sponsor', block: 'under_sponsor:top', style: 'dot-bars', title: 'Unspent by sponsor (top 10)', caption: 'Ranked by the current year; dots are earlier years.', measure: 'hl_unspent' },
          { id: 'hl_over', block: 'over_list', style: 'table', title: 'Overspent closed awards', caption: 'Spending above the awarded budget, all years.', measure: 'Award Summary' },
          { id: 'hl_sla', block: '', style: 'aging', title: 'Service levels: items waiting in each area today', caption: 'From Status History and your Workflows. Targets count only the days a team had the item; time on hold is shown apart.', measure: 'Status Tracking', follows: 'No (today)', needs: ['Status Tracking'] },
          { id: 'hl_finish', block: 'finish', style: 'dot-bars', title: 'Median days to finish, by type', caption: 'From the first workflow status to the last (for example, award received to awarded), for initial awards, supplements, continuations and so on. Builds up from go-live.', measure: 'sl_days', needs: ['Finished Times'] },
          // Placeholders: shown as "Coming soon" until their exports are part of the Data Hub.
          { id: 'hl_advance', block: '', style: 'coming-soon', title: 'Advance spending accounts', caption: 'Accounts opened so work can start before the award arrives: how long each has been open and how much has been spent.', needs: ['Advance Accounts'] },
          { id: 'hl_closeout', block: '', style: 'coming-soon', title: 'Award closeouts', caption: 'Awards past their end date with final reports and invoices due, by days until due and days overdue.', needs: ['Closeouts'] },
          { id: 'hl_ar', block: '', style: 'coming-soon', title: 'Accounts receivable', caption: 'Amounts billed to sponsors and not yet paid, by age: 0–30, 31–60, 61–90 and over 90 days.', needs: ['Receivables'] }
        ]
      },
      {
        id: 'Timeline', title: 'Timeline',
        blocks: [
          { id: 'active', type: 'rank', dataset: 'Award Summary', sortField: 'Days Left', ascending: true, filters: 'Active=Yes',
            columns: ['Award ID', 'Title', 'PI', 'Sponsor', 'College Code', 'Department Code', 'First Start', 'Latest End', 'Budget', 'Pct Spent'], n: 150 }
        ],
        charts: [
          { id: 'tl_gantt', block: 'active', style: 'gantt', title: 'Active awards', caption: 'Each bar runs from an award\u2019s first start to the end of its latest awarded increment, soonest ending first.', measure: 'Award Summary', follows: 'No (today)' }
        ]
      },
      {
        id: 'Check', title: 'Formula check', hidden: true,
        blocks: [
          { id: 'medians', type: 'years', measures: ['awd_median', 'sub_days'] },
          { id: 'health', type: 'single', measures: ['hl_active', 'hl_behind'] },
          { id: 'underspent', type: 'rank', dataset: 'Award Summary', sortField: 'Unspent', filters: 'Financial Status=Closed; Unspent>0',
            yearField: 'Ended FY', yearOffset: 1, columns: ['Sponsor', 'Unspent', 'Budget'], n: 5 }
        ],
        charts: []
      }
    ];
  }

  /** Pages with their blocks, for the DASH tabs. */
  function all(cfg, candidates) {
    return list(candidates).map(function (p) { return { id: p.id, blocks: p.blocks }; });
  }

  function expenditures(c) { return list(c).filter(function (p) { return p.id === 'Expenditures'; })[0]; }
  function formulaCheck() { return list({}).filter(function (p) { return p.id === 'Check'; })[0]; }

  /** Rows for the Charts tab. */
  function chartRows() {
    var rows = [Engine.template.CHART_HEADERS.slice()];
    list({}).forEach(function (p) {
      if (p.hidden) return;
      p.charts.forEach(function (ch, i) {
        rows.push([p.title, i + 1, ch.id, ch.title, ch.measure || '', ch.block, ch.style, '', ch.follows || 'Yes', ch.caption || '', 'Yes']);
      });
    });
    return rows;
  }

  /** Charts tab rows → overrides { chartId: { title, caption, on, order } }. */
  function chartOverrides(rows) {
    var out = {};
    if (!rows || rows.length < 2) return out;
    var h = rows[0].map(Engine.util.key);
    var c = function (n) { return h.indexOf(Engine.util.key(n)); };
    for (var i = 1; i < rows.length; i++) {
      var id = Engine.util.text(rows[i][c('Chart ID')]);
      if (!id) continue;
      out[id] = { title: Engine.util.text(rows[i][c('Title')]), caption: Engine.util.text(rows[i][c('Caption')]),
        on: !/^n/i.test(Engine.util.text(rows[i][c('On')])), order: Engine.util.num(rows[i][c('Order')]) };
    }
    return out;
  }

  /**
   * The datasets a chart needs: its block's dataset and the datasets of its measures (or the chart's own needs list).
   * The dashboard shows "Coming soon" while any of them has no rows.
   */
  function needs(page, chart, measures) {
    if (chart.needs) return chart.needs.slice();
    var ds = {}, base = String(chart.block || '').split(':')[0];
    (page.blocks || []).forEach(function (b) {
      if (b.id !== base) return;
      if (b.dataset) ds[b.dataset] = true;
      (b.measures || (b.measure ? [b.measure] : [])).forEach(function (id) { var m = measures[id]; if (m && m.dataset) ds[m.dataset] = true; });
    });
    String(chart.measure || '').split(/\s*,\s*/).forEach(function (id) { var m = measures[id]; if (m && m.dataset) ds[m.dataset] = true; });
    return Object.keys(ds);
  }

  return { list: list, builtIn: builtIn, useContext: useContext, all: all, needs: needs, expenditures: expenditures, formulaCheck: formulaCheck, chartRows: chartRows, chartOverrides: chartOverrides,
    AWARD_COLS: AWARD_COLS };
})();


// ---- 99b_custom.js ----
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
      f.push(calc('Proposal Key', 'text', '=IF([[' + R.Award + ']]="","",IF(ISNUMBER(MATCH([[' + R.Award + ']]&"",{{ID List|Proposal ID}},0)),[[' + R.Award + ']]&"",' + Engine.model.BASE(R.Award) + '))', 'The award this row belongs to.'));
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
