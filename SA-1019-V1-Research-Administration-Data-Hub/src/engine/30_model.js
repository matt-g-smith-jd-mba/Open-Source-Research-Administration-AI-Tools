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
    { id: 'awards', tab: 'Awards', kind: 'transactions', grain: 'One row per award increment', date: 'Award Date', amount: 'Amount',
      description: 'Award increments from the proposal system (for example InfoEd). Counts are increments.' },
    { id: 'submissions', tab: 'Submissions', kind: 'transactions', grain: 'One row per proposal submission', date: 'Submission Date', amount: 'Amount',
      description: 'Proposal submissions from the proposal system.' },
    { id: 'expenditures', tab: 'Expenditures', kind: 'transactions', grain: 'One row per project × cost category × month', date: 'Period', amount: 'Amount',
      description: 'Spending on sponsored projects from the financial system (for example Oracle PPM).' },
    { id: 'projects', tab: 'Projects', kind: 'reference', grain: 'One row per financial-system project', key: 'Project Number',
      description: 'Projects and the award each belongs to. One award can have many projects.' },
    { id: 'orgmap', tab: 'Org Map', kind: 'reference', grain: 'One row per department', key: 'Department Code',
      description: 'Departments and the college each belongs to today.' },
    { id: 'funds', tab: 'Fund List', kind: 'reference', grain: 'One row per fund', key: 'Fund Code', optional: true,
      description: 'Optional. Fund descriptions, used to tell which projects are cost share when projects have no Cost Share column.' },
    { id: 'status', tab: 'Status', kind: 'snapshot', grain: 'One row per record: its current status and the date it was set', key: 'Record ID', optional: true,
      description: 'Optional. The proposal system\'s current-status report, loaded each morning for service levels.' }
  ];

  /** Helper to declare a field. */
  function f(name, type, opts) {
    var o = opts || {};
    return { name: name, type: type, required: !!o.req, calc: !!o.formula, formula: o.formula || '', description: o.d || '',
      key: o.key || '', joins: o.joins || '', assistant: o.ai === false ? 'No' : 'Yes', note: o.note || '' };
  }

  // Shared formula pieces ------------------------------------------------------------------
  var FY = function (dateField) {
    return '=IF([[' + dateField + ']]="","",YEAR([[' + dateField + ']])+IF(<<fyStartMonth>>=1,0,IF(MONTH([[' + dateField + ']])>=<<fyStartMonth>>,1,0)))';
  };
  var FM = function (dateField) {
    return '=IF([[' + dateField + ']]="","",MOD(MONTH([[' + dateField + ']])-<<fyStartMonth>>+12,12)+1)';
  };
  var KEY = function (idField) {
    return '=IF([[' + idField + ']]="","",IF(<<joinOnBase>>="Yes",LEFT([[' + idField + ']],MIN(FIND("-",[[' + idField + ']]&"-"),FIND(".",[[' + idField + ']]&"."))-1),[[' + idField + ']]&""))';
  };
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
      f('Status', 'text', { d: 'Current proposal status.' }),
      f('Sponsor', 'text', { req: true, d: 'Direct sponsor (who pays the institution).' }),
      f('Prime Sponsor', 'text', { d: 'Originating sponsor when the award is a flow-through.' }),
      f('Funding Source', 'text', { d: 'Federal, federal flow-through, state, private and so on.' }),
      f('Department', 'text', { req: true, d: 'Lead department as exported (code, name, or "code name").', joins: 'Org Map' }),
      f('PI', 'text', { d: 'Principal investigator on this increment. Can change over time; pages use the latest increment.' }),
      f('Program Type', 'text', { d: 'Research-Basic, Research-Applied, Research-Development, Instruction, Other Sponsored Activities and so on.' }),
      f('Instrument Type', 'text', { d: 'Grant, contract, cooperative agreement and so on.' }),
      f('Award Type', 'text', { d: 'The increment type: initial, continuation, supplement, no-cost extension and so on.' }),
      f('Award Date', 'date', { req: true, d: 'Date the increment was awarded. Sets the fiscal year.' }),
      f('Start Date', 'date', { d: 'Start of the increment\'s period of performance.' }),
      f('End Date', 'date', { d: 'End of the increment\'s period of performance.' }),
      f('Amount', 'number', { req: true, d: 'Total sponsor costs awarded in the increment (direct + indirect).' }),
      f('Proposal Key', 'text', { formula: KEY('Proposal ID'), d: 'Proposal ID used for matching (base number when "Join on base numbers" is Yes).' }),
      f('Fiscal Year', 'number', { formula: FY('Award Date'), d: 'Fiscal year of the award date, named by the year it ends.' }),
      f('Fiscal Month', 'number', { formula: FM('Award Date'), d: '1 = first month of the fiscal year.' }),
      f('Department Code', 'text', { formula: DEPT, d: 'Department code found in the Org Map. NOT FOUND is listed on Data Quality.' }),
      f('College Code', 'text', { formula: COLLEGE, d: 'College of the department today (from the Org Map).' }),
      f('Research Group', 'text', { formula: RESEARCH, d: 'Research (Basic + Applied + Development, as in the HERD Survey), or the program type.' }),
      f('Is NCE', 'text', { formula: '=IF(ISNUMBER(MATCH([[Award Type]],<<ncTypes>>,0)),"Yes","No")', d: 'Yes for no-cost extensions, which are left out of counts, medians and size brackets.' }),
      f('Is New', 'text', { formula: '=IF(ISNUMBER(MATCH([[Award Type]],<<newAwardTypes>>,0)),"Yes","No")', d: 'Yes for the first increment of a new award.' })
    ],
    submissions: [
      f('Proposal ID', 'text', { req: true, key: 'Submission', joins: 'Awards' }),
      f('Title', 'text', {}),
      f('Status', 'text', { d: 'Current proposal status.' }),
      f('Sponsor', 'text', { req: true }),
      f('Prime Sponsor', 'text', {}),
      f('Funding Source', 'text', {}),
      f('Department', 'text', { req: true, joins: 'Org Map' }),
      f('PI', 'text', {}),
      f('Program Type', 'text', {}),
      f('Instrument Type', 'text', {}),
      f('Submission Type', 'text', { d: 'New, resubmission, renewal, supplement and so on.' }),
      f('Submission Date', 'date', { req: true, d: 'Date the proposal was submitted. Sets the fiscal year.' }),
      f('Start Date', 'date', {}),
      f('End Date', 'date', {}),
      f('Amount', 'number', { req: true, d: 'Total sponsor costs requested.' }),
      f('Proposal Key', 'text', { formula: KEY('Proposal ID') }),
      f('Fiscal Year', 'number', { formula: FY('Submission Date') }),
      f('Fiscal Month', 'number', { formula: FM('Submission Date') }),
      f('Department Code', 'text', { formula: DEPT }),
      f('College Code', 'text', { formula: COLLEGE }),
      f('Research Group', 'text', { formula: RESEARCH }),
      f('Was Awarded', 'text', { formula: '=IF([[Proposal Key]]="","",IF(COUNTIF({{Awards|Proposal Key}},[[Proposal Key]])>0,"Yes","No"))',
        d: 'Yes when the same proposal later has an award. Used for the success rate.' }),
      f('Days to Award', 'number', { formula: '=IF([[Was Awarded]]<>"Yes","",IFERROR(MINIFS({{Awards|Award Date}},{{Awards|Proposal Key}},[[Proposal Key]])-[[Submission Date]],""))',
        d: 'Days from submission to the first award date of the same proposal.' })
    ],
    expenditures: [
      f('Project Number', 'text', { req: true, joins: 'Projects' }),
      f('Award ID', 'text', { d: 'Financial-system award number.', joins: 'Projects' }),
      f('Department', 'text', { d: 'Organization charged, as exported.', joins: 'Org Map' }),
      f('Fund Code', 'text', { joins: 'Fund List' }),
      f('Cost Category', 'text', { req: true, d: 'Expenditure category (salaries, supplies, F&A and so on).' }),
      f('Period', 'date', { req: true, d: 'Accounting month. Sets the fiscal year.' }),
      f('Amount', 'number', { req: true, d: 'Amount spent (credits are negative).' }),
      f('Project Key', 'text', { formula: KEY('Project Number') }),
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
      f('Project Number', 'text', { req: true, key: 'Project' }),
      f('Award ID', 'text', { req: true, d: 'Financial-system award number. One award can have many projects.' }),
      f('Proposal ID', 'text', { d: 'Proposal ID of the award in the proposal system. Needed to link spending to awards unless Awards carries Award ID.' }),
      f('Title', 'text', {}),
      f('Project Status', 'text', { req: true, d: 'Open, Closed (after the final invoice), Canceled and so on.' }),
      f('Department', 'text', {}),
      f('Fund Code', 'text', { joins: 'Fund List' }),
      f('Cost Share', 'text', { d: 'Optional Yes/No column. When it is not mapped, the Fund List decides.' }),
      f('PI', 'text', {}),
      f('Start Date', 'date', {}),
      f('End Date', 'date', {}),
      f('Close Date', 'date', {}),
      f('Project Key', 'text', { formula: KEY('Project Number') }),
      f('Proposal Key', 'text', { formula: '=IF([[Proposal ID]]<>"",' + KEY('Proposal ID').slice(1) + ',IFERROR(INDEX({{Awards|Proposal Key}},MATCH([[Award ID]],{{Awards|Award ID}},0)),' + NF + '))',
        d: 'The award this project belongs to.' }),
      f('Is Cost Share', 'text', { formula: '=IF([[Cost Share]]<>"",IF(OR([[Cost Share]]="Yes",[[Cost Share]]="Y",[[Cost Share]]=TRUE),"Yes","No"),' +
        'IF([[Fund Code]]="","No",IFERROR(INDEX({{Fund List|Is Cost Share}},MATCH([[Fund Code]]&"",{{Fund List|Fund Code}},0)),"No")))' }),
      f('Is Closed', 'text', { formula: '=IF(ISNUMBER(MATCH([[Project Status]],<<closedProjectStatuses>>,0)),"Yes",IF(ISNUMBER(MATCH([[Project Status]],<<cancelledProjectStatuses>>,0)),"Canceled","No"))' })
    ],
    orgmap: [
      f('Department Code', 'text', { req: true, key: 'Department' }),
      f('Department Name', 'text', { req: true }),
      f('College Code', 'text', { req: true }),
      f('College Name', 'text', { req: true })
    ],
    funds: [
      f('Fund Code', 'text', { req: true, key: 'Fund' }),
      f('Fund Description', 'text', { req: true }),
      f('Is Cost Share', 'text', { formula: '=IF(ISNUMBER(SEARCH(<<costShareText>>,[[Fund Description]])),"Yes","No")' })
    ],
    status: [
      f('Record ID', 'text', { req: true, key: 'Record', d: 'The proposal or award record number (same as Proposal ID).' }),
      f('Workflow', 'text', { d: 'Optional. Which workflow the record is in, if exported. Otherwise the Workflows table decides from the status.' }),
      f('Status', 'text', { req: true, d: 'Current status, exactly as exported.' }),
      f('Status Date', 'date', { req: true, d: 'Date the current status was set.' })
    ]
  };

  function dataset(id) {
    for (var i = 0; i < DATASETS.length; i++) if (DATASETS[i].id === id || DATASETS[i].tab === id) return DATASETS[i];
    return null;
  }

  function fields(id) { return FIELDS[dataset(id).id]; }
  function sourceFields(id) { return fields(id).filter(function (x) { return !x.calc; }); }
  function calcFields(id) { return fields(id).filter(function (x) { return x.calc; }); }

  return { DATASETS: DATASETS, FIELDS: FIELDS, dataset: dataset, fields: fields, sourceFields: sourceFields, calcFields: calcFields };
})();
