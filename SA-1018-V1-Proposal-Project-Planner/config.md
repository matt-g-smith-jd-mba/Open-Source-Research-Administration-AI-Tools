# Institution configuration for the Smith-Atlas Proposal Project Planner (SA-1018-V1)

This file holds your institution's rules. It sits outside the skill, in your assistant's Knowledge (or project files), so you can change a rule without reinstalling anything.

**How to edit:** change the values inside the tables. Keep the section headings and column headings as they are, because a script reads them. When every value is yours, change *Configuration status* to `REVIEWED`. Until then, every plan carries a warning that example values are in use.

## Settings

| Setting | Value |
|---|---|
| Configuration status | EXAMPLE |
| Institution name | Example State University |
| Sponsored programs office name | Office of Sponsored Programs |
| Time zone | America/Denver |
| Late or exception requests | Contact the Office of Sponsored Programs |
| Limited submission contact | Not specified |
| Workload alert | 5 |

*Limited submission contact* is the person or office that runs your internal competition when a sponsor caps proposals per institution. To match its usual length, set durations for tasks S7 (application) and S8 (selection) under Task durations.

*Workload alert* is the number of tasks one role can have open in a week before the plan highlights it.

## Internal deadlines

One row for each internal deadline. Add or remove rows as needed.

- **Days before:** counted back from the sponsor deadline.
- **Day type:** `business` skips weekends and the holidays below. `calendar` counts every day, and moves to the previous working day if it lands on a weekend or holiday.

| Stage | Days before | Day type | Cut-off time | Must be final | May still be draft |
|---|---|---|---|---|---|
| Internal package due | 5 | business | 5:00 PM | All documents except the narrative | Narrative (complete draft) |
| Final package due | 2 | business | 5:00 PM | All documents, including the narrative | Nothing |

## Holidays and closures

Dates your institution is closed, as YYYY-MM-DD. Include winter closures and local holidays. The examples are U.S. federal observed holidays.

| Date | Holiday |
|---|---|
| 2026-12-25 | Christmas Day |
| 2027-01-01 | New Year's Day |
| 2027-01-18 | Martin Luther King Jr. Day |
| 2027-02-15 | Presidents Day |
| 2027-05-31 | Memorial Day |
| 2027-06-18 | Juneteenth (observed) |
| 2027-07-05 | Independence Day (observed) |
| 2027-09-06 | Labor Day |
| 2027-10-11 | Columbus Day / Indigenous Peoples' Day |
| 2027-11-11 | Veterans Day |
| 2027-11-25 | Thanksgiving Day |
| 2027-12-24 | Christmas Day (observed) |
| 2027-12-31 | New Year's Day 2028 (observed) |

## Roles and responsibilities

The planner assigns tasks to the roles in the first column. Keep these names, and add rows for any roles of your own. *Assigned to* can be a person, an office, or blank.

| Role | Assigned to | Responsibilities |
|---|---|---|
| PI | | Leads the proposal; writes the technical content; confirms the team and scope |
| Department administrator | | Coordinates the plan; builds the budget; collects supporting documents |
| Sponsored programs office | Office of Sponsored Programs | Runs or coordinates internal competitions; reviews against sponsor and institutional rules; clears the package |
| AOR | | Authorized Organizational Representative; submits on the institution's behalf |
| Subaward site | | Returns its budget, scope of work, and commitment documents |
| Compliance office | | Advises on human subjects, animals, export control, and conflict of interest |
| Internal reviewer | | Reads the draft narrative and returns comments |
| Finance office | | Provides audits, financial statements, and other institution-level financial documents |
| Development office | | Clears requests to private foundations, if your institution requires it |

## Other resources

The systems, templates, and facilities your proposals use. The planner's standard tasks use the names in the first column, so keep those names and add rows for others. To tie a resource to more tasks, list the task IDs.

| Resource | Type | Contact or link | Also used for tasks |
|---|---|---|---|
| Sponsor portal | System | | |
| SAM.gov | System | | |
| Internal routing system | System | | |
| Protocol system | System | | |
| Budget template | Template | | |
| Subaward forms | Template | | |
| Sponsor forms and templates | Template | | |
| PDF software | Software | | |
| Facility or computing resource | Facility | | |

## Task durations

Change any number in the last column to match your organization. Keep the task IDs. They stay the same for every proposal and never appear in the PI's plan, which uses plain numbers. These are the planner's defaults, and every one is a planning assumption, not a sponsor requirement.

- Count **working days from start to finish**, including time spent waiting, not hours of effort. Use whole numbers of 1 or more.
- Narrative tasks (N1, N2, N3, N4, and N10) assume about **15 pages**. The planner scales them for longer or shorter ones.
- A row matters only when that task is in the plan. If you delete a row, the planner uses its own default.
- When time is short, the planner shortens tasks in proportion. When there is extra time, writing and collecting tasks spread into it, and the rest keep these lengths.

| Task ID | Task | Working days |
|---|---|---|
| S1 | Confirm the decision to apply, the sponsor deadline, and the governing sponsor documents | 1 |
| S2 | Notify the sponsored programs office of the planned submission | 1 |
| S3 | Confirm eligibility and proposal limits with the sponsored programs office | 2 |
| S4 | Hold a kickoff meeting; assign owners and dates | 1 |
| S5 | Send open questions to the sponsor contact | 2 |
| S6 | Obtain the sponsor's prior approval for restricted team members | 5 |
| S7 | Submit the application for the internal competition | 5 |
| S8 | Select the institution's proposal and confirm the nomination | 10 |
| S9 | Obtain approval for the PI to lead a proposal | 5 |
| S10 | Obtain approval for a reduced indirect cost rate | 5 |
| S11 | Obtain a commitment for space or facilities | 5 |
| S12 | Obtain approval for release from teaching or other effort | 5 |
| R1 | Verify the institution's registrations are active | 1 |
| R2 | Register team members in the sponsor portal and confirm participation | 5 |
| R3 | Create the portal record and start the online forms | 3 |
| R4 | Complete the online forms, including any budget | 2 |
| T1 | Confirm the team, roles, and effort | 3 |
| T2 | Request subaward packages | 1 |
| T3 | Return complete subaward packages | 10 |
| T4 | Collect required letters | 8 |
| T5 | Obtain support letters from foreign institutions | 10 |
| T6 | Start agreements for outside data or materials | 3 |
| T7 | Confirm funding rules and approvals for federal agency or national lab partners | 2 |
| T8 | Coordinate the partner organization's linked proposal, budget, and internal deadlines | 10 |
| N11 | Review the earlier critiques and plan how this proposal responds | 2 |
| W1 | Write the preliminary submission | 5 |
| W2 | Review the preliminary submission | 2 |
| W3 | Finalize the preliminary submission | 1 |
| N1 | Outline the narrative against the required sections and review criteria | 3 |
| K1 | Checkpoint 1: Confirm the outline covers every required section and review criterion | 1 |
| N2 | Write the first half of the narrative | 7 |
| K2 | Checkpoint 2: Confirm at least half of the narrative is drafted, or agree on a recovery plan | 1 |
| N10 | Write the second half and complete the first draft | 7 |
| K3 | Checkpoint 3: Confirm the first draft is complete, near its page limit, and ready for review | 1 |
| N3 | Review the draft narrative | 3 |
| N4 | Revise to a complete draft narrative | 3 |
| N5 | Write the project summary | 1 |
| N6 | Write the data management plan | 3 |
| N7 | Finalize the narrative, resolving review comments and updating the references | 2 |
| N9 | Document any AI or professional writer use | 1 |
| B1 | Confirm budget limits, indirect rate, and cost share position | 2 |
| B2 | Build the draft budget | 5 |
| B3 | Add subaward budgets | 1 |
| B4 | Write the budget justification | 3 |
| B5 | Obtain cost share approval | 5 |
| B6 | Prepare the redacted budget version | 1 |
| B7 | Review and clear the budget | 3 |
| D1 | Collect biographical sketches | 5 |
| D2 | Collect current and pending support | 5 |
| D3 | Write the facilities and equipment section | 2 |
| D4 | Prepare the personnel and work effort table | 1 |
| D7 | Prepare the references cited | 1 |
| D8 | Write the mentoring plan | 2 |
| D9 | Write the management or coordination plan | 3 |
| D10 | Prepare the project timeline and milestones | 2 |
| D11 | Prepare the statement of work | 2 |
| D12 | Collect vendor quotes | 5 |
| D13 | Write the human subjects section | 5 |
| D16 | Write the vertebrate animals section | 3 |
| D17 | Write the response to earlier reviews | 2 |
| D18 | Prepare the clinical trial information | 5 |
| D14 | Complete certifications and representations | 1 |
| D15 | Prepare the collaborator and conflict list | 3 |
| D6 | Submit computing or facility access requests | 3 |
| C1 | Identify needed compliance reviews and answer the sponsor's compliance questions | 3 |
| C2 | Collect required conflict of interest disclosures | 5 |
| C3 | Review and mark export-controlled content | 3 |
| C4 | Review sponsor limits on publishing or sharing results | 3 |
| C5 | Confirm with the IRB office what human subjects review is needed, whether an approved protocol covers the work, and when approval is due | 2 |
| C6 | Prepare and submit the IRB protocol | 10 |
| C7 | Review the protocol and issue IRB approval | 20 |
| C8 | Confirm with the IACUC office what animal review is needed, whether an approved protocol covers the work, and when approval is due | 2 |
| C9 | Prepare and submit the IACUC protocol | 10 |
| C10 | Review the protocol and issue IACUC approval | 20 |
| C11 | Confirm with the IBC office what biosafety review is needed, whether an approved protocol covers the work, and when approval is due | 2 |
| C12 | Prepare and submit the IBC protocol | 5 |
| C13 | Review the protocol and issue IBC approval | 20 |
| C14 | Confirm other safety reviews with the responsible office | 2 |
| C15 | Review foreign participation and sponsor restrictions | 2 |
| C16 | Confirm clinical trial requirements with the IRB office | 2 |
| C17 | Confirm whether select agent, stem cell, or dual use review is needed | 2 |
| C18 | Identify needed permits and permissions, including from landowners or Tribal Nations | 3 |
| C19 | Obtain the permits and permissions needed before submission | 20 |
| C20 | Answer the sponsor's environmental review questions and confirm whether more review is needed | 2 |
| I1 | Route the proposal for internal approvals | 3 |
| I2 | Deliver the internal package to the sponsored programs office | 1 |
| I3 | Review the package and return comments | 2 |
| I4 | Assemble the final files, check format rules, and deliver the final package | 1 |
| X1 | Upload the final files, clear portal errors, and submit | 1 |
| X2 | Confirm receipt and save the confirmation | 1 |
| A | Prepare any other required document | 2 |

## Project questions

Questions the planner asks the PI, because a solicitation cannot answer them. The PI replies with only the numbers that apply. Reword them, delete rows you don't need, or add your own with a new ID, such as `Q17`. Keep questions short, and word them so that "yes" means "this applies."

- **Ask only if:** makes it a follow-up, asked only after a yes to the question listed. `Full` means the question is skipped for a short preliminary submission, such as a Step-1 or letter of intent.
- **If yes, add:** task IDs. A comma adds every task. A slash (`/`) means the PI chooses which apply. A question mark (`T4?`) means only if the solicitation calls for it. `Dates` records when people are away.
- You can list your own tasks from *Added tasks*. Give those a condition there, not `Always`.

| ID | Group | Question | Ask only if | If yes, add | If not sure, add | If approval is needed before submission, also add | If yes, ask |
|---|---|---|---|---|---|---|---|
| Q1 | The research | People as research participants, or their identifiable information or specimens (IRB) | Full | C5 | C5 | C6, C7 | Is there an approved or pending IRB protocol that covers this work? |
| Q2 | The research | Live vertebrate animals, including wildlife (IACUC) | Full | C8 | C8 | C9, C10 | Is there an approved or pending IACUC protocol that covers this work? |
| Q3 | The research | Recombinant or synthetic nucleic acids, infectious agents, biological toxins, or human or primate blood, cells, or tissue (IBC) | Full | C11 | C11 | C12, C13 | Is there an approved or pending IBC protocol that covers this work? |
| Q4 | The research | Radiation, hazardous chemicals, controlled substances, or similar hazards | Full | C14 | C14 | | |
| Q5 | The research | Export-controlled technology, information, or equipment | | C3 | C3 | | |
| Q6 | The research | Equipment, facilities, computing time, data, materials, or field sites from outside your lab | Full | D6 / D12 / T6 | | | What do you need from outside your lab: access to a facility, instrument, or computing time; equipment to buy; data or materials from someone else; or only field sites? |
| Q7 | People and partners | Foreign team members, foreign organizations, or work abroad | | C15, T5? | C15 | | |
| Q8 | People and partners | A federal agency, national lab, or federally funded research center (FFRDC) as a partner or team member | | T7, S6? | T7 | | |
| Q9 | People and partners | Another organization doing part of the work, under a subaward or with its own linked proposal | Full | T2 / T3 / B3 / T8 | | | Will the other organization work under a subaward from you, or submit its own linked proposal? |
| Q10 | People and partners | Letters from collaborators or partners | Full | T4? | | | |
| Q11 | People and partners | Postdocs or graduate students paid by the project | Full | D8? | | | |
| Q12 | The proposal | A resubmission or renewal | | N11, D17? | | | Is it a resubmission of a declined proposal, or a renewal of an award? |
| Q13 | The proposal | Cost share from your institution or a partner | Full | B5 | | | |
| Q14 | The proposal | A special institutional approval, such as PI eligibility, reduced indirect costs, new space, or release from teaching | | S9 / S10 / S11 / S12 | | | Which approvals: PI eligibility, reduced indirect costs, space or facilities, release from teaching or other effort, or something else? |
| Q15 | The proposal | An AI tool or a hired writer to help prepare the proposal | | N9? | | | |
| Q16 | Your schedule | Days when you or another key person will be away before the deadline | | Dates | | | Who will be away, and on which dates? |
| F1 | Follow-up | Is any of the human subjects work a clinical trial? | Q1 | C16, D18? | C16 | | |
| F2 | Follow-up | Does it involve select agents, stem cells, or research that could be misused? | Q3 | C17 | C17 | | |
| F3 | Follow-up | Will you need permits, or permission from a landowner or Tribal Nation, for animals or field sites? | Q2, Q6 | C18 | C18 | C19 | |
| F4 | Follow-up | Could the work affect the environment, such as field work, construction, or releasing equipment or materials outdoors? | Q2, Q4, Q6 | C20 | C20 | | |

## Added tasks

Optional. Steps your institution always or sometimes requires.

- **ID:** start with `L`, for example `L1`.
- **Stage:** `first`, `last`, `submit`, or an exact stage name from Internal deadlines. `first` and `last` are your earliest and latest internal deadlines.
- **After:** prerequisites. IDs of tasks that must be complete before this one can be, separated by commas.
- **Support** and **Resources** are optional. Separate more than one with semicolons.
- **Include when:** `Always`, or a short condition the assistant can check.

| ID | Task | Role | Working days | Stage | After | Include when | Support | Resources |
|---|---|---|---|---|---|---|---|---|

## Institution notes

Optional. Anything else the assistant should know when it builds a plan, in plain sentences.
