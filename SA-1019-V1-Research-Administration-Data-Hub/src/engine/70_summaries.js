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
