#!/usr/bin/env python3
"""
Make made-up sample exports for the Research Administration Data Hub.

Everything here is invented: "Example University", its departments, people and award numbers.
Sponsor names are real public funding agencies, used only as realistic labels. No institutional
data is used or needed.

The files have the column names of the InfoEd and Oracle PPM presets, so they load like real exports:
  InfoEd_Awards.csv, InfoEd_Submissions.csv, Status_History.csv,
  Oracle_Expenditures.csv, Cost_Share.csv, Oracle_Projects.csv, Org_Map.csv, Fund_List.csv,
  Statuses.csv, Types.csv, Workflows.csv (the three tabs of the Statuses document)

Usage:
  python3 tools/make_sample_data.py --out sample-data --awards 250    # template size (~30k expenditure rows)
  python3 tools/make_sample_data.py --out /tmp/big --awards 1700 --target-exp 160000   # test-build size
"""
import argparse
import csv
import datetime as dt
import json
import os
import random

COLLEGES = [
    ('AS', 'College of Arts and Sciences', [('1100', 'Biology'), ('1110', 'Chemistry'), ('1120', 'Physics'), ('1130', 'Mathematics'),
                                            ('1140', 'Psychology'), ('1150', 'Geosciences'), ('1160', 'History')]),
    ('EN', 'College of Engineering', [('2100', 'Civil Engineering'), ('2110', 'Electrical Engineering'), ('2120', 'Mechanical Engineering'),
                                      ('2130', 'Computer Science'), ('2140', 'Materials Science')]),
    ('HS', 'College of Health Sciences', [('3100', 'Nursing'), ('3110', 'Kinesiology'), ('3120', 'Public Health'), ('3130', 'Community Health')]),
    ('ED', 'College of Education', [('4100', 'Curriculum and Instruction'), ('4110', 'Literacy'), ('4120', 'Educational Technology')]),
    ('BU', 'College of Business', [('5100', 'Economics'), ('5110', 'Management')]),
    ('RS', 'Research Centers', [('6100', 'Center for Water Studies'), ('6110', 'Center for Rural Health')]),
]
SPONSORS = [  # (sponsor, funding source, weight, typical program types)
    ('National Science Foundation', 'Federal', 18, ['Research-Basic', 'Research-Applied']),
    ('National Institutes of Health', 'Federal', 14, ['Research-Basic', 'Research-Applied', 'Research-Development']),
    ('Department of Energy', 'Federal', 6, ['Research-Applied', 'Research-Development']),
    ('Department of Education', 'Federal', 6, ['Instruction', 'Other Sponsored Activities']),
    ('National Aeronautics and Space Administration', 'Federal', 4, ['Research-Basic', 'Research-Applied']),
    ('Department of Agriculture', 'Federal', 4, ['Research-Applied']),
    ('Department of Defense', 'Federal', 3, ['Research-Applied', 'Research-Development']),
    ('Environmental Protection Agency', 'Federal', 2, ['Research-Applied']),
    ('State Department of Health', 'State', 5, ['Other Sponsored Activities', 'Research-Applied']),
    ('State Department of Commerce', 'State', 3, ['Other Sponsored Activities']),
    ('State Board of Education', 'State', 3, ['Instruction']),
    ('Example Community Foundation', 'Private', 3, ['Other Sponsored Activities', 'Instruction']),
    ('Regional Water Authority', 'Local', 2, ['Research-Applied']),
    ('Mountain Health Alliance', 'Private', 2, ['Research-Applied', 'Other Sponsored Activities']),
    ('Northwest Research Consortium', 'Federal Flow-Through', 5, ['Research-Basic', 'Research-Applied']),
    ('State University Partner', 'Federal Flow-Through', 4, ['Research-Applied']),
]
PRIMES = ['National Science Foundation', 'National Institutes of Health', 'Department of Energy']
FIRST = ['Alex', 'Jordan', 'Taylor', 'Morgan', 'Casey', 'Riley', 'Jamie', 'Avery', 'Quinn', 'Drew', 'Sam', 'Robin', 'Kai', 'Reese',
         'Skyler', 'Parker', 'Rowan', 'Emerson', 'Hayden', 'Sasha', 'Logan', 'Blair', 'Devon', 'Ellis']
LAST = ['Moreno', 'Patel', 'Okafor', 'Nguyen', 'Hughes', 'Brennan', 'Sato', 'Chen', 'Rivera', 'Larsen', 'Walsh', 'Kim', 'Diaz', 'Osei',
        'Fischer', 'Novak', 'Haddad', 'Lindqvist', 'Abara', 'Costa', 'Ivanova', 'Mbeki', 'Tanaka', 'Romero', 'Keller', 'Byrne']
CATEGORIES = [  # (category, share of direct)
    ('Salaries and Wages', 0.47), ('Fringe Benefits', 0.16), ('Subawards', 0.12), ('Supplies', 0.08), ('Participant Support', 0.05),
    ('Travel', 0.04), ('Equipment', 0.03), ('Other Direct Costs', 0.05)]
FA = 'Facilities and Administration'
INSTRUMENTS = ['Grant', 'Grant', 'Grant', 'Contract', 'Cooperative Agreement']
SUB_TYPES = ['New', 'New', 'Resubmission', 'Renewal', 'Supplement']

AWARD_HEADERS = ['Institution Number', 'Current Proposal Status', 'Project Title', 'Funding Source', 'Originating Sponsor/Scheme Name',
                 'Sponsor/Scheme Name', 'Associated Department - Proposal Primary', 'PI Full Name', 'Co-Principal Investigators', 'Program Type', 'Instrument Type',
                 'Award Increment Award Type', 'Awarded Increment Award Date', 'Award Increment Start Date', 'Award Increment End Date',
                 'Award Increment Total Sponsor Costs']
SUB_HEADERS = ['Institution Number', 'Current Proposal Status', 'Project Title', 'Funding Source', 'Originating Sponsor/Scheme Name',
               'Sponsor/Scheme Name', 'Associated Department - Proposal Primary', 'PI Full Name', 'Co-Principal Investigators', 'Program Type', 'Instrument Type',
               'Submission Type', 'Requested Increment Processed Date', 'Requested Increment Period Start Date',
               'Requested Increment Period End Date', 'Requested Increment Total Sponsor Costs']
EXP_HEADERS = ['Project Number', 'Award Number', 'Project Title', 'Expenditure Org Code', 'Fund Code', 'Expenditure Category', 'Period', 'Amount']
PROJ_HEADERS = ['Proposal Number', 'Award Number', 'Project Number', 'Project Title', 'Project Status', 'Award Department', 'Fund Code',
                'Project PI Full Name', 'Project Start Date', 'Project Completion Date', 'Project Close Date']
HISTORY_HEADERS = ['Proposal ID', 'Action Number', 'Action Type', 'Status', 'Sub-status', 'Status Date', 'Sequence']
DOC = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'statuses_sample.json')

TOPICS = ['Watershed', 'Soil Carbon', 'Rural Clinic', 'STEM Pathways', 'Battery Materials', 'Wildfire Smoke', 'Early Literacy', 'Sensor Networks',
          'Microbial Ecology', 'Bridge Monitoring', 'Teacher Preparation', 'Youth Mental Health', 'Quantum Devices', 'Snowpack', 'Food Security',
          'Workforce Training', 'Machine Learning', 'Pollinator Health', 'Telehealth', 'Grid Resilience', 'Aging in Place', 'Coding Bootcamp']
KINDS = ['Study', 'Program', 'Initiative', 'Project', 'Partnership', 'Network', 'Assessment', 'Lab']


def fy_of(d, start=7):
    return d.year + (1 if (start != 1 and d.month >= start) else 0)


def add_months(d, n):
    y, m = divmod(d.month - 1 + n, 12)
    return dt.date(d.year + y, m + 1, 1)


def month_end(d):
    return add_months(d, 1) - dt.timedelta(days=1)


def money(x):
    return f'{x:.2f}'


def us(d):
    return f'{d.month}/{d.day}/{d.year}'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='sample-data')
    ap.add_argument('--awards', type=int, default=420, help='number of awards (proposals with at least one increment)')
    ap.add_argument('--target-exp', type=int, default=20000, help='approximate expenditure rows')
    ap.add_argument('--through', default='2026-12-24', help='data-through date (yyyy-mm-dd)')
    ap.add_argument('--first-fy', type=int, default=2021)
    ap.add_argument('--seed', type=int, default=7)
    a = ap.parse_args()
    rnd = random.Random(a.seed)
    through = dt.date.fromisoformat(a.through)
    first = dt.date(a.first_fy - 1, 7, 1)
    os.makedirs(a.out, exist_ok=True)

    depts = [(code, name, cc) for cc, cn, ds in COLLEGES for code, name in ds]
    dept_w = [6 if cc == 'AS' else 5 if cc == 'EN' else 4 if cc == 'HS' else 2 for _, _, cc in depts]
    people = {}
    for code, _, _ in depts:
        people[code] = [f'{rnd.choice(FIRST)} {rnd.choice(LAST)}' for _ in range(rnd.randint(3, 8))]
    sp_w = [s[2] for s in SPONSORS]

    awards, subs, projects, exp, cost_share, history = [], [], [], [], [], []
    cr = random.Random(a.seed + 2)  # co-PIs
    hr = random.Random(a.seed + 1)  # its own stream, so the other files do not change

    def log(pid, num, typ, *steps):
        for st, sub, day in steps:
            history.append([pid, num, typ, st, sub, f'{min(day, through).isoformat()} {hr.randint(8, 16):02d}:{hr.randint(0, 59):02d}'])

    def review(pid, num, typ, start, done, first):
        """The statuses from an award or modification arriving to its being set up."""
        span = max(4, (done - start).days)
        cut = sorted(hr.sample(range(1, span), min(3, span - 1)))
        at = [start + dt.timedelta(days=x) for x in cut]
        while len(at) < 3:
            at.append(at[-1] if at else start)
        if first:
            log(pid, num, typ, ('Award in Review', 'Grants and Contracts Officer Review', start))
            if hr.random() < 0.5:
                log(pid, num, typ, ('Award in Review', hr.choice(['Waiting on Sponsor', 'Waiting on PI']), at[0]), ('Award in Review', 'Grants and Contracts Officer Review', at[1]))
            log(pid, num, typ, ('Award Setup', '', at[2]))
        else:
            log(pid, num, typ, ('Modification in Review', '', start))
            if hr.random() < 0.3:
                log(pid, num, typ, ('Modification Hold - Sponsor', '', at[0]), ('Modification in Review', '', at[1]))
            log(pid, num, typ, ('Modification Setup', '', at[2]))
        log(pid, num, typ, ('Awarded', '', done))
    next_id = 24000
    next_proj = 4100000
    days_span = (through - first).days
    award_ids = set()

    # Proposals: about 2.4 submissions per award; awarded ones get increments, projects and spending.
    n_props = int(a.awards * 2.4)
    for i in range(n_props):
        next_id += rnd.randint(1, 3)
        pid = str(next_id)
        sub_date = first + dt.timedelta(days=int(days_span * (rnd.random() ** 0.85)))
        if sub_date > through:
            sub_date = through - dt.timedelta(days=rnd.randint(0, 20))
        # Seasonal bumps around common deadlines.
        if rnd.random() < 0.25:
            sub_date = sub_date.replace(day=min(28, sub_date.day))
        sp, fsrc, _, ptypes = rnd.choices(SPONSORS, weights=sp_w)[0]
        prime = rnd.choice(PRIMES) if fsrc == 'Federal Flow-Through' else sp
        dcode, dname, cc = rnd.choices(depts, weights=dept_w)[0]
        pi = rnd.choice(people[dcode])
        others = sorted({x for p in people.values() for x in p} - {pi})
        co_pis = '; '.join(cr.sample(others, cr.choice([0, 0, 0, 1, 1, 2, 3])))
        ptype = rnd.choice(ptypes)
        title = f'{rnd.choice(TOPICS)} {rnd.choice(KINDS)}'
        years = rnd.choice([1, 1, 2, 3, 3, 4, 5])
        size = rnd.lognormvariate(11.6, 1.0)
        req_total = round(min(size * years, 6_000_000), -2)
        start = add_months(sub_date, rnd.randint(3, 8))
        end = add_months(start, 12 * years) - dt.timedelta(days=1)
        dept_text = f'{dcode} {dname}'
        age = (through - sub_date).days
        awarded = rnd.random() < (0.42 if age > 240 else 0.30 * age / 240)
        status_text = 'Awarded' if awarded else ('Submitted to Sponsor' if age < 200 else rnd.choice(['Not Funded', 'Not Funded', 'Withdrawn']))
        log(pid, '', 'New', ('Proposal in Development', '', sub_date - dt.timedelta(days=hr.randint(10, 60))), ('Ready to Submit', '', sub_date - dt.timedelta(days=hr.randint(1, 5))), ('Submitted to Sponsor', '', sub_date))
        if status_text in ('Not Funded', 'Withdrawn'):
            log(pid, '', 'New', (status_text, '', sub_date + dt.timedelta(days=hr.randint(60, 199))))
        subs.append([pid, status_text, title, fsrc, prime, sp, dept_text, pi, co_pis, ptype, rnd.choice(INSTRUMENTS), rnd.choice(SUB_TYPES),
                     us(sub_date), us(start), us(end), money(req_total)])
        if not awarded or len(award_ids) >= a.awards:
            continue
        award_ids.add(pid)
        award_date = sub_date + dt.timedelta(days=rnd.randint(45, 220))
        if award_date > through:
            continue
        start = max(start, dt.date(award_date.year, award_date.month, 1))
        inst = rnd.choice(INSTRUMENTS)
        # Increments: initial + yearly continuations, a supplement now and then, sometimes a no-cost extension.
        per_year = round(req_total / years * rnd.uniform(0.8, 1.0), -2)
        incs = []
        inc_start = start
        for y in range(years):
            d_aw = award_date if y == 0 else add_months(inc_start, -1) + dt.timedelta(days=rnd.randint(0, 20))
            if d_aw > through:
                break
            inc_end = add_months(inc_start, 12) - dt.timedelta(days=1)
            incs.append(('Initial' if y == 0 else 'Continuation', d_aw, inc_start, inc_end, per_year))
            inc_start = inc_end + dt.timedelta(days=1)
        if incs and rnd.random() < 0.12:
            s_date = incs[-1][1] + dt.timedelta(days=rnd.randint(30, 150))
            if s_date <= through:
                incs.append(('Supplement', s_date, incs[-1][2], incs[-1][3], round(per_year * rnd.uniform(0.05, 0.3), -2)))
        last_end = max(x[3] for x in incs) if incs else end
        nce_date = last_end - dt.timedelta(days=rnd.randint(10, 60))
        if incs and rnd.random() < 0.18 and nce_date <= through:
            new_end = add_months(last_end, 12) - dt.timedelta(days=1)
            incs.append(('No Cost Extension', nce_date, last_end + dt.timedelta(days=1), new_end, 0.0))
            last_end = new_end
        pi_now = pi
        for k, (atype, d_aw, s, e, amt) in enumerate(incs):
            if k > 0 and rnd.random() < 0.01:
                pi_now = rnd.choice(people[dcode])
            awards.append([pid, 'Awarded', title, fsrc, prime, sp, dept_text, pi_now, '; '.join(x for x in co_pis.split('; ') if x and x != pi_now), ptype, inst,
                           atype, us(d_aw), us(s), us(e), money(amt)])
        if not incs:
            continue
        budget = sum(x[4] for x in incs)
        first_start = min(x[2] for x in incs)
        oracle_award = f'EX{next_id:06d}'
        # Projects: one main project, sometimes a second, sometimes a cost share project.
        nproj = 1 + (rnd.random() < 0.25)
        shares = [1.0] if nproj == 1 else [0.7, 0.3]
        projs = []
        for j in range(nproj):
            next_proj += rnd.randint(1, 9)
            projs.append((str(next_proj), shares[j], False))
        if rnd.random() < 0.15:
            next_proj += rnd.randint(1, 9)
            projs.append((str(next_proj), 0.0, True))
        closed = last_end < through - dt.timedelta(days=rnd.randint(90, 200))
        pace = rnd.choice([0.55, 0.75, 0.9, 0.97, 1.0, 1.0, 1.02])  # final share of budget spent
        for pnum, share, is_cs in projs:
            fund = 'CS100' if is_cs else rnd.choice(['FD210', 'FD220', 'FD230', 'FD240'])
            p_status = 'Closed' if closed else 'Approved'
            if rnd.random() < 0.01:
                p_status = 'Cancelled'
            close_date = us(last_end + dt.timedelta(days=rnd.randint(60, 120))) if closed else ''
            projects.append([pid, oracle_award, pnum, title + (' (cost share)' if is_cs else ''), p_status, dept_text, fund, pi,
                             us(first_start), us(last_end), close_date])
            # Monthly spending from start to min(end, through).
            months = []
            m = dt.date(first_start.year, first_start.month, 1)
            last_m = dt.date(min(last_end, through).year, min(last_end, through).month, 1)
            while m <= last_m:
                months.append(m)
                m = add_months(m, 1)
            if not months:
                continue
            total_months = max(1, (last_end.year - first_start.year) * 12 + last_end.month - first_start.month + 1)
            pool = (budget * share * pace) if not is_cs else budget * rnd.uniform(0.05, 0.2)
            rate = rnd.choice([0.0, 0.26, 0.42, 0.42, 0.45, 0.48]) if fsrc != 'Federal' else rnd.choice([0.42, 0.45, 0.48])
            direct_pool = pool / (1 + rate) if not is_cs else pool
            per_month = direct_pool / total_months
            for m in months:
                cats = rnd.sample(CATEGORIES, k=rnd.randint(2, 5))
                tot_share = sum(c[1] for c in cats)
                direct = 0.0
                for cat, sh in cats:
                    amt = round(per_month * sh / tot_share * rnd.uniform(0.6, 1.4), 2)
                    if rnd.random() < 0.02:
                        amt = -round(abs(amt) * rnd.uniform(0.1, 0.5), 2)  # a credit
                    direct += amt
                    exp.append([pnum, oracle_award, title, dcode, fund, cat, m.strftime('%b-%y'), money(amt)])
                if rate and not is_cs:
                    exp.append([pnum, oracle_award, title, dcode, fund, FA, m.strftime('%b-%y'), money(round(direct * rate, 2))])
        # Statuses: each increment is reviewed, set up and awarded; the last one of an open award may still be under way.
        waiting = not closed and hr.random() < 0.08
        for k, inc in enumerate(incs):
            start_rev = max(inc[1] - dt.timedelta(days=hr.randint(8, 45)), sub_date + dt.timedelta(days=2))
            review(pid, str(k + 1), inc[0], start_rev, max(inc[1], start_rev), k == 0)
        if waiting:
            day = max(through - dt.timedelta(days=hr.randint(1, 70)), incs[-1][1] + dt.timedelta(days=1))
            if day <= through:
                log(pid, str(len(incs) + 1), hr.choice(['Continuation', 'Supplement', 'No Cost Extension']), hr.choice([('Modification in Review', '', day), ('Modification in Review', 'General Counsel Review', day),
                    ('Modification Hold - Sponsor', '', day), ('Modification Setup', '', day)]))
        if closed:
            end_day = min(last_end + dt.timedelta(days=hr.randint(60, 150)), through)
            log(pid, '', '', ('Closeout in Progress', '', last_end), ('Closed', '', max(end_day, last_end)))

    # Scale expenditure rows toward the target by duplicating with new project numbers if needed (big test builds).
    if len(exp) < a.target_exp and exp:
        base = list(exp)
        k = 0
        while len(exp) < a.target_exp:
            r = list(base[k % len(base)])
            r[0] = str(int(r[0]) + 5_000_000 * (1 + k // len(base)))
            exp.append(r)
            k += 1
        # Projects for the duplicated numbers, so they link to their awards.
        proj_by = {p[2]: p for p in projects}
        extra = {}
        for r in exp[len(base):]:
            if r[0] not in extra:
                orig = str(int(r[0]) % 5_000_000) if int(r[0]) >= 5_000_000 else r[0]
                src = proj_by.get(orig)
                if src:
                    extra[r[0]] = [src[0], src[1], r[0]] + src[3:]
        projects.extend(extra.values())

    def write(name, headers, rows):
        with open(os.path.join(a.out, name), 'w', newline='', encoding='utf-8') as fh:
            w = csv.writer(fh)
            w.writerow(headers)
            w.writerows(rows)

    # Cost share is its own file: the cost share projects leave the sponsored spending file.
    cost_share.extend([x for x in exp if x[4] == 'CS100'])
    exp[:] = [x for x in exp if x[4] != 'CS100']
    history.sort(key=lambda x: (x[0], x[5]))
    count = {}
    for x in history:
        count[x[0]] = count.get(x[0], 0) + 1
        x.append(count[x[0]])
    doc = json.load(open(DOC, encoding='utf-8'))

    awards.sort(key=lambda r: (r[0], dt.datetime.strptime(r[12], '%m/%d/%Y')))
    write('InfoEd_Awards.csv', AWARD_HEADERS, awards)
    write('InfoEd_Submissions.csv', SUB_HEADERS, subs)
    write('Status_History.csv', HISTORY_HEADERS, history)
    write('Cost_Share.csv', EXP_HEADERS, cost_share)
    for tab in ('Statuses', 'Types', 'Workflows'):
        write(tab + '.csv', doc[tab][0], doc[tab][1:])
    write('Oracle_Expenditures.csv', EXP_HEADERS, exp)
    write('Oracle_Projects.csv', PROJ_HEADERS, projects)
    write('Org_Map.csv', ['Department Code', 'Department Name', 'College Code', 'College Name'],
          [[code, name, cc, cn] for cc, cn, ds in COLLEGES for code, name in ds])
    write('Fund_List.csv', ['Fund Code', 'Fund Description'],
          [['FD210', 'Federal Grants'], ['FD220', 'State Grants'], ['FD230', 'Private Grants'], ['FD240', 'Contracts'], ['CS100', 'Cost Share - Institutional Match']])
    print(f'awards rows {len(awards)} ({len(award_ids)} awards), submissions {len(subs)}, projects {len(projects)}, expenditures {len(exp)}, cost share {len(cost_share)}, statuses {len(history)}')


if __name__ == '__main__':
    main()
