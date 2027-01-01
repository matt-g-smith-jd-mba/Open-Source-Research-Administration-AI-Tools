# Smith-Atlas Proposal Project Planner (SA-1018-V1)

https://github.com/user-attachments/assets/f5a62f08-b782-4dca-82bd-5ee98dbb42cc

**From solicitation requirements to a dated plan for submitting on time, using your institution's own internal deadlines.**

The [Solicitation Navigator (SA-1011)](../SA-1011-V2-Solicitation%20Navigator) tells you what a sponsor requires. The Proposal Project Planner turns that output into a project plan: who does what, by when, counted back from the sponsor deadline through each of your institution's internal deadlines. The two tools run separately, so you can review the requirements before you plan.

Built for Principal Investigators (PIs), departmental administrators, and central sponsored programs offices.

## What it does

- **Schedules back from the sponsor deadline.** The plan runs from the day you create it to the day the proposal is due.
- **Applies your institution's rules.** Internal deadlines, cut-off times, holidays, roles, and extra steps come from an Excel setup workbook that you control. It sits outside the skill, so you can change a rule without reinstalling anything.
- **Handles draft and final versions.** For example, everything except the narrative can be final five days early, and the narrative two days early.
- **Asks what a solicitation can't tell it.** One short list covers human subjects, animals, biological materials, subawards, resubmissions, special approvals, time away, and more. The PI replies with only the numbers that apply, or pastes a project summary. You can change the questions.
- **Checks the basics first.** It asks which program you are applying to, whether it is still open, and whether required earlier steps were done.
- **Points out what could get a proposal returned without review,** and which task prevents it.
- **Plans short submissions too,** such as a Step-1 or letter of intent.
- **Adds tasks specific to the solicitation,** and shows why each one is there, with its citation.
- **Gives every document its own task.** Each required document has an owner, a due date, and its own status.
- **Checks progress on the narrative.** Three checkpoints (outline, half drafted, first draft complete) show early if the writing is falling behind.
- **Assigns every task to a role,** and to a person or office if you list one.
- **Shows the critical path.** It finds the chain of tasks that sets the pace, how many later tasks each one stops, and how much slack there is.
- **Enforces prerequisites.** A task cannot count as done until the tasks it depends on are complete. When one runs late, the forecast for everything after it moves too.
- **Identifies resources.** Each task lists its lead, supporting roles, and the systems, templates, or facilities it needs. A workload view flags roles with too many open tasks.
- **Keeps the citations.** Sponsor requirements keep the page and section references from the Solicitation Navigator.
- **Warns you when time is short.** It shortens tasks to fit, shows how much time is missing, and flags internal deadlines that have passed.
- **Plans for limited submissions.** When a sponsor caps how many proposals your institution may submit, the internal competition becomes part of the critical path.
- **Works with rolling submissions.** You choose a target date, and it plans to that.
- **Works with Microsoft Project and Wrike.** One file opens in Microsoft Project or imports into Wrike, with tasks, dates, prerequisites, and assigned leads.
- **Works with Smartsheet.** A separate file is built for how Smartsheet schedules.
- **Puts deadlines on your calendar, once the plan is settled.** After your team reviews the workbook, it makes a file for Outlook or Google Calendar with only the deadlines and critical tasks. Your edits are included.
- **Keeps it short.** The conversation shows a one-page summary, and the full plan comes as an Excel workbook.
- **Gives the PI a simple workbook.** It has five tabs, step-by-step instructions where the PI types, plain task numbers, and a pencil (✎) on every heading the PI can fill in. It never relies on color alone, so it works for people who are color blind. The rest is locked. PIs can change durations and add their own tasks, people, and tools, and the dates update by themselves. It works in Excel and Google Sheets.

## What it does not do

- **It does not guess deadlines.** If the solicitation has no firm date, it asks you for one.
- **It does not guess your rules.** If your office hasn't supplied them, it offers to draft them from your own policy, and leaves any gaps blank.
- **It does not know how long your work takes.** Task durations are planning assumptions, all listed in the setup workbook. You can change them for one plan or for your whole institution.
- **It does not measure hours.** Workload is a count of open tasks, so judge it with the size of the tasks in mind.
- **It does not grant exceptions.** If an internal deadline has passed, it points you to the contact in your setup workbook.
- **It does not decide or draft.** It schedules eligibility, cost, and compliance reviews, but it does not answer them, write the proposal, or build the budget.
- **It does not submit or send anything.**

## What you'll need

- A subscription to an AI assistant that supports Agent Skills, with **code execution** turned on. You are STRONGLY ENCOURAGED to obtain an ENTERPRISE-licensed tool with engineered controls or a contractual commitment not to use your documents to train your provider's models.
- The Word guide from the Solicitation Navigator (SA-1011-V2, the 42-element version).
- Your institution's rules, in the setup workbook. The assistant can draft it from your internal deadline policy and holiday calendar.

## What's included

- The Proposal Project Planner skill (smith-atlas-proposal-project-planner), as a `.skill` file and a matching `.zip`
- `Institution_Setup.xlsx`, an Excel workbook for your institution's rules
- `Sample_Proposal_Project_Plan.xlsx`, a sample workbook with a made-up deadline
- `Sample_Proposal_Project_Plan.xml`, the same sample for Microsoft Project or Wrike
- `Sample_Proposal_Project_Plan_Smartsheet.xml`, the same sample for Smartsheet
- `Sample_Proposal_Deadlines.ics`, the same sample for Outlook or Google Calendar
- Setup-and-use documentation

---

Copyright 2026 Smith-Atlas LLC (SA-1018-V1). Licensed under the MIT License.
