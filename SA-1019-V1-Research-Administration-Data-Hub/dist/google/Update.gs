// Built from src/google/Update.gs by tools/build.js. Edit the source, not this file.
/**
 * Update.gs — install a new release of the Data Hub code from GitHub, in one step.
 *
 * Data Hub › Install update…
 *   1. finds the newest Data Hub release on GitHub (tags "data-hub-v1.2.3", from Settings › Update source);
 *   2. downloads its files (listed in release.json, each checked against its SHA-256);
 *   3. saves the code now in this project to a backup file in Drive;
 *   4. replaces this project's Data Hub files through the Apps Script API (files you added are kept);
 *   5. publishes the dashboard again at the same address;
 *   6. a minute later, in the new code, refreshes the summaries and adds anything new to the tabs.
 * Data Hub › Undo last update puts the backed-up code back the same way.
 *
 * Needs, once: the Apps Script API turned on for the account (https://script.google.com/home/usersettings)
 * and the permissions the update asks for. Pasting files by hand always works as well.
 */
const UPDATE = {
  TAG_PREFIX: 'data-hub-v',
  PATH: 'SA-1019-V1-Research-Administration-Data-Hub/dist/google',
  API: 'https://script.googleapis.com/v1/projects/',
  SETTINGS_URL: 'https://script.google.com/home/usersettings'
};

/** Compare two versions like 1.2.10 and 1.10.0: negative when a is older. */
function compareVersions_(a, b) {
  const pa = String(a).replace(/^v/, '').split(/[.-]/), pb = String(b).replace(/^v/, '').split(/[.-]/);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] === undefined ? 0 : pa[i], y = pb[i] === undefined ? 0 : pb[i];
    const nx = Number(x), ny = Number(y);
    if (!isNaN(nx) && !isNaN(ny)) { if (nx !== ny) return nx - ny; }
    else if (String(x) !== String(y)) return isNaN(nx) ? -1 : 1; // 1.0.0-dev is older than 1.0.0
  }
  return 0;
}

/**
 * The newest Data Hub release: { version, tag, name, notes, url }, or null.
 *
 * Read from release.json on the repository's main branch (raw.githubusercontent.com), not from the GitHub API:
 * Apps Script shares its internet addresses with many other scripts, so GitHub's limit for unsigned API calls is
 * often already used up and the API answers 403. Release notes come from the API when it answers, and are
 * skipped when it doesn't.
 */
function latestRelease_() {
  const repo = readConfig_().settings.releaseRepo;
  const url = 'https://raw.githubusercontent.com/' + repo + '/main/' + UPDATE.PATH + '/release.json';
  const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  const code = res.getResponseCode();
  if (code === 404) { saveLatest_(null); return null; }
  if (code !== 200) throw new Error('Could not reach GitHub (' + code + ') for ' + repo + '. Try again in a few minutes.');
  let manifest;
  try { manifest = JSON.parse(res.getContentText()); } catch (e) { throw new Error('The release file on GitHub could not be read.'); }
  if (manifest.product !== 'data-hub' || !manifest.version) throw new Error('The release file on GitHub is not a Data Hub release.');
  const tag = UPDATE.TAG_PREFIX + manifest.version;
  const rel = { version: String(manifest.version), tag, name: 'Data Hub ' + manifest.version, notes: String(manifest.notes || ''),
    url: 'https://github.com/' + repo + '/releases/tag/' + tag };
  try {
    const api = UrlFetchApp.fetch('https://api.github.com/repos/' + repo + '/releases/tags/' + encodeURIComponent(tag),
      { muteHttpExceptions: true, headers: { Accept: 'application/vnd.github+json' } });
    if (api.getResponseCode() === 200) { const r = JSON.parse(api.getContentText()); rel.name = r.name || rel.name; rel.notes = String(r.body || rel.notes); }
  } catch (e) { /* notes are optional */ }
  saveLatest_(rel);
  return rel;
}

function saveLatest_(rel) {
  PropertiesService.getScriptProperties().setProperty('LATEST_RELEASE', JSON.stringify(rel ? { version: rel.version, checked: new Date().toISOString() } : { checked: new Date().toISOString() }));
}

function menuCheckUpdates() {
  try {
    const rel = latestRelease_();
    if (!rel) return alert_('No Data Hub release was found on GitHub. This copy is version ' + Engine.VERSION + '.');
    if (compareVersions_(rel.version, Engine.VERSION) <= 0) return alert_('This copy is up to date (version ' + Engine.VERSION + ').');
    alert_('Version ' + rel.version + ' is available (this copy is ' + Engine.VERSION + ').\n\n' + rel.name + '\n' + rel.notes.slice(0, 700) +
      '\n\nTo install it: Data Hub › Install update…\nRelease notes: ' + rel.url);
  } catch (e) {
    alert_('Could not check for updates: ' + e.message);
  }
}

/** Download a release's files and check each against release.json. Returns [{ name, type, source }]. */
function releaseFiles_(rel) {
  const repo = readConfig_().settings.releaseRepo;
  const base = 'https://raw.githubusercontent.com/' + repo + '/' + encodeURIComponent(rel.tag) + '/' + UPDATE.PATH + '/';
  const main = 'https://raw.githubusercontent.com/' + repo + '/main/' + UPDATE.PATH + '/';
  let from = base;
  const get = file => {
    const r = UrlFetchApp.fetch(from + encodeURIComponent(file), { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('Could not download ' + file + ' from GitHub (' + r.getResponseCode() + ').');
    return r.getContentText('UTF-8');
  };
  // The files of the tagged release; if the tag isn't published yet, the same version on the main branch.
  let manifest;
  try { manifest = JSON.parse(get('release.json')); } catch (e) { from = main; manifest = JSON.parse(get('release.json')); }
  if (String(manifest.version) !== String(rel.version)) throw new Error('GitHub holds version ' + manifest.version + ', not ' + rel.version + '. Try again in a few minutes.');
  if (manifest.product !== 'data-hub') throw new Error('The release does not look like a Data Hub release.');
  return manifest.files.map(f => {
    const source = get(f.file);
    const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, source, Utilities.Charset.UTF_8)
      .map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
    if (f.sha256 && hash !== f.sha256) throw new Error(f.file + ' did not download completely (its checksum does not match). Nothing was changed.');
    return { name: f.name, type: f.type, source };
  });
}

function scriptApi_(method, path, body) {
  const res = UrlFetchApp.fetch(UPDATE.API + ScriptApp.getScriptId() + path, {
    method, contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, payload: body ? JSON.stringify(body) : undefined
  });
  const code = res.getResponseCode(), text = res.getContentText();
  if (code >= 200 && code < 300) return text ? JSON.parse(text) : {};
  let msg = text;
  try { msg = JSON.parse(text).error.message; } catch (e) { /* keep the text */ }
  if (code === 403 && /not been used|disabled|enable/i.test(msg)) {
    throw new Error('The Apps Script API is turned off for your account. Turn it on at ' + UPDATE.SETTINGS_URL +
      ' (Google Apps Script API: On), wait a minute, and try again. If your organization blocks it, paste the files by hand as the release notes describe.');
  }
  throw new Error('The Apps Script API refused the update (' + code + '): ' + msg);
}

/** Replace this project's files with a new set (files not in the set and not ours are kept), then publish the dashboard again. */
function installFiles_(files, label) {
  const current = scriptApi_('get', '/content').files || [];
  const incoming = {};
  files.forEach(f => { incoming[f.name] = true; });
  const ours = ['Engine', 'SheetIO', 'Dashboard', 'Menu', 'Setup', 'Update', 'DashboardPage', 'SetupPanel', 'appsscript'];
  const keep = current.filter(f => !incoming[f.name] && ours.indexOf(f.name) < 0);
  scriptApi_('put', '/content', { files: files.concat(keep).map(f => ({ name: f.name, type: f.type, source: f.source })) });
  // Publish again: a new version, served by the existing web app deployment at the same address.
  const version = scriptApi_('post', '/versions', { description: label });
  const deps = (scriptApi_('get', '/deployments').deployments || [])
    .filter(d => (d.entryPoints || []).some(e => e.entryPointType === 'WEB_APP'));
  deps.forEach(d => scriptApi_('put', '/deployments/' + d.deploymentId, {
    deploymentConfig: { scriptId: ScriptApp.getScriptId(), versionNumber: version.versionNumber, manifestFileName: 'appsscript', description: label }
  }));
  // Finish in the new code a minute from now.
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'afterUpdate').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('afterUpdate').timeBased().after(60 * 1000).create();
  return { redeployed: deps.length, version: version.versionNumber };
}

function menuInstallUpdate() {
  const ui = SpreadsheetApp.getUi();
  if (readJob_()) return alert_('A load or refresh is running. Install the update when it finishes (Data Hub › Load status).');
  let rel;
  try { rel = latestRelease_(); } catch (e) { return alert_(e.message); }
  if (!rel) return alert_('No Data Hub release was found on GitHub.');
  if (compareVersions_(rel.version, Engine.VERSION) <= 0) {
    if (ui.alert('Data Hub', 'This copy is already version ' + Engine.VERSION + '. Install it again anyway?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  } else if (ui.alert('Install version ' + rel.version + '?', 'This copy is version ' + Engine.VERSION + '.\n\n' + rel.name + '\n' + rel.notes.slice(0, 600) +
    '\n\nThe current code is saved to a backup file first, and Data Hub › Undo last update puts it back. Your data, settings and tabs are not touched. Continue?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  try {
    toast_('Downloading version ' + rel.version + '…');
    const files = releaseFiles_(rel);
    toast_('Saving a backup of the current code…');
    const backup = saveCodeBackup_();
    toast_('Installing…');
    const r = installFiles_(files, 'Data Hub ' + rel.version);
    log_('Update', 'Installed version ' + rel.version + ' (was ' + Engine.VERSION + '). Backup: ' + backup.url + '. Dashboard republished: ' + (r.redeployed ? 'yes' : 'no web app deployment found'), 'OK');
    alert_('Version ' + rel.version + ' is installed.\n\n' +
      (r.redeployed ? 'The dashboard was published again at the same address.' : 'No dashboard deployment was found; publish it with Deploy › New deployment.') +
      '\n\nIn about a minute the Data Hub refreshes its summaries with the new code (Data Hub › Load status shows it). Reload this sheet to see any new menu items.\n\nBackup of the old code: ' + backup.url);
  } catch (e) {
    log_('Update', 'Version ' + rel.version + ' was not installed: ' + e.message, 'FAIL');
    alert_('The update was not installed. Nothing was changed.\n\n' + e.message);
  }
}

/** Save this project's current code to a JSON file next to the Data Hub. */
function saveCodeBackup_() {
  const content = scriptApi_('get', '/content');
  const name = hub_().getName() + ' code backup ' + Engine.VERSION + ' ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HHmm') + '.json';
  const file = DriveApp.createFile(name, JSON.stringify({ version: Engine.VERSION, saved: new Date().toISOString(), files: content.files }), 'application/json');
  const parents = DriveApp.getFileById(hub_().getId()).getParents();
  if (parents.hasNext()) file.moveTo(parents.next());
  PropertiesService.getScriptProperties().setProperty('CODE_BACKUP', file.getId());
  return { id: file.getId(), url: file.getUrl() };
}

function menuUndoUpdate() {
  const ui = SpreadsheetApp.getUi();
  const id = PropertiesService.getScriptProperties().getProperty('CODE_BACKUP');
  if (!id) return alert_('There is no backup to go back to. Backups are made when you use Data Hub › Install update….');
  let saved;
  try { saved = JSON.parse(DriveApp.getFileById(id).getBlob().getDataAsString()); } catch (e) { return alert_('Could not read the backup file: ' + e.message); }
  if (ui.alert('Go back to version ' + saved.version + '?', 'This puts back the code saved on ' + String(saved.saved).slice(0, 10) + ' and publishes the dashboard again. Your data is not touched. Continue?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  try {
    installFiles_(saved.files.map(f => ({ name: f.name, type: f.type, source: f.source })), 'Data Hub ' + saved.version + ' (undo)');
    log_('Update', 'Went back to version ' + saved.version + ' from ' + Engine.VERSION + '.', 'OK');
    alert_('Version ' + saved.version + ' is back. Reload this sheet.');
  } catch (e) {
    alert_('Could not go back: ' + e.message);
  }
}

/** Runs a minute after an update, in the new code: bring the tabs up to date and refresh. */
function afterUpdate() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'afterUpdate').forEach(t => ScriptApp.deleteTrigger(t));
  try {
    ensureMeasuresTab_();
    ensureChartsTab_();
    if (typeof clearDashCache_ === 'function') clearDashCache_();
    log_('Update', 'Now running version ' + Engine.VERSION + '. Refreshing summaries and checks.', 'OK');
    if (!readJob_()) startLoad_([], { refreshOnly: true });
  } catch (e) {
    log_('Update', 'After the update: ' + e.message, 'REVIEW');
  }
}

/** Whether a newer release is known (from the last check): the version, or ''. */
function updateAvailable_() {
  try {
    const l = JSON.parse(PropertiesService.getScriptProperties().getProperty('LATEST_RELEASE') || '{}');
    return l.version && compareVersions_(l.version, Engine.VERSION) > 0 ? l.version : '';
  } catch (e) { return ''; }
}
