// Built from src/google/SheetIO.gs by tools/build.js. Edit the source, not this file.
/**
 * SheetIO.gs — the Google layer: reads the Sheet's configuration tabs, loads exports from Drive,
 * and writes the engine's workbook plan into the Sheet.
 *
 * All rules live in Engine.gs (platform-neutral). This file only moves values in and out of Google.
 */

const TAB = {
  START: 'Start Here', SETTINGS: 'Settings', DICTIONARY: 'Data Dictionary', MEASURES: 'Measures', CHARTS: 'Charts', CHECKS: 'Checks',
  AWARD_SUMMARY: 'Award Summary', MONTHLY: 'Monthly Summary', QUALITY: 'Data Quality', ADDITIONS: 'Org Map Additions', LOG: 'Log', TRACKING: 'Status Tracking', FINISHED: 'Finished Times', SNAPSHOTS: 'Year-End Snapshots'
};
const IO = {
  WRITE_CHUNK: 20000,      // rows per setValues call
  FORMULA_CHUNK: 5000,     // rows per setFormulas call
  DROP_TOLERANCE: 0.5,     // refuse a load with less than half the rows now loaded (a cut-off export)
  SECTION_FIELDS: 'Fields'
};

/* ------------------------------------------------------------------ */
/* The spreadsheet                                                     */
/* ------------------------------------------------------------------ */

/** The Data Hub spreadsheet (bound; its ID is remembered for the web app). */
function hub_() {
  const props = PropertiesService.getScriptProperties();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) {
    if (props.getProperty('HUB_ID') !== ss.getId()) props.setProperty('HUB_ID', ss.getId());
    return ss;
  }
  const id = props.getProperty('HUB_ID');
  if (!id) throw new Error('Open the Data Hub Sheet once and choose any Data Hub menu item, so the dashboard can find it.');
  return SpreadsheetApp.openById(id);
}

function sheet_(name, create) {
  const ss = hub_();
  let sh = ss.getSheetByName(name);
  if (!sh && create) sh = ss.insertSheet(name, ss.getSheets().length); // new tabs go at the end, not after the open tab
  if (!sh) throw new Error('Tab "' + name + '" not found. Run Data Hub › Set up to rebuild missing tabs.');
  return sh;
}

function values_(name) {
  const sh = hub_().getSheetByName(name);
  if (!sh || sh.getLastRow() < 1) return [];
  return sh.getDataRange().getValues();
}

/* ------------------------------------------------------------------ */
/* Configuration                                                       */
/* ------------------------------------------------------------------ */

/**
 * The Data Dictionary tab holds sections, each starting with a title row in column A
 * ("Fields", "Notes"), then a header row, then rows until a blank row.
 */
function section_(rows, title) {
  const i = rows.findIndex(r => String(r[0]).trim().toLowerCase() === title.toLowerCase() && r.slice(1).every(v => v === ''));
  if (i < 0) return null;
  const out = [];
  for (let k = i + 1; k < rows.length; k++) {
    if (rows[k].every(v => v === '')) break;
    out.push(rows[k]);
  }
  return out;
}

/** Everything the engine needs, read from the Sheet. */
function readConfig_() {
  const settings = Engine.settings.parse(values_(TAB.SETTINGS));
  const dictRows = values_(TAB.DICTIONARY);
  const fields = section_(dictRows, IO.SECTION_FIELDS) || dictRows;
  // Datasets added on the Data Dictionary join the model before it is read.
  Engine.custom.register(fields.length ? Engine.custom.fromDictionary(fields) : [], settings);
  const config = Engine.dictionary.parse(fields.length ? fields : Engine.dictionary.templateRows({}));
  const mRows = values_(TAB.MEASURES);
  // Built-in measures fill any gaps, so a Measures tab made by an older version still works; rows on the tab win.
  const measures = Object.assign({}, Engine.measures.defaults(), Engine.custom.measures(), mRows.length > 1 ? Engine.measures.parse(mRows) : {});
  Engine.pages.useContext({ chartRows: values_(TAB.CHARTS), measures });
  settings.ownIds = idIndex_().own;
  let wf = null;
  return { settings, config, measures,
    /** The Workflows tab, read only when something needs it (the dashboard reads the configuration on every request). */
    get workflows() { return wf || (wf = Engine.workflows.parse(values_('Workflows').length ? values_('Workflows') : [Engine.workflows.HEADERS], rulesNow_())); } };
}

/** The ID List tab as an index (award number → proposal; proposal IDs that keep their "-" or "."). */
function idIndex_() {
  const v = values_('ID List');
  return Engine.link.index((v[0] || []).map(String), v.slice(1));
}

/** A tab as { header, rows } without blank rows. */
function tabRows_(name) {
  const v = values_(name), rows = v.slice(1).filter(r => r.some(x => x !== ''));
  // The Sheet and the script can be set to different time zones; a date is then read as the Sheet shows it.
  const tz = hub_().getSpreadsheetTimeZone(), here = Session.getScriptTimeZone();
  if (tz !== here) {
    const seen = {};
    rows.forEach(r => r.forEach((x, i) => {
      if (!(x instanceof Date)) return;
      const k = x.getTime();
      if (!seen[k]) { const p = Utilities.formatDate(x, tz, 'yyyy,M,d,H,m,s').split(',').map(Number); seen[k] = new Date(p[0], p[1] - 1, p[2], p[3], p[4], p[5]); }
      r[i] = seen[k];
    }));
  }
  return { header: (v[0] || []).map(String), rows };
}

/** The Statuses and Types tabs as rules. */
function rulesNow_() { return Engine.status.rules(tabRows_('Statuses'), tabRows_('Types')); }

/* ------------------------------------------------------------------ */
/* Writing                                                             */
/* ------------------------------------------------------------------ */

/**
 * Dates go in as Sheets serial numbers built from the calendar day, so the Sheet shows the same day
 * in any time zone (a Date object would be shifted through the Sheet's time zone).
 */
function serial_(d) {
  return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 86400000);
}

/** A date with its time of day as a serial number. */
function serialTime_(d) { return serial_(d) + (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400; }

function cell_(v, isText) {
  if (v instanceof Date) return serial_(v);
  if (v === null || v === undefined) return '';
  if (isText && typeof v === 'string' && v !== '' && /^[=+\-@]/.test(v)) return "'" + v; // never let text become a formula
  return v;
}

/**
 * Write a sheet of the engine's plan: values first (chunked), then formulas (chunked) with a check that
 * every formula landed. Throws if a gap remains, so the caller can restore the previous data.
 * sheet: { name, rows, textCols, dateCols, moneyCols, pctCols, freeze, hidden }
 */
function writeSheet_(sheet) {
  const sh = sheet_(sheet.name, true);
  const rows = sheet.rows;
  const nRows = rows.length, nCols = rows.reduce((m, r) => Math.max(m, r.length), 1);
  // Rewriting a tab that other formulas read (Award Summary feeds 160,000+ expenditure lookups) makes Google
  // recalculate all of them, so a tab that already holds exactly these values and formulas is left alone.
  if (sheetMatches_(sh, rows, nRows, nCols, new Set(sheet.textCols || []))) {
    if (sheet.hidden) sh.hideSheet();
    return sh;
  }
  sh.clearContents();
  if (sh.getMaxRows() < nRows + 1) sh.insertRowsAfter(sh.getMaxRows(), nRows + 1 - sh.getMaxRows());
  if (sh.getMaxColumns() < nCols) sh.insertColumnsAfter(sh.getMaxColumns(), nCols - sh.getMaxColumns());
  const text = new Set(sheet.textCols || []);
  const fmt = (cols, f) => (cols || []).forEach(c => { if (nRows > 1) sh.getRange(2, c, nRows - 1, 1).setNumberFormat(f); });
  fmt(sheet.textCols, '@');
  fmt(sheet.dateCols, 'yyyy-mm-dd');
  fmt(sheet.moneyCols, '#,##0.00');
  fmt(sheet.pctCols, '0.0%');

  // Split into values and formulas (formula cells are written separately so values never overwrite them).
  const formulaCols = {};
  const vals = rows.map((r, i) => {
    const out = new Array(nCols).fill('');
    for (let c = 0; c < nCols; c++) {
      const v = r[c];
      if (typeof v === 'string' && v.charAt(0) === '=' && !text.has(c + 1)) {
        (formulaCols[c + 1] = formulaCols[c + 1] || []).push(i + 1);
      } else out[c] = cell_(v, text.has(c + 1));
    }
    return out;
  });
  for (let i = 0; i < nRows; i += IO.WRITE_CHUNK) {
    const part = vals.slice(i, i + IO.WRITE_CHUNK);
    sh.getRange(1 + i, 1, part.length, nCols).setValues(part);
  }
  Object.keys(formulaCols).forEach(c => writeFormulaColumn_(sh, +c, formulaCols[c], r => rows[r - 1][c - 1]));
  SpreadsheetApp.flush();
  Object.keys(formulaCols).forEach(c => verifyColumn_(sh, +c, formulaCols[c], r => rows[r - 1][c - 1]));
  if (sheet.freeze) sh.setFrozenRows(sheet.freeze);
  if (sheet.hidden) sh.hideSheet();
  return sh;
}

/** Does the tab already hold exactly these rows (formulas compared as text, values as text)? */
function sheetMatches_(sh, rows, nRows, nCols, text) {
  if (sh.getLastRow() !== nRows || sh.getLastColumn() > nCols || nRows === 0) return false;
  const rng = sh.getRange(1, 1, nRows, nCols);
  const f = rng.getFormulas(), v = rng.getValues();
  const norm = x => String(x).replace(/\s+/g, '').toUpperCase();
  for (let r = 0; r < nRows; r++) {
    for (let c = 0; c < nCols; c++) {
      const want = rows[r][c] === undefined || rows[r][c] === null ? '' : rows[r][c];
      if (typeof want === 'string' && want.charAt(0) === '=' && !text.has(c + 1)) {
        if (norm(f[r][c]) !== norm(want)) return false;
      } else {
        if (f[r][c]) return false;
        const got = v[r][c];
        const w = want instanceof Date ? serial_(want) : want;
        const g = got instanceof Date ? serial_(got) : got;
        if (String(g) !== String(w)) return false;
      }
    }
  }
  return true;
}

/** Write the formulas of one column, in runs of consecutive rows. formulaAt(row) gives each row's formula. */
function writeFormulaColumn_(sh, col, rowNums, formulaAt) {
  let start = 0;
  while (start < rowNums.length) {
    let end = start;
    while (end + 1 < rowNums.length && rowNums[end + 1] === rowNums[end] + 1 && end - start + 1 < IO.FORMULA_CHUNK) end++;
    const block = [];
    for (let k = start; k <= end; k++) block.push([formulaAt(rowNums[k])]);
    sh.getRange(rowNums[start], col, block.length, 1).setFormulas(block);
    start = end + 1;
  }
}

/**
 * A very large write can stop part way without an error (seen once at row 48,434 of 161,856).
 * Check every formula cell of the column; rewrite gaps once; if a gap remains, throw.
 */
function verifyColumn_(sh, col, rowNums, formulaAt) {
  if (!rowNums.length) return;
  const first = rowNums[0], last = rowNums[rowNums.length - 1];
  const read = () => sh.getRange(first, col, last - first + 1, 1).getFormulas();
  const got = read();
  const missing = rowNums.filter(r => !got[r - first][0]);
  if (!missing.length) return;
  writeFormulaColumn_(sh, col, missing, formulaAt);
  SpreadsheetApp.flush();
  const again = read();
  const left = rowNums.filter(r => !again[r - first][0]);
  if (left.length) {
    throw new Error(sh.getName() + ': ' + left.length + ' formula cells in column ' + Engine.util.colLetter(col) + ' are empty after writing (first at row ' + left[0] + ').');
  }
}

/** Point the CFG_ named ranges at the Settings cells. */
function writeNames_(names) {
  const ss = hub_();
  const existing = {};
  ss.getNamedRanges().forEach(n => { existing[n.getName()] = n; });
  Object.keys(names).forEach(name => {
    const m = /^(.+)!(.+)$/.exec(names[name]);
    const range = ss.getSheetByName(m[1].replace(/^'|'$/g, '')).getRange(m[2].replace(/\$/g, ''));
    if (existing[name]) existing[name].setRange(range); else ss.setNamedRange(name, range);
  });
}

/** Set one Settings value by its name (column A). Adds the row if it is missing. */
function setSetting_(name, value) {
  const sh = sheet_(TAB.SETTINGS, true);
  const n = Math.max(sh.getLastRow(), 1);
  const names = sh.getRange(1, 1, n, 1).getValues().map(r => String(r[0]).trim());
  const i = names.indexOf(name);
  if (i >= 0) sh.getRange(i + 1, 2).setValue(value);
  else sh.appendRow([name, value]);
}

/** Append to the Log tab. */
function log_(action, detail, status, rows) {
  try {
    const sh = sheet_(TAB.LOG, true);
    if (sh.getLastRow() === 0) sh.appendRow(['When', 'Action', 'Detail', 'Status', 'Rows', 'Who']);
    let who = '';
    try { who = Session.getActiveUser().getEmail(); } catch (e) { /* not available to everyone */ }
    sh.appendRow([new Date(), action, String(detail || '').slice(0, 1000), status || 'OK', rows === undefined ? '' : rows, who]);
  } catch (e) {
    console.error('Log write failed: ' + e.message);
  }
}

/* ------------------------------------------------------------------ */
/* Reading exports from Drive                                          */
/* ------------------------------------------------------------------ */

/** Folder ID from a link or an ID. */
function folderId_(v) {
  const s = String(v || '').trim();
  const m = /\/folders\/([\w-]+)/.exec(s) || /[?&]id=([\w-]+)/.exec(s);
  return m ? m[1] : s;
}

/** The dataset's newest export: by the date in the file name, or by when the file last changed (see Engine.files). */
function findExport_(datasetId, settings) {
  const folder = settings['folder_' + datasetId] || settings.dataFolder;
  if (!folder || !Engine.util.nameKey(settings['file_' + datasetId])) return null;
  const it = DriveApp.getFolderById(folderId_(folder)).getFiles();
  const files = [];
  while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) files.push({ name: f.getName(), updated: f.getLastUpdated(), file: f }); }
  const best = Engine.files.newest(Engine.files.matching(datasetId, files, settings));
  return best ? best.file : null;
}

/** The tab of a multi-tab file a dataset is read from ('' = the first). */
function tabFor_(datasetId, settings) { return settings['tab_' + datasetId] || ''; }

/** Header row and data rows of a CSV, Excel or Google Sheets file. */
function readExport_(file, tabName, mustHaveTab) {
  const type = file.getMimeType();
  const read = ss => {
    const sh = tabName && ss.getSheetByName(tabName);
    if (!sh && mustHaveTab) throw new Error(file.getName() + ' has no tab named "' + tabName + '".');
    return (sh || ss.getSheets()[0]).getDataRange().getValues();
  };
  if (type === MimeType.GOOGLE_SHEETS) return read(SpreadsheetApp.openById(file.getId()));
  if (type === MimeType.MICROSOFT_EXCEL || type === MimeType.MICROSOFT_EXCEL_LEGACY || /\.xlsx?$/i.test(file.getName())) {
    // Convert a copy to a Google Sheet (needs the Drive advanced service), read it, then delete the copy.
    const copy = Drive.Files.copy({ title: 'tmp ' + file.getName(), mimeType: MimeType.GOOGLE_SHEETS }, file.getId());
    try { return read(SpreadsheetApp.openById(copy.id)); }
    finally { DriveApp.getFileById(copy.id).setTrashed(true); }
  }
  if (type === MimeType.ZIP || type === 'application/x-zip-compressed' || /\.zip$/i.test(file.getName())) {
    // A zipped export: read the first CSV inside (large exports are often zipped to save space).
    const parts = Utilities.unzip(file.getBlob());
    const csv = parts.filter(b => /\.csv$/i.test(b.getName()))[0] || parts[0];
    if (!csv) throw new Error(file.getName() + ' is an empty zip file.');
    return Utilities.parseCsv(csv.getDataAsString('UTF-8').replace(/^\ufeff/, ''));
  }
  if (mustHaveTab && tabName !== 'Statuses') throw new Error(file.getName() + ' must be a spreadsheet with the tabs Statuses, Types and Workflows, such as a Google Sheet made from Statuses template.xlsx. A CSV holds only one tab.');
  let text = file.getBlob().getDataAsString('UTF-8').replace(/^\ufeff/, '');
  return Utilities.parseCsv(text);
}

/* ------------------------------------------------------------------ */
/* Loading: a resumable job                                            */
/* ------------------------------------------------------------------ */

/*
 * Apps Script stops any run after 6 minutes, and a large expenditure export takes longer than that to write.
 * So a load is a JOB of small steps saved in Script Properties. Each run works for about 4½ minutes, saves
 * where it got to, and sets a one-off trigger to carry on a minute later. Before a data tab is replaced it is
 * copied to a hidden backup tab; if any step fails, the backup is put back and the job stops with the reason.
 */
const JOB = { KEY: 'JOB', BUDGET_MS: 270000, HANDLER: 'continueJob', WATCHDOG_MS: 7 * 60 * 1000, HEAVY_START_MS: 60000 };
/** Steps that can take minutes on a large workbook: each starts in a fresh run so it has the whole time limit. */
const HEAVY_STEPS = ['derived', 'status', 'quality', 'verify', 'aicopy'];
/** The three tabs of the Statuses document, always loaded together. */
const STATUS_DOC = ['statuses', 'types', 'wfsteps'];

/**
 * The datasets a load needs besides the ones asked for. Awards and Submissions carry the rules and statuses that apply to
 * them, so they follow the Statuses document and Status History; a history the Data Hub builds itself follows them.
 */
function withDependents_(ids, opts) {
  const has = x => x.some(id => ids.indexOf(id) >= 0), out = ids.slice(), auto = {};
  const add = id => { if (out.indexOf(id) < 0) { out.push(id); auto[id] = true; } };
  const touches = has(STATUS_DOC.concat(['history', 'awards', 'submissions']));
  if (touches && (has(STATUS_DOC) || opts.replacingSample || tabRows_('Statuses').rows.length === 0)) STATUS_DOC.forEach(add);
  if (touches) ['history', 'awards', 'submissions'].forEach(add);
  const order = loadOrder_();
  const at = id => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  return { ids: out.sort((a, b) => at(a) - at(b)), auto };
}

/** Start loading the given datasets (ids) from their export files. Returns the job's first progress report. */
function startLoad_(datasetIds, opts) {
  opts = opts || {};
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error('Another load or refresh is running. Try again in a few minutes.');
  try {
    if (readJob_()) throw new Error('A load is already in progress (see Data Hub › Load status). Wait for it, or choose "Cancel load".');
    const cfg = readConfig_();
    const steps = [];
    const files = {};
    const replacingSample = cfg.settings.sampleData && !opts.sample && !opts.refreshOnly;
    if (replacingSample) steps.push({ kind: 'clearSample' });
    // With no Projects export, Projects is worked out from Expenditures, Awards and the ID List, and follows any of them.
    const sourceOf = id => (opts.sources && opts.sources[id] ? opts.sources[id] : (f => f && { id: f.getId(), name: f.getName() })(findExport_(id, cfg.settings)));
    const deriving = !(opts.sources && opts.sources.projects) && !findExport_('projects', cfg.settings);
    const need = withDependents_(datasetIds, { replacingSample });
    datasetIds = need.ids;
    if (deriving && datasetIds.some(id => ['awards', 'expenditures', 'costshare', 'idlist'].indexOf(id) >= 0) && datasetIds.indexOf('projects') < 0) {
      const at = datasetIds.findIndex(id => ['orgmap', 'funds', 'idlist', 'history'].concat(STATUS_DOC).indexOf(id) < 0);
      datasetIds.splice(at < 0 ? datasetIds.length : at, 0, 'projects');
    }
    datasetIds.forEach(id => {
      const ds = Engine.model.dataset(id);
      if (opts.sources && opts.sources[id]) files[id] = opts.sources[id];   // { url, name } (sample data from GitHub)
      else if (id === 'projects' && deriving) {
        const from = { expenditures: sourceOf('expenditures'), awards: sourceOf('awards') };
        if (!from.expenditures || !from.awards) return; // not enough to work Projects out from yet
        files[id] = { derived: from, costshare: sourceOf('costshare') || null, ids: sourceOf('idlist') || null, name: 'Expenditures, Awards and the ID List' };
      }
      else {
        const f = findExport_(id, cfg.settings);
        if (!f && id === 'history') {
          // No Status History export: keep one from the statuses in Awards and Submissions, added to at each load.
          const seen = { awards: sourceOf('awards'), submissions: sourceOf('submissions') };
          if (!seen.awards && !seen.submissions) return;
          files[id] = { observe: seen, name: 'the statuses in Awards and Submissions' };
        } else if (!f && STATUS_DOC.indexOf(id) >= 0) {
          if (!cfg.settings.sampleData && tabRows_('Statuses').rows.length) return; // keep using the version loaded before
          throw new Error('No Statuses document found. The Data Hub needs it to know what counts: copy "Statuses template.xlsx" into the exports folder, fill it in with your own statuses and types, and check "Statuses file name contains" on Settings.');
        } else if (!f) { if (ds.optional || need.auto[id]) return; throw new Error('No ' + ds.tab + ' file found. Check "Exports folder" and "' + ds.tab + ' file name contains" on Settings.'); }
        else {
          files[id] = { id: f.getId(), name: f.getName() };
          if (id === 'history' && cfg.settings.historyCurrentOnly) files[id].current = true;
        }
      }
      steps.push({ kind: 'check', ds: id }, { kind: 'backup', ds: id }, { kind: 'values', ds: id, at: 0 });
      cfg.config.datasets[id].fields.forEach((fd, j) => { if (fd.calc) steps.push({ kind: 'formulas', ds: id, col: j + 1, at: 0 }); });
      steps.push({ kind: 'verify', ds: id });
    });
    steps.push({ kind: 'status' }); // before the dashboard tabs, which list the types and teams it finds
    derivedSteps_(cfg).forEach(st => steps.push(st));
    steps.push({ kind: 'quality' });
    // No AI copy for made-up sample data (the template): it starts with the first load of real exports.
    if (!opts.sample && !(cfg.settings.sampleData && !replacingSample) && !/^n/i.test(String(cfg.settings.aiCopy || 'Yes'))) steps.push({ kind: 'aicopytabs', at: 0 }, { kind: 'aicopy' });
    steps.push({ kind: 'finish' });
    const job = { started: Date.now(), refreshOnly: !!opts.refreshOnly, datasets: Object.keys(files), files: files, force: !!opts.force, sample: !!opts.sample, replacingSample: replacingSample, steps: steps, i: 0, notes: [] };
    saveJob_(job);
    log_(opts.refreshOnly ? 'Refresh started' : 'Load started', Object.keys(files).map(id => Engine.model.dataset(id).tab + ': ' + files[id].name).join(' · '), 'OK');
  } finally { lock.releaseLock(); }
  return runJob_();
}

function readJob_() { const v = PropertiesService.getScriptProperties().getProperty(JOB.KEY); return v ? JSON.parse(v) : null; }
function saveJob_(job) { PropertiesService.getScriptProperties().setProperty(JOB.KEY, JSON.stringify(job)); }
function clearJob_() {
  PropertiesService.getScriptProperties().deleteProperty(JOB.KEY);
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === JOB.HANDLER).forEach(t => ScriptApp.deleteTrigger(t));
}

/** Trigger handler: carry on with the saved job. */
function continueJob() { runJob_(); }

/** Work through the job's steps until done or out of time. Returns { done, progress, message }. */
function runJob_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { done: false, message: 'Another run is working on the load.' };
  const t0 = Date.now();
  let job = readJob_();
  if (!job) { lock.releaseLock(); return { done: true, message: 'No load in progress.' }; }
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === JOB.HANDLER).forEach(t => ScriptApp.deleteTrigger(t));
  // Watchdog: Google ends any run at 6 minutes without warning. A trigger set for 7 minutes from now carries the job
  // on if this run is cut off; a run that ends normally replaces it.
  ScriptApp.newTrigger(JOB.HANDLER).timeBased().after(JOB.WATCHDOG_MS).create();
  job.lastRun = new Date().toISOString();
  saveJob_(job);
  const ctx = { cfg: readConfig_(), cache: {} };
  const yieldNow = () => {
    saveJob_(job);
    ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === JOB.HANDLER).forEach(t => ScriptApp.deleteTrigger(t));
    ScriptApp.newTrigger(JOB.HANDLER).timeBased().after(60 * 1000).create();
    return { done: false, progress: progress_(job), message: 'Still loading (' + progress_(job) + '%). It carries on by itself; you can close the Sheet.' };
  };
  try {
    let worked = false;
    while (job.i < job.steps.length) {
      const step = job.steps[job.i];
      if (worked && Date.now() - t0 > JOB.BUDGET_MS) return yieldNow();
      if (worked && HEAVY_STEPS.indexOf(step.kind) >= 0 && Date.now() - t0 > JOB.HEAVY_START_MS) return yieldNow();
      const finished = runStep_(job, step, ctx, t0);
      worked = true;
      if (finished) job.i++;
      saveJob_(job);
    }
    clearJob_();
    return { done: true, progress: 100, message: (job.copyOnly ? '' : job.refreshOnly ? 'Refresh finished. ' : 'Load finished. ') + job.notes.join(' ') };
  } catch (e) {
    restoreBackups_(job);
    clearJob_();
    log_('Load', 'Stopped: ' + e.message + ' The previous data was put back.', 'FAIL');
    return { done: true, failed: true, message: 'The load stopped: ' + e.message + ' The previous data was put back, so nothing changed.' };
  } finally {
    lock.releaseLock();
  }
}

function progress_(job) {
  return Math.min(99, Math.round(100 * job.i / Math.max(1, job.steps.length)));
}

/** The prepared rows of a dataset for this run (re-read from the export file each run; fast compared with writing). */
function preparedFor_(job, id, ctx) {
  if (ctx.cache[id]) return ctx.cache[id];
  const src = job.files[id], settings = ctx.cfg.settings;
  let p;
  if (STATUS_DOC.indexOf(id) >= 0) p = statusDoc_(job, ctx).docs[id];
  else if (id === 'history') p = historyFor_(job, ctx);
  else if (src.derived) {
    const spend = Engine.link.spending(exportRows_('expenditures', src.derived.expenditures, ctx), src.costshare ? exportRows_('costshare', src.costshare, ctx) : null);
    p = Engine.link.projects(spend, withStatuses_('awards', src.derived.awards, job, ctx), idsFor_(job, src.ids, ctx), ctx.cfg.config, settings, rulesFor_(job, ctx));
  } else if (id === 'awards' || id === 'submissions') p = withStatuses_(id, src, job, ctx);
  else {
    p = exportRows_(id, src, ctx);
    if (id === 'orgmap') p = Engine.link.addDepartments(p, values_(TAB.ADDITIONS));
    if (id === 'projects' && (job.files.idlist || settings.sameIds)) {
      const aw = job.files.awards || (f => f && { id: f.getId(), name: f.getName() })(findExport_('awards', settings));
      if (aw) p = Engine.link.fillProjects(p, exportRows_('awards', aw, ctx), idsFor_(job, job.files.idlist, ctx), settings);
    }
  }
  ctx.cache[id] = p;
  return p;
}

/** One export file read and prepared, as exported (read once a run). */
function exportRows_(id, src, ctx) {
  const key = 'src:' + id;
  if (ctx.cache[key]) return ctx.cache[key];
  let data;
  if (src.url) {
    const res = UrlFetchApp.fetch(src.url, { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error('Could not download ' + src.name + ' (' + res.getResponseCode() + ').');
    data = Utilities.parseCsv(res.getContentText('UTF-8').replace(/^\ufeff/, ''));
  } else {
    data = readExport_(DriveApp.getFileById(src.id), tabFor_(id, ctx.cfg.settings), STATUS_DOC.indexOf(id) >= 0 && !/ \(sample\)$/.test(src.name));
  }
  return (ctx.cache[key] = Engine.load.prepare(id, data[0] || [], data.slice(1), ctx.cfg.config, ctx.cfg.settings));
}

/** The Statuses document being loaded: its three tabs, checked and completed. Returns { docs, problems }. */
function statusDoc_(job, ctx) {
  if (ctx.cache.statusDoc) return ctx.cache.statusDoc;
  const docs = {}, problems = [];
  STATUS_DOC.forEach(id => { docs[id] = exportRows_(id, job.files[id], ctx); docs[id].problems.filter(x => x.level === 'FAIL').forEach(x => problems.push({ level: 'FAIL', message: Engine.model.dataset(id).tab + ' tab: ' + x.message })); });
  if (!problems.length) Engine.status.complete(docs).forEach(x => problems.push(x));
  return (ctx.cache.statusDoc = { docs, problems });
}

/** The rules in force for this load: the document being loaded, or the tabs. */
function rulesFor_(job, ctx) {
  if (ctx.cache.rules) return ctx.cache.rules;
  const d = job.files.statuses ? statusDoc_(job, ctx).docs : null;
  return (ctx.cache.rules = d ? Engine.status.rules(d.statuses, d.types) : rulesNow_());
}

/** Status History for this load: the export, or the one the Data Hub keeps from the statuses it sees. */
function historyFor_(job, ctx) {
  if (ctx.cache.history) return ctx.cache.history;
  const src = job.files.history, cfg = ctx.cfg, day = cfg.settings.asOf || new Date();
  const kept = () => (job.replacingSample || job.sample ? null : tabRows_('Status History'));
  const today = new Date(day.getFullYear(), day.getMonth(), day.getDate()), fields = cfg.config.datasets.history.fields;
  let p;
  if (!src) p = Object.assign({ problems: [], stats: {} }, tabRows_('Status History'));
  else if (src.observe) {
    const one = id => (src.observe[id] ? exportRows_(id, src.observe[id], ctx) : null);
    p = Engine.status.observe(kept(), Engine.link.statusReport(one('awards'), one('submissions')), today, fields);
  } else {
    p = exportRows_('history', src, ctx);
    if (src.current && !p.problems.some(x => x.level === 'FAIL')) {
      const c = n => p.header.indexOf(n);
      p = Engine.status.observe(kept(), p.rows.map(r => ({ id: r[c('Proposal ID')], status: r[c('Status')], sub: r[c('Sub-status')], date: r[c('Status Date')] || '' })), today, fields);
    } else p = Engine.status.tidyHistory(p);
  }
  return (ctx.cache.history = p);
}

/** Awards or Submissions with each row's status and rules filled in from Status History and the Statuses document. */
function withStatuses_(id, src, job, ctx) {
  if (ctx.cache[id]) return ctx.cache[id];
  const h = historyFor_(job, ctx); // first: a history built from the exports' own status columns needs them as exported
  const p = exportRows_(id, src, ctx), hist = ctx.cache.hist || (ctx.cache.hist = Engine.status.index(h, ctx.cfg.settings.asOf)), R = rulesFor_(job, ctx);
  if (!p.problems.some(x => x.level === 'FAIL')) {
    if (id === 'awards') Engine.status.fillAwards(p, hist, R, ctx.cfg.settings.asOf || new Date()); else Engine.status.fillSubmissions(p, hist, R);
  }
  return (ctx.cache[id] = p);
}

/** The ID List as an index: from the file being loaded, or the tab. */
function idsFor_(job, src, ctx) {
  if (job.files.idlist) { const p = preparedFor_(job, 'idlist', ctx); return Engine.link.index(p.header, p.rows); }
  if (src) { const p = exportRows_('idlist', src, ctx); return Engine.link.index(p.header, p.rows); }
  return idIndex_();
}

/**
 * Check the Statuses document before anything is replaced. When it has mistakes and an earlier version is loaded, the
 * load goes on with that version, and Checks says so. Returns false when the document is set aside.
 */
function statusDocCheck_(job, ctx) {
  const props = PropertiesService.getScriptProperties();
  let fails;
  try { fails = statusDoc_(job, ctx).problems.filter(x => x.level === 'FAIL').map(x => x.message); }
  catch (e) { fails = [e.message]; }
  const before = { statuses: tabRows_('Statuses'), types: tabRows_('Types') };
  if (fails.length) {
    const text = 'Statuses document (' + job.files.statuses.name + '): ' + fails.join(' ');
    if (job.replacingSample || job.sample || !before.statuses.rows.length) throw new Error(text);
    job.notes.push('Statuses REVIEW: The new version has mistakes, so the last good version is still in use. ' + text);
    log_('Statuses document', 'Not used; the last good version stays in place. ' + text, 'REVIEW');
    props.setProperty('STATUSES_PROBLEM', text.slice(0, 900));
    STATUS_DOC.forEach(id => { delete job.files[id]; });
    job.datasets = job.datasets.filter(id => STATUS_DOC.indexOf(id) < 0);
    job.steps = job.steps.filter(x => STATUS_DOC.indexOf(x.ds) < 0);
    ctx.cache = {};
    return false;
  }
  props.deleteProperty('STATUSES_PROBLEM');
  const doc = statusDoc_(job, ctx);
  doc.problems.forEach(x => job.notes.push('Statuses ' + x.level + ': ' + x.message));
  if (!job.replacingSample && !job.sample) {
    const ch = Engine.status.changes(before, { statuses: doc.docs.statuses, types: doc.docs.types });
    if (ch.all.length) log_('Statuses document', ch.all.length + ' change(s): ' + ch.all.join('; '), ch.past.length ? 'REVIEW' : 'OK');
    if (ch.past.length) job.notes.push('Statuses REVIEW: ' + ch.past.length + ' rule(s) were changed in place, which changes past numbers too: ' + ch.past.slice(0, 5).join('; ') + '. To keep past numbers, end the old row with "Effective to" and add a new row.');
  }
  return true;
}

function layoutFor_(cfg) {
  const tabs = {};
  Engine.model.DATASETS.forEach(ds => { tabs[ds.tab] = Engine.dictionary.headers(cfg.config, ds.id); });
  tabs[TAB.AWARD_SUMMARY] = Engine.summaries.AWARD_HEADERS;
  tabs[TAB.MONTHLY] = Engine.summaries.MONTHLY_HEADERS;
  tabs[TAB.QUALITY] = ['Unmapped status', 'Records'];
  tabs[TAB.FINISHED] = Engine.workflows.FINISHED_HEADERS;
  return Engine.formulas.layout(tabs);
}

/** Run (part of) one step. Returns true when the step is complete. */
function runStep_(job, step, ctx, t0) {
  const cfg = ctx.cfg;
  const ds = step.ds ? Engine.model.dataset(step.ds) : null;
  switch (step.kind) {
    case 'check': {
      if (step.ds === 'statuses' && !statusDocCheck_(job, ctx)) return false; // its steps were taken out: go on with the next one
      const p = preparedFor_(job, step.ds, ctx);
      const fail = p.problems.filter(x => x.level === 'FAIL');
      if (fail.length) throw new Error(ds.tab + ' (' + job.files[step.ds].name + '): ' + fail.map(x => x.message).join(' '));
      const current = Math.max(0, values_(ds.tab).length - 1);
      if (!job.force && !job.replacingSample && current > 100 && p.rows.length < current * IO.DROP_TOLERANCE) {
        throw new Error(ds.tab + ': the new file has ' + p.rows.length + ' rows but ' + current + ' are loaded now. It may be cut off. ' +
          'If it is right, use Data Hub › Reload one export › Load anyway.');
      }
      job.notes.push(ds.tab + ': ' + p.rows.length + ' rows from ' + job.files[step.ds].name + '.');
      p.problems.forEach(x => job.notes.push(ds.tab + ' ' + x.level + ': ' + x.message));
      return true;
    }
    case 'clearSample': {
      // The first real load: every data tab not in this load is emptied (it held sample rows), and the sample's
      // service-level history and log are cleared.
      Engine.model.DATASETS.forEach(d => {
        if (job.files[d.id]) return;
        const sh = hub_().getSheetByName(d.tab);
        if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, Math.max(1, sh.getLastColumn())).clearContent();
      });
      [TAB.TRACKING, TAB.FINISHED, TAB.SNAPSHOTS].forEach(t => { const sh = hub_().getSheetByName(t); if (sh) sh.clearContents(); });
      const lg = hub_().getSheetByName(TAB.LOG);
      if (lg && lg.getLastRow() > 1) lg.getRange(2, 1, lg.getLastRow() - 1, Math.max(1, lg.getLastColumn())).clearContent();
      job.notes.push('Sample data replaced.');
      return true;
    }
    case 'backup': {
      const sh = hub_().getSheetByName(ds.tab);
      const old = hub_().getSheetByName('_backup ' + ds.tab);
      if (old) hub_().deleteSheet(old);
      if (sh) { const b = sh.copyTo(hub_()); b.setName('_backup ' + ds.tab); b.hideSheet(); }
      return true;
    }
    case 'values': {
      const p = preparedFor_(job, step.ds, ctx);
      const fields = cfg.config.datasets[step.ds].fields;
      const sh = sheet_(ds.tab, true);
      const n = p.rows.length, w = fields.length;
      if (step.at === 0) {
        sh.clearContents();
        if (sh.getMaxRows() < n + 1) sh.insertRowsAfter(sh.getMaxRows(), n + 1 - sh.getMaxRows());
        if (sh.getMaxColumns() < w) sh.insertColumnsAfter(sh.getMaxColumns(), w - sh.getMaxColumns());
        sh.getRange(1, 1, 1, w).setValues([p.header]);
        fields.forEach((f, j) => {
          if (!n) return;
          const fmt = f.type === 'date' ? 'yyyy-mm-dd' : f.type === 'datetime' ? 'yyyy-mm-dd hh:mm' : f.name === 'Amount' ? '#,##0.00' : f.type === 'text' && !f.calc ? '@' : '';
          if (fmt) sh.getRange(2, j + 1, n, 1).setNumberFormat(fmt);
        });
        sh.setFrozenRows(1);
      }
      const src = fields.map((f, j) => (f.calc ? -1 : j)).filter(j => j >= 0);
      const lastSrc = src[src.length - 1] + 1;
      while (step.at < n) {
        if (step.wrote && Date.now() - t0 > JOB.BUDGET_MS) { step.wrote = false; return false; }
        step.wrote = true;
        const part = p.rows.slice(step.at, step.at + IO.WRITE_CHUNK).map(r => r.slice(0, lastSrc).map((v, j) => (fields[j].type === 'datetime' && v instanceof Date ? serialTime_(v) : cell_(v, fields[j].type === 'text'))));
        sh.getRange(2 + step.at, 1, part.length, lastSrc).setValues(part);
        step.at += part.length;
      }
      SpreadsheetApp.flush();
      return true;
    }
    case 'formulas': {
      const p = preparedFor_(job, step.ds, ctx);
      const n = p.rows.length;
      const field = cfg.config.datasets[step.ds].fields[step.col - 1];
      const L = layoutFor_(cfg);
      const sh = sheet_(ds.tab);
      while (step.at < n) {
        if (step.wrote && Date.now() - t0 > JOB.BUDGET_MS) { step.wrote = false; return false; }
        step.wrote = true;
        const len = Math.min(IO.FORMULA_CHUNK, n - step.at);
        const block = [];
        for (let k = 0; k < len; k++) block.push([Engine.formulas.expand(field.formula, ds.tab, 2 + step.at + k, L)]);
        sh.getRange(2 + step.at, step.col, len, 1).setFormulas(block);
        step.at += len;
      }
      return true;
    }
    case 'verify': {
      const p = preparedFor_(job, step.ds, ctx);
      const n = p.rows.length;
      if (!n) return true;
      SpreadsheetApp.flush();
      const sh = sheet_(ds.tab);
      const L = layoutFor_(cfg);
      const rows = [];
      for (let r = 2; r <= n + 1; r++) rows.push(r);
      cfg.config.datasets[step.ds].fields.forEach((f, j) => {
        if (f.calc) verifyColumn_(sh, j + 1, rows, r => Engine.formulas.expand(f.formula, ds.tab, r, L));
      });
      return true;
    }
    case 'derived': {
      if (!step.sheet) {
        // A job saved by an older version has one big "derived" step: split it into one step per tab.
        job.steps.splice.apply(job.steps, [job.i, 1].concat(derivedSteps_(cfg)));
        return false;
      }
      rebuildDerived_(cfg, step.sheet);
      return true;
    }
    case 'status': {
      processStatus_(cfg);
      return true;
    }
    case 'quality': {
      writeQuality_(cfg);
      return true;
    }
    case 'aicopytabs': {
      // The copy's other tabs, one each time this step runs; the job is saved after each, and carries on in a new run when time is short.
      const list = Engine.aicopy.otherTabs().map(o => o.tab), name = list[step.at];
      job.copyTabs = job.copyTabs || [];
      try { if (writeAiCopyTab_(cfg, name)) job.copyTabs.push(name); }
      catch (e) { job.notes.push('AI copy REVIEW: the ' + name + ' tab was not written (' + e.message + ').'); log_('AI copy', name + ': ' + e.message, 'REVIEW'); }
      return ++step.at >= list.length;
    }
    case 'aicopy': {
      if (!job.copyTabs) { job.steps.splice(job.i, 0, { kind: 'aicopytabs', at: 0 }); return false; } // a job saved by an older version
      // A failed AI copy never undoes a good load: note it and carry on.
      try { const r = writeAiCopy_(cfg, job.copyTabs); job.notes.push('AI copy written (' + r.rows + ' rows).'); }
      catch (e) { job.notes.push('AI copy REVIEW: ' + e.message); log_('AI copy', e.message, 'REVIEW'); }
      return true;
    }
    case 'finish': {
      job.datasets.forEach(id => { const b = hub_().getSheetByName('_backup ' + Engine.model.dataset(id).tab); if (b) hub_().deleteSheet(b); });
      if (job.replacingSample) setSetting_('Sample data loaded', 'No');
      if (job.sample) { setSetting_('Sample data loaded', 'Yes'); setSetting_('Exports folder', ''); }
      if (job.copyOnly) { log_('AI copy', job.notes.join(' '), job.notes.some(x => / (REVIEW|FAIL):/.test(x)) ? 'REVIEW' : 'OK'); return true; }
      PropertiesService.getScriptProperties().setProperty('LAST_LOAD', new Date().toISOString());
      if (typeof refreshStartHere_ === 'function') refreshStartHere_();
      clearDashCache_();
      const mins = Math.round((Date.now() - job.started) / 60000);
      // The template ships with an empty log.
      if (job.sample) { const lg = hub_().getSheetByName(TAB.LOG); if (lg && lg.getLastRow() > 1) lg.getRange(2, 1, lg.getLastRow() - 1, Math.max(1, lg.getLastColumn())).clearContent(); }
      else log_(job.refreshOnly ? 'Refresh' : 'Load', 'Finished in ' + mins + ' min. ' + job.notes.join(' '), job.notes.some(x => / (REVIEW|FAIL):/.test(x)) ? 'REVIEW' : 'OK');
      return true;
    }
  }
  throw new Error('Unknown load step ' + step.kind);
}

/** Put back every backup tab of the job. */
function restoreBackups_(job) {
  const ss = hub_();
  (job.datasets || []).forEach(id => {
    const tab = Engine.model.dataset(id).tab;
    const b = ss.getSheetByName('_backup ' + tab);
    if (!b) return;
    const cur = ss.getSheetByName(tab);
    const pos = cur ? cur.getIndex() : ss.getNumSheets();
    if (cur) ss.deleteSheet(cur);
    b.setName(tab);
    b.showSheet();
    ss.setActiveSheet(b);
    ss.moveActiveSheet(pos);
  });
}

/** Cancel a load that is in progress (Data Hub menu). */
function cancelLoad_() {
  const job = readJob_();
  if (!job) return 'No load in progress.';
  restoreBackups_(job);
  clearJob_();
  log_('Load', 'Canceled by a person; previous data put back.', 'REVIEW');
  return 'Load canceled. The previous data was put back.';
}

/**
 * Rewrite the derived tabs from what is in the Sheet now: Settings lists and names, Award Summary,
 * Monthly Summary, Checks and the DASH_ tabs. Data tabs are not touched.
 */
function rebuildDerived_(cfg, only) {
  cfg = cfg || readConfig_();
  const prepared = {};
  // Award Summary needs the Awards rows (Proposal ID and Award Date only).
  if (!only || only === TAB.AWARD_SUMMARY) {
    const aw = values_('Awards');
    cfg.settings.ownIds = idIndex_().own; // the ID List may have been loaded in this same run
    if (aw.length > 1) prepared.awards = { header: aw[0].map(String), rows: aw.slice(1).filter(r => r[0] !== '') };
  }
  const through = latestThrough_();
  const wantDash = !only || /^DASH_/.test(only);
  const plan = Engine.workbook.plan(prepared, cfg.config, cfg.settings, {
    platform: 'google', skipData: true, dataThrough: through, measures: cfg.measures, snapshots: Engine.snapshots.latest(values_(TAB.SNAPSHOTS)),
    statusesProblem: PropertiesService.getScriptProperties().getProperty('STATUSES_PROBLEM') || '',
    dash: wantDash ? dashPages_(cfg).filter(p => !only || 'DASH_' + p.id === only) : [] });
  const props = PropertiesService.getScriptProperties();
  plan.sheets.forEach(s => {
    if (only && s.name !== only) return;
    if (s.name === TAB.SETTINGS) writeSettingsLists_(s);
    else if (s.name !== TAB.QUALITY) writeSheet_(s);
  });
  if (!only || only === TAB.SETTINGS) {
    writeNames_(plan.names);
    ensureChartsTab_();
    ensureMeasuresTab_();
    props.setProperty('DATA_THROUGH', through ? Engine.util.iso(through) : '');
    props.setProperty('CURRENT_FY', String(plan.currentFy));
  }
  // Keep each page's block positions (merged, so one page can be rebuilt on its own).
  const idx = only ? JSON.parse(props.getProperty('DASH_INDEX') || '{}') : {};
  plan.sheets.filter(s => s.index).forEach(s => { idx[s.name] = s.index; });
  if (wantDash) props.setProperty('DASH_INDEX', JSON.stringify(idx));
  return plan;
}

/** The derived tabs in the order they are rebuilt, one load step each. */
function derivedSteps_(cfg) {
  const pages = (typeof Engine.pages === 'undefined' ? [] : Engine.pages.list({})).map(p => 'DASH_' + p.id);
  return [TAB.SETTINGS, TAB.AWARD_SUMMARY, TAB.MONTHLY, TAB.CHECKS].concat(pages).map(name => ({ kind: 'derived', sheet: name }));
}

/** Add any built-in measure missing from the Measures tab (new in this version), below the existing rows. */
function ensureMeasuresTab_() {
  const sh = sheet_(TAB.MEASURES, true);
  const have = values_(TAB.MEASURES);
  const rows = Engine.measures.templateRows();
  if (have.length < 2) {
    rows.push.apply(rows, Engine.custom.measureRows());
    sh.getRange(1, 1, rows.length, rows[0].length).setNumberFormat('@').setValues(rows.map(r => r.map(v => (typeof v === 'string' && v.charAt(0) === '=' ? "'" + v : v))));
    return;
  }
  const ids = {};
  have.slice(1).forEach(r => { ids[String(r[0]).trim()] = true; });
  const missing = rows.slice(1).concat(Engine.custom.measureRows()).filter(r => !ids[r[0]]);
  if (!missing.length) return;
  sh.getRange(sh.getLastRow() + 1, 1, missing.length, rows[0].length).setNumberFormat('@')
    .setValues(missing.map(r => r.map(v => (typeof v === 'string' && v.charAt(0) === '=' ? "'" + v : v))));
  log_('Upgrade', 'Added measures to the Measures tab: ' + missing.map(r => r[0]).join(', '), 'OK');
}

/** Fill the Charts tab with every chart when it holds only its header (new template, or after an upgrade). */
function ensureChartsTab_() {
  const sh = sheet_(TAB.CHARTS, true);
  if (sh.getLastRow() > 1) {
    // Charts that came with a dataset added on the Data Dictionary get a row, so they can be retitled or switched off.
    const have = {};
    values_(TAB.CHARTS).slice(1).forEach(r => { have[String(r[2]).trim()] = true; });
    const add = Engine.pages.chartRows().slice(1).filter(r => !have[r[2]] && /^x_/.test(String(r[2])));
    if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, add[0].length).setValues(add);
    return;
  }
  const rows = Engine.pages.chartRows();
  sh.clearContents();
  sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  sh.getRange(1, 1, 1, rows[0].length).setBackground('#332288').setFontColor('#ffffff').setFontWeight('bold');
  sh.setFrozenRows(1);
}

/** The latest Award Date, Submission Date or Period in the Sheet. */
function latestThrough_() {
  let best = null;
  [['Awards', 'Award Date'], ['Submissions', 'Submission Date'], ['Expenditures', 'Period'], ['Cost Share', 'Period']].forEach(([tab, f]) => {
    const sh = hub_().getSheetByName(tab);
    if (!sh || sh.getLastRow() < 2) return;
    const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    const c = h.indexOf(f);
    if (c < 0) return;
    sh.getRange(2, c + 1, sh.getLastRow() - 1, 1).getValues().forEach(r => {
      const d = r[0] instanceof Date ? r[0] : null;
      if (d && (!best || d > best)) best = d;
    });
  });
  return best ? new Date(best.getFullYear(), best.getMonth(), best.getDate()) : null;
}

/**
 * Settings are typed by people, so only the internal parts are rewritten: columns A–D in the standard order
 * (keeping every value people typed), the list columns (F onward) and the "Today" row.
 */
function writeSettingsLists_(planned) {
  const sh = sheet_(TAB.SETTINGS, true);
  const have = sh.getLastRow() > 0 ? sh.getRange(1, 1, sh.getLastRow(), 2).getValues() : [];
  const names = have.map(r => String(r[0]).trim());
  const block = planned.rows.map(r => r.slice(0, 4).map(v => (v === undefined || v === null ? '' : v)));
  // Keep what people typed. A row under an old name (such as "Brand colour") counts for its setting when the
  // current name has no row, and is then removed, so the tab never holds two rows for one setting.
  const defOf = n => Engine.settings.defFor(n);
  block.forEach((r, i) => {
    if (i === 0 || !r[0] || String(r[0]).indexOf('Today') === 0) return;
    const k = names.indexOf(String(r[0]));
    if (k >= 0) { r[1] = have[k][1]; return; }
    const d = defOf(r[0]);
    const old = d ? have.findIndex(h => h[0] && defOf(h[0]) === d) : -1;
    if (old >= 0) r[1] = have[old][1];
  });
  const extra = have.filter(r => r[0] && !block.some(b => b[0] === r[0]) && !defOf(r[0]));
  sh.getRange(1, 1, Math.max(sh.getLastRow(), block.length), 4).clearContent();
  sh.getRange(1, 1, block.length, 4).setValues(block.map(r => r.map(v => (v instanceof Date ? serial_(v) : v))));
  if (extra.length) sh.getRange(block.length + 2, 1, extra.length, 2).setValues(extra);
  const t = block.findIndex(r => String(r[0]).indexOf('Today') === 0);
  if (t >= 0) sh.getRange(t + 1, 2).setFormula(block[t][1]).setNumberFormat('yyyy-mm-dd');
  const a = block.findIndex(r => r[0] === Engine.settings.byId.asOf.name);
  if (a >= 0) sh.getRange(a + 1, 2).setNumberFormat('yyyy-mm-dd');
  const width = planned.rows[0].length;
  if (width > 5) {
    sh.getRange(1, 6, 41, width - 5).clearContent();
    sh.getRange(1, 6, 1, width - 5).setValues([planned.rows[0].slice(5, width)]);
    for (let c = 0; c < width - 5; c++) {
      const f = planned.rows[1][5 + c];
      if (f) sh.getRange(2, 6 + c).setFormula(f);
    }
  }
  sh.setFrozenRows(1);
}

/* ------------------------------------------------------------------ */
/* Service levels                                                      */
/* ------------------------------------------------------------------ */

/** Work out Status Tracking and Finished Times from Status History. The same history always gives the same times. */
function processStatus_(cfg) {
  const today = cfg.settings.asOf || new Date(), R = rulesNow_();
  const hist = Engine.status.index(tabRows_('Status History'), cfg.settings.asOf);
  const map = readConfig_().workflows; // the Statuses document may have been loaded in this same run
  const res = Engine.workflows.run(hist, map, R, today, cfg.settings, Engine.workflows.datedTypes(tabRows_('Awards'), tabRows_('Submissions')));
  const put = (name, H, rows, dates) => writeSheet_({ name, rows: [H].concat(rows.map(t => H.map(k => t[k]))), hidden: true, freeze: 1, textCols: [1, 2], dateCols: dates.map(d => H.indexOf(d) + 1) });
  put(TAB.TRACKING, Engine.workflows.TRACK_HEADERS, res.tracking, ['Status Date', 'Area Entered', 'Workflow Entered']);
  put(TAB.FINISHED, Engine.workflows.FINISHED_HEADERS, res.finished, ['Entered', 'Left']);
}

/* ------------------------------------------------------------------ */
/* Year-end snapshots                                                  */
/* ------------------------------------------------------------------ */

/** Save a fiscal year's figures as they stand now, for the university and each college. Returns the number of rows. */
function saveSnapshot_(fy) {
  const cfg = readConfig_(), tabs = {}, colleges = {};
  ['Submissions', 'Awards', 'Expenditures', 'Cost Share'].forEach(t => { tabs[t] = values_(t); });
  const om = tabRows_('Org Map'), c = n => om.header.indexOf(n);
  om.rows.forEach(r => { colleges[String(r[c('College Code')])] = String(r[c('College Name')]); });
  let who = '';
  try { who = Session.getActiveUser().getEmail(); } catch (e) { /* not available to everyone */ }
  const rows = Engine.snapshots.take(fy, cfg.measures, tabs, Object.keys(colleges).sort().map(k => ({ code: k, name: colleges[k] })), new Date(), who);
  const sh = sheet_(TAB.SNAPSHOTS, true);
  if (sh.getLastRow() === 0) sh.appendRow(Engine.snapshots.HEADERS);
  const at = sh.getLastRow() + 1;
  if (sh.getMaxRows() < at + rows.length) sh.insertRowsAfter(sh.getMaxRows(), at + rows.length - sh.getMaxRows());
  sh.getRange(at, 1, rows.length, rows[0].length).setValues(rows.map(r => r.map(v => (v instanceof Date ? serialTime_(v) : v))));
  sh.getRange(at, 2, rows.length, 1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
  log_('Year-end snapshot', 'Saved FY' + fy + ' (' + rows.length + ' figures).', 'OK');
  return rows.length;
}

/** Data Quality: sections side by side, each with a title row and a header row. */
function writeQuality_(cfg) {
  const unmapped = Engine.status.undefinedIn(Engine.status.index(tabRows_('Status History'), cfg.settings.asOf), rulesNow_());
  const tabs = {};
  ['Awards', 'Submissions', 'Expenditures', 'Types', TAB.AWARD_SUMMARY].forEach(t => {
    const v = values_(t);
    if (v.length) tabs[t] = { header: v[0].map(String), rows: v.slice(1) };
  });
  const sections = Engine.checks.dataQuality(tabs, unmapped, cfg.settings);
  // The unmapped-status section goes first so the check can count its column.
  sections.sort((a, b) => (b.headers[0] === 'Unmapped status') - (a.headers[0] === 'Unmapped status'));
  const height = 2 + sections.reduce((m, s) => Math.max(m, s.rows.length), 0);
  const width = sections.reduce((w, s) => w + s.headers.length + 1, 0);
  const grid = [];
  for (let r = 0; r < height; r++) grid.push(new Array(width).fill(''));
  let col = 0;
  sections.forEach(s => {
    grid[0][col] = s.title + (s.rows.length ? ' (' + s.rows.length + ')' : ' (none)');
    s.headers.forEach((h, i) => { grid[1][col + i] = h; });
    s.rows.forEach((r, k) => r.forEach((v, i) => { grid[2 + k][col + i] = v; }));
    col += s.headers.length + 1;
  });
  writeSheet_({ name: TAB.QUALITY, rows: grid, hidden: true, freeze: 2, textCols: [1] });
}

/* ------------------------------------------------------------------ */
/* The AI copy                                                         */
/* ------------------------------------------------------------------ */

/** Write the AI copy now, as a job of its own, so a large one can take more than one 6-minute run. */
function startAiCopy_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error('Another load or refresh is running. Try again in a few minutes.');
  try {
    if (readJob_()) throw new Error('A load is already in progress (see Data Hub › Load status).');
    saveJob_({ started: Date.now(), refreshOnly: true, copyOnly: true, datasets: [], files: {}, steps: [{ kind: 'aicopytabs', at: 0 }, { kind: 'aicopy' }, { kind: 'finish' }], i: 0, notes: [] });
  } finally { lock.releaseLock(); }
  return runJob_();
}

/** Copy one of the Data Hub's other tabs to the AI copy. Returns false when there is nothing on it. */
function writeAiCopyTab_(cfg, name) {
  const summary = name === TAB.AWARD_SUMMARY;
  const grid = Engine.aicopy.otherTab(name, { values: values_(name), config: cfg.config, awards: summary ? values_('Awards') : [], orgMap: summary ? values_('Org Map') : [] });
  if (!grid) return false;
  writeCopyTab_(aiCopyFile_(cfg.settings), name, grid);
  return true;
}

/**
 * Write the values-only AI copy that the Data Hub Assistant answers from: DATA and GUIDE, after the other tabs.
 * others: the other tabs just written (all of them are written here when it is left out). Any other tab in the file is removed.
 * The file sits next to the Data Hub and keeps its ID, so sharing and links survive each morning's rewrite.
 */
function writeAiCopy_(cfg, others) {
  cfg = cfg || readConfig_();
  if (!others) others = Engine.aicopy.otherTabs().map(o => o.tab).filter(name => writeAiCopyTab_(cfg, name));
  const dict = values_(TAB.DICTIONARY);
  const ss = aiCopyFile_(cfg.settings);
  const res = Engine.aicopy.build({
    tabs: { Awards: values_('Awards'), Submissions: values_('Submissions'), Expenditures: values_('Expenditures'), 'Cost Share': values_('Cost Share') },
    orgMap: values_('Org Map'), config: cfg.config, measures: cfg.measures, settings: cfg.settings,
    notes: (section_(dict, 'Notes') || []).slice(1), checks: values_(TAB.CHECKS), monthly: values_(TAB.MONTHLY), madeAt: new Date(),
    others: others.map(name => { const sh = ss.getSheetByName(name); return { tab: name, rows: sh.getLastRow() - 1, columns: sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) }; })
  });
  writeCopyTab_(ss, 'DATA', res.data);
  writeCopyTab_(ss, 'GUIDE', res.guide);
  const extra = ss.getSheets().filter(sh => ['DATA', 'GUIDE'].concat(others).indexOf(sh.getName()) < 0);
  extra.forEach(sh => ss.deleteSheet(sh));
  log_('AI copy', 'Wrote ' + (res.data.length - 1) + ' DATA rows: ' + res.counts.Awards + ' award, ' + res.counts.Submissions + ' submission, ' +
    res.counts.Expenditures + ' expenditure (from ' + res.counts.expenditureSource + ')' + (others.length ? '; and ' + others.length + ' more tabs: ' + others.join(', ') : '') + '.', 'OK');
  return { rows: res.data.length - 1, url: ss.getUrl() };
}

/** The AI copy spreadsheet: the one named on Settings, or a new one next to the Data Hub. */
function aiCopyFile_(settings) {
  const id = folderId_(settings.aiCopyFile).replace(/^.*\/d\/([\w-]+).*$/, '$1');
  const mark = 'Data Hub: ' + hub_().getId();
  if (id) {
    try {
      // A copy of the Data Hub (or the template) carries the original's link: never write into another Data Hub's AI copy.
      if (String(DriveApp.getFileById(id).getDescription() || '').indexOf(mark) >= 0) return SpreadsheetApp.openById(id);
      log_('AI copy', 'The AI copy file on Settings belongs to another Data Hub; writing a new one for this Data Hub.', 'OK');
    } catch (e) { log_('AI copy', 'Could not open the AI copy file on Settings; writing a new one. (' + e.message + ')', 'REVIEW'); }
  }
  const ss = SpreadsheetApp.create(hub_().getName() + ' (AI copy)');
  const file = DriveApp.getFileById(ss.getId());
  const parents = DriveApp.getFileById(hub_().getId()).getParents();
  if (parents.hasNext()) file.moveTo(parents.next());
  file.setDescription('Values-only copy of the Research Administration Data Hub for the Data Hub Assistant. Rewritten after each load; do not edit. ' + mark);
  ss.getSheets()[0].setName('DATA');
  setSetting_('AI copy file', ss.getUrl());
  return ss;
}

function writeCopyTab_(ss, name, grid) {
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clearContents();
  const w = grid.reduce((n, r) => Math.max(n, r.length), 1), n = grid.length;
  if (sh.getMaxRows() < n) sh.insertRowsAfter(sh.getMaxRows(), n - sh.getMaxRows());
  if (sh.getMaxColumns() < w) sh.insertColumnsAfter(sh.getMaxColumns(), w - sh.getMaxColumns());
  for (let i = 0; i < n; i += IO.WRITE_CHUNK) {
    const part = grid.slice(i, i + IO.WRITE_CHUNK).map(r => { const o = r.map(v => cell_(v, typeof v === 'string')); while (o.length < w) o.push(''); return o; });
    sh.getRange(i + 1, 1, part.length, w).setValues(part);
  }
  // Columns that hold dates (dates are written as numbers).
  const dated = {};
  for (let r = 1; r < n; r++) for (let c = 0; c < grid[r].length; c++) if (grid[r][c] instanceof Date) dated[c] = true;
  Object.keys(dated).forEach(c => sh.getRange(2, Number(c) + 1, n - 1, 1).setNumberFormat('yyyy-mm-dd'));
  if (sh.getMaxRows() > n + 1) sh.deleteRows(n + 2, sh.getMaxRows() - n - 1);
  sh.getRange(1, 1, 1, w).setFontWeight('bold');
  sh.setFrozenRows(name === 'GUIDE' ? 0 : 1);
}
