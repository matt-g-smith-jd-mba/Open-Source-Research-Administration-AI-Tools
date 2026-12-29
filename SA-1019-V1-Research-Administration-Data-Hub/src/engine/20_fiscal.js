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
