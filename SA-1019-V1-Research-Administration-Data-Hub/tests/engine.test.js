/** Unit tests for the platform-neutral engine. Run: node --test tests/ */
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('./load_engine')();
const U = E.util;
const d = (s) => U.date(s);
// Values from the sandbox have the sandbox's prototypes, so compare them as plain JSON.
const same = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m);

test('util: dates, numbers, base ids', () => {
  assert.equal(U.iso(d('2026-12-24')), '2026-12-24');
  assert.equal(U.iso(d('7/1/2025')), '2025-07-01');
  assert.equal(U.iso(d('15-Mar-26')), '2026-03-15');
  assert.equal(U.iso(d('Jul-25')), '2025-07-01');
  assert.equal(U.iso(d(46022)), '2025-12-31');
  assert.equal(d('0002-12-02'), null);
  assert.equal(d('2/30/2026'), null);
  assert.equal(U.num('$1,234.50'), 1234.5);
  assert.equal(U.num('(200)'), -200);
  assert.equal(U.num('abc'), null);
  assert.equal(U.baseId('4015732-SP01'), '4015732');
  assert.equal(U.baseId('9690.M'), '9690');
  assert.equal(U.colLetter(28), 'AB');
  assert.ok(U.nameKey('Org_Map.csv').indexOf(U.nameKey('Org Map')) === 0);
  assert.ok(U.nameKey('InfoEd-Status 2026.csv').indexOf(U.nameKey('infoed status')) === 0);
  assert.equal(U.businessDaysBetween(d('2026-12-24'), d('2026-12-28'), ['2026-12-25']), 1);
  assert.equal(U.daysBetween(d('2026-12-01'), d('2026-12-24')), 23);
});

test('fiscal years for each start month', () => {
  const F = E.fiscal;
  assert.equal(F.year(d('2025-07-01'), 7), 2026);
  assert.equal(F.year(d('2025-06-30'), 7), 2025);
  assert.equal(F.year(d('2025-10-01'), 10), 2026);
  assert.equal(F.year(d('2025-09-30'), 10), 2025);
  assert.equal(F.year(d('2025-12-31'), 1), 2025);
  assert.equal(F.month(d('2025-07-15'), 7), 1);
  assert.equal(F.month(d('2026-06-15'), 7), 12);
  assert.equal(F.month(d('2025-10-15'), 10), 1);
  assert.equal(F.month(d('2026-03-15'), 1), 3);
  assert.equal(U.iso(F.startDate(2026, 7)), '2025-07-01');
  assert.equal(U.iso(F.endDate(2026, 7)), '2026-06-30');
  assert.equal(U.iso(F.endDate(2026, 10)), '2026-09-30');
  assert.equal(U.iso(F.endDate(2026, 1)), '2026-12-31');
  assert.throws(() => F.year(d('2025-01-01'), 4));
  same(F.periodMonths('ytd', 6), [1, 2, 3, 4, 5, 6]);
  same(F.periodMonths('q3', 6), [7, 8, 9]);
  same(F.periodMonths('latest', 6), [6]);
  same(F.window(2027, 5), [2023, 2024, 2025, 2026, 2027]);
});

test('period labels say "to date" only while the period is running', () => {
  const F = E.fiscal, dt = d('2026-12-24');
  assert.equal(F.periodLabel('ytd', dt, 7), 'FY2027 to date (Jul 1 – Dec 24)');
  assert.equal(F.periodLabel('full', dt, 7), 'FY2027 to date (Jul 1 – Dec 24)');
  assert.equal(F.periodLabel('q1', dt, 7), 'Q1 FY2027 (Jul 1 – Sep 30)');
  assert.equal(F.periodLabel('q2', dt, 7), 'Q2 FY2027 to date (Oct 1 – Dec 24)');
  assert.equal(F.periodLabel('latest', dt, 7), 'December 2026 to date');
  assert.equal(F.periodLabel('latest', d('2026-11-30'), 7), 'November 2026');
  assert.equal(F.periodLabel('ytd', d('2026-11-30'), 7), 'FY2027 through Nov (Jul 1 – Nov 30)');
  assert.equal(F.comparisonLabel('ytd', 2026, 6, 7), 'FY2026, Jul–Dec');
  assert.equal(F.comparisonLabel('full', 2026, 6, 7), 'FY2026');
  assert.equal(F.periodLabel('ytd', d('2026-12-24'), 10), 'FY2027 to date (Oct 1 – Dec 24)');
});

test('settings parse with defaults and coercion', () => {
  const s = E.settings.parse([['Setting', 'Value'], ['Fiscal year starts in', 'October'], ['Count business days', 'yes'],
    ['Holiday list', '2026-12-25, 2027-01-01'], ['First fiscal year to load', '2022'], ['Something new', 'x']]);
  assert.equal(s.fyStartMonth, 10);
  assert.equal(s.businessDays, true);
  same(Array.from(s.holidays), ['2026-12-25', '2027-01-01']);
  assert.equal(s.firstFiscalYear, 2022);
  assert.equal(s.joinOnBase, true);
  assert.equal(s.underspendMinimum, 100);
  assert.equal(s.extra['Something new'], 'x');
  assert.equal(E.settings.parse([]).fyStartMonth, 7);
});

test('presets find columns, including the status report\'s blank date header', () => {
  const awardsHdr = ['Institution Number', 'Current Proposal Status', 'Dept Code-Award Number', 'Project Title', 'Funding Source', 'Originating Sponsor/Scheme Name',
    'Sponsor/Scheme Name', 'Associated Department - Proposal Primary Parent', 'Associated Department - Proposal Primary', 'PI Full Name', 'Investigator Name', 'Program',
    'Program Type', 'Instrument Type', 'Award Increment Award Type', 'Awarded Increment Award Date', 'Award Increment Start Date', 'Award Increment End Date', 'Award Increment Total Sponsor Costs'];
  const best = E.presets.detect('awards', awardsHdr);
  assert.equal(best.preset.id, 'infoed-awards');
  assert.equal(best.result.missing.length, 0);
  assert.equal(best.result.cols['Department'], 8);
  assert.equal(best.result.cols['Prime Sponsor'], 5);
  const statusHdr = ['Institution Number', 'Current Proposal Status', null, 'Project Title', 'Awarded Increment Award Date'];
  const st = E.presets.resolve('history', statusHdr, E.presets.byId('status-history').map);
  assert.equal(st.cols['Status Date'], 2);
  assert.equal(st.missing.length, 0);
  const named = E.presets.resolve('history', ['Institution Number', 'Current Proposal Status', 'Status Date'], E.presets.byId('status-history').map);
  assert.equal(named.cols['Status Date'], 2);
  const bad = E.presets.resolve('awards', ['Foo', 'Bar'], E.presets.byId('infoed-awards').map);
  assert.ok(bad.missing.includes('Amount'));
});

test('Data Dictionary round trip keeps presets, restores deleted rows, orders calculated fields', () => {
  const rows = E.dictionary.templateRows({ awards: 'infoed-awards', history: 'status-history' });
  assert.deepEqual(Array.from(rows[0]), Array.from(E.dictionary.HEADERS));
  const statusDate = rows.find(r => r[0] === 'Status History' && r[1] === 'Status Date');
  assert.match(statusDate[2], /blank header after Current Proposal Status/);
  // Delete one standard row and add a custom field.
  const edited = rows.filter(r => !(r[0] === 'Awards' && r[1] === 'Prime Sponsor'));
  edited.push(['Awards', 'Activity Code', 'Activity Code', 'text', 'No', '', 'NIH activity code', 'No', '', '', 'Yes', '']);
  const cfg = E.dictionary.parse(edited);
  const names = cfg.datasets.awards.fields.map(f => f.name);
  assert.ok(names.includes('Prime Sponsor'));
  assert.ok(names.includes('Activity Code'));
  assert.ok(names.indexOf('Proposal Key') > names.indexOf('Amount'));
  assert.ok(names.indexOf('College Code') > names.indexOf('Department Code'));
  const st = E.presets.resolve('history', ['Institution Number', 'Current Proposal Status', ''], E.dictionary.names(cfg, 'history'),
    cfg.datasets.history.fields.filter(f => !f.calc));
  assert.equal(st.cols['Status Date'], 2);
});

test('load.prepare types values, skips early years and reports problems', () => {
  const cfg = E.dictionary.parse(E.dictionary.templateRows({ awards: 'infoed-awards' }));
  const s = E.settings.parse([['First fiscal year to load', 2024], ['Load earlier award history', 'No']]);
  const hdr = ['Institution Number', 'Sponsor/Scheme Name', 'Associated Department - Proposal Primary', 'Awarded Increment Award Date', 'Award Increment Total Sponsor Costs', 'Award Increment Award Type'];
  const rows = [
    ['1001', 'NSF', '110 Biology', '2025-08-01', '$10,000', 'Initial'],
    ['1002', 'NIH', '120 Chemistry', '2022-08-01', '500', 'Initial'],
    ['1003', 'NIH', '120 Chemistry', 'not a date', 'abc', 'Initial'],
    ['', '', '', '', '', '']
  ];
  const p = E.load.prepare('awards', hdr, rows, cfg, s);
  assert.equal(p.stats.kept, 2);
  assert.equal(p.stats.beforeFirstYear, 1);
  assert.equal(p.stats.blank, 1);
  const amt = p.header.indexOf('Amount');
  assert.equal(p.rows[0][amt], 10000);
  assert.equal(p.rows[1][amt], 0);
  assert.ok(p.problems.some(x => /not a date/.test(x.message)));
  assert.ok(p.problems.some(x => /not a number/.test(x.message)));
  assert.equal(p.rows[0][p.header.indexOf('Fiscal Year')], '');
  const missing = E.load.prepare('awards', ['Foo'], [['1']], cfg, s);
  assert.equal(missing.problems[0].level, 'FAIL');
});

test('formula templates expand to cell and column references', () => {
  const cfg = E.dictionary.parse(E.dictionary.templateRows({}));
  const tabs = {};
  E.model.DATASETS.forEach(ds => { tabs[ds.tab] = E.dictionary.headers(cfg, ds.id); });
  tabs['Award Summary'] = E.summaries.AWARD_HEADERS;
  const L = E.formulas.layout(tabs);
  const fm = cfg.datasets.awards.fields.find(f => f.name === 'Fiscal Year');
  const out = E.formulas.expand(fm.formula, 'Awards', 7, L);
  const ad = L.col('Awards', 'Award Date');
  assert.equal(out, `=IF(${ad}7="","",YEAR(${ad}7)+IF(CFG_fyStartMonth=1,0,IF(MONTH(${ad}7)>=CFG_fyStartMonth,1,0)))`);
  const cs = cfg.datasets.expenditures.fields.find(f => f.name === 'Is Cost Share');
  assert.match(E.formulas.expand(cs.formula, 'Expenditures', 2, L), /INDEX\(Projects!\$\w+:\$\w+,MATCH\(\w+2,Projects!\$\w+:\$\w+,0\)\)/);
  const org = cfg.datasets.awards.fields.find(f => f.name === 'College Code');
  assert.match(E.formulas.expand(org.formula, 'Awards', 2, L), /'Org Map'!\$C:\$C/);
  // Every template expands against the standard layout (no unknown fields).
  E.model.DATASETS.forEach(ds => cfg.datasets[ds.id].fields.filter(f => f.calc).forEach(f => {
    assert.doesNotThrow(() => E.formulas.expand(f.formula, ds.tab, 2, L), ds.tab + ' › ' + f.name);
  }));
});

test('Award Summary keys by base number and picks the latest increment', () => {
  const s = E.settings.parse([]);
  const header = ['Proposal ID', 'Award Date'];
  const rows = [['100.01', d('2025-01-01')], ['100.02', d('2025-06-01')], ['200', d('2024-01-01')], ['100.03', d('2025-03-01')]];
  const keys = E.summaries.awardKeys(header, rows, s);
  same(keys.map(k => [k.key, k.row]), [['100', 3], ['200', 4]]);
});

/** The Statuses document's three tabs from short rows, checked and completed. */
function docs(statuses, types, steps) {
  const cfg = E.dictionary.parse(E.dictionary.templateRows({})), s = E.settings.parse([]);
  const P = (id, h, rows) => E.load.prepare(id, h, rows, cfg, s);
  const out = { statuses: P('statuses', ['System status', 'System sub-status', 'Dashboard status', 'Counts as submitted', 'Award state', 'Outcome', 'Effective from', 'Effective to'], statuses),
    types: P('types', ['Record', 'System type', 'Category', 'Counts', 'Include dollars', 'Include in days to award', 'Effective from', 'Effective to'], types),
    wfsteps: P('wfsteps', ['Workflow', 'System status', 'System sub-status', 'Team', 'Clock', 'Waiting on', 'Target days', 'Ends the workflow'], steps || []) };
  out.problems = E.status.complete(out);
  out.R = E.status.rules(out.statuses, out.types);
  out.map = E.workflows.parse([out.wfsteps.header].concat(out.wfsteps.rows), out.R);
  return out;
}
const ST = [['Draft', '', '', 'No', 'None', 'Undecided'], ['Submitted', '', '', 'Yes', 'None', 'Undecided'], ['Declined', '', '', 'yes', 'None', 'not won'], ['Withdrawn', '', '', 'Yes', 'None', 'Leave out'],
  ['Review', '', '', 'Yes', 'Pending', 'Won'], ['Review', 'Counsel', '', '', '', ''], ['Hold - Sponsor', '', 'Review', 'Yes', 'Pending', 'Won'], ['Awarded', '', '', 'Yes', 'Open', 'Won'], ['Done', '', '', 'Yes', 'Closed', 'Won']];
const TY = [['Submission', 'New', 'Original', 'Yes', 'Yes', 'Yes'], ['Submission', 'Supplement', 'Supplement', 'Yes', 'Yes', 'No'], ['Submission', 'Pre-Proposal', 'Pre-proposal', 'Separately', 'Yes', 'No'], ['Award', 'Initial', 'Original', 'Yes', 'Yes', '']];
const WF = [['New award', 'Review', '', 'Contracts', 'Running', '', 10, 'No'], ['New award', 'Review', 'Counsel', 'Counsel', 'Running', '', 5, 'No'], ['New award', 'Hold - Sponsor', '', 'Contracts', 'On hold', 'Sponsor', '', 'No'], ['New award', 'Awarded', '', '', 'Stopped', '', '', 'Yes']];
const HH = ['Proposal ID', 'Action Number', 'Action Type', 'Status', 'Sub-status', 'Status Date', 'Sequence'];
function hist(rows, asOf) {
  const cfg = E.dictionary.parse(E.dictionary.templateRows({})), p = E.load.prepare('history', HH, rows, cfg, E.settings.parse([]));
  E.status.tidyHistory(p);
  return { p, by: E.status.index(p, asOf ? d(asOf) : null) };
}
function subs(rows, h, R) {
  const cfg = E.dictionary.parse(E.dictionary.templateRows({ submissions: 'infoed-submissions' }));
  const p = E.load.prepare('submissions', ['Proposal ID', 'Action Number', 'Sponsor', 'Department', 'Submission Type', 'Submission Date', 'Amount', 'Status'], rows.map(x => [x[0], x[3] || '', 'NSF', '1', x[1], x[2], 5, x[4] || 'ignored']), cfg, E.settings.parse([['First fiscal year to load', 2015]]));
  E.status.fillSubmissions(p, h, R);
  const c = n => p.header.indexOf(n);
  return { p, rows: p.rows.map(r => ({ status: r[c('Status')], rule: r[c('Status Rule')], outcome: r[c('Outcome Rule')], type: r[c('Type Rule')], how: r[c('Status Matched By')] })) };
}

test('Statuses document: sub-statuses borrow blanks, choices are tidied, and mistakes are refused', () => {
  const D = docs(ST, TY, WF);
  same(D.problems, []);
  same([D.R.status('review', 'COUNSEL').state, D.R.status('Hold - Sponsor').dash, D.R.status('Review', 'Someone new').rule, D.R.status('Nope')], ['Pending', 'Review', 'Review', null]);
  same([D.R.knows('Review', 'Counsel'), D.R.knows('Review', 'Someone new')], [true, false]);
  same([D.R.type('Submission', 'New *').category, D.R.type('Award', 'New')], ['Original', null]);
  const bad = (st, ty) => docs(st || ST, ty || TY).problems.filter(p => p.level === 'FAIL').map(p => p.message).join(' ');
  assert.match(bad(ST.concat([['Awarded', '', '', 'No', 'Open', 'Won']])), /more than one row in effect.*Awarded/);
  assert.match(bad(ST.concat([['New one', '', '', 'Maybe', 'Open', 'Won']])), /must be Yes, No. Found: Maybe/);
  assert.match(bad(ST.concat([['New one', '', '', 'Yes', '', 'Won']])), /fill in.*New one/);
  assert.match(bad(ST.concat([['New one', '', '', 'Yes', 'Open', 'Won', '7/1/2026', '6/30/2026']])), /"Effective from" is after/);
  assert.match(bad([]), /no rows/);
});

test('rules that change from a date leave earlier records as they were', () => {
  const D = docs(ST.filter(r => r[0] !== 'Withdrawn').concat([['Withdrawn', '', '', 'Yes', 'None', 'Leave out', '', '6/30/2026'], ['Withdrawn', '', '', 'Yes', 'None', 'Not won', '7/1/2026', '']]), TY);
  same(D.problems, []);
  const h = hist([['A', '', '', 'Submitted', '', '2026-05-01', ''], ['A', '', '', 'Withdrawn', '', '2026-08-01', ''], ['B', '', '', 'Submitted', '', '2026-07-05', ''], ['B', '', '', 'Withdrawn', '', '2026-08-01', '']]);
  const r = subs([['A', 'New', '2026-05-01'], ['B', 'New', '2026-07-05']], h.by, D.R).rows;
  same(r.map(x => x.outcome), ['Withdrawn', 'Withdrawn (from 2026-07-01)']);
  // The log of changes tells a new period from an answer changed in place.
  const old = docs(ST, TY), moved = docs(ST.map(x => x[0] === 'Withdrawn' ? x.slice(0, 5).concat(['Not won']) : x), TY);
  same(E.status.changes({ statuses: old.statuses, types: old.types }, { statuses: moved.statuses, types: moved.types }).past, ['Withdrawn: Outcome was Leave out, now Not won']);
  same(E.status.changes({ statuses: old.statuses, types: old.types }, { statuses: D.statuses, types: D.types }), { all: ['added Withdrawn (from 2026-07-01)'], past: [] });
});

test('submissions take their own statuses: by action number, by date, or the latest there is', () => {
  const D = docs(ST, TY);
  // One proposal won, then a supplement still waiting: neither changes the other.
  const byNo = hist([['7', '', 'New', 'Submitted', '', '2025-01-10', ''], ['7', '', 'New', 'Awarded', '', '2025-06-01', ''], ['7', '2', 'Supplement', 'Submitted', '', '2025-03-01', ''], ['8', '', '', 'Submitted', '', '2025-01-10', ''], ['8', '', '', 'Declined', '', '2025-05-01', '']]).by;
  const a = subs([['7', 'New', '2025-01-10'], ['7', 'Supplement', '2025-03-01', '2'], ['8', 'New', '2025-01-10'], ['9', 'New', '2025-01-10'], ['8', 'Odd type', '2025-01-10']], byNo, D.R);
  same(a.rows[1], { status: 'Awarded', rule: 'Submitted', outcome: '', type: 'Submission › Supplement', how: 'Action number' });
  same([a.rows[0].outcome, a.rows[0].how], ['Awarded', 'Date'], 'an award that comes after the supplement was sent still belongs to the original');
  same(a.rows[2].outcome, 'Declined');
  same([a.rows[3].status, a.rows[3].rule, a.rows[4].type], ['', '', '']);
  assert.ok(a.p.problems.some(x => /not in Status History.*: 9/.test(x.message)) && a.p.problems.some(x => /type\(s\) are not on the Types tab.*Odd type/.test(x.message)));
  const byDate = hist([['7', '', '', 'Submitted', '', '2025-01-10', ''], ['7', '', '', 'Awarded', '', '2025-06-01', ''], ['7', '', '', 'Submitted', '', '2025-09-01', ''], ['7', '', '', 'Declined', '', '2025-12-01', '']]).by;
  same(subs([['7', 'Supplement', '2025-09-01'], ['7', 'New', '2025-01-12']], byDate, D.R).rows.map(x => [x.status, x.outcome, x.how]), [['Declined', 'Declined', 'Date'], ['Declined', 'Awarded', 'Date']]);
  // Up to the as-of date only, and one row per record is enough.
  same(subs([['7', 'New', '2025-01-12']], hist([['7', '', '', 'Submitted', '', '2025-01-10', ''], ['7', '', '', 'Awarded', '', '2026-07-01', '']], '2026-06-30').by, D.R).rows[0].outcome, '');
  same(subs([['7', 'New', '2025-01-12'], ['7', 'Supplement', '2025-02-12']], hist([['7', '', '', 'Awarded', '', '2026-01-01', '']]).by, D.R).rows.map(x => [x.outcome, x.how]), [['Awarded', 'Latest status of the record'], ['Awarded', 'Date']]);
});

test('Status History: order, repeats, times of day, and one the Data Hub builds itself', () => {
  const p = hist([['A', '', '', 'Awarded', '', '2025-08-27 15:21', ''], ['A', '', '', 'Review', '', '8/27/2025 9:05 AM', ''], ['A', '', '', 'Review', '', '8/27/2025 9:05 AM', ''], ['A', '', '', 'Submitted', '', '2025-01-01', ''], ['B', '', '', 'X', '', '', '']]).p;
  const c = n => p.header.indexOf(n);
  same(p.rows.map(r => [r[c('Status')], r[c('Sequence')]]), [['Submitted', 1], ['Review', 2], ['Awarded', 3]]);
  assert.ok(p.problems.some(x => /no date/.test(x.message)));
  // A newest-first report without times or sequence.
  same(hist([['A', '', '', 'Awarded', '', '2025-08-27', ''], ['A', '', '', 'Review', '', '2025-08-27', ''], ['A', '', '', 'Submitted', '', '2025-01-01', '']]).p.rows.map(r => r[c('Status')]), ['Submitted', 'Review', 'Awarded']);
  const F = E.model.fields('history');
  const one = E.status.observe(null, [{ id: 'A', status: 'Submitted', sub: '' }, { id: 'B', status: 'Review', sub: 'Counsel', date: d('2026-06-01') }], d('2026-06-10'), F);
  const two = E.status.observe(one, [{ id: 'A', status: 'Submitted', sub: '' }, { id: 'B', status: 'Awarded', sub: '' }], d('2026-06-20'), F);
  same(two.rows.map(r => [r[c('Proposal ID')], r[c('Status')], U.iso(r[c('Status Date')]), r[c('Source')]]), [['A', 'Submitted', '2026-06-10', 'First status seen, dated when seen'], ['B', 'Review', '2026-06-01', 'First status seen'], ['B', 'Awarded', '2026-06-20', 'Added by the Data Hub, dated when seen']]);
});

test('workflow times: team time and holds apart, steps and whole workflows, waiting now', () => {
  const D = docs(ST, TY, WF), s = E.settings.parse([]);
  const h = hist([['A', '1', 'Initial', 'Review', '', '2026-01-01', ''], ['A', '1', 'Initial', 'Hold - Sponsor', '', '2026-01-05', ''], ['A', '1', 'Initial', 'Review', 'Counsel', '2026-01-15', ''], ['A', '1', 'Initial', 'Awarded', '', '2026-01-18', ''],
    ['B', '', '', 'Review', '', '2026-01-01', ''], ['B', '', '', 'Hold - Sponsor', '', '2026-01-20', '']]).by;
  const t = E.workflows.run(h, D.map, D.R, d('2026-01-31'), s, { B: [{ t: d('2026-01-30').getTime(), record: 'Award', type: 'Initial' }] });
  const whole = t.finished.filter(x => x.Level === 'Whole workflow');
  same(whole.map(x => [x['Record ID'], x.Type, x.Days, x['Team Days'], x['Hold Days'], x['Timed by']]), [['A', 'Original', 17, 7, 10, 'Action number']]);
  same(t.finished.filter(x => x.Level === 'Step' && x['Record ID'] === 'A').map(x => [x.Team, x.Clock, x.Days]), [['Contracts', 'Running', 4], ['Contracts', 'On hold', 10], ['Counsel', 'Running', 3]]);
  const b = t.tracking[0];
  same([b.Area, b['Hold reason'], b['Days in Area'], b['Team Days'], b['Hold Days'], b['Over Target'], b.Type, b['Timed by'], b['Age Group']], ['Review', 'Waiting on Sponsor', 30, 19, 11, 'Yes', 'Original', 'Date', '16–30 days']);
  const ag = E.workflows.aging(t.tracking, D.map, s);
  same([ag.length, ag[0].area, ag[0].target, ag[0].over, ag[0].team, ag[0].holds], [1, 'Review', 10, 1, 19, { 'Waiting on Sponsor': 1 }]);
  // Business days, less a holiday; the fast count agrees with counting one by one.
  const biz = E.workflows.run(h, D.map, D.R, d('2026-01-31'), E.settings.parse([['Count business days', 'Yes'], ['Holiday list', '2026-01-19']]), {});
  same(biz.tracking[0]['Days in Area'], 20);
  for (let i = 0; i < 60; i++) {
    const a = new Date(2026, 0, 1 + i * 3), z = new Date(2026, 0, 1 + i * 5), hol = ['2026-01-19', '2026-05-25', '2026-07-04'];
    let n = 0; for (let x = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1); x <= z; x = new Date(x.getFullYear(), x.getMonth(), x.getDate() + 1)) if (x.getDay() % 6 && !hol.includes(U.iso(x))) n++;
    assert.equal(U.businessDaysBetween(a, z, hol), n);
  }
  // A record first seen part way through is not given a time for the whole workflow.
  const seen = E.status.observe(E.status.observe(null, [{ id: 'C', status: 'Review', sub: '' }], d('2026-01-01'), E.model.fields('history')), [{ id: 'C', status: 'Awarded', sub: '' }], d('2026-01-09'), E.model.fields('history'));
  same(E.workflows.run(E.status.index(seen), D.map, D.R, d('2026-01-31'), s, {}).finished, []);
});

test('base numbers follow each system: InfoEd, Kuali, Cayuse, whole IDs and fixed lengths', () => {
  const b = (id, parts, length) => U.baseId(id, { parts, length: length || 0 });
  same([b('5000100-01', 1), b('211908-00001', 1), b('26-0001-P0001', 2), b('26-0001-A0001-2', 2), b('26-0001', 2), b('26-0001-P0001', 0), b('G00123A', 1, 6), b('9690.M', 1)],
    ['5000100', '211908', '26-0001', '26-0001', '26-0001', '26-0001-P0001', 'G00123', '9690']);
  const s = E.settings.parse([['Parts in a base number', 2]]);
  same([U.baseId('26-0001-P0001'), s.joinOnBase], ['26-0001', true]);
  same(E.summaries.awardKeys(['Proposal ID', 'Award Date'], [['26-0001-A0001', d('2025-01-01')], ['26-0002-A0001', d('2025-01-01')]], s).map(k => k.key), ['26-0001', '26-0002']);
  E.settings.parse([]);
  same(U.baseId('26-0001-P0001'), '26');
});

test('year-end snapshots keep the figures, and Checks compares them with the live ones', () => {
  const S = E.snapshots, ms = E.measures.defaults();
  const H = ['Proposal ID', 'Fiscal Year', 'College Code', 'Amount', 'Is Counted', 'Include Dollars', 'Outcome', 'Decided'];
  const tabs = { Submissions: [H, ['1', 2026, 'AS', 10, 'Yes', 'Yes', 'Won', 'Yes'], ['2', 2026, 'EN', 20, 'Yes', 'Yes', 'Not won', 'Yes'], ['3', 2026, 'EN', 40, 'No', 'No', 'Undecided', 'No'], ['4', 2025, 'AS', 80, 'Yes', 'Yes', 'Won', 'Yes']],
    Expenditures: [['Fiscal Year', 'College Code', 'Amount', 'Is Cost Share', 'Cost Group'], [2026, 'AS', 5, 'Yes', 'Direct'], [2026, 'AS', 7, 'No', 'Direct']], 'Cost Share': [['Fiscal Year', 'College Code', 'Amount'], [2026, 'AS', 3]] };
  same(['sub_count', 'sub_amount', 'sub_success', 'exp_costshare', 'exp_total'].map(id => S.value(id, ms, tabs, 2026, '')), [2, 30, 0.5, 8, 7]);
  same(S.value('sub_success', ms, tabs, 2026, 'AS'), 1);
  const early = S.take(2026, ms, tabs, [{ code: 'AS', name: 'Arts' }], new Date(2026, 8, 1, 9), 'me');
  tabs.Submissions[1][3] = 11;
  const rows = [S.HEADERS].concat(early, S.take(2026, ms, tabs, [], new Date(2026, 8, 2, 9), 'me')), snaps = S.latest(rows);
  same(snaps['2026'].sub_amount, 31);
  const cfg = E.dictionary.parse(E.dictionary.templateRows({})), T = {};
  E.model.DATASETS.forEach(ds => { T[ds.tab] = E.dictionary.headers(cfg, ds.id); });
  const chk = E.checks.auto(E.formulas.layout(T), {}, cfg, E.settings.parse([]), snaps, ms, '').filter(c => c.id === 'SNAP-FY2026-sub_amount')[0];
  assert.match(chk.formula, /^=ROUND\(SUMIFS\(Submissions!.*"="&2026.*-\(31\),2\)$/);
  assert.ok(!/\$C\$/.test(chk.formula.replace(/!\$C:\$C/g, '')), 'no dashboard filter cells');
});

test('measures and SLA status', () => {
  const ms = E.measures.defaults();
  assert.equal(ms.exp_rate.agg, 'Ratio');
  assert.equal(ms.exp_rate.value, '=exp_indirect');
  same(E.measures.parseFilters('Is Cost Share<>Yes; Cost Group=Indirect').map(f => f.op), ['<>', '=']);
  assert.equal(E.measures.criterion({ field: 'x', op: '>', value: '0' }), '">0"');
  assert.equal(E.measures.criterion({ field: 'x', op: '=', value: 'a*b' }), '"=a~*b"');
  const sla = { target: 30, warning: 45, better: 'Lower' };
  assert.equal(E.measures.slaStatus(sla, 20), 'On target');
  assert.equal(E.measures.slaStatus(sla, 40), 'Watch');
  assert.equal(E.measures.slaStatus(sla, 50), 'Off target');
  assert.equal(E.measures.slaStatus({ target: null }, 5), '');
});

test('dash blocks build for every block type', () => {
  const cfg = E.dictionary.parse(E.dictionary.templateRows({}));
  const tabs = {};
  E.model.DATASETS.forEach(ds => { tabs[ds.tab] = E.dictionary.headers(cfg, ds.id); });
  tabs['Award Summary'] = E.summaries.AWARD_HEADERS;
  const L = E.formulas.layout(tabs);
  const ms = E.measures.defaults();
  const res = E.dash.build([
    { id: 'exp_years', type: 'years', measures: ['exp_direct', 'exp_indirect', 'exp_rate'] },
    { id: 'by_college', type: 'categories', measure: 'awd_amount', field: 'College Code', values: ['ENG', 'A&S', ''] },
    { id: 'progress', type: 'months', measure: 'awd_amount' },
    { id: 'top_sponsors', type: 'top', measure: 'awd_amount', field: 'Sponsor', candidates: ['NSF', 'NIH', 'DOE'], n: 2 },
    { id: 'health', type: 'single', measures: ['hl_active', 'hl_behind'] },
    { id: 'med', type: 'years', measures: ['awd_median'] },
    { id: 'underspent', type: 'rank', dataset: 'Award Summary', sortField: 'Unspent', filters: 'Financial Status=Closed; Unspent>0', yearField: 'Ended FY', yearOffset: 1, columns: ['Sponsor', 'Unspent', 'Budget'], n: 3 }
  ], { L, measures: ms, years: 5, platform: 'google', fyStartMonth: 7 });
  assert.ok(res.index.exp_years && res.index['top_sponsors:top'] && res.index.underspent);
  const yr = res.cells[res.index.exp_years.first];
  assert.equal(yr.length, 7);
  assert.match(yr[6], /^=SUMIFS\(Expenditures!/);
  assert.match(res.cells[res.index.exp_years.first + 2][2], /^=IFERROR\(SUMIFS.*\/SUMIFS/);
  assert.match(res.cells[res.index.med.first][2], /MEDIAN\(FILTER/);
  const top = res.cells[res.index['top_sponsors:top'].first];
  assert.match(top[1], /LARGE/);
  assert.match(res.cells[res.index.underspent.first][1], /SORT\(FILTER/);
  const xl = E.dash.build([{ id: 'u', type: 'rank', dataset: 'Award Summary', sortField: 'Unspent', columns: ['Sponsor'], n: 1 }], { L, measures: ms, years: 5, platform: 'excel' });
  assert.match(xl.cells[xl.index.u.first][1], /SORTBY\(FILTER/);
  // Blocks never overlap.
  const starts = Object.values(res.index).map(b => b.row).sort((a, b) => a - b);
  assert.equal(new Set(starts).size, starts.length);
});

test('checks produce PASS/REVIEW/FAIL formulas', () => {
  const cfg = E.dictionary.parse(E.dictionary.templateRows({}));
  const tabs = {};
  E.model.DATASETS.forEach(ds => { tabs[ds.tab] = E.dictionary.headers(cfg, ds.id); });
  tabs['Award Summary'] = E.summaries.AWARD_HEADERS;
  tabs['Monthly Summary'] = E.summaries.MONTHLY_HEADERS;
  tabs['Data Quality'] = ['Unmapped status', 'Records'];
  const L = E.formulas.layout(tabs);
  const chks = E.checks.auto(L, {}, cfg);
  const ids = chks.map(c => c.id);
  ['AUTO-Awards-rows', 'AUTO-Awards-formulas', 'AUTO-Expenditures-award', 'AUTO-Monthly-Expenditures', 'AUTO-Status-unmapped', 'AUTO-AwardSummary-budget']
    .forEach(id => assert.ok(ids.includes(id), id));
  const rows = E.checks.rows(chks);
  const aw = rows.find(x => x[0] === 'AUTO-Awards-rows');
  assert.match(aw[4], /IF\(C\d+>0,"PASS","FAIL"\)/);
});

test('downloads: rows behind a chart, with Data Hub row numbers', () => {
  const D = E.download;
  same(D.tabsIn("=SUMIFS('Award Summary'!$P:$P,Awards!$A:$A,1)+COUNTIFS(Expenditures!$C:$C,2)"), ['Awards', 'Expenditures', 'Award Summary']);
  const v = [['Proposal Key', 'Fiscal Year', 'Fiscal Month', 'College Code', 'Amount'],
    ['1', 2027, 2, 'AS', 10], ['2', 2027, 8, 'AS', 20], ['3', 2020, 2, 'AS', 30], ['4', 2026, 1, 'EN', 40], ['', '', '', '', '']];
  const ctx = { state: { college: 'AS' }, years: [2027, 2026], from: 1, to: 6 };
  const s = D.select('Awards', v, ctx);
  same(s.header[s.header.length - 1], 'Data Hub row');
  same(s.rows, [['1', 2027, 2, 'AS', 10, 2]]);
  same(D.select('Awards', v, Object.assign({}, ctx, { allMonths: true })).rows.map(r => r[0]), ['1', '2']);
  same(D.select('Award Summary', v, { state: {}, years: [] }).rows.length, 4);
  same(D.byKeys(v, ['4']).rows, [['4', 2026, 1, 'EN', 40, 5]]);
});

test('co-PIs: names are tidied, spending takes them from the latest increment, and hiding them hides them everywhere', () => {
  same(E.util.names('Ann  Lee\nBo Diaz\r\nann lee\n'), 'Ann Lee; Bo Diaz');
  same(E.util.names('Lee, Ann; Diaz, Bo'), 'Lee, Ann; Diaz, Bo');
  const cfg = E.dictionary.parse(E.dictionary.templateRows({ awards: 'infoed-awards' })), s = E.settings.parse([]);
  const r = E.load.prepare('awards', ['Proposal ID', 'Sponsor', 'Department', 'Award Date', 'Amount', 'Co-Principal Investigator(s)\n'], [['1', 'NSF', 'D1', '8/3/2026', 5, 'Ann Lee\nBo Diaz\n']], cfg, s);
  same(r.rows[0][r.header.indexOf('Co-PIs')], 'Ann Lee; Bo Diaz');
  const aw = [['Proposal Key', 'PI', 'Co-PIs', 'Award Date', 'Amount', 'Fiscal Year', 'Fiscal Month'], ['1', 'Cy', 'Ann Lee', new Date(2019, 7, 3), 5, 2020, 2], ['1', 'Cy', 'Bo Diaz', new Date(2026, 7, 3), 5, 2027, 2]];
  const ex = [['Proposal Key', 'PI', 'Period', 'Amount', 'Fiscal Year', 'Fiscal Month'], ['1', 'Cy', new Date(2026, 8, 1), 9, 2027, 3]];
  const go = () => E.aicopy.build({ tabs: { Awards: aw, Submissions: [], Expenditures: ex }, orgMap: [], config: cfg, measures: {}, settings: { firstFiscalYear: 2022 }, notes: [], checks: [], monthly: [] }).data;
  const co = d => d.slice(1).map(x => [x[0], x[d[0].indexOf('Co-PIs')]]);
  same(co(go()), [['Awards', 'Bo Diaz'], ['Expenditures', 'Bo Diaz']]);
  cfg.datasets.awards.fields.forEach(f => { if (f.name === 'Co-PIs') f.assistant = 'No'; });
  same(co(go()), [['Awards', ''], ['Expenditures', '']]);
});

test('AI copy: DATA rows, summarized spending, hidden fields and GUIDE', () => {
  const A = E.aicopy;
  const config = E.dictionary.parse(E.dictionary.templateRows({}));
  config.datasets.awards.fields.forEach(f => { if (f.name === 'PI') f.assistant = 'No'; });
  const awards = [['Proposal ID', 'PI', 'Sponsor', 'Award Date', 'Amount', 'Proposal Key', 'Fiscal Year', 'Fiscal Month', 'Department Code', 'College Code', 'Is NCE', 'End Date', 'Co-PIs', 'Status'],
    ['P1', 'Ada', 'NSF', new Date(2026, 7, 3), 100, 'P1', 2027, 2, 'D1', 'C1', 'No', new Date(2028, 5, 30), 'Cy Fox', 'Open'],
    ['P2', 'Bo', 'NIH', new Date(2026, 8, 3), 0, 'P2', 2027, 3, 'D1', 'C1', 'Yes', '', '', 'Closed']];
  const exp = [['Project Number', 'Cost Category', 'Period', 'Amount', 'Proposal Key', 'Fiscal Year', 'Fiscal Month', 'Department Code', 'College Code', 'Cost Group', 'Is Cost Share'],
    ['X1', 'Salaries', new Date(2026, 7, 1), 4, 'P1', 2027, 2, 'D1', 'C1', 'Direct', 'No'],
    ['X1', 'Salaries', new Date(2026, 7, 1), 6, 'P1', 2027, 2, 'D1', 'C1', 'Direct', 'No'],
    ['X2', 'Salaries', new Date(2026, 7, 1), 5, 'P1', 2027, 2, 'D1', 'C1', 'Direct', 'No'],
    ['X1', 'F&A', new Date(2026, 7, 1), 4, 'P1', 2027, 2, 'D1', 'C1', 'Indirect', 'No']];
  const org = [['Department Code', 'Department Name', 'College Code', 'College Name'], ['D1', 'Physics', 'C1', 'Science']];
  // The other tabs. PI is hidden on Awards, so it is blank on every tab, Projects included.
  const sum = [['Proposal Key', 'Latest Increment Row', 'PI', 'College Code', 'Department Code', 'Active'], ['P1', 2, 'Ada', 'C1', 'D1', 'Yes'], ['', '', '', '', '', '']];
  const summary = A.otherTab('Award Summary', { values: sum, config, awards, orgMap: org });
  same(summary, [['Proposal Key', 'Latest Increment Row', 'PI', 'College Code', 'Department Code', 'Active', 'College Name', 'Department Name', 'Co-PIs', 'Status'],
    ['P1', 2, '', 'C1', 'D1', 'Yes', 'Science', 'Physics', 'Cy Fox', 'Open']]);
  same(E.util.iso(A.otherTab('Award Summary', { values: [['Proposal Key', 'Latest End'], ['P1', 46203]], config, awards: [], orgMap: [] })[1][1]), '2026-06-30');
  same(A.otherTab('Projects', { values: [['Project Number', 'PI'], ['X1', 'Ada']], config }), [['Project Number', 'PI'], ['X1', '']]);
  same(A.otherTab('Data Quality', { values: [['Unlinked (1)', '', '', 'Gone (none)', 'Both (1)', ''], ['Project Number', 'Amount', '', 'Kind', 'PI', 'Note'], ['X9', 5, '', '', 'Ada', 'n']], config }),
    [['Issue', 'Item', 'Details'], ['Unlinked', 'X9', 'Project Number: X9; Amount: 5'], ['Both', '', 'Note: n']]);
  same(A.otherTab('Fund List', { values: [['Fund Code']], config }), null);
  assert.ok(A.otherTabs().some(o => o.tab === 'Status History'));
  const others = [{ tab: 'Award Summary', rows: 1, columns: summary[0] }];
  const res = A.build({ tabs: { Awards: awards, Submissions: [], Expenditures: exp }, orgMap: org, config, measures: E.measures.defaults(), others,
    settings: { institutionName: 'Example U', fyStartMonth: 7 }, notes: [['Topic', 'A note']], checks: [['ID', 'Check', 'Status'], ['c1', 'Rows', 'OK']],
    monthly: [['Dataset', 'Fiscal Year'], ['Awards', 2027]], madeAt: new Date(2026, 11, 28, 6, 5) });
  const H = res.data[0], c = n => H.indexOf(n);
  same(res.counts.Awards, 2); same(res.counts.Expenditures, 3); same(res.counts.expenditureSource, 4);
  const a1 = res.data[1];
  same([a1[c('Dataset')], a1[c('Data Hub row')], a1[c('PI')], a1[c('Sponsor')], a1[c('College Name')], a1[c('Department Name')], a1[c('Count')]],
    ['Awards', 2, '', 'NSF', 'Science', 'Physics', 1]);
  same(res.data[2][c('Count')], 0);
  // Spending: one row per project, month and category; the same project's rows are added together.
  const sal = res.data.filter(r => r[c('Dataset')] === 'Expenditures' && r[c('Cost Category')] === 'Salaries').map(r => [r[c('Project Number')], r[c('Amount')], r[c('Data Hub rows')]]);
  same(sal, [['X1', 10, 2], ['X2', 5, 1]]);
  same(E.util.iso(res.data[1][c('End Date')]), '2028-06-30');
  const g = A.readGuide(res.guide);
  same(g.About.filter(r => r[0] === 'Institution')[0][1], 'Example U');
  const m = g.Measures, mh = m[0];
  const rate = m.filter(r => r[0] === 'exp_rate')[0];
  same(rate[mh.indexOf('In this copy')], 'Yes');
  assert.ok(/exp_indirect divided by exp_direct/.test(rate[mh.indexOf('How to work it out')]));
  const act = m.filter(r => r[0] === 'hl_active')[0];
  same([act[mh.indexOf('In this copy')], act[mh.indexOf('Year column')]], ['Yes', '']);
  assert.match(act[mh.indexOf('How to work it out')], /on the Award Summary tab where Active = Yes \(as it stood/);
  assert.ok(/^No/.test(m.filter(r => r[0] === 'sl_days')[0][mh.indexOf('In this copy')]), 'no Finished Times tab in this copy');
  same(g.Tabs.map(r => r[0]), ['Tab', 'DATA', 'Award Summary']);
  same(g['Hidden fields'].slice(1).map(r => r.slice(0, 2)), [['Awards', 'PI']]);
  assert.ok(/Left blank for Awards/.test(g.Columns.filter(r => r[0] === 'PI')[0][2]));
});

test('settings: the current name wins over an old name, in any order', () => {
  const a = E.settings.parse([['Setting', 'Value'], ['Brand color', '#0033a0'], ['Brand colour', '#332288']]);
  const b = E.settings.parse([['Setting', 'Value'], ['Brand colour', '#332288'], ['Brand color', '#0033a0']]);
  const c = E.settings.parse([['Setting', 'Value'], ['Brand colour', '#0033a0']]);
  same([a.brandColor, b.brandColor, c.brandColor], ['#0033a0', '#0033a0', '#0033a0']);
  same(E.settings.defFor('Cancelled project statuses').id, 'cancelledProjectStatuses');
});

test('brand colors: HEX and RGB accepted, Pantone refused, palette stays color-blind safe', () => {
  const C = E.colors;
  same([C.parse('#0033A0'), C.parse('0, 51, 160'), C.parse('rgb(214,67,9)'), C.parse('#03a')], ['#0033a0', '#0033a0', '#d64309', '#0033aa']);
  same(C.parse('Pantone 286 C'), { pantone: true });
  same(C.parse('PMS 172'), { pantone: true });
  same(C.parse('navy'), null);
  const two = C.palette('#0033a0', '#d64309');
  same(two.palette.slice(0, 2), ['#0033a0', '#d64309']);
  assert.ok(two.palette.indexOf('#332288') < 0, 'indigo dropped: too close to the brand blue');
  // Each brand color stays distinct from every other chart color in every simulation (the rest is Tol's palette as designed).
  for (let i = 0; i < 2; i++) for (let j = i + 1; j < two.palette.length; j++) assert.ok(C.difference(two.palette[i], two.palette[j]) >= 20, two.palette[i] + ' vs ' + two.palette[j]);
  const rg = C.palette('#cc0000', '#228b22');
  assert.ok(!rg.usesAccent && /color blindness/.test(rg.notes.join(' ')), 'red/green pair refused for charts');
  same(E.settings.parse([['Second brand color', '214, 67, 9']]).accentColor, '#d64309');
  same(E.settings.parse([]).accentColor, '');
});

test('datasets added on the Data Dictionary: fields, settings, measures and charts', () => {
  const rows = E.dictionary.templateRows({});
  const H = rows[0];
  const mk = (ds, field, yours, type, key) => { const r = H.map(() => ''); r[H.indexOf('Dataset')] = ds; r[H.indexOf('Standard field')] = field;
    r[H.indexOf('Your column name')] = yours; r[H.indexOf('Type')] = type; r[H.indexOf('Key')] = key; return r; };
  rows.push(mk('Advance Accounts', 'Account', 'Account No', 'text', 'Record ID'), mk('Advance Accounts', 'Opened', 'Open Date', 'date', 'Date'),
    mk('Advance Accounts', 'Dept', 'Org', 'text', 'Department'), mk('Advance Accounts', 'Spent', 'Spent To Date', 'money', 'Amount'),
    mk('Space Survey', 'Room', 'Room', 'text', ''));
  const settings = E.settings.parse([['Advance Accounts file name contains', 'ADV_']]);
  const defs = E.custom.register(E.custom.fromDictionary(rows), settings);
  try {
    same(defs.map(d => d.tab), ['Advance Accounts', 'Space Survey']);
    same([settings.file_x_advance_accounts, settings.file_x_space_survey], ['ADV_', 'Space Survey']);
    const cfg = E.dictionary.parse(rows);
    const f = cfg.datasets.x_advance_accounts.fields;
    same(f.filter(x => !x.calc).map(x => x.name), ['Account', 'Opened', 'Dept', 'Spent']);
    same(f.find(x => x.name === 'Spent').type, 'number');
    ['Fiscal Year', 'Fiscal Month', 'Department Code', 'College Code'].forEach(n => assert.ok(f.some(x => x.name === n && x.calc), n));
    const ms = Object.assign({}, E.measures.defaults(), E.custom.measures());
    same([ms.x_advance_accounts_amount.value, ms.x_advance_accounts_amount.yearField, ms.x_space_survey_count.yearField], ['Spent', 'Fiscal Year', '']);
    assert.ok(!ms.x_space_survey_amount, 'no amount measure without an Amount column');
    const chartRows = [E.template.CHART_HEADERS.slice(), ['Expenditures', 9, 'adv_by_month', 'Advance spending by month', 'x_advance_accounts_amount', '', 'month-columns', '', 'Yes', 'Mine', 'Yes'],
      ['Nowhere', 1, 'bad_style', 'x', 'x_advance_accounts_amount', '', 'pie', '', 'Yes', '', 'Yes']];
    E.pages.useContext({ chartRows, measures: ms });
    const pages = E.pages.list({});
    const health = pages.find(p => p.id === 'Health');
    assert.ok(!health.charts.some(c => c.id === 'hl_advance') && health.charts.some(c => c.id === 'x_advance_accounts_tiles'), 'replaces its Coming soon card');
    assert.ok(health.charts.some(c => c.id === 'hl_ar'), 'other cards stay');
    const more = pages.find(p => p.id === 'More');
    assert.ok(more && more.charts.some(c => c.id === 'x_space_survey_tiles'), 'unmatched dataset goes to More data');
    same(more.blocks.find(b => b.id === 'x_space_survey_y').type, 'single');
    const exp = pages.find(p => p.id === 'Expenditures');
    const mine = exp.charts.find(c => c.id === 'adv_by_month');
    assert.ok(mine && exp.blocks.some(b => b.id === mine.block && b.type === 'months'), 'Charts tab chart added with its block');
    assert.ok(!pages.some(p => p.charts.some(c => c.id === 'bad_style')), 'unknown style ignored');
  } finally {
    E.custom.register([], null);
    E.pages.useContext(null);
  }
  assert.ok(!E.model.dataset('Advance Accounts'), 'unregistered again');
});


test('credits, zeros and dates in accounting formats and file names', () => {
  same(['$(4,220.00)', ' $(48,000.00)', '($5.00)', '-$5.00', '$-5', '$-   ', ' $ - ', '$2,000.00 '].map(U.num), [-4220, -48000, -5, -5, -5, 0, 0, 2000]);
  same(['-', '', 'n/a'].map(U.num), [null, null, null]);
  same(['Awards_06-30-2026.csv', 'Awards 2026-06-30.csv', 'Awards.csv', 'FY26 list 3.csv'].map(n => { const x = U.nameDate(n); return x && U.iso(x); }), ['2026-06-30', '2026-06-30', null, null]);
});

test('files: the date in the name decides, and overlapping names go to the closest dataset', () => {
  const s = E.settings.parse([]);
  const f = (name, day) => ({ name, updated: new Date(2026, 6, day) });
  const files = [f('Awards_06-30-2026.csv', 20), f('Awards_07-31-2026.csv', 5), f('Master ID List.csv', 1), f('Statuses', 9), f('Status History_07-31-2026.csv', 2), f('Cost Share Expenditures_07-31-2026.csv', 9), f('Expenditures_07-31-2026.csv', 2),
    f('Award ID List.csv', 30), f('Project Status.csv', 3)];
  const pick = id => { const b = E.files.newest(E.files.matching(id, files, s)); return b && b.name; };
  same([pick('awards'), pick('idlist'), pick('statuses'), pick('types'), pick('history'), pick('projects'), pick('costshare'), pick('expenditures')],
    ['Awards_07-31-2026.csv', 'Award ID List.csv', 'Statuses', 'Statuses', 'Status History_07-31-2026.csv', 'Project Status.csv', 'Cost Share Expenditures_07-31-2026.csv', 'Expenditures_07-31-2026.csv']);
});

test('fiscal window: Auto follows the as-of date; award history is kept, old submissions are not', () => {
  const s = E.settings.parse([['As-of date', '2026-06-30']]);
  same([s.firstFiscalYear, U.iso(s.asOf)], [2021, '2026-06-30']);
  same(E.settings.parse([['As-of date', new Date(2026, 6, 1)]]).firstFiscalYear, 2022);
  same(E.settings.parse([['First fiscal year to load', 2019]]).firstFiscalYear, 2019);
  const cfg = E.dictionary.parse(E.dictionary.templateRows({}));
  const a = E.load.prepare('awards', ['Proposal ID', 'Sponsor', 'Department', 'Award Increment Award Date', 'Award Increment Total Sponsor Costs'], [['1', 'NSF', '110', '7/1/2015', '$(5.00)']], cfg, s);
  same([a.problems.length, a.rows.length, a.rows[0][a.header.indexOf('Amount')]], [0, 1, -5]);
  const b = E.load.prepare('submissions', ['Proposal ID', 'Sponsor', 'Department', 'Submission Processed Date', ' Requested Increment Amount '], [['1', 'NSF', '110', '7/1/2015', '$5.00'], ['2', '#N/A', '110', '7/1/2025', '$5.00']], cfg, s);
  same([b.rows.length, b.stats.errors], [1, 1]);
});

test('an indented hierarchy becomes the Org Map', () => {
  const rows = [['Hierarchy Name:', '', 'X', '', '', '', new Date()], ['', '', '', '', '', '', ''], ['ALL', '', '', '', '', '', 'All Departments'], ['', 'PRES', '', '', '', '', 'President'],
    ['', '', 'PROV', '', '', '', 'Provost'], ['', '', '', 'COAS', '', '', 'Arts and Sciences'], ['', '', '', '', 110, '', 'Biology'], ['', '', '', '', 'GRP', '', 'A group'],
    ['', '', '', '', '', '120', 'Chemistry'], ['', '', '', 90000, '', '', 'Reports to the Provost']].concat(Array.from({ length: 40 }, () => ['', '', '', '', '', '', '']));
  same(E.hierarchy.toOrgMap(rows, 4), [['Department Code', 'Department Name', 'College Code', 'College Name'], ['110', 'Biology', 'COAS', 'Arts and Sciences'],
    ['120', 'Chemistry', 'COAS', 'Arts and Sciences'], ['90000', 'Reports to the Provost', 'PROV', 'Provost']]);
  same(E.hierarchy.toOrgMap([['Department Code', 'Department Name', 'College Code', 'College Name'], ['1', 'A', 'B', 'C'], ['2', 'A', 'B', 'C'], ['3', 'A', 'B', 'C'], ['4', 'A', 'B', 'C']], 4), null);
});

test('Projects worked out from Expenditures: ID List first, then matching numbers, then not linked', () => {
  const cfg = E.dictionary.parse(E.dictionary.templateRows({}));
  const s = E.settings.parse([['Award numbers can equal proposal IDs', 'Yes']]);
  const P = (id, h, rows) => E.load.prepare(id, h, rows, cfg, s);
  const aw = P('awards', ['Proposal ID', 'Sponsor', 'Department', 'Award Date', 'Amount', 'Status', 'PI'], [['7001', 'NSF', '1', '7/1/2025', 10, 'Awarded', 'Ada'], ['7001.M', 'Penn', '1', '7/1/2025', 20, 'Closed', 'Bo'],
    ['5000900', 'NIH', '1', '7/1/2025', 30, 'Closed', 'Cy'], ['5000300', 'DOE', '1', '7/1/2025', 40, 'Awarded', 'Di']]);
  const ids = E.link.index(['Proposal ID', 'Award ID'], [['7001', '6000100'], ['7001.M', '6000200'], ['5000300', '6000400'], ['1', '555']]);
  const ex = P('expenditures', ['Project Number', 'Award Number', 'Cost Category', 'Period', 'Amount'], [['A', '6000100', 'x', 'Jul-25', 1], ['B', '6000200', 'x', 'Jul-25', 1], ['C', '5000900', 'x', 'Jul-25', 1],
    ['D', '6000400', 'x', 'Jul-25', 1], ['E', '777', 'x', 'Jul-25', 1], ['F', '555', 'x', 'Jul-25', 1], ['A', '6000100', 'x', 'Aug-25', 1]]);
  const p = E.link.projects(ex, aw, ids, cfg, s), c = n => p.header.indexOf(n);
  same(p.rows.map(r => [r[c('Project Number')], r[c('Proposal ID')], r[c('Project Status')], r[c('PI')]]), [['A', '7001', 'Awarded', 'Ada'], ['B', '7001.M', 'Closed', 'Bo'], ['C', '5000900', 'Closed', 'Cy'],
    ['D', '5000300', 'Awarded', 'Di'], ['E', '', 'Not linked', ''], ['F', '', 'Not linked', '']]);
  same(p.stats.unlinked, 2);
  const off = E.link.projects(ex, aw, ids, cfg, E.settings.parse([]));
  same(off.rows.find(r => r[c('Project Number')] === 'C')[c('Proposal ID')], '');
  const keys = E.summaries.awardKeys(aw.header, aw.rows, Object.assign({}, s, { ownIds: ids.own }));
  same(keys.map(k => k.key), ['5000300', '5000900', '7001', '7001.M']);
});

test('an award is described by its own rows, not by a sub-record', () => {
  same(E.summaries.awardKeys(['Proposal ID', 'Award Date'], [['500', d('2024-01-01')], ['500-01', d('2026-01-01')], ['600-01', d('2026-01-01')]], E.settings.parse([])).map(k => [k.key, k.row]), [['500', 2], ['600', 4]]);
});

test('with no Status History, statuses come from Awards and Submissions, and a finished workflow is given its type', () => {
  const A = { header: ['Proposal ID', 'Status', 'Status Date', 'Award Date', 'Award Type'], rows: [['1', 'Hold - Sponsor', d('2026-06-01'), d('2025-01-01'), 'Initial'], ['1', 'Hold - Sponsor', d('2026-06-01'), d('2026-07-07'), 'Initial']] };
  const S = { header: ['Proposal ID', 'Status', 'Submission Date', 'Submission Type'], rows: [['1', 'Older', d('2024-01-01'), 'New'], ['2', 'Review', d('2026-01-01'), 'Supplement*']] };
  const rep = E.link.statusReport(A, S), F = E.model.fields('history'), D = docs(ST, TY, WF), s = E.settings.parse([]);
  same(rep.map(r => [r.id, r.status, r.date ? U.iso(r.date) : '']), [['1', 'Hold - Sponsor', '2026-06-01'], ['2', 'Review', '']]);
  let h = E.status.observe(null, rep, d('2026-06-30'), F);
  h = E.status.observe(h, [{ id: '2', status: 'Hold - Sponsor', sub: '' }], d('2026-07-03'), F);
  h = E.status.observe(h, [{ id: '2', status: 'Hold - Sponsor', sub: '' }], d('2026-07-04'), F);
  const t = E.workflows.run(E.status.index(h), D.map, D.R, d('2026-07-06'), s, E.workflows.datedTypes(A, S));
  same(t.tracking.map(x => [x['Record ID'], x.Status, x['Days in Status'], x.Type]), [['1', 'Hold - Sponsor', 35, 'Original'], ['2', 'Hold - Sponsor', 3, '']]);
  same(t.finished, [], 'a step whose start was not seen gets no time');
});

test('Data Quality lists submissions left out, missing rules and mismatched program types', () => {
  const H = ['Proposal ID', 'Status', 'Submission Type', 'Fiscal Year', 'Amount', 'Program Type', 'Type Rule', 'Is Counted'];
  const q = E.checks.dataQuality({ Types: { header: ['Rule', 'Category'], rows: [['N', 'Original'], ['X', 'No-cost extension'], ['S', 'Supplement']] },
    Submissions: { header: H, rows: [['1', 'Ready to Submit', 'New', 2026, 5, 'A', 'N', 'No'], ['2', 'In route', 'No-Cost Extension*', 2026, 0, 'A', 'X', 'No'], ['3', 'Awarded', 'New', 2026, 5, 'A', 'N', 'Yes'], ['3-01', '', 'Mystery', 2026, 5, 'B', '', 'Not defined']] } }, [], E.settings.parse([]));
  same(q.find(x => /because of their status/.test(x.title)).rows, [['1', 'Ready to Submit', 2026, 5]]);
  same(q.find(x => /^Types not/.test(x.title)).rows, [['Submissions', 'Type', 'Mystery', 1]]);
  same(q.find(x => /not in Status History/.test(x.title)).rows, [['Submissions', '3-01']]);
  same(q.find(x => /program type/.test(x.title)).rows, [['3-01', 'B', '3', 'A']]);
});

test('cost share in its own file: separate rows, its projects marked, and never in sponsored spending', () => {
  const cfg = E.dictionary.parse(E.dictionary.templateRows({})), s = E.settings.parse([['Award numbers can equal proposal IDs', 'Yes']]);
  const P = (id, h, rows) => E.load.prepare(id, h, rows, cfg, s), H = ['Award Number', 'Project Number', 'Expenditure Org Code', 'Fund Code', 'Expenditure Category', 'Accounting Period', 'Amount'];
  const ex = P('expenditures', H, [['5000900', 'P1', '1', '1', 'Salary', 'Jul-25', '$5.00'], ['5000900', 'P2', '1', '1', 'Salary', 'Jul-25', '$5.00']]);
  const cs = P('costshare', H, [['5000900', 'P2', '1', '1', 'Salary', 'Jul-25', '$1.00'], ['5000900', 'P3', '1', '1', 'Salary', 'Jul-25', '$(2.00)']]);
  same([cs.problems.length, cs.rows[1][cs.header.indexOf('Amount')], cs.header.includes('Is Cost Share')], [0, -2, false]);
  const aw = P('awards', ['Proposal ID', 'Sponsor', 'Department', 'Award Date', 'Amount', 'Status'], [['5000900', 'NIH', '1', '7/1/2025', 30, 'Done']]);
  const p = E.link.projects(E.link.spending(ex, cs), aw, E.link.index([], []), cfg, s, docs(ST, TY).R), c = n => p.header.indexOf(n);
  same(p.rows.map(r => [r[c('Project Number')], r[c('Cost Share')], r[c('Project Status')]]), [['P1', '', 'Closed'], ['P2', '', 'Closed'], ['P3', 'Yes', 'Closed']]);
});

test('the example files in templates/ load together: every column, status, type, department and project is known', () => {
  const fs = require('node:fs'), path = require('node:path'), dir = path.join(__dirname, '..', 'templates'), csv = require('../tools/csv').parse;
  const s = E.settings.parse([]), files = fs.readdirSync(dir).map(name => ({ name })), q = {}, presets = {}, raw = {};
  ['awards', 'submissions', 'expenditures', 'projects', 'idlist', 'orgmap', 'funds', 'history', 'costshare'].forEach(id => {
    const mine = E.files.matching(id, files, s);
    same([id, mine.length], [id, 1]);
    raw[id] = csv(fs.readFileSync(path.join(dir, mine[0].name), 'utf8'));
    const best = E.presets.detect(id, raw[id][0]);
    same([id, best.result.missing], [id, []]);
    presets[id] = best.preset.id;
  });
  same(E.files.matching('statuses', files, s).map(f => f.name), ['Statuses template.xlsx']);
  const doc = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'statuses_sample.json'), 'utf8'));
  Object.assign(raw, { statuses: doc.Statuses, types: doc.Types, wfsteps: doc.Workflows });
  const cfg = E.dictionary.parse(E.dictionary.templateRows(presets));
  Object.keys(raw).forEach(id => { q[id] = E.load.prepare(id, raw[id][0], raw[id].slice(1), cfg, s); same([id, q[id].problems, q[id].stats.kept], [id, [], raw[id].length - 1]); });
  const X = require('../tools/status_steps')(E, q, s, E.util.date('2026-12-01')), col = (id, f) => q[id].rows.map(r => r[q[id].header.indexOf(f)]);
  same([X.unmapped, X.problems], [[], []]);
  same(['awards', 'submissions'].map(id => col(id, 'Type Rule').concat(col(id, 'Status Rule')).filter(v => !v).length), [0, 0]);
  const depts = new Set(col('orgmap', 'Department Code')), projects = new Set(col('projects', 'Project Number')), awards = new Set(col('awards', 'Proposal ID')), known = new Set(col('idlist', 'Award ID'));
  same(['awards', 'submissions', 'expenditures', 'costshare', 'projects'].flatMap(id => col(id, 'Department').filter(d => !depts.has(String(d).split(' ')[0]))), []);
  same(col('expenditures', 'Project Number').concat(col('costshare', 'Project Number')).filter(p => !projects.has(p)), []);
  same(col('projects', 'Proposal ID').concat(col('idlist', 'Proposal ID')).filter(p => !awards.has(p)), []);
  same(col('projects', 'Award ID').filter(a => !known.has(a)), []);
  // The other way to give departments, an indented hierarchy, comes out the same.
  const tree = csv(fs.readFileSync(path.join(dir, 'Department hierarchy example.csv'), 'utf8'));
  same(E.hierarchy.toOrgMap(tree, s.collegeLevel), csv(fs.readFileSync(path.join(dir, 'Org Map.csv'), 'utf8')));
});

test('the reference describes every tab, column, measure and check, and its worked example is right', () => {
  const ref = require('../tools/reference')(E), fs = require('node:fs'), path = require('node:path');
  same(E.template.TABS.map(t => t.name).filter(n => !ref.TABS[n]), []);
  Object.keys(ref.HEADERS).forEach(n => assert.equal(n + ': ' + Object.keys(ref.TABS[n].columns).join(' | '), n + ': ' + ref.HEADERS[n].join(' | ')));
  E.model.DATASETS.forEach(d => same([d.tab, E.model.fields(d.id).filter(f => !f.description).map(f => f.name)], [d.tab, []]));
  same(Array.from(Object.values(E.measures.defaults())).filter(m => !m.description || /undefined/.test(ref.rule(m))).map(m => m.id), []);
  const doc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'Data Hub reference.md'), 'utf8');
  same(/\{\{|undefined/.test(doc), false);
  Object.keys(E.measures.defaults()).forEach(id => assert.ok(doc.includes('(`' + id + '`)'), id));
  assert.ok(doc.includes('The tolerance is ' + E.settings.parse([]).burnTolerance + ' percentage points'));
});
