# Example files

One example of every file the Data Hub can read, with made-up data. Use them to see the columns and formats before you build your own reports, or load the whole set to try the Data Hub.

**Your reports don't need to match these exactly.** Column order doesn't matter, extra columns are ignored, and other headers can be matched on the **Data Dictionary** tab.

## The files

| File | One row for each | Needed? | Columns it must have |
|---|---|---|---|
| `Submissions_MM-DD-YYYY.csv` | proposal submission | Yes | Proposal ID, Sponsor, Department, Submission Processed Date, Requested Increment Amount. Include Submission Type and Current Proposal Status too: they decide what counts |
| `Awards_MM-DD-YYYY.csv` | award increment | Yes | Proposal ID, Sponsor, Department, Award Increment Award Date, Award Increment Total Sponsor Costs. Include Award Type and Current Proposal Status too |
| `Expenditures_MM-DD-YYYY.csv` | project, cost category and month | Yes | Project Number, Expenditure Category, Accounting Period, Amount. Include Award Number unless you have a Projects file |
| `Statuses template.xlsx` | status, type and workflow step | Yes | Keep every header. Replace the example rows with your own statuses and types |
| `Org Map.csv` | department | Yes, or a hierarchy | Department Code, Department Name, College Code, College Name |
| `Department hierarchy example.csv` | level of your organization | Instead of an Org Map | One column for each level, with the description in the last column |
| `ID List.csv` | proposal and award number | Only if your two systems use different numbers and no other file links them | Proposal ID, Award Number |
| `Projects_MM-DD-YYYY.csv` | project | Optional | Award Number, Project Number, Project Status. Include Proposal Number to link spending to awards |
| `Fund List.csv` | fund | Optional | Fund Code, Fund Description. It shows which projects are cost share |
| `Status History_MM-DD-YYYY.csv` | status a record has had | Recommended | Proposal ID, Status, Status Date |
| `Cost Share_MM-DD-YYYY.csv` | project, cost category and month | Optional | The same as Expenditures, for cost share only |

The other columns in each file are optional. They fill in the dashboard's filters, lists and charts.

## Formats

- **File names:** replace `MM-DD-YYYY` with the date the report ran, such as `Awards_06-30-2026.csv`. The Data Hub loads the file with the latest date. The ID List, Org Map and Fund List don't need a date.
- **Dates:** `6/30/2026` or `2026-06-30`. Status dates can include the time: `2026-06-30 14:05`.
- **Accounting periods:** `Jun-26`, or any date in the month.
- **Amounts:** `$1,234.56` or `1234.56`. Credits can be `$(1,234.56)` or `-1234.56`.
- **Co-principal investigators:** separate the names with semicolons or line breaks, such as `Morgan Patel; Taylor Brooks`. The column is optional. The assistant uses it to connect people to projects; the dashboard doesn't use it.
- **Departments:** the code, the name, or both, such as `1150 Geosciences`. Each one must be in your Org Map.

## Try the whole set

Use a separate copy of the Data Hub for this, so the example records never mix with your own.

1. Upload every file in this folder except this page to a new Google Drive folder. You don't need to add dates to the names.
2. In the Data Hub, choose **Data Hub › Set up…** and give it that folder. Leave the file names and presets as they are.
3. Set **As-of date** to `2026-11-30`, then choose **Load all exports now**.
4. Compare your results with these. The **Checks** tab should show nothing marked REVIEW or FAIL.

| Measure | FY2023 | FY2024 | FY2025 | FY2026 | FY2027 |
|---|---:|---:|---:|---:|---:|
| Award increments | 2 | 3 | 3 | 1 | 1 |
| Awards received | $350,000.00 | $290,000.00 | $517,000.00 | $130,000.00 | $250,000.00 |
| Proposals submitted | 1 | 4 | 0 | 3 | 1 |
| Amount requested | $390,000.00 | $660,000.00 | $0.00 | $965,000.00 | $48,000.00 |
| Submissions won | 0 | 3 | 0 | 2 | 0 |
| Submissions decided | 1 | 3 | 0 | 3 | 0 |
| Expenditures | $180,670.60 | $209,271.91 | $394,993.69 | $402,141.69 | $103,124.04 |
| Cost share | $0.00 | $0.00 | $6,323.89 | $7,059.37 | $603.53 |

The set is too small for its rates and trends to mean anything. The template already holds a larger made-up set, so you can see full charts without loading anything.

## What the examples show

- **30001:** an award with two co-principal investigators, continuations, a supplement (30001-01), a no-cost extension and a correction, now closed
- **30003 and 30004:** a proposal that wasn't funded, then a resubmission that was
- **30005 and 30006:** a withdrawn proposal and a pre-proposal
- **30007:** an award with cost share, in closeout
- **30008 and 30011:** an award under review and a proposal waiting for a decision

Never add real exports to this folder or to any public repository.
