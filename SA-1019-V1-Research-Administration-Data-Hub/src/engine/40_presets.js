/**
 * Mapping presets: which export column fills each standard field, for known systems.
 * A preset lists, for each standard field, one or more column names to look for (first match wins).
 * Adding a system is adding an entry here, or typing the column names on the Data Dictionary tab:
 * no other code changes.
 *
 * Special column rules:
 *   { after: 'Column name' }  the column immediately to the right of that column (for reports that
 *                             leave a header blank, as InfoEd's status report does for the status date).
 */
Engine.presets = (function () {
  var U = Engine.util;

  var PRESETS = [
    {
      id: 'infoed-awards', dataset: 'awards', system: 'InfoEd', label: 'InfoEd award increments',
      note: 'An InfoEd report with one row per awarded increment.',
      map: {
        'Proposal ID': ['Institution Number', 'Proposal Number', 'Proposal ID'],
        'Award ID': ['Oracle Award Number', 'Award Number'],
        'Increment Number': ['Awarded Increment Award Counter(DataBase)', 'Awarded Increment Award Counter', 'Increment Number'],
        'Title': ['Project Title', 'Title'],
        'Status': ['Current Proposal Status', 'Proposal Status'],
        'Sponsor': ['Sponsor/Scheme Name', 'Sponsor Name', 'Sponsor'],
        'Prime Sponsor': ['Originating Sponsor/Scheme Name', 'Originating Sponsor', 'Prime Sponsor'],
        'Funding Source': ['Funding Source', 'Sponsor Type'],
        'Department': ['Associated Department - Proposal Primary', 'Department', 'Lead Department'],
        'PI': ['Contact PI Full Name (PT Awarded)', 'PI Full Name', 'PI Name', 'Principal Investigator'],
        'Co-PIs': ['Co-Principal Investigators', 'Co-Principal Investigator', 'Co-PIs', 'Co-PI', 'Co-PI Full Name', 'Co-Investigators', 'Co-Investigator'],
        'Program Type': ['Program Type'],
        'Instrument Type': ['Instrument Type', 'Contract Type'],
        'Award Type': ['Award Increment Award Type', 'Award Type'],
        'Award Date': ['Awarded Increment Award Date', 'Award Increment Award Date', 'Award Date'],
        'Start Date': ['Award Increment Start Date', 'Start Date'],
        'End Date': ['Award Increment End Date', 'End Date'],
        'Amount': ['Award Increment Total Sponsor Costs', 'Total Sponsor Costs', 'Amount'],
        'Status Date': ['Current Proposal Status Date', 'Status Date']
      }
    },
    {
      id: 'infoed-submissions', dataset: 'submissions', system: 'InfoEd', label: 'InfoEd submissions',
      note: 'An InfoEd report with one row per submitted proposal (requested increment).',
      map: {
        'Proposal ID': ['Institution Number', 'Proposal Number', 'Proposal ID'],
        'Title': ['Project Title', 'Title'],
        'Status': ['Current Proposal Status', 'Proposal Status'],
        'Sponsor': ['Sponsor/Scheme Name', 'Sponsor Name', 'Sponsor'],
        'Prime Sponsor': ['Originating Sponsor/Scheme Name', 'Originating Sponsor', 'Prime Sponsor'],
        'Funding Source': ['Funding Source', 'Sponsor Type'],
        'Department': ['Associated Department - Proposal Primary', 'Department', 'Lead Department'],
        'PI': ['PI Full Name', 'PI Name', 'Principal Investigator'],
        'Co-PIs': ['Co-Principal Investigators', 'Co-Principal Investigator', 'Co-PIs', 'Co-PI', 'Co-PI Full Name', 'Co-Investigators', 'Co-Investigator'],
        'Program Type': ['Program Type'],
        'Instrument Type': ['Instrument Type'],
        'Submission Type': ['Submission Type', 'Proposal Type'],
        'Action Number': ['Action Number', 'Increment Number', 'Requested Increment Number'],
        'Submission Date': ['Requested Increment Processed Date', 'Submission Processed Date', 'Submission Date', 'Submitted Date'],
        'Start Date': ['Requested Increment Period Start Date', 'Start Date'],
        'End Date': ['Requested Increment Period End Date', 'End Date'],
        'Amount': ['Requested Increment Total Sponsor Costs', 'Requested Increment Amount', 'Total Sponsor Costs', 'Amount Requested', 'Amount'],
        'Status Date': ['Current Proposal Status Date', 'Status Date']
      }
    },
    {
      id: 'oracle-expenditures', dataset: 'expenditures', system: 'Oracle PPM', label: 'Oracle PPM expenditures',
      note: 'One row per project × expenditure category × accounting period.',
      map: {
        'Project Number': ['Project Number', 'Project'],
        'Award ID': ['Award Number', 'Award'],
        'Department': ['Expenditure Org Code', 'Expenditure Organization', 'Organization'],
        'Fund Code': ['Fund Code', 'Fund'],
        'Cost Category': ['Expenditure Category', 'Cost Category'],
        'Period': ['Period', 'Accounting Period', 'GL Period'],
        'Amount': ['Amount', 'Burdened Cost', 'Expenditure Amount']
      }
    },
    {
      id: 'oracle-cost-share', dataset: 'costshare', system: 'Oracle PPM', label: 'Oracle PPM cost share',
      note: 'Cost share only. One row per project × expenditure category × accounting period.',
      map: {
        'Project Number': ['Project Number', 'Project'],
        'Award ID': ['Award Number', 'Award'],
        'Department': ['Expenditure Org Code', 'Expenditure Organization', 'Organization'],
        'Fund Code': ['Fund Code', 'Fund'],
        'Cost Category': ['Expenditure Category', 'Cost Category'],
        'Period': ['Period', 'Accounting Period', 'GL Period'],
        'Amount': ['Amount', 'Burdened Cost', 'Expenditure Amount']
      }
    },
    {
      id: 'oracle-projects', dataset: 'projects', system: 'Oracle PPM', label: 'Oracle PPM project list',
      note: 'One row per project, with its award and status.',
      map: {
        'Project Number': ['Project Number', 'Project'],
        'Award ID': ['Award Number', 'Award'],
        'Proposal ID': ['Proposal Number', 'Proposal ID', 'Institution Number'],
        'Title': ['Project Title', 'Project Name'],
        'Project Status': ['Project Status', 'Status'],
        'Department': ['Award Department', 'Project Organization', 'Organization'],
        'Fund Code': ['Fund Code', 'Fund'],
        'Cost Share': ['Cost Share', 'Is Cost Share'],
        'PI': ['Project PI Full Name', 'Project Manager', 'PI'],
        'Start Date': ['Project Start Date', 'Start Date'],
        'End Date': ['Project Completion Date', 'Project End Date', 'End Date'],
        'Close Date': ['Project Close Date', 'Close Date']
      }
    },
    {
      id: 'org-map', dataset: 'orgmap', system: 'Any', label: 'Department and college list',
      map: {
        'Department Code': ['Department Code', 'Dept Code', 'Org Code'],
        'Department Name': ['Department Name', 'Dept Name', 'Department'],
        'College Code': ['College Code'],
        'College Name': ['College Name', 'College']
      }
    },
    {
      id: 'id-list', dataset: 'idlist', system: 'Any', label: 'Proposal and award number list',
      map: { 'Proposal ID': ['Proposal ID', 'Proposal Number', 'Institution Number'], 'Award ID': ['Award Number', 'Award ID', 'Oracle Award Number'] }
    },
    { id: 'statuses', dataset: 'statuses', system: 'Any', label: 'Statuses document (Statuses tab)', map: { 'System status': ['System status', 'Status'], 'System sub-status': ['System sub-status', 'Sub-status'] } },
    { id: 'types', dataset: 'types', system: 'Any', label: 'Statuses document (Types tab)', map: { 'System type': ['System type', 'Type'] } },
    { id: 'wfsteps', dataset: 'wfsteps', system: 'Any', label: 'Statuses document (Workflows tab)', map: { 'System status': ['System status', 'Status'], 'System sub-status': ['System sub-status', 'Sub-status'] } },
    {
      id: 'status-history', dataset: 'history', system: 'Any', label: 'Status History (one row per status)',
      map: {
        'Proposal ID': ['Proposal ID', 'Institution Number', 'Proposal Number', 'Record ID', 'Award ID'],
        'Action Number': ['Action Number', 'Increment Number', 'Amendment Number', 'Modification Number'],
        'Action Type': ['Action Type', 'Award Type', 'Increment Type'],
        'Status': ['Status', 'Proposal Status', 'Current Proposal Status'],
        'Sub-status': ['Sub-status', 'Substatus', 'Status Detail'],
        'Status Date': ['Status Date', 'Proposal Status Date', 'Current Proposal Status Date', 'Status Changed Date', { after: 'Current Proposal Status' }],
        'Sequence': ['Sequence', 'Sequence Number', 'Status Order']
      }
    },
    {
      id: 'fund-list', dataset: 'funds', system: 'Any', label: 'Fund list',
      map: { 'Fund Code': ['Fund Code', 'Fund'], 'Fund Description': ['Fund Description', 'Description', 'Fund Name'] }
    }
  ];

  function byId(id) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
    return null;
  }

  function forDataset(ds) { return PRESETS.filter(function (p) { return p.dataset === ds; }); }

  /**
   * Find each standard field's column in a header row.
   * names: { field: [candidates] } (a preset's map, or the Data Dictionary's "your column name", which may
   * hold several names separated by " | "). Unlisted fields are matched on their standard name.
   * Returns { cols: {field: index}, missing: [required fields not found], used: {field: header} }.
   */
  function resolve(datasetId, headers, names, fieldList) {
    var keys = headers.map(U.key);
    var cols = {}, used = {}, missing = [];
    (fieldList || Engine.model.sourceFields(datasetId)).forEach(function (fd) {
      var cands = (names && names[fd.name]) || [];
      if (typeof cands === 'string') cands = cands.split(/\s*\|\s*/);
      cands = cands.concat([fd.name]);
      var idx = -1;
      for (var i = 0; i < cands.length && idx < 0; i++) {
        var c = cands[i];
        if (!c) continue;
        if (typeof c === 'object' && c.after) {
          var a = keys.indexOf(U.key(c.after));
          if (a >= 0 && a + 1 < headers.length && (U.text(headers[a + 1]) === '' || /^column\s*\d+$/i.test(U.text(headers[a + 1])))) idx = a + 1;
        } else {
          idx = keys.indexOf(U.key(c));
        }
      }
      if (idx >= 0) { cols[fd.name] = idx; used[fd.name] = U.text(headers[idx]) || '(blank header to the right of ' + (cands.filter(function (x) { return x && x.after; })[0] || {}).after + ')'; }
      else if (fd.required) missing.push(fd.name);
    });
    return { cols: cols, missing: missing, used: used };
  }

  /** Pick the preset whose required fields all resolve and that matches the most columns. */
  function detect(datasetId, headers) {
    var best = null;
    forDataset(datasetId).forEach(function (p) {
      var r = resolve(datasetId, headers, p.map);
      var score = Object.keys(r.cols).length - 100 * r.missing.length;
      if (!best || score > best.score) best = { preset: p, score: score, result: r };
    });
    return best;
  }

  return { PRESETS: PRESETS, byId: byId, forDataset: forDataset, resolve: resolve, detect: detect };
})();
