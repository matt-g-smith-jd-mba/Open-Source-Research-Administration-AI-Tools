# Research Administration Data Hub: reference

Version {{VERSION}}. What every tab holds, how every number is worked out, and every assumption the Data Hub makes, with where to change it.

To install or run the Data Hub, use the [Setup and administration guide](Setup%20and%20administration%20guide.md). To read the dashboard, use the [User guide](User%20guide.md).

1. [How the workbook fits together](#1-how-the-workbook-fits-together)
2. [Assumptions, and where to change them](#2-assumptions-and-where-to-change-them)
3. [Spending pace: a worked example](#3-spending-pace-a-worked-example)
4. [The tabs, one by one](#4-the-tabs-one-by-one)
5. [Every measure](#5-every-measure)
6. [Every setting](#6-every-setting)
7. [Every check](#7-every-check)

## 1. How the workbook fits together

1. **Your exports and your Statuses document** are read from Google Drive into the data tabs.
2. **Formulas on the data tabs** add columns such as Fiscal Year, College Code and Is Counted.
3. **Two summary tabs** bring the data together: Award Summary (one row per award) and Monthly Summary (totals by month).
4. **The Measures tab** defines each number. **The Charts tab** says where it appears.
5. **The dashboard, chart downloads and AI copy** all use those same measures, so they agree.

You can change four tabs: **Settings**, **Data Dictionary**, **Measures** and **Charts**. You can also type departments on **Org Map Additions**. What counts is decided in your **Statuses document**, not in the workbook. The Data Hub rebuilds everything else, so anything typed there is lost.

After you change a tab, choose **Data Hub › Refresh summaries and checks**. Settings about loading (exports, IDs, first fiscal year) and the Data Dictionary need **Data Hub › Load all exports now**.

## 2. Assumptions, and where to change them

"Default" is what a new copy uses. Check each one against your own policies before you share the dashboard.

### Time

| Assumption | Default | Where to change it |
|---|---|---|
| The fiscal year starts in July, October or January and is named by the year it ends | {{DEF:fyStartMonth}} | Settings › Fiscal year starts in |
| Pages show the current fiscal year and the years before it | {{DEF:yearsShown}} years in all | Settings › Fiscal years shown |
| Submissions from before the first loaded year are skipped | {{DEF:firstFiscalYear}}: one year before the years shown | Settings › First fiscal year to load |
| Older awards and spending in the exports are kept to complete each award's budget, but are never charted by year | {{DEF:loadHistory}} | Settings › Load earlier award history |
| "Today" is the current date | {{DEF:asOf}} | Settings › As-of date |
| An award belongs to the fiscal year of its award date, a proposal to its submission date, and spending to its accounting month | Fixed | Choose which export column feeds each date: Data Dictionary › Your column name |
| Years are compared over the same months; an unfinished period is labeled "to date" | Fixed | Viewers can choose the full fiscal year on the dashboard |

### What counts

| Assumption | Default | Where to change it |
|---|---|---|
| A proposal counts when both its status and its type count | Your answers | Statuses document › Statuses and Types |
| An award increment counts when its type counts; its status doesn't matter | Your answers | Statuses document › Types |
| A status or type missing from the document is not counted | Fixed | Add it to the Statuses document; Checks shows how many rows are affected |
| Success rate = won ÷ (won + not won). Undecided and "Leave out" proposals are not in it | Your answers | Statuses document › Outcome |
| Pre-proposals are counted apart from proposals | Separately | Statuses document › Types › Counts |
| Median days to award runs from submission to the first award date of the same proposal | The types you mark Yes | Statuses document › Types › Include in days to award |
| A rule change applies to past records too, unless it has dates | No dates | Statuses document › Effective from and Effective to |

### Money

| Assumption | Default | Where to change it |
|---|---|---|
| Award dollars are the sponsor costs awarded in each increment, direct plus indirect | The export's amount | Statuses document › Types › Include dollars leaves a type out of award dollars |
| Every cost category is direct, except those listed as indirect | {{DEF:faCategories}} | Settings › Indirect cost categories |
| Effective indirect rate = indirect ÷ direct, for the same spending. It is not your negotiated rate | Fixed | Measures › `exp_rate` |
| Cost share is never part of sponsored spending | Fixed | It comes from the Cost Share file, or from cost share projects |
| Without a Cost Share column, a fund whose description contains this text is cost share | {{DEF:costShareText}} | Settings › Cost share fund text |
| Research = these program types, as in the HERD Survey | {{DEF:researchProgramTypes}} | Settings › Research program types |

### Matching records and people

| Assumption | Default | Where to change it |
|---|---|---|
| Supplements and continuations share the first part of the proposal ID, so 4015732-01 belongs to 4015732 | {{DEF:idParts}} part | Settings › Parts in a base number |
| Spending is linked to an award through Projects, then the ID List, then an award number in Awards | Fixed order | Load a Projects export or an ID List |
| The two systems don't use the same number for the same award | {{DEF:sameIds}} | Settings › Award numbers can equal proposal IDs |
| Spending takes its sponsor, PI, funding source and college from the award's latest increment | Fixed | Correct the award in the proposal system |
| Proposals keep the PI on the proposal record; totals by PI follow the lead PI only | Fixed | Ask the assistant about co-PIs |
| College follows the department's college **today**, for every year | Your Org Map | Org Map. Year-end snapshots keep the earlier figures |

### Portfolio health

| Assumption | Default | Where to change it |
|---|---|---|
| An award is active when its latest end date is today or later. Its status is not used | Fixed | Correct the end date in the proposal system |
| An award's budget is the total of **every** increment loaded, whatever its type | Fixed | For complete budgets, include every increment in the Awards export |
| An award's spending is everything loaded for its projects, without cost share | Fixed | For complete spending, include all of an award's transactions in the Expenditures export |
| On pace means % spent is within this many **percentage points** of % of time elapsed | **{{DEF:burnTolerance}}** | **Settings › Spending pace tolerance (points)** |
| The Awards ending soon table offers these windows | {{DEF:endingSoonDays}} days | Settings › Ending soon windows (days) |
| The three "ending in" tiles use 30, 60 and 90 days | 30, 60, 90 | Measures › Filters of `hl_end30`, `hl_end60` and `hl_end90`. Change the name too |
| With a Projects export, an award is closed when all of its projects are closed. Cost share and canceled projects are ignored | {{DEF:closedProjectStatuses}} | Settings › Closed project statuses and Canceled project statuses |
| Without a Projects export, an award is closed when its status is | Your answers | Statuses document › Award state |
| Unspent and overspent amounts are shown for closed awards only, and small ones count as zero | Under ${{DEF:underspendMinimum}} | Settings › Ignore balances under ($) |

### Status and service levels

| Assumption | Default | Where to change it |
|---|---|---|
| A record's status is its latest entry in Status History, up to the As-of date | Fixed | The Status History export |
| Days are calendar days | Count business days: {{DEF:businessDays}} | Settings › Count business days and Holiday list |
| Targets are compared with the days a team had the record. Days on hold are kept apart | Your answers | Statuses document › Workflows › Clock |
| A step has the target you give it, or none | Your answers | Statuses document › Workflows › Target days |
| Waiting records are grouped by age | {{DEF:agingBuckets}} days | Settings › Aging buckets (days) |

### Loading and the AI copy

| Assumption | Default | Where to change it |
|---|---|---|
| The newest file whose name contains the export's word is loaded | For example "Award" | Settings › *Export* file name contains |
| A file with less than half the rows now loaded is refused, in case it was cut off | Fixed | Correct the export, then load it again |
| Exports are full replacements, not additions | Fixed | Send every row each time |
| The morning refresh runs at this hour, once you turn it on | {{DEF:refreshHour}}:00 | Settings › Daily refresh hour, and Set up › Schedule |
| The assistant sees every field, including PI and co-PI names | Yes | Data Dictionary › Assistant sees |

## 3. Spending pace: a worked example

**The rule.** For each active award, the Data Hub compares two percentages:

- **% spent** = spending to date ÷ total budget
- **% of time elapsed** = days from the first start date to today ÷ days from the first start date to the latest end date

| Result | When |
|---|---|
| **Ahead of time** | % spent is **more than** % of time + the tolerance |
| **On pace** | % spent is within the tolerance, including exactly at its edge |
| **Behind on spending** | % spent is **less than** % of time − the tolerance |

**The tolerance is {{DEF:burnTolerance}} percentage points by default.** It is added to or subtracted from the percentage of time. It is not {{DEF:burnTolerance}} percent of it.

**Example.** A $200,000 award runs for 1,000 days, and 400 have passed, so 40% of its time is gone.

| Spent | % spent | Result |
|---:|---:|---|
| $40,000 | 20% | Behind on spending (below 25%) |
| $90,000 | 45% | On pace |
| $110,000 | 55% | On pace (exactly at the edge) |
| $120,000 | 60% | Ahead of time (above 55%) |

**To change it:** on **Settings**, type a new number beside **Spending pace tolerance (points)**, then choose **Data Hub › Refresh summaries and checks**. It changes the two tiles and the spending pace chart together. A smaller number flags more awards.

**What to keep in mind**

- An award gets no result when it isn't active, has no budget, or has no start or end date.
- The rule expects even spending. An award with large purchases early, or a slow start, can be flagged when nothing is wrong.
- The budget is what has been awarded **to date**. An award paid in yearly increments can look ahead just before its next increment arrives.
- If your exports start at a cut-off date, an award that began before it has an incomplete budget and incomplete spending, so its % spent and pace can be wrong. To avoid that, send every increment and all spending for each award that is still active.
- To see each award's result, open **Award Summary** (Data Hub › Show technical tabs) and look at **Pct Spent**, **Pct Time** and **Pace**.

## 4. The tabs, one by one

**Technical tabs** are hidden until you choose **Data Hub › Show technical tabs**. In the column lists, *From your export* means the value is loaded, *Calculated* means a formula you can click on, and *Filled in* means the Data Hub writes it while loading.

{{TABS}}

## 5. Every measure

Each row is on the **Measures** tab. To change how one is worked out, edit its **Filters** there, then refresh. "How it's worked out" shows the built-in filters.

{{MEASURE_RULES}}

## 6. Every setting

Each row is on the **Settings** tab.

{{SETTINGS}}

## 7. Every check

The **Checks** tab runs these after every load. **PASS** is as expected, **REVIEW** means some numbers may be affected, **FAIL** means fix it before you trust the pages, and **INFO** is only a count. You also get one check for each figure in a year-end snapshot, showing what has changed since it was saved.

{{CHECKS}}

---

MIT license. Copyright © 2026 Smith-Atlas LLC.
