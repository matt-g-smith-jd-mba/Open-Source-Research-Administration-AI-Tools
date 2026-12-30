/**
 * The standard data model.
 *
 * Every export is loaded into a tab with the STANDARD column names below, whatever the source system
 * calls them. The Data Dictionary tab records, for each standard field, "your column name" (filled by a
 * preset or typed by the institution). Calculated fields are spreadsheet formulas written from templates:
 *   [[Field]]            the same row's value of Field on this tab
 *   {{Tab|Field}}        the whole column of Field on another tab (or this one)
 *   <<setting>>          a Settings value, through its named range CFG_<setting>
 * Formula templates live on the Data Dictionary too, so an institution can change a rule without code.
 */
Engine.model = (function () {
  var NF = '"NOT FOUND"';

  /** kind: transactions | reference | snapshot. */
  var DATASETS = [
    { id: 'idlist', tab: 'ID List', kind: 'reference', grain: 'One row per proposal and award number', key: 'Award ID', optional: true,
      description: 'Optional. Which proposal each financial-system award number belongs to, when neither system\'s export says so.' },
    { id: 'awards', tab: 'Awards', kind: 'transactions', grain: 'One row per award increment', date: 'Award Date', amount: 'Amount',
      description: 'Award increments from the proposal system (for example InfoEd). Counts are increments.' },
    { id: 'submissions', tab: 'Submissions', kind: 'transactions', grain: 'One row per proposal submission', date: 'Submission Date', amount: 'Amount',
      description: 'Proposal submissions from the proposal system.' },
    { id: 'expenditures', tab: 'Expenditures', kind: 'transactions', grain: 'One row per project × cost category × month', date: 'Period', amount: 'Amount',
      description: 'Spending on sponsored projects from the financial system (for example Oracle PPM).' },
    { id: 'projects', tab: 'Projects', kind: 'reference', grain: 'One row per financial-system project', key: 'Project Number', derivable: true,
      description: 'Projects and the award each belongs to. One award can have many projects. With no Projects export, it is built from Expenditures, the ID List and each award\'s status.' },
    { id: 'orgmap', tab: 'Org Map', kind: 'reference', grain: 'One row per department', key: 'Department Code',
      description: 'Departments and the college each belongs to today.' },
    { id: 'funds', tab: 'Fund List', kind: 'reference', grain: 'One row per fund', key: 'Fund Code', optional: true,
      description: 'Optional. Fund descriptions, used to tell which projects are cost share when projects have no Cost Share column.' },
    { id: 'statuses', tab: 'Statuses', kind: 'reference', grain: 'One row per status or sub-status', key: 'System status', fileTab: 'Statuses',
      description: 'From your Statuses document: what each status means, whether it counts, whether the award is open and whether the proposal was won.' },
    { id: 'types', tab: 'Types', kind: 'reference', grain: 'One row per submission or award type', key: 'System type', from: 'statuses', fileTab: 'Types',
      description: 'From your Statuses document: which submission and award types count.' },
    { id: 'wfsteps', tab: 'Workflows', kind: 'reference', grain: 'One row per workflow step', key: 'System status', from: 'statuses', fileTab: 'Workflows', optional: true,
      description: 'From your Statuses document: the steps of each workflow, who has the record, and the target days.' },
    { id: 'history', tab: 'Status History', kind: 'history', grain: 'One row per status a record has had', key: 'Proposal ID', optional: true, derivable: true,
      description: 'Every status each proposal or award has had, with dates. The only source of a record\'s status. With no export, the Data Hub starts its own from the statuses in Awards and Submissions.' },
    { id: 'costshare', tab: 'Cost Share', kind: 'transactions', grain: 'One row per project × cost category × month', date: 'Period', amount: 'Amount', optional: true,
      description: 'Optional. Institutional cost share spending, in its own file. Never added to sponsored spending.' }
  ];

  /** Helper to declare a field. */
  function f(name, type, opts) {
    var o = opts || {};
    return { name: name, type: type, required: !!o.req, calc: !!o.formula, formula: o.formula || '', description: o.d || '',
      fill: !!o.fill, key: o.key || '', joins: o.joins || '', assistant: o.ai === false ? 'No' : 'Yes', note: o.note || '' };
  }

  // Shared formula pieces ------------------------------------------------------------------
  var FY = function (dateField) {
    return '=IF([[' + dateField + ']]="","",YEAR([[' + dateField + ']])+IF(<<fyStartMonth>>=1,0,IF(MONTH([[' + dateField + ']])>=<<fyStartMonth>>,1,0)))';
  };
  var FM = function (dateField) {
    return '=IF([[' + dateField + ']]="","",MOD(MONTH([[' + dateField + ']])-<<fyStartMonth>>+12,12)+1)';
  };
  // The same rule as Engine.util.baseId: the first characters, or the text before the separator that ends the base number.
  var BASE = function (idField) {
    var id = '[[' + idField + ']]';
    return 'IF(<<idLength>>>0,LEFT(' + id + ',<<idLength>>),IF(<<idParts>>=0,' + id + '&"",LEFT(' + id + ',FIND("|",SUBSTITUTE(SUBSTITUTE(' + id + ',".","-")&"---","-","|",<<idParts>>))-1)))';
  };
  var KEY = function (idField) { return '=[[' + idField + ']]&""'; };
  // A proposal with its own line on the ID List (such as 4015732.M beside 4015732) keeps its full ID.
  var PKEY = function (idField) {
    return '=IF([[' + idField + ']]="","",IF(ISNUMBER(MATCH([[' + idField + ']]&"",{{ID List|Proposal ID}},0)),[[' + idField + ']]&"",' + BASE(idField) + '))';
  };
  // A column of the Statuses or Types row that applies to this record (its rule is filled in when the data is loaded).
  var RULE = function (tab, ruleField, column) { return 'INDEX({{' + tab + '|' + column + '}},MATCH([[' + ruleField + ']],{{' + tab + '|Rule}},0))'; };
  var FILL = function (name, d) { return f(name, 'text', { fill: true, d: d }); };
  // Department code: the exported value itself, or its first word, or the code whose name matches.
  var DEPT = '=IF([[Department]]="","",IF(ISNUMBER(MATCH([[Department]]&"",{{Org Map|Department Code}},0)),[[Department]]&"",' +
    'IF(ISNUMBER(MATCH(LEFT([[Department]],FIND(" ",[[Department]]&" ")-1),{{Org Map|Department Code}},0)),LEFT([[Department]],FIND(" ",[[Department]]&" ")-1),' +
    'IFERROR(INDEX({{Org Map|Department Code}},MATCH([[Department]],{{Org Map|Department Name}},0)),' + NF + '))))';
  var COLLEGE = '=IF([[Department Code]]="","",IFERROR(INDEX({{Org Map|College Code}},MATCH([[Department Code]],{{Org Map|Department Code}},0)),' + NF + '))';
  var RESEARCH = '=IF([[Program Type]]="","Unspecified",IF(ISNUMBER(MATCH([[Program Type]],<<researchProgramTypes>>,0)),"Research",[[Program Type]]))';

  var FIELDS = {
    awards: [
      f('Proposal ID', 'text', { req: true, key: 'Award', joins: 'Submissions, Projects, Status', d: 'The proposal or award record number. One award has one Proposal ID and many increments.' }),
      f('Award ID', 'text', { d: 'The financial system\'s award number, if the proposal system stores it. Otherwise it comes from Projects.', joins: 'Projects, Expenditures' }),
      f('Increment Number', 'number', { d: 'The increment\'s sequence number, if exported.' }),
      f('Title', 'text', { d: 'Project title.' }),
      f('Status', 'text', { d: 'Current status. From Status History; the export\'s own column is used only until there is one.' }),
      f('Sponsor', 'text', { req: true, d: 'Direct sponsor (who pays the institution).' }),
      f('Prime Sponsor', 'text', { d: 'Originating sponsor when the award is a flow-through.' }),
      f('Funding Source', 'text', { d: 'Federal, federal flow-through, state, private and so on.' }),
      f('Department', 'text', { req: true, d: 'Lead department as exported (code, name, or "code name").', joins: 'Org Map' }),
      f('PI', 'text', { d: 'Principal investigator on this increment. Can change over time; pages use the latest increment.' }),
      f('Co-PIs', 'text', { d: 'Optional. Co-principal investigators, separated by semicolons or line breaks. Not used on the dashboard; the assistant uses it to connect people to projects.' }),
      f('Program Type', 'text', { d: 'Research-Basic, Research-Applied, Research-Development, Instruction, Other Sponsored Activities and so on.' }),
      f('Instrument Type', 'text', { d: 'Grant, contract, cooperative agreement and so on.' }),
      f('Award Type', 'text', { d: 'The increment type: initial, continuation, supplement, no-cost extension and so on.' }),
      f('Award Date', 'date', { req: true, d: 'Date the increment was awarded. Sets the fiscal year.' }),
      f('Start Date', 'date', { d: 'Start of the increment\'s period of performance.' }),
      f('End Date', 'date', { d: 'End of the increment\'s period of performance.' }),
      f('Amount', 'number', { req: true, d: 'Total sponsor costs awarded in the increment (direct + indirect).' }),
      f('Status Date', 'date', { d: 'Date the current status was set. From Status History.' }),
      f('Sub-status', 'text', { d: 'Current sub-status. From Status History.' }),
      FILL('Status Rule', 'The Statuses row that applies to the current status.'),
      FILL('Type Rule', 'The Types row in effect on the award date.'),
      f('Proposal Key', 'text', { formula: PKEY('Proposal ID'), d: 'The number used to match records: the base number of the Proposal ID (see "Parts in a base number" on Settings), or the full ID when it has its own line on the ID List.' }),
      f('Fiscal Year', 'number', { formula: FY('Award Date'), d: 'Fiscal year of the award date, named by the year it ends.' }),
      f('Fiscal Month', 'number', { formula: FM('Award Date'), d: '1 = first month of the fiscal year.' }),
      f('Department Code', 'text', { formula: DEPT, d: 'Department code found in the Org Map. NOT FOUND is listed on Data Quality.' }),
      f('College Code', 'text', { formula: COLLEGE, d: 'College of the department today (from the Org Map).' }),
      f('Research Group', 'text', { formula: RESEARCH, d: 'Research (Basic + Applied + Development, as in the HERD Survey), or the program type.' }),
      f('Type Category', 'text', { formula: '=IF([[Type Rule]]="","Not defined",' + RULE('Types', 'Type Rule', 'Category') + ')', d: 'What the award type is, from the Types tab.' }),
      f('Is NCE', 'text', { formula: '=IF([[Type Category]]="No-cost extension","Yes","No")', d: 'Yes for no-cost extensions.' }),
      f('Is Counted', 'text', { formula: '=IF([[Type Rule]]="","Not defined",' + RULE('Types', 'Type Rule', 'Counts') + ')', d: 'From the Types tab. "Not defined" = the type is missing there, so the row is not counted.' }),
      f('Include Dollars', 'text', { formula: '=IF([[Type Rule]]="","Not defined",' + RULE('Types', 'Type Rule', 'Include dollars') + ')', d: 'From the Types tab: whether the amount is part of award dollars.' }),
      f('Is New', 'text', { formula: '=IF(AND([[Is Counted]]="Yes",[[Type Category]]="Original"),"Yes","No")', d: 'Yes for the first increment of a new award.' })
    ],
    submissions: [
      f('Proposal ID', 'text', { req: true, key: 'Submission', joins: 'Awards' }),
      f('Title', 'text', {}),
      f('Status', 'text', { d: 'Current status. From Status History; the export\'s own column is used only until there is one.' }),
      f('Sponsor', 'text', { req: true }),
      f('Prime Sponsor', 'text', {}),
      f('Funding Source', 'text', {}),
      f('Department', 'text', { req: true, joins: 'Org Map' }),
      f('PI', 'text', {}),
      f('Co-PIs', 'text', { d: 'Optional. Co-principal investigators, separated by semicolons or line breaks. Used by the assistant only.' }),
      f('Program Type', 'text', {}),
      f('Instrument Type', 'text', {}),
      f('Submission Type', 'text', { d: 'New, resubmission, renewal, supplement and so on.' }),
      f('Submission Date', 'date', { req: true, d: 'Date the proposal was submitted. Sets the fiscal year.' }),
      f('Start Date', 'date', {}),
      f('End Date', 'date', {}),
      f('Amount', 'number', { req: true, d: 'Total sponsor costs requested.' }),
      f('Status Date', 'date', { d: 'Date the current status was set. From Status History.' }),
      f('Action Number', 'text', { d: 'Optional. The increment or action number, which ties a submission to its own statuses.' }),
      f('Sub-status', 'text', { d: 'Current sub-status. From Status History.' }),
      FILL('Status Rule', 'The Statuses row for this submission\'s own latest status, as in effect on the submission date.'),
      FILL('Outcome Rule', 'The Statuses row that decided this submission (won, not won or left out). Blank = undecided.'),
      FILL('Type Rule', 'The Types row in effect on the submission date.'),
      FILL('Status Matched By', 'How this submission was tied to its statuses: Action number, Date, or Latest status of the record.'),
      f('Proposal Key', 'text', { formula: PKEY('Proposal ID') }),
      f('Fiscal Year', 'number', { formula: FY('Submission Date') }),
      f('Fiscal Month', 'number', { formula: FM('Submission Date') }),
      f('Department Code', 'text', { formula: DEPT }),
      f('College Code', 'text', { formula: COLLEGE }),
      f('Research Group', 'text', { formula: RESEARCH }),
      f('Is Counted', 'text', { formula: '=IF(OR([[Type Rule]]="",[[Status Rule]]=""),"Not defined",IF(' + RULE('Statuses', 'Status Rule', 'Counts as submitted') + '<>"Yes","No",' + RULE('Types', 'Type Rule', 'Counts') + '))',
        d: 'Yes when both its status and its type count. "Separately" = a pre-proposal. "Not defined" = its status or type is missing from the Statuses document.' }),
      f('Include Dollars', 'text', { formula: '=IF(OR([[Is Counted]]="Yes",[[Is Counted]]="Separately"),' + RULE('Types', 'Type Rule', 'Include dollars') + ',[[Is Counted]])', d: 'From the Types tab: whether the amount is part of the dollars requested.' }),
      f('Is Original', 'text', { formula: '=IF([[Is Counted]]<>"Yes","No",IF(' + RULE('Types', 'Type Rule', 'Include in days to award') + '="Yes","Yes","No"))',
        d: 'Yes for counted submissions whose type is part of the median days to award (supplements usually are not).' }),
      f('Outcome', 'text', { formula: '=IF([[Is Counted]]="Not defined","Not defined",IF([[Outcome Rule]]="","Undecided",' + RULE('Statuses', 'Outcome Rule', 'Outcome') + '))',
        d: 'Won, Not won, Leave out or Undecided, from the last status that decided this submission.' }),
      f('Decided', 'text', { formula: '=IF(OR([[Outcome]]="Won",[[Outcome]]="Not won"),"Yes","No")', d: 'Yes once the submission is won or not won. The success rate uses only these.' }),
      f('Was Awarded', 'text', { formula: '=IF([[Proposal Key]]="","",IF(COUNTIF({{Awards|Proposal Key}},[[Proposal Key]])>0,"Yes","No"))',
        d: 'Yes when the same proposal has an award in Awards. Used for the days to award.' }),
      f('Days to Award', 'number', { formula: '=IF([[Was Awarded]]<>"Yes","",IFERROR(MINIFS({{Awards|Award Date}},{{Awards|Proposal Key}},[[Proposal Key]])-[[Submission Date]],""))',
        d: 'Days from submission to the first award date of the same proposal.' })
    ],
    expenditures: [
      f('Project Number', 'text', { req: true, joins: 'Projects', d: 'The financial system\'s project number.' }),
      f('Award ID', 'text', { d: 'Financial-system award number.', joins: 'Projects' }),
      f('Department', 'text', { d: 'Organization charged, as exported.', joins: 'Org Map' }),
      f('Fund Code', 'text', { joins: 'Fund List', d: 'The fund charged.' }),
      f('Cost Category', 'text', { req: true, d: 'Expenditure category (salaries, supplies, F&A and so on).' }),
      f('Period', 'date', { req: true, d: 'Accounting month. Sets the fiscal year.' }),
      f('Amount', 'number', { req: true, d: 'Amount spent (credits are negative).' }),
      f('Project Key', 'text', { formula: KEY('Project Number'), d: 'The project number as text, used for matching.' }),
      f('Proposal Key', 'text', { formula: '=IFERROR(INDEX({{Projects|Proposal Key}},MATCH([[Project Key]],{{Projects|Project Key}},0)),' + NF + ')',
        d: 'The award (proposal) this spending belongs to, through Projects.' }),
      f('Fiscal Year', 'number', { formula: FY('Period') }),
      f('Fiscal Month', 'number', { formula: FM('Period') }),
      f('Department Code', 'text', { formula: DEPT }),
      f('College Code', 'text', { formula: '=IFERROR(INDEX({{Award Summary|College Code}},MATCH([[Proposal Key]],{{Award Summary|Proposal Key}},0)),' +
        'IF([[Department Code]]="","",IFERROR(INDEX({{Org Map|College Code}},MATCH([[Department Code]],{{Org Map|Department Code}},0)),' + NF + ')))',
        d: 'College of the award\'s lead department (latest increment); the charged organization when the award is not found.' }),
      f('Sponsor', 'text', { formula: '=IFERROR(INDEX({{Award Summary|Sponsor}},MATCH([[Proposal Key]],{{Award Summary|Proposal Key}},0)),"")', d: 'From the award\'s latest increment.' }),
      f('PI', 'text', { formula: '=IFERROR(INDEX({{Award Summary|PI}},MATCH([[Proposal Key]],{{Award Summary|Proposal Key}},0)),"")', d: 'From the award\'s latest increment.' }),
      f('Funding Source', 'text', { formula: '=IFERROR(INDEX({{Award Summary|Funding Source}},MATCH([[Proposal Key]],{{Award Summary|Proposal Key}},0)),"")', d: 'From the award\'s latest increment.' }),
      f('Research Group', 'text', { formula: '=IFERROR(INDEX({{Award Summary|Research Group}},MATCH([[Proposal Key]],{{Award Summary|Proposal Key}},0)),"Unspecified")', d: 'From the award\'s latest increment.' }),
      f('Cost Group', 'text', { formula: '=IF(ISNUMBER(MATCH([[Cost Category]],<<faCategories>>,0)),"Indirect","Direct")', d: 'Indirect = the F&A categories; Direct = every other category.' }),
      f('Is Cost Share', 'text', { formula: '=IFERROR(INDEX({{Projects|Is Cost Share}},MATCH([[Project Key]],{{Projects|Project Key}},0)),' + NF + ')',
        d: 'Cost share spending is left out of the expenditure pages and shown separately.' })
    ],
    projects: [
      f('Project Number', 'text', { req: true, key: 'Project', d: 'The financial system\'s project number.' }),
      f('Award ID', 'text', { req: true, d: 'Financial-system award number. One award can have many projects.' }),
      f('Proposal ID', 'text', { d: 'Proposal ID of the award in the proposal system. Needed to link spending to awards unless Awards carries Award ID.' }),
      f('Title', 'text', {}),
      f('Project Status', 'text', { req: true, d: 'Open, Closed (after the final invoice), Canceled and so on.' }),
      f('Department', 'text', {}),
      f('Fund Code', 'text', { joins: 'Fund List', d: 'The fund charged.' }),
      f('Cost Share', 'text', { d: 'Optional Yes/No column. When it is not mapped, the Fund List decides.' }),
      f('PI', 'text', {}),
      f('Start Date', 'date', {}),
      f('End Date', 'date', {}),
      f('Close Date', 'date', { d: 'Date the project was closed in the financial system.' }),
      f('Project Key', 'text', { formula: KEY('Project Number'), d: 'The project number as text, used for matching.' }),
      f('Proposal Key', 'text', { formula: '=IF([[Proposal ID]]<>"",' + PKEY('Proposal ID').slice(1) + ',IFERROR(INDEX({{Awards|Proposal Key}},MATCH([[Award ID]],{{Awards|Award ID}},0)),' + NF + '))',
        d: 'The award this project belongs to.' }),
      f('Is Cost Share', 'text', { formula: '=IF([[Cost Share]]<>"",IF(OR([[Cost Share]]="Yes",[[Cost Share]]="Y",[[Cost Share]]=TRUE),"Yes","No"),' +
        'IF([[Fund Code]]="","No",IFERROR(INDEX({{Fund List|Is Cost Share}},MATCH([[Fund Code]]&"",{{Fund List|Fund Code}},0)),"No")))' }),
      f('Is Closed', 'text', { formula: '=IF(ISNUMBER(MATCH([[Project Status]],<<closedProjectStatuses>>,0)),"Yes",IF(ISNUMBER(MATCH([[Project Status]],<<cancelledProjectStatuses>>,0)),"Canceled","No"))', d: 'Yes, No or Canceled, from the project statuses listed on Settings.' })
    ],
    idlist: [
      f('Proposal ID', 'text', { req: true, joins: 'Awards, Submissions' }),
      f('Award ID', 'text', { req: true, key: 'Award', joins: 'Expenditures' })
    ],
    statuses: [
      f('System status', 'text', { req: true, key: 'Status', d: 'Exactly as your system exports it.' }),
      f('System sub-status', 'text', { d: 'Blank on the row for the status itself.' }),
      f('Dashboard status', 'text', { d: 'The name the dashboard shows. Blank = the system status.' }),
      f('Dashboard sub-status', 'text', { d: 'The name the dashboard shows for the sub-status. Blank = the system sub-status.' }),
      f('Meaning', 'text', { d: 'What the status means, for the people who read the document.' }),
      f('Stage', 'text', { d: 'Where the status falls in the life of a record. For readers; not used in counting.' }),
      f('Counts as submitted', 'text', { req: true, d: 'Yes or No.' }),
      f('Award state', 'text', { req: true, d: 'None, Pending, Open or Closed.' }),
      f('Outcome', 'text', { req: true, d: 'Undecided, Won, Not won or Leave out.' }),
      f('In use', 'text', { d: 'Whether the status is still used in your system. For readers; not used in counting.' }),
      f('Effective from', 'date', { d: 'Blank = always. Records dated before this keep the earlier row.' }),
      f('Effective to', 'date', { d: 'Blank = still in effect.' }),
      f('Notes', 'text', { d: 'Anything worth remembering.' }),
      FILL('Rule', 'The name records use to point at this row.')
    ],
    types: [
      f('Record', 'text', { req: true, d: 'Submission or Award.' }),
      f('System type', 'text', { req: true, key: 'Type', d: 'Exactly as exported. "(blank)" = no type.' }),
      f('Category', 'text', { req: true, d: 'What kind of type it is: Original, Resubmission, Renewal, Supplement, Continuation, Pre-proposal, No-cost extension, Correction or Other.' }),
      f('Counts', 'text', { req: true, d: 'Yes, No or Separately (pre-proposals).' }),
      f('Include dollars', 'text', { req: true, d: 'Yes = the amount is part of the dollar totals.' }),
      f('Include in days to award', 'text', { d: 'Yes = the type is part of the median days to award.' }),
      f('Effective from', 'date', { d: 'Blank = always. The first day the row applies.' }),
      f('Effective to', 'date', { d: 'Blank = still in effect. The last day the row applies.' }),
      f('Notes', 'text', { d: 'Anything worth remembering.' }),
      FILL('Rule', 'The name records use to point at this row.')
    ],
    wfsteps: [
      f('Workflow', 'text', { req: true, d: 'The name of the workflow, for example Award setup.' }),
      f('Step', 'text', { d: 'The step\'s number or name.' }),
      f('System status', 'text', { req: true, d: 'The status that puts a record in this step.' }),
      f('System sub-status', 'text', { d: 'The sub-status, when the step has its own.' }),
      f('Team', 'text', { d: 'The team that has the record at this step.' }),
      f('Clock', 'text', { req: true, d: 'Running, On hold or Stopped.' }),
      f('Waiting on', 'text', { d: 'Who the record is waiting on while the clock is on hold.' }),
      f('Target days', 'number', { d: 'How many days the step should take. Blank = timed with no target.' }),
      f('Next steps', 'text', { d: 'The steps that can follow. For readers.' }),
      f('Ends the workflow', 'text', { req: true, d: 'Yes = the workflow is finished when a record reaches this status.' }),
      f('Effective from', 'date', { d: 'Blank = always. The first day the row applies.' }),
      f('Effective to', 'date', { d: 'Blank = still in effect. The last day the row applies.' }),
      f('Notes', 'text', { d: 'Anything worth remembering.' })
    ],
    history: [
      f('Proposal ID', 'text', { req: true, key: 'Record', joins: 'Awards, Submissions' }),
      f('Action Number', 'text', { d: 'The increment or action the status belongs to. Blank = matched by date.' }),
      f('Action Type', 'text', { d: 'Supplement, continuation, no-cost extension and so on.' }),
      f('Status', 'text', { req: true }),
      f('Sub-status', 'text', {}),
      f('Status Date', 'datetime', { req: true, d: 'When the record entered the status, with the time if there is one.' }),
      f('Sequence', 'number', { d: 'Order of the statuses, for ones set at the same time.' }),
      FILL('Source', 'Blank = from the export. Otherwise when the Data Hub first saw the status.')
    ],
    orgmap: [
      f('Department Code', 'text', { req: true, key: 'Department' }),
      f('Department Name', 'text', { req: true, d: 'The department\'s name.' }),
      f('College Code', 'text', { req: true, d: 'The college or division the department belongs to today.' }),
      f('College Name', 'text', { req: true, d: 'The college or division\'s name.' })
    ],
    funds: [
      f('Fund Code', 'text', { req: true, key: 'Fund', d: 'The fund\'s code, as in Projects or Expenditures.' }),
      f('Fund Description', 'text', { req: true, d: 'The fund\'s name. It is cost share when it contains the "Cost share fund text" on Settings.' }),
      f('Is Cost Share', 'text', { formula: '=IF(ISNUMBER(SEARCH(<<costShareText>>,[[Fund Description]])),"Yes","No")' })
    ]
  };

  // A column described on one tab keeps that description on the others.
  var SAID = {};
  Object.keys(FIELDS).forEach(function (id) { FIELDS[id].forEach(function (x) { if (x.description && !SAID[x.name]) SAID[x.name] = x.description; }); });
  var OWN = { 'submissions|Start Date': 'Start of the period requested.', 'submissions|End Date': 'End of the period requested.', 'submissions|PI': 'Principal investigator on the proposal. It keeps the name on the proposal record.',
    'submissions|Fiscal Year': 'Fiscal year of the submission date, named by the year it ends.', 'expenditures|Fiscal Year': 'Fiscal year of the accounting month, named by the year it ends.', 'submissions|Sponsor': 'Direct sponsor the proposal went to.',
    'projects|Department': 'Department that owns the project, as exported.', 'projects|PI': 'Principal investigator on the project.', 'projects|Start Date': 'Start of the project.', 'projects|End Date': 'End of the project.', 'projects|Is Cost Share': 'Yes for cost share projects, from the Cost Share column or else the Fund List.',
    'submissions|Proposal ID': 'The proposal record number.', 'idlist|Proposal ID': 'The proposal system\'s number.', 'idlist|Award ID': 'The financial system\'s award number for the same award.', 'history|Proposal ID': 'The same ID as in Awards and Submissions.',
    'history|Status': 'The status the record entered.', 'history|Sub-status': 'The sub-status, if there is one.', 'orgmap|Department Code': 'The department\'s code.', 'funds|Is Cost Share': 'Yes when the description contains the "Cost share fund text" on Settings.' };
  Object.keys(FIELDS).forEach(function (id) { FIELDS[id].forEach(function (x) { if (!x.description) x.description = OWN[id + '|' + x.name] || SAID[x.name] || ''; }); });

  // Cost Share has the same columns as Expenditures; every row is cost share.
  FIELDS.costshare = FIELDS.expenditures.filter(function (x) { return x.name !== 'Is Cost Share'; });

  function dataset(id) {
    for (var i = 0; i < DATASETS.length; i++) if (DATASETS[i].id === id || DATASETS[i].tab === id) return DATASETS[i];
    return null;
  }

  function fields(id) { return FIELDS[dataset(id).id]; }
  function sourceFields(id) { return fields(id).filter(function (x) { return !x.calc; }); }
  function calcFields(id) { return fields(id).filter(function (x) { return x.calc; }); }

  return { BASE: BASE, DATASETS: DATASETS, FIELDS: FIELDS, dataset: dataset, fields: fields, sourceFields: sourceFields, calcFields: calcFields };
})();
