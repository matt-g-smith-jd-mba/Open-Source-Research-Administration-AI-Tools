/**
 * The generated parts of docs/Data Hub reference.md: every tab and column, how each measure is worked out, and every check.
 * Columns, measures, settings and checks come from the code. The words below describe the tabs, and the columns of the
 * summary tabs; tests/engine.test.js fails when a tab or column has no description.
 */
module.exports = function (E) {
  const cell = v => String(v === undefined || v === null ? '' : v).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const table = (head, rows) => '| ' + head.join(' | ') + ' |\n|' + head.map(() => '---').join('|') + '|\n' + rows.map(r => '| ' + r.map(cell).join(' | ') + ' |').join('\n') + '\n';

  // filled: who puts the data there. edit: can a person change it. more: what else to know.
  const TABS = {
    'Start Here': { filled: 'The Data Hub', edit: 'No, it is rebuilt', more: 'Shows when data was last loaded, the result of the checks, a setup checklist that ticks itself off, and how-to notes.' },
    Settings: { filled: 'You, or the Set up panel', edit: '**Yes**', more: 'It covers branding, fiscal year, exports, counting rules, portfolio health, service levels and schedule. Section 6 lists every row. Edit only the **Value** column.', columns: { Setting: 'The name of the choice. Don\'t change it.', Value: 'Your answer.', 'What it does': 'What the setting changes.' } },
    'Data Dictionary': { filled: 'The Data Hub, then you', edit: '**Yes**', more: 'Use it to match your export\'s headers, add a column, or hide a field from the assistant. The **Notes** below the fields are passed to the assistant.',
      columns: { Dataset: 'The data tab the column is on.', 'Standard field': 'The Data Hub\'s name for the column.', 'Your column name': 'Your export\'s header. List several, separated by "|".', Type: 'text, number, money, date or datetime.', Calculated: 'Yes = worked out by a formula, not loaded.', 'Formula template': 'The formula for a calculated column.',
        Description: 'What the column holds.', Required: 'Yes = a load stops when the export doesn\'t have it.', Key: 'Marks the date, amount, record number, award or department in a dataset you add.', 'Joins to': 'The tabs it is matched with.', 'Assistant sees': 'No = left blank in the AI copy.', Note: 'Your own note.' } },
    Measures: { filled: 'The Data Hub, then you', edit: '**Yes**', more: 'Section 5 lists the built-in ones.',
      columns: { 'Measure ID': 'The name charts use. Don\'t change it on a built-in measure.', Name: 'Shown on the dashboard.', Dataset: 'The tab it reads.', Aggregation: 'Count, Sum, Average, Median or Ratio.', 'Value field': 'The column counted or added up. For a Ratio, "=" and the measure on top.', Filters: 'The rows it uses, such as Is Counted=Yes; Outcome=Won. Every condition must be true.',
        'Second measure': 'For a Ratio, the measure underneath. For a Sum, a measure to add.', 'Year field': 'The column that sets the fiscal year. Blank = as of today.', Format: 'count, money, percent, days or number.', Description: 'The definition viewers see.', Target: 'Optional. The value you aim for.', 'Warning level': 'Optional. Where "Watch" becomes "Off target".', 'Better when': 'higher or lower.', Unit: 'Optional. A unit to show.', On: 'No = hidden everywhere.' } },
    Charts: { filled: 'The Data Hub, then you', edit: '**Yes**', more: 'Tile groups are charts too.',
      columns: { Page: 'The dashboard page it is on.', Order: 'Its place on the page.', 'Chart ID': 'How the Data Hub knows a built-in chart. Don\'t change it.', Title: 'The heading.', Measures: 'The measures it shows.', 'Formula block': 'The block of formulas it reads. On a ranked chart of your own, "by" and a column.', 'Chart style': 'How it is drawn.', 'Top N': 'How many to list on a ranked chart.', 'Follows filters': 'Whether the page\'s filters change it. "No (today)" = as of today.', Caption: 'The line under the heading.', On: 'No = hidden.' } },
    Checks: { filled: 'The Data Hub', edit: 'No', more: 'Section 7 lists every check.', columns: { 'Check ID': 'The check\'s name in the code.', Check: 'What is checked.', Result: 'What was found, as a formula.', Expected: 'What it should be.', Status: 'PASS, REVIEW, FAIL or INFO.', 'How to fix': 'What to do when it isn\'t PASS.' } },
    Awards: { filled: 'Your Awards export', edit: 'No, correct the source system', more: 'An award is several rows: its first increment, then each continuation, supplement, extension and correction.' },
    Submissions: { filled: 'Your Submissions export', edit: 'No, correct the source system', more: '' },
    Expenditures: { filled: 'Your Expenditures export', edit: 'No, correct the source system', more: 'It holds the workbook\'s largest set of rows, so it takes longest to load.' },
    Projects: { filled: 'Your Projects export, or the Data Hub', edit: 'No', more: 'It connects spending to awards. Without a Projects export, the Data Hub builds one from Expenditures, Cost Share, Awards and the ID List.' },
    'ID List': { filled: 'Your ID List', edit: 'No, edit the file', more: 'Needed when your two systems number the same award differently and no other export has both numbers.' },
    'Org Map': { filled: 'Your Org Map or hierarchy', edit: 'Only if you don\'t load a file', more: 'Decides which college each department belongs to, for every year.' },
    'Org Map Additions': { filled: 'You', edit: '**Yes**', more: 'Added to the Org Map on every load. A department that is already in the Org Map is not changed.', columns: { 'Department Code': 'A code your exports use.', 'Department Name': 'Its name.', 'College Code': 'The college it belongs to.', 'College Name': 'The college\'s name.' } },
    'Fund List': { filled: 'Your Fund List', edit: 'No, edit the file', more: 'Used only to tell which projects are cost share.' },
    'Cost Share': { filled: 'Your Cost Share export', edit: 'No, correct the source system', more: 'Shown as its own figure and never added to Expenditures.' },
    Statuses: { filled: 'Your Statuses document', edit: 'No, edit the document', more: 'Together with Types, it decides what counts.' },
    Types: { filled: 'Your Statuses document', edit: 'No, edit the document', more: '' },
    Workflows: { filled: 'Your Statuses document', edit: 'No, edit the document', more: 'Used for service levels.' },
    'Status History': { filled: 'Your Status History export, or the Data Hub', edit: 'No', more: 'The source of every record\'s current status. Without an export, the Data Hub starts a history from the statuses in Awards and Submissions, and adds each change it sees.' },
    'Year-End Snapshots': { filled: 'Data Hub › Save year-end snapshot…', edit: 'No', more: 'Keeps a year\'s figures as they were reported, for the university and each college. The dashboard always shows live figures.',
      columns: { 'Fiscal Year': 'The year saved.', 'Saved on': 'When it was saved. The newest one for each year is used in Checks.', 'Measure ID': 'The measure saved.', Measure: 'Its name that day.', Level: 'University or College.', 'College Code': 'The college, as organized that day.', 'College Name': 'Its name that day.', Value: 'The figure.', 'Saved by': 'Who saved it.' } },
    'Data Quality': { filled: 'The Data Hub', edit: 'No', more: 'Lists the rows behind the checks, in sections: departments not in the Org Map; projects with spending but no award; active awards with no projects; types and statuses not in the Statuses document; records not in Status History; submissions not counted because of their status; and supplements whose program type differs from the original award.', free: true },
    'Award Summary': { filled: 'The Data Hub', edit: 'No', more: 'Portfolio Health and the Timeline page read it, and Expenditures takes its sponsor, PI and college from it.',
      columns: { 'Proposal Key': 'The award.', 'Latest Increment Row': 'The row of its newest increment on the Awards tab. The award\'s own number comes before a supplement\'s.', 'Award ID': 'The financial system\'s award number.', Title: 'From the latest increment.', Sponsor: 'From the latest increment.', PI: 'From the latest increment.', 'Funding Source': 'From the latest increment.', 'Program Type': 'From the latest increment.', 'Research Group': 'From the latest increment.', 'Department Code': 'From the latest increment.', 'College Code': 'From the latest increment.',
        'First Start': 'The earliest start date of any increment.', 'Latest End': 'The latest end date of any increment, no-cost extensions included.', 'Latest Award Date': 'The date of the newest increment.', Increments: 'How many increments count.', Budget: 'The total of every increment, whatever its type.', Spent: 'Spending on its projects, without cost share.', 'Cost Share Spent': 'Cost share on its projects.', Projects: 'How many projects it has, without cost share or canceled ones.', 'Closed Projects': 'How many of those are closed.',
        'Financial Status': 'Closed when every one of those projects is closed, Open when not, or No projects.', 'Ended FY': 'The fiscal year of the latest end date.', 'Pct Spent': 'Spent ÷ Budget. Blank when there is no budget.', 'Pct Time': 'Days since First Start ÷ days from First Start to Latest End, between 0% and 100%.', Active: 'Yes when Latest End is today or later.', 'Days Left': 'Days from today to Latest End, for active awards.', Pace: 'Ahead, On pace or Behind, for active awards. See section 3.', Unspent: 'Budget − Spent on a closed award, or 0 when it is under the minimum on Settings.', Overspent: 'Spent − Budget on a closed award, or 0 when it is under the minimum on Settings.' } },
    'Monthly Summary': { filled: 'The Data Hub', edit: 'No', more: 'Checks compares it with the data tabs, and the assistant compares its answers with it.',
      columns: { Dataset: 'Awards, Submissions, Expenditures or Cost Share.', 'Fiscal Year': 'The fiscal year.', 'Fiscal Month': '1 = the first month of the fiscal year.', Month: 'The month\'s name.', Rows: 'How many rows, counted or not.', Amount: 'Their total, before any counting rule.', Direct: 'Direct costs, without cost share.', Indirect: 'Indirect costs, without cost share.', 'Cost Share': 'Cost share.', Counted: 'How many rows count (awards and submissions).' } },
    'Status Tracking': { filled: 'The Data Hub', edit: 'No', more: 'An area is a dashboard status; steps that share one are shown together.',
      columns: { 'Record ID': 'The proposal or award.', Action: 'The action number, if Status History has it.', Type: 'What kind of action it is.', Workflow: 'The workflow it is in.', Status: 'Its status now.', 'Sub-status': 'Its sub-status now.', 'Status Date': 'When it entered that status.', Area: 'The dashboard status it is shown under.', Team: 'Who has it.', 'Hold reason': 'Who it is waiting on, when the clock is on hold.', 'Area Entered': 'When it entered the area.', 'Days in Status': 'Days in this step.', 'Days in Area': 'Days in the area, holds included.',
        'Team Days': 'Days in the area with the clock running.', 'Hold Days': 'Days in the area on hold.', 'Age Group': 'Its age group, by Days in Area.', 'Target days': 'The area\'s target.', 'Over Target': 'Yes when Team Days is more than the area\'s target.', 'Status target days': 'The step\'s own target.', 'Over Status Target': 'Yes when Days in Status is more than the step\'s target.', 'Workflow Entered': 'When timing of the workflow began.', 'Timed by': 'Whether its statuses were grouped by action number or by date.' } },
    'Finished Times': { filled: 'The Data Hub', edit: 'No', more: 'One row for each step that has ended and each workflow that has finished. A workflow whose start wasn\'t seen gets no total.',
      columns: { 'Record ID': 'The proposal or award.', Action: 'The action number, if Status History has it.', Type: 'What kind of action it was.', Workflow: 'The workflow.', Level: 'Step, or Whole workflow.', Status: 'The step\'s status, or the one that ended the workflow.', 'Sub-status': 'Its sub-status.', Team: 'Who had it.', Clock: 'Running or On hold.', 'Waiting on': 'Who it was waiting on.', Entered: 'When it began.', Left: 'When it ended. This sets the fiscal year.', Days: 'All days.', 'Team Days': 'Days with the clock running.', 'Hold Days': 'Days on hold.', 'How it left': 'What it moved to.', 'Timed by': 'Whether its statuses were grouped by action number or by date.', 'Fiscal Year': 'The fiscal year it ended.', 'Fiscal Month': 'The month of the fiscal year it ended.' } },
    Log: { filled: 'The Data Hub', edit: 'No', more: 'Loads, refreshes, updates, snapshots, settings saved in the Set up panel, and what changed in the Statuses document. Read it first when a load fails.', columns: { When: 'Date and time.', Action: 'What was done.', Detail: 'What happened.', Status: 'OK, REVIEW or FAIL.', Rows: 'How many rows, for a load.', Who: 'The account that ran it.' } }
  };
  // The header row each non-data tab has in the code.
  const HEADERS = { 'Data Dictionary': E.dictionary.HEADERS, Measures: E.measures.HEADERS, Charts: E.template.CHART_HEADERS, Checks: E.checks.HEADERS, 'Year-End Snapshots': E.snapshots.HEADERS, 'Award Summary': E.summaries.AWARD_HEADERS,
    'Monthly Summary': E.summaries.MONTHLY_HEADERS, 'Status Tracking': E.workflows.TRACK_HEADERS, 'Finished Times': E.workflows.FINISHED_HEADERS };

  function tabs() {
    let out = '';
    E.template.TABS.forEach(t => {
      const d = TABS[t.name], ds = E.model.DATASETS.filter(x => x.tab === t.name)[0];
      out += '### ' + t.name + '\n\n' + t.purpose + (d.more ? ' ' + d.more : '') + '\n\n';
      out += '- **Filled in by:** ' + d.filled + '\n- **Edit it?** ' + d.edit + '\n' + (ds ? '- **Rows:** ' + ds.grain.toLowerCase() + (ds.optional ? '\n- **Optional**' : '') + '\n' : '') + (t.hidden ? '- **Technical tab** (hidden)\n' : '') + '\n';
      if (ds && ds.id === 'costshare') { out += 'It has the same columns as Expenditures, without Is Cost Share.\n\n'; return; }
      const rows = ds ? E.model.fields(ds.id).map(f => [f.name + (f.required ? ' *(required)*' : ''), f.calc ? 'Calculated' : f.fill ? 'Filled in' : ds.from || ds.id === 'statuses' ? 'From your document' : ds.id === 'orgmap' || ds.id === 'funds' || ds.id === 'idlist' ? 'From your file' : 'From your export', f.description]) : null;
      if (rows) out += table(['Column', 'Where it comes from', 'What it holds'], rows) + '\n';
      else if (d.columns) out += table(['Column', 'What it holds'], Object.keys(d.columns).map(k => [k, d.columns[k]])) + '\n';
    });
    out += '### DASH_ tabs\n\nThe formulas behind each dashboard page: DASH_Overview, DASH_Submissions, DASH_Awards, DASH_Expenditures, DASH_Health, DASH_Timeline and DASH_Check.\n\n- **Filled in by:** The Data Hub\n- **Edit it?** No\n- **Technical tabs** (hidden)\n\n' +
      'The top rows hold the filters a viewer has chosen. Below them is one block of formulas for each chart. **Download** on a chart gives you the same formulas with the rows behind them, which is the easiest way to check a number. DASH_Check tests every measure for errors.\n\n';
    out += '### The AI copy (a separate file)\n\nA copy with values only, written after each load for the Data Hub Assistant. Share this file, not the workbook.\n\n' +
      table(['Tab', 'What it holds'], [['DATA', 'One table of awards, submissions and spending. Spending is added up by project, fund, department, month, cost category and cost share. Columns you add on the Data Dictionary come too.'], ['GUIDE', 'What each tab, column and measure means, the notes, the checks and the monthly totals.']]
        .concat(E.aicopy.otherTabs().map(function (o) { return [o.tab, o.d]; }), [['Datasets you add', 'Each on a tab of its own.']])) +
      '\nDATA starts at the first loaded fiscal year. Today\'s position (active awards, days left, pace, balances and service levels) is as of when the copy was made. A tab with nothing on it is left out. A field marked **No** under **Assistant sees** is left blank. If it is hidden on Awards, Submissions or Expenditures, it is blank on every tab.\n';
    return out;
  }

  const words = f => f.split(/\s*;\s*/).filter(Boolean).map(x => '`' + x + '`').join(' and ');
  function rule(m) {
    const where = m.filters ? ' where ' + words(m.filters) : '';
    if (m.agg === 'Ratio') return '`' + (/^=/.test(m.value) ? m.value.slice(1) : E.measures.NUMERATOR[m.id]) + '` ÷ `' + m.second + '`';
    return (m.agg === 'Count' ? 'Count of rows' : (m.agg === 'Sum' ? 'Total of ' : m.agg + ' of ') + m.value) + where + (m.agg === 'Sum' && m.second ? ', plus `' + m.second + '`' : '');
  }
  function measureRules() {
    const ms = E.measures.defaults(), by = {};
    Object.keys(ms).forEach(id => { (by[ms[id].dataset] = by[ms[id].dataset] || []).push(id); });
    return Object.keys(by).map(tab => '**From ' + tab + '**' + (['Award Summary'].includes(tab) ? ' (as of today, unless it says otherwise)' : '') + '\n\n' +
      table(['Measure', 'What it means', 'How it\'s worked out'], by[tab].map(id => [ms[id].name + ' (`' + id + '`)', ms[id].description, rule(ms[id])]))).join('\n');
  }

  function checks() {
    // Every tab present, so every automatic check is listed.
    const L = { has: () => true, range: (t, f) => t + '!' + f, col: () => 'A' };
    const config = E.dictionary.parse(E.dictionary.templateRows({}));
    const seen = {}, rows = [];
    E.checks.auto(L, {}, config, E.settings.parse([]), {}, {}, 'Checks says what to fix.').forEach(c => {
      const tab = E.model.DATASETS.map(d => d.tab).filter(t => c.name.indexOf(t + ': ') === 0)[0];
      const every = tab && /rows loaded|calculated columns|not in the Org Map/.test(c.name);
      const name = every ? 'Each data tab: ' + c.name.slice(tab.length + 2) : c.name;
      if (seen[name]) return;
      seen[name] = true;
      const fix = every ? c.fix.split(tab + ' export').join('export') : c.fix;
      rows.push([name, every && /rows loaded/.test(name) ? 'FAIL when empty (INFO for optional tabs)' : c.level, fix]);
    });
    return table(['Check', 'If it isn\'t right', 'What to do'], rows);
  }

  return { TABS, HEADERS, tabs, measureRules, checks, rule };
};
