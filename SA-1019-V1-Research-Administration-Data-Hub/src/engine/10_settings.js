/**
 * Settings: every institution choice lives on the Settings tab as one row (Setting, Value, What it does).
 * The engine reads them through Engine.settings.parse(rows) and always gets a complete object back,
 * with defaults for anything left blank.
 */
Engine.settings = (function () {
  var U = Engine.util;

  /**
   * id: the key code uses; name: the label on the Settings tab; type: text | number | month | yesno | list | color | url;
   * group: the Set up panel section it belongs to.
   */
  var DEFS = [
    { id: 'institutionName', name: 'Institution name', type: 'text', def: 'Example University', group: 'Branding',
      help: 'Shown in the dashboard header, page headlines and the AI copy.' },
    { id: 'officeName', name: 'Office name', type: 'text', def: 'Office of Research Administration', group: 'Branding',
      help: 'Shown under the institution name.' },
    { id: 'contact', name: 'Contact for questions', type: 'text', def: '', group: 'Branding',
      help: 'An email address or team name. The assistant tells users to contact it.' },
    { id: 'logoUrl', name: 'Logo link', type: 'url', def: '', group: 'Branding',
      help: 'A public link to a PNG or SVG logo, or a Drive file ID. Leave blank for no logo.' },
    { id: 'brandColor', name: 'Brand color', aliases: ['Brand colour'], type: 'color', def: '#332288', group: 'Branding',
      help: 'Used for the header, buttons and the first chart series. Type a HEX value (#0033A0) or RGB (0, 51, 160) from your brand guide; Pantone numbers are print inks, so use the screen value the guide lists beside them.' },
    { id: 'accentColor', name: 'Second brand color', type: 'color', def: '', allowBlank: true, group: 'Branding',
      help: 'Optional, for two-color brands. Shown in the header stripe, tab and tile accents, and as the second chart series when it stays distinct for color-blind readers. Use the screen (HEX or RGB) value from your brand guide.' },
    { id: 'currentYearColor', name: 'Current-year color', aliases: ['Current-year colour'], type: 'color', def: '#332288', group: 'Branding',
      help: 'Charts draw the current fiscal year in this color and earlier years in lighter tints of it.' },

    { id: 'fyStartMonth', name: 'Fiscal year starts in', type: 'month', def: 7, group: 'Fiscal year', options: [7, 10, 1],
      help: 'July (July 1 – June 30), October (October 1 – September 30) or January (January 1 – December 31).' },
    { id: 'firstFiscalYear', name: 'First fiscal year to load', type: 'firstyear', def: 'Auto', group: 'Fiscal year',
      help: 'Auto = one year before the years shown, moving on by itself each fiscal year. Or type a year such as 2021. Earlier submissions are skipped.' },
    { id: 'yearsShown', name: 'Fiscal years shown', type: 'number', def: 5, group: 'Fiscal year',
      help: 'The current year and the years before it, oldest first.' },
    { id: 'asOf', name: 'As-of date', type: 'asof', def: 'Today', group: 'Fiscal year',
      help: 'Today, or a fixed date such as 2026-06-30 to check the Data Hub against a report from that day. Active awards, ending soon, pace and service levels use it.' },
    { id: 'loadHistory', name: 'Load earlier award history', type: 'yesno', def: 'Yes', group: 'Fiscal year',
      help: 'Yes = awards and expenditures from before the first fiscal year are loaded too, so each award\'s budget, spending, sponsor, and PI are as complete as possible. They are never charted by year.' },

    { id: 'researchProgramTypes', name: 'Research program types', type: 'list', def: 'Research-Basic, Research-Applied, Research-Development', group: 'Counting rules',
      help: 'Program types grouped as Research (the HERD Survey grouping). Separate with commas.' },
    { id: 'faCategories', name: 'Indirect cost categories', type: 'list', def: 'Facilities and Administration, F&A, Indirect Costs', group: 'Counting rules',
      help: 'Expenditure categories that are indirect (F&A) costs. Every other category is direct.' },
    { id: 'costShareText', name: 'Cost share fund text', type: 'text', def: 'Cost Share', group: 'Counting rules',
      help: 'When projects have no Cost Share column, a fund whose description contains this text is cost share.' },
    { id: 'closedProjectStatuses', name: 'Closed project statuses', type: 'list', def: 'Closed', group: 'Counting rules',
      help: 'Used with a Projects export: project statuses that mean closed after the final invoice. An award is closed when all its projects are; cost share projects are not considered.' },
    { id: 'cancelledProjectStatuses', name: 'Canceled project statuses', aliases: ['Cancelled project statuses'], type: 'list', def: 'Cancelled, Canceled', group: 'Counting rules',
      help: 'Canceled projects are ignored when deciding whether an award is closed.' },
    { id: 'idParts', name: 'Parts in a base number', type: 'number', def: 1, group: 'Counting rules', options: [1, 2, 3, 0],
      help: 'How many parts of a proposal ID, separated by "-" or ".", make up the number that its supplements and continuations share. 1: 4015732-01 belongs to 4015732 (InfoEd, Kuali). 2: 26-0001-P0001 belongs to 26-0001 (Cayuse). 0: the whole ID. An ID with its own line on the ID List always stays separate.' },
    { id: 'idLength', name: 'Characters in a base number', type: 'number', def: 0, group: 'Counting rules',
      help: 'Only when IDs have no separators: how many characters at the start make up the base number. 0 = use the parts above.' },
    { id: 'sameIds', name: 'Award numbers can equal proposal IDs', type: 'yesno', def: 'No', group: 'Counting rules',
      help: 'Yes when your two systems use the same number for the same award. Used after the ID List, to link spending to awards when there is no Projects export.' },

    { id: 'endingSoonDays', name: 'Ending soon windows (days)', type: 'list', def: '30, 60, 90', group: 'Portfolio health',
      help: 'The windows you can choose on the Awards ending soon table. The three tiles are fixed at 30, 60 and 90 days; to change one, edit its Filters on the Measures tab.' },
    { id: 'burnTolerance', name: 'Spending pace tolerance (points)', type: 'number', def: 15, group: 'Portfolio health',
      help: 'An active award is on pace when its % of budget spent is within this many percentage points of its % of time elapsed. Above that it is Ahead of time; below it, Behind on spending. Example with 15: at 40% of the time, on pace is 25% to 55% spent.' },
    { id: 'underspendMinimum', name: 'Ignore balances under ($)', type: 'number', def: 100, group: 'Portfolio health',
      help: 'On closed awards, an unspent or overspent amount smaller than this counts as zero.' },

    { id: 'businessDays', name: 'Count business days', type: 'yesno', def: 'No', group: 'Service levels',
      help: 'No = calendar days (default). Yes = weekdays only, skipping the holiday list. Applies to every service level.' },
    { id: 'holidays', name: 'Holiday list', type: 'list', def: '', group: 'Service levels',
      help: 'Dates (yyyy-mm-dd) skipped when counting business days. Separate with commas.' },
    { id: 'agingBuckets', name: 'Aging buckets (days)', type: 'list', def: '15, 30, 60', group: 'Service levels',
      help: 'Upper limits of the age groups: 0–15, 16–30, 31–60 and over 60 days.' },

    { id: 'dataFolder', name: 'Exports folder', type: 'url', def: '', group: 'Data',
      help: 'The Drive folder (link or ID) holding the exports. Each dataset can name its own folder below.' },
    { id: 'file_idlist', name: 'ID List file name contains', type: 'text', def: 'ID List', allowBlank: true, group: 'Data', dataset: 'idlist',
      help: 'The newest file in the exports folder whose name contains this text is loaded as ID List. Leave blank if you do not use it.' },
    { id: 'folder_idlist', name: 'ID List folder', type: 'url', def: '', group: 'Data', dataset: 'idlist',
      help: 'Optional: a different Drive folder for ID List. Blank = the exports folder.' },
    { id: 'preset_idlist', name: 'ID List preset', type: 'text', def: 'id-list', group: 'Data', dataset: 'idlist',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'file_awards', name: 'Awards file name contains', type: 'text', def: 'Award', allowBlank: true, group: 'Data', dataset: 'awards',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Awards.' },
    { id: 'folder_awards', name: 'Awards folder', type: 'url', def: '', group: 'Data', dataset: 'awards',
      help: 'Optional: a different Drive folder for Awards. Blank = the exports folder.' },
    { id: 'preset_awards', name: 'Awards preset', type: 'text', def: 'infoed-awards', group: 'Data', dataset: 'awards',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'file_submissions', name: 'Submissions file name contains', type: 'text', def: 'Submission', allowBlank: true, group: 'Data', dataset: 'submissions',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Submissions.' },
    { id: 'folder_submissions', name: 'Submissions folder', type: 'url', def: '', group: 'Data', dataset: 'submissions',
      help: 'Optional: a different Drive folder for Submissions. Blank = the exports folder.' },
    { id: 'preset_submissions', name: 'Submissions preset', type: 'text', def: 'infoed-submissions', group: 'Data', dataset: 'submissions',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'file_expenditures', name: 'Expenditures file name contains', type: 'text', def: 'Expenditure', allowBlank: true, group: 'Data', dataset: 'expenditures',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Expenditures.' },
    { id: 'folder_expenditures', name: 'Expenditures folder', type: 'url', def: '', group: 'Data', dataset: 'expenditures',
      help: 'Optional: a different Drive folder for Expenditures. Blank = the exports folder.' },
    { id: 'preset_expenditures', name: 'Expenditures preset', type: 'text', def: 'oracle-expenditures', group: 'Data', dataset: 'expenditures',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'file_projects', name: 'Projects file name contains', type: 'text', def: 'Project', allowBlank: true, group: 'Data', dataset: 'projects',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Projects.' },
    { id: 'folder_projects', name: 'Projects folder', type: 'url', def: '', group: 'Data', dataset: 'projects',
      help: 'Optional: a different Drive folder for Projects. Blank = the exports folder.' },
    { id: 'preset_projects', name: 'Projects preset', type: 'text', def: 'oracle-projects', group: 'Data', dataset: 'projects',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'file_orgmap', name: 'Org Map file name contains', type: 'text', def: 'Org Map', allowBlank: true, group: 'Data', dataset: 'orgmap',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Org Map.' },
    { id: 'folder_orgmap', name: 'Org Map folder', type: 'url', def: '', group: 'Data', dataset: 'orgmap',
      help: 'Optional: a different Drive folder for Org Map. Blank = the exports folder.' },
    { id: 'preset_orgmap', name: 'Org Map preset', type: 'text', def: 'org-map', group: 'Data', dataset: 'orgmap',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'tab_orgmap', name: 'Org Map tab', type: 'text', def: 'Department', allowBlank: true, group: 'Data', dataset: 'orgmap',
      help: 'When the Org Map file is a spreadsheet with several tabs, the name of the tab to read. The first tab is used if there is none with this name.' },
    { id: 'collegeLevel', name: 'College level in the hierarchy', type: 'number', def: 4, group: 'Data', dataset: 'orgmap',
      help: 'Only when the Org Map file is an indented hierarchy: the level that is the college or division, counting the top as 1.' },
    { id: 'file_funds', name: 'Fund List file name contains', type: 'text', def: 'Fund', allowBlank: true, group: 'Data', dataset: 'funds',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Fund List. Leave blank if you do not use it.' },
    { id: 'folder_funds', name: 'Fund List folder', type: 'url', def: '', group: 'Data', dataset: 'funds',
      help: 'Optional: a different Drive folder for Fund List. Blank = the exports folder.' },
    { id: 'preset_funds', name: 'Fund List preset', type: 'text', def: 'fund-list', group: 'Data', dataset: 'funds',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'file_statuses', name: 'Statuses file name contains', type: 'text', def: 'Statuses', allowBlank: true, group: 'Data', dataset: 'statuses',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Statuses, Workflows and Types (one spreadsheet with three tabs). It decides what counts.' },
    { id: 'folder_statuses', name: 'Statuses folder', type: 'url', def: '', group: 'Data', dataset: 'statuses',
      help: 'Optional: a different Drive folder for Statuses. Blank = the exports folder.' },
    { id: 'preset_statuses', name: 'Statuses preset', type: 'text', def: 'statuses', group: 'Data', dataset: 'statuses',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'file_history', name: 'Status History file name contains', type: 'text', def: 'Status History', allowBlank: true, group: 'Data', dataset: 'history',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Status History. Leave blank if you do not use it.' },
    { id: 'folder_history', name: 'Status History folder', type: 'url', def: '', group: 'Data', dataset: 'history',
      help: 'Optional: a different Drive folder for Status History. Blank = the exports folder.' },
    { id: 'preset_history', name: 'Status History preset', type: 'text', def: 'status-history', group: 'Data', dataset: 'history',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'historyFile', name: 'Status History file holds', type: 'text', def: 'Full history', group: 'Data', dataset: 'history', options: ['Full history', 'Current status only'],
      help: '"Full history" = every status each record has had; each file replaces the last. "Current status only" = one row per record; the Data Hub adds each change it sees, so the history builds up from the first load.' },
    { id: 'file_costshare', name: 'Cost Share file name contains', type: 'text', def: 'Cost Share', allowBlank: true, group: 'Data', dataset: 'costshare',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Cost Share. Leave blank if you do not use it.' },
    { id: 'folder_costshare', name: 'Cost Share folder', type: 'url', def: '', group: 'Data', dataset: 'costshare',
      help: 'Optional: a different Drive folder for Cost Share. Blank = the exports folder.' },
    { id: 'preset_costshare', name: 'Cost Share preset', type: 'text', def: 'oracle-cost-share', group: 'Data', dataset: 'costshare',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'dashboardYear', name: 'Dashboard fiscal year', type: 'text', def: 'Current', group: 'Dashboard',
      help: '"Current" follows the latest data. A year such as 2026 pins the dashboard to that year.' },
    { id: 'refreshHour', name: 'Daily refresh hour', type: 'number', def: 6, group: 'Schedule',
      help: 'Hour of the day (0–23, the Sheet\'s time zone) for the morning load and refresh.' },
    { id: 'dashboardUrl', name: 'Dashboard link', type: 'url', def: '', group: 'Dashboard',
      help: 'The web app link from Deploy › New deployment. Shown on Start Here and given to the assistant.' },
    { id: 'assistantUrl', name: 'Assistant link', type: 'url', def: '', group: 'Dashboard',
      help: 'Optional: where people open the AI assistant that reads the AI copy.' },
    { id: 'aiCopy', name: 'Write the AI copy', type: 'yesno', def: 'Yes', group: 'Dashboard',
      help: 'Yes = after each load and refresh, write the values-only AI copy that the Data Hub Assistant answers from.' },
    { id: 'aiCopyFile', name: 'AI copy file', type: 'url', def: '', group: 'Dashboard', allowBlank: true,
      help: 'Filled in the first time the AI copy is written (next to this Data Hub). Share that file, view only, with the people or assistant who use it.' },
    { id: 'sampleData', name: 'Sample data loaded', type: 'yesno', def: 'No', group: 'Internal',
      help: 'Yes while the made-up sample data is in this copy. The first real load replaces it and clears sample history.' },
    { id: 'releaseRepo', name: 'Update source', type: 'text', def: 'matt-g-smith-jd-mba/Open-Source-Research-Administration-AI-Tools', group: 'Updates',
      help: 'GitHub repository checked by "Check for updates".' }
  ];

  var BY_ID = {}, BY_NAME = {};
  DEFS.forEach(function (d) { BY_ID[d.id] = d; BY_NAME[U.key(d.name)] = d; (d.aliases || []).forEach(function (a) { BY_NAME[U.key(a)] = d; }); });

  function coerce(d, raw) {
    var s = U.text(raw);
    if (s === '') return d.allowBlank ? (d.type === 'list' ? [] : '') : defaultValue(d);
    switch (d.type) {
      case 'number': { var n = U.num(s); return n === null ? defaultValue(d) : n; }
      case 'month': {
        var mn = U.num(s);
        if (mn === null) {
          var names = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
          var i = names.indexOf(s.toLowerCase().split(/[\s(]/)[0]);
          mn = i >= 0 ? i + 1 : null;
        }
        return mn >= 1 && mn <= 12 ? mn : defaultValue(d);
      }
      case 'yesno': return /^(y|yes|true|1)$/i.test(s);
      case 'firstyear': { var fy = U.num(s); return fy !== null && fy > 1900 ? fy : 'Auto'; }
      case 'asof': return U.date(raw) || U.date(s) || ''; // '' = today
      case 'list': return s.split(/\s*[,;\n]\s*/).map(U.text).filter(Boolean);
      case 'color': { var c = Engine.colors.parse(s); return typeof c === 'string' ? c : (d.allowBlank ? '' : defaultValue(d)); }
      default: return s;
    }
  }

  function defaultValue(d) {
    if (d.type === 'yesno') return /^y/i.test(d.def);
    if (d.type === 'asof') return '';
    if (d.type === 'list') return U.text(d.def) ? String(d.def).split(/\s*,\s*/) : [];
    return d.def;
  }

  /** rows: [[Setting, Value, ...], ...] (header optional). Unknown rows are kept under .extra. */
  function parse(rows) {
    var out = {}, extra = {}, canonical = {};
    DEFS.forEach(function (d) { out[d.id] = defaultValue(d); });
    (rows || []).forEach(function (r) {
      if (!r || r.length < 2) return;
      var d = BY_NAME[U.key(r[0])] || BY_ID[U.text(r[0])];
      if (d) {
        // A row under the current name always wins over a row under an old name (such as "Brand colour").
        var isCanonical = U.key(r[0]) === U.key(d.name) || U.text(r[0]) === d.id;
        if (isCanonical || !canonical[d.id]) out[d.id] = coerce(d, r[1]);
        if (isCanonical) canonical[d.id] = true;
      } else if (U.text(r[0]) && U.key(r[0]) !== 'setting') extra[U.text(r[0])] = r[1];
    });
    out.extra = extra;
    // The Statuses document is one spreadsheet with three tabs, so its other two tabs come from the same file.
    Engine.model.DATASETS.forEach(function (d) {
      if (!d.from) return;
      ['file_', 'folder_'].forEach(function (k) { out[k + d.id] = out[k + d.from]; });
      out['preset_' + d.id] = d.id;
    });
    Engine.model.DATASETS.forEach(function (d) { if (d.fileTab) out['tab_' + d.id] = d.fileTab; });
    out.joinOnBase = out.idParts > 0 || out.idLength > 0;
    U.setIdRule(out.idParts, out.idLength);
    out.historyCurrentOnly = /current/i.test(out.historyFile);
    // "Auto" becomes a year here, so everything else can treat the first fiscal year as a number.
    out.firstFiscalYearAuto = out.firstFiscalYear === 'Auto';
    if (out.firstFiscalYearAuto) out.firstFiscalYear = Engine.fiscal.year(out.asOf || new Date(), out.fyStartMonth) - out.yearsShown;
    return out;
  }

  /** The rows a fresh Settings tab starts with. */
  function templateRows() {
    var rows = [['Setting', 'Value', 'What it does', 'Section']];
    DEFS.forEach(function (d) { rows.push([d.name, d.def, d.help, d.group]); });
    return rows;
  }

  /** The setting a Settings row belongs to (by its current or an old name), or null. */
  function defFor(name) { return BY_NAME[U.key(name)] || BY_ID[U.text(name)] || null; }

  return { DEFS: DEFS, parse: parse, templateRows: templateRows, byId: BY_ID, defFor: defFor };
})();
