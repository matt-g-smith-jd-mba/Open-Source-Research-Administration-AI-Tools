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
    { id: 'firstFiscalYear', name: 'First fiscal year to load', type: 'number', def: 2021, group: 'Fiscal year',
      help: 'Rows from earlier fiscal years are skipped on load. Five years are shown; extra years help comparisons.' },
    { id: 'yearsShown', name: 'Fiscal years shown', type: 'number', def: 5, group: 'Fiscal year',
      help: 'The current year and the years before it, oldest first.' },

    { id: 'researchProgramTypes', name: 'Research program types', type: 'list', def: 'Research-Basic, Research-Applied, Research-Development', group: 'Counting rules',
      help: 'Program types grouped as Research (the HERD Survey grouping). Separate with commas.' },
    { id: 'ncTypes', name: 'No-cost extension types', type: 'list', def: 'No Cost Extension, No-Cost Extension, NCE', group: 'Counting rules',
      help: 'Award types that are no-cost extensions. They are left out of counts, medians and size brackets.' },
    { id: 'newAwardTypes', name: 'New award types', type: 'list', def: 'Initial, New', group: 'Counting rules',
      help: 'Award types that are the first increment of a new award (for the "New awards" count).' },
    { id: 'faCategories', name: 'Indirect cost categories', type: 'list', def: 'Facilities and Administration, F&A, Indirect Costs', group: 'Counting rules',
      help: 'Expenditure categories that are indirect (F&A) costs. Every other category is direct.' },
    { id: 'costShareText', name: 'Cost share fund text', type: 'text', def: 'Cost Share', group: 'Counting rules',
      help: 'When projects have no Cost Share column, a fund whose description contains this text is cost share.' },
    { id: 'closedProjectStatuses', name: 'Closed project statuses', type: 'list', def: 'Closed', group: 'Counting rules',
      help: 'Project statuses that mean closed after the final invoice. An award is closed when all its non-cost-share projects are.' },
    { id: 'cancelledProjectStatuses', name: 'Canceled project statuses', aliases: ['Cancelled project statuses'], type: 'list', def: 'Cancelled, Canceled', group: 'Counting rules',
      help: 'Canceled projects are ignored when deciding whether an award is closed.' },
    { id: 'joinOnBase', name: 'Join on base numbers', type: 'yesno', def: 'Yes', group: 'Counting rules',
      help: 'Match identifiers on the text before the first "-" or "." (4015732-SP01 matches 4015732).' },

    { id: 'endingSoonDays', name: 'Ending soon windows (days)', type: 'list', def: '30, 60, 90', group: 'Portfolio health',
      help: 'Windows for the awards-ending-soon tiles and table.' },
    { id: 'burnTolerance', name: 'Spending pace tolerance (points)', type: 'number', def: 15, group: 'Portfolio health',
      help: 'An award is on pace when its % spent is within this many points of its % of time elapsed.' },
    { id: 'underspendMinimum', name: 'Ignore balances under ($)', type: 'number', def: 100, group: 'Portfolio health',
      help: 'Unspent or overspent amounts smaller than this are ignored.' },

    { id: 'businessDays', name: 'Count business days', type: 'yesno', def: 'No', group: 'Service levels',
      help: 'No = calendar days (default). Yes = weekdays only, skipping the holiday list.' },
    { id: 'holidays', name: 'Holiday list', type: 'list', def: '', group: 'Service levels',
      help: 'Dates (yyyy-mm-dd) skipped when counting business days. Separate with commas.' },
    { id: 'agingBuckets', name: 'Aging buckets (days)', type: 'list', def: '15, 30, 60', group: 'Service levels',
      help: 'Upper limits of the age groups: 0–15, 16–30, 31–60 and over 60 days.' },

    { id: 'dataFolder', name: 'Exports folder', type: 'url', def: '', group: 'Data',
      help: 'The Drive folder (link or ID) holding the exports. Each dataset can name its own folder below.' },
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
    { id: 'file_funds', name: 'Fund List file name contains', type: 'text', def: 'Fund', allowBlank: true, group: 'Data', dataset: 'funds',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Fund List. Leave blank if you do not use it.' },
    { id: 'folder_funds', name: 'Fund List folder', type: 'url', def: '', group: 'Data', dataset: 'funds',
      help: 'Optional: a different Drive folder for Fund List. Blank = the exports folder.' },
    { id: 'preset_funds', name: 'Fund List preset', type: 'text', def: 'fund-list', group: 'Data', dataset: 'funds',
      help: 'Which column names to expect. "Custom" = use "Your column name" on the Data Dictionary only.' },
    { id: 'file_status', name: 'Status file name contains', type: 'text', def: 'Status', allowBlank: true, group: 'Data', dataset: 'status',
      help: 'The newest file in the exports folder whose name contains this text is loaded as Status. Leave blank if you do not use it.' },
    { id: 'folder_status', name: 'Status folder', type: 'url', def: '', group: 'Data', dataset: 'status',
      help: 'Optional: a different Drive folder for Status. Blank = the exports folder.' },
    { id: 'preset_status', name: 'Status preset', type: 'text', def: 'infoed-status', group: 'Data', dataset: 'status',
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
    if (s === '') return d.allowBlank ? '' : defaultValue(d);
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
      case 'list': return s.split(/\s*[,;\n]\s*/).map(U.text).filter(Boolean);
      case 'color': { var c = Engine.colors.parse(s); return typeof c === 'string' ? c : (d.allowBlank ? '' : defaultValue(d)); }
      default: return s;
    }
  }

  function defaultValue(d) {
    if (d.type === 'yesno') return /^y/i.test(d.def);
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
