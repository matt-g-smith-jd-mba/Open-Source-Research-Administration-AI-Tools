/**
 * The template: which tabs a fresh Data Hub has, in what order, and the words on its guide tabs.
 * The platform layer (Setup.gs on Google) creates the tabs from this list; nothing here touches a spreadsheet.
 */
Engine.template = (function () {

  /** Tabs in order. kind: guide | config | data | derived. hidden: only shown by "Show technical tabs". */
  var TABS = [
    { name: 'Start Here', kind: 'guide', hidden: false, purpose: 'What this workbook is, how to set it up and how to use it.' },
    { name: 'Settings', kind: 'config', hidden: false, purpose: 'Institution, branding, fiscal year, export folders and presets, counting rules, schedule.' },
    { name: 'Data Dictionary', kind: 'config', hidden: false, purpose: 'Every field of every dataset: your column names, types, formulas; then Notes.' },
    { name: 'Measures', kind: 'config', hidden: false, purpose: 'Every number on the dashboard, with its definition and any service-level target.' },
    { name: 'Charts', kind: 'config', hidden: false, purpose: 'Every chart: its page, order, measure, breakdown and caption.' },
    { name: 'Checks', kind: 'derived', hidden: false, purpose: 'Automatic checks (PASS / REVIEW / FAIL) after every load.' },
    { name: 'Awards', kind: 'data', hidden: false, purpose: 'Award increments from the proposal system.' },
    { name: 'Submissions', kind: 'data', hidden: false, purpose: 'Proposal submissions.' },
    { name: 'Expenditures', kind: 'data', hidden: false, purpose: 'Spending on sponsored projects.' },
    { name: 'Projects', kind: 'data', hidden: false, purpose: 'Financial-system projects and their awards (built from Expenditures when there is no Projects export).' },
    { name: 'ID List', kind: 'data', hidden: false, purpose: 'Optional: which proposal each award number belongs to.' },
    { name: 'Org Map', kind: 'data', hidden: false, purpose: 'Departments and colleges.' },
    { name: 'Org Map Additions', kind: 'config', hidden: false, purpose: 'Departments your exports use that the Org Map file does not have, typed by hand. Added to the Org Map on each load.' },
    { name: 'Fund List', kind: 'data', hidden: false, purpose: 'Optional: fund descriptions (cost share).' },
    { name: 'Cost Share', kind: 'data', hidden: false, purpose: 'Optional: institutional cost share spending, from its own file.' },
    { name: 'Statuses', kind: 'data', hidden: false, purpose: 'From your Statuses document: what each status means and whether it counts. Edit the document, not this tab.' },
    { name: 'Types', kind: 'data', hidden: false, purpose: 'From your Statuses document: which submission and award types count.' },
    { name: 'Workflows', kind: 'data', hidden: false, purpose: 'From your Statuses document: workflow steps, teams and target days.' },
    { name: 'Status History', kind: 'data', hidden: false, purpose: 'Every status each record has had, with dates.' },
    { name: 'Year-End Snapshots', kind: 'config', hidden: false, purpose: 'The figures of each fiscal year as they stood when you saved them (Data Hub › Save year-end snapshot…).' },
    { name: 'Data Quality', kind: 'derived', hidden: true, purpose: 'Rows to fix in the source systems.' },
    { name: 'Award Summary', kind: 'derived', hidden: true, purpose: 'One row per award: budget, spending, status, pace.' },
    { name: 'Monthly Summary', kind: 'derived', hidden: true, purpose: 'Totals by dataset, fiscal year and month, for reconciliation.' },
    { name: 'Status Tracking', kind: 'derived', hidden: true, purpose: 'Records waiting in each workflow area today.' },
    { name: 'Finished Times', kind: 'derived', hidden: true, purpose: 'Time each record spent in each workflow step, worked out from Status History.' },
    { name: 'Log', kind: 'derived', hidden: true, purpose: 'Every load, refresh and setting change.' }
  ];

  var CHART_HEADERS = ['Page', 'Order', 'Chart ID', 'Title', 'Measures', 'Formula block', 'Chart style', 'Top N', 'Follows filters', 'Caption', 'On'];

  var NOTE_HEADERS = ['Topic', 'Note', 'Applies to'];
  var NOTES = [
    ['What counts', 'The Statuses document decides which statuses and types count (tabs Statuses and Types). A status or type that is not in it is not counted, and Checks says so.', 'All'],
    ['Changing a rule', 'To change what counts without changing past numbers, end the old row with "Effective to" and add a new row with "Effective from". Each record keeps the rule in effect on its submission or award date.', 'All'],
    ['Current status', 'Always the latest entry in Status History, up to the as-of date. The status columns of Awards and Submissions are used only until there is a Status History file.', 'All'],
    ['Award counts', 'Award counts are increments, for the award types that count.', 'Awards'],
    ['Success rate', 'Won ÷ (won + not won). Proposals awaiting a decision and withdrawn proposals are left out.', 'Submissions'],
    ['Pre-proposals', 'Counted apart from proposals, so a pre-proposal and its full proposal are never counted as two proposals.', 'Submissions'],
    ['Days to award', 'The submission types the Types tab includes. Supplements often come after the first award, which would give negative days.', 'Submissions'],
    ['Submission PI', 'Submissions keep the PI on the proposal record. Awards and spending use the award\'s current PI.', 'All'],
    ['Co-PIs', 'Counts and dollars follow the lead PI on the dashboard. When the assistant lists a co-PI\'s projects, each amount is the whole project\'s, so totals for different people overlap and must not be added together.', 'All'],
    ['Research', 'Research combines Research-Basic, Research-Applied and Research-Development, as the HERD Survey does.', 'All'],
    ['Cost share', 'Cost share is never added to sponsored spending. It is shown separately on the Executive Overview, from the Cost Share file (or from cost share projects in Expenditures).', 'Expenditures'],
    ['Indirect costs', 'Indirect = the F&A categories on Settings. Direct = every other category. Effective rate = indirect ÷ direct, excluding cost share.', 'Expenditures'],
    ['Award details on spending', 'Spending takes its sponsor, PI, funding source and college from the award\'s latest increment.', 'Expenditures'],
    ['Award budget', 'An award\'s budget is the total of its increments awarded to date.', 'Portfolio Health'],
    ['Closed awards', 'An award is closed when all of its non-cost-share projects are closed in the financial system (after the final invoice).', 'Portfolio Health'],
    ['Unspent and overspent', 'Only closed awards count. Balances under the Settings minimum are ignored. Grouped by the fiscal year the award ended.', 'Portfolio Health'],
    ['Year-end snapshots', 'Pages always show live numbers. A snapshot keeps a year as it was reported, and Checks shows what has changed since.', 'All'],
    ['Periods', 'Every period compares the same fiscal months across years. A period still running is labeled "to date".', 'All'],
    ['Service levels', 'Targets count the days a team had the record. Time on hold is tracked separately. Calendar days unless "Count business days" is Yes.', 'Service levels']
  ];

  /** Start Here: [text, style] rows. style: title | h | p | step | small. */
  /**
   * The Start Here tab: rows of [text, style]. Styles: title, small, p, h, h2, step, ok, todo, note, tip.
   * info: { dataThrough, lastLoad, checks, setup: { branding, fiscal, folder, orgMap, loaded, schedule, dashboard, aiCopy, assistant },
   *         refreshHour, update, aiCopyUrl }
   */
  function startHere(settings, info) {
    info = info || {};
    var su = info.setup || {};
    var name = settings.institutionName || 'Example University';
    var repo = 'https://github.com/' + (settings.releaseRepo || '') + '/tree/main/SA-1019-V1-Research-Administration-Data-Hub/docs';
    var rows = [
      ['Research Administration Data Hub', 'title'],
      [name + (settings.officeName ? ' · ' + settings.officeName : ''), 'small'],
      ['', 'p'],
      ['This workbook loads your proposal-system and financial-system exports every morning, checks them, and feeds a dashboard and an AI assistant. Every number on the dashboard is a formula in this workbook, so you can always see how it was worked out. Everything is run from the Data Hub menu at the top of the screen.', 'p'],
      ['', 'p']
    ];
    if (settings.sampleData) {
      rows.push(['This copy holds made-up sample data for "Example University" so you can try everything. Your first real load replaces it.', 'note']);
      rows.push(['', 'p']);
    }
    if (info.update) {
      rows.push(['Version ' + info.update + ' is available (this copy is ' + Engine.VERSION + '). Install it with Data Hub › Install update…', 'note']);
      rows.push(['', 'p']);
    }

    rows.push(['Status', 'h']);
    rows.push(['Data through: ' + (info.dataThrough || 'not loaded yet') + '    ·    Last load: ' + (info.lastLoad || '—') + '    ·    Checks: ' + (info.checks || '—'), 'p']);
    rows.push(['Morning refresh: ' + (su.schedule ? 'on, about ' + (info.refreshHour || settings.refreshHour) + ':00 each day' : 'off (Set up › Schedule)'), 'p']);
    if (settings.dashboardUrl) rows.push(['Dashboard: ' + settings.dashboardUrl, 'p']);
    if (info.aiCopyUrl) rows.push(['AI copy (for the assistant): ' + info.aiCopyUrl, 'p']);
    if (settings.contact) rows.push(['Questions: ' + settings.contact, 'p']);
    rows.push(['', 'p']);

    rows.push(['Setup checklist', 'h']);
    rows.push(['Open Data Hub › Set up… and work down the steps. Each line turns green when it is done. Allow about an hour, most of it waiting for the first load.', 'p']);
    var chk = function (done, text) { rows.push([(done ? '✓  ' : '○  ') + text, done ? 'ok' : 'todo']); };
    chk(su.branding, 'Branding: your institution\'s name, office, contact, logo and colors (Set up › Branding).');
    chk(su.fiscal, 'Fiscal year: the month it starts and the first year to load (Set up › Fiscal year).');
    chk(su.folder, 'Exports folder: the Google Drive folder your exports land in, and which file is which (Set up › Data).');
    chk(su.statuses, 'Statuses document: which statuses and types count, and your workflow steps, in a spreadsheet you own (made from Statuses template.xlsx, in the exports folder).');
    chk(su.orgMap, 'Org Map: every department with its college, so pages can roll up by college (Set up › Org Map).');
    chk(su.loaded, 'First load: reads every export and builds the summaries, checks and dashboard tabs (Set up › Load; 20–70 minutes).');
    chk(su.schedule, 'Morning refresh: loads new exports each morning (Set up › Schedule).');
    chk(su.dashboard, 'Dashboard: Extensions › Apps Script › Deploy › New deployment › Web app, then paste its link into Settings › Dashboard link.');
    chk(su.aiCopy, 'AI copy: written after the first load next to this workbook. Share it, view only, with the people who use the assistant.');
    chk(su.assistant, 'Assistant: set up the Data Hub Assistant in Claude, then paste its link into Settings › Assistant link (setup guide, part 6).');
    rows.push(['', 'p']);

    rows.push(['What happens every day', 'h']);
    rows.push(['Each morning the Data Hub looks in the exports folder. If any export is new, it loads it; otherwise it refreshes the summaries so "today" moves on. It then runs the checks, rebuilds the dashboard tabs and writes the AI copy. Nobody needs to be signed in.', 'p']);
    rows.push(['To see how it went: the Status line above, the Checks tab (PASS, REVIEW or FAIL), and Data Hub › Load status. Rows to correct in the source systems are on the Data Quality tab (Data Hub › Show technical tabs).', 'p']);
    rows.push(['If a load fails, the previous data is put back, so the dashboard keeps working. The Log tab says what went wrong; most often a column was renamed in the export.', 'p']);
    rows.push(['', 'p']);

    rows.push(['How to…', 'h']);
    var how = function (title, text) { rows.push([title, 'h2']); rows.push([text, 'p']); };
    how('Load new exports now', 'Drop the files in the exports folder, then Data Hub › Load all exports now. To reload one export only, use Data Hub › Reload one export…. A large load runs in the background; Data Hub › Load status shows how far it has got.');
    how('Update the Data Hub to a new version', 'Data Hub › Check for updates says whether a new version is out (Start Here also shows it). Data Hub › Install update… installs it: it saves a backup of the current code, installs the new code and republishes the dashboard at the same address. Data Hub › Undo last update puts the old code back. The first time, turn on the Google Apps Script API for your account at script.google.com/home/usersettings. Your data and settings are never touched.');
    how('Rename, re-caption, reorder or hide a chart', 'On the Charts tab, change its Title, Caption or Order, or set On to No. The dashboard shows the change after the next refresh (Data Hub › Refresh summaries and checks).');
    how('Change how a number is worked out', 'On the Measures tab, change the measure\'s Filters (for example "Is Counted=Yes"), its Description or its target. Every chart and tile that uses it changes with it, and so does the AI copy.');
    how('Load a column the export has but the Data Hub does not', 'On the Data Dictionary, add a row: the Dataset, a Standard field name of your choosing, the export\'s column header under "Your column name", and its Type (text, number, money or date). It loads from the next load on and can be used in Measures filters.');
    how('Add a whole new dataset (for example advance accounts, closeouts or receivables)', 'On the Data Dictionary, add one row per column with a new name in the Dataset column (for example "Receivables"). Under Key, mark the column that holds the date (Date), the dollars (Amount), the record number (Record ID), and the award number (Award) or the department (Department) if it has them. Put the export in the exports folder with the dataset\'s name in its file name (or set "<Dataset> file name contains" on Settings), and load it. The Data Hub adds Fiscal Year, college, department, sponsor and PI columns, two measures and three charts. If the name matches a "Coming soon" card (Advance Accounts, Closeouts, Receivables), its charts take that card\'s place; otherwise they appear on a "More data" page.');
    how('Add a chart', 'On the Charts tab, add a row with a new Chart ID: the Page (as titled on the dashboard), a Title, the Measures (IDs from the Measures tab, separated by commas) and a Chart style: tiles, bars-years, stack-years, lines-cumulative, month-columns, heatmap or dot-bars. For dot-bars, write "by" and a column under Formula block (for example "by Sponsor") and a number under Top N. Then Data Hub › Refresh summaries and checks.');
    how('Change branding', 'Data Hub › Set up… › Branding. Colors take HEX (#0033A0) or RGB (0, 51, 160) from your brand guide; Pantone numbers are print inks, so use the screen value the guide lists beside them. A second brand color is optional.');
    how('Share the dashboard and the assistant', 'Share the dashboard link with colleagues (the web app is open to your Google Workspace domain). For the assistant, share the AI copy view only; never share this workbook more widely than the people who maintain it.');
    rows.push(['', 'p']);

    rows.push(['If something goes wrong', 'h']);
    var fix = function (problem, answer) { rows.push(['•  ' + problem + ' — ' + answer, 'p']); };
    fix('The Data Hub menu is missing', 'reload the page; if it is still missing, open Extensions › Apps Script once and run onOpen.');
    fix('A load seems stuck', 'Data Hub › Load status. A long load continues by itself every few minutes; if it has not moved for 15 minutes, use Data Hub › Resume load.');
    fix('"Required column not found"', 'the export\'s column was renamed. Put the new header under "Your column name" on the Data Dictionary (several names can be listed, separated by |), then reload that export.');
    fix('The dashboard says the Data Hub is refreshing', 'a load or refresh is running; pages come back when it finishes.');
    fix('A number looks wrong', 'use Download on the chart: the workbook shows every formula and every row behind it. Then look at the Checks and Data Quality tabs.');
    fix('Install update says the Apps Script API is off', 'turn it on at script.google.com/home/usersettings, wait a minute and try again, or paste the files by hand as the release notes describe.');
    rows.push(['', 'p']);

    rows.push(['Where things are', 'h']);
    TABS.forEach(function (t) { if (!t.hidden) rows.push([t.name + ' — ' + t.purpose, 'p']); });
    rows.push(['Technical tabs (Data Hub › Show technical tabs): Data Quality, Award Summary, Monthly Summary, Status Tracking, Finished Times, Log and the DASH_ formula tabs. They are rebuilt automatically; do not edit them.', 'small']);
    rows.push(['', 'p']);
    rows.push(['Guides: the setup and administration guide, the user guide and the reference (every tab, number and assumption) are at ' + repo, 'p']);
    rows.push(['Version ' + Engine.VERSION + ' · MIT license · Smith-Atlas LLC · github.com/' + (settings.releaseRepo || ''), 'small']);
    return rows;
  }


  /**
   * Read a folder's file list and say which dataset each file would load as.
   * files: [{ name, headers }] (headers may be null when unread). Returns per dataset: the newest match,
   * the detected preset and any missing required columns.
   */
  function scan(files, settings) {
    var out = [];
    Engine.model.DATASETS.forEach(function (ds) {
      if (ds.from) return; // another tab of a file already listed
      var text = Engine.util.nameKey(settings['file_' + ds.id]);
      var matches = text ? Engine.files.matching(ds.id, files, settings) : [];
      var f = Engine.files.newest(matches);
      var row = { dataset: ds.id, tab: ds.tab, optional: !!ds.optional || !!ds.derivable, derivable: !!ds.derivable, file: f ? f.name : '', matches: matches.length, preset: '', missing: [], found: {} };
      if (f && f.headers) {
        var chosen = settings['preset_' + ds.id];
        var p = chosen && chosen !== 'Custom' ? Engine.presets.byId(chosen) : null;
        var res = p ? { preset: p, result: Engine.presets.resolve(ds.id, f.headers, p.map) } : Engine.presets.detect(ds.id, f.headers);
        if (res) { row.preset = res.preset.id; row.missing = res.result.missing; row.found = res.result.used; }
      }
      out.push(row);
    });
    return out;
  }

  /** Light and dark tints of a color for earlier years (oldest lightest): returns n colors, current last. */
  function yearColors(hex, n) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '#332288'));
    var c = m ? m[1] : '332288';
    var rgb = [0, 2, 4].map(function (i) { return parseInt(c.substr(i, 2), 16); });
    var out = [];
    for (var k = 0; k < n; k++) {
      var t = n === 1 ? 0 : (n - 1 - k) / (n - 1) * 0.78; // mix toward white
      out.push('#' + rgb.map(function (v) { var x = Math.round(v + (255 - v) * t); return (x < 16 ? '0' : '') + x.toString(16); }).join(''));
    }
    return out;
  }

  /** WCAG contrast ratio between two hex colors. */
  function contrast(a, b) {
    function lum(h) {
      var m = /^#?([0-9a-f]{6})$/i.exec(h); if (!m) return 0;
      var v = [0, 2, 4].map(function (i) { var x = parseInt(m[1].substr(i, 2), 16) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
      return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    }
    var x = lum(a), y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  return { TABS: TABS, CHART_HEADERS: CHART_HEADERS, NOTE_HEADERS: NOTE_HEADERS, NOTES: NOTES, startHere: startHere, scan: scan,
    yearColors: yearColors, contrast: contrast };
})();
