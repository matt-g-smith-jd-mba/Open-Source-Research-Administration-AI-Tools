#!/usr/bin/env python3
"""
Make the example export files in templates/: a small, made-up set in which every file matches the others.

  python3 tools/make_example_files.py

They show the columns and formats the Data Hub reads. sample-data/ is the larger set the template is built from.
The Statuses document is made by make_statuses_template.py.
"""
import csv
import datetime as dt
import os
import random

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'templates')
THROUGH = dt.date(2026, 11, 30)  # the last month with spending
D = dt.date.fromisoformat
rnd = random.Random(5)

ORG = [('1100', 'Biology', 'AS', 'College of Arts and Sciences'), ('1150', 'Geosciences', 'AS', 'College of Arts and Sciences'),
       ('2100', 'Civil Engineering', 'EN', 'College of Engineering'), ('2130', 'Computer Science', 'EN', 'College of Engineering'),
       ('3120', 'Public Health', 'HS', 'College of Health Sciences'), ('4110', 'Literacy', 'ED', 'College of Education')]
FUNDS = [('FD210', 'Federal Grants'), ('FD220', 'State Grants'), ('FD230', 'Private Grants'), ('CS100', 'Cost Share - Institutional Match')]
GCO = 'Grants and Contracts Officer Review'

# id: title, funding source, originating sponsor, sponsor, department, PI, program type, instrument
P = {
    '30001': ('River Restoration Study', 'Federal', 'National Science Foundation', 'National Science Foundation', '1150 Geosciences', 'Jordan Rivera', 'Research-Basic', 'Grant'),
    '30002': ('Rural Workforce Training', 'Federal Flow-Through', 'Department of Labor', 'Example State University', '3120 Public Health', 'Casey Morgan', 'Instruction', 'Contract'),
    '30003': ('Bridge Sensor Network', 'Federal', 'Department of Energy', 'Department of Energy', '2100 Civil Engineering', 'Taylor Brooks', 'Research-Applied', 'Grant'),
    '30004': ('Bridge Sensor Network', 'Federal', 'Department of Energy', 'Department of Energy', '2100 Civil Engineering', 'Taylor Brooks', 'Research-Applied', 'Cooperative Agreement'),
    '30005': ('Coding Camp for Teachers', 'Private', 'Example Family Foundation', 'Example Family Foundation', '2130 Computer Science', 'Riley Chen', 'Other Sponsored Activities', 'Grant'),
    '30006': ('Wildfire Smoke Forecasting', 'Federal', 'National Science Foundation', 'National Science Foundation', '1150 Geosciences', 'Jordan Rivera', 'Research-Basic', 'Grant'),
    '30007': ('Early Literacy Partnership', 'State', 'State Department of Education', 'State Department of Education', '4110 Literacy', 'Avery Johnson', 'Other Sponsored Activities', 'Contract'),
    '30008': ('Soil Microbe Diversity', 'Federal', 'National Institutes of Health', 'National Institutes of Health', '1100 Biology', 'Morgan Patel', 'Research-Basic', 'Grant'),
    '30009': ('Community Health Mapping', 'Private', 'Example Health Foundation', 'Example Health Foundation', '3120 Public Health', 'Casey Morgan', 'Research-Applied', 'Grant'),
    '30010': ('Rural Workforce Training, Phase 2', 'Federal Flow-Through', 'Department of Labor', 'Example State University', '3120 Public Health', 'Casey Morgan', 'Instruction', 'Contract'),
    '30011': ('Quantum Networks Workshop', 'Federal', 'Department of Energy', 'Department of Energy', '2130 Computer Science', 'Riley Chen', 'Research-Basic', 'Grant'),
}
# Co-principal investigators, separated by semicolons.
CO = {'30001': 'Morgan Patel; Taylor Brooks', '30001-01': 'Morgan Patel; Taylor Brooks', '30003': 'Riley Chen', '30004': 'Riley Chen; Jordan Rivera', '30006': 'Taylor Brooks',
      '30008': 'Jordan Rivera', '30009': 'Avery Johnson'}
P['30001-01'] = P['30001']  # a supplement has its own ID, on the same base number

# id, type, submitted, start, end, requested
SUBS = [
    ('30001', 'New', '2021-10-12', '2022-07-01', '2025-06-30', 330000), ('30002', 'New', '2022-03-04', '2022-10-01', '2026-09-30', 480000),
    ('30003', 'New', '2022-11-15', '2023-07-01', '2026-06-30', 390000), ('30001-01', 'Supplement', '2024-01-22', '2024-04-01', '2025-06-30', 45000),
    ('30004', 'Resubmission', '2023-11-14', '2024-07-01', '2027-06-30', 405000), ('30005', 'New', '2024-02-09', '2024-06-01', '2025-05-31', 60000),
    ('30006', 'Pre-Proposal', '2024-09-05', '2025-07-01', '2028-06-30', 500000), ('30007', 'New', '2024-04-18', '2024-08-01', '2026-07-31', 150000),
    ('30001', 'No-Cost Extension', '2025-04-15', '2025-07-01', '2026-06-30', 0), ('30009', 'New', '2025-09-30', '2026-01-01', '2026-12-31', 85000),
    ('30010', 'Renewal', '2026-02-20', '2026-10-01', '2028-09-30', 260000), ('30008', 'New', '2026-06-05', '2027-01-01', '2029-12-31', 620000),
    ('30011', 'New', '2026-10-27', '2027-06-01', '2028-05-31', 48000),
]
# id, type, awarded, start, end, amount
AWARDS = [
    ('30001', 'Initial', '2022-05-16', '2022-07-01', '2023-06-30', 110000), ('30001', 'Continuation', '2023-06-12', '2023-07-01', '2024-06-30', 110000),
    ('30001', 'Continuation', '2024-06-10', '2024-07-01', '2025-06-30', 110000), ('30001', 'No-Cost Extension', '2025-05-28', '2025-07-01', '2026-06-30', 0),
    ('30001', 'Correction', '2025-09-08', '2024-07-01', '2025-06-30', -5000), ('30001-01', 'Supplement', '2024-03-18', '2024-04-01', '2025-06-30', 45000),
    ('30002', 'Initial', '2022-09-06', '2022-10-01', '2024-09-30', 240000), ('30002', 'Continuation', '2024-09-10', '2024-10-01', '2026-09-30', 240000),
    ('30004', 'Initial', '2024-06-03', '2024-07-01', '2025-06-30', 135000), ('30004', 'Continuation', '2025-06-16', '2025-07-01', '2026-06-30', 135000),
    ('30004', 'Continuation', '2026-06-22', '2026-07-01', '2027-06-30', 135000), ('30007', 'Initial', '2024-07-15', '2024-08-01', '2026-07-31', 142000),
    ('30010', 'Initial', '2026-09-14', '2026-10-01', '2028-09-30', 250000),
]
# proposal, award number, project, status, fund, start, end, close, spending through, indirect rate, share of the budget to spend
PROJECTS = [
    ('30001', 'EX5001', '7000101', 'Closed', 'FD210', '2022-07-01', '2026-06-30', '2026-09-25', '2026-06-01', 0.45, 0.99),
    ('30002', 'EX5002', '7000102', 'Approved', 'FD210', '2022-10-01', '2026-09-30', '', '2026-09-01', 0.26, 0.97),
    ('30004', 'EX5003', '7000103', 'Approved', 'FD210', '2024-07-01', '2027-06-30', '', '2026-11-01', 0.45, 0.76),
    ('30007', 'EX5004', '7000104', 'Approved', 'FD220', '2024-08-01', '2026-07-31', '', '2026-07-01', 0.10, 0.93),
    ('30007', 'EX5004', '7000105', 'Approved', 'CS100', '2024-08-01', '2026-07-31', '', '2026-07-01', 0, 0.10),
    ('30010', 'EX5005', '7000106', 'Approved', 'FD210', '2026-10-01', '2028-09-30', '', '2026-11-01', 0.26, 0.07),
]
# id, action number, action type: (status, sub-status, date and time) ...
def new(p, start, ready, sent, *more):
    return (p, '', 'New', [('Proposal in Development', '', start), ('Ready to Submit', '', ready), ('Submitted to Sponsor', '', sent)] + list(more))


def first(p, a, b, done, typ='Initial', hold=None):
    steps = [('Award in Review', GCO, a)] + ([('Award in Review', 'Waiting on Sponsor', hold[0]), ('Award in Review', GCO, hold[1])] if hold else [])
    return (p, '1', typ, steps + [('Award Setup', '', b), ('Awarded', '', done)])


def change(p, n, typ, a, b, done, hold=None):
    steps = [('Modification in Review', '', a)] + ([('Modification Hold - Sponsor', '', hold[0]), ('Modification in Review', '', hold[1])] if hold else [])
    return (p, str(n), typ, steps + [('Modification Setup', '', b), ('Awarded', '', done)])


HISTORY = [
    new('30001', '2021-09-01 09:10', '2021-10-08 15:30', '2021-10-12 14:05'),
    first('30001', '2022-04-20 10:12', '2022-05-11 09:30', '2022-05-16 15:21', hold=('2022-04-28 16:40', '2022-05-06 08:55')),
    change('30001', 2, 'Continuation', '2023-05-30 11:00', '2023-06-08 09:45', '2023-06-12 16:10'),
    change('30001', 3, 'Continuation', '2024-05-22 09:15', '2024-06-05 13:00', '2024-06-10 10:35', ('2024-05-24 10:20', '2024-06-03 11:15')),
    change('30001', 4, 'No-Cost Extension', '2025-05-12 13:15', '2025-05-23 10:00', '2025-05-28 14:45'),
    ('30001', '', '', [('Closeout in Progress', '', '2026-07-01 08:00'), ('Closed', '', '2026-09-25 11:20')]),
    ('30001-01', '', 'Supplement', [('Proposal in Development', '', '2024-01-04 10:00'), ('Ready to Submit', '', '2024-01-18 15:00'), ('Submitted to Sponsor', '', '2024-01-22 13:30')]),
    change('30001-01', 1, 'Supplement', '2024-02-26 09:00', '2024-03-13 14:20', '2024-03-18 16:00'),
    ('30001-01', '', '', [('Closeout in Progress', '', '2026-07-01 08:00'), ('Closed', '', '2026-09-25 11:20')]),
    new('30002', '2022-01-18 09:00', '2022-03-01 16:15', '2022-03-04 11:40'),
    first('30002', '2022-08-08 10:30', '2022-08-31 09:20', '2022-09-06 14:00'),
    change('30002', 2, 'Continuation', '2024-08-20 10:10', '2024-09-04 11:30', '2024-09-10 15:15'),
    ('30002', '', '', [('Closeout in Progress', '', '2026-10-01 08:00')]),
    new('30003', '2022-10-03 09:30', '2022-11-10 12:00', '2022-11-15 16:20', ('Not Funded', '', '2023-05-19 09:00')),
    new('30004', '2023-10-02 10:00', '2023-11-09 14:30', '2023-11-14 15:45'),
    first('30004', '2024-05-06 09:40', '2024-05-29 10:15', '2024-06-03 13:30', hold=('2024-05-10 15:00', '2024-05-23 09:10')),
    change('30004', 2, 'Continuation', '2025-06-02 10:00', '2025-06-11 09:00', '2025-06-16 11:10'),
    change('30004', 3, 'Continuation', '2026-06-08 14:00', '2026-06-17 10:45', '2026-06-22 09:50'),
    new('30005', '2024-01-11 11:00', '2024-02-07 10:00', '2024-02-09 09:15', ('Withdrawn', '', '2024-04-02 13:00')),
    new('30006', '2024-08-12 09:00', '2024-09-03 11:00', '2024-09-05 14:00', ('Pre-Proposal Not Selected', '', '2024-12-13 10:00')),
    new('30007', '2024-03-14 10:00', '2024-04-16 09:30', '2024-04-18 16:00'),
    first('30007', '2024-06-20 09:00', '2024-07-10 11:00', '2024-07-15 15:30'),
    ('30007', '', '', [('Closeout in Progress', '', '2026-08-03 08:00')]),
    new('30009', '2025-08-25 09:00', '2025-09-26 14:00', '2025-09-30 10:30', ('Not Funded', '', '2026-01-21 09:45')),
    new('30010', '2026-01-12 13:00', '2026-02-18 15:20', '2026-02-20 12:10'),
    first('30010', '2026-08-17 10:00', '2026-09-08 09:30', '2026-09-14 14:20'),
    new('30008', '2026-04-20 10:00', '2026-06-02 16:00', '2026-06-05 15:10'),
    ('30008', '1', 'Initial', [('Award in Review', GCO, '2026-11-16 09:20'), ('Award in Review', 'Waiting on Sponsor', '2026-11-20 11:00')]),
    new('30011', '2026-09-21 10:00', '2026-10-23 13:00', '2026-10-27 15:00'),
]


def us(s):
    d = D(s) if s else None
    return f'{d.month}/{d.day}/{d.year}' if d else ''


def money(x):
    return f'$({abs(x):,.2f})' if x < 0 else f'${x:,.2f}'


def months(a, b):
    m, out = D(a).replace(day=1), []
    while m <= min(D(b), THROUGH):
        out.append(m)
        m = (m + dt.timedelta(days=32)).replace(day=1)
    return out


def write(name, head, rows):
    with open(os.path.join(OUT, name), 'w', newline='', encoding='utf-8-sig') as fh:
        w = csv.writer(fh)
        w.writerow(head)
        w.writerows(rows)
    print(f'{name}: {len(rows)} rows')


def main():
    last = {}
    for p, _, _, steps in HISTORY:
        last[p] = steps[-1][0]
    head = ['Proposal ID', 'Current Proposal Status', 'Project Title', 'Funding Source', 'Originating Sponsor', 'Sponsor', 'Department', 'Principal Investigator', 'Co-Principal Investigators', 'Program Type', 'Contract Type']
    who = lambda p: [p, last[p]] + list(P[p][:6]) + [CO.get(p, '')] + list(P[p][6:])
    write('Submissions_MM-DD-YYYY.csv', head[:-1] + ['Submission Type', 'Submission Processed Date', 'Requested Increment Period Start Date', 'Requested Increment Period End Date', 'Requested Increment Amount'],
          [who(p)[:-1] + [t, us(d), us(a), us(b), money(x)] for p, t, d, a, b, x in SUBS])
    write('Awards_MM-DD-YYYY.csv', head + ['Award Type', 'Award Increment Award Date', 'Award Increment Start Date', 'Award Increment End Date', 'Award Increment Total Sponsor Costs'],
          [who(p) + [t, us(d), us(a), us(b), money(x)] for p, t, d, a, b, x in AWARDS])
    seq, hist = {}, []
    for p, n, t, steps in HISTORY:
        for s, sub, when in steps:
            seq[p] = seq.get(p, 0) + 1
            hist.append([p, n, t, s, sub, when, seq[p]])
    write('Status History_MM-DD-YYYY.csv', ['Proposal ID', 'Action Number', 'Action Type', 'Status', 'Sub-status', 'Status Date', 'Sequence'], hist)
    write('Projects_MM-DD-YYYY.csv', ['Award Number', 'Proposal Number', 'Project Number', 'Project Title', 'Project Status', 'Award Department', 'Fund Code', 'Project PI Full Name', 'Project Start Date', 'Project Completion Date', 'Project Close Date'],
          [[a, p, n, P[p][0] + (' (cost share)' if f == 'CS100' else ''), st, P[p][4], f, P[p][5], us(b), us(e), us(c)] for p, a, n, st, f, b, e, c, _, _, _ in PROJECTS])
    spend, share = [], []
    for p, a, n, _, f, b, _, _, thru, rate, part in PROJECTS:
        budget = sum(x for q, _, _, _, _, x in AWARDS if q.split('-')[0] == p)
        ms = months(b, thru)
        each = budget * part / (1 + rate) / len(ms)
        for i, m in enumerate(ms):
            costs = [('Salaries', .62), ('Fringe Benefits', .22)] + [[('Supplies', .16)], [('Travel', .16)], [('Other Direct Costs', .16)]][i % 3]
            if f == 'CS100':
                costs = [('Salaries', .75), ('Fringe Benefits', .25)]
            rows = [[c, round(each * w * rnd.uniform(.85, 1.15), 2)] for c, w in costs]
            if i == 7:
                rows.append(['Supplies', -round(each * .05, 2)])  # a credit
            if rate:
                rows.append(['Facilities and Administration', round(sum(r[1] for r in rows) * rate, 2)])
            (share if f == 'CS100' else spend).extend([a, n, P[p][4].split(' ')[0], f, c, m.strftime('%b-%y'), money(x)] for c, x in rows)
    head = ['Award Number', 'Project Number', 'Expenditure Org Code', 'Fund Code', 'Expenditure Category', 'Accounting Period', 'Amount']
    write('Expenditures_MM-DD-YYYY.csv', head, spend)
    write('Cost Share_MM-DD-YYYY.csv', head, share)
    write('ID List.csv', ['Proposal ID', 'Award Number'], list(dict.fromkeys((p, a) for p, a, *_ in PROJECTS)))
    write('Fund List.csv', ['Fund Code', 'Fund Description'], FUNDS)
    write('Org Map.csv', ['Department Code', 'Department Name', 'College Code', 'College Name'], ORG)
    tree, seen = [['UNIV', '', '', '', '', 'Example University'], ['', 'ACAD', '', '', '', 'Academic Affairs'], ['', '', 'COLL', '', '', 'Colleges']], set()
    for d, dn, c, cn in ORG:
        if c not in seen:
            tree.append(['', '', '', c, '', cn])
            seen.add(c)
        tree.append(['', '', '', '', d, dn])
    write('Department hierarchy example.csv', ['Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5', 'Description'], tree)


if __name__ == '__main__':
    main()
