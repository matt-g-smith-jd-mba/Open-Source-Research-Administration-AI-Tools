# Open-Source AI Tools for Research Administration

This repository holds free, open-source AI tools from [Smith-Atlas LLC](https://www.smith-atlas.com). They're built for the people who handle regulatory, compliance, and contracting work every day: attorneys, contract managers, procurement offices, sponsored programs offices, and research administrators.

An attorney and research administrator with years of experience in commercial contracting and research administration designed each tool. They're released under the [MIT License](LICENSE), so you can use, adapt, and build on them for free.

Most of the tools are packaged as an **Agent Skill**: you install it in an AI assistant you already pay for, and it runs inside that subscription. The Research Administration Data Hub is a Google Sheets template and dashboard that runs in your institution's own Google Workspace, with an Agent Skill for asking questions about your data. There's no hosted service and no new software to buy.

## Watch the demos

Every tool has a short video that shows what you give it and what you get back. All but one run under two minutes. The universities and projects in them are made up.

**Start here: Solicitation Navigator (1:44).** An NSF solicitation becomes a Word guide with a preliminary classification, the limits that matter, and a citation for every answer. [About this tool](SA-1011-V2-Solicitation%20Navigator/About.md)

https://github.com/user-attachments/assets/3a4f3a81-d802-4108-aacc-ca5e12d1a70d

**Select a tool to open its video:**

<details>
<summary><b>Proposal Project Planner</b> (1:44)</summary>

A Solicitation Navigator guide becomes an Excel plan with 37 tasks, internal deadlines, and a Gantt chart that marks the critical path. [About this tool](SA-1018-V1-Proposal-Project-Planner/About.md)

https://github.com/user-attachments/assets/f5a62f08-b782-4dca-82bd-5ee98dbb42cc

</details>

<details>
<summary><b>Budget Justification Assistant</b> (1:44)</summary>

An internal budget becomes a three-page Word justification whose totals match, with comments where the budget doesn't say what a cost is for. [About this tool](SA-1013-V2-Budget-Justification-Assistant/About.md)

https://github.com/user-attachments/assets/25602c57-8681-4841-aaf7-c8185095f44f

</details>

<details>
<summary><b>Contract Redline Direct</b> (1:44)</summary>

A sponsor's agreement comes back with tracked changes and margin comments, including a struck indemnification clause the university can't accept. [About this tool](SA-1009-V2-Contract-Redline-Direct/About.md)

https://github.com/user-attachments/assets/b09198d7-08b8-4a2f-923b-6b4326de07fc

</details>

<details>
<summary><b>Award Setup Assistant</b> (1:44)</summary>

An award and its amendment become a setup abstract that shows the current terms, the original terms, and what changed. [About this tool](SA-1012-V2-Award-Setup-Assistant/About.md)

https://github.com/user-attachments/assets/8e92558d-2063-45a5-9b7b-6c696c93fe0a

</details>

<details>
<summary><b>Federal Cost Allowability Assistant</b> (1:44)</summary>

Can a $24,000 scanner go on a grant that's about to end? See the three tests, the citations, and the alternatives. [About this tool](SA-1008-V2-Cost-Allowability-Assistant/About.md)

https://github.com/user-attachments/assets/f1a718fe-6a0c-42a1-a262-e20f1196cdb7

</details>

<details>
<summary><b>Research Administration Data Hub</b> (1:44)</summary>

Tour the dashboard, then ask the assistant a question such as "Which awards end in the next 60 days?" [About this tool](SA-1019-V1-Research-Administration-Data-Hub/README.md)

https://github.com/user-attachments/assets/8bf568c3-267e-467b-bbb4-35a55ebcb9b2

</details>

<details>
<summary><b>Policy Evaluation &amp; Drafting Assistant</b> (1:44)</summary>

Three peer policies on cost transfers are compared, you choose a direction on each element, and the draft is written on your template. [About this tool](SA-1007-V2-Policy-Evaluation-Drafting-Assistant/About.md)

https://github.com/user-attachments/assets/d546cca7-9085-4756-835f-a95041001bf0

</details>

<details>
<summary><b>Agent Generator</b> (2:48)</summary>

A four-step interview builds a working assistant, with its setup guide and five tests. The demo builds a simplified Solicitation Navigator; for the full tool, use SA-1011-V2. [About this tool](SA-1006-V2-Agent-Generator-Assistant/About.md)

https://github.com/user-attachments/assets/d34036a6-07e6-449e-bd78-ba3ae30c6fca

</details>

## Contents

- [Watch the demos](#watch-the-demos)
- [Why these tools are here](#why-these-tools-are-here)
- [The tools](#the-tools)
- [From solicitation to project plan: two tools that work together](#from-solicitation-to-project-plan-two-tools-that-work-together)
- [The Data Hub: reporting for your whole portfolio](#the-data-hub-reporting-for-your-whole-portfolio)
- [What's in each folder](#whats-in-each-folder)
- [What you'll need](#what-youll-need)
- [Getting started](#getting-started)
- [How they're built](#how-theyre-built)
- [Important](#important)
- [Need help?](#need-help)
- [License](#license)

## Why these tools are here

AI tools should be within reach of organizations of every size and budget. Right now, teams face two big hurdles. Enterprise software is expensive: niche tools such as contract negotiation software easily cost $1,800–$3,600 per user per year. And people need preparation before their work can change.

This repository is one of our efforts to widen AI access and make it more equitable. At Smith-Atlas, we help organizations not only get access to AI but adopt it successfully. Through careful implementation, workflow design, training, and change management, we help teams make a good tool a natural part of how they work.

If you'd like help putting any of these tools to work, or building something new, see [Need help?](#need-help) below.

## The tools

### Sponsored project tools

These tools follow a sponsored project through its life cycle, from reading the solicitation to managing the award. Use them together or pick only the ones you need.

#### 1. Proposal preparation and submission

**Start with the Solicitation Navigator, then move to the Proposal Project Planner.** The Navigator's guide is what the planner builds from. See [how the two work together](#from-solicitation-to-project-plan-two-tools-that-work-together).

| Tool | What it does | You give it | You get back |
| --- | --- | --- | --- |
| [**SA-1011-V2 Solicitation Navigator**](SA-1011-V2-Solicitation%20Navigator)<br><br>[Watch the demo (1:44)](SA-1011-V2-Solicitation%20Navigator/About.md) | Gives a preliminary Gift v. Sponsored Project classification, then extracts a funding solicitation's requirements, amendments included, into a fixed 42-element guide. Each answer cites the source file, printed page, PDF page, and section (page name and section for web pages). The guide is also the starting point for the Proposal Project Planner. | A solicitation (RFP, NOFO, FOA, or BAA) and its amendments, or a link to a web-based one | A Word document with a classification and a cited 42-element requirements guide |
| [**SA-1018-V1 Proposal Project Planner**](SA-1018-V1-Proposal-Project-Planner)<br><br>[Watch the demo (1:44)](SA-1018-V1-Proposal-Project-Planner/About.md) | Turns a finished Solicitation Navigator guide into a dated project plan, scheduled back from the sponsor deadline through your institution's internal deadlines. Shows the critical path, prerequisites, who leads each task, and what could get the proposal returned without review. | Your reviewed Solicitation Navigator guide, a confirmed sponsor deadline, answers to a short list of project questions, and your institution's rules in `Institution_Setup.xlsx` | An Excel workbook with a task plan, Gantt chart, and document list. On request, versions for Google Sheets, Microsoft Project, Wrike, or Smartsheet, and a calendar file for Outlook or Google Calendar once your team has reviewed the plan |
| [**SA-1013-V2 Budget Justification Assistant**](SA-1013-V2-Budget-Justification-Assistant)<br><br>[Watch the demo (1:44)](SA-1013-V2-Budget-Justification-Assistant/About.md) | Turns a PI's completed internal budget into a sponsor-ready budget justification using the budget's exact figures. Missing or unclear information is flagged as numbered Word comments. | A completed budget (`.xlsx`), and the statement of work and sponsor guidance if available | A budget justification in Word, with comments for the PI |

#### 2. Contract review and negotiation

Contract Redline Direct isn't limited to sponsored projects. It includes sample playbooks for company contracts as well as public university agreements.

| Tool | What it does | You give it | You get back |
| --- | --- | --- | --- |
| [**SA-1009-V2 Contract Redline Direct**](SA-1009-V2-Contract-Redline-Direct)<br><br>[Watch the demo (1:44)](SA-1009-V2-Contract-Redline-Direct/About.md) | Reviews a Word contract against a playbook you choose and returns your own file with native tracked changes and margin comments. Anything it can't apply safely becomes an "ACTION NEEDED" comment with the full suggested language. | A contract as a Word (`.docx`) file; playbooks kept in the assistant's Knowledge | Your contract with native Word tracked changes and comments |

#### 3. Award setup

| Tool | What it does | You give it | You get back |
| --- | --- | --- | --- |
| [**SA-1012-V2 Award Setup Assistant**](SA-1012-V2-Award-Setup-Assistant)<br><br>[Watch the demo (1:44)](SA-1012-V2-Award-Setup-Assistant/About.md) | Extracts 52 award administration elements from executed grants, cooperative agreements, contracts, subawards, and their amendments. Each element shows the current value and every amendment that changed it. | The fully executed agreement and its amendments | A cited award abstract as a Word document, a system-neutral CSV, or both |

#### 4. Post-award management

| Tool | What it does | You give it | You get back |
| --- | --- | --- | --- |
| [**SA-1008-V2 Federal Cost Allowability Assistant**](SA-1008-V2-Cost-Allowability-Assistant)<br><br>[Watch the demo (1:44)](SA-1008-V2-Cost-Allowability-Assistant/About.md) | Answers "can I charge this to my award?" by confirming the governing cost principles and running the allowable / allocable / reasonable test, with subsection-level citations and the edition relied on. | A question about a cost, the sponsor, and any award terms | A one-page recommendation with reasoning, risks, and citations |

### Portfolio reporting

This tool looks across all of your institution's sponsored projects instead of one at a time. See [how the Data Hub works](#the-data-hub-reporting-for-your-whole-portfolio).

| Tool | What it does | You give it | You get back |
| --- | --- | --- | --- |
| [**SA-1019-V1 Research Administration Data Hub**](SA-1019-V1-Research-Administration-Data-Hub)<br><br>[Watch the demo (1:44)](SA-1019-V1-Research-Administration-Data-Hub/README.md) | Loads your proposal-system and financial-system exports into a Google Sheet each morning, checks them, and feeds a dashboard for leaders. The Data Hub Assistant, an Agent Skill, answers questions about the numbers in plain English. | Exports of awards, submissions, status history, and expenditures (InfoEd and Oracle column names are built in, or use your own), a list of departments and colleges, and your Statuses document, which says what counts (a template is included) | A web dashboard with chart downloads that include the formulas and rows behind them, and answers checked against the Data Hub's own totals, with a verification spreadsheet on request |

### General tools

These tools can be used at any time and aren't tied to a stage of a sponsored project.

| Tool | What it does | You give it | You get back |
| --- | --- | --- | --- |
| [**SA-1007-V2 Policy Evaluation & Drafting Assistant**](SA-1007-V2-Policy-Evaluation-Drafting-Assistant)<br><br>[Watch the demo (1:44)](SA-1007-V2-Policy-Evaluation-Drafting-Assistant/About.md) | Benchmarks peer and aspirational institutions' policies with precise citations, records your decision on each policy element, and drafts your policy on your own template. Screens against 2 CFR Part 200, the FAR, and NSF/NIH terms. | Two or more peer policies on the same topic; your Word policy template | A cited Word benchmarking report with a decision record, and a Word policy draft |
| [**SA-1006-V2 Agent Generator**](SA-1006-V2-Agent-Generator-Assistant)<br><br>[Watch the demo (2:48)](SA-1006-V2-Agent-Generator-Assistant/About.md) | Interviews you about your work and builds your own custom AI assistant, with guardrails matched to your field and organization. No prompt-writing experience needed. | Answers to a short interview, plus any SOPs, policies, or existing prompts you have | An installable Agent Skill (`.zip`) and a setup and user guide for your team |

## From solicitation to project plan: two tools that work together

The [**Solicitation Navigator**](SA-1011-V2-Solicitation%20Navigator) tells you *what* a sponsor requires. The [**Proposal Project Planner**](SA-1018-V1-Proposal-Project-Planner) turns those requirements into *who does what, by when*. The Navigator's Word guide is the planner's starting point.

```mermaid
flowchart LR
    A["Solicitation and<br/>amendments"] --> B["Solicitation Navigator<br/>(SA-1011-V2)"]
    B --> C["Cited Word guide,<br/>reviewed by your team"]
    C --> D["Proposal Project Planner<br/>(SA-1018-V1)"]
    E["Your institution's rules,<br/>sponsor deadline, and<br/>project answers"] --> D
    D --> F["Project plan<br/>in Excel"]
    F --> G["Calendar file,<br/>after team review"]
```

1. **Extract the requirements.** Give the Solicitation Navigator the solicitation, its amendments, and any general guide the sponsor relies on, such as NSF's PAPPG. It returns a cited, 42-element Word guide.
2. **Review the guide.** Check it against the solicitation and save it. The plan is built from this guide, so correct any errors here first.
3. **Build the plan.** Attach the guide in the Proposal Project Planner. Confirm the sponsor deadline and answer a short list of project questions. The planner counts back from the deadline through your institution's internal deadlines and returns an Excel workbook.
4. **Track the work.** Your team updates the workbook, or asks for a version for Google Sheets, Microsoft Project, Wrike, or Smartsheet. Once the dates are settled, ask for a calendar file.
5. **Update when something changes.** If an amendment comes out, run the Navigator again with it. Then give the planner the new guide and your current workbook, and ask for an updated plan.

**What carries over from the guide to the plan**

| In the Navigator's guide | In the planner's project plan |
| --- | --- |
| Required documents and their limits | A task for each document, with an owner, due date, and status |
| Deadlines and earlier steps, such as a notice of intent | Fixed dates that the schedule works around, once you confirm the sponsor deadline |
| Limits on how many proposals your institution may submit | An internal competition on the critical path |
| Unusual or solicitation-specific rules | Added tasks, each showing why it's there |
| Page and section citations | The same citations, so you can trace a requirement back to the solicitation |

**Set them up as two separate assistants.** They run separately on purpose, so a person reviews the requirements before anyone plans from them. You can use the Navigator by itself, but the planner needs a finished Navigator guide. Use the current 42-element version (SA-1011-V2).

## The Data Hub: reporting for your whole portfolio

The [**Research Administration Data Hub**](SA-1019-V1-Research-Administration-Data-Hub) answers questions such as "What are our expenditures this year compared with last year?" and "Which sponsors gave us the most award dollars?" It has three parts:

1. **The template Sheet** loads your newest exports from a Google Drive folder each morning, adds fields such as fiscal year and college, and runs automatic checks.
2. **The dashboard** is a web page you publish from your copy and share within your institution. It covers proposals, awards, expenditures, portfolio health (such as awards ending soon and unspent balances), and a timeline of active awards.
3. **The Data Hub Assistant** is optional. It's an Agent Skill that answers from a separate **AI copy** of the data, and you choose which fields that copy leaves out.

You don't need to write code to install it, change it, or add your own data and charts. The template opens with made-up data for "Example University," so you can try it before you load anything.

- **Get the template:** [Make a copy of the Data Hub template](https://docs.google.com/spreadsheets/d/1fcQ1U1FTSqX-vVAnOsFuE8KzQepqOtb730hjog9PJfo/copy)
- **Install and run it:** [Setup and administration guide](SA-1019-V1-Research-Administration-Data-Hub/docs/Setup%20and%20administration%20guide.md)
- **Use the dashboard and assistant:** [User guide](SA-1019-V1-Research-Administration-Data-Hub/docs/User%20guide.md)

## What's in each folder

Every tool folder except the Data Hub's follows the same pattern:

| File | What it is |
| --- | --- |
| `About.md` | A demo video, what the tool does, what it doesn't do, and what you'll need. Start here. |
| `Setup-Use-Instructions.md` | One-time setup, step-by-step use, how to read the output, and troubleshooting. |
| `smith-atlas-<tool>.skill` and `smith-atlas-<tool>.zip` | The installable Agent Skill. The two files are identical; use whichever your AI tool accepts. **Don't unzip it before uploading.** |

Some tools include extra files:

- **SA-1018-V1 Proposal Project Planner** includes a setup workbook and samples built around a made-up deadline:
  - [`Institution_Setup.xlsx`](SA-1018-V1-Proposal-Project-Planner/Institution_Setup.xlsx): where one person records your institution's internal deadlines, holidays, contacts, and roles. The answers in it are examples, so replace them with your own.
  - [`Sample_Proposal_Project_Plan.xlsx`](SA-1018-V1-Proposal-Project-Planner/Sample_Proposal_Project_Plan.xlsx): a sample plan workbook.
  - [`Sample_Proposal_Project_Plan.xml`](SA-1018-V1-Proposal-Project-Planner/Sample_Proposal_Project_Plan.xml): the same plan for Microsoft Project or Wrike.
  - [`Sample_Proposal_Project_Plan_Smartsheet.xml`](SA-1018-V1-Proposal-Project-Planner/Sample_Proposal_Project_Plan_Smartsheet.xml): the same plan for Smartsheet.
  - [`Sample_Proposal_Deadlines.ics`](SA-1018-V1-Proposal-Project-Planner/Sample_Proposal_Deadlines.ics): the same plan's key dates for Outlook or Google Calendar.
- **SA-1013-V2 Budget Justification Assistant** includes an optional, example [`Budget Justification Template.md`](SA-1013-V2-Budget-Justification-Assistant/Budget%20Justification%20Template.md) for setting your institution's name, contacts, page limit, font, and section headings.
- **SA-1009-V2 Contract Redline Direct** includes two sets of sample playbooks as Markdown files:
  - [`Contract-Playbooks-Company/`](SA-1009-V2-Contract-Redline-Direct/Contract-Playbooks-Company): general services, SaaS, and software services purchases; mutual NDAs; and revenue research and services contracts.
  - [`Contract-Playbooks-Public-University/`](SA-1009-V2-Contract-Redline-Direct/Contract-Playbooks-Public-University): purchases of goods, SaaS, and services with sponsored project funds; mutual NDAs; and revenue sponsored research agreements.

The **SA-1019-V1 Research Administration Data Hub** folder is organized differently, because it holds a template's source code as well as a skill:

| File or folder | What it is |
| --- | --- |
| [`README.md`](SA-1019-V1-Research-Administration-Data-Hub/README.md) | A demo video, what the Data Hub is, the template link, and notes for developers. Start here. |
| [`docs/`](SA-1019-V1-Research-Administration-Data-Hub/docs) | The setup and administration guide and the user guide. |
| [`skill/data-hub-assistant/`](SA-1019-V1-Research-Administration-Data-Hub/skill/data-hub-assistant) | The Data Hub Assistant skill, as `data-hub-assistant.skill` and `data-hub-assistant.zip`. Use whichever your AI tool accepts, without unzipping it. |
| [`templates/`](SA-1019-V1-Research-Administration-Data-Hub/templates) | The Statuses document to copy and fill in, and an example of every file the Data Hub reads. |
| [`sample-data/`](SA-1019-V1-Research-Administration-Data-Hub/sample-data) | Made-up exports for "Example University." |
| `src/`, `dist/`, `tools/`, `tests/` | The code behind the template, for developers. You don't need these to use the Data Hub: the template already has the code inside. |

## What you'll need

All of the tools need an AI assistant that supports **Agent Skills**, except the Data Hub's Sheet and dashboard, which need Google Workspace and work without AI. All but the Cost Allowability Assistant also need code execution, and several need file creation turned on. Web access is strongly recommended for the Cost Allowability Assistant. Use your provider's most capable model.

| Tool | Code execution | File creation | Knowledge files | Setup time |
| --- | --- | --- | --- | --- |
| SA-1011-V2 Solicitation Navigator | Required | Required | None (leave empty) | About 10 min |
| SA-1018-V1 Proposal Project Planner | Required | Required | Your institution's rules: a completed `Institution_Setup.xlsx` | Varies: one person fills in the setup workbook once for the whole institution. The assistant can draft it from your deadline policy and holiday calendar. |
| SA-1013-V2 Budget Justification | Required | Required | Optional: `Budget Justification Template.md` | About 10 min |
| SA-1009-V2 Contract Redline Direct | Required | Required | Required: your `Rules_*.md` playbooks | About 10 min |
| SA-1012-V2 Award Setup | Required | Required | None | About 10 min |
| SA-1008-V2 Cost Allowability | — | — | Optional: Prior Approval Matrix, CAS practices, institutional policies. Web search or fetch strongly recommended. | About 20 min |
| SA-1019-V1 Data Hub | For the assistant only | For the assistant only | None. The assistant reads the AI copy from its Knowledge, through a Google Drive connection, or as an attachment. | About 2 hours, mostly waiting for the first load |
| SA-1007-V2 Policy Evaluation & Drafting | Required | Required | Recommended: your Word policy template (`Template_*.docx`) and writing guides (`Guide_*`) | About 15 min |
| SA-1006-V2 Agent Generator | Required | Required | None | About 10 min |

**For the Data Hub,** you'll also need a Google Workspace account at your institution, exports that land in one Google Drive folder, and an owner whose account won't go away, because the dashboard and morning refresh run under that person's account.

**Protect your data.** You are strongly encouraged to use an **enterprise-licensed** AI tool with engineered controls, or one with a contractual commitment not to train on your content, before uploading contracts, awards, budgets, or other sensitive documents. The Data Hub's workbook, chart downloads, and AI copy can hold record-level data, so share them only as your institution's data rules allow.

## Getting started

Setup works the same way for every tool except the Data Hub, which has its own [setup and administration guide](SA-1019-V1-Research-Administration-Data-Hub/docs/Setup%20and%20administration%20guide.md). Menu names differ between AI tools, so look for the equivalent fields in yours.

1. **Pick a tool.** [Watch its demo](#watch-the-demos) and read its `About.md`.
2. **Install the skill.** Download the `.skill` file (or the matching `.zip`) and add it in your AI tool's skills area, without unzipping it.
3. **Turn on what the tool needs:** code execution, file creation, or web search, as shown in the table above.
4. **Create a dedicated assistant** (called a Project, GPT, Gem, or agent, depending on your tool). Paste in the Name, Description, Instructions, and any conversation starters given in the tool's `Setup-Use-Instructions.md`, and make sure the skill is enabled for that assistant.
5. **Add Knowledge files** if the tool uses them, such as playbooks, templates, institutional policies, or the planner's setup workbook.
6. **Test it** with the checks in the setup guide before your team relies on it.

## How they're built

The tools share a few design principles:

- **The human makes the final call.** Every tool keeps a qualified person in the loop and says so in its output. None of them approve, sign, submit, or decide anything on their own.
- **Answers you can check.** Wherever a tool relies on a source, it cites it precisely (the regulation subsection, the solicitation page, the playbook rule) so you can verify it quickly.
- **No guessing.** When a document is silent, the tools say so ("Not specified," "N/A," or a comment for the PI) or ask you, instead of filling the gap with a typical value.
- **Your rules, not generic ones.** Contract tools enforce the positions in *your* playbook. The project planner schedules around *your* internal deadlines and holidays. Policy, award, and budget tools work from the documents *you* provide.
- **Works with what you already have.** The Agent Skills install in any AI assistant that supports them, and the Data Hub runs in Google Workspace. There's no new subscription to buy.
- **Real files, checked by code.** Where a tool produces files such as Word documents, spreadsheets, or project plans, scripts inside the skill build them and check the result before delivery. Examples include tracked changes that reproduce your original exactly when rejected, totals matched against your budget, every citation pointing to a file you uploaded, and Data Hub answers reconciled with its own monthly totals.
- **Efficient by design.** Instructions are written to keep token usage down, and with it cost and energy use.

## Important

- **These tools do not provide legal advice**, and using them does not create an attorney-client relationship. All output is AI-generated and must be reviewed by a qualified professional before you rely on it.
- **Included playbooks, templates, and setup files are starting points.** The sample contract playbooks are written for an Idaho-based company (Smith-Atlas LLC is named as the Company) and a State of Idaho public university. The planner's setup workbook holds example deadlines, and its task durations are planning assumptions, not sponsor requirements. Review and adapt them with your own counsel and subject matter experts, for your organization's positions, risk tolerance, and governing law, before use.
- **Regulatory references may not be current.** Where a tool relies on the AI model's general knowledge of regulations, it says so. Confirm current text on the eCFR, acquisition.gov, or the sponsor's site.
- **Verify every date and requirement.** Check deadlines, project plans, and extracted requirements against the current solicitation and your institution's policy before you act on them.
- **Check the Data Hub against reports you trust.** Its numbers are only as good as the exports and definitions behind them. Compare a few totals after the first load, and review its Checks tab, before you share the dashboard.
- **Provided as is.** Under the MIT License, these tools are provided without warranty of any kind.

## Need help?

Smith-Atlas works with organizations to put AI tools to work, including these:

- **Implementation:** setting up and configuring these tools in your environment, adapting playbooks and instructions to your organization's positions, and fitting them into your existing workflows.
- **Custom AI tools:** building new tools for your own workflows, such as policy drafting, RFP development and response, contract data extraction, transactional auditing, and more.
- **Adoption and change management:** consultations, workshops, and training that build AI literacy and help teams, including skeptical ones, actually use the tools.

Visit **[www.smith-atlas.com](https://www.smith-atlas.com)** to learn more or to book a free 15-minute discovery session. You can contact us directly at **matt@smith-atlas.com** or **gigi@smith-atlas.com**.

## License

Copyright 2026-2027 Smith-Atlas LLC. Licensed under the [MIT License](LICENSE). See the [NOTICE](NOTICE) file for attribution. If you build on these tools, we'd love to hear about it.
