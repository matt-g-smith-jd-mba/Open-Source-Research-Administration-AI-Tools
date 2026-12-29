# Research Administration Data Hub: setup and administration guide

Version 1.0.0. For the person who installs the Data Hub and keeps it running. Allow about two hours for setup, most of it waiting for the first load. You don't need to write code: everything is done from the Data Hub menu and a few tabs.

People who only use the dashboard or the assistant need the *User guide* instead.

---

## 1. What you are setting up

The Data Hub is a Google Sheet with code inside it. Each morning it:

1. finds your newest exports in a Google Drive folder: awards, submissions and status from your proposal system; projects and expenditures from your financial system; and your list of departments;
2. loads them into its tabs, adds calculated columns (fiscal year, college, award key and so on) and checks them;
3. rebuilds the formula tabs that feed the **dashboard**, a web page your colleagues open from a link;
4. writes the **AI copy**, a values-only Google Sheet that the **Data Hub Assistant** answers questions from.

Every number on the dashboard is a formula in the workbook. Any chart can be downloaded with the formulas and the rows behind it, so anyone can check how a number was worked out.

## 2. Before you start

You need:

- **A Google Workspace account** at your institution (for example a boisestate.edu account). The dashboard is shared within your domain.
- **Exports that land in one Drive folder.** These can be scheduled reports emailed or saved to Drive, or files you drop in by hand. A file can be CSV, Excel or a Google Sheet; a large CSV can be zipped. The Data Hub reads the newest file whose name contains a word you choose, such as "Award".

| Export | From | Needed? |
|---|---|---|
| Awards (one row per award increment) | Proposal system (for example InfoEd) | Yes |
| Submissions (one row per proposal submission) | Proposal system | Yes |
| Projects (one row per project, with its award) | Financial system (for example Oracle PPM) | Yes |
| Expenditures (project × cost category × month) | Financial system | Yes |
| Org Map (department code, name, college code, name) | You, once; update it when departments change | Yes |
| Fund List (fund code and description) | Financial system | Optional: tells which projects are cost share |
| Status (each record's current status and date) | Proposal system | Optional: powers the service levels |

- **A decision about who owns it.** The dashboard runs as the person who publishes it, and the morning refresh runs as the person who turns it on. Use an account that won't leave, or a shared drive that your office controls. If the owner leaves, someone else must republish the dashboard and turn the schedule back on.
- **Your institution's data rules.** The workbook holds record-level data. Share it only with the people who maintain it. The dashboard and the AI copy are what everyone else uses.

## 3. Get your copy

1. Open the template link from the GitHub page (it ends in `/copy`) and choose **Make a copy**. Put it in the Drive folder or shared drive your office controls.
2. Give it a name, for example "Research Administration Data Hub".
3. Open **File › Settings** and set the **time zone** to your own (for Boise, Mountain Time). Dates and the morning refresh use it.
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
| Manage your Apps Script projects and deployments | Install updates in one step (section 10) |

Then work through the panel's steps (Welcome, Branding, Fiscal year, Data, Org Map, Load, Schedule, Dashboard), choosing **Save and continue** after each. **Start Here** in the workbook shows a checklist that turns green as each step is done.

### Step 1: Branding

- **Institution name, office name, contact.** These are shown on the dashboard and the AI copy. The contact is who people write to with questions.
- **Logo.** A Drive file link or a web address. A PNG with a transparent background looks best; empty space around the logo is trimmed so it fills its space.
- **Brand color.** Type the screen value from your brand guide as HEX (`#0033A0`) or RGB (`0, 51, 160`), or use the picker. Pantone numbers are print inks and can't be converted exactly; brand guides list the screen value beside each Pantone color.
- **Second brand color** (optional, for two-color brands). It is used in the header stripe, the tab underline and the tile tops, and as the second chart series when it stays distinct for color-blind readers. The panel tells you if it doesn't.
- **Current-year color.** Charts draw the current year in it and earlier years in lighter tints.

The preview shows the header and chart colors as you type.

### Step 2: Fiscal year

- **Starts in:** July, October or January. Fiscal years are named by the year they end in (July 2026 – June 2027 is FY2027).
- **First fiscal year to load.** Earlier rows are skipped. Load one or two more years than you show, so comparisons have something to compare with.
- **Fiscal years shown:** how many years the charts compare (default 5).

### Step 3: Data

1. Paste the link of the **exports folder** and choose **Check folder**. The panel lists each dataset, the file it found and whether every required column was recognized.
2. For each export, set the text its **file name contains** if the default doesn't match, and choose a **preset**:
   - **InfoEd** and **Oracle** presets know those systems' standard column names.
   - **My own column names** uses the Data Dictionary (see 8.3). Choose it when your reports use different headers.
3. A red "missing" list means a required column wasn't found. Either fix the report, or type your column's header in the Data Dictionary's **Your column name** (several names can be listed, separated by `|`).

### Step 4: Org Map

The Org Map lists every department code and name with its college code and name. Pages roll up by college through it. Load it like the other exports (a file whose name contains "Org Map", with the columns Department Code, Department Name, College Code, College Name), or type it straight into the Org Map tab. After the first load, the Data Quality tab lists any department in your exports that is missing from the Org Map. When a department moves college, change it here; history follows the department's college *today*.

### Step 5: Load

Choose **Load all exports now**. The load runs in the background, so you can close the panel.

- A large expenditure export (150,000+ rows) takes 20–70 minutes. **Data Hub › Load status** shows progress.
- Google stops any single run after 6 minutes. The Data Hub saves its place and continues by itself. If nothing moves for 15 minutes, choose **Data Hub › Resume load**.
- If a load fails, the previous data is put back, and the Log tab says why.

### Step 6: Schedule

Choose the hour of the **morning refresh** and turn it on. It should run after your exports arrive. Each morning it loads any export that changed, or, if none did, refreshes the summaries so that "today" moves on.

### Step 7: Dashboard

The dashboard is published from the workbook's code. Do this once:

1. **Extensions › Apps Script.**
2. **Deploy › New deployment.** Click the gear next to "Select type" and choose **Web app**.
3. Description: "Dashboard". **Execute as: Me.** **Who has access: Anyone within** *your domain*.
4. **Deploy**, allow the permissions, and **copy the Web app URL**.
5. Back in the panel (or on Settings), paste it into **Dashboard link**.

Share that link with colleagues. Updates installed with Data Hub › Install update republish it at the same address.

## 5. Check the first load

1. **Checks tab.** Every check should say PASS. REVIEW means something to look at (for example expenditures on projects with no award); FAIL means something is wrong (for example a required column was empty).
2. **Data Quality** (Data Hub › Show technical tabs) lists the rows behind each REVIEW, to correct in the source systems.
3. **Compare three numbers** with reports you trust, for example this year's award dollars, last year's expenditures and the number of submissions last year. Use **Download** on the dashboard chart to see exactly which rows were counted.
4. **Data Hub › Run test build (timing)** times every page against your data. Pages should take under 30 seconds the first time and are instant after that.

## 6. Set up the Data Hub Assistant

The assistant answers questions in plain English from the AI copy, and attaches a workbook to every answer showing how each number was worked out.

1. **The AI copy.** It is written after each load, next to the workbook, as "*Workbook name* (AI copy)". Its link is on **Settings › AI copy file**. To write it now: **Data Hub › Write the AI copy now**.
2. **Choose what the assistant can see.** On the Data Dictionary, set **Assistant sees** to **No** for any field to keep out, for example PI. The next AI copy leaves it blank.
3. **In Claude:** open **Plugins**, choose **Add › Upload plugin**, and upload `data-hub-assistant.skill` (or `data-hub-assistant.zip`; they are the same). Both are in the repository's `skill/data-hub-assistant` folder and attached to each release. On Team and Enterprise plans an owner may need to allow plugins and skills.
4. **Connect Google Drive** in Claude, with an account that can open the AI copy.
5. **Make a project** named "Data Hub Assistant" with these instructions:
   > Answer questions about research administration numbers with the Data Hub Assistant skill. The data is the Google Sheet "*Workbook name* (AI copy)" in Google Drive. Every number comes from the skill's scripts, with its verification workbook attached.
6. **Share the AI copy**, view only, with the people who will use the assistant. Share the AI copy, not the workbook.
7. Paste the project's link into **Settings › Assistant link** and run **Data Hub › Refresh summaries and checks**. An **Ask the Data Hub Assistant** button appears on the dashboard.

## 7. Running it day to day

| When | What to do |
|---|---|
| Each morning | Nothing; the refresh runs by itself. Glance at **Start Here › Status** or the **Checks** tab now and then. |
| A check says FAIL | Read its message on Checks and the latest entry on the **Log** tab. The previous data is still in place. |
| An export's column was renamed | Add the new header to **Your column name** on the Data Dictionary, then **Data Hub › Reload one export…**. |
| You fixed a file and want it in now | **Data Hub › Reload one export…** |
| Departments changed | Edit the **Org Map** (or replace its export) and reload it. |
| The dashboard looks out of date | **Data Hub › Refresh summaries and checks**. |
| A new version is announced | **Data Hub › Install update…** (section 10). |

What the dashboard shows while a load runs: pages already worked out stay available; others say the Data Hub is refreshing and come back when it finishes.

## 8. Changing what it shows

You can change titles, definitions and charts on three tabs, with no code. Changes show on the dashboard after the next refresh (**Data Hub › Refresh summaries and checks**).

### 8.1 Charts tab: titles, captions, order, on or off

Each row is a chart. Edit **Title**, **Caption** or **Order**, or set **On** to No to hide it. Don't change the **Chart ID** of a built-in chart; that's how the Data Hub recognizes it.

### 8.2 Measures tab: how each number is worked out

Each row is a measure: a count, sum, median or ratio of one dataset, with filters.

| Column | Meaning |
|---|---|
| Measure ID | The name charts use. Keep it for built-in measures. |
| Name, Description | Shown on the dashboard, in downloads and in the AI copy. |
| Dataset | The tab it reads: Awards, Submissions, Expenditures, Award Summary, Status Tracking, or a dataset you added. |
| Aggregation | Count, Sum, Average, Median or Ratio. |
| Value field | The column summed or counted (for a Ratio, `=` and the numerator's Measure ID). |
| Filters | Conditions, separated by `;`, for example `Is Cost Share=No; Cost Group=Indirect`. Use `=`, `<>`, `>`, `>=`, `<`, `<=`. |
| Second measure | For a Ratio, the denominator's Measure ID. |
| Year field | The column that sets the fiscal year (usually Fiscal Year; blank for "today" measures). |
| Format | count, money, percent or days. |
| Target, Warning, Better | Optional thresholds; Better is "higher" or "lower". |
| On | No hides the measure everywhere. |

The built-in measures:

| Measure ID | Name | Definition | Worked out from |
|---|---|---|---|
| `sub_count` | Proposals submitted | Proposals with a submission date in the period. | Submissions |
| `sub_amount` | Amount requested | Total sponsor costs requested in the period. | Submissions |
| `sub_awarded` | Submissions later awarded | Submissions whose proposal later received an award. | Submissions |
| `sub_success` | Success rate | Share of submissions whose proposal later received an award. | Submissions |
| `sub_days` | Median days to award | Median days from submission to the first award date of the same proposal. | Submissions |
| `awd_amount` | Awards received | Total of award increments received in the period. | Awards |
| `awd_count` | Award increments | Award increments received in the period, not counting no-cost extensions. | Awards |
| `awd_new` | New awards | First increments of new awards. | Awards |
| `awd_median` | Median award increment | Middle award increment by amount, not counting no-cost extensions. | Awards |
| `exp_total` | Expenditures (direct + indirect) | Spending on sponsored projects, excluding cost share. | Expenditures |
| `exp_direct` | Direct costs | Direct spending, excluding cost share. | Expenditures |
| `exp_indirect` | Indirect costs (F&A) | Indirect (F&A) costs, excluding cost share. | Expenditures |
| `exp_costshare` | Cost share spent | Institutional cost share spent on sponsored projects. | Expenditures |
| `exp_rate` | Effective indirect rate | Indirect (F&A) costs divided by direct costs, excluding cost share. | Expenditures |
| `hl_active` | Active awards | Awards whose latest awarded increment ends today or later. | Award Summary |
| `hl_end30` | Ending in 30 days | Active awards whose latest awarded increment ends within 30 days. | Award Summary |
| `hl_end60` | Ending in 60 days | Active awards whose latest awarded increment ends within 60 days. | Award Summary |
| `hl_end90` | Ending in 90 days | Active awards whose latest awarded increment ends within 90 days. | Award Summary |
| `hl_ahead` | Ahead of time | Active awards spending faster than time elapsed, beyond the tolerance. | Award Summary |
| `hl_budget_active` | Budget of active awards | Total awarded to date on active awards. | Award Summary |
| `hl_overspent` | Overspent on closed awards | Spending above budget on awards closed in the financial system. | Award Summary |
| `hl_behind` | Behind on spending | Active awards spending more slowly than time elapsed, beyond the tolerance. | Award Summary |
| `hl_unspent` | Unspent on closed awards | Budget left on awards closed in the financial system, by the fiscal year the award ended. | Award Summary |
| `hl_unspent_n` | Closed awards with unspent budget | Closed awards that left budget unspent. | Award Summary |
| `hl_budget_closed` | Budget of closed awards | Total budget of awards closed in the financial system. | Award Summary |
| `hl_unspent_pct` | Unspent as % of budget | Unspent budget divided by the budget of closed awards. | Award Summary |
| `hl_overspent_n` | Overspent closed awards | Closed awards that spent more than their budget. | Award Summary |

### 8.3 Data Dictionary: columns of each export

One row per column of every dataset. **Your column name** is how your export spells it (several, separated by `|`). **Type** is text, number, money or date. **Calculated** columns have a **Formula template** and are filled in by the Data Hub. **Assistant sees** controls the AI copy. Below the fields are the **Workflows** table (service levels) and **Notes**.

### 8.4 Workflows: service levels

The Workflows table on the Data Dictionary lists your proposal-system statuses, which workflow and area each belongs to, whether it is a hold, and an optional target in days. The Portfolio Health page then shows how many records are waiting in each area today and how long they have waited.

## 9. Adding data

### 9.1 A column your export has

On the Data Dictionary, add a row: the **Dataset**, a **Standard field** name of your choosing, the export's header under **Your column name**, and its **Type**. It loads from the next load on, and can be used in Measures filters.

### 9.2 A whole new dataset

For example advance spending accounts, award closeouts or accounts receivable. No code is needed.

1. On the Data Dictionary, add **one row per column** of the new export, with a **new name** in the Dataset column, for example `Receivables`. Fill in **Standard field**, **Your column name** and **Type** as usual.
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

The Data Hub then adds a **Receivables** tab, two measures (`x_receivables_count`, `x_receivables_amount`) and three charts (key figures, by fiscal year, top 10 departments). If the name matches a "Coming soon" card (**Advance Accounts**, **Closeouts**, **Receivables**), the charts take that card's place on Portfolio Health. Otherwise they appear on a new **More data** page. Retitle, reorder or hide them on the Charts tab like any other chart.

To add a calculated column (for example days outstanding), add a Data Dictionary row with a **Formula template**, using `[[Column]]` for a column on the same row, for example `=IF([[Invoice Date]]="","",CFG_today-[[Invoice Date]])`. Then use it in a measure filter, such as `Days Outstanding>90`.

### 9.3 A chart of your own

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

## 10. Updating the Data Hub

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

## 11. Troubleshooting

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
| A number looks wrong | Download the chart: it holds the formulas and every row behind them. Then check the Checks and Data Quality tabs. |

## 12. Reference

### The Data Hub menu

| Menu item | What it does |
|---|---|
| Set up… | Opens the Set up panel: branding, fiscal year, exports, Org Map, first load, schedule, dashboard. |
| Load all exports now | Loads every export found in the exports folder, in the background. |
| Reload one export… | Loads a single export again (for example after fixing a file). |
| Load status | Shows how far the current load or refresh has got. |
| Resume load | Restarts a load that has stopped moving (it carries on where it was). |
| Cancel load | Stops the current load and puts the previous data back. |
| Refresh summaries and checks | Rebuilds the summaries, checks and dashboard tabs without loading files (also writes the AI copy). |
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
| First fiscal year to load | 2021 | Rows from earlier fiscal years are skipped on load. Five years are shown; extra years help comparisons. |
| Fiscal years shown | 5 | The current year and the years before it, oldest first. |

**Counting rules**

| Setting | Default | What it does |
|---|---|---|
| Research program types | Research-Basic, Research-Applied, Research-Development | Program types grouped as Research (the HERD Survey grouping). Separate with commas. |
| No-cost extension types | No Cost Extension, No-Cost Extension, NCE | Award types that are no-cost extensions. They are left out of counts, medians and size brackets. |
| New award types | Initial, New | Award types that are the first increment of a new award (for the "New awards" count). |
| Indirect cost categories | Facilities and Administration, F&A, Indirect Costs | Expenditure categories that are indirect (F&A) costs. Every other category is direct. |
| Cost share fund text | Cost Share | When projects have no Cost Share column, a fund whose description contains this text is cost share. |
| Closed project statuses | Closed | Project statuses that mean closed after the final invoice. An award is closed when all its non-cost-share projects are. |
| Canceled project statuses | Cancelled, Canceled | Canceled projects are ignored when deciding whether an award is closed. |
| Join on base numbers | Yes | Match identifiers on the text before the first "-" or "." (4015732-SP01 matches 4015732). |

**Portfolio health**

| Setting | Default | What it does |
|---|---|---|
| Ending soon windows (days) | 30, 60, 90 | Windows for the awards-ending-soon tiles and table. |
| Spending pace tolerance (points) | 15 | An award is on pace when its % spent is within this many points of its % of time elapsed. |
| Ignore balances under ($) | 100 | Unspent or overspent amounts smaller than this are ignored. |

**Service levels**

| Setting | Default | What it does |
|---|---|---|
| Count business days | No | No = calendar days (default). Yes = weekdays only, skipping the holiday list. |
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
| *Export* preset | The column names of a known system (InfoEd, Oracle), or Custom to use the Data Dictionary's "Your column name". |

### Dashboard pages and charts

**Executive Overview**

- **Key figures.** Headline figures with the change on last year.
- **Sponsored expenditures by fiscal year.** Direct and indirect costs stacked. Cost share is left out and shown separately.
- **Cost share spent.** Institutional cost share on sponsored projects, same months each year.
- **Awards received through the year.** Running total of award dollars from the first month of the fiscal year.
- **Proposals submitted through the year.** Running count of submissions from the first month of the fiscal year.
- **Busy months: award increments received each month.** Darker means more award increments. No-cost extensions are not counted.
- **Top 10 sponsors by awards received.** Ranked by the current year. Bars are this year; dots are the same months of earlier years.

**Proposal Submissions**

- **Key figures.** Headline figures with the change on last year.
- **Submissions by fiscal year.** Count of proposals submitted in the same months of each year.
- **Success rate by fiscal year submitted.** Share of submissions whose proposal later received an award. Recent years rise as decisions come in.
- **Submissions by college.** Current year, with dots for the same months of earlier years.
- **Amount requested by funding source.** Current year, with dots for earlier years.
- **Proposals submitted through the year.** Running count from the first month of the fiscal year.
- **Top 10 sponsors by amount requested.** Ranked by the current year.

**Awards Received**

- **Key figures.** Headline figures with the change on last year.
- **Award dollars by fiscal year and program type.** Research combines Basic, Applied and Development, as in the HERD Survey. No-cost extensions are not counted.
- **Funding source mix.** Share of award dollars, same months each year.
- **Awards by college.** Current year, with dots for earlier years. Click a college to focus the page on it.
- **Award size.** Number of award increments in each size bracket this year. No-cost extensions are not counted.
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
- **Service levels: items waiting in each area today.** From the daily status report and your Workflows table. Days count from when the item entered the area, holds included.
- **Advance spending accounts.** Accounts opened so work can start before the award arrives: how long each has been open and how much has been spent. *(Coming soon until its data is loaded.)*
- **Award closeouts.** Awards past their end date with final reports and invoices due, by days until due and days overdue. *(Coming soon until its data is loaded.)*
- **Accounts receivable.** Amounts billed to sponsors and not yet paid, by age: 0–30, 31–60, 61–90 and over 90 days. *(Coming soon until its data is loaded.)*

**Timeline**

- **Active awards.** Each bar runs from an award’s first start to the end of its latest awarded increment, soonest ending first.

### Tabs

| Tab | What it holds | Edit it? |
|---|---|---|
| Start Here | Status, setup checklist, how-tos | No (rebuilt) |
| Settings | Institution, branding, fiscal year, exports, rules, schedule | Yes |
| Data Dictionary | Columns of every dataset; Workflows; Notes | Yes |
| Measures | Every number's definition | Yes |
| Charts | Every chart's page, order, title, caption | Yes |
| Checks | Automatic checks after each load | No |
| Awards, Submissions, Expenditures, Projects, Org Map, Fund List, Status | Loaded data with calculated columns | Org Map only (or load it) |
| Data Quality, Award Summary, Monthly Summary, Status Tracking, Finished Times, Log, DASH_ tabs | Technical tabs, rebuilt by the Data Hub | No |

---

MIT license. Copyright © 2026 Smith-Atlas LLC. Source, releases and issues: github.com/matt-g-smith-jd-mba/Open-Source-Research-Administration-AI-Tools
