# Research Administration Data Hub: reference

Version 1.0.0. What every tab holds, how every number is worked out, and every assumption the Data Hub makes, with where to change it.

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
| The fiscal year starts in July, October or January and is named by the year it ends | July | Settings › Fiscal year starts in |
| Pages show the current fiscal year and the years before it | 5 years in all | Settings › Fiscal years shown |
| Submissions from before the first loaded year are skipped | Auto: one year before the years shown | Settings › First fiscal year to load |
| Older awards and spending in the exports are kept to complete each award's budget, but are never charted by year | Yes | Settings › Load earlier award history |
| "Today" is the current date | Today | Settings › As-of date |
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
| Every cost category is direct, except those listed as indirect | Facilities and Administration, F&A, Indirect Costs | Settings › Indirect cost categories |
| Effective indirect rate = indirect ÷ direct, for the same spending. It is not your negotiated rate | Fixed | Measures › `exp_rate` |
| Cost share is never part of sponsored spending | Fixed | It comes from the Cost Share file, or from cost share projects |
| Without a Cost Share column, a fund whose description contains this text is cost share | Cost Share | Settings › Cost share fund text |
| Research = these program types, as in the HERD Survey | Research-Basic, Research-Applied, Research-Development | Settings › Research program types |

### Matching records and people

| Assumption | Default | Where to change it |
|---|---|---|
| Supplements and continuations share the first part of the proposal ID, so 4015732-01 belongs to 4015732 | 1 part | Settings › Parts in a base number |
| Spending is linked to an award through Projects, then the ID List, then an award number in Awards | Fixed order | Load a Projects export or an ID List |
| The two systems don't use the same number for the same award | No | Settings › Award numbers can equal proposal IDs |
| Spending takes its sponsor, PI, funding source and college from the award's latest increment | Fixed | Correct the award in the proposal system |
| Proposals keep the PI on the proposal record; totals by PI follow the lead PI only | Fixed | Ask the assistant about co-PIs |
| College follows the department's college **today**, for every year | Your Org Map | Org Map. Year-end snapshots keep the earlier figures |

### Portfolio health

| Assumption | Default | Where to change it |
|---|---|---|
| An award is active when its latest end date is today or later. Its status is not used | Fixed | Correct the end date in the proposal system |
| An award's budget is the total of **every** increment loaded, whatever its type | Fixed | For complete budgets, include every increment in the Awards export |
| An award's spending is everything loaded for its projects, without cost share | Fixed | For complete spending, include all of an award's transactions in the Expenditures export |
| On pace means % spent is within this many **percentage points** of % of time elapsed | **15** | **Settings › Spending pace tolerance (points)** |
| The Awards ending soon table offers these windows | 30, 60, 90 days | Settings › Ending soon windows (days) |
| The three "ending in" tiles use 30, 60 and 90 days | 30, 60, 90 | Measures › Filters of `hl_end30`, `hl_end60` and `hl_end90`. Change the name too |
| With a Projects export, an award is closed when all of its projects are closed. Cost share and canceled projects are ignored | Closed | Settings › Closed project statuses and Canceled project statuses |
| Without a Projects export, an award is closed when its status is | Your answers | Statuses document › Award state |
| Unspent and overspent amounts are shown for closed awards only, and small ones count as zero | Under $100 | Settings › Ignore balances under ($) |

### Status and service levels

| Assumption | Default | Where to change it |
|---|---|---|
| A record's status is its latest entry in Status History, up to the As-of date | Fixed | The Status History export |
| Days are calendar days | Count business days: No | Settings › Count business days and Holiday list |
| Targets are compared with the days a team had the record. Days on hold are kept apart | Your answers | Statuses document › Workflows › Clock |
| A step has the target you give it, or none | Your answers | Statuses document › Workflows › Target days |
| Waiting records are grouped by age | 15, 30, 60 days | Settings › Aging buckets (days) |

### Loading and the AI copy

| Assumption | Default | Where to change it |
|---|---|---|
| The newest file whose name contains the export's word is loaded | For example "Award" | Settings › *Export* file name contains |
| A file with less than half the rows now loaded is refused, in case it was cut off | Fixed | Correct the export, then load it again |
| Exports are full replacements, not additions | Fixed | Send every row each time |
| The morning refresh runs at this hour, once you turn it on | 6:00 | Settings › Daily refresh hour, and Set up › Schedule |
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

**The tolerance is 15 percentage points by default.** It is added to or subtracted from the percentage of time. It is not 15 percent of it.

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

### Start Here

What this workbook is, how to set it up and how to use it. Shows when data was last loaded, the result of the checks, a setup checklist that ticks itself off, and how-to notes.

- **Filled in by:** The Data Hub
- **Edit it?** No, it is rebuilt

### Settings

Institution, branding, fiscal year, export folders and presets, counting rules, schedule. It covers branding, fiscal year, exports, counting rules, portfolio health, service levels and schedule. Section 6 lists every row. Edit only the **Value** column.

- **Filled in by:** You, or the Set up panel
- **Edit it?** **Yes**

| Column | What it holds |
|---|---|
| Setting | The name of the choice. Don't change it. |
| Value | Your answer. |
| What it does | What the setting changes. |

### Data Dictionary

Every field of every dataset: your column names, types, formulas; then Notes. Use it to match your export's headers, add a column, or hide a field from the assistant. The **Notes** below the fields are passed to the assistant.

- **Filled in by:** The Data Hub, then you
- **Edit it?** **Yes**

| Column | What it holds |
|---|---|
| Dataset | The data tab the column is on. |
| Standard field | The Data Hub's name for the column. |
| Your column name | Your export's header. List several, separated by "\|". |
| Type | text, number, money, date or datetime. |
| Calculated | Yes = worked out by a formula, not loaded. |
| Formula template | The formula for a calculated column. |
| Description | What the column holds. |
| Required | Yes = a load stops when the export doesn't have it. |
| Key | Marks the date, amount, record number, award or department in a dataset you add. |
| Joins to | The tabs it is matched with. |
| Assistant sees | No = left blank in the AI copy. |
| Note | Your own note. |

### Measures

Every number on the dashboard, with its definition and any service-level target. Section 5 lists the built-in ones.

- **Filled in by:** The Data Hub, then you
- **Edit it?** **Yes**

| Column | What it holds |
|---|---|
| Measure ID | The name charts use. Don't change it on a built-in measure. |
| Name | Shown on the dashboard. |
| Dataset | The tab it reads. |
| Aggregation | Count, Sum, Average, Median or Ratio. |
| Value field | The column counted or added up. For a Ratio, "=" and the measure on top. |
| Filters | The rows it uses, such as Is Counted=Yes; Outcome=Won. Every condition must be true. |
| Second measure | For a Ratio, the measure underneath. For a Sum, a measure to add. |
| Year field | The column that sets the fiscal year. Blank = as of today. |
| Format | count, money, percent, days or number. |
| Description | The definition viewers see. |
| Target | Optional. The value you aim for. |
| Warning level | Optional. Where "Watch" becomes "Off target". |
| Better when | higher or lower. |
| Unit | Optional. A unit to show. |
| On | No = hidden everywhere. |

### Charts

Every chart: its page, order, measure, breakdown and caption. Tile groups are charts too.

- **Filled in by:** The Data Hub, then you
- **Edit it?** **Yes**

| Column | What it holds |
|---|---|
| Page | The dashboard page it is on. |
| Order | Its place on the page. |
| Chart ID | How the Data Hub knows a built-in chart. Don't change it. |
| Title | The heading. |
| Measures | The measures it shows. |
| Formula block | The block of formulas it reads. On a ranked chart of your own, "by" and a column. |
| Chart style | How it is drawn. |
| Top N | How many to list on a ranked chart. |
| Follows filters | Whether the page's filters change it. "No (today)" = as of today. |
| Caption | The line under the heading. |
| On | No = hidden. |

### Checks

Automatic checks (PASS / REVIEW / FAIL) after every load. Section 7 lists every check.

- **Filled in by:** The Data Hub
- **Edit it?** No

| Column | What it holds |
|---|---|
| Check ID | The check's name in the code. |
| Check | What is checked. |
| Result | What was found, as a formula. |
| Expected | What it should be. |
| Status | PASS, REVIEW, FAIL or INFO. |
| How to fix | What to do when it isn't PASS. |

### Awards

Award increments from the proposal system. An award is several rows: its first increment, then each continuation, supplement, extension and correction.

- **Filled in by:** Your Awards export
- **Edit it?** No, correct the source system
- **Rows:** one row per award increment

| Column | Where it comes from | What it holds |
|---|---|---|
| Proposal ID *(required)* | From your export | The proposal or award record number. One award has one Proposal ID and many increments. |
| Award ID | From your export | The financial system's award number, if the proposal system stores it. Otherwise it comes from Projects. |
| Increment Number | From your export | The increment's sequence number, if exported. |
| Title | From your export | Project title. |
| Status | From your export | Current status. From Status History; the export's own column is used only until there is one. |
| Sponsor *(required)* | From your export | Direct sponsor (who pays the institution). |
| Prime Sponsor | From your export | Originating sponsor when the award is a flow-through. |
| Funding Source | From your export | Federal, federal flow-through, state, private and so on. |
| Department *(required)* | From your export | Lead department as exported (code, name, or "code name"). |
| PI | From your export | Principal investigator on this increment. Can change over time; pages use the latest increment. |
| Co-PIs | From your export | Optional. Co-principal investigators, separated by semicolons or line breaks. Not used on the dashboard; the assistant uses it to connect people to projects. |
| Program Type | From your export | Research-Basic, Research-Applied, Research-Development, Instruction, Other Sponsored Activities and so on. |
| Instrument Type | From your export | Grant, contract, cooperative agreement and so on. |
| Award Type | From your export | The increment type: initial, continuation, supplement, no-cost extension and so on. |
| Award Date *(required)* | From your export | Date the increment was awarded. Sets the fiscal year. |
| Start Date | From your export | Start of the increment's period of performance. |
| End Date | From your export | End of the increment's period of performance. |
| Amount *(required)* | From your export | Total sponsor costs awarded in the increment (direct + indirect). |
| Status Date | From your export | Date the current status was set. From Status History. |
| Sub-status | From your export | Current sub-status. From Status History. |
| Status Rule | Filled in | The Statuses row that applies to the current status. |
| Type Rule | Filled in | The Types row in effect on the award date. |
| Proposal Key | Calculated | The number used to match records: the base number of the Proposal ID (see "Parts in a base number" on Settings), or the full ID when it has its own line on the ID List. |
| Fiscal Year | Calculated | Fiscal year of the award date, named by the year it ends. |
| Fiscal Month | Calculated | 1 = first month of the fiscal year. |
| Department Code | Calculated | Department code found in the Org Map. NOT FOUND is listed on Data Quality. |
| College Code | Calculated | College of the department today (from the Org Map). |
| Research Group | Calculated | Research (Basic + Applied + Development, as in the HERD Survey), or the program type. |
| Type Category | Calculated | What the award type is, from the Types tab. |
| Is NCE | Calculated | Yes for no-cost extensions. |
| Is Counted | Calculated | From the Types tab. "Not defined" = the type is missing there, so the row is not counted. |
| Include Dollars | Calculated | From the Types tab: whether the amount is part of award dollars. |
| Is New | Calculated | Yes for the first increment of a new award. |

### Submissions

Proposal submissions.

- **Filled in by:** Your Submissions export
- **Edit it?** No, correct the source system
- **Rows:** one row per proposal submission

| Column | Where it comes from | What it holds |
|---|---|---|
| Proposal ID *(required)* | From your export | The proposal record number. |
| Title | From your export | Project title. |
| Status | From your export | Current status. From Status History; the export's own column is used only until there is one. |
| Sponsor *(required)* | From your export | Direct sponsor the proposal went to. |
| Prime Sponsor | From your export | Originating sponsor when the award is a flow-through. |
| Funding Source | From your export | Federal, federal flow-through, state, private and so on. |
| Department *(required)* | From your export | Lead department as exported (code, name, or "code name"). |
| PI | From your export | Principal investigator on the proposal. It keeps the name on the proposal record. |
| Co-PIs | From your export | Optional. Co-principal investigators, separated by semicolons or line breaks. Used by the assistant only. |
| Program Type | From your export | Research-Basic, Research-Applied, Research-Development, Instruction, Other Sponsored Activities and so on. |
| Instrument Type | From your export | Grant, contract, cooperative agreement and so on. |
| Submission Type | From your export | New, resubmission, renewal, supplement and so on. |
| Submission Date *(required)* | From your export | Date the proposal was submitted. Sets the fiscal year. |
| Start Date | From your export | Start of the period requested. |
| End Date | From your export | End of the period requested. |
| Amount *(required)* | From your export | Total sponsor costs requested. |
| Status Date | From your export | Date the current status was set. From Status History. |
| Action Number | From your export | Optional. The increment or action number, which ties a submission to its own statuses. |
| Sub-status | From your export | Current sub-status. From Status History. |
| Status Rule | Filled in | The Statuses row for this submission's own latest status, as in effect on the submission date. |
| Outcome Rule | Filled in | The Statuses row that decided this submission (won, not won or left out). Blank = undecided. |
| Type Rule | Filled in | The Types row in effect on the submission date. |
| Status Matched By | Filled in | How this submission was tied to its statuses: Action number, Date, or Latest status of the record. |
| Proposal Key | Calculated | The number used to match records: the base number of the Proposal ID (see "Parts in a base number" on Settings), or the full ID when it has its own line on the ID List. |
| Fiscal Year | Calculated | Fiscal year of the submission date, named by the year it ends. |
| Fiscal Month | Calculated | 1 = first month of the fiscal year. |
| Department Code | Calculated | Department code found in the Org Map. NOT FOUND is listed on Data Quality. |
| College Code | Calculated | College of the department today (from the Org Map). |
| Research Group | Calculated | Research (Basic + Applied + Development, as in the HERD Survey), or the program type. |
| Is Counted | Calculated | Yes when both its status and its type count. "Separately" = a pre-proposal. "Not defined" = its status or type is missing from the Statuses document. |
| Include Dollars | Calculated | From the Types tab: whether the amount is part of the dollars requested. |
| Is Original | Calculated | Yes for counted submissions whose type is part of the median days to award (supplements usually are not). |
| Outcome | Calculated | Won, Not won, Leave out or Undecided, from the last status that decided this submission. |
| Decided | Calculated | Yes once the submission is won or not won. The success rate uses only these. |
| Was Awarded | Calculated | Yes when the same proposal has an award in Awards. Used for the days to award. |
| Days to Award | Calculated | Days from submission to the first award date of the same proposal. |

### Expenditures

Spending on sponsored projects. It holds the workbook's largest set of rows, so it takes longest to load.

- **Filled in by:** Your Expenditures export
- **Edit it?** No, correct the source system
- **Rows:** one row per project × cost category × month

| Column | Where it comes from | What it holds |
|---|---|---|
| Project Number *(required)* | From your export | The financial system's project number. |
| Award ID | From your export | Financial-system award number. |
| Department | From your export | Organization charged, as exported. |
| Fund Code | From your export | The fund charged. |
| Cost Category *(required)* | From your export | Expenditure category (salaries, supplies, F&A and so on). |
| Period *(required)* | From your export | Accounting month. Sets the fiscal year. |
| Amount *(required)* | From your export | Amount spent (credits are negative). |
| Project Key | Calculated | The project number as text, used for matching. |
| Proposal Key | Calculated | The award (proposal) this spending belongs to, through Projects. |
| Fiscal Year | Calculated | Fiscal year of the accounting month, named by the year it ends. |
| Fiscal Month | Calculated | 1 = first month of the fiscal year. |
| Department Code | Calculated | Department code found in the Org Map. NOT FOUND is listed on Data Quality. |
| College Code | Calculated | College of the award's lead department (latest increment); the charged organization when the award is not found. |
| Sponsor | Calculated | From the award's latest increment. |
| PI | Calculated | From the award's latest increment. |
| Funding Source | Calculated | From the award's latest increment. |
| Research Group | Calculated | From the award's latest increment. |
| Cost Group | Calculated | Indirect = the F&A categories; Direct = every other category. |
| Is Cost Share | Calculated | Cost share spending is left out of the expenditure pages and shown separately. |

### Projects

Financial-system projects and their awards (built from Expenditures when there is no Projects export). It connects spending to awards. Without a Projects export, the Data Hub builds one from Expenditures, Cost Share, Awards and the ID List.

- **Filled in by:** Your Projects export, or the Data Hub
- **Edit it?** No
- **Rows:** one row per financial-system project

| Column | Where it comes from | What it holds |
|---|---|---|
| Project Number *(required)* | From your export | The financial system's project number. |
| Award ID *(required)* | From your export | Financial-system award number. One award can have many projects. |
| Proposal ID | From your export | Proposal ID of the award in the proposal system. Needed to link spending to awards unless Awards carries Award ID. |
| Title | From your export | Project title. |
| Project Status *(required)* | From your export | Open, Closed (after the final invoice), Canceled and so on. |
| Department | From your export | Department that owns the project, as exported. |
| Fund Code | From your export | The fund charged. |
| Cost Share | From your export | Optional Yes/No column. When it is not mapped, the Fund List decides. |
| PI | From your export | Principal investigator on the project. |
| Start Date | From your export | Start of the project. |
| End Date | From your export | End of the project. |
| Close Date | From your export | Date the project was closed in the financial system. |
| Project Key | Calculated | The project number as text, used for matching. |
| Proposal Key | Calculated | The award this project belongs to. |
| Is Cost Share | Calculated | Yes for cost share projects, from the Cost Share column or else the Fund List. |
| Is Closed | Calculated | Yes, No or Canceled, from the project statuses listed on Settings. |

### ID List

Optional: which proposal each award number belongs to. Needed when your two systems number the same award differently and no other export has both numbers.

- **Filled in by:** Your ID List
- **Edit it?** No, edit the file
- **Rows:** one row per proposal and award number
- **Optional**

| Column | Where it comes from | What it holds |
|---|---|---|
| Proposal ID *(required)* | From your file | The proposal system's number. |
| Award ID *(required)* | From your file | The financial system's award number for the same award. |

### Org Map

Departments and colleges. Decides which college each department belongs to, for every year.

- **Filled in by:** Your Org Map or hierarchy
- **Edit it?** Only if you don't load a file
- **Rows:** one row per department

| Column | Where it comes from | What it holds |
|---|---|---|
| Department Code *(required)* | From your file | The department's code. |
| Department Name *(required)* | From your file | The department's name. |
| College Code *(required)* | From your file | The college or division the department belongs to today. |
| College Name *(required)* | From your file | The college or division's name. |

### Org Map Additions

Departments your exports use that the Org Map file does not have, typed by hand. Added to the Org Map on each load. Added to the Org Map on every load. A department that is already in the Org Map is not changed.

- **Filled in by:** You
- **Edit it?** **Yes**

| Column | What it holds |
|---|---|
| Department Code | A code your exports use. |
| Department Name | Its name. |
| College Code | The college it belongs to. |
| College Name | The college's name. |

### Fund List

Optional: fund descriptions (cost share). Used only to tell which projects are cost share.

- **Filled in by:** Your Fund List
- **Edit it?** No, edit the file
- **Rows:** one row per fund
- **Optional**

| Column | Where it comes from | What it holds |
|---|---|---|
| Fund Code *(required)* | From your file | The fund's code, as in Projects or Expenditures. |
| Fund Description *(required)* | From your file | The fund's name. It is cost share when it contains the "Cost share fund text" on Settings. |
| Is Cost Share | Calculated | Yes when the description contains the "Cost share fund text" on Settings. |

### Cost Share

Optional: institutional cost share spending, from its own file. Shown as its own figure and never added to Expenditures.

- **Filled in by:** Your Cost Share export
- **Edit it?** No, correct the source system
- **Rows:** one row per project × cost category × month
- **Optional**

It has the same columns as Expenditures, without Is Cost Share.

### Statuses

From your Statuses document: what each status means and whether it counts. Edit the document, not this tab. Together with Types, it decides what counts.

- **Filled in by:** Your Statuses document
- **Edit it?** No, edit the document
- **Rows:** one row per status or sub-status

| Column | Where it comes from | What it holds |
|---|---|---|
| System status *(required)* | From your document | Exactly as your system exports it. |
| System sub-status | From your document | Blank on the row for the status itself. |
| Dashboard status | From your document | The name the dashboard shows. Blank = the system status. |
| Dashboard sub-status | From your document | The name the dashboard shows for the sub-status. Blank = the system sub-status. |
| Meaning | From your document | What the status means, for the people who read the document. |
| Stage | From your document | Where the status falls in the life of a record. For readers; not used in counting. |
| Counts as submitted *(required)* | From your document | Yes or No. |
| Award state *(required)* | From your document | None, Pending, Open or Closed. |
| Outcome *(required)* | From your document | Undecided, Won, Not won or Leave out. |
| In use | From your document | Whether the status is still used in your system. For readers; not used in counting. |
| Effective from | From your document | Blank = always. Records dated before this keep the earlier row. |
| Effective to | From your document | Blank = still in effect. |
| Notes | From your document | Anything worth remembering. |
| Rule | Filled in | The name records use to point at this row. |

### Types

From your Statuses document: which submission and award types count.

- **Filled in by:** Your Statuses document
- **Edit it?** No, edit the document
- **Rows:** one row per submission or award type

| Column | Where it comes from | What it holds |
|---|---|---|
| Record *(required)* | From your document | Submission or Award. |
| System type *(required)* | From your document | Exactly as exported. "(blank)" = no type. |
| Category *(required)* | From your document | What kind of type it is: Original, Resubmission, Renewal, Supplement, Continuation, Pre-proposal, No-cost extension, Correction or Other. |
| Counts *(required)* | From your document | Yes, No or Separately (pre-proposals). |
| Include dollars *(required)* | From your document | Yes = the amount is part of the dollar totals. |
| Include in days to award | From your document | Yes = the type is part of the median days to award. |
| Effective from | From your document | Blank = always. The first day the row applies. |
| Effective to | From your document | Blank = still in effect. The last day the row applies. |
| Notes | From your document | Anything worth remembering. |
| Rule | Filled in | The name records use to point at this row. |

### Workflows

From your Statuses document: workflow steps, teams and target days. Used for service levels.

- **Filled in by:** Your Statuses document
- **Edit it?** No, edit the document
- **Rows:** one row per workflow step
- **Optional**

| Column | Where it comes from | What it holds |
|---|---|---|
| Workflow *(required)* | From your document | The name of the workflow, for example Award setup. |
| Step | From your document | The step's number or name. |
| System status *(required)* | From your document | The status that puts a record in this step. |
| System sub-status | From your document | The sub-status, when the step has its own. |
| Team | From your document | The team that has the record at this step. |
| Clock *(required)* | From your document | Running, On hold or Stopped. |
| Waiting on | From your document | Who the record is waiting on while the clock is on hold. |
| Target days | From your document | How many days the step should take. Blank = timed with no target. |
| Next steps | From your document | The steps that can follow. For readers. |
| Ends the workflow *(required)* | From your document | Yes = the workflow is finished when a record reaches this status. |
| Effective from | From your document | Blank = always. The first day the row applies. |
| Effective to | From your document | Blank = still in effect. The last day the row applies. |
| Notes | From your document | Anything worth remembering. |

### Status History

Every status each record has had, with dates. The source of every record's current status. Without an export, the Data Hub starts a history from the statuses in Awards and Submissions, and adds each change it sees.

- **Filled in by:** Your Status History export, or the Data Hub
- **Edit it?** No
- **Rows:** one row per status a record has had
- **Optional**

| Column | Where it comes from | What it holds |
|---|---|---|
| Proposal ID *(required)* | From your export | The same ID as in Awards and Submissions. |
| Action Number | From your export | The increment or action the status belongs to. Blank = matched by date. |
| Action Type | From your export | Supplement, continuation, no-cost extension and so on. |
| Status *(required)* | From your export | The status the record entered. |
| Sub-status | From your export | The sub-status, if there is one. |
| Status Date *(required)* | From your export | When the record entered the status, with the time if there is one. |
| Sequence | From your export | Order of the statuses, for ones set at the same time. |
| Source | Filled in | Blank = from the export. Otherwise when the Data Hub first saw the status. |

### Year-End Snapshots

The figures of each fiscal year as they stood when you saved them (Data Hub › Save year-end snapshot…). Keeps a year's figures as they were reported, for the university and each college. The dashboard always shows live figures.

- **Filled in by:** Data Hub › Save year-end snapshot…
- **Edit it?** No

| Column | What it holds |
|---|---|
| Fiscal Year | The year saved. |
| Saved on | When it was saved. The newest one for each year is used in Checks. |
| Measure ID | The measure saved. |
| Measure | Its name that day. |
| Level | University or College. |
| College Code | The college, as organized that day. |
| College Name | Its name that day. |
| Value | The figure. |
| Saved by | Who saved it. |

### Data Quality

Rows to fix in the source systems. Lists the rows behind the checks, in sections: departments not in the Org Map; projects with spending but no award; active awards with no projects; types and statuses not in the Statuses document; records not in Status History; submissions not counted because of their status; and supplements whose program type differs from the original award.

- **Filled in by:** The Data Hub
- **Edit it?** No
- **Technical tab** (hidden)

### Award Summary

One row per award: budget, spending, status, pace. Portfolio Health and the Timeline page read it, and Expenditures takes its sponsor, PI and college from it.

- **Filled in by:** The Data Hub
- **Edit it?** No
- **Technical tab** (hidden)

| Column | What it holds |
|---|---|
| Proposal Key | The award. |
| Latest Increment Row | The row of its newest increment on the Awards tab. The award's own number comes before a supplement's. |
| Award ID | The financial system's award number. |
| Title | From the latest increment. |
| Sponsor | From the latest increment. |
| PI | From the latest increment. |
| Funding Source | From the latest increment. |
| Program Type | From the latest increment. |
| Research Group | From the latest increment. |
| Department Code | From the latest increment. |
| College Code | From the latest increment. |
| First Start | The earliest start date of any increment. |
| Latest End | The latest end date of any increment, no-cost extensions included. |
| Latest Award Date | The date of the newest increment. |
| Increments | How many increments count. |
| Budget | The total of every increment, whatever its type. |
| Spent | Spending on its projects, without cost share. |
| Cost Share Spent | Cost share on its projects. |
| Projects | How many projects it has, without cost share or canceled ones. |
| Closed Projects | How many of those are closed. |
| Financial Status | Closed when every one of those projects is closed, Open when not, or No projects. |
| Ended FY | The fiscal year of the latest end date. |
| Pct Spent | Spent ÷ Budget. Blank when there is no budget. |
| Pct Time | Days since First Start ÷ days from First Start to Latest End, between 0% and 100%. |
| Active | Yes when Latest End is today or later. |
| Days Left | Days from today to Latest End, for active awards. |
| Pace | Ahead, On pace or Behind, for active awards. See section 3. |
| Unspent | Budget − Spent on a closed award, or 0 when it is under the minimum on Settings. |
| Overspent | Spent − Budget on a closed award, or 0 when it is under the minimum on Settings. |

### Monthly Summary

Totals by dataset, fiscal year and month, for reconciliation. Checks compares it with the data tabs, and the assistant compares its answers with it.

- **Filled in by:** The Data Hub
- **Edit it?** No
- **Technical tab** (hidden)

| Column | What it holds |
|---|---|
| Dataset | Awards, Submissions, Expenditures or Cost Share. |
| Fiscal Year | The fiscal year. |
| Fiscal Month | 1 = the first month of the fiscal year. |
| Month | The month's name. |
| Rows | How many rows, counted or not. |
| Amount | Their total, before any counting rule. |
| Direct | Direct costs, without cost share. |
| Indirect | Indirect costs, without cost share. |
| Cost Share | Cost share. |
| Counted | How many rows count (awards and submissions). |

### Status Tracking

Records waiting in each workflow area today. An area is a dashboard status; steps that share one are shown together.

- **Filled in by:** The Data Hub
- **Edit it?** No
- **Technical tab** (hidden)

| Column | What it holds |
|---|---|
| Record ID | The proposal or award. |
| Action | The action number, if Status History has it. |
| Type | What kind of action it is. |
| Workflow | The workflow it is in. |
| Status | Its status now. |
| Sub-status | Its sub-status now. |
| Status Date | When it entered that status. |
| Area | The dashboard status it is shown under. |
| Team | Who has it. |
| Hold reason | Who it is waiting on, when the clock is on hold. |
| Area Entered | When it entered the area. |
| Days in Status | Days in this step. |
| Days in Area | Days in the area, holds included. |
| Team Days | Days in the area with the clock running. |
| Hold Days | Days in the area on hold. |
| Age Group | Its age group, by Days in Area. |
| Target days | The area's target. |
| Over Target | Yes when Team Days is more than the area's target. |
| Status target days | The step's own target. |
| Over Status Target | Yes when Days in Status is more than the step's target. |
| Workflow Entered | When timing of the workflow began. |
| Timed by | Whether its statuses were grouped by action number or by date. |

### Finished Times

Time each record spent in each workflow step, worked out from Status History. One row for each step that has ended and each workflow that has finished. A workflow whose start wasn't seen gets no total.

- **Filled in by:** The Data Hub
- **Edit it?** No
- **Technical tab** (hidden)

| Column | What it holds |
|---|---|
| Record ID | The proposal or award. |
| Action | The action number, if Status History has it. |
| Type | What kind of action it was. |
| Workflow | The workflow. |
| Level | Step, or Whole workflow. |
| Status | The step's status, or the one that ended the workflow. |
| Sub-status | Its sub-status. |
| Team | Who had it. |
| Clock | Running or On hold. |
| Waiting on | Who it was waiting on. |
| Entered | When it began. |
| Left | When it ended. This sets the fiscal year. |
| Days | All days. |
| Team Days | Days with the clock running. |
| Hold Days | Days on hold. |
| How it left | What it moved to. |
| Timed by | Whether its statuses were grouped by action number or by date. |
| Fiscal Year | The fiscal year it ended. |
| Fiscal Month | The month of the fiscal year it ended. |

### Log

Every load, refresh and setting change. Loads, refreshes, updates, snapshots, settings saved in the Set up panel, and what changed in the Statuses document. Read it first when a load fails.

- **Filled in by:** The Data Hub
- **Edit it?** No
- **Technical tab** (hidden)

| Column | What it holds |
|---|---|
| When | Date and time. |
| Action | What was done. |
| Detail | What happened. |
| Status | OK, REVIEW or FAIL. |
| Rows | How many rows, for a load. |
| Who | The account that ran it. |

### DASH_ tabs

The formulas behind each dashboard page: DASH_Overview, DASH_Submissions, DASH_Awards, DASH_Expenditures, DASH_Health, DASH_Timeline and DASH_Check.

- **Filled in by:** The Data Hub
- **Edit it?** No
- **Technical tabs** (hidden)

The top rows hold the filters a viewer has chosen. Below them is one block of formulas for each chart. **Download** on a chart gives you the same formulas with the rows behind them, which is the easiest way to check a number. DASH_Check tests every measure for errors.

### The AI copy (a separate file)

A copy with values only, written after each load for the Data Hub Assistant. Share this file, not the workbook.

| Tab | What it holds |
|---|---|
| DATA | One table of awards, submissions and spending. Spending is added up by project, fund, department, month, cost category and cost share. Columns you add on the Data Dictionary come too. |
| GUIDE | What each tab, column and measure means, the notes, the checks and the monthly totals. |
| Award Summary | One row per award, with its position when the copy was made: dates, Active, days left, budget, spent, balance, pace, financial status, PI and co-PIs. It holds every award loaded, including those from before the first fiscal year. |
| Projects | One row per project in the financial system, with the award it belongs to. |
| Status History | Every status of every proposal and award, with its date. |
| Status Tracking | Records in a timed workflow now: where each one is, for how many days, and whether it is over its target. |
| Finished Times | How long finished workflows and steps took. Level = Whole workflow or Step. |
| Data Quality | What the Data Hub found to fix: one row per item, with the kind of problem under Issue. |
| Year-End Snapshots | Figures as they stood when a year end was saved. |
| ID List | Which proposal each award number belongs to. |
| Org Map | Departments and the college each belongs to today. |
| Fund List | Fund codes, and which are cost share. |
| Statuses | What each status means and whether it counts, from the Statuses document. |
| Types | What each award and submission type counts as, from the Statuses document. |
| Workflows | The steps that are timed, their teams and targets, from the Statuses document. |
| Datasets you add | Each on a tab of its own. |

DATA starts at the first loaded fiscal year. Today's position (active awards, days left, pace, balances and service levels) is as of when the copy was made. A tab with nothing on it is left out. A field marked **No** under **Assistant sees** is left blank. If it is hidden on Awards, Submissions or Expenditures, it is blank on every tab.

## 5. Every measure

Each row is on the **Measures** tab. To change how one is worked out, edit its **Filters** there, then refresh. "How it's worked out" shows the built-in filters.

**From Submissions**

| Measure | What it means | How it's worked out |
|---|---|---|
| Proposals submitted (`sub_count`) | Proposals submitted in the period. The Statuses document says which statuses and types count. | Count of rows where `Is Counted=Yes` |
| Amount requested (`sub_amount`) | Total sponsor costs requested by the proposals counted in the period. | Total of Amount where `Is Counted=Yes` and `Include Dollars=Yes` |
| Submissions won (`sub_awarded`) | Counted submissions whose status says the sponsor said yes. | Count of rows where `Is Counted=Yes` and `Outcome=Won` |
| Submissions decided (`sub_decided`) | Counted submissions that were won or not won. Withdrawn proposals and others marked "Leave out" are not part of it. | Count of rows where `Is Counted=Yes` and `Decided=Yes` |
| Awaiting a decision (`sub_undecided`) | Counted submissions with no decision yet. They are left out of the success rate until there is one. | Count of rows where `Is Counted=Yes` and `Outcome=Undecided` |
| Success rate (`sub_success`) | Submissions won divided by submissions decided (won or not won). Undecided and withdrawn proposals are left out. | `sub_awarded` ÷ `sub_decided` |
| Pre-proposals submitted (`pre_count`) | Pre-proposals and letters of intent, counted apart from proposals so that nothing is counted twice. | Count of rows where `Is Counted=Separately` |
| Pre-proposal amount (`pre_amount`) | Total sponsor costs on pre-proposals. Not part of the amount requested. | Total of Amount where `Is Counted=Separately` and `Include Dollars=Yes` |
| Median days to award (`sub_days`) | Median days from submission to the first award date, for the submission types that the Statuses document includes (usually not supplements). | Median of Days to Award where `Is Original=Yes` and `Was Awarded=Yes` |

**From Awards**

| Measure | What it means | How it's worked out |
|---|---|---|
| Awards received (`awd_amount`) | Total of award increments received in the period. | Total of Amount where `Include Dollars=Yes` |
| Award increments (`awd_count`) | Award increments received in the period. The Statuses document says which award types count (usually not no-cost extensions or corrections). | Count of rows where `Is Counted=Yes` |
| New awards (`awd_new`) | First increments of new awards. | Count of rows where `Is New=Yes` |
| Median award increment (`awd_median`) | Middle award increment by amount, for the award types that count. | Median of Amount where `Is Counted=Yes` |

**From Expenditures**

| Measure | What it means | How it's worked out |
|---|---|---|
| Expenditures (direct + indirect) (`exp_total`) | Spending on sponsored projects, excluding cost share. | Total of Amount where `Is Cost Share<>Yes` |
| Direct costs (`exp_direct`) | Spending in every cost category that is not indirect, excluding cost share. | Total of Amount where `Is Cost Share<>Yes` and `Cost Group=Direct` |
| Indirect costs (F&A) (`exp_indirect`) | Indirect (F&A) costs, excluding cost share. The "Indirect cost categories" setting says which cost categories are indirect. | Total of Amount where `Is Cost Share<>Yes` and `Cost Group=Indirect` |
| Cost share spent (`exp_costshare`) | Institutional cost share spent on sponsored projects. Never part of sponsored spending. | Total of Amount where `Is Cost Share=Yes`, plus `cs_file` |
| Effective indirect rate (`exp_rate`) | Indirect (F&A) costs divided by direct costs, excluding cost share. | `exp_indirect` ÷ `exp_direct` |

**From Cost Share**

| Measure | What it means | How it's worked out |
|---|---|---|
| Cost share from its own file (`cs_file`) | Cost share spending loaded from the Cost Share file. Included in Cost share spent. | Total of Amount |

**From Award Summary** (as of today, unless it says otherwise)

| Measure | What it means | How it's worked out |
|---|---|---|
| Active awards (`hl_active`) | Awards whose latest end date, across all increments, is today or later. The award's status is not used. | Count of rows where `Active=Yes` |
| Ending in 30 days (`hl_end30`) | Active awards whose latest awarded increment ends within 30 days. | Count of rows where `Active=Yes` and `Days Left<=30` |
| Ending in 60 days (`hl_end60`) | Active awards whose latest awarded increment ends within 60 days. | Count of rows where `Active=Yes` and `Days Left<=60` |
| Ending in 90 days (`hl_end90`) | Active awards whose latest awarded increment ends within 90 days. | Count of rows where `Active=Yes` and `Days Left<=90` |
| Ahead of time (`hl_ahead`) | Active awards whose % of budget spent is more than the tolerance above their % of time elapsed. The tolerance is the "Spending pace tolerance (points)" setting: 15 percentage points unless changed on the Settings tab. Example: with 40% of the time gone, an award is ahead once more than 55% of its budget is spent. | Count of rows where `Pace=Ahead` |
| Budget of active awards (`hl_budget_active`) | Total awarded to date on active awards. | Total of Budget where `Active=Yes` |
| Overspent on closed awards (`hl_overspent`) | Spending above budget on awards closed in the financial system, by the fiscal year the award ended. Amounts under "Ignore balances under ($)" on the Settings tab ($100 unless changed) are treated as zero. | Total of Overspent where `Financial Status=Closed` |
| Behind on spending (`hl_behind`) | Active awards whose % of budget spent is more than the tolerance below their % of time elapsed. The tolerance is the "Spending pace tolerance (points)" setting: 15 percentage points unless changed on the Settings tab. Example: with 40% of the time gone, an award is behind while less than 25% of its budget is spent. | Count of rows where `Pace=Behind` |
| Unspent on closed awards (`hl_unspent`) | Budget left on awards closed in the financial system, by the fiscal year the award ended. Balances under "Ignore balances under ($)" on the Settings tab ($100 unless changed) are treated as zero. | Total of Unspent where `Financial Status=Closed` |
| Closed awards with unspent budget (`hl_unspent_n`) | Closed awards that left budget unspent. | Count of rows where `Financial Status=Closed` and `Unspent>0` |
| Budget of closed awards (`hl_budget_closed`) | Total budget of awards closed in the financial system. | Total of Budget where `Financial Status=Closed` |
| Unspent as % of budget (`hl_unspent_pct`) | Unspent budget divided by the budget of closed awards. | `hl_unspent` ÷ `hl_budget_closed` |
| Overspent closed awards (`hl_overspent_n`) | Closed awards that spent more than their budget. | Count of rows where `Financial Status=Closed` and `Overspent>0` |

**From Finished Times**

| Measure | What it means | How it's worked out |
|---|---|---|
| Median days to finish (`sl_days`) | Median days from a workflow's first timed status to its last, by the date it finished. Team time and time on hold together. | Median of Days where `Level=Whole workflow` |
| Median team days (`sl_team`) | Median days the clock was running, for workflows finished in the period. Time on hold is left out. | Median of Team Days where `Level=Whole workflow` |
| Median days on hold (`sl_hold`) | Median days spent waiting on someone else, for workflows finished in the period. | Median of Hold Days where `Level=Whole workflow` |
| Median days in a step (`sl_step`) | Median days a team had a record before passing it on. | Median of Team Days where `Level=Step` and `Clock=Running` |
| Records finished (`sl_count`) | Records that finished a workflow in the period. | Count of rows where `Level=Whole workflow` |

## 6. Every setting

Each row is on the **Settings** tab.

**Branding**

| Setting | Default | What it does |
|---|---|---|
| Institution name | Example University | Shown in the dashboard header, page headlines and the AI copy. |
| Office name | Office of Research Administration | Shown under the institution name. |
| Contact for questions | (blank) | An email address or team name. The assistant tells users to contact it. |
| Logo link | (blank) | A public link to a PNG or SVG logo, or a Drive file ID. Leave blank for no logo. |
| Brand color | #332288 | Used for the header, buttons and the first chart series. Type a HEX value (#0033A0) or RGB (0, 51, 160) from your brand guide; Pantone numbers are print inks, so use the screen value the guide lists beside them. |
| Second brand color | (blank) | Optional, for two-color brands. Shown in the header stripe, tab and tile accents, and as the second chart series when it stays distinct for color-blind readers. Use the screen (HEX or RGB) value from your brand guide. |
| Current-year color | #332288 | Charts draw the current fiscal year in this color and earlier years in lighter tints of it. |

**Fiscal year**

| Setting | Default | What it does |
|---|---|---|
| Fiscal year starts in | 7 | July (July 1 – June 30), October (October 1 – September 30) or January (January 1 – December 31). |
| First fiscal year to load | Auto | Auto = one year before the years shown, moving on by itself each fiscal year. Or type a year such as 2021. Earlier submissions are skipped. |
| Fiscal years shown | 5 | The current year and the years before it, oldest first. |
| As-of date | Today | Today, or a fixed date such as 2026-06-30 to check the Data Hub against a report from that day. Active awards, ending soon, pace and service levels use it. |
| Load earlier award history | Yes | Yes = awards and expenditures from before the first fiscal year are loaded too, so each award's budget, spending, sponsor, and PI are as complete as possible; few awards will exceed this length of time. They are never charted by year. |

**Counting rules**

| Setting | Default | What it does |
|---|---|---|
| Research program types | Research-Basic, Research-Applied, Research-Development | Program types grouped as Research (the HERD Survey grouping). Separate with commas. |
| Indirect cost categories | Facilities and Administration, F&A, Indirect Costs | Expenditure categories that are indirect (F&A) costs. Every other category is direct. |
| Cost share fund text | Cost Share | When projects have no Cost Share column, a fund whose description contains this text is cost share. |
| Closed project statuses | Closed | Used with a Projects export: project statuses that mean closed after the final invoice. An award is closed when all its projects are; cost share projects are not considered. |
| Canceled project statuses | Cancelled, Canceled | Canceled projects are ignored when deciding whether an award is closed. |
| Parts in a base number | 1 | How many parts of a proposal ID, separated by "-" or ".", make up the number that its supplements and continuations share. 1: 4015732-01 belongs to 4015732 (InfoEd, Kuali). 2: 26-0001-P0001 belongs to 26-0001 (Cayuse). 0: the whole ID. An ID with its own line on the ID List always stays separate. |
| Characters in a base number | 0 | Only when IDs have no separators: how many characters at the start make up the base number. 0 = use the parts above. |
| Award numbers can equal proposal IDs | No | Yes when your two systems use the same number for the same award. Used after the ID List, to link spending to awards when there is no Projects export. |

**Portfolio health**

| Setting | Default | What it does |
|---|---|---|
| Ending soon windows (days) | 30, 60, 90 | The windows you can choose on the Awards ending soon table. The three tiles are fixed at 30, 60 and 90 days; to change one, edit its Filters on the Measures tab. |
| Spending pace tolerance (points) | 15 | An active award is on pace when its % of budget spent is within this many percentage points of its % of time elapsed. Above that it is Ahead of time; below it, Behind on spending. Example with 15: at 40% of the time, on pace is 25% to 55% spent. |
| Ignore balances under ($) | 100 | On closed awards, an unspent or overspent amount smaller than this counts as zero. |

**Service levels**

| Setting | Default | What it does |
|---|---|---|
| Count business days | No | No = calendar days (default). Yes = weekdays only, skipping the holiday list. Applies to every service level. |
| Holiday list | (blank) | Dates (yyyy-mm-dd) skipped when counting business days. Separate with commas. |
| Aging buckets (days) | 15, 30, 60 | Upper limits of the age groups: 0–15, 16–30, 31–60 and over 60 days. |

**Data**

| Setting | Default | What it does |
|---|---|---|
| Exports folder | (blank) | The Drive folder (link or ID) holding the exports. Each dataset can name its own folder below. |

**Dashboard**

| Setting | Default | What it does |
|---|---|---|
| Dashboard fiscal year | Current | "Current" follows the latest data. A year such as 2026 pins the dashboard to that year. |
| Dashboard link | (blank) | The web app link from Deploy › New deployment. Shown on Start Here and given to the assistant. |
| Assistant link | (blank) | Optional: where people open the AI assistant that reads the AI copy. |
| Write the AI copy | Yes | Yes = after each load and refresh, write the values-only AI copy that the Data Hub Assistant answers from. |
| AI copy file | (blank) | Filled in the first time the AI copy is written (next to this Data Hub). Share that file, view only, with the people or assistant who use it. |

**Schedule**

| Setting | Default | What it does |
|---|---|---|
| Daily refresh hour | 6 | Hour of the day (0–23, the Sheet's time zone) for the morning load and refresh. |

**Updates**

| Setting | Default | What it does |
|---|---|---|
| Update source | matt-g-smith-jd-mba/Open-Source-Research-Administration-AI-Tools | GitHub repository checked by "Check for updates". |

**Data (one set per export)**

| Setting | What it does |
|---|---|
| *Export* file name contains | Text in the export's file name that says which dataset it is (for example "Award"). The newest matching file in the folder is loaded. |
| *Export* folder | A different Drive folder for this export only. Blank = the Exports folder. |
| *Export* preset | The column names of a known system (InfoEd, Oracle), or Custom to use the Data Dictionary's "Your column name." |

## 7. Every check

The **Checks** tab runs these after every load. **PASS** is as expected, **REVIEW** means some numbers may be affected, **FAIL** means fix it before you trust the pages, and **INFO** is only a count. You also get one check for each figure in a year-end snapshot, showing what has changed since it was saved.

| Check | If it isn't right | What to do |
|---|---|---|
| The latest Statuses document has mistakes, so the last good version is in use | REVIEW | Checks says what to fix. |
| Each data tab: rows loaded | FAIL when empty (INFO for optional tabs) | Load the export from Set up › Load, or check its folder and file name on Settings. |
| Each data tab: departments not in the Org Map | REVIEW | Add the missing departments to the Org Map (Data Quality lists them), then refresh. |
| Each data tab: every row has its calculated columns | FAIL | Reload this export (Data Hub › Reload one export). A load that stops part way leaves rows without formulas. |
| Expenditures: spending on projects not linked to an award ($) | REVIEW | Data Quality lists the projects. Their award is missing from the Awards export, or its number is missing from the ID List (or Projects). |
| Expenditures: rows whose project is not in Projects | REVIEW | These rows count as sponsored spending (not cost share) until the project is in the Projects export. |
| Cost Share: spending on projects not linked to an award ($) | REVIEW | Their award is missing from the Awards export, or its number is missing from the ID List (or Projects). |
| Cost share is in both the Cost Share file and Expenditures (rows in Expenditures) | REVIEW | Leave cost share out of the Expenditures export, so it is not counted twice. |
| Submissions: rows not counted because their status or type is not in the Statuses document | REVIEW | Data Quality lists them. Add the status or type to your Statuses document; the next load picks it up. |
| Submissions: rows whose record is not in Status History | REVIEW | Data Quality lists them. The Status History export should cover every record in Awards and Submissions. |
| Awards: rows not counted because their status or type is not in the Statuses document | REVIEW | Data Quality lists them. Add the status or type to your Statuses document; the next load picks it up. |
| Awards: rows whose record is not in Status History | REVIEW | Data Quality lists them. The Status History export should cover every record in Awards and Submissions. |
| Award Summary budgets add up to the Awards tab ($ difference) | FAIL | Rebuild the summaries (Data Hub › Refresh summaries and checks). |
| Monthly Summary matches the Awards tab ($ difference) | FAIL | Rebuild the summaries (Data Hub › Refresh summaries and checks). If it persists, rows have dates outside the loaded fiscal years. |
| Monthly Summary matches the Submissions tab ($ difference) | FAIL | Rebuild the summaries (Data Hub › Refresh summaries and checks). If it persists, rows have dates outside the loaded fiscal years. |
| Monthly Summary matches the Expenditures tab ($ difference) | FAIL | Rebuild the summaries (Data Hub › Refresh summaries and checks). If it persists, rows have dates outside the loaded fiscal years. |
| Monthly Summary matches the Cost Share tab ($ difference) | FAIL | Rebuild the summaries (Data Hub › Refresh summaries and checks). If it persists, rows have dates outside the loaded fiscal years. |
| Statuses in Status History that are not in the Statuses document | REVIEW | Data Quality lists them. Add a row for each to your Statuses document. |

---

MIT license. Copyright © 2026 Smith-Atlas LLC.
