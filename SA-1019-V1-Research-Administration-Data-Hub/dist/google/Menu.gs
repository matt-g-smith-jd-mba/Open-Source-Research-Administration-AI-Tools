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
function loadOrder_() { return ['orgmap', 'funds', 'projects', 'awards', 'submissions', 'expenditures', 'status']; }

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

/** The morning run: load every export whose file changed since the last load, then rebuild. */
function dailyLoad() {
  if (readJob_()) return; // a load is still running
  const cfg = readConfig_();
  const props = PropertiesService.getScriptProperties();
  const seen = JSON.parse(props.getProperty('LOADED_FILES') || '{}');
  const changed = loadOrder_().filter(id => {
    const f = findExport_(id, cfg.settings);
    if (!f) return false;
    const stamp = f.getId() + '@' + f.getLastUpdated().getTime();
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
  const r = writeAiCopy_(readConfig_());
  ui.alert('AI copy written: ' + r.rows.toLocaleString('en-US') + ' rows.\n\n' + r.url + '\n\nShare it, view only, with the people or assistant who use it. The link is also on Settings › AI copy file.');
}
