"""Answer a question from the Data Hub AI copy and build its verification workbook.

  python answer.py [COPY] --measure exp_total [--fy 2027] [--period ytd] [--years 3]
                        [--by college] [--top 10] [--share] [--where "Sponsor=National Science Foundation"] ...
                        [--person "Jordan Rivera" [--role lead|co]] [--records 25] [--chart] [--workbook] [--out answers]

--measure is a measure ID, or a question of your own on any tab: count:Projects, sum:Award Summary:Unspent, median:Finished Times:Days.

COPY is the AI copy (.xlsx, or a folder with DATA.csv and GUIDE.csv). Leave it out to use the newest copy here. Prints a JSON summary with every number;
with --workbook, also writes a workbook whose Answer sheet works each number out with live SUMIFS / COUNTIFS formulas over the rows
used, beside the value given and a PASS / FAIL check, plus the rows, a reconciliation with the Monthly Summary
and the sources.

Copyright (c) 2026 Smith-Atlas LLC. MIT License.
"""
import argparse
import datetime as dt
import glob
import json
import os
import re
import shutil
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hub  # noqa: E402

INDIGO, TEAL = '332288', '44AA99'


def col_letter(i):
    s = ''
    i += 1
    while i:
        i, r = divmod(i - 1, 26)
        s = chr(65 + r) + s
    return s


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('copy', nargs='?', help='The AI copy: a file or folder. Leave it out and the newest copy among the files here is used')
    p.add_argument('--measure', help='Measure ID from GUIDE › Measures (see list_measures.py)')
    p.add_argument('--fy', type=int, help='Fiscal year (default: the latest with data)')
    p.add_argument('--period', default='ytd', help='ytd (default), full, q1–q4, latest, m1–m12')
    p.add_argument('--years', type=int, default=1, help='How many fiscal years, ending with --fy (default 1)')
    p.add_argument('--by', help='Break the measure down by this: %s, or any column' % ', '.join(sorted(hub.DIMS)))
    p.add_argument('--share', action='store_true', help='With --where or --person: also give the percentage of the measure without them')
    p.add_argument('--top', type=int, help='Keep the N largest groups (ranked by the last year)')
    p.add_argument('--where', action='append', default=[], help='Extra condition such as "College Code=EN" (repeatable)')
    p.add_argument('--person', action='append', default=[], help='Only projects this person is on (repeat it for other spellings of the same person)')
    p.add_argument('--role', choices=sorted(hub.ROLES), default='any', help='With --person: any (default), lead or co')
    p.add_argument('--records', type=int, help='List up to N records behind the number instead of totals')
    p.add_argument('--chart', action='store_true', help='Also draw a PNG chart')
    p.add_argument('--workbook', action='store_true', help='Also write the verification workbook (when the person asks for it)')
    p.add_argument('--out', default='answers', help='Folder for the workbook (and chart)')
    p.add_argument('--question', default='', help='The question, in the person\'s words, for the workbook')
    a = p.parse_args(argv)

    copy = hub.load(a.copy)
    if not a.measure:
        raise SystemExit('Give --measure. Run list_measures.py to see them.')
    copy = hub.prepare(copy, a.measure)
    m = hub.Measure(copy, a.measure)
    fy, m1, m2, plabel = copy.period(a.period, a.fy)
    years = [fy] if hub.as_of(copy) else list(range(fy - max(1, a.years) + 1, fy + 1))
    where = []
    for w in a.where:
        f = hub.parse_filters(w)
        if not f:
            raise SystemExit('Could not read --where %r. Write it like "Sponsor=National Science Foundation".' % w)
        for c, op, v in f:
            if c not in copy.col:
                raise SystemExit('%s has no column %r. Columns: %s' % (getattr(copy, 'tab', 'DATA'), c, ', '.join(copy.header)))
        where += f
    person = None
    if a.person:
        names, similar = hub.add_person(copy, a.person)
        where.append((hub.PERSON_COLUMN,) + hub.ROLES[a.role])
        person = {'names_matched': names, 'role': a.role, 'similar_names_not_included': similar, 'note': hub.WHOLE, 'hidden': hub.hidden_people(copy)}

    def period_conds(y):
        return [('Fiscal Year', '=', y), ('Fiscal Month', '>=', m1), ('Fiscal Month', '<=', m2)]

    # Groups ---------------------------------------------------------------------------------------------------
    dim = (hub.DIMS.get(a.by.lower()) or (a.by, None)) if a.by else None
    if dim and dim[0] not in copy.col:
        raise SystemExit('DATA has no %s column in this copy (it may be hidden from the assistant).' % dim[0])
    if dim:
        keys = {}
        for y in years:
            for i in m.all_rows(where + period_conds(y)):
                r = copy.rows[i]
                k = hub.text(copy.v(r, dim[0]))
                keys.setdefault(k, hub.text(copy.v(r, dim[1])) if dim[1] else '')
        groups = [(k, n) for k, n in keys.items()]
        last = {k: (m.compute(where + period_conds(fy) + [(dim[0], '=', k)]) or 0) for k, _ in groups}
        groups.sort(key=lambda g: (-last[g[0]], g[0]))
        if a.top:
            groups = groups[:a.top]
    else:
        groups = [(None, '')]

    results = []
    for k, name in groups:
        for y in years:
            extra = where + period_conds(y) + ([(dim[0], '=', k)] if dim else [])
            val = m.compute(extra)
            results.append({'group': k, 'name': name, 'fiscal_year': y, 'value': val, 'formatted': hub.fmt(val, m.format)})

    if a.workbook or a.chart:
        os.makedirs(a.out, exist_ok=True)
    stamp = dt.datetime.now().strftime('%Y%m%d-%H%M%S')
    base = re.sub(r'[^\w-]+', '-', '%s-%s%s' % (m.id, a.period, '-by-' + a.by if a.by else '')).strip('-')
    path = os.path.join(a.out, '%s-%s.xlsx' % (base, stamp)) if a.workbook else None

    used = set()
    for k, _ in groups:
        for y in years:
            used.update(m.all_rows(where + period_conds(y) + ([(dim[0], '=', k)] if dim else [])))
    used = sorted(used)

    records = None
    if a.records:
        amt = next((c for c in (m.value if m.agg != 'count' else '', 'Amount', 'Budget', 'Days', 'Days in Area') if c in copy.col), m.value)
        recs = m.all_rows(where + period_conds(fy)) if not dim else used
        recs = sorted(recs, key=lambda i: -(hub.num(copy.v(copy.rows[i], amt)) or 0))[:a.records]
        records = recs

    shares = []
    if a.share:
        if not where or m.agg not in ('count', 'sum'):
            raise SystemExit('--share needs --where or --person, and a measure that counts or adds up.')
        for r in results:
            extra = period_conds(r['fiscal_year']) + ([(dim[0], '=', r['group'])] if dim else [])
            r['of_total'] = m.compute(extra)
            r['share'] = r['value'] / r['of_total'] if r['of_total'] else None
            r['share_formatted'] = hub.fmt(r['share'], 'percent')
            shares.append(r)
            used = sorted(set(used) | set(m.all_rows(extra)))   # the total's rows are needed to verify it
    info = write_workbook(path, copy, m, a, years, m1, m2, plabel, where, dim, groups, results, used, records, person, shares)
    summary = {
        'question': a.question, 'measure': m.id, 'measure_name': m.name, 'definition': m.description, 'format': m.format,
        'period': plabel, 'months': [m1, m2], 'fiscal_years': years, 'filters': ['%s %s %s' % w for w in where],
        'by': a.by, 'results': results, 'rows_used': len(used),
        'reconciliation': info['reconciliation'], 'copy_made': hub.text(copy.about.get('Made')),
        'data_through': {k: hub.text(copy.about.get(k + ' through')) for k in ('Awards', 'Submissions', 'Expenditures')},
        'contact': hub.text(copy.about.get('Contact')), 'institution': hub.text(copy.about.get('Institution')),
    }
    if person:
        summary['person'] = person
    if records is not None:
        summary['records'] = [{c: hub.text(copy.v(copy.rows[i], c)) for c in record_cols(copy) if hub.text(copy.v(copy.rows[i], c))} for i in records]
    if a.chart:
        summary['chart'] = draw_chart(os.path.join(a.out, '%s-%s.png' % (base, stamp)), m, results, dim, years, plabel, copy)
    if path:
        summary.update(workbook=path, formula_check=recalc_and_check(path))
    print(json.dumps(summary, indent=1, default=str))


RECORD_COLS = ['Dataset', 'Proposal Key', 'Proposal ID', 'Award ID', 'Title', 'Date', 'Fiscal Year', 'Fiscal Month', 'College Name',
               'Department Name', 'Sponsor', 'PI', 'Co-PIs', 'Person role', 'Award Type', 'Status', 'Start Date', 'End Date', 'Project Number', 'Cost Category', 'Amount']
WORKING = ('Dataset', 'Latest Increment Row')


def record_cols(copy):
    if not getattr(copy, 'tab', ''):
        return [c for c in RECORD_COLS if c in copy.col]
    return [c for c in copy.header if c not in WORKING and not (c in ('Fiscal Year', 'Fiscal Month') and hub.as_of(copy))]


def write_workbook(path, copy, m, a, years, m1, m2, plabel, where, dim, groups, results, used, records, person=None, shares=()):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment
    from openpyxl.worksheet.formula import ArrayFormula

    wb = Workbook()
    ans = wb.active
    ans.title = 'Answer'
    rows_ws = wb.create_sheet('Rows')
    head_font, head_fill = Font(bold=True, color='FFFFFF', name='Arial'), PatternFill('solid', fgColor=INDIGO)
    base = Font(name='Arial')

    # Rows: the DATA rows used, same column letters as DATA, with their row on DATA at the end.
    hdr = copy.header + ['AI copy row']
    rows_ws.append(hdr)
    for i in used:
        rows_ws.append([x for x in copy.rows[i]] + [i + 2])
    for c in rows_ws[1]:
        c.font, c.fill = head_font, head_fill
    rows_ws.freeze_panes = 'A2'
    for row in rows_ws.iter_rows(min_row=2, max_col=len(hdr)):
        for c in row:
            if isinstance(c.value, dt.date):
                c.number_format = 'm/d/yyyy'
    L = {h: col_letter(i) for i, h in enumerate(copy.header)}
    R = lambda name: "Rows!$%s:$%s" % (L[name], L[name])  # noqa: E731

    title = copy.about.get('Institution') or 'Data Hub'
    lines = [['%s — %s' % (hub.text(title), m.name)],
             ['Question', a.question or ''],
             ['Measure', '%s (%s): %s' % (m.name, m.id, m.description)],
             ['How it is worked out', m.recipe],
             ['Period', plabel + ('' if len(years) == 1 else ', compared with the same months of ' + ('FY%d' % years[0] if len(years) == 2 else 'FY%d–FY%d' % (years[0], years[-2])))],
             ['Filters', '; '.join('%s %s %s' % w for w in where if w[0] != hub.PERSON_COLUMN) + ('%sProjects of %s (role: %s). %s' % ('; ' if len(where) > 1 else '', ' / '.join(person['names_matched']), a.role, hub.WHOLE) if person else '') or 'None (all colleges, sponsors and PIs)'],
             ['Data through', ', '.join('%s %s' % (k, hub.text(copy.about.get(k + ' through'))) for k in ('Awards', 'Submissions', 'Expenditures'))],
             ['']]
    for ln in lines:
        ans.append(ln)
    ans['A1'].font = Font(bold=True, size=14, name='Arial')
    for r in range(2, 8):
        ans.cell(r, 1).font = Font(bold=True, name='Arial')

    def crit_list(meas, gcell, ycell, fcell, tcell, gkey, where=where):
        out = [(R('Dataset'), hub.excel_criterion('=', meas.dataset))]
        out += [(R(c), hub.excel_criterion(op, v)) for c, op, v in where]
        out += [(R('Fiscal Year'), ycell), (R('Fiscal Month'), '">="&' + fcell), (R('Fiscal Month'), '"<="&' + tcell)]
        if dim:
            out.append((R(dim[0]), '""' if gkey == '' else '"="&' + gcell))
        return out

    def formula_for(meas, gcell, ycell, fcell, tcell, gkey, where=where):
        cl = crit_list(meas, gcell, ycell, fcell, tcell, gkey, where)
        cl = cl[:1] + [(R(c), hub.excel_criterion(op, v)) for c, op, v in meas.filters] + cl[1:]
        args = ','.join('%s,%s' % x for x in cl)
        if meas.agg == 'count':
            return '=COUNTIFS(%s)' % args, False
        val = R(meas.value if meas.value in copy.col else 'Amount')
        if meas.agg == 'sum':
            return '=SUMIFS(%s,%s)' % (val, args), False
        if meas.agg == 'average':
            return '=IFERROR(AVERAGEIFS(%s,%s),"")' % (val, args), False
        if meas.agg == 'median':
            n = max(2, len(used) + 1)
            rr = lambda name: "Rows!$%s$2:$%s$%d" % (L[name], L[name], n)  # noqa: E731
            conds = [('Dataset', '=', meas.dataset)] + list(meas.filters) + list(where)
            parts = []
            for c, op, v in conds:
                vv = hub.text(v)
                if op in ('=', '<>') and not hub.NUM.match(vv):
                    parts.append('(%s%s"%s")' % (rr(c), op, vv.replace('"', '""')))
                else:
                    parts.append('(%s%s%s)' % (rr(c), op, vv if hub.NUM.match(vv) else '"%s"' % vv))
            parts += ['(%s=%s)' % (rr('Fiscal Year'), ycell), (('(%s>=%s)' % (rr('Fiscal Month'), fcell))), ('(%s<=%s)' % (rr('Fiscal Month'), tcell))]
            if dim:
                parts.append('(%s=%s)' % (rr(dim[0]), '""' if gkey == '' else gcell))
            vr = rr(meas.value if meas.value in copy.col else 'Amount')
            return '=IFERROR(MEDIAN(IF(%s*ISNUMBER(%s),%s)),"")' % ('*'.join(parts), vr, vr), True
        raise SystemExit('Aggregation %s cannot be written as a formula.' % meas.agg)

    if records is not None:
        ans.append(['Records behind the number (largest first)'])
        ans.cell(ans.max_row, 1).font = Font(bold=True, name='Arial')
        cols = record_cols(copy) + ['AI copy row']
        ans.append(cols)
        hr = ans.max_row
        for c in ans[hr]:
            c.font, c.fill = head_font, head_fill
        for i in records:
            ans.append([copy.v(copy.rows[i], c) for c in cols[:-1]] + [i + 2])
        for row in ans.iter_rows(min_row=hr + 1, max_col=len(cols)):
            for c in row:
                if isinstance(c.value, dt.date):
                    c.number_format = 'm/d/yyyy'
                if cols[c.column - 1] == 'Amount':
                    c.number_format = '$#,##0.00'
        ans.append([''])

    # The answer table: one row per group × fiscal year.
    ratio = m.agg == 'ratio'
    head = ([dim[0], dim[1] or ''] if dim else ['', '']) + ['Fiscal Year', 'From month', 'To month']
    head += (['Numerator: ' + m.numerator.name, 'Denominator: ' + m.denominator.name] if ratio else [])
    head += ['Value (formula)', "Assistant's value", 'Check']
    ans.append(head)
    hr = ans.max_row
    for c in ans[hr]:
        c.font, c.fill = head_font, head_fill
    numfmt = {'money': '$#,##0.00', 'percent': '0.0%', 'count': '#,##0', 'days': '#,##0.0'}.get(m.format, '#,##0.00')
    vcol = 'H' if ratio else 'F'
    acol = 'I' if ratio else 'G'
    for res in results:
        r = ans.max_row + 1
        g = res['group']
        row = [g if dim else 'All', res['name'] if dim else '', res['fiscal_year'], m1, m2]
        gcell, ycell, fcell, tcell = 'A%d' % r, 'C%d' % r, 'D%d' % r, 'E%d' % r
        if ratio:
            fn, arr_n = formula_for(m.numerator, gcell, ycell, fcell, tcell, g)
            fd, arr_d = formula_for(m.denominator, gcell, ycell, fcell, tcell, g)
            row += [fn, fd, '=IFERROR(F%d/G%d,"")' % (r, r)]
        else:
            f, arr = formula_for(m, gcell, ycell, fcell, tcell, g)
            row += [f]
        row += [res['value'] if res['value'] is not None else '',
                '=IF(%s%d="",IF(OR(%s%d="",%s%d=0),"PASS","FAIL"),IF(ABS(N(%s%d)-%s%d)<=0.005+ABS(%s%d)*0.000000001,"PASS","FAIL"))'
                % (acol, r, vcol, r, vcol, r, vcol, r, acol, r, acol, r)]
        ans.append(row)
        if dim and isinstance(g, str):
            ans.cell(r, 1).number_format = '@'
        if ratio:
            for cc, (f_, arr_) in ((6, (fn, arr_n)), (7, (fd, arr_d))):
                if arr_:
                    ans.cell(r, cc).value = ArrayFormula('%s%d' % (col_letter(cc - 1), r), f_)
            nf = {'money': '$#,##0.00', 'count': '#,##0'}.get(m.numerator.format, '#,##0.00')
            ans.cell(r, 6).number_format = nf
            ans.cell(r, 7).number_format = {'money': '$#,##0.00', 'count': '#,##0'}.get(m.denominator.format, '#,##0.00')
        elif arr:
            ans.cell(r, 6).value = ArrayFormula('F%d' % r, f)
        for cc in (8, 9) if ratio else (6, 7):
            ans.cell(r, cc).number_format = numfmt
    last = ans.max_row
    also = ''
    if shares:
        ans.append([''])
        ans.append(['Share of the total', '', 'Fiscal Year', 'From month', 'To month', 'With your filters', 'Without them', 'Share (formula)', "Assistant's share", 'Check'])
        sr = ans.max_row
        for c in ans[sr]:
            c.font, c.fill = head_font, head_fill
        for k, res in enumerate(shares):
            r = ans.max_row + 1
            f, _ = formula_for(m, 'A%d' % r, 'C%d' % r, 'D%d' % r, 'E%d' % r, res['group'], [])
            ans.append([res['group'] if dim else 'All', res['name'] if dim else '', res['fiscal_year'], m1, m2, '=F%d' % (hr + 1 + k), f, '=IFERROR(F%d/G%d,"")' % (r, r),
                        res['share'] if res['share'] is not None else '', '=IF(ABS(N(H%d)-N(I%d))<=0.0000001,"PASS","FAIL")' % (r, r)])
            for cc, nf in ((6, numfmt), (7, numfmt), (8, '0.0%'), (9, '0.0%')):
                ans.cell(r, cc).number_format = nf
        also = '+COUNTIF(J%d:J%d,"PASS")' % (sr + 1, ans.max_row)
    ans.append([''])
    ans.append(['All checks', '=IF(COUNTIF(%s%d:%s%d,"PASS")%s=%d,"PASS","FAIL")' % (col_letter(len(head) - 1), hr + 1, col_letter(len(head) - 1), last, also, last - hr + len(shares))])
    ans.cell(ans.max_row, 1).font = Font(bold=True, name='Arial')
    ans.append(['How to read this', 'Each Value is a live formula over the Rows sheet, which holds every AI copy row the answer uses. '
                "Assistant's value is the number given in the answer; Check compares the two. Change a row and the formulas recalculate."])
    for col, w in zip('ABCDEFGHIJ', (28, 34, 12, 11, 10, 22, 22, 18, 18, 10)):
        ans.column_dimensions[col].width = w
    for row in ans.iter_rows():
        for c in row:
            if c.font == Font():
                c.font = base

    rec = reconciliation(wb, copy, m, years, m1, m2, head_font, head_fill)
    sources(wb, copy, m, where, plabel, head_font, head_fill)
    if path:
        wb.save(path)
    return {'reconciliation': rec}


def reconciliation(wb, copy, m, years, m1, m2, head_font, head_fill):
    """Totals of the measure's dataset in the copy against the Data Hub's Monthly Summary for the same months."""
    ds = m.numerator.dataset if m.agg == 'ratio' else m.dataset
    ws = wb.create_sheet('Reconciliation')
    if getattr(copy, 'tab', ''):
        want = hub.tabs(copy)[copy.tab]['rows']
        ws.append(['Rows on the %s tab' % copy.tab, copy.held])
        ws.append(['Rows the Data Hub wrote', want])
        ws.append(['Check', '=IF(B1=B2,"PASS","FAIL")'])
        ws.column_dimensions['A'].width = 40
        return 'PASS' if want == copy.held else 'FAIL'
    ms = copy.guide.get('Monthly Summary', [])
    if not ms:
        ws.append(['This copy has no Monthly Summary on GUIDE, so there is nothing to reconcile with.'])
        return 'not available'
    mh = [hub.text(x) for x in ms[0]]
    mrows = [r for r in ms[1:] if hub.text(r[0]) == ds and hub.num(r[1]) in years]
    # The Monthly Summary rows, as they are on GUIDE.
    ws2 = wb.create_sheet('Monthly Summary')
    ws2.append(mh)
    for c in ws2[1]:
        c.font, c.fill = head_font, head_fill
    for r in mrows:
        ws2.append(list(r[:len(mh)]))
    L = {h: col_letter(i) for i, h in enumerate(mh)}
    S = lambda name: "'Monthly Summary'!$%s:$%s" % (L[name], L[name])  # noqa: E731
    measures = [('Rows', 'Data Hub rows', None), ('Amount', 'Amount', None)]
    if ds == 'Expenditures':
        measures += [('Direct', 'Amount', [('Cost Group', '=', 'Direct'), ('Is Cost Share', '=', 'No')]),
                     ('Indirect', 'Amount', [('Cost Group', '=', 'Indirect'), ('Is Cost Share', '=', 'No')]),
                     ('Cost Share', 'Amount', [('Is Cost Share', '=', 'Yes')])]
    ws.append(['Reconciliation: %s in the AI copy against the Data Hub\'s Monthly Summary, fiscal months %d–%d, all colleges' % (ds, m1, m2)])
    ws['A1'].font = Font_bold()
    ws.append(['Fiscal Year', 'Total', 'Monthly Summary (formula)', 'AI copy (all DATA rows)', 'Difference', 'Check'])
    for c in ws[2]:
        c.font, c.fill = head_font, head_fill
    allpass = True
    for y in years:
        for label, valcol, extra in measures:
            if label not in L:
                continue
            r = ws.max_row + 1
            conds = [('Dataset', '=', ds), ('Fiscal Year', '=', y), ('Fiscal Month', '>=', m1), ('Fiscal Month', '<=', m2)] + (extra or [])
            tot = 0
            for row in copy.rows:
                if all(hub.matches(copy.v(row, c), op, v) for c, op, v in conds):
                    tot += hub.num(copy.v(row, valcol)) or 0
            want = sum(hub.num(rr[mh.index(label)]) or 0 for rr in mrows if hub.num(rr[1]) == y and m1 <= (hub.num(rr[2]) or 0) <= m2)
            ok = abs(round(tot, 2) - round(want, 2)) < 0.01
            allpass = allpass and ok
            ws.append([y, label, '=SUMIFS(%s,%s,A%d,%s,">="&%d,%s,"<="&%d)' % (S(label), S('Fiscal Year'), r, S('Fiscal Month'), m1, S('Fiscal Month'), m2),
                       round(tot, 2), '=D%d-C%d' % (r, r), '=IF(ABS(E%d)<0.01,"PASS","FAIL")' % r])
            for cc in (3, 4, 5):
                ws.cell(r, cc).number_format = '#,##0' if label == 'Rows' else '$#,##0.00'
    ws.append([''])
    ws.append(['Why this matters', 'The Monthly Summary is worked out inside the Data Hub from its own tabs. Matching totals show the AI copy holds the same data the dashboard uses.'])
    for col, w in zip('ABCDEF', (14, 14, 26, 24, 14, 10)):
        ws.column_dimensions[col].width = w
    return 'PASS' if allpass else 'FAIL'


def Font_bold():
    from openpyxl.styles import Font
    return Font(bold=True, size=12, name='Arial')


def sources(wb, copy, m, where, plabel, head_font, head_fill):
    ws = wb.create_sheet('Sources')
    rows = [['Item', 'Value'],
            ['AI copy', os.path.basename(copy.path)],
            ['Copy made', hub.text(copy.about.get('Made'))],
            ['Institution', hub.text(copy.about.get('Institution'))],
            ['Office', hub.text(copy.about.get('Office'))],
            ['Contact', hub.text(copy.about.get('Contact'))],
            ['Dashboard', hub.text(copy.about.get('Dashboard'))]]
    for k in ('Awards', 'Submissions', 'Expenditures'):
        rows.append([k + ' through', hub.text(copy.about.get(k + ' through'))])
    rows += [['Measure', '%s (%s)' % (m.name, m.id)], ['Definition', m.description], ['How it is worked out', m.recipe],
             ['Measure filters', '; '.join('%s %s %s' % f for f in m.filters) or 'None'],
             ['Your filters', '; '.join('%s %s %s' % w for w in where) or 'None'], ['Period', plabel],
             ['Fiscal year', hub.text(copy.about.get('Fiscal year'))]]
    for r in rows:
        ws.append(r)
    for c in ws[1]:
        c.font, c.fill = head_font, head_fill
    notes = copy.guide.get('Notes', [])
    if len(notes) > 1:
        ws.append([''])
        ws.append(['Notes from the Data Hub'])
        for r in notes[1:]:
            ws.append([hub.text(r[0]), hub.text(r[1]) if len(r) > 1 else ''])
    checks = copy.guide.get('Checks', [])
    if len(checks) > 1:
        ws.append([''])
        ws.append(['Data Hub checks when the copy was made'])
        h = [hub.text(x) for x in checks[0]]
        si = h.index('Status') if 'Status' in h else None
        ni = h.index('Check') if 'Check' in h else 1
        for r in checks[1:]:
            ws.append([hub.text(r[ni]) if ni < len(r) else '', hub.text(r[si]) if si is not None and si < len(r) else ''])
    ws.column_dimensions['A'].width = 30
    ws.column_dimensions['B'].width = 100


def draw_chart(path, m, results, dim, years, plabel, copy):
    try:
        import matplotlib
        matplotlib.use('Agg')
        import matplotlib.pyplot as plt
    except ImportError:
        return 'not drawn (matplotlib is not installed)'
    pal = ['#C9C4E8', '#A79FD6', '#857BC4', '#6A5FB0', '#332288']
    yc = {y: pal[-(len(years) - i)] if len(years) - i <= len(pal) else pal[0] for i, y in enumerate(years)}
    plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 10})
    fig, ax = plt.subplots(figsize=(8, 4.5 if not dim else max(3, 0.42 * len({r['group'] for r in results}) + 1.2)), dpi=150)
    fmtv = lambda v: hub.fmt(v, m.format)  # noqa: E731
    if dim:
        groups = []
        for r in results:
            if r['group'] not in groups:
                groups.append(r['group'])
        labels = [(next(x['name'] for x in results if x['group'] == g) or g or '(blank)') for g in groups]
        cur = [next((x['value'] or 0) for x in results if x['group'] == g and x['fiscal_year'] == years[-1]) for g in groups]
        ypos = list(range(len(groups)))[::-1]
        ax.barh(ypos, cur, color='#' + INDIGO, height=0.6, label='FY%d' % years[-1])
        for y in years[:-1]:
            vals = [next((x['value'] or 0) for x in results if x['group'] == g and x['fiscal_year'] == y) for g in groups]
            ax.scatter(vals, ypos, color=yc[y], edgecolor='#555', zorder=3, s=28, label='FY%d' % y)
        ax.set_yticks(ypos)
        ax.set_yticklabels([lb[:40] for lb in labels])
        ends = {}
        for r in results:
            ends[r['group']] = max(ends.get(r['group'], 0), r['value'] or 0)
        for yp, g, v in zip(ypos, groups, cur):
            ax.text(ends[g], yp, '  ' + fmtv(v), va='center', fontsize=8)
        ax.set_xlim(0, max(list(ends.values()) + [1]) * 1.18)
    else:
        vals = [r['value'] or 0 for r in results]
        bars = ax.bar(['FY%d' % y for y in years], vals, color=[yc[y] for y in years], width=0.6)
        for b, v in zip(bars, vals):
            ax.text(b.get_x() + b.get_width() / 2, b.get_height(), fmtv(v), ha='center', va='bottom', fontsize=9)
    from matplotlib.ticker import FuncFormatter
    axis = ax.xaxis if dim else ax.yaxis
    axis.set_major_formatter(FuncFormatter(lambda v, _: short(v, m.format)))
    ax.set_title(m.name + '\n' + plabel, loc='left', fontsize=11, fontweight='bold')
    for s in ('top', 'right'):
        ax.spines[s].set_visible(False)
    if len(years) > 1 and dim:
        ax.legend(frameon=False, fontsize=8, loc='lower right')
    fig.text(0.01, 0.01, 'Source: %s Data Hub AI copy, made %s' % (hub.text(copy.about.get('Institution')), hub.text(copy.about.get('Made'))), fontsize=7, color='#666')
    fig.tight_layout(rect=(0, 0.03, 1, 1))
    fig.savefig(path)
    plt.close(fig)
    return path


def short(v, kind):
    if kind == 'percent':
        return '{:.0%}'.format(v)
    pre = '$' if kind == 'money' else ''
    a = abs(v)
    if a >= 1e9:
        return pre + '{:.1f}B'.format(v / 1e9)
    if a >= 1e6:
        return pre + '{:.1f}M'.format(v / 1e6)
    if a >= 1e3:
        return pre + '{:.0f}K'.format(v / 1e3)
    return pre + '{:.0f}'.format(v)


def recalc_and_check(path):
    """Recalculate the workbook with LibreOffice when a recalc script is at hand, then read the checks."""
    cands = [os.environ.get('XLSX_RECALC', ''), '/mnt/skills/public/xlsx/scripts/recalc.py'] + glob.glob('/mnt/skills/*/xlsx/scripts/recalc.py')
    script = next((c for c in cands if c and os.path.exists(c)), None)
    if not script or not shutil.which('soffice') and not os.path.exists('/usr/bin/soffice') and not glob.glob('/opt/libreoffice*'):
        return 'not run: the formulas recalculate when the workbook is opened in Excel or Google Sheets'
    try:
        out = subprocess.run([sys.executable, script, path, '180'], capture_output=True, text=True, timeout=240)
        res = json.loads(out.stdout or '{}')
    except Exception as e:  # noqa: BLE001
        return 'not run (%s)' % e
    if 'error' in res:
        return 'not run (%s)' % res['error']
    from openpyxl import load_workbook
    ws = load_workbook(path, data_only=True)['Answer']
    allc = [r for r in ws.iter_rows(values_only=True) if r and r[0] == 'All checks']
    status = allc[0][1] if allc else None
    errs = res.get('total_errors', 0)
    return '%s (formulas recalculated in LibreOffice: %s formulas, %s errors)' % (status or 'unknown', res.get('total_formulas'), errs)


if __name__ == '__main__':
    main()
