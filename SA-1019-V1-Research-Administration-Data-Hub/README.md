# Research Administration Data Hub

A free, open-source reporting hub for sponsored research offices: a Google Sheets template that loads your
proposal/awards system and financial system exports each morning, a dashboard for leaders, and an AI assistant skill
that answers questions with a verification workbook behind every number.

> **Version 1.0.0.** **Get the template:** [Make a copy of the Data Hub template](https://docs.google.com/spreadsheets/d/1fcQ1U1FTSqX-vVAnOsFuE8KzQepqOtb730hjog9PJfo/copy)
> (opens a copy in your Google Drive, with the code inside).
> Then follow the setup and administration guide.

## Guides

- [Setup and administration guide](docs/Setup%20and%20administration%20guide.md): installing, running, changing and updating the Data Hub, and adding your own datasets and charts.
- [Example files](templates/README.md): what each export should look like, with a small set you can load to try the Data Hub.
- [User guide](docs/User%20guide.md): reading the dashboard, downloading charts and asking the Data Hub Assistant.

## How it fits together

| Part | What it is |
|---|---|
| Template Sheet | Copy it (File › Make a copy). The code is inside; there is nothing to paste. Updates install from the menu (Data Hub › Install update…). |
| Set up panel | Branding, fiscal year, export folders and presets, Org Map, first load, daily schedule. |
| Statuses document | Which statuses and types count, what is open, closed, won or not won, and the target for each step. One spreadsheet you own, made from `templates/Statuses template.xlsx`. Rules can start and end on a date, so a change never rewrites the past. |
| Dashboard | A web app published from your copy (Deploy › New deployment is the one manual step). |
| AI copy + skill | A small two-tab copy of the data and an Agent Skill that reads it. |
| Your own data | New datasets, columns, measures and charts are added on the Data Dictionary, Measures and Charts tabs, with no code. |

## Repository layout

| Folder | Contents |
|---|---|
| `src/engine/` | Platform-neutral JavaScript: data model, presets, fiscal years, formulas, summaries, checks, service levels. Shared with the future Excel edition. |
| `src/google/` | The Google layer: loading exports from Drive as a resumable job, writing tabs, menu, dashboard server. |
| `skill/data-hub-assistant/` | The Data Hub Assistant: an open Agent Skill that answers from the AI copy and attaches a verification workbook to every number. Zip the folder to upload it. |
| `src/dashboard/` | The dashboard web page. |
| `dist/google/` | Built files that go inside the template (`node tools/build.js`). Do not edit these. |
| `tools/` | Build, sample-data generator, workbook planner. |
| `tests/` | Unit tests, an Apps Script mock, and an end-to-end check that recalculates every formula in LibreOffice and compares it with an independent calculation. |
| [`templates/`](templates/README.md) | An example of every file the Data Hub reads, with the columns and formats, and the Statuses document to copy and fill in. All made-up data. |
| `sample-data/` | Made-up exports for "Example University". No institutional data is ever stored here. |

## Developing

```
npm test          # build, then run the unit and mock tests
npm run test-skill  # the assistant skill's scripts, on a small made-up AI copy
npm run verify    # end-to-end: plan a workbook from sample data, recalculate it, compare with Python
```

## Data safety

This repository and the template contain **only made-up sample data**. Never commit real exports, a loaded
copy of the template, AI copies, chart workbooks or screenshots of real data.

## License

MIT © 2026 Smith-Atlas LLC. Published as-is; suggestions and pull requests are welcome.
