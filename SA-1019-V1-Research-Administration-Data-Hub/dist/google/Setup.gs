// Built from src/google/Setup.gs by tools/build.js. Edit the source, not this file.
/**
 * Setup.gs — building the template and the Set up panel's server side.
 *
 * buildTemplate()   run once by the template's owner in a blank Sheet with this code: creates every tab,
 *                   then loads the made-up sample data from GitHub. People then copy the finished template.
 * showSetupPanel_() the Set up panel each institution uses in its own copy.
 */

const SAMPLE = {
  BASE: 'https://raw.githubusercontent.com/matt-g-smith-jd-mba/Open-Source-Research-Administration-AI-Tools/main/SA-1019-V1-Research-Administration-Data-Hub/sample-data/',
  FILES: { awards: 'InfoEd_Awards.csv', submissions: 'InfoEd_Submissions.csv', expenditures: 'Oracle_Expenditures.csv', projects: 'Oracle_Projects.csv',
    orgmap: 'Org_Map.csv', funds: 'Fund_List.csv',
    statuses: 'Statuses.csv', types: 'Types.csv', wfsteps: 'Workflows.csv', history: 'Status_History.csv', costshare: 'Cost_Share.csv' }
};
const STYLE = { HEADER_BG: '#332288', HEADER_FG: '#ffffff', CONFIG_TAB: '#332288', DATA_TAB: '#44AA99', DERIVED_TAB: '#999999', GUIDE_TAB: '#DDCC77' };

/* ------------------------------------------------------------------ */
/* Building the template (owner, once)                                 */
/* ------------------------------------------------------------------ */

/** Menu item / Run button for the template's owner. Builds every tab and loads the sample data. */
function buildTemplate() {
  buildTabs_({ presets: true });
  setSetting_('Sample data loaded', 'Yes');
  const sources = {};
  // If Settings › Exports folder points at a folder of sample CSVs, load from there (the setting is cleared when the
  // load finishes, so copies of the template never carry it); otherwise download the samples from GitHub.
  const inFolder = {};
  const folder = folderId_(readConfig_().settings.dataFolder);
  if (folder) {
    const it = DriveApp.getFolderById(folder).getFiles();
    while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) inFolder[f.getName()] = f; }
  }
  Object.keys(SAMPLE.FILES).forEach(id => {
    const f = inFolder[SAMPLE.FILES[id]];
    sources[id] = f ? { id: f.getId(), name: f.getName() + ' (sample)' } : { url: SAMPLE.BASE + SAMPLE.FILES[id], name: SAMPLE.FILES[id] + ' (sample)' };
  });
  const res = startLoad_(loadOrder_(), { sources: sources, sample: true, force: true });
  // A message box would hold a run started from the editor until someone found it in the Sheet and closed it.
  const said = res.message + (res.done ? '' : ' The template is ready when Data Hub › Load status says no load is in progress.');
  console.log(said);
  try { toast_(said); } catch (e) { /* no Sheet open */ }
  return res;
}

/**
 * For the template's owner: start the template over in the same Sheet, so its "make a copy" link keeps working.
 * Run it from the Apps Script editor after replacing the code. It deletes every tab, then builds them again with the
 * made-up sample data from GitHub. It refuses to run in a workbook that has loaded real data.
 */
function rebuildTemplate() {
  const ss = hub_(), st = ss.getSheetByName('Settings');
  const row = st ? st.getDataRange().getValues().filter(r => r[0] === 'Sample data loaded')[0] : null;
  const sample = !!row && /^y/i.test(String(row[1]));
  // A rebuild that stopped part way leaves Settings at its defaults but no data, so it can simply be run again.
  const data = ['Awards', 'Submissions', 'Expenditures'].some(n => { const sh = ss.getSheetByName(n); return !!sh && sh.getLastRow() > 1; });
  if (data && !sample) throw new Error('This workbook has loaded real data, so it was not rebuilt. Run this only in the template.');
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  PropertiesService.getScriptProperties().deleteAllProperties();
  retry_(() => ss.getNamedRanges().forEach(n => n.remove()));
  const keep = 'Rebuilding';
  retry_(() => { if (!ss.getSheetByName(keep)) ss.insertSheet(keep); });
  // Formula tabs go before the data tabs they read: deleting the data first makes Google recalculate every formula.
  const rank = n => (/^DASH_/.test(n) ? 0 : /^(Checks|Monthly Summary|Data Quality)$/.test(n) ? 1 : n === 'Award Summary' ? 2 : /^(Expenditures|Cost Share)$/.test(n) ? 3 : 4);
  const names = ss.getSheets().map(sh => sh.getName()).filter(n => n !== keep).sort((a, b) => rank(a) - rank(b));
  names.forEach(n => retry_(() => { const sh = ss.getSheetByName(n); if (sh) ss.deleteSheet(sh); }));
  retry_(() => ss.getSheetByName(keep).setName('Sheet1')); // buildTabs_ removes it once the real tabs exist
  console.log('Old tabs removed. Building the new ones.');
  return buildTemplate();
}

/** Run a change to the Sheet and make sure Google has applied it; when Google's service fails, wait and try again. */
function retry_(fn) {
  for (let i = 1; ; i++) {
    try { const out = fn(); SpreadsheetApp.flush(); return out; }
    catch (e) {
      if (i >= 5 || !/Service (Spreadsheets|error)|timed out|internal error|server error|try again/i.test(e.message)) throw e;
      console.log('Google was busy (' + e.message + '). Trying again.');
      Utilities.sleep(5000 * i);
    }
  }
}

/**
 * Create any missing tab, in template order, with its starting contents. Existing tabs keep what people typed:
 * only missing tabs (and missing setting rows) are added, so this is also "repair my workbook".
 */
function buildTabs_(opts) {
  opts = opts || {};
  const ss = hub_();
  const presetIds = {};
  Engine.presets.PRESETS.forEach(p => { if (!presetIds[p.dataset]) presetIds[p.dataset] = p.id; });
  Engine.template.TABS.forEach((t, i) => {
    let sh = ss.getSheetByName(t.name);
    const isNew = !sh;
    if (isNew) sh = retry_(() => ss.getSheetByName(t.name) || ss.insertSheet(t.name, Math.min(i, ss.getSheets().length)));
    if (isNew) retry_(() => fillTab_(sh, t, presetIds));
    sh.setTabColor(t.kind === 'config' ? STYLE.CONFIG_TAB : t.kind === 'data' ? STYLE.DATA_TAB : t.kind === 'guide' ? STYLE.GUIDE_TAB : STYLE.DERIVED_TAB);
    if (t.hidden) sh.hideSheet();
  });
  // Remove the blank first sheet of a new spreadsheet.
  ss.getSheets().forEach(sh => { if (/^(Sheet1|Feuille 1|Hoja 1|Tabelle1)$/.test(sh.getName()) && sh.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sh); });
  rebuildDerived_();
  refreshStartHere_();
  ss.setActiveSheet(ss.getSheetByName('Start Here'));
  log_('Set up', 'Tabs checked and created where missing.', 'OK');
}

function fillTab_(sh, t, presetIds) {
  const cfg = () => readConfig_();
  switch (t.name) {
    case 'Settings': {
      const planned = Engine.workbook.settingsSheet(Engine.settings.parse([]), 'google');
      writeSettingsLists_(planned);
      styleHeader_(sh, 4);
      sh.setColumnWidth(1, 240); sh.setColumnWidth(2, 260); sh.setColumnWidth(3, 520); sh.setColumnWidth(4, 130);
      sh.getRange('C:C').setWrap(true);
      break;
    }
    case 'Data Dictionary': {
      const fields = Engine.dictionary.templateRows(presetIds);
      const rows = [[IO.SECTION_FIELDS]].concat(fields).concat([[''], ['Notes']]).concat([Engine.template.NOTE_HEADERS]).concat(Engine.template.NOTES);
      writeGrid_(sh, rows);
      [1, fields.length + 3].forEach(r => {
        sh.getRange(r, 1).setFontWeight('bold').setFontSize(13);
        sh.getRange(r + 1, 1, 1, 12).setBackground(STYLE.HEADER_BG).setFontColor(STYLE.HEADER_FG).setFontWeight('bold');
      });
      sh.setFrozenRows(0);
      sh.setColumnWidth(1, 110); sh.setColumnWidth(2, 170); sh.setColumnWidth(3, 260); sh.setColumnWidth(6, 320); sh.setColumnWidth(7, 360);
      break;
    }
    case 'Measures':
      writeGrid_(sh, Engine.measures.templateRows()); styleHeader_(sh, Engine.measures.HEADERS.length);
      sh.setColumnWidth(2, 220); sh.setColumnWidth(6, 280); sh.setColumnWidth(10, 380);
      break;
    case 'Charts':
      writeGrid_(sh, typeof Engine.pages !== 'undefined' ? Engine.pages.chartRows() : [Engine.template.CHART_HEADERS]);
      styleHeader_(sh, Engine.template.CHART_HEADERS.length);
      break;
    case 'Start Here':
      sh.setColumnWidth(1, 900);
      break;
    case 'Year-End Snapshots':
      writeGrid_(sh, [Engine.snapshots.HEADERS]); styleHeader_(sh, Engine.snapshots.HEADERS.length);
      sh.getRange('A:Z').setNumberFormat('General');
      sh.setColumnWidth(2, 150); sh.setColumnWidth(4, 260); sh.setColumnWidth(7, 280);
      break;
    case 'Org Map Additions':
      writeGrid_(sh, [Engine.hierarchy.HEAD]); styleHeader_(sh, 4);
      sh.setColumnWidth(2, 420); sh.setColumnWidth(4, 320);
      break;
    default: {
      const ds = Engine.model.dataset(t.name);
      if (ds) {
        const h = Engine.dictionary.headers(Engine.dictionary.parse(Engine.dictionary.templateRows(presetIds)), ds.id);
        writeGrid_(sh, [h]); styleHeader_(sh, h.length);
      }
    }
  }
}

function writeGrid_(sh, rows) {
  const w = rows.reduce((m, r) => Math.max(m, r.length), 1);
  const grid = rows.map(r => { const o = r.slice(); while (o.length < w) o.push(''); return o.map(v => (v === undefined || v === null ? '' : v)); });
  // Formula templates start with "=" but are text here: store them as text.
  sh.getRange(1, 1, grid.length, w).setNumberFormat('@').setValues(grid.map(r => r.map(v => (typeof v === 'string' && v.charAt(0) === '=' ? "'" + v : v))));
}

function styleHeader_(sh, n) {
  sh.getRange(1, 1, 1, n).setBackground(STYLE.HEADER_BG).setFontColor(STYLE.HEADER_FG).setFontWeight('bold');
  sh.setFrozenRows(1);
}

/** Rewrite the Start Here tab from the current settings and status. */
function refreshStartHere_() {
  const sh = sheet_('Start Here', true);
  const cfg = readConfig_();
  const props = PropertiesService.getScriptProperties();
  const checks = values_(TAB.CHECKS).slice(1).map(r => r[4]);
  const fails = checks.filter(s => s === 'FAIL').length, reviews = checks.filter(s => s === 'REVIEW').length;
  const s = cfg.settings;
  const triggers = ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction());
  const info = { dataThrough: props.getProperty('DATA_THROUGH') || '', lastLoad: (props.getProperty('LAST_LOAD') || '').slice(0, 16).replace('T', ' '),
    checks: checks.length ? (fails ? fails + ' FAIL' : '') + (fails && reviews ? ', ' : '') + (reviews ? reviews + ' REVIEW' : '') || 'all PASS' : '',
    refreshHour: s.refreshHour, aiCopyUrl: s.aiCopyFile || '', update: typeof updateAvailable_ === 'function' ? updateAvailable_() : '',
    setup: {
      branding: !!s.institutionName && s.institutionName !== 'Example University',
      fiscal: !!props.getProperty('SETUP_FISCAL') || !s.sampleData && !!props.getProperty('LAST_LOAD'),
      folder: !!String(s.dataFolder || '').trim(),
      statuses: !s.sampleData && Math.max(0, values_('Statuses').length - 1) > 0,
      orgMap: Math.max(0, values_('Org Map').length - 1) > 0 && !s.sampleData,
      loaded: !!props.getProperty('LAST_LOAD') && !s.sampleData,
      schedule: triggers.indexOf('dailyLoad') >= 0,
      dashboard: !!String(s.dashboardUrl || '').trim(),
      aiCopy: !!String(s.aiCopyFile || '').trim(),
      assistant: /^https:\/\//.test(String(s.assistantUrl || ''))
    } };
  const rows = Engine.template.startHere(cfg.settings, info);
  sh.clearContents();
  sh.getRange(1, 1, rows.length, 1).setValues(rows.map(r => [r[0]])).setWrap(true).setFontSize(11).setFontWeight('normal').setBackground(null).setFontColor('#1f1d2b');
  rows.forEach((r, i) => {
    const c = sh.getRange(i + 1, 1);
    if (r[1] === 'title') c.setFontSize(22).setFontWeight('bold').setFontColor(cfg.settings.brandColor || STYLE.HEADER_BG);
    else if (r[1] === 'h') c.setFontSize(14).setFontWeight('bold');
    else if (r[1] === 'small') c.setFontSize(10).setFontColor('#5b5870');
    else if (r[1] === 'note') c.setBackground('#fbf6df');
    else if (r[1] === 'h2') c.setFontWeight('bold');
    else if (r[1] === 'ok') c.setFontColor('#1d5c52');
    else if (r[1] === 'todo') c.setFontColor('#6b5f1d');
  });
  sh.setColumnWidth(1, 900);
}

/* ------------------------------------------------------------------ */
/* The Set up panel                                                    */
/* ------------------------------------------------------------------ */

function showSetupPanel_() {
  const html = HtmlService.createTemplateFromFile('SetupPanel').evaluate().setTitle('Data Hub · Set up').setWidth(900).setHeight(740);
  SpreadsheetApp.getUi().showModalDialog(html, 'Data Hub · Set up');
}

/** Everything the panel shows. */
function setupState() {
  const ss = hub_();
  if (!ss.getSheetByName('Settings')) buildTabs_({});
  const cfg = readConfig_();
  const s = cfg.settings;
  const job = readJob_();
  const triggers = ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction());
  const orgRows = Math.max(0, values_('Org Map').length - 1);
  const props = PropertiesService.getScriptProperties();
  return {
    version: Engine.VERSION,
    settings: {
      institutionName: s.institutionName, officeName: s.officeName, contact: s.contact, logoUrl: s.logoUrl, brandColor: s.brandColor, accentColor: s.accentColor,
      currentYearColor: s.currentYearColor, fyStartMonth: s.fyStartMonth, firstFiscalYear: s.firstFiscalYearAuto ? 'Auto' : s.firstFiscalYear, asOf: s.asOf ? Engine.util.iso(s.asOf) : 'Today', yearsShown: s.yearsShown,
      dataFolder: s.dataFolder, refreshHour: s.refreshHour, dashboardUrl: s.dashboardUrl, assistantUrl: s.assistantUrl, sampleData: s.sampleData,
      idParts: s.idParts, idLength: s.idLength, businessDays: s.businessDays, holidays: (s.holidays || []).join(', '), historyFile: s.historyCurrentOnly ? 'Current status only' : 'Full history',
      datasets: Engine.model.DATASETS.filter(d => !d.from).map(d => ({ id: d.id, tab: d.tab, optional: !!d.optional || !!d.derivable, file: s['file_' + d.id], folder: s['folder_' + d.id], preset: s['preset_' + d.id] }))
    },
    presets: Engine.presets.PRESETS.map(p => ({ id: p.id, dataset: p.dataset, label: p.label })),
    yearColors: Engine.template.yearColors(s.currentYearColor, s.yearsShown || 5),
    orgRows: orgRows,
    load: job ? { running: true, progress: progress_(job), step: job.steps[job.i] } : { running: false, last: props.getProperty('LAST_LOAD') || '' },
    schedule: triggers.indexOf('dailyLoad') >= 0,
    dataThrough: props.getProperty('DATA_THROUGH') || '',
    checks: values_(TAB.CHECKS).slice(1).map(r => ({ id: r[0], name: r[1], result: r[2], status: r[4] })).filter(c => c.status && c.status !== 'PASS' && c.status !== 'INFO'),
    email: (() => { try { return Session.getActiveUser().getEmail(); } catch (e) { return ''; } })()
  };
}

/**
 * Save settings from the panel. values: { settingId: value } and datasets: [{id, file, folder, preset}].
 * Rebuilds the derived tabs when a setting that formulas use changed.
 */
function saveSetupSettings(values, datasets) {
  const before = readConfig_().settings;
  const byId = Engine.settings.byId;
  Object.keys(values || {}).forEach(id => {
    const d = byId[id];
    if (!d) return;
    let v = values[id];
    if (d.type === 'color' && String(v || '').trim()) {
      const c = Engine.colors.parse(v);
      if (c && c.pantone) throw new Error(d.name + ': Pantone colors are print inks with no single screen equivalent. Use the HEX or RGB value your brand guide lists beside the Pantone number.');
      if (!c) throw new Error(d.name + ' must be a HEX value such as #0033A0, or RGB such as 0, 51, 160.');
      v = c;
    }
    if (id === 'fyStartMonth' && [1, 7, 10].indexOf(Number(v)) < 0) throw new Error('The fiscal year must start in January, July or October.');
    if (d.type === 'yesno') v = v === true || /^y/i.test(String(v)) ? 'Yes' : 'No';
    setSetting_(d.name, v);
  });
  (datasets || []).forEach(x => {
    const tab = Engine.model.dataset(x.id).tab;
    if (x.file !== undefined) setSetting_(tab + ' file name contains', x.file);
    if (x.folder !== undefined) setSetting_(tab + ' folder', x.folder);
    if (x.preset !== undefined) setSetting_(tab + ' preset', x.preset);
  });
  if (values && ('fyStartMonth' in values || 'firstFiscalYear' in values)) PropertiesService.getScriptProperties().setProperty('SETUP_FISCAL', '1');
  const after = readConfig_().settings;
  const formulaSettings = ['fyStartMonth', 'firstFiscalYear', 'yearsShown', 'asOf', 'idParts', 'idLength'];
  if (formulaSettings.some(k => String(before[k]) !== String(after[k]))) rebuildDerived_();
  if (['businessDays', 'holidays', 'fyStartMonth', 'asOf'].some(k => String(before[k]) !== String(after[k])) && tabRows_('Status History').rows.length) processStatus_(readConfig_());
  if (Number(before.refreshHour) !== Number(after.refreshHour) && ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'dailyLoad')) setSchedule_(after.refreshHour);
  refreshStartHere_();
  log_('Set up', 'Settings saved: ' + Object.keys(values || {}).concat((datasets || []).map(x => x.id + ' source')).join(', '), 'OK');
  return setupState();
}

/**
 * Show how a numbering choice reads this institution's own IDs: each ID with the base number it would share.
 * Uses the loaded Submissions, or the newest Submissions export when only sample data is loaded.
 */
function previewIds(parts, length) {
  const s = readConfig_().settings, ids = {};
  let rows = s.sampleData ? { header: [], rows: [] } : tabRows_('Submissions');
  if (!rows.rows.length && s.dataFolder) {
    const f = findExport_('submissions', s);
    if (f) rows = exportRows_('submissions', { id: f.getId(), name: f.getName() }, { cfg: readConfig_(), cache: {} });
  }
  const c = rows.header.indexOf('Proposal ID'), rule = { parts: Math.max(0, Math.min(3, Number(parts) || 0)), length: Math.max(0, Number(length) || 0) }, bases = {};
  rows.rows.forEach(r => { const id = String(r[c] || '').trim(); if (id) ids[id] = Engine.util.baseId(id, rule); });
  const all = Object.keys(ids);
  all.forEach(id => { (bases[ids[id]] = bases[ids[id]] || []).push(id); });
  const shared = Object.keys(bases).filter(b => bases[b].length > 1).sort((a, b) => bases[b].length - bases[a].length);
  const show = shared.slice(0, 3).reduce((o, b) => o.concat(bases[b].slice(0, 3)), []).concat(all.slice(0, 3));
  return { total: all.length, bases: Object.keys(bases).length, largest: shared.length ? { base: shared[0], n: bases[shared[0]].length } : null, examples: show.slice(0, 8).map(id => ({ id, base: ids[id] })) };
}

/** List the exports folder and say which file each dataset would load, with its preset and missing columns. */
function scanExportsFolder(folder) {
  const cfg = readConfig_();
  const s = cfg.settings;
  const id = folderId_(folder || s.dataFolder);
  if (!id) return { error: 'Paste the link of the Drive folder where your exports land.' };
  let it;
  try { it = DriveApp.getFolderById(id).getFiles(); } catch (e) { return { error: 'Cannot open that folder (' + e.message + '). Check the link and that you can open it in Drive.' }; }
  const files = [];
  while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) files.push(f); }
  files.sort((a, b) => b.getLastUpdated() - a.getLastUpdated());
  const list = files.map(f => ({ name: f.getName(), updated: f.getLastUpdated(), file: f, headers: null }));
  // Read the header row of the newest match for each dataset (a few files only).
  const scan0 = Engine.template.scan(list.map(f => ({ name: f.name, updated: f.updated, headers: null })), s);
  scan0.forEach(r => {
    if (!r.file) return;
    const f = list.find(x => x.name === r.file);
    try { f.headers = headerRow_(f.file, r.dataset, s); } catch (e) { f.error = e.message; }
  });
  const result = Engine.template.scan(list.map(f => ({ name: f.name, updated: f.updated, headers: f.headers })), s);
  return { folderName: DriveApp.getFolderById(id).getName(), files: list.slice(0, 40).map(f => ({ name: f.name, updated: Utilities.formatDate(f.updated, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm') })), datasets: result };
}

/** The first row of an export file (CSV read in part; spreadsheets opened). */
function headerRow_(file, id, settings) {
  const type = file.getMimeType();
  if (type === MimeType.CSV || /\.csv$/i.test(file.getName()) || type === 'text/plain') {
    const text = file.getBlob().getDataAsString('UTF-8').slice(0, 20000).replace(/^\ufeff/, '');
    return Utilities.parseCsv(text.split(/\r?\n/)[0])[0];
  }
  const rows = readExport_(file, tabFor_(id, settings));
  const tree = id === 'orgmap' ? Engine.hierarchy.toOrgMap(rows, settings.collegeLevel) : null;
  return tree ? tree[0] : rows[0];
}

/** Start the first (or a full) load from the panel. */
function setupStartLoad() { return startLoad_(loadOrder_()); }

/** Progress for the panel's poll. Nudges a waiting job along if its trigger has not fired yet. */
function setupLoadProgress() {
  const job = readJob_();
  if (!job) return { running: false, last: PropertiesService.getScriptProperties().getProperty('LAST_LOAD') || '', log: values_(TAB.LOG).slice(-3) };
  return { running: true, progress: progress_(job), step: job.steps[job.i], notes: job.notes.slice(-4) };
}

/** Turn the morning refresh on at the Settings hour (or off). */
function setupSchedule(on) {
  const s = readConfig_().settings;
  if (on) setSchedule_(s.refreshHour); else ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'dailyLoad').forEach(t => ScriptApp.deleteTrigger(t));
  log_('Set up', 'Morning refresh ' + (on ? 'on at ' + s.refreshHour + ':00' : 'off'), 'OK');
  refreshStartHere_();
  return setupState();
}

/** Logo preview: a public URL, or a Drive file ID turned into a viewable link. */
/** A Drive file ID in a logo link, or ''. */
function logoDriveId_(v) {
  const s = String(v || '').trim();
  if (!s || (/^https?:\/\//.test(s) && !/drive\.google\.com|docs\.google\.com/.test(s))) return '';
  const m = /\/d\/([\w-]+)/.exec(s) || /[?&]id=([\w-]+)/.exec(s) || /^([\w-]{20,})$/.exec(s);
  return m ? m[1] : '';
}

/**
 * The logo as the page can show it. A Drive file comes back as the file itself (a data: link), because Drive's
 * thumbnails fill transparent areas with black. Very large files fall back to the thumbnail.
 */
function logoPreviewUrl(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  const id = logoDriveId_(s);
  if (!id) return s;
  try {
    const blob = DriveApp.getFileById(id).getBlob();
    const bytes = blob.getBytes();
    if (bytes.length <= 1500000) return 'data:' + (blob.getContentType() || 'image/png') + ';base64,' + Utilities.base64Encode(bytes);
  } catch (e) { /* not readable by the script: use the thumbnail */ }
  return 'https://drive.google.com/thumbnail?id=' + id + '&sz=w200';
}

/** Color advice for the panel: readability of white text on the brand color, and the chart palette with its reasons. */
function colorAdvice(brand, accent, current) {
  const C = Engine.colors, read = v => { const c = C.parse(v); return typeof c === 'string' ? c : ''; };
  const b = read(brand) || '#332288', a = read(accent), cur = read(current) || b;
  const pal = C.palette(b, a);
  const contrast = Engine.template.contrast(b, '#ffffff');
  return { brand: b, accent: a, contrast: Math.round(contrast * 10) / 10, ok: contrast >= 4.5, palette: pal.palette, usesAccent: pal.usesAccent,
    notes: pal.notes, tints: Engine.template.yearColors(cur, readConfig_().settings.yearsShown || 5),
    pantone: [brand, accent, current].some(v => { const c = C.parse(v); return c && c.pantone; }) };
}

/** HtmlService include helper. */
function include_(name) { return HtmlService.createHtmlOutputFromFile(name).getContent(); }
