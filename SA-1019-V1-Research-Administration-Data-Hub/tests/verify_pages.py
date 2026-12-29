#!/usr/bin/env python3
"""
Verify every dashboard page's formula blocks in LibreOffice against plain Python (build step 4).

Usage: node tools/plan_workbook.js <csv folder> <plan.json> --pages
       python3 tests/verify_pages.py <plan.json> <csv folder>
"""
import os
import statistics
import sys
from collections import defaultdict

from openpyxl import load_workbook

sys.path.insert(0, os.path.dirname(__file__))
from verify_workbook import TODAY, close, expected, recalc, truth, write_xlsx  # noqa: E402

ERR = ('#N/A', '#REF!', '#VALUE!', '#NAME?', '#DIV/0!', '#ERROR!', '#NUM!', 'Err:')


def main():
    plan_path, folder = sys.argv[1], sys.argv[2]
    out = '/tmp/radh/pages.xlsx'
    import json
    plan = json.load(open(plan_path))
    write_xlsx(plan, out)
    res = recalc(out, 1500)
    print('recalc:', {k: res.get(k) for k in ('status', 'total_formulas', 'total_errors', 'error')})
    wb = load_workbook(out, data_only=True, read_only=True)
    T = truth(folder)
    cur = plan['currentFy']
    years = list(range(cur - 4, cur + 1))
    problems = 0

    def rows_of(sheet):
        return list(wb['DASH_' + sheet].iter_rows(values_only=True))

    def block(sheet, bid):
        rows = rows_of(sheet)
        start = next(i for i, r in enumerate(rows) if r[0] == '[block] ' + bid)
        out = []
        for r in rows[start + 2:]:
            if r[0] is None or (isinstance(r[0], str) and r[0].startswith('[block]')):
                break
            out.append(r)
        return out

    # 1. No formula errors anywhere on any page.
    for s in plan['sheets']:
        if not s['name'].startswith('DASH_'):
            continue
        n = 0
        for r in wb[s['name']].iter_rows(values_only=True):
            for v in r:
                if isinstance(v, str) and v.startswith(ERR):
                    n += 1
        if n:
            problems += 1
            print(f'  {s["name"]}: {n} error cells')
    print('pages:', ', '.join(s['name'] for s in plan['sheets'] if s['name'].startswith('DASH_')))

    for lst in (T['aw'], T['subs'], T['exp']):
        for x in lst:
            x['fyv'], x['fmv'] = x['d'].year + (1 if x['d'].month >= 7 else 0), (x['d'].month - 7) % 12 + 1
    # 2. Award size brackets (counts, no NCE).
    edges = [0, 25000, 100000, 250000, 500000, 1000000]
    for k, r in enumerate(block('Awards', 'sizes')):
        lo = edges[k]
        hi = edges[k + 1] if k + 1 < len(edges) else float('inf')
        for i, y in enumerate(years):
            want = sum(1 for a in T['aw'] if a['fyv'] == y and a['typ'] != 'No Cost Extension' and lo <= a['amt'] < hi)
            if not close(r[2 + i], want):
                problems += 1
                print('  MISMATCH bracket', r[0], y, r[2 + i], want)
    print('size brackets checked')
    # 3. Direct view: the cost-group filter turns exp_total into direct costs.
    E = expected(T, {}, years)
    for r in block('ExpDirect', 'tiles'):
        if r[1] == 'exp_total':
            for i, y in enumerate(years):
                if not close(r[2 + i], E[y]['exp_direct']):
                    problems += 1
                    print('  MISMATCH direct view', y, r[2 + i], E[y]['exp_direct'])
        if r[1] == 'exp_indirect':
            for i, y in enumerate(years):
                if not close(r[2 + i], 0):
                    problems += 1
                    print('  MISMATCH direct view indirect should be 0', y, r[2 + i])
    print('direct view checked')
    # 4. Health: ending soon counts and the ending-soon list order.
    S = T['summ']
    act = [s for s in S.values() if s['active']]
    now = {r[1]: r[2] for r in block('Health', 'now')}
    for d in (30, 60, 90):
        want = sum(1 for s in act if (s['last'] - TODAY).days <= d)
        if not close(now.get('hl_end%d' % d), want):
            problems += 1
            print('  MISMATCH ending', d, now.get('hl_end%d' % d), want)
    want_days = sorted((s['last'] - TODAY).days for s in act if (s['last'] - TODAY).days <= 90)[:40]
    got = [r for r in block('Health', 'ending') if r[1] not in (None, '')]
    rows = rows_of('Health')
    h = rows[next(i for i, r in enumerate(rows) if r[0] == '[block] ending') + 1]
    got_days = [r[list(h).index('Days Left')] for r in got]
    if [int(x) for x in got_days] != want_days:
        problems += 1
        print('  MISMATCH ending list days', got_days[:10], want_days[:10])
    print('ending soon checked:', len(got), 'rows')
    pace = [r for r in block('Health', 'pace') if r[1] not in (None, '')]
    if len(pace) != min(400, len(act)):
        problems += 1
        print('  MISMATCH pace rows', len(pace), min(400, len(act)))
    print('pace scatter rows:', len(pace))
    # 5. Unspent by college adds up to the unspent total each year.
    tot = {r[1]: r for r in block('Health', 'unspent')}['hl_unspent']
    col = block('Health', 'under_college')
    for i, y in enumerate(years):
        s = sum((r[2 + i] or 0) for r in col)
        if not close(s, tot[2 + i]):
            problems += 1
            print('  MISMATCH unspent by college sum', y, s, tot[2 + i])
    print('unspent breakdown checked')
    # 6. Timeline: active awards soonest ending first.
    tl = [r for r in block('Timeline', 'active') if r[1] not in (None, '')]
    if len(tl) != min(150, len(act)):
        problems += 1
        print('  MISMATCH timeline rows', len(tl), min(150, len(act)))
    print('timeline rows:', len(tl))
    # 7. Overview tiles match the earlier verified measures.
    for r in block('Overview', 'tiles'):
        if r[1] in E[years[0]]:
            for i, y in enumerate(years):
                if not close(r[2 + i], E[y][r[1]]):
                    problems += 1
                    print('  MISMATCH overview', r[1], y, r[2 + i], E[y][r[1]])
    print('PROBLEMS:', problems)
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
