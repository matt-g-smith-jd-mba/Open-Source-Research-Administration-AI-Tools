// Built from src/google/Menu.gs by tools/build.js. Edit the source, not this file.
/**
 * Menu.gs — the Data Hub menu, the daily schedule and the small dialogs.
 * The Set up panel (SetupPanel.html) is added in build step 2.
 */

function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('Data Hub')
    .addItem('Set up…', 'menuSetup')
    .addSeparator()
    .addItem('Load all exports now', 'menuLoadAll')
    .addItem('Reload one export…', 'menuReloadOne')
    .addItem('Load status', 'menuLoadStatus')
    .addItem('Resume load', 'menuResumeLoad')
    .addItem('Cancel load', 'menuCancelLoad')
    .addSeparator()
    .addItem('Refresh summaries and checks', 'menuRefresh')
    .addItem('Save year-end snapshot…', 'menuSnapshot')
    .addItem('Write the AI copy now', 'menuWriteAiCopy')
    .addItem('Show technical tabs', 'menuShowTechnical')
    .addItem('Hide technical tabs', 'menuHideTechnical')
    .addSeparator()
    .addItem('Repair missing tabs', 'menuRepairTabs')
    .addItem('Run test build (timing)', 'menuTestBuild')
    .addItem('Check for updates', 'menuCheckUpdates')
    .addItem('Install update…', 'menuInstallUpdate')
    .addItem('Undo last update', 'menuUndoUpdate')
    .addToUi();
}

function toast_(msg, title) { SpreadsheetApp.getActive().toast(msg, title || 'Data Hub', 8); }
function alert_(msg) { SpreadsheetApp.getUi().alert('Data Hub', msg, SpreadsheetApp.getUi().ButtonSet.OK); }

function menuSetup() {
  if (typeof showSetupPanel_ === 'function') return showSetupPanel_();
  alert_('The Set up panel arrives with the template. For now, fill in the Settings tab and use "Load all exports now".');
}

/** Datasets to load, in order: reference lists first, so the transaction tabs' lookups find them. */
function loadOrder_() { return ['idlist', 'orgmap', 'funds', 'statuses', 'types', 'wfsteps', 'projects', 'history', 'awards', 'submissions', 'expenditures', 'costshare']; }

function menuLoadAll() {
  const res = startLoad_(loadOrder_());
  alert_(res.message);
}

function menuReloadOne() {
  const ui = SpreadsheetApp.getUi();
  const names = Engine.model.DATASETS.map(d => d.tab);
  const r = ui.prompt('Reload one export', 'Which one? Type one of: ' + names.join(', ') + '.\nAdd " anyway" to load a file that is much smaller than the data loaded now.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const text = r.getResponseText().trim();
  const force = / anyway$/i.test(text);
  const ds = Engine.model.dataset(text.replace(/ anyway$/i, '').trim());
  if (!ds) return alert_('"' + text + '" is not one of the datasets.');
  alert_(startLoad_([ds.id], { force }).message);
}

function menuLoadStatus() {
  const job = readJob_();
  if (!job) return alert_('No load in progress. The Log tab shows past loads.');
  const mins = job.lastRun ? Math.round((Date.now() - new Date(job.lastRun).getTime()) / 60000) : null;
  alert_('Loading: ' + progress_(job) + '% done (step ' + (job.i + 1) + ' of ' + job.steps.length + ', ' + job.steps[job.i].kind + ' ' + (job.steps[job.i].ds || job.steps[job.i].sheet || '') + ').' +
    (mins !== null ? ' Last worked on ' + mins + ' minute(s) ago.' : '') + (mins !== null && mins > 12 ? ' It looks stuck: choose Data Hub › Resume load.' : ''));
}

function menuCancelLoad() {
  const ui = SpreadsheetApp.getUi();
  if (ui.alert('Cancel load', 'This stops the load and puts back the data from before it started. To carry on instead, choose Resume load. Cancel the load?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  alert_(cancelLoad_());
}

/** Carry on with a load that has stopped moving (for example after Google cut a run off). */
function menuResumeLoad() {
  if (!readJob_()) return alert_('No load in progress.');
  alert_(runJob_().message);
}

function menuRefresh() {
  // Runs as a job, so a large workbook can take more than one 6-minute run.
  const res = startLoad_([], { refreshOnly: true });
  alert_(res.done ? 'Summaries, checks and dashboard formulas rebuilt.' : res.message.replace('loading', 'refreshing'));
}

/** Save a fiscal year's figures as reported. */
function menuSnapshot() {
  const ui = SpreadsheetApp.getUi();
  if (readJob_()) return alert_('A load or refresh is running. Save the snapshot when it finishes.');
  const s = readConfig_().settings, now = s.asOf || new Date();
  const last = Engine.fiscal.year(now, s.fyStartMonth) - (s.asOf ? 0 : 1);
  const r = ui.prompt('Save year-end snapshot', 'Which fiscal year? Save it once the year is final in your financial system, since costs for its last months often post later.\n\nThe pages keep showing live numbers. Checks will show what has changed since the snapshot.\n\nFiscal year (for example ' + last + '):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const fy = Number(String(r.getResponseText()).replace(/\D/g, '')) || last;
  if (fy < 2000 || fy > 2100) return alert_('"' + r.getResponseText() + '" is not a fiscal year.');
  const had = Engine.snapshots.latest(values_(TAB.SNAPSHOTS))[fy];
  if (had && ui.alert('Save year-end snapshot', 'FY' + fy + ' already has a snapshot. Save another? The earlier one is kept, and Checks compares with the newest.', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const n = saveSnapshot_(fy);
  startLoad_([], { refreshOnly: true });
  alert_('FY' + fy + ' saved: ' + n + ' figures on the ' + TAB.SNAPSHOTS + ' tab, for the university and each college as organized today.');
}

const TECHNICAL_TABS = ['Data Quality', 'Log', 'Award Summary', 'Monthly Summary', 'Status Tracking', 'Finished Times'];

function menuShowTechnical() {
  hub_().getSheets().forEach(sh => { if (TECHNICAL_TABS.indexOf(sh.getName()) >= 0 || /^DASH_/.test(sh.getName())) sh.showSheet(); });
  toast_('Technical tabs shown. They are rebuilt automatically, so edits there are overwritten.');
}

function menuHideTechnical() {
  hub_().getSheets().forEach(sh => { if (TECHNICAL_TABS.indexOf(sh.getName()) >= 0 || /^DASH_/.test(sh.getName())) sh.hideSheet(); });
}

function menuTestBuild() {
  alert_(runTestBuild());
}

function menuRepairTabs() {
  buildTabs_({});
  toast_('Every tab is in place. Tabs that existed were not changed.');
}

/* ------------------------------------------------------------------ */
/* Daily schedule                                                      */
/* ------------------------------------------------------------------ */

/** Set (or reset) the morning trigger at the Settings hour. */
function setSchedule_(hour) {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'dailyLoad').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('dailyLoad').timeBased().everyDays(1).atHour(Math.max(0, Math.min(23, Math.round(hour)))).create();
}

/**
 * What tells a changed export from one already loaded. A Google Sheet filled by IMPORTRANGE changes without its
 * "last changed" time moving, so a reference list kept as a Google Sheet is compared by its contents.
 */
function fileStamp_(id, file, settings) {
  const ds = Engine.model.dataset(id);
  if (ds && ds.kind === 'reference' && file.getMimeType() === MimeType.GOOGLE_SHEETS) {
    const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(readExport_(file, tabFor_(id, settings))));
    return file.getId() + '#' + Utilities.base64Encode(bytes);
  }
  return file.getId() + '@' + file.getLastUpdated().getTime();
}

/** The morning run: load every export whose file changed since the last load, then rebuild. */
function dailyLoad() {
  if (readJob_()) return; // a load is still running
  const cfg = readConfig_();
  const props = PropertiesService.getScriptProperties();
  const seen = JSON.parse(props.getProperty('LOADED_FILES') || '{}');
  const changed = loadOrder_().filter(id => {
    const f = findExport_(id, cfg.settings);
    if (!f) return false;
    const stamp = fileStamp_(id, f, cfg.settings);
    if (seen[id] === stamp) return false;
    seen[id] = stamp;
    return true;
  });
  props.setProperty('LOADED_FILES', JSON.stringify(seen));
  // Once a week, look for a newer release, so Start Here can say when one is out.
  try {
    const last = JSON.parse(props.getProperty('LATEST_RELEASE') || '{}').checked;
    if (!last || Date.now() - new Date(last).getTime() > 7 * 86400000) latestRelease_();
  } catch (e) { /* GitHub unreachable: try again next week */ }
  if (changed.length) startLoad_(changed);
  else startLoad_([], { refreshOnly: true });
}

/* ------------------------------------------------------------------ */
/* Updates                                                             */
/* ------------------------------------------------------------------ */

/** Compare this copy's version with the latest GitHub release. */

/** Write the AI copy now (it is also written after each load and refresh). */
function menuWriteAiCopy() {
  const ui = SpreadsheetApp.getUi();
  if (readJob_()) { ui.alert('A load or refresh is running. The AI copy is written when it finishes.'); return; }
  SpreadsheetApp.getActive().toast('Writing the AI copy… this can take a few minutes.', 'Data Hub', 30);
  const res = startAiCopy_();
  if (!res.done) { ui.alert(res.message.replace('loading', 'writing the AI copy')); return; }
  ui.alert(res.message + '\n\n' + readConfig_().settings.aiCopyFile + '\n\nShare it, view only, with the people or assistant who use it. The link is also on Settings › AI copy file.');
}
