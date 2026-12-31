// Writes a small AI copy (DATA + GUIDE as JSON) for tests/test_skill.py. Values are made up.
const E = require('./load_engine')();
const config = E.dictionary.parse(E.dictionary.templateRows({}));
const d = (y, m, day) => new Date(y, m - 1, day);
const awards = [['Proposal ID', 'Sponsor', 'Award Date', 'Amount', 'Proposal Key', 'Fiscal Year', 'Fiscal Month', 'Department Code', 'College Code', 'Is NCE', 'Is Counted', 'Is New', 'Award Type', 'Include Dollars', 'PI', 'Co-PIs'],
  ['P1', 'NSF', d(2026, 8, 3), 100, 'P1', 2027, 2, 'D1', 'C1', 'No', 'Yes', 'Yes', 'Initial', 'Yes', 'Ann Lee', 'Bo  Diaz; Cy Q. Osei'],
  ['P2', 'NIH', d(2026, 9, 3), 0, 'P2', 2027, 3, 'D2', 'C2', 'Yes', 'No', 'No', 'No-Cost Extension', 'Yes', 'Bo Diaz', ''],
  ['P3', 'NSF', d(2026, 9, 9), 300, 'P3', 2027, 3, 'D2', 'C2', 'No', 'Yes', 'Yes', 'Initial', 'Yes', 'Dee Kim', 'Ann Lee'],
  ['P4', 'NSF', d(2025, 8, 9), 50, 'P4', 2026, 2, 'D1', 'C1', 'No', 'Yes', 'Yes', 'Initial', 'Yes', 'Ann B. Lee', ''],
  ['P5', 'DOE', d(2026, 3, 9), 70, 'P5', 2026, 9, 'D1', 'C1', 'No', 'Yes', 'Yes', 'Initial', 'Yes', 'Jo Kim', 'Joann Leeds']];
const exp = [['Project Number', 'Cost Category', 'Period', 'Amount', 'Proposal Key', 'Fiscal Year', 'Fiscal Month', 'Department Code', 'College Code', 'Cost Group', 'Is Cost Share', 'Sponsor'],
  ['X1', 'Salaries', d(2026, 8, 1), 10, 'P1', 2027, 2, 'D1', 'C1', 'Direct', 'No', 'NSF'],
  ['X2', 'Salaries', d(2026, 8, 1), 5, 'P1', 2027, 2, 'D1', 'C1', 'Direct', 'No', 'NSF'],
  ['X1', 'F&A', d(2026, 8, 1), 6, 'P1', 2027, 2, 'D1', 'C1', 'Indirect', 'No', 'NSF'],
  ['X3', 'Supplies', d(2026, 9, 1), 20, 'P3', 2027, 3, 'D2', 'C2', 'Direct', 'Yes', 'NSF']];
// Cost share from its own file, in the same month as X3.
const cost = [exp[0].filter(h => h !== 'Is Cost Share'), ['X9', 'Supplies', d(2026, 9, 1), 7, 'P3', 2027, 3, 'D2', 'C2', 'Direct', 'NSF']];
const org = [['Department Code', 'Department Name', 'College Code', 'College Name'], ['D1', 'Physics', 'C1', 'Science'], ['D2', 'Nursing', 'C2', 'Health']];
const monthly = [['Dataset', 'Fiscal Year', 'Fiscal Month', 'Month', 'Rows', 'Amount', 'Direct', 'Indirect', 'Cost Share', 'Counted'],
  ['Awards', 2026, 2, 'Aug', 1, 50, '', '', '', 1], ['Awards', 2026, 9, 'Mar', 1, 70, '', '', '', 1],
  ['Awards', 2027, 2, 'Aug', 1, 100, '', '', '', 1], ['Awards', 2027, 3, 'Sep', 2, 300, '', '', '', 1],
  ['Expenditures', 2027, 2, 'Aug', 3, 21, 15, 6, 0, ''], ['Expenditures', 2027, 3, 'Sep', 1, 20, 0, 0, 20, ''], ['Cost Share', 2027, 3, 'Sep', 1, 7, '', '', 7, '']];
// The other tabs: today's position of each award, and how long finished workflows took.
const EA = ['Proposal Key', 'Latest Increment Row', 'Title', 'Sponsor', 'PI', 'College Code', 'Department Code', 'First Start', 'Latest End', 'Budget', 'Spent', 'Financial Status', 'Ended FY', 'Active', 'Days Left', 'Pace', 'Unspent', 'Overspent'];
const summary = [EA, ['P1', 2, 'One', 'NSF', 'Ann Lee', 'C1', 'D1', d(2026, 8, 1), d(2028, 6, 30), 100, 21, 'Open', 2028, 'Yes', 500, 'Behind', '', ''],
  ['P2', 3, 'Two', 'NIH', 'Bo Diaz', 'C2', 'D2', d(2026, 8, 1), d(2027, 1, 15), 60, 50, 'Open', 2027, 'Yes', 18, 'Ahead', '', ''],
  ['P3', 4, 'Three', 'NSF', 'Dee Kim', 'C2', 'D2', d(2026, 8, 1), d(2029, 1, 15), 300, 0, 'Open', 2029, 'Yes', 700, 'Behind', '', ''],
  ['P4', 5, 'Four', 'NSF', 'Ann B. Lee', 'C1', 'D1', d(2024, 8, 1), d(2026, 1, 15), 50, 40, 'Closed', 2026, 'No', '', '', 10, 0]];
const times = [['Record ID', 'Type', 'Workflow', 'Level', 'Team', 'Clock', 'Left', 'Days', 'Team Days', 'Hold Days', 'Fiscal Year', 'Fiscal Month'],
  ['P1', 'New', 'Setup', 'Whole workflow', '', '', d(2026, 8, 5), 10, 8, 2, 2027, 2], ['P3', 'New', 'Setup', 'Whole workflow', '', '', d(2026, 9, 5), 20, 12, 8, 2027, 3],
  ['P3', 'New', 'Setup', 'Step', 'OSP', 'Running', d(2026, 9, 1), 7, 7, 0, 2027, 3]];
const tabs = {};
for (const [t, v] of [['Award Summary', summary], ['Finished Times', times], ['Projects', []]]) { const g = E.aicopy.otherTab(t, { values: v, config, awards, orgMap: org }); if (g) tabs[t] = g; }
const res = E.aicopy.build({ others: Object.keys(tabs).map(t => ({ tab: t, rows: tabs[t].length - 1, columns: tabs[t][0] })),
   tabs: { Awards: awards, Submissions: [], Expenditures: exp, 'Cost Share': cost }, orgMap: org, config, measures: E.measures.defaults(),
  settings: { institutionName: 'Example State University', officeName: 'Sponsored Programs', contact: 'research@example.edu', fyStartMonth: 7 },
  notes: [['Counts', 'Award counts are increments.']], checks: [['ID', 'Check', 'Formula', 'Expected', 'Status'], ['rows', 'Rows loaded', '', '', 'OK']],
  monthly, madeAt: new Date(2026, 11, 28, 6, 5) });
const ser = v => (v instanceof Date ? E.util.iso(v) : v);
for (const t of Object.keys(tabs)) tabs[t] = tabs[t].map(r => r.map(ser));
process.stdout.write(JSON.stringify({ data: res.data.map(r => r.map(ser)), guide: res.guide.map(r => r.map(ser)), tabs }));
