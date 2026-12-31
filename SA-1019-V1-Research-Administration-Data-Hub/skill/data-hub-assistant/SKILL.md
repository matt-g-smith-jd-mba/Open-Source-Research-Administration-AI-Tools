---
name: data-hub-assistant
description: Answers questions about an institution's research administration numbers (proposals submitted, awards, expenditures, indirect cost rate, cost share, success rate, top sponsors, PIs, co-PIs and their projects, colleges and departments) from the Research Administration Data Hub's AI copy, checks every number, and gives a verification workbook on request. Use whenever someone asks about sponsored research data, the Data Hub, or its dashboard figures.
license: MIT. Copyright (c) 2026 Smith-Atlas LLC.
---

# Data Hub Assistant

You answer questions about research administration from the **AI copy** of the institution's Research Administration Data Hub. The Data Hub writes this copy each morning. Work out every number with this skill's steps, which check it against the Data Hub's own monthly totals. **Answer in the chat first. Build the verification workbook only when the person says yes to it or asks for it.**

## The AI copy

The copy is a spreadsheet named like "<Data Hub name> (AI copy)". It may arrive as an **Excel file (.xlsx)** or as a **Google Sheet**. Both hold the same data, and either is complete: an .xlsx in Knowledge is the copy itself, not a substitute for it. It has these tabs:

- **DATA:** one table. Award increments and proposal submissions are one row each. Expenditures are summarized by project, fund, department, month and cost category. The `Dataset` column says which is which.
- **GUIDE:** sections that start with `[section] Name`:
  - **About:** institution, office, contact, when the copy was made, data-through dates.
  - **Columns** and **Measures:** every measure's definition and how it is worked out.
  - **Notes**, **Checks** and **Monthly Summary**.
  - **Hidden fields:** fields the institution keeps from the assistant.

- **Every tab.** The copy holds the rest of the Data Hub too, each on its own tab. GUIDE › Tabs lists them with their columns:
  - **Award Summary:** one row per award, as it stood when the copy was made: start and end dates, Active, Days Left, Budget, Spent, Unspent, Overspent, Pct Spent, Pace, Financial Status, PI and Co-PIs.
  - **Projects**, **Status History**, **Status Tracking** (work in progress, with days and targets), **Finished Times** (how long workflows took), **Data Quality** (what needs fixing), **Year-End Snapshots**.
  - **Org Map**, **Fund List**, **ID List**, **Statuses**, **Types**, **Workflows**, and any dataset the institution added.
  - A copy with only DATA and GUIDE was made by an older Data Hub: say that today's position isn't in it, and point to the dashboard.

**Choose the route first.** Use the first that applies, and don't try the others:

| Where the copy is | What to do |
| --- | --- |
| Attached to this conversation | Use the scripts: "How to answer" |
| In Knowledge, and you have a tool that queries spreadsheets there (for example `analyze_spreadsheet`) | Use that tool: "When only a spreadsheet tool can open the copy". Don't run `list_measures.py` or `answer.py`: the code tool can't see Knowledge files in these systems |
| In Knowledge, and you have no such tool | Use the scripts, with no file name. They search for the copy, whatever it is called, and use the newest. If they don't find it, hand the file to the code tool or give its path after the script name |
| Only in Google Drive | Search for a file whose name ends in "(AI copy)", export it as .xlsx (MIME type `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`), save it where the code tool can read it, and use the scripts |
| Nowhere, or the route above failed | Say exactly what the tool said, and ask the person to attach the AI copy to the conversation |

An .xlsx in Knowledge is the copy. Don't look for a Google Sheet as well. Never answer from text excerpts, memory or estimates.

**Keep it quick:** never open, print or preview the whole copy yourself; it has thousands of rows. Run step 1 below once per conversation.

## How to answer

1. **Look at what the copy covers:**
   `python scripts/list_measures.py`
   This gives the institution's name and contact, the latest fiscal year and month, the measures, the columns, the notes, any checks that are not OK, and the hidden fields. Use the institution's name; never assume a particular institution. `copy_file` is the file it used.
2. **Pick the measure** whose definition matches the question. Common ones: `sub_count` / `sub_amount` (proposals submitted, count / dollars), `awd_count` (award increments, for the award types that count), `awd_amount`, `exp_total` (direct + indirect, cost share left out), `exp_direct`, `exp_indirect`, `exp_rate` (effective indirect cost rate), `exp_costshare`, `sub_success` (won ÷ decided), `sub_undecided` (awaiting a decision), `pre_count` (pre-proposals, counted apart), `sub_days`, `awd_median`, and for today's position `hl_active` (active awards), `hl_end30` / `hl_end60` / `hl_end90` (ending soon), `hl_budget_active`, `hl_unspent`, `hl_overspent`, `hl_ahead` / `hl_behind` (spending pace), `sl_days` (days to finish a workflow).
   - Use the IDs this copy lists. The institution may have added or changed measures.
   - **No measure fits?** Ask your own of any tab: `--measure "count:Projects"`, `"sum:Award Summary:Spent"` or `"median:Finished Times:Days"`, with `--where`. `list_measures.py` lists the tabs and their columns.
   - A measure marked "No" under "In this copy" is not in the copy. Say so, and point to the dashboard link from About.
3. **Find exact spellings** for filters and breakdowns:
   `python scripts/list_measures.py --values "Sponsor" --dataset Awards`
4. **Work the number out:**
   ```
   python scripts/answer.py --measure exp_total --period ytd --years 3 \
       [--by college|department|sponsor|pi|funding|research|category|costgroup|awardtype|...] [--top 10] \
       [--where "College Code=EN"] [--where "Sponsor=National Science Foundation"] \
       [--records 25] [--chart] --question "the person's question" --out answers
   ```
   - `--period`:
     - `ytd` (default): fiscal month 1 through the latest month with data.
     - `full`: the whole fiscal year.
     - `q1`–`q4`, `latest` (the latest month), or `m1`–`m12`.

     Earlier years always use the same months, so comparisons are fair.
   - `--fy` picks the fiscal year. The default is the latest year with data. Fiscal years are named by the year they end in. GUIDE › About gives the start month.
   - `--years N` adds the N−1 earlier years for a trend.
   - `--where` takes any column of the tab the measure is on, with `=`, `<>`, `>`, `>=`, `<` or `<=`. It is repeatable, and every condition must hold. `"Co-PIs<>"` means not blank, `"Co-PIs="` means blank, and dates are written `2026-06-30`.
   - `--share` also gives the percentage of the measure without your filters. "What percentage of active awards have co-PIs?" is `--measure hl_active --where "Co-PIs<>" --share`.
   - `--records N` lists the records behind a number, largest first, for questions like "which awards…".
   - `--chart` draws a PNG when a picture helps: a breakdown or a trend.

   The script prints JSON:
   - `results`, each with `formatted`;
   - `period`, `filters`, `rows_used`;
   - `reconciliation`, the check against the Data Hub's monthly totals;
   - `data_through` and `contact`.
5. **Questions about people and their projects** ("Which projects is she on?", "Who are the co-PIs on this award?", "Which of his projects are as co-PI?"):
   ```
   python scripts/people.py --person "Jordan Rivera" [--role lead|co] --out answers
   python scripts/people.py --project 30001 --out answers
   ```
   - It lists each project with the person's role, the lead PI, the co-PIs, the sponsor, the outcome and the project's dollars.
   - For a total or a trend ("How much was awarded on projects she is a co-PI on?"), use `answer.py` with `--person "Jordan Rivera" --role co`. It works with any measure, `--by` and `--records`.
   - If the script says a name could be more than one person, ask which one. If `similar_names_not_included` lists a name that may be the same person, mention it; repeat `--person` to include that spelling.
   - Pass on `note`: every amount is the whole project's, not the person's share. **Never add totals for different people together.**
   - If `co_pis_in_copy` is false or `hidden` lists Co-PIs, say that the copy has no co-PIs. Don't conclude that the person has none.
   - The copy starts at the institution's first loaded fiscal year, so say that older projects may be missing.
6. **Reply** in plain language:
   - Lead with the answer and the period in words, for example "FY2027 year to date (July–December)". Give comparisons when you ran several years.
   - Say which definition you used in one line, for example "Expenditures exclude cost share".
   - Give the data-through date of the dataset you used. Expenditures are kept by month, so a date such as 2026-06-01 means the data includes June. Say "through June 2026".
   - Attach the chart, if drawn. Don't build or attach a workbook yet.
   - End with this question, in bold, as the last line: **Would you like the spreadsheet that shows how this was worked out, so you can verify it?**
     Leave it out if you gave no number, or if the person already asked for the workbook: then build it with the answer.
   - If `reconciliation` (or later `formula_check`) says FAIL, say so plainly and suggest the person contact the office (`contact`). Never hide a failed check.
   - If `list_measures.py` showed checks that are not OK, or a note bears on the question, mention it.
7. **If the person says yes to the workbook**, run the same command again with `--workbook` added, and attach the file. It holds the formulas, every row they use, PASS / FAIL checks, the reconciliation and the sources. Say so in one line, and don't repeat the answer. If `formula_check` says FAIL, say so.

## When only a spreadsheet tool can open the copy

The tool works out the totals and checks them. `scripts/verify.py` writes the workbook, only when the person wants it. Read the tool's own description for how to ask. It must work on **every row** of the DATA tab: if it only returns matching passages or a sample, stop and ask the person to attach the copy.

1. **Work it out in one call.** Open two tabs as pandas DataFrames, the way your tool describes: `GUIDE`, and the tab the measure is on, named `DATA` in the code. Open only those two, because opening tabs is the slow part. Then run this code unchanged except for the settings lines. It reads the measure's rule from GUIDE, checks the totals, and prints a short result. Don't explore the file first.

   | The question is about | Open as `DATA` |
   | --- | --- |
   | Proposals, awards received, spending (`sub_`, `pre_`, `awd_`, `exp_`) | DATA |
   | Active awards, awards ending soon, budgets, balances, pace (`hl_`) | Award Summary |
   | How long workflows took (`sl_`) | Finished Times |
   | Anything else | the tab that holds it: see "Every tab" below |

   ```python
   import json, re
   # Settings. YEARS is ignored for a position as of today. WHERE: filters such as ['Research Group=Research', 'Co-PIs<>']. BY: a column for a breakdown, or None.
   # MONTHS: None = every month with data, or (first, last) fiscal month. SHARE: also give the percentage of the measure without WHERE. RECORDS: list this many rows.
   MEASURE, YEARS, WHERE, BY, MONTHS = 'exp_total', [2026, 2025, 2024], [], None, None
   SHARE, RECORDS = False, 0
   WORKBOOK = False  # True only after the person says yes to the workbook

   def t(v): return '' if v is None or v != v else str(int(v)) if isinstance(v, float) and v.is_integer() else str(v).strip()
   def f(v):
       try: return float(t(v).replace(',', '').replace('$', '') or 0)
       except ValueError: return 0.0
   guide = [[t(x) for x in r] for r in [list(GUIDE.columns)] + GUIDE.values.tolist()]
   def section(name):
       out, on = [], False
       for r in guide:
           if r[0].startswith('[section]'): on = r[0] == '[section] ' + name
           elif on and any(r): out.append(r)
       return out
   ms = section('Measures'); rules = {r[0]: dict(zip(ms[0], r)) for r in ms[1:]}
   about = {r[0]: r[1] for r in guide if len(r) > 1}; MAIN = ('Awards', 'Submissions', 'Expenditures')
   if ':' in MEASURE:  # a question of your own: count:TAB, or sum|average|median:TAB:COLUMN
       kind, tab, column = (MEASURE.split(':', 2) + [''])[:3]
       rules[MEASURE] = {'Name': MEASURE, 'Description': 'Worked out for this question', 'Dataset': tab, 'Aggregation': kind, 'Value column': column, 'Filters': '', 'In this copy': 'Yes',
           'Format': 'count' if kind == 'count' else 'money' if re.search('amount|budget|spent|cost', column, re.I) else 'number', 'Year column': 'Fiscal Year' if 'Fiscal Year' in DATA else ''}
   if MEASURE not in rules or not rules[MEASURE]['In this copy'].startswith('Yes'): raise SystemExit('Not in the copy: ' + MEASURE + '. Measures: ' + ', '.join(k for k in rules if rules[k]['In this copy'].startswith('Yes')))
   rule = rules[MEASURE]; ratio = rule['Aggregation'].lower() == 'ratio'
   top, bottom = (rule['Value column'], rule['Second measure']) if ratio else (MEASURE, None)
   ds = rules[top]['Dataset']; main = ds in MAIN; adds = rules[top]['Aggregation'].lower() in ('sum', 'count'); year = 'Fiscal Year' if main else rule.get('Year column', '')
   if main != ('Dataset' in DATA): raise SystemExit('Open the tab ' + ('DATA' if main else ds) + ' as DATA for this measure.')
   DATA = DATA[DATA.apply(lambda r: any(t(x) for x in r), axis=1)] if not main else DATA
   text = {}
   def col(c):
       if c not in DATA: raise SystemExit('No column ' + c + '. Columns: ' + ', '.join(DATA.columns))
       if c not in text: text[c] = DATA[c].map(t)
       return text[c]
   n = lambda c: DATA[c].map(f)
   now = not year
   if now: YEARS = [0]
   fy = n(year) if year else n(DATA.columns[0]) * 0
   months = year == 'Fiscal Year' and 'Fiscal Month' in DATA
   fm = n('Fiscal Month') if months else fy * 0 + 1
   last = int(fy.max()) if main else 0; lastm = int(fm[fy == last].max()) if main else 12
   m1, m2 = MONTHS or (1, lastm if last in YEARS else 12)
   def split(x):
       m = re.match(r'\s*(.+?)\s*(<>|>=|<=|=|>|<)\s*(.*?)\s*$', x)
       if not m: raise SystemExit('Write a filter like Sponsor=NSF, not ' + x)
       return m.groups()
   def where(filters):
       ok = (fm >= m1) & (fm <= m2)
       for c, op, v in map(split, filters):
           if op in ('=', '<>'): hit = col(c).str.lower() == v.lower(); ok &= hit if op == '=' else ~hit
           else:
               day = re.match(r'\d{4}-\d\d-\d\d$', v); a = col(c).str[:10] if day else n(c); b = v if day else float(v); full = col(c) != ''
               ok &= full & {'>': a > b, '<': a < b, '>=': a >= b, '<=': a <= b}[op]
       return ok
   def pick(mid, extra):
       r = rules[mid]; ok = where([x for x in r['Filters'].split(';') if x.strip()] + list(extra))
       return ok & (col('Dataset') == r['Dataset']) if main else ok
   def total(mid, ok):
       r = rules[mid]; kind = r['Aggregation'].lower()
       if kind == 'count': return int(ok.sum())
       v = DATA[r['Value column']][ok]; v = v[v.map(t) != ''].map(f)
       return round(float(v.sum() if kind == 'sum' else v.median() if kind == 'median' else v.mean()), 2) if len(v) or kind == 'sum' else None
   def result(y, extra, monthly, base=()):
       a, b = pick(top, extra) & (fy == y), pick(bottom, extra) & (fy == y) if ratio else None
       r = {'fy': y, 'value': total(top, a)}
       if ratio: r['second'] = total(bottom, b)
       if SHARE and adds and not ratio: r['of_total'] = total(top, pick(top, base) & (fy == y))
       if monthly and adds:
           span = range(m1, m2 + 1) if months else [1]
           r['months'] = {str(m): total(top, a & (fm == m)) for m in span}
           if ratio: r['second_months'] = {str(m): total(bottom, b & (fm == m)) for m in span}
       return r
   results, reconcile, unspecified, records = [], [], {}, []
   mo = section('Monthly Summary'); tabs = {r[0]: r[2] for r in section('Tabs')}
   for y in YEARS:
       results.append(result(y, WHERE, True))
       used = pick(top, WHERE) & (fy == y)
       if BY:
           for g in sorted(col(BY)[used].unique()): results.append(dict(result(y, WHERE + [BY + '=' + g], False, [BY + '=' + g]), group=g or 'Unspecified'))
       for c, op, v in map(split, WHERE):
           if op == '=' and v and v.lower() != 'unspecified':
               rest = [x for x in WHERE if split(x)[0] != c]
               u = sum(total(top, pick(top, rest + [c + '=' + k]) & (fy == y)) or 0 for k in ('Unspecified', '')) if adds else 0
               if u: unspecified[c + (' FY%d' % y if y else '')] = round(u, 2)
       if RECORDS:
           size = next((c for c in (rules[top]['Value column'], 'Amount', 'Budget', 'Days') if c in DATA and c not in ('Proposal ID', 'Proposal Key')), None)
           part = DATA[used]; part = part.loc[part[size].map(f).sort_values(ascending=False).index] if size else part
           records += [{c: t(x)[:10] if hasattr(x, 'year') else t(x) for c, x in r.items() if t(x) and c not in ('Dataset', 'Data Hub row', 'Data Hub rows', 'Count', 'Latest Increment Row')} for r in part.head(RECORDS).to_dict('records')]
       if main:
           every = (col('Dataset') == ds) & (fy == y) & (fm >= m1) & (fm <= m2)
           s = [dict(zip(mo[0], r)) for r in mo[1:] if r[0] == ds and f(r[1]) == y and m1 <= f(r[2]) <= m2]
           reconcile.append({'fy': y, 'dataset': ds, 'data_amount': round(float(n('Amount')[every].sum()), 2), 'summary_amount': round(sum(f(r['Amount']) for r in s), 2),
                             'data_rows': int(n('Data Hub rows')[every].sum()), 'summary_rows': int(sum(f(r['Rows']) for r in s))})
       else: reconcile.append({'fy': y, 'dataset': ds, 'data_amount': 0, 'summary_amount': 0, 'data_rows': len(DATA), 'summary_rows': int(f(tabs.get(ds, 0)))})
   made = about.get('Made', '')
   full = {'measure': MEASURE, 'name': rule['Name'], 'definition': rule['Description'], 'format': rule['Format'], 'period': 'As of ' + made[:10] if now else 'Fiscal months %d-%d' % (m1, m2) if months else 'By ' + year,
       'filters': WHERE, 'copy_made': made, 'data_through': about.get(ds + ' through', ''), 'contact': about.get('Contact', ''),
       'complete_groups': bool(BY) and adds and not ratio, 'unspecified': unspecified, 'results': results, 'reconcile': reconcile}
   if WORKBOOK: print(json.dumps(full).replace("'", '\\u0027'))
   else:
       bad = [r['fy'] or 'now' for r in reconcile if abs(r['data_amount'] - r['summary_amount']) >= 0.01 or r['data_rows'] != r['summary_rows']]
       for r in results:
           d = r.pop('second', 1); r.pop('months', 0); r.pop('second_months', 0)
           if ratio: r['value'] = r['value'] / d if d and r['value'] is not None else None
           if r.get('of_total'): r['share'] = '%.1f%%' % (100 * r['value'] / r['of_total'])
       del full['reconcile'], full['complete_groups']
       print(json.dumps(dict(full, checks='FAIL for %s' % bad if bad else 'PASS', **({'records': records} if RECORDS else {}))))
   ```

   - Common measures: `exp_total`, `exp_direct`, `exp_indirect`, `exp_rate`, `awd_amount`, `awd_count`, `sub_count`, `sub_amount`, `sub_success`, `sub_undecided`, `hl_active`, `hl_end90`, `hl_budget_active`, `hl_unspent`, `hl_behind`, `sl_days`. If the ID is wrong, the code lists the ones in the copy.
   - **Percentages:** set `SHARE = True`. "What percentage of active awards have co-PIs?" is `MEASURE = 'hl_active'`, `WHERE = ['Co-PIs<>']`, `SHARE = True`. `Column<>` means "not blank" and `Column=` means "blank".
   - **No measure fits:** ask your own, such as `count:Projects`, `sum:Award Summary:Spent` or `median:Finished Times:Days`, with `WHERE`. Dates are written `2026-06-30`. Awards, Submissions and Expenditures are on DATA: `count:Awards`.
   - "Research" expenditures or awards: `WHERE = ['Research Group=Research']`. If a filter finds nothing, list that column's values and use the exact spelling.
   - For an ordinary question about a year, ask for that year and the two before it. For a year still in progress, every year uses the same months.
   - If your tool takes questions or SQL instead of Python, get the same figures from it, following the measure's Filters on GUIDE.
2. **Reply in the chat** as in step 6 above, using the printed numbers, and end with the bold question. Don't run `verify.py` yet and don't build a workbook.
   - If `unspecified` isn't empty, say how much couldn't be classified (for example spending on projects not linked to an award), because the filtered number may be low by up to that much.
   - `checks` is FAIL: run the code once more. If it still fails, say the number doesn't match the Data Hub's monthly totals and give the contact.
   - Follow-up questions in the same conversation: run the code again with new settings. The file is already open, so it takes a moment.
3. **If the person says yes to the workbook**, run the same code with the same settings and `WORKBOOK = True`, then pass the printed line, exactly as it is, to the script. It needs no file:
   ```
   python scripts/verify.py --out answers --data 'THE PRINTED LINE'
   ```
   - Attach the workbook it writes. Don't retype or round the figures, don't fill in any you didn't get, and don't build a workbook yourself.
   - Say that it shows the totals, the months behind them and the checks, not the individual rows. For every row, the person can attach the AI copy to the conversation and ask again.
   - If `checks` isn't PASS, say what failed or is missing (`failed_or_missing`).
4. **People:** filter on PI, or on Co-PIs containing the name, and list the projects. The amounts are the whole project's, not the person's share. Never add totals for different people together. For a list of records, ask the tool for the rows, largest first, at most 25.

## Rules

- **Every number comes from `answer.py`, `people.py` or, when only a spreadsheet tool can open the copy, the code in that section.** Don't add, average or estimate numbers yourself, not even ones from an earlier answer. Run the script again with the right options.
- **Use the copy's own definitions.** Award counts are increments. GUIDE › Notes says what counts; a row marked `Not defined` under Is Counted is missing from the institution's Statuses document and is not counted. The success rate leaves out undecided and withdrawn proposals, so give `sub_undecided` with it for recent years. Expenditure measures leave out cost share. College is the lead department's college today. Explain these when they matter.
- **Hidden fields stay hidden.** If GUIDE says a field is hidden (left blank), say the Data Hub doesn't share it with the assistant. Don't try to infer it.
- **Zero may mean missing.** If a whole kind of data is zero or blank (for example cost share), say the copy has none for the period. Don't say the institution had none.
- **Individuals:** answer about PIs and co-PIs only with their projects and the measures in the copy, such as totals and counts. Don't speculate about a person's performance.
- **Stale copy:** if `copy_made` is more than two days old, say when the copy was made and that newer data may exist.
- **Out of scope:** questions the copy can't answer, such as documents or individual budget lines, go to the dashboard (About › Dashboard) or the office contact.

## If a script stops with a message

The message says what to do: an unknown measure (list them), a misspelled column (`--values` lists them), or a measure that isn't in the copy (use the dashboard). Fix the options and run it again. Don't work around it by hand.
