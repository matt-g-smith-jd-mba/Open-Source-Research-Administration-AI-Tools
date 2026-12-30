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
const res = E.aicopy.build({ tabs: { Awards: awards, Submissions: [], Expenditures: exp, 'Cost Share': cost }, orgMap: org, config, measures: E.measures.defaults(),
  settings: { institutionName: 'Example State University', officeName: 'Sponsored Programs', contact: 'research@example.edu', fyStartMonth: 7 },
  notes: [['Counts', 'Award counts are increments.']], checks: [['ID', 'Check', 'Formula', 'Expected', 'Status'], ['rows', 'Rows loaded', '', '', 'OK']],
  monthly, madeAt: new Date(2026, 11, 28, 6, 5) });
const ser = v => (v instanceof Date ? E.util.iso(v) : v);
process.stdout.write(JSON.stringify({ data: res.data.map(r => r.map(ser)), guide: res.guide.map(r => r.map(ser)) }));
