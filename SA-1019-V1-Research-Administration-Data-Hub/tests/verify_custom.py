#!/usr/bin/env python3
"""Verify a dataset added on the Data Dictionary end to end (made-up Receivables export).

  node tools/plan_workbook.js <folder> plan.json --custom --platform excel
  python3 tests/verify_custom.py plan.json <folder>

Recalculates the workbook in LibreOffice and compares the Receivables blocks with plain-Python totals
worked out straight from Receivables.csv and InfoEd_Awards.csv / Org_Map.csv.
"""
import csv
import os
import sys
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import verify_workbook as V  # noqa: E402
from openpyxl import load_workbook  # noqa: E402


def main():
    plan_path, folder = sys.argv[1], sys.argv[2]
    import json
    plan = json.load(open(plan_path))
    out = '/tmp/verify_custom.xlsx'
    V.write_xlsx(plan, out)
    res = V.recalc(out, 900)
    print({k: res.get(k) for k in ('status', 'total_formulas', 'total_errors')})
    wb = load_workbook(out, data_only=True)
    ws = wb['DASH_Custom']
    rows = [list(r) for r in ws.iter_rows(values_only=True)]
    blocks = {}
    for i, r in enumerate(rows):
        if r and isinstance(r[0], str) and r[0].startswith('[block] '):
            h = rows[i + 1]
            body = []
            for rr in rows[i + 2:]:
                if not rr or all(x in (None, '') for x in rr):
                    break
                body.append(rr)
            blocks[r[0][8:]] = (h, body)

    # Truth: awards → department → college, as the Data Hub works it out (latest increment's department).
    aw = list(csv.reader(open(os.path.join(folder, 'InfoEd_Awards.csv'))))
    ah = aw[0]
    org = list(csv.reader(open(os.path.join(folder, 'Org_Map.csv'))))
    oh = org[0]
    dept_college = {r[oh.index('Department Code')]: r[oh.index('College Code')] for r in org[1:]}
    latest = {}
    for r in aw[1:]:
        key = r[0].split('-')[0].split('.')[0]
        d = V.pdate(r[ah.index('Awarded Increment Award Date')])
        dep = r[ah.index('Associated Department - Proposal Primary')].split(' ')[0]
        if key not in latest or (d and latest[key][0] and d >= latest[key][0]):
            latest[key] = (d, dep)
    rec = list(csv.reader(open(os.path.join(folder, 'Receivables.csv'))))
    by_year = defaultdict(float)
    count_year = defaultdict(int)
    by_dept = defaultdict(float)
    cur = plan['currentFy']
    for r in rec[1:]:
        d = V.pdate(r[2])
        y = V.fy(d)
        by_year[y] += float(r[3])
        count_year[y] += 1
        key = r[1].split('-')[0]
        if y == cur and key in latest:
            by_dept[latest[key][1]] += float(r[3])
    bad = 0
    h, body = blocks['x_receivables_y']
    years = [int(x) for x in h[2:] if isinstance(x, (int, float))]
    for rr in body:
        for j, y in enumerate(years):
            got = rr[2 + j] or 0
            want = by_year[y] if rr[1] == 'x_receivables_amount' else count_year[y]
            if abs(got - want) > 0.01:
                bad += 1
                print('MISMATCH', rr[1], y, got, want)
    h, body = blocks['x_receivables_dept:top']
    got = {r[1]: r[2 + len(years) - 1] for r in body if r[1]}
    top = sorted(by_dept.items(), key=lambda kv: -kv[1])[:10]
    for k, v in top:
        if abs((got.get(k) or 0) - v) > 0.01:
            bad += 1
            print('MISMATCH dept', k, got.get(k), v)
    print('years', years, 'compared', len(body) and 'ok', 'mismatches', bad)
    sys.exit(1 if bad or res.get('total_errors') else 0)


if __name__ == '__main__':
    main()
