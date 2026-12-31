"""Check totals that came from a spreadsheet tool, and write their verification workbook.

For AI systems whose code tool can't open the AI copy but which have a tool that can query it. The tool totals
the rows; this script needs no file, only those totals.

  python verify.py --data '{"measure": "exp_total", "format": "money", "results": [...], "reconcile": [...]}' [--out answers]

--data is JSON, the path of a JSON file, or - to read standard input:
  measure, name, definition, format (money | count | percent | days | number), question, filters (list), period,
  source, copy_made, data_through, contact, queries (list: what was asked of the spreadsheet tool)
  results    [{"fy": 2026, "group": "", "value": 123.45, "second": null, "months": {"1": 10, ...}, "second_months": {...}}]
             value: the total from its own query. months: the same total by Fiscal Month, from a second query.
             A ratio gives the numerator as value and the denominator as second. group: for a breakdown.
             Give one result with no group for each year, too: the groups are checked against it.
  of_total   on a result: the same total without the person's filters, to give a share
  unspecified  {"Research Group FY2026": 1}: amounts the filter could not classify, to report beside the answer
  complete_groups  true when results holds every group (not a top 10)
  reconcile  [{"fy": 2026, "dataset": "Expenditures", "data_amount": 1, "summary_amount": 1, "data_rows": 1, "summary_rows": 1}]
             data_*: all of the dataset's DATA rows for the same months, no other filter. summary_*: GUIDE > Monthly Summary.

Copyright (c) 2026 Smith-Atlas LLC. MIT License.
"""
import argparse
import datetime as dt
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hub  # noqa: E402

FORMATS = {'money': '$#,##0.00', 'count': '#,##0', 'percent': '0.0%', 'days': '#,##0', 'number': '#,##0.00'}


def read(arg):
    s = sys.stdin.read() if arg == '-' else open(arg, encoding='utf-8').read() if not arg.lstrip().startswith('{') else arg
    try:
        d = json.loads(s)
    except ValueError as e:
        raise SystemExit('--data is not valid JSON: %s' % e)
    if not d.get('results'):
        raise SystemExit('Give at least one entry in "results".')
    return d


def number(v, what):
    if v is None or v == '':
        return None
    n = hub.num(v)
    if n is None:
        raise SystemExit('%s should be a number, not %r.' % (what, v))
    return n


def main(argv=None):
    p = argparse.ArgumentParser(description='Check totals from a spreadsheet tool and write their verification workbook.')
    p.add_argument('--data', required=True, help='The totals, as JSON, a JSON file, or - for standard input')
    p.add_argument('--out', default='answers', help='Folder for the workbook')
    a = p.parse_args(argv)
    d = read(a.data)
    kind = d.get('format') or 'number'
    if kind not in FORMATS:
        raise SystemExit('Unknown format %r. Use one of: %s.' % (kind, ', '.join(FORMATS)))
    ratio = any(r.get('second') is not None for r in d['results'])
    part = FORMATS['money'] if ratio and str(d.get('measure', '')).startswith('exp') else FORMATS['count'] if ratio else FORMATS[kind]

    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    head, fill = Font(bold=True, color='FFFFFF', name='Arial'), PatternFill('solid', fgColor='332288')
    wb = Workbook()
    ans = wb.active
    ans.title = 'Answer'
    months, checks, sources = wb.create_sheet('Months'), wb.create_sheet('Checks'), wb.create_sheet('Sources')

    def header(ws, cells):
        ws.append(cells)
        for c in ws[ws.max_row]:
            c.font, c.fill = head, fill

    # Months: what the second query returned. The Answer sheet adds these up again with formulas.
    header(months, ['Result', 'Fiscal Year', 'Fiscal Month', 'Value', 'Denominator'])
    header(checks, ['Check', 'Fiscal Year', 'First figure', 'Second figure', 'Difference', 'Result'])
    status, out = [], []

    def check(name, fy, x, y, fmt):
        if x is None or y is None:
            checks.append([name, fy, x, y, '', 'NOT CHECKED'])
            status.append('NOT CHECKED')
        else:
            r = checks.max_row + 1
            checks.append([name, fy, x, y, '=ROUND(C%d-D%d,2)' % (r, r), '=IF(ABS(E%d)<0.01,"PASS","FAIL")' % r])
            status.append('PASS' if abs(round(x - y, 2)) < 0.01 else 'FAIL')
            checks.cell(r, 5).number_format = fmt
        for c in (3, 4):
            checks.cell(checks.max_row, c).number_format = fmt

    ans.append([d.get('question') or d.get('name') or d.get('measure') or 'Answer'])
    ans['A1'].font = Font(bold=True, size=14, name='Arial')
    ans.append(['%s%s' % (d.get('name') or d.get('measure') or '', ' · ' + d['period'] if d.get('period') else '')])
    ans.append([])
    header(ans, ['Fiscal Year', 'Group', 'Numerator' if ratio else 'Total given', 'Denominator' if ratio else '', 'Answer', 'Added up from Months', 'Check'])
    totals, sums = {}, {}
    for i, r in enumerate(d['results'], 1):
        fy, group = int(number(r.get('fy'), 'fy')), hub.text(r.get('group'))
        v, s = number(r.get('value'), 'value'), number(r.get('second'), 'second')
        if v is None and 'value' not in r:
            raise SystemExit('Result %d has no value.' % i)
        if v is None:                      # nothing to work out, such as a median with no records
            ans.append([fy or 'As of now', group or 'All', 'No data'])
            out.append({'fiscal_year': fy, 'group': group or 'All', 'value': None, 'formatted': hub.fmt(None, kind)})
            continue
        bym, bys = r.get('months') or {}, r.get('second_months') or {}
        for m in sorted(set(bym) | set(bys), key=int):
            months.append([i, fy, int(m), number(bym.get(m), 'months'), number(bys.get(m), 'second_months')])
            for c in (4, 5):
                months.cell(months.max_row, c).number_format = part
        n = ans.max_row + 1
        label, fy = group or 'All', fy or 'As of now'
        final = (v / s if s else None) if ratio else v
        ans.append([fy, label, v, s if ratio else '', '=IF(D%d=0,"",C%d/D%d)' % (n, n, n) if ratio else '=C%d' % n,
                    '=SUMIFS(Months!$D:$D,Months!$A:$A,%d)' % i if bym else '', '=IF(ABS(C%d-F%d)<0.01,"PASS","FAIL")' % (n, n) if bym else 'NOT CHECKED'])
        for c, f in ((3, part), (4, part), (5, FORMATS[kind]), (6, part)):
            ans.cell(n, c).number_format = f
        if not group or bym:
            check('Months add up to the total: %s' % label, fy, sum(number(x, 'months') or 0 for x in bym.values()) if bym else None, v, part)
        if ratio and bys:
            check('Months add up to the denominator: %s' % label, fy, sum(number(x, 'second_months') or 0 for x in bys.values()), s, part)
        if group:
            sums[fy] = sums.get(fy, 0) + v
        else:
            totals[fy] = v
        out.append({'fiscal_year': fy, 'group': label, 'value': final, 'formatted': hub.fmt(final, kind)})
        if r.get('of_total') is not None:
            tot = number(r['of_total'], 'of_total')
            ans.append([fy, label + ', share of the total', v, tot, '=IF(D%d=0,"",C%d/D%d)' % ((n + 1,) * 3), '', ''])
            for c, f in ((3, part), (4, part), (5, '0.0%')):
                ans.cell(n + 1, c).number_format = f
            out[-1]['share'] = hub.fmt(v / tot if tot else None, 'percent')
    if d.get('complete_groups'):
        for fy in sums:
            check('Groups add up to the total', fy, sums[fy], totals.get(fy), part)
    rec = d.get('reconcile') or []
    for r in rec:
        ds, fy = hub.text(r.get('dataset')), r.get('fy') or 'As of now'
        if ds not in hub.MAIN:
            check('%s: rows read against the rows the Data Hub wrote' % ds, fy, number(r.get('data_rows'), 'data_rows'), number(r.get('summary_rows'), 'summary_rows'), FORMATS['count'])
            continue
        check('%s: DATA amount against the Data Hub\'s Monthly Summary' % ds, fy, number(r.get('data_amount'), 'data_amount'), number(r.get('summary_amount'), 'summary_amount'), FORMATS['money'])
        check('%s: DATA rows against the Data Hub\'s Monthly Summary' % ds, fy, number(r.get('data_rows'), 'data_rows'), number(r.get('summary_rows'), 'summary_rows'), FORMATS['count'])
    years = {x['fiscal_year'] for x in out}
    for fy in sorted(years - {r.get('fy') or 'As of now' for r in rec}, key=str):
        check('DATA against the Data Hub\'s Monthly Summary', fy, None, None, FORMATS['money'])
    overall = 'FAIL' if 'FAIL' in status else 'NOT FULLY CHECKED' if 'NOT CHECKED' in status else 'PASS'
    last = checks.max_row
    checks.append([])
    checks.append(['All checks', '=IF(COUNTIF(F2:F%d,"FAIL")>0,"FAIL",IF(COUNTIF(F2:F%d,"NOT CHECKED")>0,"NOT FULLY CHECKED","PASS"))' % (last, last)])
    checks.append(['What this shows', 'The first figure in each pair comes from the AI copy\'s DATA tab. The Monthly Summary is worked out inside the Data Hub itself, so matching figures show every row was read.'])
    ans.append([])
    ans.append(['All checks', '=Checks!B%d' % (last + 2)])

    header(sources, ['Item', 'Value'])
    for k, label in (('source', 'File'), ('copy_made', 'AI copy made'), ('data_through', 'Data through'), ('measure', 'Measure'), ('definition', 'Definition'), ('period', 'Period'), ('contact', 'Contact')):
        if d.get(k):
            sources.append([label, hub.text(d[k])])
    sources.append(['Filters', '; '.join(map(str, d.get('filters') or [])) or 'None beyond the measure\'s own'])
    for k, v in (d.get('unspecified') or {}).items():
        sources.append(['Not classified: ' + str(k), number(v, 'unspecified')])
        sources.cell(sources.max_row, 2).number_format = part
    for q in d.get('queries') or []:
        sources.append(['Asked of the spreadsheet tool', str(q)])
    sources.append(['How this was worked out', 'A spreadsheet tool totaled the rows of the AI copy. This workbook holds its totals and checks them; it does not list the individual rows.'])
    for ws in wb:
        for row in ws.iter_rows():
            for c in row:
                # Text from the tool is never read as a formula.
                if isinstance(c.value, str) and c.value.startswith('=') and not re.match(r'^=(IF|SUMIFS|ROUND)\(|^=C\d+$|^=Checks!B\d+$', c.value):
                    c.data_type = 's'
        for col, w in zip('ABCDEFG', {'Answer': (13, 34, 20, 20, 20, 22, 14), 'Checks': (62, 13, 20, 20, 14, 18, 8), 'Sources': (30, 100, 8, 8, 8, 8, 8)}.get(ws.title, (10, 12, 13, 20, 20, 8, 8))):
            ws.column_dimensions[col].width = w
    os.makedirs(a.out, exist_ok=True)
    path = os.path.join(a.out, '%s-%s.xlsx' % (re.sub(r'[^A-Za-z0-9_]+', '-', str(d.get('measure') or 'answer')), dt.datetime.now().strftime('%Y%m%d-%H%M%S')))
    wb.save(path)
    print(json.dumps({'results': out, 'checks': overall, 'unspecified': d.get('unspecified') or {}, 'data_through': d.get('data_through', ''), 'copy_made': d.get('copy_made', ''), 'failed_or_missing': [[c.value for c in row][:2] for row, s in zip(checks.iter_rows(min_row=2, max_row=last), status) if s != 'PASS'],
                      'workbook': path, 'contact': d.get('contact', '')}, indent=1))


if __name__ == '__main__':
    main()
