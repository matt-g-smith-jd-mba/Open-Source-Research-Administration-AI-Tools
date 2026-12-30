"""Tests for the Data Hub Assistant skill scripts, on a small made-up AI copy. Run: python3 tests/test_skill.py"""
import datetime as dt
import json
import os
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPTS = os.path.join(ROOT, 'skill', 'data-hub-assistant', 'scripts')
sys.path.insert(0, SCRIPTS)
import hub  # noqa: E402


def make_copy(folder):
    from openpyxl import Workbook
    j = json.loads(subprocess.check_output(['node', os.path.join(ROOT, 'tests', 'skill_fixture.js')]))
    wb = Workbook()
    ws = wb.active
    ws.title = 'DATA'
    conv = lambda v: dt.date.fromisoformat(v) if isinstance(v, str) and len(v) == 10 and v[4] == '-' else v  # noqa: E731
    for r in j['data']:
        ws.append([conv(v) for v in r])
    g = wb.create_sheet('GUIDE')
    for r in j['guide']:
        g.append(r)
    p = os.path.join(folder, 'Example Data Hub (AI copy).xlsx')
    wb.save(p)
    return p


class SkillTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp()
        cls.path = make_copy(cls.tmp)
        cls.copy = hub.load(cls.path)

    def run_answer(self, *args):
        out = subprocess.check_output([sys.executable, os.path.join(SCRIPTS, 'answer.py'), self.path, '--out', self.tmp] + list(args), env=dict(os.environ, XLSX_RECALC='/nonexistent'))
        return json.loads(out)

    def test_about_and_period(self):
        self.assertEqual(self.copy.about['Institution'], 'Example State University')
        self.assertEqual(self.copy.latest, (2027, 3))
        self.assertEqual(self.copy.period('ytd')[:3], (2027, 1, 3))
        self.assertEqual(self.copy.month_name(1), 'Jul')

    def test_criteria_like_sumifs(self):
        self.assertTrue(hub.matches('Yes', '=', 'yes'))
        self.assertTrue(hub.matches('', '<>', 'Yes'))
        self.assertTrue(hub.matches(5, '<=', '5'))
        self.assertFalse(hub.matches('', '>', '0'))

    def test_measures(self):
        m = lambda i, extra=(): hub.Measure(self.copy, i).compute([('Fiscal Year', '=', 2027)] + list(extra))  # noqa: E731
        self.assertEqual(m('awd_amount'), 400)
        self.assertEqual(m('awd_count'), 2)             # the no-cost extension is left out
        self.assertEqual(m('awd_median'), 200)
        self.assertEqual(m('exp_total'), 21)            # cost share left out
        self.assertEqual(m('exp_costshare'), 27)  # 20 inside Expenditures and 7 from the Cost Share file
        self.assertAlmostEqual(m('exp_rate'), 6 / 15)
        self.assertEqual(m('awd_amount', [('College Code', '=', 'C2')]), 300)

    def test_not_in_copy(self):
        with self.assertRaises(SystemExit):
            hub.Measure(self.copy, 'hl_active')

    def test_answer_workbook(self):
        j = self.run_answer('--measure', 'awd_amount', '--years', '2', '--by', 'college')
        vals = {(r['group'], r['fiscal_year']): r['value'] for r in j['results']}
        self.assertEqual(vals[('C2', 2027)], 300)
        self.assertEqual(vals[('C1', 2026)], 50)        # same months (1–3) a year earlier: P5 is month 9, left out
        self.assertEqual(j['reconciliation'], 'PASS')
        from openpyxl import load_workbook
        wb = load_workbook(j['workbook'])
        self.assertEqual(wb.sheetnames, ['Answer', 'Rows', 'Reconciliation', 'Monthly Summary', 'Sources'])
        formulas = [c.value for row in wb['Answer'].iter_rows() for c in row if isinstance(c.value, str) and c.value.startswith('=SUMIFS(')]
        self.assertTrue(formulas and all('Rows!' in f for f in formulas))

    def test_ratio_and_records(self):
        j = self.run_answer('--measure', 'exp_rate')
        self.assertAlmostEqual(j['results'][0]['value'], 0.4)
        r = self.run_answer('--measure', 'awd_amount', '--records', '5')
        self.assertEqual(r['records'][0]['Proposal Key'], 'P3')


if __name__ == '__main__':
    unittest.main()
