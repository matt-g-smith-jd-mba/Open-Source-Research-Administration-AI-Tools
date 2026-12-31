# Research Administration Data Hub: setup and administration guide

Version 1.0.0. For the person who installs the Data Hub and keeps it running. Allow about two hours for setup, most of it waiting for the first load. You don't need to write code: everything is done from the Data Hub menu and a few tabs.

People who only use the dashboard or the assistant need the [**User Guide**](https://github.com/matt-g-smith-jd-mba/Open-Source-Research-Administration-AI-Tools/blob/main/SA-1019-V1-Research-Administration-Data-Hub/docs/User%20guide.md) instead.

## Contents

1. **[What you are setting up](#1-what-you-are-setting-up)**
2. **[Before you start](#2-before-you-start)**
3. **[Get your copy](#3-get-your-copy)**
4. **[Run Set up](#4-run-set-up)**<br>[Step 1: Branding](#step-1-branding) · [Step 2: Fiscal year](#step-2-fiscal-year) · [Step 3: Data](#step-3-data) · [Step 4: Counting and time](#step-4-counting-and-time) · [Step 5: Org Map](#step-5-org-map) · [Linking spending to awards](#linking-spending-to-awards) · [Step 6: Load](#step-6-load) · [Step 7: Schedule](#step-7-schedule) · [Step 8: Dashboard](#step-8-dashboard)
5. **[The Statuses document](#5-the-statuses-document)**<br>[Status History: one source for every status](#status-history-one-source-for-every-status) · [Year-end snapshots](#year-end-snapshots)
6. **[Check the first load](#6-check-the-first-load)**
7. **[Set up the Data Hub Assistant](#7-set-up-the-data-hub-assistant)**
8. **[Running it day to day](#8-running-it-day-to-day)**
9. **[Changing what it shows](#9-changing-what-it-shows)**<br>[Charts tab: titles, captions, order, on or off](#91-charts-tab-titles-captions-order-on-or-off) · [Measures tab: how each number is worked out](#92-measures-tab-how-each-number-is-worked-out) · [Data Dictionary: columns of each export](#93-data-dictionary-columns-of-each-export) · [Service levels](#94-service-levels)
10. **[Adding data](#10-adding-data)**<br>[A column your export has](#101-a-column-your-export-has) · [A whole new dataset](#102-a-whole-new-dataset) · [A chart of your own](#103-a-chart-of-your-own)
11. **[Updating the Data Hub](#11-updating-the-data-hub)**<br>[One-step update](#one-step-update) · [Manual update](#manual-update)
12. **[Troubleshooting](#12-troubleshooting)**
13. **[Reference](#13-reference)**<br>[The Data Hub menu](#the-data-hub-menu) · [Settings](#settings) · [Dashboard pages and charts](#dashboard-pages-and-charts) · [Tabs](#tabs)

---

## 1. What you are setting up

The Data Hub is a Google Sheet with code inside it. Each morning it:

1. finds your newest files in a Google Drive folder: awards, submissions, and status history from your proposal system; expenditures from your financial system; your list of departments; and your Statuses document, which says what counts;
2. loads them into its tabs, adds calculated columns (fiscal year, college, award key and so on) and checks them;
3. rebuilds the formula tabs that feed the **dashboard**, a web page your colleagues open from a link;
4. writes the **AI copy**, a values-only Google Sheet that the **Data Hub Assistant** answers questions from.

Every number on the dashboard is a formula in the workbook. Any chart can be downloaded with the formulas and the rows behind it, so anyone can check how a number was worked out.

## 2. Before you start

You need:

- **A Google Workspace account** at your institution. The dashboard is shared within your domain.
- **Exports that land in one Drive folder.** These can be scheduled reports emailed or saved to Drive, or files you drop in by hand. A file can be CSV, Excel, or a Google Sheet; a large CSV can be zipped. The Data Hub reads the newest file whose name contains a word you choose, such as "Award". Put the run date in the name, such as `Awards_06-30-2026.csv`: the latest date in the name is the newest file. Without one, the file changed last is the newest.

| Export | From | Needed? |
|---|---|---|
| Awards (one row per award increment) | Proposal system (for example InfoEd) | Yes |
| Submissions (one row per proposal submission) | Proposal system | Yes |
| Projects (one row per project, with its award) | Financial system (for example Oracle PPM) | Optional: without it, projects are worked out from Expenditures, Awards, and the ID List |
| ID List (proposal ID, award number) | Proposal system | Recommended: links the proposal system and the financial system when neither export carries the other's number |
| Expenditures (project × cost category × month) | Financial system | Yes |
| Org Map (department code, name, college or division code, name) | You, once; update it when colleges/divisions and/or departments change. An indented department hierarchy also works | Yes |
| Fund List (fund code and description) | Financial system | Optional: tells which projects are cost share |
| Statuses (one spreadsheet with the tabs Statuses, Types and Workflows) | You. Start from `templates/Statuses template.xlsx`. Update as they change over time. | **Yes: it decides what counts** |
| Status History (every status each record has had, with dates) | Proposal system | Recommended. Without it, the Data Hub starts its own from the current statuses |
| Cost Share (same columns as Expenditures) | Financial system | Optional: cost share spending, kept apart from sponsored spending |

**See an example of each file** in the [**Templates**](https://github.com/matt-g-smith-jd-mba/Open-Source-Research-Administration-AI-Tools/tree/main/SA-1019-V1-Research-Administration-Data-Hub/templates) folder. Its README lists the columns each file must have and the formats the Data Hub reads. Your headers can be different: you match them on the Data Dictionary.

**What each export should include**

- **Submissions:** every proposal submission for the current fiscal year to date plus the preceding five full fiscal years.
- **Awards:** every award increment for the current fiscal year to date plus the preceding five full fiscal years.
- **Expenditures:** all expenditures for the current fiscal year to date plus the preceding five full fiscal years.
- **Co-principal investigators (optional):** one column in Submissions and Awards, with the names separated by semicolons or line breaks. Commas don't separate names because a name can hold one. The dashboard doesn't use it, but the assistant uses it to answer questions such as "Which projects is this person on?"
- **Status History:** every record that is in Submissions and Awards with **ALL** of its statuses. See `templates/Status History_MM-DD-YYYY.csv` for the columns.
- **Cost Share:** only cost share spending, and leave it out of main Expenditures file. Checks warns if it is in both.
- Send a full replacement each time. Keep no-cost extensions, corrections, credits and $0 rows; the Data Hub decides what counts. Amounts such as `$(4,220.00)` are read as credits.

**Dashboard ownership and sharing**

- **A decision about who owns it.** The dashboard runs as the person who publishes it, and the morning refresh runs as the person who turns it on. Use an account that won't leave, or a shared drive that your office controls. If the owner leaves, someone else must republish the dashboard and turn the schedule back on.
- **Your institution's data rules.** The workbook holds record-level data. Share it only with the people who maintain it. The dashboard and the AI copy are what everyone else uses.

## 3. Get your copy

1. Open the [**Data Hub link**](https://docs.google.com/spreadsheets/d/1fcQ1U1FTSqX-vVAnOsFuE8KzQepqOtb730hjog9PJfo/copy) and choose **Make a copy**. Put it in the Drive folder or shared drive your office controls.
2. Give it a name, for example "Research Administration Data Hub."
3. Open **File › Settings** and set the **time zone** to your own (for example Boise, Mountain Time). Dates and the morning refresh use it.
4. Reload the page. A **Data Hub** menu appears to the right of Help. If it doesn't, wait a few seconds and reload again.

The copy holds made-up sample data for "Example University", so every page works before you load anything. Your first real load replaces it.

## 4. Run Set up

Choose **Data Hub › Set up…**. The first time, Google asks you to allow the permissions the Data Hub needs:

| Permission | Why |
|---|---|
| See and edit your spreadsheets | Write the tabs of this workbook and the AI copy |
| See and edit your Drive files | Read the exports folder, save chart downloads and the AI copy |
| Run when you are not present | The morning refresh and long loads that continue in the background |
| Connect to an external service | Check GitHub for updates and build chart downloads |
| Display content in Google apps | The Set up panel and messages |
| See your email address | Record who did what on the Log tab |
| Manage your Apps Script projects and deployments | Install updates in one step (section 11) |

Then work through the panel's steps (Welcome, Branding, Fiscal year, Data, Counting and time, Org Map, Load, Schedule, Dashboard), choosing **Save and continue** after each. **Start Here** in the workbook shows a checklist that turns green as each step is done.

### Step 1: Branding

- **Institution name, office name, contact.** These are shown on the dashboard and the AI copy. The contact is who people write to with questions.
- **Logo.** A Drive file link or a web address. A PNG with a transparent background looks best; empty space around the logo is trimmed so it fills its space.
- **Brand color.** Type the screen value from your brand guide as HEX (`#0033A0`) or RGB (`0, 51, 160`), or use the picker. Pantone numbers are print inks and can't be converted exactly; brand guides list the screen value beside each Pantone color.
- **Second brand color** (optional, for two-color brands). It is used in the header stripe, the tab underline and the tile tops, and as the second chart series when it stays distinct for color-blind readers. The panel tells you if it doesn't.
- **Current-year color.** Charts draw the current year in it and earlier years in lighter tints.

The preview shows the header and chart colors as you type.

### Step 2: Fiscal year

- **Starts in:** July, October, or January. Fiscal years are named by the year they end in (July 2026 – June 2027 is FY2027).
- **First fiscal year to load.** *Auto* keeps one year before the years shown and moves on by itself each fiscal year. Or type a year. Earlier submissions are skipped; earlier awards and expenditures are kept for budgets and balances, but not charted by year.
- **Fiscal years shown:** how many years the charts compare (default 5).
- **As-of date:** leave it as *Today*. To check the Data Hub against an older report, type that report's date, such as 2026-06-30. Active awards, ending soon, pace and service levels then use that day. Change it back afterwards.

### Step 3: Data

1. Paste the link of the **exports folder** and choose **Check folder**. The panel lists each dataset, the file it found and whether every required column was recognized.
2. For each export, set the text its **file name contains** if the default doesn't match, and choose a **preset**:
   - **InfoEd** and **Oracle** presets know those systems' standard column names.
   - **My own column names** uses the Data Dictionary (see 9.3). Choose it when your reports use different headers.
3. A red "missing" list means a required column wasn't found. Either fix the report, or type your column's header in the Data Dictionary's **Your column name** (several names can be listed, separated by `|`).

### Step 4: Counting and time

Before this step, fill in your Statuses document (section 5) and put it in the exports folder.

- **Which IDs belong together.** Supplements and continuations usually share a base number with the original proposal. Choose how your system writes it; the page shows your own IDs with the base number each would get.

| Choice | Example | Systems |
|---|---|---|
| The first part | 4015732-01 → 4015732 | InfoEd, Kuali |
| The first two parts | 26-0001-P0001 → 26-0001 | Cayuse |
| The first three parts | | |
| The whole ID | Nothing is shared | |
| The first characters | G00123A → G00123, with 6 characters | IDs without "-" or "." |

  Check the preview before you load. If one base number has hundreds of IDs, the choice is wrong.
- **What your status export holds:** the full history, or only the current status. With only the current status, the Data Hub adds each change it sees, so the history builds up from your first load.
- **Counting days:** calendar days or business days, with your holidays. Your targets are read as the same kind of days.

### Step 5: Org Map

The Org Map lists every department code and name with its college code and name. Pages roll up by college through it. Load it like the other exports (a file whose name contains "**Org Map**", with the columns Department Code, Department Name, College Code, College Name), or type it straight into the Org Map tab. After the first load, the Data Quality tab lists any department in your exports that is missing from the Org Map. When a department moves college, change it here; history follows the department's college *today*.

**No departments in your exports?** List each college as its own department on the Org Map, and put the college in the export's department column. Every record needs a department or college code or name that is on the Org Map; Checks counts the ones that aren't.

**A department hierarchy** works too: a spreadsheet with one column per level and the description in the last column. On Settings, **Org Map tab** names the tab to read (default *Department*), and **College level in the hierarchy** says which level is the college or division, counting the top as 1 (default 4). The file can be a Google Sheet filled by IMPORTRANGE; the morning refresh notices when its contents change.

**Departments the file doesn't have**, such as inactive ones on older awards: type them on the **Org Map Additions** tab, with the name exactly as your export spells it. They are added on every load.

### Linking spending to awards

The Data Hub matches spending to awards through Projects. If you have no Projects export, it works one out: each project's award comes from Expenditures, and the award's proposal comes from the **ID List**. If your two systems use the same number for newer awards, set **Settings › Award numbers can equal proposal IDs** to Yes; the ID List is still checked first. An award is closed when its current status has the award state *Closed* in your Statuses document.

IDs match on their base number (step 4). An ID with its own line on the ID List, such as 4015732.M, is kept separate.

### Step 6: Load

Choose **Load all exports now**. The load runs in the background, so you can close the panel.

- A large expenditure export (150,000+ rows) takes 20–70 minutes. **Data Hub › Load status** shows progress.
- Google stops any single run after 6 minutes. The Data Hub saves its place and continues by itself. If nothing moves for 15 minutes, choose **Data Hub › Resume load**.
- If a load fails, the previous data is put back, and the Log tab says why.

### Step 7: Schedule

Choose the hour of the **morning refresh** and turn it on. It should run after your exports arrive. Each morning it loads any export that changed, or, if none did, refreshes the summaries so that "today" moves on.

### Step 8: Dashboard

The dashboard is published from the workbook's code. Do this once:

1. **Extensions › Apps Script.**
2. **Deploy › New deployment.** Click the gear next to "Select type" and choose **Web app**.
3. Description: "Dashboard". **Execute as: Me.** **Who has access: Anyone within** *your domain*.
4. **Deploy**, allow the permissions, and **copy the Web app URL**.
5. Back in the panel (or on Settings), paste it into **Dashboard link**.

Share that link with colleagues. Updates installed with **Data Hub › Install** update republish it at the same address.

## 5. The Statuses document

This document is the only place that decides what counts, what an open or closed award is, what a success is, and how long each step should take. Make it from `templates/Statuses template.xlsx`, upload it as a Google Sheet to the exports folder, and give editing rights only to the people who own these definitions. The Data Hub reads the latest version each morning.

| Tab | One row for each | Main columns |
|---|---|---|
| Statuses | status, and each sub-status | Counts as submitted; Award state (None, Pending, Open, Closed); Outcome (Undecided, Won, Not won, Leave out) |
| Types | submission type and award type | Counts (Yes, No, Separately); Include dollars; Include in days to award |
| Workflows | step of each workflow | Team; Clock (Running, On hold, Stopped); Target days; Ends the workflow |

**How it is applied**

- A proposal submission counts when both its status and its type count. An award increment counts when its type counts.
- **Success rate = won ÷ (won + not won).** Undecided proposals are left out until there is a decision, and so are statuses marked *Leave out*, such as Withdrawn.
- **Pre-proposals** marked *Separately* have their own count, so a pre-proposal and its full proposal are never two proposals.
- A status or type that is not in the document is **not counted**. Checks says how many rows that affects, and Data Quality lists them.
- Names match ignoring capitals and a trailing `*`. Type `(blank)` as the type to cover rows with none.

**Changing a rule without changing past numbers**

1. On the old row, type the last day it applies under **Effective to**.
2. Add a new row with the new answer, and the first day it applies under **Effective from**.

Each record keeps the row in effect on its submission or award date. If you change an answer on an existing row instead, past numbers change too; the Log lists each change and the load is marked REVIEW.

**If the document has a mistake,** such as two rows in effect at once, the Data Hub keeps using the last good version, loads everything else, and says what to fix on Checks.

### Status History: one source for every status

A record's status is always the latest entry in Status History, up to the as-of date. The status columns in Awards and Submissions are used only until there is a Status History file.

| Column | Needed? | Notes |
|---|---|---|
| Proposal ID | Yes | The same ID as in Awards and Submissions |
| Action Number | If you have it | The increment, amendment, or modification the status belongs to |
| Action Type | If you have it | Supplement, continuation, no-cost extension, and so on |
| Status | Yes | Spelled as in the Statuses document |
| Sub-status | If you have them | |
| Status Date | Yes | With the time, if your system has it |
| Sequence | If you have it | The order of statuses set at the same time |

A submission is tied to its own statuses by action number. Without one, it takes the statuses from its submission date up to the record's next submission. The **Status Matched By** column on Submissions says which way was used, and **Timed by** says the same for workflow times.

### Year-end snapshots

The pages always show live numbers, so a correction in a source system changes past years. When a fiscal year is final in your financial system, choose **Data Hub › Save year-end snapshot…**. It saves the year's figures for the university and for each college as organized that day. Checks then shows how far each main figure has moved since. College totals on the pages always follow your current Org Map.

## 6. Check the first load

1. **Checks tab.** Every check should say PASS. REVIEW means something to look at (for example expenditures on projects with no award); FAIL means something is wrong (for example a required column was empty).
2. **Data Quality** (Data Hub › Show technical tabs) lists the rows behind each REVIEW, to correct in the source systems.
3. **Compare three numbers** with reports you trust, for example this year's award dollars, last year's expenditures, and the number of submissions last year. Use **Download** on the dashboard chart to see exactly which rows were counted.
4. **Data Hub › Run test build (timing)** times every page against your data. Pages should take under 30 seconds the first time and are instant after that.

## 7. Set up the Data Hub Assistant

The assistant answers questions in plain English from the AI copy, and checks every number against the Data Hub's monthly totals. After each answer it offers a workbook that shows how the number was worked out.

1. **The AI copy.** It is written after each load, next to the workbook, as "*Workbook name* (AI copy)". Its link is on **Settings › AI copy file**. To write it now: **Data Hub › Write the AI copy now**.
2. **Choose what the assistant can see.** On the Data Dictionary, set **Assistant sees** to **No** for any field to keep out, for example PI or Co-PIs. The next AI copy leaves it blank on every tab. The copy holds everything else in the Data Hub: every award, proposal and expenditure, each award's position today, projects, status history, service levels, data quality, the reference lists, and any columns or datasets you added.
3. **Upload the skill/plugin.**: Upload `data-hub-assistant.zip` from the release to your "skills" or "plugins" area. Your AI system may require the `data-hub-assistant` skill to be saved as either a .zip or a .skill file before you can upload it.
4. **Give it the AI copy.** Use either way; both work the same:
   - **Google Drive:** connect a Google account that can open the AI copy.
   - **Knowledge:** add the AI copy to the assistant's Knowledge. Some AI systems (e.g., Amazon Bedrock-based tools) bring it in as an Excel (.xlsx) file, which the assistant reads directly. If the system's code tool can't open Knowledge files, the assistant totals the rows with the system's own spreadsheet tool and checks them against the Data Hub's monthly totals. The workbook then shows the totals and checks, but not each row. Check whether your system updates the file each day. If it doesn't, replace it when you need newer numbers.
5. **Make a project** named "**Data Hub Assistant**" with these instructions:
   > Answer questions about research administration numbers with the Data Hub Assistant skill. The data is the spreadsheet "*WORKBOOK NAME* (AI copy)". Use the Excel (.xlsx) file in your Knowledge if there is one. Look in Google Drive only if there isn't. Follow the skill's steps to work out and check every number: with its scripts, or with your spreadsheet tool if your code tool can't open Knowledge files. Answer in the chat, then ask in bold whether the person wants the verification spreadsheet. Build it only if they say yes.

   If the AI copy is an Excel (.xlsx) file in the assistant's Knowledge (e.g., Amazon Bedrock-based tools), use these instead. They keep the assistant from searching Google Drive, which takes time and adds cost:
   > Answer questions about research administration numbers with the Data Hub Assistant skill. The data is the Excel file "*WORKBOOK NAME* (AI copy).xlsx" in your Knowledge. It is synced from a Google Sheet and holds the same data, so don't look for the Google Sheet or search Google Drive. If the person attached a copy to the chat, use that one instead. Follow the skill's steps to work out and check every number: with its scripts if the file is attached to the chat, or with your spreadsheet tool if it is in Knowledge. If you can't read the file, say so and ask the person to attach it. Give the date the data runs through. Answer in the chat, then ask in bold whether the person wants the verification spreadsheet. Build it only if they say yes.
6. **Turn on assistant tools.** In some AI systems (e.g., Amazon Bedrock-based tools), you may need to turn on tools that allow the assistant to run code, analyze spreadsheets, and create artifacts (e.g., Excel, Word), etc.
7. **Add conversation starters.** If your AI solution permits it, add conversation starters to help users know what types of questions they can ask.
8. **Share the AI copy.** View only, with the people who will use the assistant. Share the AI copy, not the Data Hub Google Sheet workbook.
9. Paste the project's link into **Settings › Assistant link** of the Data Hub Google Sheet workbook and run **Data Hub › Refresh summaries and checks**. An **Ask the Data Hub Assistant** button appears on the dashboard.

## 8. Running it day to day

| When | What to do |
|---|---|
| Each morning | Nothing; the refresh runs by itself. Glance at **Start Here › Status** or the **Checks** tab now and then. |
| A check says FAIL | Read its message on Checks and the latest entry on the **Log** tab. The previous data is still in place. |
| An export's column was renamed | Add the new header to **Your column name** on the Data Dictionary, then **Data Hub › Reload one export…**. |
| You fixed a file and want it in now | **Data Hub › Reload one export…** |
| A status, type, or target changed | Edit your **Statuses document**. The next load picks it up; the Log lists what changed. |
| A fiscal year is final | **Data Hub › Save year-end snapshot…** |
| Departments changed | Edit the **Org Map** (or replace its export) and reload it. |
| The dashboard looks out of date | **Data Hub › Refresh summaries and checks**. |
| A new version is announced | **Data Hub › Install update…** (section 11). |

What the dashboard shows while a load runs: pages already worked out stay available; others say the Data Hub is refreshing and come back when it finishes.

## 9. Changing what it shows

**Changing a rule or threshold,** such as the spending pace tolerance (15 percentage points) or the smallest balance to report ($100)? Edit its **Value** on the **Settings** tab, then choose **Data Hub › Refresh summaries and checks**. The [reference](Data%20Hub%20reference.md#2-assumptions-and-where-to-change-them) lists every assumption with its default and where to change it.

You can change titles, definitions, and charts on three tabs with no code. Changes show on the dashboard after the next refresh (**Data Hub › Refresh summaries and checks**).

### 9.1 Charts tab: titles, captions, order, on or off

Each row is a chart. Edit **Title**, **Caption** or **Order**, or set **On** to **No** to hide it. Don't change the **Chart ID** of a built-in chart; that's how the Data Hub recognizes it.

### 9.2 Measures tab: how each number is worked out

Each row is a measure: a count, sum, median, or ratio of one dataset, with filters.

| Column | Meaning |
|---|---|
| Measure ID | The name charts use. Keep it for built-in measures. |
| Name, Description | Shown on the dashboard, in downloads, and in the AI copy. |
| Dataset | The tab it reads: Awards, Submissions, Expenditures, Cost Share, Award Summary, Finished Times, or a dataset you added. |
| Aggregation | Count, Sum, Average, Median, or Ratio. |
| Value field | The column summed or counted (for a Ratio, `=` and the numerator's Measure ID). |
| Filters | Conditions, separated by `;`, for example `Is Cost Share=No; Cost Group=Indirect`. Use `=`, `<>`, `>`, `>=`, `<`, `<=`. |
| Second measure | For a Ratio, the denominator's Measure ID. For a Sum, a measure to add. |
| Year field | The column that sets the fiscal year (usually Fiscal Year; blank for "today" measures). |
| Format | count, money, percent, or days. |
| Target, Warning, Better | Optional thresholds; Better is "higher" or "lower". |
| On | No hides the measure everywhere. |

The built-in measures:

| Measure ID | Name | Definition | Worked out from |
|---|---|---|---|
| `sub_count` | Proposals submitted | Proposals submitted in the period. The Statuses document says which statuses and types count. | Submissions |
| `sub_amount` | Amount requested | Total sponsor costs requested by the proposals counted in the period. | Submissions |
| `sub_awarded` | Submissions won | Counted submissions whose status says the sponsor said yes. | Submissions |
| `sub_decided` | Submissions decided | Counted submissions that were won or not won. Withdrawn proposals and others marked "Leave out" are not part of it. | Submissions |
| `sub_undecided` | Awaiting a decision | Counted submissions with no decision yet. They are left out of the success rate until there is one. | Submissions |
| `sub_success` | Success rate | Submissions won divided by submissions decided (won or not won). Undecided and withdrawn proposals are left out. | Submissions |
| `pre_count` | Pre-proposals submitted | Pre-proposals and letters of intent, counted apart from proposals so that nothing is counted twice. | Submissions |
| `pre_amount` | Pre-proposal amount | Total sponsor costs on pre-proposals. Not part of the amount requested. | Submissions |
| `sub_days` | Median days to award | Median days from submission to the first award date, for the submission types that the Statuses document includes (usually not supplements). | Submissions |
| `awd_amount` | Awards received | Total of award increments received in the period. | Awards |
| `awd_count` | Award increments | Award increments received in the period. The Statuses document says which award types count (usually not no-cost extensions or corrections). | Awards |
| `awd_new` | New awards | First increments of new awards. | Awards |
| `awd_median` | Median award increment | Middle award increment by amount, for the award types that count. | Awards |
| `exp_total` | Expenditures (direct + indirect) | Spending on sponsored projects, excluding cost share. | Expenditures |
| `exp_direct` | Direct costs | Spending in every cost category that is not indirect, excluding cost share. | Expenditures |
| `exp_indirect` | Indirect costs (F&A) | Indirect (F&A) costs, excluding cost share. The "Indirect cost categories" setting says which cost categories are indirect. | Expenditures |
| `exp_costshare` | Cost share spent | Institutional cost share spent on sponsored projects. Never part of sponsored spending. | Expenditures |
| `cs_file` | Cost share from its own file | Cost share spending loaded from the Cost Share file. Included in Cost share spent. | Cost Share |
| `exp_rate` | Effective indirect rate | Indirect (F&A) costs divided by direct costs, excluding cost share. | Expenditures |
| `hl_active` | Active awards | Awards whose latest end date, across all increments, is today or later. The award's status is not used. | Award Summary |
| `hl_end30` | Ending in 30 days | Active awards whose latest awarded increment ends within 30 days. | Award Summary |
| `hl_end60` | Ending in 60 days | Active awards whose latest awarded increment ends within 60 days. | Award Summary |
| `hl_end90` | Ending in 90 days | Active awards whose latest awarded increment ends within 90 days. | Award Summary |
| `hl_ahead` | Ahead of time | Active awards whose % of budget spent is more than the tolerance above their % of time elapsed. The tolerance is the "Spending pace tolerance (points)" setting: 15 percentage points unless changed on the Settings tab. Example: with 40% of the time gone, an award is ahead once more than 55% of its budget is spent. | Award Summary |
| `hl_budget_active` | Budget of active awards | Total awarded to date on active awards. | Award Summary |
| `hl_overspent` | Overspent on closed awards | Spending above budget on awards closed in the financial system, by the fiscal year the award ended. Amounts under "Ignore balances under ($)" on the Settings tab ($100 unless changed) are treated as zero. | Award Summary |
| `hl_behind` | Behind on spending | Active awards whose % of budget spent is more than the tolerance below their % of time elapsed. The tolerance is the "Spending pace tolerance (points)" setting: 15 percentage points unless changed on the Settings tab. Example: with 40% of the time gone, an award is behind while less than 25% of its budget is spent. | Award Summary |
| `hl_unspent` | Unspent on closed awards | Budget left on awards closed in the financial system, by the fiscal year the award ended. Balances under "Ignore balances under ($)" on the Settings tab ($100 unless changed) are treated as zero. | Award Summary |
| `hl_unspent_n` | Closed awards with unspent budget | Closed awards that left budget unspent. | Award Summary |
| `hl_budget_closed` | Budget of closed awards | Total budget of awards closed in the financial system. | Award Summary |
| `hl_unspent_pct` | Unspent as % of budget | Unspent budget divided by the budget of closed awards. | Award Summary |
| `sl_days` | Median days to finish | Median days from a workflow's first timed status to its last, by the date it finished. Team time and time on hold together. | Finished Times |
| `sl_team` | Median team days | Median days the clock was running, for workflows finished in the period. Time on hold is left out. | Finished Times |
| `sl_hold` | Median days on hold | Median days spent waiting on someone else, for workflows finished in the period. | Finished Times |
| `sl_step` | Median days in a step | Median days a team had a record before passing it on. | Finished Times |
| `sl_count` | Records finished | Records that finished a workflow in the period. | Finished Times |
| `hl_overspent_n` | Overspent closed awards | Closed awards that spent more than their budget. | Award Summary |

### 9.3 Data Dictionary: columns of each export

One row per column of every dataset. **Your column name** is how your export spells it (several, separated by `|`). **Type** is text, number, money, date, or datetime. **Calculated** columns have a **Formula template** and are filled in by the Data Hub. **Assistant sees** controls the AI copy. Below the fields are the **Notes**.

### 9.4 Service levels

They come from the Workflows tab of your Statuses document and from Status History.

- **Waiting now:** Portfolio Health shows how many records are in each area today and for how long. An area is a dashboard status; the steps that share one are shown together.
- **Team time and holds are kept apart.** Targets count only days when the clock is *Running*. Days *On hold* are shown separately, with who they are waiting on.
- **How long things take:** *Median days to finish* compares initial awards, supplements, continuations, and so on, by the date they finished. The time is split into days with the team and days on hold.
- The times are worked out from the whole history at every refresh. A record that the Data Hub first saw part way through a workflow gets no total for that workflow, because its start is not known.

## 10. Adding data

### 10.1 A column your export has

On the Data Dictionary, add a row: the **Dataset**, a **Standard field** name of your choosing, the export's header under **Your column name**, and its **Type**. It loads from the next load on, and can be used in Measures filters.

### 10.2 A whole new dataset

For example advance spending accounts, award closeouts, or accounts receivable. No code is needed.

1. On the Data Dictionary, add **one row per column** of the new export, with a **new name** in the Dataset column, for example `Receivables`. Fill in **Standard field**, **Your column name**, and **Type** as usual.
2. In the **Key** column, mark the columns that play these roles. Only Date and Amount are needed for charts by fiscal year; the rest are optional.

| Key | Mark the column that holds… | The Data Hub adds |
|---|---|---|
| Date | the date that sets the fiscal year (for example Invoice Date) | Fiscal Year, Fiscal Month |
| Amount | the dollars to add up | a "(dollars)" measure |
| Record ID | one value per record | used by the "(count)" measure |
| Award | a proposal or award number, matched to Awards | Proposal Key, College Code, Department Code, Sponsor, PI |
| Department | a department code or name, matched to the Org Map | Department Code, College Code |

3. Put the export in the exports folder with the dataset's name in its file name (for example `Receivables 2026-12.csv`), or set **Settings › "Receivables file name contains"**.
4. **Data Hub › Load all exports now.**

The Data Hub then adds a **Receivables** tab, two measures (`x_receivables_count`, `x_receivables_amount`) and three charts (key figures, by fiscal year, top 10 departments). If the name matches a "Coming soon" card (**Advance Accounts**, **Closeouts**, **Receivables**), the charts take that card's place on Portfolio Health. Otherwise they appear on a new **More data** page. Retitle, reorder, or hide them on the Charts tab like any other chart.

To add a calculated column (for example days outstanding), add a Data Dictionary row with a **Formula template**, using `[[Column]]` for a column on the same row, for example `=IF([[Invoice Date]]="","",CFG_today-[[Invoice Date]])`. Then use it in a measure filter, such as `Days Outstanding>90`.

### 10.3 A chart of your own

On the Charts tab, add a row with a **new Chart ID**:

| Column | Fill in |
|---|---|
| Page | The page's title as shown on the dashboard (or "More data") |
| Chart ID | Any new name without spaces, for example `ar_by_month` |
| Title, Caption | What people see |
| Measures | One or more Measure IDs, separated by commas |
| Chart style | One of the styles below |
| Formula block | For `dot-bars` only: `by` and a column, for example `by Sponsor` |
| Top N | For `dot-bars`: how many to show (default 10) |
| On | Yes |

| Chart style | What it draws |
|---|---|
| `tiles` | Headline figures for the measures listed, each with the change on the same months last year. |
| `bars-years` | Bars for each fiscal year shown, the current year darkest (first measure). |
| `stack-years` | Stacked bars by fiscal year, one color per measure (for parts of a whole, like direct and indirect costs). |
| `lines-cumulative` | A running total through the fiscal year, one line per year (first measure). |
| `month-columns` | This year's months as columns, with dots for the same month in earlier years (first measure). |
| `heatmap` | A grid of fiscal years by months, darker for more (first measure). |
| `dot-bars` | A ranked list: bars for this year and dots for earlier years. Write "by" and a column under Formula block (for example "by Sponsor"), and the number to show under Top N. |

Then **Data Hub › Refresh summaries and checks**.

## 11. Updating the Data Hub

New versions are published on GitHub. **Start Here** says when one is out; **Data Hub › Check for updates** also tells you.

### One-step update

**Data Hub › Install update…** shows what's new and asks you to confirm. It then:

1. downloads the new files and checks each against its checksum;
2. saves the current code to a backup file next to the workbook;
3. replaces the Data Hub's code (any script files you added yourself are kept);
4. republishes the dashboard at the same address;
5. a minute later, refreshes the summaries with the new code. Reload the sheet to see new menu items.

Your data, settings and tabs are not touched. **Data Hub › Undo last update** puts the backed-up code back.

**The first time only:** turn on the Google Apps Script API for your account at **script.google.com/home/usersettings** (Google Apps Script API: On), then accept the new permissions when asked. If your organization blocks the API, use the manual route.

### Manual update

1. Download the release's files from GitHub (the `dist/google` folder).
2. In **Extensions › Apps Script**, open each file with the same name, replace its contents, and save. Add any new file with **+ › Script** or **+ › HTML**.
3. **Deploy › Manage deployments**, edit the dashboard deployment, choose **Version: New version**, and **Deploy**.
4. Reload the sheet and run **Data Hub › Refresh summaries and checks**.

## 12. Troubleshooting

| What you see | What to do |
|---|---|
| No Data Hub menu | Reload. If it is still missing, open Extensions › Apps Script, choose the function `onOpen` and Run. Make sure you are signed in to one Google account only. |
| A load is stuck at the same percent | Data Hub › Load status. If it hasn't moved for 15 minutes: Data Hub › Resume load. |
| "Required column not found: …" | The export's header changed. Add it to Your column name on the Data Dictionary and reload that export. |
| A tab was deleted or renamed | Data Hub › Repair missing tabs. |
| The dashboard says "not built yet" | Run Data Hub › Refresh summaries and checks once. |
| The dashboard shows old numbers | Refresh summaries and checks; in Apps Script, check that the deployment uses the newest version. |
| The dashboard says the Data Hub is refreshing | A load or refresh is running; wait for it to finish. |
| A colleague can't open the dashboard | The deployment's access must be "Anyone within *your domain*", and they must be signed in with their institution account. |
| Install update: "Apps Script API is turned off" | Turn it on at script.google.com/home/usersettings, wait a minute, try again; or update manually. |
| The assistant gives old answers | Check the AI copy's date (GUIDE › About › Made); run Data Hub › Write the AI copy now. |
| Many submissions stopped counting | Checks › "status or type is not in the Statuses document". A status was renamed or added in your system; add it to the document. |
| "No Statuses document found" | Put it in the exports folder, with "Statuses" in its name. |
| A number looks wrong | Download the chart: it holds the formulas and every row behind them. Then check the Checks and Data Quality tabs. |

## 13. Reference

### The Data Hub menu

| Menu item | What it does |
|---|---|
| Set up… | Opens the Set up panel: branding, fiscal year, exports, Org Map, first load, schedule, dashboard. |
| Load all exports now | Loads every export found in the exports folder, in the background. |
| Reload one export… | Loads a single export again (for example after fixing a file). |
| Load status | Shows how far the current load or refresh has got. |
| Resume load | Restarts a load that has stopped moving (it carries on where it was). |
| Cancel load | Stops the current load and puts the previous data back. |
| Refresh summaries and checks | Rebuilds the summaries, checks, and dashboard tabs without loading files (also writes the AI copy). |
| Save year-end snapshot… |  |
| Write the AI copy now | Writes the values-only copy the Data Hub Assistant answers from. |
| Show technical tabs | Shows the tabs the Data Hub rebuilds by itself (Award Summary, Log, DASH_ tabs and so on). |
| Hide technical tabs | Hides them again. |
| Repair missing tabs | Puts back any standard tab that was deleted or renamed. |
| Run test build (timing) | Times every dashboard page against your data and reports any formula errors. |
| Check for updates | Says whether a newer version of the Data Hub is on GitHub. |
| Install update… | Installs the newest version: backs up the current code, installs the new code, republishes the dashboard. |
| Undo last update | Puts back the code saved before the last update. |

### Settings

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

### Dashboard pages and charts

**Executive Overview**

- **Key figures.** Headline figures with the change on last year.
- **Sponsored expenditures by fiscal year.** Direct and indirect costs stacked. Cost share is left out and shown separately.
- **Cost share spent.** Institutional cost share on sponsored projects, same months each year.
- **Awards received through the year.** Running total of award dollars from the first month of the fiscal year.
- **Proposals submitted through the year.** Running count of submissions from the first month of the fiscal year.
- **Busy months: award increments received each month.** Darker means more award increments. The Statuses document says which award types count.
- **Top 10 sponsors by awards received.** Ranked by the current year. Bars are this year; dots are the same months of earlier years.

**Proposal Submissions**

- **Key figures.** Headline figures with the change on last year.
- **Submissions by fiscal year.** Count of proposals submitted in the same months of each year.
- **Success rate by fiscal year submitted.** Won, out of those decided (won or not won). Proposals still awaiting a decision and withdrawn ones are left out.
- **Submissions by college.** Current year, with dots for the same months of earlier years.
- **Amount requested by funding source.** Current year, with dots for earlier years.
- **Proposals submitted through the year.** Running count from the first month of the fiscal year.
- **Top 10 sponsors by amount requested.** Ranked by the current year.

**Awards Received**

- **Key figures.** Headline figures with the change on last year.
- **Award dollars by fiscal year and program type.** Research combines Basic, Applied and Development, as in the HERD Survey.
- **Funding source mix.** Share of award dollars, same months each year.
- **Awards by college.** Current year, with dots for earlier years. Click a college to focus the page on it.
- **Award size.** Number of award increments in each size bracket this year, for the award types that count.
- **Top 10 principal investigators by award dollars.** Ranked by the current year. The PI is the one named on each increment.

**Expenditures**

- **Key figures.** Headline figures with the change on last year.
- **Spending by fiscal year.** Same months each year. Cost share is left out.
- **Monthly spending compared with earlier years.** Columns are this year’s months; dots are the same month in earlier years.
- **By cost category.** Current year, with dots for earlier years.
- **By college.** College of each award’s lead department. Click a college to focus the page on it.
- **By expenditure type.** Research = Basic + Applied + Development.
- **Top 10 sponsors by spending.** Ranked by the current year.

**Portfolio Health**

- **Today.** Headline figures as of today.
- **Spending pace of active awards.** Each mark is one award (the 400 largest). On the diagonal, spending keeps pace with time; lower right is behind.
- **Awards ending soon.** Latest awarded increment ends within the window.
- **Unspent budget on closed awards.** Awards closed after the final invoice, by the fiscal year the award ended. Columns are dollars; the line is percent of budget. Balances under the Settings minimum are ignored.
- **Largest unspent balances, awards that ended last fiscal year.** Closed awards only. Breakdowns below cover every year.
- **Unspent by college.** By fiscal year the award ended.
- **Unspent by department (top 10).** Ranked by the current year; dots are earlier years.
- **Unspent by sponsor (top 10).** Ranked by the current year; dots are earlier years.
- **Overspent closed awards.** Spending above the awarded budget, all years.
- **Service levels: items waiting in each area today.** From Status History and your Workflows. Targets count only the days a team had the item; time on hold is shown apart.
- **Median days to finish, by type.** From the first workflow status to the last (for example, award received to awarded), for initial awards, supplements, continuations and so on. Builds up from go-live.
- **Advance spending accounts.** Accounts opened so work can start before the award arrives: how long each has been open and how much has been spent. *(Coming soon until its data is loaded.)*
- **Award closeouts.** Awards past their end date with final reports and invoices due, by days until due and days overdue. *(Coming soon until its data is loaded.)*
- **Accounts receivable.** Amounts billed to sponsors and not yet paid, by age: 0–30, 31–60, 61–90 and over 90 days. *(Coming soon until its data is loaded.)*

**Timeline**

- **Active awards.** Each bar runs from an award’s first start to the end of its latest awarded increment, soonest ending first.

### Tabs

The [reference](Data%20Hub%20reference.md#4-the-tabs-one-by-one) describes every tab and column in detail.

| Tab | What it holds | Edit it? |
|---|---|---|
| Start Here | Status, setup checklist, how-tos | No (rebuilt) |
| Settings | Institution, branding, fiscal year, exports, rules, schedule | Yes |
| Data Dictionary | Columns of every dataset; Notes | Yes |
| Measures | Every number's definition | Yes |
| Charts | Every chart's page, order, title, caption | Yes |
| Checks | Automatic checks after each load | No |
| Awards, Submissions, Expenditures, Cost Share, Projects, ID List, Org Map, Fund List | Loaded data with calculated columns | Org Map only (or load it) |
| Statuses, Types, Workflows | Your Statuses document as last loaded | No (edit the document) |
| Status History | Every status with its date | No |
| Year-End Snapshots | Figures as saved at each year end | No |
| Data Quality, Award Summary, Monthly Summary, Status Tracking, Finished Times, Log, DASH_ tabs | Technical tabs, rebuilt by the Data Hub | No |

---

MIT license. Copyright © 2026 Smith-Atlas LLC. Source, releases, and issues: github.com/matt-g-smith-jd-mba/Open-Source-Research-Administration-AI-Tools
