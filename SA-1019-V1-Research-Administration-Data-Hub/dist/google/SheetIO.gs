// Built from src/google/SheetIO.gs by tools/build.js. Edit the source, not this file.
/**
 * SheetIO.gs — the Google layer: reads the Sheet's configuration tabs, loads exports from Drive,
 * and writes the engine's workbook plan into the Sheet.
 *
 * All rules live in Engine.gs (platform-neutral). This file only moves values in and out of Google.
 */

const TAB = {
  START: 'Start Here', SETTINGS: 'Settings', DICTIONARY: 'Data Dictionary', MEASURES: 'Measures', CHARTS: 'Charts', CHECKS: 'Checks',
  AWARD_SUMMARY: 'Award Summary', MONTHLY: 'Monthly Summary', QUALITY: 'Data Quality', LOG: 'Log', TRACKING: 'Status Tracking', FINISHED: 'Finished Times'
};
const IO = {
  WRITE_CHUNK: 20000,      // rows per setValues call
  FORMULA_CHUNK: 5000,     // rows per setFormulas call
  DROP_TOLERANCE: 0.5,     // refuse a load with less than half the rows now loaded (a cut-off export)
  SECTION_FIELDS: 'Fields', SECTION_WORKFLOWS: 'Workflows'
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
 * ("Fields", "Workflows"), then a header row, then rows until a blank row.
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
  const wf = section_(dictRows, IO.SECTION_WORKFLOWS) || [Engine.workflows.HEADERS];
  const mRows = values_(TAB.MEASURES);
  // Built-in measures fill any gaps, so a Measures tab made by an older version still works; rows on the tab win.
  const measures = Object.assign({}, Engine.measures.defaults(), Engine.custom.measures(), mRows.length > 1 ? Engine.measures.parse(mRows) : {});
  Engine.pages.useContext({ chartRows: values_(TAB.CHARTS), measures });
  return { settings, config, workflows: Engine.workflows.parse(wf), measures };
}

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

/** The newest file in the dataset's folder whose name contains the dataset's file text. */
function findExport_(datasetId, settings) {
  const folder = settings['folder_' + datasetId] || settings.dataFolder;
  const text = Engine.util.nameKey(settings['file_' + datasetId]);
  if (!folder || !text) return null;
  const it = DriveApp.getFolderById(folderId_(folder)).getFiles();
  let best = null;
  while (it.hasNext()) {
    const f = it.next();
    if (f.isTrashed() || Engine.util.nameKey(f.getName()).indexOf(text) < 0) continue;
    if (!best || f.getLastUpdated() > best.getLastUpdated()) best = f;
  }
  return best;
}

/** Header row and data rows of a CSV, Excel or Google Sheets file. */
function readExport_(file) {
  const type = file.getMimeType();
  if (type === MimeType.GOOGLE_SHEETS) {
    return SpreadsheetApp.openById(file.getId()).getSheets()[0].getDataRange().getValues();
  }
  if (type === MimeType.MICROSOFT_EXCEL || type === MimeType.MICROSOFT_EXCEL_LEGACY || /\.xlsx?$/i.test(file.getName())) {
    // Convert a copy to a Google Sheet (needs the Drive advanced service), read it, then delete the copy.
    const copy = Drive.Files.copy({ title: 'tmp ' + file.getName(), mimeType: MimeType.GOOGLE_SHEETS }, file.getId());
    try { return SpreadsheetApp.openById(copy.id).getSheets()[0].getDataRange().getValues(); }
    finally { DriveApp.getFileById(copy.id).setTrashed(true); }
  }
  if (type === MimeType.ZIP || type === 'application/x-zip-compressed' || /\.zip$/i.test(file.getName())) {
    // A zipped export: read the first CSV inside (large exports are often zipped to save space).
    const parts = Utilities.unzip(file.getBlob());
    const csv = parts.filter(b => /\.csv$/i.test(b.getName()))[0] || parts[0];
    if (!csv) throw new Error(file.getName() + ' is an empty zip file.');
    return Utilities.parseCsv(csv.getDataAsString('UTF-8').replace(/^\ufeff/, ''));
  }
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
const HEAVY_STEPS = ['derived', 'status', 'verify', 'aicopy'];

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
    datasetIds.forEach(id => {
      const ds = Engine.model.dataset(id);
      if (opts.sources && opts.sources[id]) files[id] = opts.sources[id];   // { url, name } (sample data from GitHub)
      else {
        const f = findExport_(id, cfg.settings);
        if (!f) { if (ds.optional) return; throw new Error('No ' + ds.tab + ' file found. Check "Exports folder" and "' + ds.tab + ' file name contains" on Settings.'); }
        files[id] = { id: f.getId(), name: f.getName() };
      }
      steps.push({ kind: 'check', ds: id }, { kind: 'backup', ds: id }, { kind: 'values', ds: id, at: 0 });
      cfg.config.datasets[id].fields.forEach((fd, j) => { if (fd.calc) steps.push({ kind: 'formulas', ds: id, col: j + 1, at: 0 }); });
      steps.push({ kind: 'verify', ds: id });
    });
    derivedSteps_(cfg).forEach(st => steps.push(st));
    steps.push({ kind: 'status' });
    // No AI copy for made-up sample data (the template): it starts with the first load of real exports.
    if (!opts.sample && !(cfg.settings.sampleData && !replacingSample) && !/^n/i.test(String(cfg.settings.aiCopy || 'Yes'))) steps.push({ kind: 'aicopy' });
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
    return { done: true, progress: 100, message: (job.refreshOnly ? 'Refresh finished. ' : 'Load finished. ') + job.notes.join(' ') };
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
  let data;
  if (job.files[id].url) {
    const res = UrlFetchApp.fetch(job.files[id].url, { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error('Could not download ' + job.files[id].name + ' (' + res.getResponseCode() + ').');
    data = Utilities.parseCsv(res.getContentText('UTF-8').replace(/^\ufeff/, ''));
  } else {
    data = readExport_(DriveApp.getFileById(job.files[id].id));
  }
  const p = Engine.load.prepare(id, data[0] || [], data.slice(1), ctx.cfg.config, ctx.cfg.settings);
  ctx.cache[id] = p;
  return p;
}

function layoutFor_(cfg) {
  const tabs = {};
  Engine.model.DATASETS.forEach(ds => { tabs[ds.tab] = Engine.dictionary.headers(cfg.config, ds.id); });
  tabs[TAB.AWARD_SUMMARY] = Engine.summaries.AWARD_HEADERS;
  tabs[TAB.MONTHLY] = Engine.summaries.MONTHLY_HEADERS;
  tabs[TAB.QUALITY] = ['Unmapped status', 'Records'];
  return Engine.formulas.layout(tabs);
}

/** Run (part of) one step. Returns true when the step is complete. */
function runStep_(job, step, ctx, t0) {
  const cfg = ctx.cfg;
  const ds = step.ds ? Engine.model.dataset(step.ds) : null;
  switch (step.kind) {
    case 'check': {
      const p = preparedFor_(job, step.ds, ctx);
      const fail = p.problems.filter(x => x.level === 'FAIL');
      if (fail.length) throw new Error(ds.tab + ' (' + job.files[step.ds].name + '): ' + fail.map(x => x.message).join(' '));
      const current = Math.max(0, values_(ds.tab).length - 1);
      if (!job.force && current > 100 && p.rows.length < current * IO.DROP_TOLERANCE) {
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
      [TAB.TRACKING, TAB.FINISHED].forEach(t => { const sh = hub_().getSheetByName(t); if (sh) sh.clearContents(); });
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
          const fmt = f.type === 'date' ? 'yyyy-mm-dd' : f.name === 'Amount' ? '#,##0.00' : f.type === 'text' && !f.calc ? '@' : '';
          if (fmt) sh.getRange(2, j + 1, n, 1).setNumberFormat(fmt);
        });
        sh.setFrozenRows(1);
      }
      const src = fields.map((f, j) => (f.calc ? -1 : j)).filter(j => j >= 0);
      const lastSrc = src[src.length - 1] + 1;
      while (step.at < n) {
        if (step.wrote && Date.now() - t0 > JOB.BUDGET_MS) { step.wrote = false; return false; }
        step.wrote = true;
        const part = p.rows.slice(step.at, step.at + IO.WRITE_CHUNK).map(r => r.slice(0, lastSrc).map((v, j) => cell_(v, fields[j].type === 'text')));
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
    case 'aicopy': {
      // A failed AI copy never undoes a good load: note it and carry on.
      try { const r = writeAiCopy_(cfg); job.notes.push('AI copy written (' + r.rows + ' rows).'); }
      catch (e) { job.notes.push('AI copy REVIEW: ' + e.message); log_('AI copy', e.message, 'REVIEW'); }
      return true;
    }
    case 'finish': {
      job.datasets.forEach(id => { const b = hub_().getSheetByName('_backup ' + Engine.model.dataset(id).tab); if (b) hub_().deleteSheet(b); });
      if (job.replacingSample) setSetting_('Sample data loaded', 'No');
      if (job.sample) { setSetting_('Sample data loaded', 'Yes'); setSetting_('Exports folder', ''); }
      PropertiesService.getScriptProperties().setProperty('LAST_LOAD', new Date().toISOString());
      if (typeof refreshStartHere_ === 'function') refreshStartHere_();
      clearDashCache_();
      const mins = Math.round((Date.now() - job.started) / 60000);
      log_(job.refreshOnly ? 'Refresh' : 'Load', 'Finished in ' + mins + ' min. ' + job.notes.join(' '), job.notes.some(x => / (REVIEW|FAIL):/.test(x)) ? 'REVIEW' : 'OK');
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
    if (aw.length > 1) prepared.awards = { header: aw[0].map(String), rows: aw.slice(1).filter(r => r[0] !== '') };
  }
  const through = latestThrough_();
  const wantDash = !only || /^DASH_/.test(only);
  const plan = Engine.workbook.plan(prepared, cfg.config, cfg.settings, {
    platform: 'google', skipData: true, dataThrough: through, measures: cfg.measures,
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
  [['Awards', 'Award Date'], ['Submissions', 'Submission Date'], ['Expenditures', 'Period']].forEach(([tab, f]) => {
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
  if (t >= 0) sh.getRange(t + 1, 2).setFormula('=TODAY()').setNumberFormat('yyyy-mm-dd');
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
/* Status snapshot (service levels)                                    */
/* ------------------------------------------------------------------ */

/** Process today's status report into Status Tracking, Finished Times and Data Quality. */
function processStatus_(cfg) {
  const st = values_('Status');
  const today = new Date();
  let tracking = [], finished = [], unmapped = [];
  if (st.length > 1) {
    const h = st[0].map(String);
    const c = n => h.indexOf(n);
    const report = st.slice(1).map(r => ({ id: r[c('Record ID')], workflow: c('Workflow') >= 0 ? r[c('Workflow')] : '', status: r[c('Status')], date: r[c('Status Date')] }));
    const prevRows = values_(TAB.TRACKING);
    const prev = prevRows.length > 1 ? prevRows.slice(1).map(r => { const o = {}; prevRows[0].forEach((k, i) => { o[k] = r[i]; }); return o; }) : [];
    const res = Engine.workflows.snapshot(report, prev, cfg.workflows, today, cfg.settings);
    tracking = res.tracking; finished = res.finished; unmapped = res.unmapped;
  }
  const H = Engine.workflows.TRACK_HEADERS;
  writeSheet_({ name: TAB.TRACKING, rows: [H].concat(tracking.map(t => H.map(k => t[k]))), hidden: true, freeze: 1, dateCols: [4, 7, 13, 14] });
  if (finished.length) {
    const fs = sheet_(TAB.FINISHED, true);
    const FH = Engine.workflows.FINISHED_HEADERS;
    if (fs.getLastRow() === 0) fs.appendRow(FH);
    fs.getRange(fs.getLastRow() + 1, 1, finished.length, FH.length).setValues(finished.map(f => FH.map(k => cell_(f[k]))));
    fs.hideSheet();
  }
  writeQuality_(cfg, unmapped);
}

/** Data Quality: sections side by side, each with a title row and a header row. */
function writeQuality_(cfg, unmapped) {
  const tabs = {};
  ['Awards', 'Submissions', 'Expenditures', TAB.AWARD_SUMMARY].forEach(t => {
    const v = values_(t);
    if (v.length) tabs[t] = { header: v[0].map(String), rows: v.slice(1) };
  });
  const sections = Engine.checks.dataQuality(tabs, unmapped);
  // The unmapped-status section goes first so the check can count its column.
  sections.sort((a, b) => (b.title.indexOf('Workflows') >= 0) - (a.title.indexOf('Workflows') >= 0));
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

/**
 * Write the values-only AI copy (DATA and GUIDE tabs) that the Data Hub Assistant answers from.
 * The file sits next to the Data Hub and keeps its ID, so sharing and links survive each morning's rewrite.
 */
function writeAiCopy_(cfg) {
  cfg = cfg || readConfig_();
  const dict = values_(TAB.DICTIONARY);
  const res = Engine.aicopy.build({
    tabs: { Awards: values_('Awards'), Submissions: values_('Submissions'), Expenditures: values_('Expenditures') },
    orgMap: values_('Org Map'), config: cfg.config, measures: cfg.measures, settings: cfg.settings,
    notes: (section_(dict, 'Notes') || []).slice(1), checks: values_(TAB.CHECKS), monthly: values_(TAB.MONTHLY), madeAt: new Date()
  });
  const ss = aiCopyFile_(cfg.settings);
  writeCopyTab_(ss, 'DATA', res.data, Engine.aicopy.NAMES.indexOf('Date'));
  writeCopyTab_(ss, 'GUIDE', res.guide, -1);
  const extra = ss.getSheets().filter(sh => ['DATA', 'GUIDE'].indexOf(sh.getName()) < 0);
  extra.forEach(sh => ss.deleteSheet(sh));
  log_('AI copy', 'Wrote ' + (res.data.length - 1) + ' DATA rows: ' + res.counts.Awards + ' award, ' + res.counts.Submissions + ' submission, ' +
    res.counts.Expenditures + ' expenditure (from ' + res.counts.expenditureSource + ').', 'OK');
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

function writeCopyTab_(ss, name, grid, dateCol) {
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clearContents();
  const w = grid.reduce((n, r) => Math.max(n, r.length), 1), n = grid.length;
  if (sh.getMaxRows() < n) sh.insertRowsAfter(sh.getMaxRows(), n - sh.getMaxRows());
  if (sh.getMaxColumns() < w) sh.insertColumnsAfter(sh.getMaxColumns(), w - sh.getMaxColumns());
  for (let i = 0; i < n; i += IO.WRITE_CHUNK) {
    const part = grid.slice(i, i + IO.WRITE_CHUNK).map(r => { const o = r.map(v => cell_(v, typeof v === 'string')); while (o.length < w) o.push(''); return o; });
    sh.getRange(i + 1, 1, part.length, w).setValues(part);
  }
  if (dateCol >= 0 && n > 1) sh.getRange(2, dateCol + 1, n - 1, 1).setNumberFormat('yyyy-mm-dd');
  if (sh.getMaxRows() > n + 1) sh.deleteRows(n + 2, sh.getMaxRows() - n - 1);
  sh.getRange(1, 1, 1, w).setFontWeight('bold');
  sh.setFrozenRows(name === 'DATA' ? 1 : 0);
}
