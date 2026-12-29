# Research Administration Data Hub: setup and administration guide

Version {{VERSION}}. For the person who installs the Data Hub and keeps it running. Allow about two hours for setup, most of it waiting for the first load. You don't need to write code: everything is done from the Data Hub menu and a few tabs.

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
3. **In Claude:** open **Plugins**, choose **Add › Upload plugin**, and upload `data-hub-assistant.zip` from the release. On Team and Enterprise plans an owner may need to allow plugins and skills.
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

{{MEASURES}}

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

{{STYLES}}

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

{{MENU}}

### Settings

{{SETTINGS}}

### Dashboard pages and charts

{{PAGES}}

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
