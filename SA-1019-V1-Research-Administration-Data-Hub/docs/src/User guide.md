# Research Administration Data Hub: user guide

Version {{VERSION}}. For anyone who uses the dashboard or the Data Hub Assistant. You don't need access to the workbook itself.

## Contents

{{TOC}}

---

## 1. Opening the dashboard

Open the dashboard link your research office shared, signed in with your institution account. It works on a computer, a tablet or a phone.

At the top of every page:

- **Data through** gives the latest date in the data, usually yesterday or the end of last month for spending.
- **How to read this page** explains the page and gives the contact for questions.
- **Glossary** defines the terms the Data Hub uses.
- **Ask the Data Hub Assistant** (if your office has set it up) opens the assistant in a new tab.

The tabs under the header are the pages.

## 2. The pages

{{PAGES}}

## 3. Filters

The filters under the tabs apply to every chart on the page, except charts that say they show today's position (such as active awards).

- **Period.** Choose from Year to date, Full fiscal year, Q1–Q4 and Latest month. Earlier years always use **the same months**, so comparisons are fair. Year to date in December, for example, compares July–December of this year with July–December of each earlier year.
- **College.** Shows one college, listed as "Name (code)".
- **Focus on one.** Narrows the page to one **department**, **sponsor** or **principal investigator**. Type part of a name or a code and pick from the list. You can also click a name in a ranked chart to focus on it.
- **Funding source** and **Expenditure type** narrow the page further where they apply.
- **Reset filters** goes back to everything.

The line under the filters ("Showing …") always says exactly what you are looking at.

A department's college is its college **today**. If a department moved, its history moves with it.

## 4. Reading the charts

- **Tiles** give a headline figure and its change on the same months last year: ▲ up, ▼ down. Green or red only appears where higher or lower is clearly better.
- **The current year** is drawn in your institution's color; earlier years are lighter tints of it.
- **The ⓘ button** beside a chart or tile shows the definition behind it.
- **Pointing at a bar, dot or cell** shows its exact value.
- **View as table** shows the chart's numbers as a table, which is easier to read with a screen reader or to copy.
- **Coming soon** marks charts whose data hasn't been added to the Data Hub yet.

### How some numbers are counted

- **Awards received** counts award increments. Your institution's Statuses document says which award types count; usually no-cost extensions and corrections do not.
- **Proposals submitted** counts new, resubmitted and renewal proposals and supplements. Continuations, pre-proposals, no-cost extensions and proposals not yet submitted are left out.
- **Expenditures** are direct plus indirect (F&A) costs. Cost share is never added to them; it is shown separately.
- **Effective indirect cost rate** is indirect costs divided by direct costs, for the same rows.
- **Median days to award** covers original proposals only, not supplements.
- **Success rate** is the proposals won divided by the proposals decided (won or not won). Proposals still awaiting a decision and withdrawn proposals are left out. **Awaiting a decision** shows how many are undecided; for a recent year the rate rests on fewer proposals and will move as decisions come in.
- **Pre-proposals** have their own count and are not part of proposals submitted.
- **Pace** on Portfolio Health compares the share of the budget spent with the share of the award's time that has passed. An award is **Ahead of time** or **Behind on spending** when the two differ by more than 15 percentage points, unless your office has set another tolerance. For example, with 40% of the time gone, *ahead* is more than 55% spent and *behind* is less than 25% spent.
- **Everything else:** the [reference](Data%20Hub%20reference.md) explains every number and assumption.

## 5. Downloading a chart

Every chart has a **Download** button. A notice says the workbook is being built; most take under a minute, and the largest can take several minutes. Keep the page open until the file arrives.

The workbook is self-contained:

| Tab | What it holds |
|---|---|
| Chart | The chart's numbers as live formulas, with the filters you chose at the top |
| Awards, Expenditures, … | Every data row behind the chart under your filters, with every column, the college and department names, and a **Data Hub row** number for tracing a record back |
| Award detail | For award lists: each award's increments and spending |
| Formulas | The same formulas as text, to read |
| Filters and sources | The filters, the period, the definitions and where the data came from |

To check a number, find it on the Chart tab and click the cell to see its formula. To ask "which records are these?", filter the data tab.

## 6. Asking the Data Hub Assistant

The assistant answers questions about the Data Hub's numbers in plain English. Ask the way you would ask a colleague, for example:

- "What are our expenditures year to date, compared with the last three years?"
- "Which five sponsors gave us the most award dollars this fiscal year?"
- "What's the effective indirect cost rate for the College of Engineering?"
- "How many proposals did the Department of Biology submit in Q1?"
- "List the ten largest awards this year."
- "Which projects is Jordan Rivera on, as lead or co-PI?"
- "Who are the co-PIs on proposal 30001?"

Each answer:

- gives the period in words and the definition it used;
- gives the data-through date;
- offers a **verification workbook**: answer yes to get it. Its **Answer** tab shows every number as a live formula, beside the value the assistant gave, with a PASS / FAIL check. **Rows** holds every record used, **Reconciliation** checks the totals against the Data Hub's own monthly totals, and **Sources** gives the definitions, notes and checks. In some AI systems the workbook shows the totals and checks but not each row; the assistant says so.

It may also draw a chart when one helps.

What the assistant can't do:

- It answers from the **AI copy**, which is refreshed each morning. Today's changes appear tomorrow.
- **Today's position** (active awards, days left, balances, service levels) is as of the morning the AI copy was made. The answer gives the date.
- **Co-PIs:** a project's dollars are its full amount, not one person's share. Totals for different people overlap, so don't add them together. The dashboard counts by lead PI only.
- Some fields may be kept from it by your office, for example PI names. It will say so rather than guess.
- It won't estimate. If a number can't be worked out from the data, it says so.

## 7. Common questions

**Why doesn't this match the report I ran?** Check the period and the definition. The Data Hub compares the same months each year, counts award increments, and leaves cost share out of expenditures. Download the chart to see exactly which rows were counted. If it still doesn't match, write to the contact in How to read this page.

**Why is the current year so much lower?** It is year to date, and it is compared with the same months of earlier years, not with their full years. Choose Full fiscal year to see whole years.

**A department is under the wrong college.** The Org Map in the Data Hub decides colleges. Ask your research office to update it.

**Can I share the dashboard?** Share the link with colleagues at your institution; they sign in with their own accounts. Downloads hold record-level data, so treat them like any other report under your institution's data rules.

---

MIT license. Copyright © 2026 Smith-Atlas LLC.
