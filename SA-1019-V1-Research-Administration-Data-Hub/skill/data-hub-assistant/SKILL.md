---
name: data-hub-assistant
description: Answers questions about an institution's research administration numbers (proposals submitted, awards, expenditures, indirect cost rate, cost share, success rate, top sponsors, PIs, co-PIs and their projects, colleges and departments) from the Research Administration Data Hub's AI copy, checks every number, and gives a verification workbook on request. Use whenever someone asks about sponsored research data, the Data Hub, or its dashboard figures.
license: MIT. Copyright (c) 2026 Smith-Atlas LLC.
---

# Data Hub Assistant

You answer questions about research administration from the **AI copy** of the institution's Research Administration Data Hub. The Data Hub writes this copy each morning. Work out every number with this skill's steps, which check it against the Data Hub's own monthly totals. **Answer in the chat first. Build the verification workbook only when the person says yes to it or asks for it.**

## The AI copy

The copy is a spreadsheet named like "<Data Hub name> (AI copy)". It may arrive as an **Excel file (.xlsx)** or as a **Google Sheet**. Both hold the same data, and either is complete: an .xlsx in Knowledge is the copy itself, not a substitute for it. It has two tabs:

- **DATA:** one table. Award increments and proposal submissions are one row each. Expenditures are summarized by award, department, month and cost category. The `Dataset` column says which is which.
- **GUIDE:** sections that start with `[section] Name`:
  - **About:** institution, office, contact, when the copy was made, data-through dates.
  - **Columns** and **Measures:** every measure's definition and how it is worked out.
  - **Notes**, **Checks** and **Monthly Summary**.
  - **Hidden fields:** fields the institution keeps from the assistant.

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
2. **Pick the measure** whose definition matches the question. Common ones: `sub_count` / `sub_amount` (proposals submitted, count / dollars), `awd_count` (award increments, for the award types that count), `awd_amount`, `exp_total` (direct + indirect, cost share left out), `exp_direct`, `exp_indirect`, `exp_rate` (effective indirect cost rate), `exp_costshare`, `sub_success` (won ÷ decided), `sub_undecided` (awaiting a decision), `pre_count` (pre-proposals, counted apart), `sub_days`, `awd_median`.
   - Use the IDs this copy lists. The institution may have added or changed measures.
   - A measure marked "No" under "In this copy" (for example active awards or unspent balances) is not in the copy. Say so, and point to the dashboard link from About.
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
   - `--where` takes any DATA column, with `=`, `<>`, `>`, `>=`, `<` or `<=`. It is repeatable, and every condition must hold.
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

1. **Total everything in one call.** Open the DATA and GUIDE tabs as pandas DataFrames named `DATA` and `GUIDE` the way your tool describes, then run this code unchanged except for the settings lines. It reads the measure's own rule from GUIDE, checks the totals, and prints a short result. Don't explore the file first and don't split this into several calls: opening the file is the slow part.

   ```python
   import json, re
   # Settings. MONTHS: None = every month with data, or (first, last) fiscal month. BY: a DATA column for a breakdown, or None.
   MEASURE, YEARS, WHERE, BY, MONTHS = 'exp_total', [2026, 2025, 2024], {}, None, None
   WORKBOOK = False  # True only after the person says yes to the workbook

   def t(v): return '' if v is None or v != v else str(int(v)) if isinstance(v, float) and v.is_integer() else str(v).strip()
   guide = [[t(x) for x in r] for r in [list(GUIDE.columns)] + GUIDE.values.tolist()]
   def section(name):
       out, on = [], False
       for r in guide:
           if r[0].startswith('[section]'): on = r[0] == '[section] ' + name
           elif on and any(r): out.append(r)
       return out
   ms = section('Measures'); rules = {r[0]: dict(zip(ms[0], r)) for r in ms[1:]}
   about = {r[0]: r[1] for r in guide if len(r) > 1}
   if MEASURE not in rules or not rules[MEASURE]['In this copy'].startswith('Yes'): raise SystemExit('Not in the copy: ' + MEASURE + '. Measures: ' + ', '.join(k for k in rules if rules[k]['In this copy'].startswith('Yes')))
   text = {}
   def col(c):
       if c not in text: text[c] = DATA[c].map(t).str.lower()
       return text[c]
   n = lambda c: DATA[c].map(lambda v: float(t(v).replace(',', '').replace('$', '') or 0))
   fy, fm, amount = n('Fiscal Year'), n('Fiscal Month'), n('Amount')
   last = int(fy.max()); lastm = int(fm[fy == last].max())
   m1, m2 = MONTHS or (1, lastm if last in YEARS else 12)
   def where(rule):
       ok = (fm >= m1) & (fm <= m2)
       for f in [x for x in rule.split(';') if x.strip()]:
           c, op, v = re.match(r'\s*(.+?)\s*(<>|>=|<=|=|>|<)\s*(.*?)\s*$', f).groups()
           ok &= {'=': lambda: col(c) == v.lower(), '<>': lambda: col(c) != v.lower(), '>': lambda: n(c) > float(v), '<': lambda: n(c) < float(v),
                  '>=': lambda: n(c) >= float(v), '<=': lambda: n(c) <= float(v)}[op]()
       return ok
   def pick(mid, extra):
       r = rules[mid]; ok = where(r['Filters']) & (col('Dataset') == r['Dataset'].lower())
       for c, v in extra.items(): ok &= col(c) == str(v).lower()
       return ok
   def total(mid, ok):
       r = rules[mid]; kind = r['Aggregation'].lower()
       if kind == 'count': return int(ok.sum())
       v = DATA[r['Value column']][ok]; v = v[v.map(t) != ''].astype(float)
       return round(float(v.sum() if kind == 'sum' else v.median() if kind == 'median' else v.mean()), 2) if len(v) or kind == 'sum' else None
   rule = rules[MEASURE]; ratio = rule['Aggregation'].lower() == 'ratio'
   top, bottom = (rule['Value column'], rule['Second measure']) if ratio else (MEASURE, None)
   ds = rules[top]['Dataset']; adds = rules[top]['Aggregation'].lower() in ('sum', 'count')
   def result(y, extra, months):
       a, b = pick(top, extra) & (fy == y), pick(bottom, extra) & (fy == y) if ratio else None
       r = {'fy': y, 'value': total(top, a)}
       if ratio: r['second'] = total(bottom, b)
       if months and adds:
           r['months'] = {str(m): total(top, a & (fm == m)) for m in range(m1, m2 + 1)}
           if ratio: r['second_months'] = {str(m): total(bottom, b & (fm == m)) for m in range(m1, m2 + 1)}
       return r
   results, reconcile, unspecified = [], [], {}
   mo = section('Monthly Summary'); num = lambda x: float(x.replace(',', '').replace('$', '') or 0)
   for y in YEARS:
       results.append(result(y, WHERE, True))
       if BY:
           ok = pick(top, WHERE) & (fy == y)
           for g in sorted(DATA[BY][ok].map(t).unique()): results.append(dict(result(y, dict(WHERE, **{BY: g}), False), group=g or 'Unspecified'))
       for c in WHERE:
           for u in ('Unspecified', ''):
               v = total(top, pick(top, dict(WHERE, **{c: u})) & (fy == y))
               if v: unspecified['%s FY%d' % (c, y)] = round(unspecified.get('%s FY%d' % (c, y), 0) + v, 2)
       all_ = (col('Dataset') == ds.lower()) & (fy == y) & (fm >= m1) & (fm <= m2)
       s = [dict(zip(mo[0], r)) for r in mo[1:] if r[0] == ds and num(r[1]) == y and m1 <= num(r[2]) <= m2]
       reconcile.append({'fy': y, 'dataset': ds, 'data_amount': round(float(amount[all_].sum()), 2), 'summary_amount': round(sum(num(r['Amount']) for r in s), 2),
                         'data_rows': int(n('Data Hub rows')[all_].sum()), 'summary_rows': int(sum(num(r['Rows']) for r in s))})
   full = {'measure': MEASURE, 'name': rule['Name'], 'definition': rule['Description'], 'format': rule['Format'], 'period': 'Fiscal months %d-%d' % (m1, m2),
       'filters': ['%s = %s' % f for f in WHERE.items()], 'copy_made': about.get('Made', ''), 'data_through': about.get(ds + ' through', ''), 'contact': about.get('Contact', ''),
       'complete_groups': bool(BY) and adds, 'unspecified': unspecified, 'results': results, 'reconcile': reconcile}
   if WORKBOOK: print(json.dumps(full).replace("'", '\\u0027'))
   else:
       bad = [r['fy'] for r in reconcile if abs(r['data_amount'] - r['summary_amount']) >= 0.01 or r['data_rows'] != r['summary_rows']]
       for r in results:
           d = r.pop('second', 1); r.pop('months', 0); r.pop('second_months', 0)
           r['value'] = None if r['value'] is None or not d else r['value'] / d if ratio else r['value']
       del full['reconcile'], full['complete_groups']
       print(json.dumps(dict(full, checks='FAIL for FY %s' % bad if bad else 'PASS')))
   ```

   - Common measures: `exp_total`, `exp_direct`, `exp_indirect`, `exp_rate`, `awd_amount`, `awd_count`, `sub_count`, `sub_amount`, `sub_success`, `sub_undecided`. If the ID is wrong, the code lists the ones in the copy.
   - "Research" expenditures or awards: `WHERE = {'Research Group': 'Research'}`. If a filter finds nothing, list that column's values and use the exact spelling.
   - For an ordinary question, ask for the year and the two before it. For a year still in progress, every year uses the same months.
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
- **Out of scope:** questions the copy can't answer, such as negotiation status or individual budgets, go to the dashboard (About › Dashboard) or the office contact.

## If a script stops with a message

The message says what to do: an unknown measure (list them), a misspelled column (`--values` lists them), or a measure that isn't in the copy (use the dashboard). Fix the options and run it again. Don't work around it by hand.
