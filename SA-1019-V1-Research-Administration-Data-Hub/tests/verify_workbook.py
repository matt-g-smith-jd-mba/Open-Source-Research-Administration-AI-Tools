#!/usr/bin/env python3
"""
Verify the engine's formulas end to end, independently of the engine.

1. Write the planned workbook (tools/plan_workbook.js output) as .xlsx with openpyxl.
2. Recalculate it in LibreOffice.
3. Work out the same numbers straight from the CSV exports in plain Python, and compare.

LibreOffice 24.2 has no FILTER or SORT, so for this test only, MEDIAN(FILTER(...)) becomes the equivalent
array formula MEDIAN(IF(...)), and ranked lists become LARGE(IF(...)). Google Sheets and Excel use FILTER.

Usage: python3 tests/verify_workbook.py <plan.json> <csv folder> [--keep out.xlsx]
"""
import csv
import datetime as dt
import json
import os
import re
import statistics
import subprocess
import sys
from collections import defaultdict

from openpyxl import Workbook, load_workbook
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.worksheet.formula import ArrayFormula

RECALC = '/mnt/skills/public/xlsx/scripts/recalc.py'
TODAY = dt.date(2026, 12, 24)
START = 7
TOL = 1e-6


def fy(d):
    return d.year + (1 if d.month >= START else 0)


def fm(d):
    return (d.month - START) % 12 + 1


def pdate(s):
    s = (s or '').strip()
    if not s:
        return None
    for f in ('%m/%d/%Y', '%b-%y', '%Y-%m-%d'):
        try:
            return dt.datetime.strptime(s, f).date()
        except ValueError:
            pass
    return None


def bound(formula, n):
    """Whole-column refs → bounded refs (array formulas over a million rows are too slow in LibreOffice)."""
    return re.sub(r"((?:'[^']+'|[A-Za-z_]+)!)\$([A-Z]+):\$([A-Z]+)", lambda m: f"{m.group(1)}${m.group(2)}$1:${m.group(3)}${n}", formula)


def lo_rewrite(v, nmax):
    m = re.match(r'^=IFERROR\(MEDIAN\(FILTER\(([^,]+),(.*)\)\),""\)$', v)
    if m:
        return ArrayFormula('A1', bound(f'=IFERROR(MEDIAN(IF({m.group(2)},{m.group(1)})),"")', nmax)), True
    m = re.match(r'^=IFERROR\(INDEX\(SORT\(FILTER\(([^,]+),(.*?)\),FILTER\(([^,]+),(.*?)\),(TRUE|FALSE)\),(\d+)\),""\)$', v)
    if m:
        keys, cond, vals, k = m.group(1), m.group(2), m.group(3), m.group(6)
        tb = f'({vals}+ROW({vals})/1E9)'
        pick = 'SMALL' if m.group(5) == 'TRUE' else 'LARGE'
        f = f'=IFERROR(INDEX({keys},MATCH({pick}(IF(ISNUMBER({vals})*({cond}),{tb}),{k}),IF(ISNUMBER({vals})*({cond}),{tb}),0)),"")'
        return ArrayFormula('A1', bound(f, nmax)), True
    return v, False


def write_xlsx(plan, path):
    wb = Workbook()
    wb.remove(wb.active)
    nmax = max(len(s['rows']) for s in plan['sheets']) + 5
    arrays = 0
    for s in plan['sheets']:
        ws = wb.create_sheet(s['name'])
        for r, row in enumerate(s['rows'], start=1):
            for c, v in enumerate(row, start=1):
                if v is None or v == '':
                    continue
                if isinstance(v, dict) and 'd' in v:
                    v = dt.datetime.fromisoformat(v['d'])
                elif isinstance(v, str) and v.startswith('='):
                    v = re.sub(r'(?<![\w.])(MINIFS|MAXIFS)\(', r'_xlfn.\1(', v)  # .xlsx stores newer functions with a prefix
                    v, is_arr = lo_rewrite(v, nmax)
                    if is_arr:
                        v.ref = ws.cell(row=r, column=c).coordinate
                        arrays += 1
                if isinstance(v, str):
                    v = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', '', v)  # .xlsx cannot hold control characters
                ws.cell(row=r, column=c, value=v)
    for name, ref in plan['names'].items():
        wb.defined_names[name] = DefinedName(name, attr_text=ref)
    wb.save(path)
    return arrays


def recalc(path, timeout):
    out = subprocess.run([sys.executable, RECALC, path, str(timeout)], capture_output=True, text=True)
    try:
        return json.loads(out.stdout)
    except Exception:
        return {'error': out.stdout + out.stderr}


# ---------------------------------------------------------------- truth from the CSVs
def truth(folder):
    rd = lambda n: list(csv.DictReader(open(os.path.join(folder, n), encoding='utf-8-sig')))
    org = {r['Department Code']: r['College Code'] for r in rd('Org_Map.csv')}
    cs_funds = {r['Fund Code'] for r in rd('Fund_List.csv') if 'cost share' in r['Fund Description'].lower()}
    research = {'Research-Basic', 'Research-Applied', 'Research-Development'}

    def college_of(dept_text):
        return org.get(dept_text.split(' ')[0], 'NOT FOUND')

    aw = []
    for r in rd('InfoEd_Awards.csv'):
        d = pdate(r['Awarded Increment Award Date'])
        aw.append(dict(pid=r['Institution Number'], d=d, s=pdate(r['Award Increment Start Date']), e=pdate(r['Award Increment End Date']),
                       amt=float(r['Award Increment Total Sponsor Costs']), typ=r['Award Increment Award Type'], sp=r['Sponsor/Scheme Name'],
                       fs=r['Funding Source'], pt=r['Program Type'], col=college_of(r['Associated Department - Proposal Primary']),
                       pi=r['PI Full Name']))
    for a in aw:
        a['rg'] = 'Research' if a['pt'] in research else (a['pt'] or 'Unspecified')
    subs = []
    for r in rd('InfoEd_Submissions.csv'):
        d = pdate(r['Requested Increment Processed Date'])
        if fy(d) < 2021:
            continue
        subs.append(dict(pid=r['Institution Number'], d=d, typ=r['Submission Type'], amt=float(r['Requested Increment Total Sponsor Costs']), col=college_of(r['Associated Department - Proposal Primary']),
                         sp=r['Sponsor/Scheme Name'], fs=r['Funding Source'], rg='Research' if r['Program Type'] in research else (r['Program Type'] or 'Unspecified')))
    projects = {}
    for r in rd('Oracle_Projects.csv'):
        projects[r['Project Number']] = dict(pid=r['Proposal Number'], status=r['Project Status'], cs=r['Fund Code'] in cs_funds)
    # Status History, read independently: what each proposal's statuses say, and how long each finished workflow took.
    rule = {r['System status']: r['Outcome'] for r in rd('Statuses.csv') if not r['System sub-status']}
    hist = defaultdict(list)
    for r in rd('Status_History.csv'):
        hist[r['Proposal ID']].append(r)
    for s in subs:
        said = [rule[h['Status']] for h in sorted(hist[s['pid']], key=lambda h: int(h['Sequence'])) if rule[h['Status']] != 'Undecided']
        s['out'] = said[-1] if said else 'Undecided'
    timed = []
    for pid, hs in hist.items():
        acts = defaultdict(list)
        for h in sorted(hs, key=lambda h: int(h['Sequence'])):
            acts[h['Action Number']].append((h['Status'], h['Sub-status'], dt.date.fromisoformat(h['Status Date'][:10])))
        for seq in acts.values():
            for name, inside, last in (('new', {'Award in Review', 'Award Setup'}, 'Awarded'), ('mod', {'Modification in Review', 'Modification Hold - Sponsor', 'Modification Setup'}, 'Awarded'),
                                       ('close', {'Closeout in Progress'}, 'Closed'), ('prop', {'Ready to Submit'}, 'Submitted to Sponsor')):
                run = [x for x in seq if x[0] in inside]
                ends = [x for x in seq if x[0] == last]
                if not run or not ends or ends[0][2] < run[0][2]:
                    continue
                pts = run + [ends[0]]
                hold = sum((pts[i + 1][2] - pts[i][2]).days for i in range(len(run)) if pts[i][0] == 'Modification Hold - Sponsor' or pts[i][1].startswith('Waiting on'))
                timed.append(dict(d=ends[0][2], total=(ends[0][2] - run[0][2]).days, hold=hold))
    # Award summary
    by = defaultdict(list)
    for a in aw:
        by[a['pid']].append(a)
    summ = {}
    for pid, incs in by.items():
        latest = max(enumerate(incs), key=lambda t: (t[1]['d'], t[0]))[1]
        summ[pid] = dict(budget=sum(i['amt'] for i in incs), first=min(i['s'] for i in incs), last=max(i['e'] for i in incs),
                         col=latest['col'], sp=latest['sp'], fs=latest['fs'], rg=latest['rg'], spent=0.0, csspent=0.0)
    exp = []
    for r in rd('Oracle_Expenditures.csv'):
        d = pdate(r['Period'])
        p = projects.get(r['Project Number'])
        pid = p['pid'] if p else None
        s = summ.get(pid)
        col = s['col'] if s else org.get(r['Expenditure Org Code'], 'NOT FOUND')
        e = dict(d=d, amt=float(r['Amount']), cs=bool(p and p['cs']), ind=r['Expenditure Category'] == 'Facilities and Administration',
                 col=col, pid=pid, sp=s['sp'] if s else '', fs=s['fs'] if s else '', rg=s['rg'] if s else 'Unspecified')
        exp.append(e)
    for r in rd('Cost_Share.csv'):
        p = projects.get(r['Project Number'])
        s = summ.get(p['pid'] if p else None)
        exp.append(dict(d=pdate(r['Period']), amt=float(r['Amount']), cs=True, ind=False, col=s['col'] if s else org.get(r['Expenditure Org Code'], 'NOT FOUND'),
                        pid=p['pid'] if p else None, sp=s['sp'] if s else '', fs=s['fs'] if s else '', rg=s['rg'] if s else 'Unspecified'))
    # Budgets and spending count every period: award history from before the first fiscal year is loaded too.
    for e in exp:
        if e['pid'] in summ:
            if e['cs']:
                summ[e['pid']]['csspent'] += e['amt']
            else:
                summ[e['pid']]['spent'] += e['amt']
    for pid, s in summ.items():
        ps = [p for p in projects.values() if p['pid'] == pid and not p['cs'] and p['status'] != 'Cancelled']
        s['nproj'] = len(ps)
        s['status'] = 'No projects' if not ps else ('Closed' if all(p['status'] == 'Closed' for p in ps) else 'Open')
        s['endfy'] = fy(s['last'])
        s['active'] = s['last'] >= TODAY
        s['pspent'] = s['spent'] / s['budget'] if s['budget'] > 0 else None
        s['ptime'] = max(0, min(1, (TODAY - s['first']).days / (s['last'] - s['first']).days)) if s['last'] > s['first'] else None
        s['pace'] = ''
        if s['active'] and s['pspent'] is not None and s['ptime'] is not None:
            s['pace'] = 'Behind' if s['pspent'] * 100 < s['ptime'] * 100 - 15 else ('Ahead' if s['pspent'] * 100 > s['ptime'] * 100 + 15 else 'On pace')
        s['unspent'] = (s['budget'] - s['spent'] if s['budget'] - s['spent'] >= 100 else 0) if s['status'] == 'Closed' else None
        s['over'] = (s['spent'] - s['budget'] if s['spent'] - s['budget'] >= 100 else 0) if s['status'] == 'Closed' else None
    return dict(aw=aw, subs=subs, exp=exp, summ=summ, timed=timed)


def expected(T, state, years):
    st = dict(college=None, from_=1, to=12, sponsor=None, fundingSource=None, type=None)
    st.update(state)

    def keep(x, y, monthly=True):
        if x.get('fyv') != y:
            return False
        if monthly and not (st['from_'] <= x['fmv'] <= st['to']):
            return False
        if st['college'] and x.get('col') != st['college']:
            return False
        if st['sponsor'] and x.get('sp') != st['sponsor']:
            return False
        if st['fundingSource'] and x.get('fs') != st['fundingSource']:
            return False
        if st['type'] and x.get('rg') != st['type']:
            return False
        return True

    for lst in (T['aw'], T['subs'], T['exp']):
        for x in lst:
            x['fyv'], x['fmv'] = fy(x['d']), fm(x['d'])
    awarded = {a['pid'] for a in T['aw']}
    first_award = {}
    for a in T['aw']:
        first_award[a['pid']] = min(first_award.get(a['pid'], a['d']), a['d'])
    out = {}
    for y in years:
        A = [a for a in T['aw'] if keep(a, y)]
        S = [s for s in T['subs'] if keep(s, y)]
        X = [e for e in T['exp'] if keep(e, y)]
        direct = sum(e['amt'] for e in X if not e['cs'] and not e['ind'])
        ind = sum(e['amt'] for e in X if not e['cs'] and e['ind'])
        nonnce = [a for a in A if a['typ'] not in ('No Cost Extension', 'Correction')]
        sa = [s for s in S if s['pid'] in awarded]
        won, lost = [s for s in S if s['out'] == 'Won'], [s for s in S if s['out'] == 'Not won']
        W = [w for w in T['timed'] if fy(w['d']) == y and st['from_'] <= fm(w['d']) <= st['to']]
        days = [(first_award[s['pid']] - s['d']).days for s in sa if s['typ'] != 'Supplement']
        out[y] = {
            'exp_total': direct + ind, 'exp_direct': direct, 'exp_indirect': ind, 'exp_costshare': sum(e['amt'] for e in X if e['cs']),
            'exp_rate': ind / direct if direct else '',
            'awd_amount': sum(a['amt'] for a in A), 'awd_count': len(nonnce), 'awd_new': len([a for a in A if a['typ'] == 'Initial']),
            'awd_median': statistics.median([a['amt'] for a in nonnce]) if nonnce else '',
            'sub_count': len(S), 'sub_amount': sum(s['amt'] for s in S), 'sub_awarded': len(won), 'sub_decided': len(won) + len(lost), 'sub_undecided': len([s for s in S if s['out'] == 'Undecided']),
            'sub_success': len(won) / len(won + lost) if won + lost else '',
            'sl_count': len(W), 'sl_days': statistics.median([w['total'] for w in W]) if W else '', 'sl_team': statistics.median([w['total'] - w['hold'] for w in W]) if W else '',
            'sl_hold': statistics.median([w['hold'] for w in W]) if W else '',
            'sub_days': statistics.median(days) if days else '',
        }
    return out


def close(a, b):
    if b == '' or b is None:
        return a in ('', None)
    if a in ('', None):
        return False
    return abs(float(a) - float(b)) <= max(TOL, 1e-9 * abs(float(b)))


def main():
    plan_path, folder = sys.argv[1], sys.argv[2]
    keep = sys.argv[sys.argv.index('--keep') + 1] if '--keep' in sys.argv else '/tmp/radh/verify.xlsx'
    plan = json.load(open(plan_path))
    arrays = write_xlsx(plan, keep)
    res = recalc(keep, 900)
    print('recalc:', {k: res.get(k) for k in ('status', 'total_formulas', 'total_errors', 'error')}, 'array rewrites:', arrays)
    if res.get('error_summary'):
        print(json.dumps(res['error_summary'], indent=1)[:2000])
    wb = load_workbook(keep, data_only=True, read_only=True)
    T = truth(folder)
    problems = 0
    cur = plan['currentFy']
    years = list(range(cur - 4, cur + 1))

    def block(sheet, bid):
        ws = wb['DASH_' + sheet]
        rows = list(ws.iter_rows(values_only=True))
        start = next(i for i, r in enumerate(rows) if r[0] == '[block] ' + bid)
        out = []
        for r in rows[start + 2:]:
            if r[0] is None or (isinstance(r[0], str) and r[0].startswith('[block]')):
                break
            out.append(r)
        return out

    for sheet, state in (('Test', {}), ('TestFiltered', dict(college='EN', from_=1, to=6)),
                         ('TestFocus', dict(sponsor='National Science Foundation', fundingSource='Federal', type='Research'))):
        E = expected(T, state, years)
        n = 0
        for bid in ('exp_years', 'awd_years', 'sub_years', 'sl_years'):
            if (sheet == 'TestFocus' and bid == 'sub_years') or (sheet != 'Test' and bid == 'sl_years'):
                continue
            for r in block(sheet, bid):
                mid = r[1]
                for i, y in enumerate(years):
                    got, want = r[2 + i], E[y][mid]
                    n += 1
                    if not close(got, want):
                        problems += 1
                        if problems < 25:
                            print(f'  MISMATCH {sheet} {mid} FY{y}: sheet={got!r} truth={want!r}')
        print(f'{sheet}: {n} year values compared')

    # Categories, months and top sponsors (Test sheet, no filters).
    E0 = {}
    for a in T['aw']:
        E0[(a['col'], a['fyv'])] = E0.get((a['col'], a['fyv']), 0) + a['amt']
    for r in block('Test', 'awd_college'):
        for i, y in enumerate(years):
            if not close(r[2 + i], E0.get((r[0], y), 0)):
                problems += 1
                print('  MISMATCH college', r[0], y, r[2 + i], E0.get((r[0], y), 0))
    M0 = defaultdict(float)
    for a in T['aw']:
        M0[(a['fmv'], a['fyv'])] += a['amt']
    for r in block('Test', 'awd_months'):
        for i, y in enumerate(years):
            if not close(r[2 + i], M0.get((r[0], y), 0)):
                problems += 1
                print('  MISMATCH month', r[0], y, r[2 + i], M0.get((r[0], y), 0))
    sp_cur = defaultdict(float)
    for a in T['aw']:
        if a['fyv'] == cur:
            sp_cur[a['sp']] += a['amt']
    want_top = [s for s, v in sorted(sp_cur.items(), key=lambda t: -t[1]) if v != 0][:10]
    got_top = [r[1] for r in block('Test', 'top_sponsors:top') if r[1]]
    if got_top != want_top:
        problems += 1
        print('  MISMATCH top sponsors', got_top, want_top)
    else:
        print('top sponsors: match', len(got_top))

    # Award Summary row by row.
    ws = wb['Award Summary']
    rows = list(ws.iter_rows(values_only=True))
    hdr = rows[0]
    c = {h: i for i, h in enumerate(hdr)}
    n = 0
    for r in rows[1:]:
        if r[0] is None:
            continue
        s = T['summ'].get(str(r[0]))
        if not s:
            problems += 1
            print('  award not in truth', r[0])
            continue
        for col, want in (('Budget', s['budget']), ('Spent', s['spent']), ('Cost Share Spent', s['csspent']), ('Projects', s['nproj']),
                          ('College Code', s['col']), ('Sponsor', s['sp']), ('Financial Status', s['status']), ('Ended FY', s['endfy']),
                          ('Active', 'Yes' if s['active'] else 'No'), ('Pace', s['pace']), ('Unspent', '' if s['unspent'] is None else s['unspent']),
                          ('Overspent', '' if s['over'] is None else s['over'])):
            got = r[c[col]]
            n += 1
            ok = (str(got or '') == str(want)) if isinstance(want, str) else close(got, want)
            if not ok:
                problems += 1
                if problems < 40:
                    print(f'  MISMATCH award {r[0]} {col}: sheet={got!r} truth={want!r}')
    print(f'Award Summary: {n} values compared over {len(rows) - 1} awards')

    # Health singles and unspent by ended FY.
    hs = {r[1]: r[2] for r in block('Test', 'health')}
    want_active = sum(1 for s in T['summ'].values() if s['active'])
    want_behind = sum(1 for s in T['summ'].values() if s['pace'] == 'Behind')
    for k, w in (('hl_active', want_active), ('hl_behind', want_behind)):
        if not close(hs.get(k), w):
            problems += 1
            print('  MISMATCH', k, hs.get(k), w)
    for r in block('Test', 'unspent_years'):
        for i, y in enumerate(years):
            closed = [s for s in T['summ'].values() if s['status'] == 'Closed' and s['endfy'] == y]
            want = {'hl_unspent': sum(s['unspent'] for s in closed), 'hl_unspent_n': len([s for s in closed if s['unspent'] > 0]),
                    'hl_budget_closed': sum(s['budget'] for s in closed), 'hl_overspent_n': len([s for s in closed if s['over'] > 0])}
            want['hl_unspent_pct'] = want['hl_unspent'] / want['hl_budget_closed'] if want['hl_budget_closed'] else ''
            if not close(r[2 + i], want[r[1]]):
                problems += 1
                print('  MISMATCH', r[1], y, r[2 + i], want[r[1]])
    # Ranked underspent list (values; ties may order differently).
    closed_prev = sorted([s['unspent'] for s in T['summ'].values() if s['status'] == 'Closed' and s['endfy'] == cur - 1 and s['unspent'] > 0], reverse=True)[:5]
    got = [r[3] for r in block('Test', 'underspent') if r[1]]
    if [round(x, 2) for x in got] != [round(x, 2) for x in closed_prev]:
        problems += 1
        print('  MISMATCH underspent list', got, closed_prev)
    else:
        print('underspent list: match', len(got))

    # Checks: every check should PASS (or INFO) on clean sample data.
    for r in list(wb['Checks'].iter_rows(values_only=True))[1:]:
        if r[4] not in ('PASS', 'INFO'):
            problems += 1
            print('  CHECK', r[0], r[2], r[4])
    print('PROBLEMS:', problems)
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
