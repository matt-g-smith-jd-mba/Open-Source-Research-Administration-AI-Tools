# Smith-Atlas Defense Partner Finder (SA-1014-V1)

**Find Department of Defense (DOD) partners and opportunities in your state, sorted by how the money flows, with a citation you can check for every lead.**

DOD money reaches a state through three very different channels: FAR contracts, Other Transaction agreements, and grants and cooperative agreements. Each comes with subcontracts or subawards that are hard to see. Defense Partner Finder searches all three for work performed in your state, matches what it finds to your organization's documented expertise or capabilities, and surfaces the open and forecasted DOD opportunities you could pursue. You get a weekly report and a lead list you can drop into your own tracker.

Built for research development, business development, and sponsored programs teams at **colleges and universities, nonprofit research institutes, small businesses, and larger companies**, from people new to AI and to DOD work to teams that want a fully automated pipeline. It runs on **Claude**, **ChatGPT**, and **Amazon Bedrock** agents.

## What it does

- **Searches the whole state, by where the work happens.** It finds DOD prime awards and subawards with a place of performance in your state, wherever the recipient is based, over a rolling lookback (12 months by default). Long-running awards with recent activity are included.
- **Sorts every lead into three sections.** 1. Federal Acquisition Regulation (FAR) Contracts, 2. Other Transaction (OT) Agreements, 3. Federal Financial Assistance. Each covers subcontracts or subawards where they're reported, and each has an *Awards and partners* table and an *Open opportunities* table.
- **Finds open and forecasted opportunities.** It covers SAM.gov solicitations, BAAs, Sources Sought, and RFIs; Grants.gov funding opportunities, posted and forecasted; DOD SBIR/STTR topics; OT consortium calls; DIU Commercial Solutions Openings; AFWERX; Army xTech; and public prime contractor RFPs. An opportunity that allows more than one award type appears in each section it allows.
- **Flags eligibility for your kind of organization.** ★ Eligible, Sub-only, Unclear or Not eligible, based on each notice's own eligibility language and your organization type.
- **Matches leads to what you do.**
  - Colleges, universities and nonprofits: people, centers, core facilities, and workforce programs.
  - Businesses: capabilities and past performance.
  - Small businesses: suggested in-state research institutions as partners for STTR topics.
- **Shows value and timing.** It reports obligated and potential value and end dates, and flags *Recompete window*, *Award ending*, *Closing soon*, and *Forecast*. It uses your UEI to tag partners you already work with as *Existing relationship*.
- **Tracks what's new.** Each lead is marked New, Updated, or Repeat against last week's report. Every run also produces a lead list in a stable, documented format for your tracker or CRM.
- **Cites everything and says what it couldn't check.** Every finding carries a record identifier, a link and a retrieval date. Each report states its coverage level and how each source was reached, and lists any source it couldn't check.
- **Works with or without IT help.** Organizations that can add connectors get live data (Connected mode), and can schedule it (Automated). Everyone else attaches three weekly exports from USAspending, SAM.gov and Grants.gov (Upload mode), with step-by-step guides. It's the same skill either way. Say **"Set me up"** and it interviews you and writes your settings file. Say **"Check my setup"** and it shows what's working.

## How it works

```mermaid
flowchart LR
  subgraph S["Data sources"]
    A["USAspending<br/>Awards and subawards"]
    B["SAM.gov<br/>Contract and OT notices"]
    C["Grants.gov<br/>Grants and forecasts"]
    D["SBIR/STTR, OT calls<br/>Topics, CSOs, consortia"]
    E["Your expertise<br/>Profiles, pubs, capability"]
  end
  subgraph M["How data arrives"]
    M1["Connector<br/>Live, added by IT"]
    M2["Upload<br/>Weekly exports"]
    M3["Web<br/>Search fallback"]
  end
  subgraph P["Your AI platform: Claude, ChatGPT or Amazon Bedrock"]
    K["Defense Partner Finder skill<br/>Screens, sorts, matches"]
    C2["CONFIG.md<br/>Your settings"]
  end
  S --> M --> K
  C2 --> K
  K --> R["Weekly report<br/>3 sections, flags"]
  K --> L["Lead list (CSV)<br/>For your tracker"]
```

Every source reaches the skill in one of three ways, set for each source in `CONFIG.md`. If a method fails, the next one listed is tried, and the report names the method used for each source.

- **Connected mode** (the intended path): your IT team adds connectors in your AI platform. Data is live, complete, and hands-off.
- **Upload mode** (for everyone else): once a week, attach three exports from USAspending, SAM.gov, and Grants.gov. The setup guide walks through each one.
- **Web:** web search covers sources with no export or connector, and serves as a fallback.

You can mix modes: connect what you can and upload the rest. Each report opens with its coverage level: Upload, Connected, or Automated (Connected mode on a schedule).

| Source | Upload mode (everyone) | Connected mode (with IT) | Key needed? |
|---|---|---|---|
| USAspending: awards and subawards | Advanced Search download, weekly | USAspending API connector | No |
| SAM.gov: contract and OT notices | Daily public extract, filtered to DoD | Opportunities API connector | **Yes**: your organization's own key |
| Grants.gov: posted and forecasted | Export Detailed Data (CSV), weekly | search2 API connector | No |
| SBIR/STTR and DSIP: awardees and topics | Web search; paste topics | SBIR.gov API connector; DSIP stays web | No |
| OT consortia, DIU, AFWERX, Army xTech | Web search; attach members-only calls | Web search (no APIs) | No |
| Experts portal and repository, or capability pages | Web pages, or a profile export | Portal API or OAI-PMH connector | Varies by portal |
| Publications: OpenAlex, ORCID | Web pages | OpenAlex or ORCID connector | Varies |
| Web search | Built-in tool | Built-in tool | No |

Smith-Atlas does not host connectors or hold keys. Connectors run in your own platform, under your organization's control.

## What it does not do

- **It does not make decisions or contact anyone.** It offers leads and analysis for a qualified person to review. Your authorized officials decide about outreach, teaming, pursuit and submission. It never contacts companies, agencies or individuals.
- **It does not fill gaps from memory.** Every fact comes from a live source or a file you attach. If a source isn't connected, the report says so.
- **It does not see everything.** Subaward reporting is incomplete, Other Transaction subawards are rarely public, and DoD data reaches public systems after a delay.
- **It does not interpret regulations.** It refers to the FAR, DFARS, Other Transaction authority and 2 CFR 200 only to identify award types, and notes export control, CUI and clearance language without advising on it.
- **It is not a hosted service.** It runs inside your own AI platform, with the connectors your IT team adds or the exports you attach. Smith-Atlas does not host connectors or hold keys.

## A sample report

*Made-up data, to show the format.*

> **Coverage:** Upload, 9 of 10 sources returned results (exports dated 2026-12-14). The institutional repository couldn't be reached.
> **Scope:** Example University, state XX, 2025-12-14 to 2026-12-14, run 2026-12-14. No limits applied.
>
> **Executive summary.** Two new FAR contract leads, one Other Transaction lead and three open or forecasted opportunities. One forecasted grant opportunity is ★ Eligible. Leads worth a look this week:
> 1. *Example Microsystems LLC*: a subcontract on an Air Force prime contract ending in 11 months (Recompete window).
> 2. *Grants.gov forecast EXAMPLE-FOA-0001*: ★ Eligible, estimated close in 9 weeks.
> 3. *STTR topic EXAMPLE-T-001*: Sub-only, as the research partner; closes in 12 days (Closing soon).
>
> **1. FAR Contracts: Awards and partners**
>
> | Partner | Award | Match type | Organization match | Status |
> |---|---|---|---|---|
> | Example Microsystems LLC (Example City, Example County) | Sub to PIID EXAMPLE-0001; $1.2M of $3.0M; ends 2027-11-30 (Recompete window) | Pursuit-ready | Dr. A. Example, Electrical Engineering (profile link) | New |
>
> *…the Open opportunities table, sections 2 and 3, the lead list, and the Sources and Sources not checked lines follow.*

## What you'll need

- Claude, ChatGPT or Amazon Bedrock, with Agent Skills and web search turned on (some tools, including Claude, require code execution for skills to run). You are STRONGLY ENCOURAGED to use an ENTERPRISE-licensed tool with engineered controls or a contractual commitment not to use your data to train your provider's models.
- A `CONFIG.md` file in the assistant's Knowledge. The assistant can write it for you.
- Either connectors your IT team adds (Connected mode), or about 15 minutes a week to download three exports (Upload mode). The setup guide covers both.

## What's included

- The Defense Partner Finder skill (smith-atlas-defense-partner-finder), as a `.skill` file and a matching `.zip`. It holds the assistant instructions and the reference files: connections, award types, screening codes, the setup interview and the `CONFIG.md` template.
- Setup-and-use documentation, including platform install steps, the `CONFIG.md` template, the weekly export guides and the connector guide for IT.

---

Copyright 2026 Smith-Atlas LLC (SA-1014-V1). Licensed under the MIT License.
