"""Connect people to projects in a Data Hub AI copy: a person's projects as lead PI or co-PI, or a project's people.

  python people.py [COPY] --person "Jordan Rivera" [--person "J. Rivera"] [--role any|lead|co] [--workbook] [--out answers]
  python people.py [COPY] --project 30001 [--workbook] [--out answers]

Repeat --person for other spellings of the same person. Prints JSON, and writes a workbook with one line per project
whose amounts are live formulas over the AI copy rows they come from.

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
from answer import col_letter, recalc_and_check  # noqa: E402

HEAD = ['Proposal Key', 'Title', 'Role', 'Lead PI', 'Co-PIs', 'Sponsor', 'Department', 'First date', 'Latest date', 'Proposals submitted',
        'Outcome', 'Amount awarded', 'Amount spent', "Assistant's awarded", "Assistant's spent", 'Check']


def projects(copy, role):
    """One entry per project (Proposal Key), from every row of the projects the person is on (or all rows given)."""
    by = {}
    for i, r in enumerate(copy.rows):
        k = hub.text(copy.v(r, 'Proposal Key'))
        if k and k != 'NOT FOUND':
            by.setdefault(k, []).append(i)
    out = []
    for k, idx in by.items():
        rows = [copy.rows[i] for i in idx]
        roles = {hub.text(copy.v(r, hub.PERSON_COLUMN)) for r in rows} - {''}
        if role is not None and not (roles if role == 'any' else hub.ROLES[role][1] in roles):
            continue
        # The newest award row describes the project; a proposal with no award is described by its newest submission.
        order = {'Awards': 2, 'Submissions': 1}
        rows.sort(key=lambda r: (order.get(hub.text(copy.v(r, 'Dataset')), 0), hub.text(copy.v(r, 'Date'))))
        top = rows[-1]
        get = lambda n: hub.text(copy.v(top, n))  # noqa: E731
        ds = lambda d: [r for r in rows if hub.text(copy.v(r, 'Dataset')) == d]  # noqa: E731
        total = lambda rs: round(sum(hub.num(copy.v(r, 'Amount')) or 0 for r in rs), 2)  # noqa: E731
        dates = sorted(hub.text(copy.v(r, 'Date')) for r in rows if hub.text(copy.v(r, 'Date')))
        subs = [r for r in ds('Submissions') if hub.text(copy.v(r, 'Is Counted')) == 'Yes']
        out.append({'rows': idx, 'Proposal Key': k, 'Title': get('Title') or next((hub.text(copy.v(r, 'Title')) for r in rows[::-1] if hub.text(copy.v(r, 'Title'))), ''),
                    'Role': ' and '.join(x for x in ('Lead PI', 'Co-PI') if x in roles), 'Lead PI': get('PI'), 'Co-PIs': get('Co-PIs'), 'Sponsor': get('Sponsor'),
                    'Department': get('Department Name') or get('Department Code'), 'First date': dates[0] if dates else '', 'Latest date': dates[-1] if dates else '',
                    'Proposals submitted': len(subs), 'Outcome': hub.text(copy.v(subs[-1], 'Outcome')) if subs else '',
                    'Amount awarded': total([r for r in ds('Awards') if hub.text(copy.v(r, 'Include Dollars')) == 'Yes']),
                    'Amount spent': total([r for r in ds('Expenditures') if hub.text(copy.v(r, 'Is Cost Share')) == 'No'])})
    return sorted(out, key=lambda p: (-p['Amount awarded'], p['Proposal Key']))


def position(copy):
    """Where each award stands today, from Award Summary: { Proposal Key: {...} }. Empty for copies made by an older Data Hub."""
    if 'Award Summary' not in hub.tabs(copy):
        return {}
    v = hub.view(copy, 'Award Summary')
    keep = ('Active', 'First Start', 'Latest End', 'Budget', 'Spent', 'Financial Status')
    return {hub.text(v.v(r, 'Proposal Key')): {'%s (now)' % k: hub.text(v.v(r, k)) for k in keep if hub.text(v.v(r, k))} for r in v.rows}


def workbook(path, copy, found, about):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    wb = Workbook()
    ws = wb.active
    ws.title = 'Answer'
    rows = wb.create_sheet('Rows')
    font, fill = Font(bold=True, color='FFFFFF', name='Arial'), PatternFill('solid', fgColor='332288')
    rows.append(copy.header + ['AI copy row'])
    for p in found:
        for i in p['rows']:
            rows.append([hub.text(v) if copy.header[j] == 'Proposal Key' else v for j, v in enumerate(copy.rows[i])] + [i + 2])
    for a in about:
        ws.append(a)
    ws.append([])
    ws.append(HEAD)
    hr = ws.max_row
    for c in list(ws[hr]) + list(rows[1]):
        c.font, c.fill = font, fill
    R = lambda n: "Rows!$%s:$%s" % ((col_letter(copy.col[n]),) * 2)  # noqa: E731
    for p in found:
        r = ws.max_row + 1
        s = lambda d, f, v: '=SUMIFS(%s,%s,"%s",%s,A%d&"",%s,"%s")' % (R('Amount'), R('Dataset'), d, R('Proposal Key'), r, R(f), v)  # noqa: E731
        ws.append([p[h] for h in HEAD[:11]] + [s('Awards', 'Include Dollars', 'Yes'), s('Expenditures', 'Is Cost Share', 'No'), p['Amount awarded'], p['Amount spent'],
                   '=IF(AND(ABS(L%d-N%d)<0.01,ABS(M%d-O%d)<0.01),"PASS","FAIL")' % (r, r, r, r)])
        for c in 'LMNO':
            ws['%s%d' % (c, r)].number_format = '$#,##0.00'
    last = ws.max_row
    ws.append([])
    ws.append(['All checks', '=IF(COUNTIF(P%d:P%d,"PASS")=%d,"PASS","FAIL")' % (hr + 1, last, last - hr)])
    ws['A1'].font = Font(bold=True, size=14, name='Arial')
    for c, w in zip('ABCDEFGHIJKLMNOP', (16, 44, 16, 22, 40, 34, 26, 12, 12, 11, 12, 18, 18, 18, 18, 9)):
        ws.column_dimensions[c].width = w
    wb.save(path)


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('copy', nargs='?', help='The AI copy: a file or folder. Leave it out and the newest copy among the files here is used')
    p.add_argument('--person', action='append', default=[])
    p.add_argument('--role', choices=sorted(hub.ROLES), default='any')
    p.add_argument('--project', help='A Proposal Key, Proposal ID or Award ID')
    p.add_argument('--workbook', action='store_true', help='Also write the workbook (when the person asks for it)')
    p.add_argument('--out', default='answers')
    a = p.parse_args(argv)
    if bool(a.person) == bool(a.project):
        raise SystemExit('Give --person or --project.')
    copy = hub.load(a.copy)
    if 'Co-PIs' not in copy.col:
        raise SystemExit('This copy has no Co-PIs column. It was made by an older Data Hub: update the Data Hub, then write the AI copy again.')
    made = 'AI copy made ' + hub.text(copy.about.get('Made'))
    out = {'copy_made': hub.text(copy.about.get('Made')), 'contact': hub.text(copy.about.get('Contact')), 'hidden': hub.hidden_people(copy), 'note': hub.WHOLE,
           'co_pis_in_copy': any(hub.text(copy.v(r, 'Co-PIs')) for r in copy.rows)}
    now = position(copy)
    if a.person:
        names, similar = hub.add_person(copy, a.person)
        found = projects(copy, a.role)
        out.update({'person': names, 'similar_names_not_included': similar, 'role': a.role})
        title, tag = 'Projects of ' + ' / '.join(names), names[0]
    else:
        want = a.project.strip().casefold()
        keys = {hub.text(copy.v(r, 'Proposal Key')) for r in copy.rows if want in (hub.text(copy.v(r, c)).casefold() for c in ('Proposal Key', 'Proposal ID', 'Award ID') if c in copy.col)} - {'', 'NOT FOUND'}
        if not keys:
            raise SystemExit('No project %r in this copy.' % a.project)
        found = [x for x in projects(copy, None) if x['Proposal Key'] in keys]
        # Everyone named on any row of the project: people can join or leave between increments.
        for x in found:
            seen = {}
            for i in x['rows']:
                for col, role in (('PI', 'Lead PI'), ('Co-PIs', 'Co-PI')):
                    for n in hub.people(copy.v(copy.rows[i], col)):
                        seen.setdefault(hub.words(n), [n, set()])[1].add(role)
            x['people'] = [{'name': n, 'role': ' and '.join(r for r in ('Lead PI', 'Co-PI') if r in rs)} for n, rs in seen.values()]
        title, tag = 'Project ' + a.project, a.project
    path = os.path.join(a.out, 'people-%s-%s.xlsx' % (re.sub(r'[^\w-]+', '-', tag).strip('-'), dt.datetime.now().strftime('%Y%m%d-%H%M%S')))
    about = [[title], ['Role', a.role] if a.person else ['Projects', len(found)], ['Source', made], ['How to read this', hub.WHOLE + ' Amounts awarded and spent cover the fiscal years in the AI copy.']]
    out.update({'projects_found': len(found), 'projects': [dict({k: v for k, v in x.items() if k != 'rows'}, **now.get(x['Proposal Key'], {})) for x in found]})
    if a.workbook:
        os.makedirs(a.out, exist_ok=True)
        workbook(path, copy, found, about)
        out.update(workbook=path, formula_check=recalc_and_check(path))
    print(json.dumps(out, indent=1, default=str))


if __name__ == '__main__':
    main()
