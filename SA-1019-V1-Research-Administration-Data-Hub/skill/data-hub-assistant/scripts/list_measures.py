"""List the measures in a Data Hub AI copy, the columns of DATA, and what the copy covers.

  python list_measures.py [COPY] [--values "Sponsor"]

--values COLUMN lists the distinct values of a DATA column (with row counts), to find the exact spelling
for --where or --by.

Copyright (c) 2026 Smith-Atlas LLC. MIT License.
"""
import argparse
import collections
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hub  # noqa: E402


def main():
    p = argparse.ArgumentParser()
    p.add_argument('copy', nargs='?', help='The AI copy: a file or folder. Leave it out and the newest copy among the files here is used')
    p.add_argument('--values', help='List the distinct values of this column')
    p.add_argument('--dataset', help='With --values: Awards, Submissions, Expenditures or another tab, such as "Award Summary"')
    a = p.parse_args()
    c = hub.load(a.copy)
    if a.dataset and a.dataset not in hub.MAIN:
        if a.dataset not in hub.tabs(c):
            raise SystemExit('No tab %r. Tabs: %s' % (a.dataset, ', '.join(list(hub.MAIN) + list(hub.tabs(c)))))
        c, a.dataset = hub.view(c, a.dataset, 'Fiscal Year' if 'Fiscal Year' in hub.tabs(c)[a.dataset]['columns'] else ''), None
    if a.values:
        if a.values not in c.col:
            raise SystemExit('%s has no column %r. Columns: %s' % (getattr(c, 'tab', 'DATA'), a.values, ', '.join(c.header)))
        cnt = collections.Counter(hub.text(c.v(r, a.values)) for r in c.rows if not a.dataset or hub.text(c.v(r, 'Dataset')) == a.dataset)
        print(json.dumps([{'value': k, 'rows': n} for k, n in cnt.most_common()], indent=1))
        return
    fy, fm = c.latest
    out = {
        'copy_file': c.path, 'older_copies_not_used': c.others,
        'institution': hub.text(c.about.get('Institution')), 'office': hub.text(c.about.get('Office')),
        'contact': hub.text(c.about.get('Contact')), 'dashboard': hub.text(c.about.get('Dashboard')),
        'copy_made': hub.text(c.about.get('Made')), 'latest_fiscal_year': fy, 'latest_fiscal_month': fm,
        'latest_month_name': c.month_name(fm), 'fiscal_year_rule': hub.text(c.about.get('Fiscal year')),
        'data_through': {k: hub.text(c.about.get(k + ' through')) for k in ('Awards', 'Submissions', 'Expenditures')},
        'measures': [{'id': k, 'name': hub.text(m.get('Name')), 'definition': hub.text(m.get('Description')),
                      'in_copy': hub.text(m.get('In this copy')).startswith('Yes'), 'how': hub.text(m.get('How to work it out'))}
                     for k, m in c.measures.items()],
        'columns': c.header, 'other_tabs': hub.tabs(c), 'breakdowns (--by)': sorted(hub.DIMS),
        'notes': [[hub.text(x) for x in r[:2]] for r in c.guide.get('Notes', [])[1:]],
        'checks_not_ok': [[hub.text(x) for x in r] for r in c.guide.get('Checks', [])[1:] if any(hub.text(x) in ('FAIL', 'REVIEW') for x in r)],
        'hidden_fields': [[hub.text(x) for x in r[:2]] for r in c.guide.get('Hidden fields', [])[1:]],
    }
    print(json.dumps(out, indent=1))


if __name__ == '__main__':
    main()
