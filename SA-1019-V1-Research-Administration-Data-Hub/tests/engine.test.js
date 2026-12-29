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
  const st = E.presets.resolve('status', statusHdr, E.presets.byId('infoed-status').map);
  assert.equal(st.cols['Status Date'], 2);
  assert.equal(st.missing.length, 0);
  const named = E.presets.resolve('status', ['Institution Number', 'Current Proposal Status', 'Status Date'], E.presets.byId('infoed-status').map);
  assert.equal(named.cols['Status Date'], 2);
  const bad = E.presets.resolve('awards', ['Foo', 'Bar'], E.presets.byId('infoed-awards').map);
  assert.ok(bad.missing.includes('Amount'));
});

test('Data Dictionary round trip keeps presets, restores deleted rows, orders calculated fields', () => {
  const rows = E.dictionary.templateRows({ awards: 'infoed-awards', status: 'infoed-status' });
  assert.deepEqual(Array.from(rows[0]), Array.from(E.dictionary.HEADERS));
  const statusDate = rows.find(r => r[0] === 'Status' && r[1] === 'Status Date');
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
  const st = E.presets.resolve('status', ['Institution Number', 'Current Proposal Status', ''], E.dictionary.names(cfg, 'status'),
    cfg.datasets.status.fields.filter(f => !f.calc));
  assert.equal(st.cols['Status Date'], 2);
});

test('load.prepare types values, skips early years and reports problems', () => {
  const cfg = E.dictionary.parse(E.dictionary.templateRows({ awards: 'infoed-awards' }));
  const s = E.settings.parse([['First fiscal year to load', 2024]]);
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

test('workflow snapshots keep the area entry date and save finished times', () => {
  const map = E.workflows.parse(E.workflows.templateRows().map(r => r.slice()).map((r, i) => {
    if (r[1] === 'Award Received') r[4] = 30;
    if (r[1] === 'Award Setup in Progress') r[4] = 10;
    return r;
  }));
  const s = E.settings.parse([]);
  const day1 = d('2026-12-01');
  const r1 = E.workflows.snapshot([
    { id: 'A', status: 'Award Received', date: d('2026-11-01') },
    { id: 'A', status: 'Award Received', date: d('2026-11-01') }, // a second increment of the same record
    { id: 'B', status: 'Award Setup in Progress', date: d('2026-11-25') },
    { id: 'C', status: 'Something new', date: d('2026-11-20') },
    { id: 'D', status: 'Awarded', date: d('2026-10-01') }
  ], [], map, day1, s);
  assert.equal(r1.tracking.length, 2);
  const a1 = r1.tracking.find(t => t['Record ID'] === 'A');
  assert.equal(a1['Days in Area'], 30);
  assert.equal(a1['Over Target'], 'No');
  assert.equal(a1['Age Group'], '16–30 days');
  same(r1.unmapped.map(u => u.status), ['Something new']);
  // Day 2: A moves to a hold inside Award Review (entry date kept); B finishes setup.
  const day2 = d('2026-12-10');
  const r2 = E.workflows.snapshot([
    { id: 'A', status: 'Award Review Hold - Waiting on Sponsor', date: d('2026-12-05') },
    { id: 'B', status: 'Awarded', date: d('2026-12-08') }
  ], r1.tracking, map, day2, s);
  const a2 = r2.tracking.find(t => t['Record ID'] === 'A');
  assert.equal(U.iso(a2['Area Entered']), '2026-11-01');
  assert.equal(a2['Days in Area'], 39);
  assert.equal(a2['Days in Status'], 5);
  assert.equal(a2['Over Target'], 'Yes');
  assert.equal(a2['Hold reason'], 'Waiting on Sponsor');
  assert.equal(r2.finished.length, 1);
  assert.equal(r2.finished[0]['Area'], 'Award Setup');
  assert.equal(r2.finished[0]['Days'], 13);
  const ag = E.workflows.aging(r2.tracking, map, s);
  const rev = ag.find(x => x.area === 'Award Review');
  assert.equal(rev.count, 1);
  assert.equal(rev.over, 1);
  same(Array.from(rev.byGroup), [0, 0, 1, 0]);
  assert.equal(rev.holds['Waiting on Sponsor'], 1);
  // Business days option.
  const sb = E.settings.parse([['Count business days', 'Yes']]);
  const r3 = E.workflows.snapshot([{ id: 'X', status: 'Award Received', date: d('2026-12-04') }], [], map, d('2026-12-11'), sb);
  assert.equal(r3.tracking[0]['Days in Area'], 5);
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
  assert.match(rows[1][4], /IF\(C2>0,"PASS","FAIL"\)/);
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

test('AI copy: DATA rows, summarized spending, hidden fields and GUIDE', () => {
  const A = E.aicopy;
  const config = E.dictionary.parse(E.dictionary.templateRows({}));
  config.datasets.awards.fields.forEach(f => { if (f.name === 'PI') f.assistant = 'No'; });
  const awards = [['Proposal ID', 'PI', 'Sponsor', 'Award Date', 'Amount', 'Proposal Key', 'Fiscal Year', 'Fiscal Month', 'Department Code', 'College Code', 'Is NCE'],
    ['P1', 'Ada', 'NSF', new Date(2026, 7, 3), 100, 'P1', 2027, 2, 'D1', 'C1', 'No'],
    ['P2', 'Bo', 'NIH', new Date(2026, 8, 3), 0, 'P2', 2027, 3, 'D1', 'C1', 'Yes']];
  const exp = [['Project Number', 'Cost Category', 'Period', 'Amount', 'Proposal Key', 'Fiscal Year', 'Fiscal Month', 'Department Code', 'College Code', 'Cost Group', 'Is Cost Share'],
    ['X1', 'Salaries', new Date(2026, 7, 1), 10, 'P1', 2027, 2, 'D1', 'C1', 'Direct', 'No'],
    ['X2', 'Salaries', new Date(2026, 7, 1), 5, 'P1', 2027, 2, 'D1', 'C1', 'Direct', 'No'],
    ['X1', 'F&A', new Date(2026, 7, 1), 4, 'P1', 2027, 2, 'D1', 'C1', 'Indirect', 'No']];
  const org = [['Department Code', 'Department Name', 'College Code', 'College Name'], ['D1', 'Physics', 'C1', 'Science']];
  const res = A.build({ tabs: { Awards: awards, Submissions: [], Expenditures: exp }, orgMap: org, config, measures: E.measures.defaults(),
    settings: { institutionName: 'Example U', fyStartMonth: 7 }, notes: [['Topic', 'A note']], checks: [['ID', 'Check', 'Status'], ['c1', 'Rows', 'OK']],
    monthly: [['Dataset', 'Fiscal Year'], ['Awards', 2027]], madeAt: new Date(2026, 11, 28, 6, 5) });
  const H = res.data[0], c = n => H.indexOf(n);
  same(res.counts.Awards, 2); same(res.counts.Expenditures, 2); same(res.counts.expenditureSource, 3);
  const a1 = res.data[1];
  same([a1[c('Dataset')], a1[c('Data Hub row')], a1[c('PI')], a1[c('Sponsor')], a1[c('College Name')], a1[c('Department Name')], a1[c('Count')]],
    ['Awards', 2, '', 'NSF', 'Science', 'Physics', 1]);
  same(res.data[2][c('Count')], 0);
  const sal = res.data.filter(r => r[c('Dataset')] === 'Expenditures' && r[c('Cost Category')] === 'Salaries')[0];
  same([sal[c('Amount')], sal[c('Data Hub rows')]], [15, 2]);
  const g = A.readGuide(res.guide);
  same(g.About.filter(r => r[0] === 'Institution')[0][1], 'Example U');
  const m = g.Measures, mh = m[0];
  const rate = m.filter(r => r[0] === 'exp_rate')[0];
  same(rate[mh.indexOf('In this copy')], 'Yes');
  assert.ok(/exp_indirect divided by exp_direct/.test(rate[mh.indexOf('How to work it out')]));
  assert.ok(/^No/.test(m.filter(r => r[0] === 'hl_active')[0][mh.indexOf('In this copy')]));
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
