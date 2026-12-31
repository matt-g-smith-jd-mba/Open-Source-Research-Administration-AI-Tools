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
    for name, rows in j['tabs'].items():
        t = wb.create_sheet(name)
        for r in rows:
            t.append([conv(v) for v in r])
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
            hub.Measure(self.copy, 'cs_file')

    def test_answer_workbook(self):
        j = self.run_answer('--measure', 'awd_amount', '--years', '2', '--by', 'college', '--workbook')
        vals = {(r['group'], r['fiscal_year']): r['value'] for r in j['results']}
        self.assertEqual(vals[('C2', 2027)], 300)
        self.assertEqual(vals[('C1', 2026)], 50)        # same months (1–3) a year earlier: P5 is month 9, left out
        self.assertEqual(j['reconciliation'], 'PASS')
        from openpyxl import load_workbook
        wb = load_workbook(j['workbook'])
        self.assertEqual(wb.sheetnames, ['Answer', 'Rows', 'Reconciliation', 'Monthly Summary', 'Sources'])
        formulas = [c.value for row in wb['Answer'].iter_rows() for c in row if isinstance(c.value, str) and c.value.startswith('=SUMIFS(')]
        self.assertTrue(formulas and all('Rows!' in f for f in formulas))

    def test_finds_the_copy_whatever_its_name(self):
        import shutil
        d = tempfile.mkdtemp()
        os.makedirs(os.path.join(d, 'knowledge', 'a1'))
        from openpyxl import Workbook
        Workbook().save(os.path.join(d, 'Other report (AI copy).xlsx'))          # not a copy: no DATA and GUIDE
        with open(os.path.join(d, 'broken.xlsx'), 'w') as f:
            f.write('not a workbook')
        for name in ('3f9a_Example_Data_Hub__AI_copy_.xlsx', 'Example Data Hub (AI copy)'):   # renamed, and no extension
            p = os.path.join(d, 'knowledge', 'a1', name)
            shutil.copy(self.path, p)
            self.assertEqual(hub.find(d), [p])
            c = hub.load(d)
            self.assertEqual((c.path, c.rows), (p, self.copy.rows))
            os.remove(p)
        with self.assertRaises(SystemExit) as e:
            hub.load(d)
        self.assertIn('attach the AI copy', str(e.exception))
        self.assertIn('Working folder: ' + os.getcwd(), str(e.exception))   # says what it can see

    def test_no_path_given(self):
        out = json.loads(subprocess.check_output([sys.executable, os.path.join(SCRIPTS, 'answer.py'), '--measure', 'awd_amount', '--out', self.tmp],
                                                 cwd=self.tmp, env=dict(os.environ, XLSX_RECALC='/nonexistent')))
        self.assertEqual(out['results'][0]['value'], 400)

    def test_newest_copy_is_used(self):
        from openpyxl import load_workbook
        d = tempfile.mkdtemp()
        for name, made in (('a.xlsx', '2026-12-29 06:05'), ('b.xlsx', '2026-12-30 06:05'), ('c.xlsx', '2026-12-28 06:05')):
            wb = load_workbook(self.path)
            for r in wb['GUIDE'].iter_rows(max_col=2):
                if r[0].value == 'Made':
                    r[1].value = made
            wb.save(os.path.join(d, name))
        c = hub.load(d)
        self.assertEqual([os.path.basename(x) for x in [c.path] + c.others], ['b.xlsx', 'a.xlsx', 'c.xlsx'])

    def test_second_read_matches_and_a_changed_file_is_read_again(self):
        from openpyxl import load_workbook
        d = tempfile.mkdtemp()
        p = os.path.join(d, 'copy.xlsx')
        load_workbook(self.path).save(p)
        first, second = hub.load(p), hub.load(p)
        self.assertEqual((first.rows, first.guide), (second.rows, second.guide))
        self.assertEqual([[type(v) for v in r] for r in first.rows], [[type(v) for v in r] for r in second.rows])
        wb = load_workbook(p)
        i = first.col['Amount'] + 1
        wb['DATA'].cell(2, i).value = 12345
        wb.save(p)
        self.assertEqual(hub.load(p).rows[0][i - 1], 12345)

    def verify(self, data):
        return json.loads(subprocess.check_output([sys.executable, os.path.join(SCRIPTS, 'verify.py'), '--out', self.tmp, '--data', json.dumps(data)], cwd=tempfile.mkdtemp()))

    def test_verify_totals_from_a_spreadsheet_tool(self):
        from openpyxl import load_workbook
        good = {'measure': 'exp_total', 'format': 'money', 'question': "What's =this?", 'results': [{'fy': 2027, 'value': 21, 'months': {'2': 21, '3': 0}}],
                'reconcile': [{'fy': 2027, 'dataset': 'Expenditures', 'data_amount': 41, 'summary_amount': 41, 'data_rows': 4, 'summary_rows': 4}]}
        j = self.verify(good)
        self.assertEqual((j['checks'], j['results'][0]['formatted']), ('PASS', '$21'))
        self.assertEqual(load_workbook(j['workbook']).sheetnames, ['Answer', 'Months', 'Checks', 'Sources'])
        bad = json.loads(json.dumps(good))
        bad['reconcile'][0]['summary_amount'] = 42
        self.assertEqual(self.verify(bad)['checks'], 'FAIL')
        bad = json.loads(json.dumps(good))
        bad['results'][0]['months']['3'] = 5
        self.assertEqual(self.verify(bad)['checks'], 'FAIL')
        del good['reconcile']
        self.assertEqual(self.verify(good)['checks'], 'NOT FULLY CHECKED')

    def test_verify_ratio_and_groups(self):
        rec = [{'fy': 2026, 'dataset': 'Submissions', 'data_amount': 1, 'summary_amount': 1, 'data_rows': 9, 'summary_rows': 9}]
        j = self.verify({'measure': 'sub_success', 'format': 'percent', 'reconcile': rec, 'results': [{'fy': 2026, 'value': 3, 'second': 4, 'months': {'1': 3}, 'second_months': {'1': 4}}]})
        self.assertEqual((j['results'][0]['formatted'], j['checks']), ('75.0%', 'PASS'))
        g = {'measure': 'awd_count', 'format': 'count', 'reconcile': rec, 'complete_groups': True, 'results': [{'fy': 2026, 'value': 5, 'months': {'1': 5}}, {'fy': 2026, 'group': 'A', 'value': 2}, {'fy': 2026, 'group': 'B', 'value': 3}]}
        self.assertEqual(self.verify(g)['checks'], 'PASS')
        g['results'][2]['value'] = 4
        self.assertEqual(self.verify(g)['checks'], 'FAIL')

    def test_other_tabs(self):
        v = lambda *a: self.run_answer(*a)['results'][0]  # noqa: E731
        self.assertEqual(v('--measure', 'hl_active')['value'], 3)
        self.assertEqual(v('--measure', 'hl_end30')['value'], 1)
        r = self.run_answer('--measure', 'hl_active', '--where', 'Co-PIs<>', '--share', '--workbook')   # active awards with a co-PI
        self.assertEqual((r['results'][0]['value'], r['results'][0]['of_total'], r['results'][0]['share_formatted']), (2, 3, '66.7%'))
        self.assertIn('As of 2026-12-28', r['period'])
        self.assertEqual(r['reconciliation'], 'PASS')
        self.assertEqual(v('--measure', 'hl_unspent', '--fy', '2026')['value'], 10)            # by the year the award ended
        self.assertEqual(v('--measure', 'sl_days', '--period', 'full')['value'], 15)
        self.assertEqual(v('--measure', 'sum:Award Summary:Budget', '--where', 'Latest End<=2027-06-30')['value'], 110)
        by = self.run_answer('--measure', 'count:Award Summary', '--by', 'Pace', '--where', 'Active=Yes')['results']
        self.assertEqual({x['group']: x['value'] for x in by}, {'Behind': 2, 'Ahead': 1})
        rec = self.run_answer('--measure', 'hl_active', '--records', '2')['records']
        self.assertEqual([x['Proposal Key'] for x in rec], ['P3', 'P1'])
        self.assertEqual(self.people('--person', 'Dee Kim')['projects'][0]['Active (now)'], 'Yes')
        with self.assertRaises(subprocess.CalledProcessError):
            self.run_answer('--measure', 'count:Nowhere')

    def test_no_workbook_unless_asked(self):
        d = tempfile.mkdtemp()
        for script, args in (('answer.py', ['--measure', 'awd_amount']), ('people.py', ['--person', 'Ann Lee'])):
            run = lambda *extra: json.loads(subprocess.check_output([sys.executable, os.path.join(SCRIPTS, script), self.path, '--out', d] + args + list(extra)))  # noqa: E731
            j = run()
            self.assertNotIn('workbook', j)
            self.assertEqual(os.listdir(d), [])
            self.assertEqual(j.get('reconciliation', 'PASS'), 'PASS')      # still checked
            self.assertTrue(os.path.exists(run('--workbook')['workbook']))
            for f in os.listdir(d):
                os.remove(os.path.join(d, f))

    def test_ready_made_code_matches_the_scripts(self):
        """The Python in SKILL.md for spreadsheet tools gives the same numbers as the scripts, for every measure."""
        import contextlib
        import io
        import re
        try:
            import pandas as pd
        except ImportError:
            self.skipTest('pandas is not installed')
        with open(os.path.join(ROOT, 'skill', 'data-hub-assistant', 'SKILL.md'), encoding='utf-8') as f:
            code = re.search(r'```python\n(.*?)```', f.read(), re.S).group(1)
        code = '\n'.join(x[3:] if x.startswith('   ') else x for x in code.split('\n'))
        tried = 0

        def run(guide, measure, years, where, extra=(), book=False):
            m = self.copy.measures.get(measure, {})
            ds = m.get('Dataset') or measure.split(':')[1]
            data = pd.read_excel(self.path, sheet_name='DATA' if ds in hub.MAIN else ds)
            src = re.sub(r'^MEASURE, YEARS.*$', lambda _: 'MEASURE, YEARS, WHERE, BY, MONTHS = %r, %r, %r, %r, None' % (measure, years, where, dict(extra).get('by')), code, flags=re.M)
            for old, new in [('SHARE, RECORDS = False, 0', 'SHARE, RECORDS = %r, %r' % (dict(extra).get('share', False), dict(extra).get('records', 0)))] + ([('WORKBOOK = False', 'WORKBOOK = True')] if book else []):
                self.assertEqual(src.count(old), 1)
                src = src.replace(old, new)
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                exec(src, {'DATA': data, 'GUIDE': guide})
            if book:
                self.assertNotIn("'", out.getvalue())   # safe inside single quotes
            return json.loads(out.getvalue())

        for header in (0, None):                      # tools read GUIDE with or without a header row
            guide = pd.read_excel(self.path, sheet_name='GUIDE', header=header)
            for mid in self.copy.measures:
                try:
                    v = hub.prepare(self.copy, mid)
                    m = hub.Measure(v, mid)
                except SystemExit:
                    continue
                for fy in (2027, 2026):
                    for where in ([], ['College Code=C2']):
                        if where and 'College Code' not in v.col:
                            continue
                        y, m1, m2, _ = v.period('ytd' if fy == 2027 else 'full', fy)
                        want = m.compute([('Fiscal Year', '=', y), ('Fiscal Month', '>=', m1), ('Fiscal Month', '<=', 12 if m.dataset not in hub.MAIN else m2)] + [f for w in where for f in hub.parse_filters(w)])
                        short, j = run(guide, mid, [fy], where), run(guide, mid, [fy], where, book=True)
                        self.assertEqual(short['checks'], 'PASS', (mid, fy))
                        self.assertNotIn('reconcile', short)
                        self.assertAlmostEqual(short['results'][0]['value'] or 0, want or 0, 4, (mid, fy, where))
                        self.assertNotEqual(self.verify(j)['checks'], 'FAIL', (mid, fy))
                        tried += 1
        j = run(guide, 'hl_active', [], ['Co-PIs<>'], {'share': True})['results'][0]
        self.assertEqual((j['value'], j['of_total'], j['share']), (2, 3, '66.7%'))
        k = self.verify(run(guide, 'hl_active', [], ['Co-PIs<>'], {'share': True}, book=True))
        self.assertEqual((k['checks'], k['results'][0]['share'], k['results'][0]['fiscal_year']), ('PASS', '66.7%', 'As of now'))
        j = run(guide, 'sum:Award Summary:Budget', [], ['Latest End<=2027-06-30'], {'by': 'Active', 'records': 5})
        self.assertEqual([x['value'] for x in j['results']], [110, 50, 60])
        self.assertEqual([x['Proposal Key'] for x in j['records']], ['P2', 'P4'])
        self.assertEqual(run(guide, 'count:Awards', [2027], [])['results'][0]['value'], 3)
        self.assertGreater(tried, 40)

    def test_ratio_and_records(self):
        j = self.run_answer('--measure', 'exp_rate')
        self.assertAlmostEqual(j['results'][0]['value'], 0.4)
        r = self.run_answer('--measure', 'awd_amount', '--records', '5')
        self.assertEqual(r['records'][0]['Proposal Key'], 'P3')

    def people(self, *args):
        return json.loads(subprocess.check_output([sys.executable, os.path.join(SCRIPTS, 'people.py'), self.path, '--out', self.tmp] + list(args), stderr=subprocess.STDOUT))

    def test_person(self):
        j = self.people('--person', 'Ann Lee')
        self.assertEqual([(p['Proposal Key'], p['Role'], p['Amount awarded'], p['Amount spent']) for p in j['projects']], [('P3', 'Co-PI', 300, 0), ('P1', 'Lead PI', 100, 21)])
        self.assertEqual(j['similar_names_not_included'], ['Ann B. Lee'])   # never merged, always mentioned
        self.assertEqual([p['Proposal Key'] for p in self.people('--person', 'Ann Lee', '--person', 'Ann B. Lee')['projects']], ['P3', 'P1', 'P4'])
        self.assertEqual([p['Proposal Key'] for p in self.people('--person', 'Lee, Ann', '--role', 'co')['projects']], ['P3'])
        self.assertEqual(self.people('--person', 'cy osei')['person'], ['Cy Q. Osei'])
        self.assertEqual({p['Proposal Key'] for p in self.people('--person', 'Bo Diaz')['projects']}, {'P1', 'P2'})
        for name in ('Kim', 'Nobody Here'):                                 # two people, and nobody
            with self.assertRaises(subprocess.CalledProcessError):
                self.people('--person', name)

    def test_project_people(self):
        p = self.people('--project', 'P1')['projects'][0]
        self.assertEqual([(x['name'], x['role']) for x in p['people']], [('Ann Lee', 'Lead PI'), ('Bo Diaz', 'Co-PI'), ('Cy Q. Osei', 'Co-PI')])

    def test_person_as_a_filter(self):
        val = lambda *a: self.run_answer(*a)['results'][0]['value']  # noqa: E731
        self.assertEqual(val('--measure', 'awd_amount', '--person', 'Ann Lee'), 400)
        self.assertEqual(val('--measure', 'awd_amount', '--person', 'Ann Lee', '--role', 'co'), 300)
        self.assertEqual(val('--measure', 'exp_total', '--person', 'Bo Diaz', '--role', 'co'), 21)   # spending follows the award's co-PIs
        self.assertIn("whole project's", self.run_answer('--measure', 'awd_amount', '--person', 'Ann Lee')['person']['note'])


if __name__ == '__main__':
    unittest.main()
