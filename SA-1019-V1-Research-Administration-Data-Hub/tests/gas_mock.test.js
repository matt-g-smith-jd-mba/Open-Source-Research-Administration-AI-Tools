/**
 * The Google layer against an in-memory mock of Sheets, Drive and the script services.
 * Checks that a load runs as a resumable job (continuing over several runs), writes every row and formula,
 * builds the derived tabs, and puts the previous data back when a step fails.
 * Run: node --test tests/gas_mock.test.js   (needs: python3 tools/make_sample_data.py, node tools/build.js)
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DATA = '/tmp/radh/mock';
execFileSync('python3', [path.join(ROOT, 'tools', 'make_sample_data.py'), '--out', DATA, '--awards', '40', '--target-exp', '3000', '--seed', '5']);

// ---------------------------------------------------------------- mock spreadsheet
function a1(s) {
  const cm = /^([A-Z]+):([A-Z]+)$/.exec(s);
  if (cm) { const col = t => t.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0); return [1, col(cm[1]), 1000, col(cm[2]) - col(cm[1]) + 1]; }
  const m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(s);
  const col = t => t.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  const r = +m[2], c = col(m[1]);
  return m[3] ? [r, c, +m[4] - r + 1, col(m[3]) - c + 1] : [r, c, 1, 1];
}
class Sheet {
  constructor(book, name) { this.book = book; this.name = name; this.cells = []; this.maxRows = 1000; this.maxCols = 26; this.hidden = false; this.writes = 0; }
  getName() { return this.name; }
  setName(n) { delete this.book.map[this.name]; this.name = n; this.book.map[n] = this; return this; }
  cell(r, c) { while (this.cells.length < r) this.cells.push([]); const row = this.cells[r - 1]; while (row.length < c) row.push({ v: '', f: '' }); return row[c - 1]; }
  getLastRow() { for (let r = this.cells.length; r > 0; r--) if (this.cells[r - 1].some(x => x.v !== '' || x.f)) return r; return 0; }
  getLastColumn() { return this.cells.reduce((m, r) => { for (let c = r.length; c > m; c--) if (r[c - 1].v !== '' || r[c - 1].f) return c; return m; }, 0); }
  getMaxRows() { return this.maxRows; } insertRowsAfter(a, n) { this.maxRows += n; }
  getMaxColumns() { return this.maxCols; } insertColumnsAfter(a, n) { this.maxCols += n; }
  getRange(r, c, nr, nc) { if (typeof r === 'string') [r, c, nr, nc] = a1(r); return new Rng(this, r, c, nr || 1, nc || 1); }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  clearContents() { this.cells = []; return this; }
  appendRow(v) { const r = this.getLastRow() + 1; v.forEach((x, i) => { this.cell(r, i + 1).v = x; }); }
  deleteRows(a, n) { this.maxRows -= n; }
  setFrozenRows() {} hideSheet() { this.hidden = true; } showSheet() { this.hidden = false; }
  setTabColor() { return this; } setColumnWidth() { return this; }
  getIndex() { return Object.keys(this.book.map).indexOf(this.name) + 1; }
  copyTo(book) { const s = book.insertSheet('Copy of ' + this.name); s.cells = this.cells.map(r => r.map(x => ({ ...x }))); return s; }
}
class Rng {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  each(fn) { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) fn(this.sh.cell(this.r + i, this.c + j), i, j); }
  getValues() { const o = []; for (let i = 0; i < this.nr; i++) { o.push([]); for (let j = 0; j < this.nc; j++) { const x = this.sh.cell(this.r + i, this.c + j); o[i].push(x.f ? 'calc' : x.v); } } return o; }
  setValues(v) {
    assert.equal(v.length, this.nr, 'setValues rows'); v.forEach(r => assert.equal(r.length, this.nc, 'setValues cols'));
    if (this.sh.failOn && this.sh.failOn()) throw new Error('Simulated Google error');
    this.each((x, i, j) => { const val = v[i][j]; x.v = typeof val === 'string' && val.charAt(0) === "'" ? val.slice(1) : val; x.f = ''; }); this.sh.writes++; return this;
  }
  setValue(v) { this.sh.cell(this.r, this.c).v = typeof v === 'string' && v.charAt(0) === "'" ? v.slice(1) : v; return this; }
  getFormulas() { const o = []; for (let i = 0; i < this.nr; i++) { o.push([]); for (let j = 0; j < this.nc; j++) o[i].push(this.sh.cell(this.r + i, this.c + j).f); } return o; }
  setFormulas(f) {
    assert.equal(f.length, this.nr);
    if (this.sh.failOn && this.sh.failOn('formulas')) throw new Error('Simulated Google error');
    this.each((x, i, j) => { assert.ok(/^=/.test(f[i][j]), 'formula starts with ='); x.f = f[i][j]; x.v = ''; });
    // Simulate Google dropping part of one large write, once.
    if (this.sh.dropOnce && this.nr > 3) { this.sh.dropOnce = false; this.sh.cell(this.r + 1, this.c).f = ''; }
    return this;
  }
  setFormula(f) { const x = this.sh.cell(this.r, this.c); x.f = f; x.v = ''; return this; }
  setNumberFormat() { return this; }
  setWrap() { return this; } setFontWeight() { return this; } setFontSize() { return this; } setBackground() { return this; } setFontColor() { return this; }
  clearContent() { this.each(x => { x.v = ''; x.f = ''; }); return this; }
}
class Book {
  constructor() { this.map = {}; this.names = {}; this.active = null; }
  getId() { return this.id || 'HUB'; }
  getName() { return this.title || 'Research Administration Data Hub'; }
  getSpreadsheetTimeZone() { return 'America/Denver'; }
  getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.getId() + '/edit'; }
  getSheetByName(n) { return this.map[n] || null; }
  getSheets() { return Object.values(this.map); }
  getNumSheets() { return Object.keys(this.map).length; }
  insertSheet(n, at) {
    const s = new Sheet(this, n);
    if (at === undefined) { this.map[n] = s; return s; }
    const e = Object.entries(this.map); e.splice(at, 0, [n, s]); this.map = Object.fromEntries(e); return s;
  }
  deleteSheet(s) { delete this.map[s.name]; }
  setActiveSheet(s) { this.active = s; }
  moveActiveSheet() {}
  getNamedRanges() { return Object.entries(this.names).map(([n, r]) => ({ getName: () => n, setRange: x => { this.names[n] = x; }, remove: () => { delete this.names[n]; } })); }
  setNamedRange(n, r) { this.names[n] = r; }
  toast() {}
}

function makeContext(book, files) {
  const props = {}, triggers = [], created = {}, descs = {};
  const ctx = {
    console, JSON, Date, Math,
    SpreadsheetApp: { getActiveSpreadsheet: () => book, getActive: () => book, flush: () => {},
      openById: id => { const f = files.find(x => x.getId() === id && x.book); return f ? f.book : id === 'HUB' || !created[id] ? book : created[id]; },
      create: title => { const b = new Book(); b.id = 'COPY' + Object.keys(created).length; b.title = title; b.insertSheet('Sheet1'); created[b.id] = b; return b; } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; }, deleteAllProperties: () => { Object.keys(props).forEach(k => delete props[k]); } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    ScriptApp: {
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: t => { triggers.splice(triggers.indexOf(t), 1); },
      newTrigger: h => ({ timeBased: () => ({ after: () => ({ create: () => { const t = { getHandlerFunction: () => h }; triggers.push(t); return t; } }),
        everyDays: () => ({ atHour: () => ({ create: () => { const t = { getHandlerFunction: () => h }; triggers.push(t); return t; } }) }) }) })
    },
    DriveApp: {
      getFolderById: id => { if (!files.some(f => f.folder === id)) throw new Error('No folder ' + id); const list = files.filter(f => f.folder === id); let i = 0; return { getName: () => 'Exports', getFiles: () => ({ hasNext: () => i < list.length, next: () => list[i++] }) }; },
      getFileById: id => files.find(f => f.getId() === id) || (descs[id] = descs[id] || { d: '' }, { getParents: () => ({ hasNext: () => false }), moveTo() {}, setDescription(t) { descs[id].d = t; }, getDescription: () => descs[id].d, setTrashed() {} })
    },
    MimeType: { GOOGLE_SHEETS: 'gsheet', MICROSOFT_EXCEL: 'xlsx', MICROSOFT_EXCEL_LEGACY: 'xls', CSV: 'text/csv' },
    Utilities: { parseCsv: t => require('../tools/csv').parse(t), formatDate: d => d.toISOString().slice(0, 16).replace('T', ' ') },
    Session: { getActiveUser: () => ({ getEmail: () => 'tester@example.edu' }), getScriptTimeZone: () => 'America/Denver' },
    UrlFetchApp: { fetch: url => {
      const name = decodeURIComponent(url.split('/').pop());
      const p = path.join(DATA, name);
      if (!fs.existsSync(p)) return { getResponseCode: () => 404, getContentText: () => '' };
      return { getResponseCode: () => 200, getContentText: () => fs.readFileSync(p, 'utf8') };
    } },
    HtmlService: {}
  };
  ctx.__created = created;
  vm.createContext(ctx);
  for (const f of ['Engine.gs', 'SheetIO.gs', 'Menu.gs', 'Dashboard.gs', 'Setup.gs', 'Update.gs']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'dist', 'google', f), 'utf8'), ctx, { filename: f });
  }
  vm.runInContext('this.__ = { startLoad_, continueJob, readJob_, rebuildDerived_, JOB, IO, Engine, cancelLoad_, buildTemplate, setupState, saveSetupSettings, scanExportsFolder, setupStartLoad, setupLoadProgress, setupSchedule, logoPreviewUrl, readConfig_, pageData_, runTestBuild };', ctx);
  return { ctx, props, triggers, api: ctx.__ };
}

/** A Google Sheet in the exports folder with the given tabs: { name: [rows] }. */
function sheetFile(name, tabs, updated) {
  const b = new Book(); b.id = 'BOOK ' + name;
  Object.keys(tabs).forEach(t => { const sh = b.insertSheet(t); tabs[t].forEach((r, i) => r.forEach((v, j) => { sh.cell(i + 1, j + 1).v = v; })); });
  return { folder: 'FOLDER', book: b, getId: () => b.id, getName: () => name, isTrashed: () => false, getLastUpdated: () => updated || new Date(2026, 11, 21), getMimeType: () => 'gsheet' };
}
const statusDoc = () => { const T = require('../tools/statuses_sample.json'); return sheetFile('Statuses', { 'Read me': [['words']], Statuses: T.Statuses, Workflows: T.Workflows, Types: T.Types }); };

function driveFiles() {
  return [statusDoc()].concat(fs.readdirSync(DATA).map((name, k) => {
    const text = fs.readFileSync(path.join(DATA, name), 'utf8');
    return { folder: 'FOLDER', getId: () => 'F' + k, getName: () => name, isTrashed: () => false, getLastUpdated: () => new Date(2026, 11, 20),
      getMimeType: () => 'text/csv', getBlob: () => ({ getDataAsString: () => text }) };
  }));
}

function setupBook(api) {
  const book = new Book();
  const s = book.insertSheet('Settings');
  const rows = api.Engine.settings.templateRows();
  const set = (name, v) => { const r = rows.find(x => x[0] === name); r[1] = v; };
  set('Exports folder', 'https://drive.google.com/drive/folders/FOLDER');
  set('Awards file name contains', 'InfoEd_Awards'); set('Submissions file name contains', 'InfoEd_Submissions');
  set('Expenditures file name contains', 'Oracle_Expenditures'); set('Projects file name contains', 'Oracle_Projects');
  set('Org Map file name contains', 'Org_Map'); set('Fund List file name contains', 'Fund_List');
  rows.forEach((r, i) => r.forEach((v, j) => { s.cell(i + 1, j + 1).v = v; }));
  const d = book.insertSheet('Data Dictionary');
  const presets = { awards: 'infoed-awards', submissions: 'infoed-submissions', expenditures: 'oracle-expenditures', projects: 'oracle-projects', orgmap: 'org-map', funds: 'fund-list', history: 'status-history', costshare: 'oracle-cost-share' };
  const dict = [['Fields']].concat(api.Engine.dictionary.templateRows(presets));
  dict.forEach((r, i) => r.forEach((v, j) => { d.cell(i + 1, j + 1).v = v; }));
  return book;
}

test('a full load runs as a resumable job and writes every row and formula', () => {
  const files = driveFiles();
  let env = makeContext(null, files);
  const book = setupBook(env.api);
  env = makeContext(book, files);
  const { api, triggers } = env;
  api.IO.WRITE_CHUNK = 500; api.IO.FORMULA_CHUNK = 400; api.JOB.BUDGET_MS = 1; // force many short runs
  book.insertSheet('Awards'); book.map.Awards.dropOnce = true; // Google drops part of one formula write
  let res = api.startLoad_(['orgmap', 'funds', 'projects', 'awards', 'submissions', 'expenditures', 'costshare']);
  let runs = 1;
  while (!res.done && runs < 2000) {
    assert.equal(triggers.filter(t => t.getHandlerFunction() === 'continueJob').length, 1, 'exactly one continuation trigger is waiting');
    res = vm.runInContext('runJob_()', env.ctx);
    runs++;
  }
  assert.ok(res.done && !res.failed, res.message);
  assert.ok(runs > 10, 'the job continued over several runs (' + runs + ')');
  assert.equal(triggers.length, 0, 'no trigger left behind');
  assert.equal(api.readJob_(), null);
  const csvRows = name => require('../tools/csv').parse(fs.readFileSync(path.join(DATA, name), 'utf8')).length - 1;
  const exp = book.map.Expenditures;
  assert.equal(exp.getLastRow() - 1, csvRows('Oracle_Expenditures.csv'));
  // Every calculated column has a formula on every row (including the row Google dropped).
  for (const tab of ['Awards', 'Submissions', 'Expenditures', 'Projects']) {
    const sh = book.map[tab];
    const header = sh.cells[0].map(x => x.v);
    const cfg = api.Engine.dictionary.parse(api.Engine.dictionary.templateRows({}));
    const ds = api.Engine.model.dataset(tab);
    cfg.datasets[ds.id].fields.forEach((f, j) => {
      if (!f.calc) return;
      assert.equal(header[j], f.name);
      for (let r = 2; r <= sh.getLastRow(); r++) assert.ok(sh.cell(r, j + 1).f, `${tab} row ${r} ${f.name} has a formula`);
    });
  }
  // Derived tabs and names.
  for (const t of ['Award Summary', 'Monthly Summary', 'Checks', 'Data Quality', 'Status Tracking', 'Log']) assert.ok(book.map[t], t + ' exists');
  assert.ok(book.map['Award Summary'].getLastRow() > 10);
  assert.ok(book.names.CFG_fyStartMonth && book.names.CFG_today && book.names.CFG_researchProgramTypes);
  assert.ok(!Object.keys(book.map).some(n => n.startsWith('_backup')), 'backups removed');
  assert.ok(book.map['Status Tracking'].getLastRow() >= 1 && book.map['Finished Times'].getLastRow() > 50, 'service levels worked out from Status History');
  assert.equal(book.map['Status History'].getLastRow() - 1, csvRows('Status_History.csv'));
  assert.equal(book.map['Cost Share'].getLastRow() - 1, csvRows('Cost_Share.csv'));
  assert.ok(book.map.Statuses.getLastRow() > 20 && book.map.Types.getLastRow() > 10 && book.map.Workflows.getLastRow() > 10, 'the Statuses document is loaded with them');
  const log = book.map.Log.cells.map(r => r.map(x => x.v));
  assert.ok(log.some(r => r[1] === 'Load' && r[3] === 'OK'), 'load logged');
  // The AI copy: DATA and GUIDE in a new file named on Settings.
  const copies = Object.values(env.ctx ? env.ctx.__created : {});
  if (env.ctx) {
    assert.equal(copies.length, 1, 'one AI copy file');
    const data = copies[0].map.DATA, guide = copies[0].map.GUIDE;
    assert.ok(data && guide, 'DATA and GUIDE tabs');
    assert.deepEqual(data.cells[0].slice(0, 3).map(x => x.v), ['Dataset', 'Data Hub row', 'Data Hub rows']);
    assert.ok(data.getLastRow() > 100, 'DATA rows');
    assert.ok(guide.cells.some(r => r[0].v === '[section] Measures'), 'GUIDE has measures');
    assert.ok(!copies[0].map.Sheet1, 'no stray Sheet1');
    for (const t of ['Award Summary', 'Projects', 'Status History', 'Finished Times', 'Org Map', 'Statuses', 'Types', 'Workflows']) {
      assert.ok(copies[0].map[t] && copies[0].map[t].getLastRow() > 1, t + ' is in the AI copy');
      assert.ok(!copies[0].map[t].cells.some(r => r.some(x => x.f)), t + ' holds values only');
    }
    assert.equal(copies[0].map['Status History'].getLastRow(), book.map['Status History'].getLastRow());
    assert.ok(guide.cells.some(r => r[0].v === 'Award Summary' && /Co-PIs/.test(r[3].v)), 'GUIDE lists the tabs and their columns');
    const settings = book.map.Settings.cells.map(r => r.map(x => x.v));
    assert.ok(settings.some(r => r[0] === 'AI copy file' && /COPY0/.test(r[1])), 'AI copy link on Settings');
    env.ctx.writeAiCopy_();
    let again = vm.runInContext('startAiCopy_()', env.ctx);
    while (!again.done) again = vm.runInContext('runJob_()', env.ctx);
    assert.match(again.message, /^AI copy written/);
    assert.ok(copies[0].map.DATA && copies[0].map['Award Summary'], 'written again on its own');
    assert.equal(Object.keys(env.ctx.__created).length, 1, 'the next write reuses the same file');
  }
});

test('a failed load puts the previous data back', () => {
  const files = driveFiles();
  let env = makeContext(null, files);
  const book = setupBook(env.api);
  env = makeContext(book, files);
  const { api } = env;
  api.IO.WRITE_CHUNK = 500;
  // First, a good load of the reference lists and awards.
  let res = api.startLoad_(['orgmap', 'projects', 'awards']);
  while (!res.done) res = vm.runInContext('runJob_()', env.ctx);
  assert.ok(!res.failed, res.message);
  const before = JSON.stringify(book.map.Awards.cells.map(r => r.map(x => x.v + '|' + x.f)));
  // Now a load that fails while writing formulas on the Awards tab.
  let calls = 0;
  const fail = () => (book.map.Awards.failOn = what => what === 'formulas' && ++calls > 1);
  fail();
  res = api.startLoad_(['awards']);
  while (!res.done) res = vm.runInContext('runJob_()', env.ctx);
  assert.ok(res.failed, 'the load reports the failure');
  assert.match(res.message, /previous data was put back/);
  delete book.map.Awards.failOn;
  const after = JSON.stringify(book.map.Awards.cells.map(r => r.map(x => x.v + '|' + x.f)));
  assert.equal(after, before, 'Awards is exactly as it was');
  assert.ok(!Object.keys(book.map).some(n => n.startsWith('_backup')));
});

test('a cut-off export is refused unless forced', () => {
  const files = driveFiles();
  let env = makeContext(null, files);
  const book = setupBook(env.api);
  env = makeContext(book, files);
  const { api } = env;
  let res = api.startLoad_(['orgmap', 'projects', 'expenditures']);
  while (!res.done) res = vm.runInContext('runJob_()', env.ctx);
  const f = files.find(x => x.getName() === 'Oracle_Expenditures.csv');
  const text = f.getBlob().getDataAsString().split('\n').slice(0, 50).join('\n');
  f.getBlob = () => ({ getDataAsString: () => text });
  res = api.startLoad_(['expenditures']);
  while (!res.done) res = vm.runInContext('runJob_()', env.ctx);
  assert.ok(res.failed, res.message + ' / rows now ' + book.map.Expenditures.getLastRow());
  assert.match(res.message, /cut off/);
  res = api.startLoad_(['expenditures'], { force: true });
  while (!res.done) res = vm.runInContext('runJob_()', env.ctx);
  assert.ok(!res.failed, res.message);
  assert.equal(book.map.Expenditures.getLastRow(), 50); // header + 49 rows
});


test('the owner builds the template with sample data; an institution sets up its copy and replaces the sample', () => {
  const files = driveFiles();
  const book = new Book();
  book.insertSheet('Sheet1');
  const env = makeContext(book, files);
  const { api } = env;
  const res = api.buildTemplate();
  assert.ok(res.done && !res.failed, res.message);
  const names = Object.keys(book.map);
  api.Engine.template.TABS.forEach(t => assert.ok(names.includes(t.name), t.name));
  assert.ok(!names.includes('Sheet1'), 'blank sheet removed');
  assert.equal(names[0], 'Start Here');
  assert.ok(book.map['Award Summary'].hidden && book.map.Log.hidden && !book.map.Awards.hidden);
  let cfg = api.readConfig_();
  assert.equal(cfg.settings.sampleData, true);
  assert.ok(book.map.Expenditures.getLastRow() > 100, 'sample expenditures loaded');
  const start = book.map['Start Here'].cells.map(r => r[0] && r[0].v).join('\n');
  assert.match(start, /made-up sample data/);
  // The Data Dictionary holds its sections; formula templates are stored as text.
  const dict = book.map['Data Dictionary'].cells.map(r => r[0] && r[0].v);
  assert.ok(dict.includes('Fields') && dict.includes('Notes'));
  assert.equal(cfg.workflows.workflows.length, 4);
  assert.ok(cfg.config.datasets.awards.fields.find(f => f.name === 'Fiscal Year').formula.startsWith('=IF('));
  // The panel's state.
  let st = api.setupState();
  assert.equal(st.settings.sampleData, true);
  assert.equal(st.settings.datasets.length, 10);
  assert.equal(st.yearColors.length, 5);
  // Branding and fiscal year, with validation.
  assert.throws(() => api.saveSetupSettings({ fyStartMonth: 4 }, []), /January, July or October/);
  assert.throws(() => api.saveSetupSettings({ brandColor: 'blue' }, []), /HEX/);
  assert.throws(() => api.saveSetupSettings({ accentColor: 'Pantone 172 C' }, []), /Pantone/);
  st = api.saveSetupSettings({ brandColor: '0, 51, 160', accentColor: 'rgb(214, 67, 9)' }, []);
  assert.equal(st.settings.brandColor, '#0033a0');
  assert.equal(st.settings.accentColor, '#d64309');
  st = api.saveSetupSettings({ accentColor: '' }, []);
  assert.equal(st.settings.accentColor, '');
  st = api.saveSetupSettings({ institutionName: 'Example State University', brandColor: '#117733', fyStartMonth: '10' }, []);
  assert.equal(st.settings.institutionName, 'Example State University');
  assert.equal(api.readConfig_().settings.fyStartMonth, 10);
  st = api.saveSetupSettings({ fyStartMonth: '7' }, []);
  // Data: point at the folder and check it.
  st = api.saveSetupSettings({ dataFolder: 'https://drive.google.com/drive/folders/FOLDER' }, [
    { id: 'awards', file: 'InfoEd_Awards' }, { id: 'submissions', file: 'InfoEd_Submissions' }, { id: 'expenditures', file: 'Oracle_Expenditures' },
    { id: 'projects', file: 'Oracle_Projects' }, { id: 'orgmap', file: 'Org_Map' }, { id: 'funds', file: 'Fund_List' }, { id: 'history', file: '' }]);
  const scan = api.scanExportsFolder();
  assert.equal(scan.folderName, 'Exports');
  const by = Object.fromEntries(scan.datasets.map(d => [d.dataset, d]));
  assert.equal(by.awards.preset, 'infoed-awards');
  assert.equal(by.awards.missing.length, 0);
  assert.equal(by.history.file, '', 'Status History not used');
  assert.equal(by.statuses.file, 'Statuses');
  assert.ok(!by.types && !by.wfsteps, 'one line for the Statuses document');
  assert.match(api.scanExportsFolder('nope').error, /Cannot open/);
  // First real load (status left out): replaces the sample, clears sample-only tabs and history.
  book.map['Finished Times'] || book.insertSheet('Finished Times');
  book.map['Finished Times'].appendRow(['sample history']);
  let r = api.setupStartLoad();
  while (!r.done) r = vm.runInContext('runJob_()', env.ctx);
  assert.ok(!r.failed, r.message);
  cfg = api.readConfig_();
  assert.equal(cfg.settings.sampleData, false);
  const hs = book.map['Status History'].cells.map(r => r.map(x => x.v)).filter(r => r[0]);
  assert.ok(hs.length > 10 && hs.slice(1).every(r => /^First status seen/.test(r[7])), 'the sample history is gone; the Data Hub started its own');
  assert.ok(!book.map['Finished Times'].cells.some(r => r[0].v === 'sample history'), 'sample times cleared');
  assert.ok(book.map.Awards.getLastRow() > 10);
  assert.ok(!book.map['Start Here'].cells.map(r => r[0] && r[0].v).join('\n').includes('made-up sample data'));
  assert.equal(api.setupLoadProgress().running, false);
  // Schedule.
  st = api.setupSchedule(true);
  assert.equal(st.schedule, true);
  st = api.setupSchedule(false);
  assert.equal(st.schedule, false);
  // Dashboard pages: built on refresh, and readable for a state (the mock does not calculate, so check structure).
  api.rebuildDerived_();
  assert.ok(book.map.DASH_Expenditures && book.map.DASH_Check, 'DASH tabs built');
  const pg = api.pageData_('Expenditures', { period: 'q1', college: 'EN' });
  assert.deepEqual(Object.keys(pg.blocks).sort(), ['by_category', 'by_college', 'by_month', 'by_type', 'tiles', 'top_sponsors', 'top_sponsors:top']);
  assert.equal(pg.months.from, 1); assert.equal(pg.months.to, 3);
  assert.equal(book.map.DASH_Expenditures.cell(16, 2).v, 'EN', 'college choice typed into column B');
  assert.ok(pg.blocks.by_category.rows.length >= 5 && pg.blocks['top_sponsors:top'].rows.length === 10);
  assert.match(api.runTestBuild(), /Test build: 9 runs/);
  assert.ok(book.map['Test Results'].getLastRow() === 10);
  assert.equal(api.logoPreviewUrl('https://drive.google.com/file/d/ABCDEFGHIJKLMNOPQRSTUV/view'), 'https://drive.google.com/thumbnail?id=ABCDEFGHIJKLMNOPQRSTUV&sz=w200');
});


test('the template is rebuilt in the same Sheet: old tabs, names and triggers go, and real data is refused', () => {
  const book = new Book(); book.insertSheet('Sheet1');
  const { api, ctx, triggers } = makeContext(book, driveFiles());
  assert.ok(!api.buildTemplate().failed);
  // What an older version left behind.
  book.insertSheet('Status Map'); book.insertSheet('DASH_Old').hidden = true; book.names.CFG_ncTypes = {};
  book.map['Data Dictionary'].cell(3, 6).v = '=OLD()';
  vm.runInContext("ScriptApp.newTrigger('dailyLoad').timeBased().everyDays(1).atHour(6).create()", ctx);
  // Google fails twice while the tabs change, and an earlier try stopped part way.
  const ins = book.insertSheet.bind(book); let bad = 2, order = [];
  book.insertSheet = (n, at) => { if (n === 'Settings' && bad-- > 0) throw new Error('Service Spreadsheets failed while accessing document with id X.'); return ins(n, at); };
  const del = book.deleteSheet.bind(book); book.deleteSheet = x => { order.push(x.name); del(x); };
  ctx.Utilities.sleep = () => {};
  let r = vm.runInContext('rebuildTemplate()', ctx);
  while (!r.done) r = vm.runInContext('runJob_()', ctx);
  assert.ok(!r.failed, r.message);
  assert.ok(order.indexOf('DASH_Overview') < order.indexOf('Award Summary') && order.indexOf('Award Summary') < order.indexOf('Expenditures') && order.indexOf('Expenditures') < order.indexOf('Awards'), 'formula tabs go first');
  assert.ok(!book.map['Status Map'] && !book.map.DASH_Old && !book.map.Sheet1 && !book.names.CFG_ncTypes && book.names.CFG_idParts);
  assert.notEqual(book.map['Data Dictionary'].cell(3, 6).v, '=OLD()');
  api.Engine.template.TABS.forEach(t => assert.ok(book.map[t.name], t.name));
  assert.ok(book.map.Expenditures.getLastRow() > 100 && book.map['Status History'].getLastRow() > 100 && book.map['Cost Share'].getLastRow() > 1, 'sample data loaded again');
  assert.equal(book.map.Log.getLastRow(), 1, 'the log is empty');
  assert.equal(triggers.length, 0, 'no morning refresh left on');
  assert.equal(book.getId(), 'HUB', 'same Sheet, same link');
  book.map.Settings.cells.find(x => x[0].v === 'Sample data loaded')[1].v = 'No';
  assert.throws(() => vm.runInContext('rebuildTemplate()', ctx), /real data/);
  // Stopped part way: default Settings, no data. It can be run again.
  ['Awards', 'Submissions', 'Expenditures'].forEach(n => delete book.map[n]);
  r = vm.runInContext('rebuildTemplate()', ctx);
  while (!r.done) r = vm.runInContext('runJob_()', ctx);
  assert.ok(!r.failed && book.map.Awards.getLastRow() > 10);
});

test('a run cut off by Google (no chance to save) is carried on by the watchdog trigger', () => {
  const files = driveFiles();
  let env = makeContext(null, files);
  const book = setupBook(env.api);
  env = makeContext(book, files);
  const { api, triggers } = env;
  api.IO.WRITE_CHUNK = 500;
  // Simulate Google killing the run in the middle of the "derived" step: the step throws an uncatchable stop.
  vm.runInContext(`
    var __kill = true;
    var __orig = rebuildDerived_;
    rebuildDerived_ = function (cfg) { if (__kill) { __kill = false; throw { googleKilled: true }; } return __orig(cfg); };
    var __runJob = runJob_;
    runJob_ = function () { try { return __runJob(); } catch (e) { if (e && e.googleKilled) return { killed: true }; throw e; } };
  `, env.ctx);
  // The kill must bypass the job's own error handling, as a real timeout does.
  vm.runInContext(`
    var __runStep = runStep_;
    runStep_ = function (job, step, ctx, t0) { if (step.kind === 'derived' && __kill) { __kill = false; throw { googleKilled: true, rethrow: true }; } return __runStep(job, step, ctx, t0); };
  `, env.ctx);
  vm.runInContext(`
    var __restore = restoreBackups_;
    restoreBackups_ = function (job) { throw { googleKilled: true }; };
  `, env.ctx);
  let res = api.startLoad_(['orgmap', 'projects', 'awards']);
  // The run "died": the watchdog trigger is waiting and the job is saved before the derived step.
  assert.ok(api.readJob_(), 'job still saved');
  assert.equal(api.readJob_().steps[api.readJob_().i].kind, 'derived');
  assert.equal(triggers.filter(t => t.getHandlerFunction() === 'continueJob').length, 1, 'watchdog trigger waiting');
  vm.runInContext('restoreBackups_ = __restore;', env.ctx);
  res = vm.runInContext('runJob_()', env.ctx);
  while (!res.done) res = vm.runInContext('runJob_()', env.ctx);
  assert.ok(!res.failed, res.message);
  assert.equal(api.readJob_(), null);
  assert.ok(!Object.keys(book.map).some(n => n.startsWith('_backup')));
  assert.equal(triggers.length, 0);
});


test('Refresh runs as a job and never clears the sample data', () => {
  const files = driveFiles();
  const book = new Book();
  book.insertSheet('Sheet1');
  const env = makeContext(book, files);
  const { api } = env;
  let res = api.buildTemplate();
  while (!res.done) res = vm.runInContext('runJob_()', env.ctx);
  const before = book.map.Expenditures.getLastRow();
  res = vm.runInContext('startLoad_([], { refreshOnly: true })', env.ctx);
  while (!res.done) res = vm.runInContext('runJob_()', env.ctx);
  assert.ok(!res.failed, res.message);
  assert.match(res.message, /Refresh finished/);
  assert.equal(book.map.Expenditures.getLastRow(), before, 'sample rows kept');
  assert.equal(api.readConfig_().settings.sampleData, true);
  assert.ok(book.map.Charts.getLastRow() > 20, 'Charts tab filled');
  assert.ok(book.map.DASH_Overview && book.map.DASH_Health && book.map.DASH_Timeline);
  assert.equal(Object.keys(env.ctx.__created).length, 0, 'no AI copy while the sample data is loaded');
});


test('a Measures tab from an older version gets the new measures, and refresh still builds every page', () => {
  const files = driveFiles();
  const book = new Book();
  book.insertSheet('Sheet1');
  const env = makeContext(book, files);
  const { api } = env;
  let res = api.buildTemplate();
  while (!res.done) res = vm.runInContext('runJob_()', env.ctx);
  // Simulate the old tab: drop the newer measures.
  const m = book.map.Measures;
  m.cells = m.cells.filter(r => !/^hl_(end|ahead|budget_active|overspent$)/.test(String(r[0] && r[0].v)));
  m.cell(5, 2).v = 'Proposals sent (my wording)';
  res = vm.runInContext('startLoad_([], { refreshOnly: true })', env.ctx);
  while (!res.done) res = vm.runInContext('runJob_()', env.ctx);
  assert.ok(!res.failed, res.message);
  assert.ok(book.map.DASH_Health, 'Health page built');
  const ids = m.cells.map(r => r[0] && r[0].v);
  ['hl_end30', 'hl_end60', 'hl_end90', 'hl_ahead'].forEach(id => assert.ok(ids.includes(id), id + ' added'));
  assert.equal(m.cell(5, 2).v, 'Proposals sent (my wording)', 'edited row kept');
});

test('a stuck job from the older version is split into one step per tab, and unchanged tabs are not rewritten', () => {
  const files = driveFiles();
  const book = new Book();
  book.insertSheet('Sheet1');
  const env = makeContext(book, files);
  const { api } = env;
  let res = api.buildTemplate();
  while (!res.done) res = vm.runInContext('runJob_()', env.ctx);
  // An old-style job: one big "derived" step.
  vm.runInContext(`saveJob_({ started: Date.now(), refreshOnly: true, datasets: [], files: {}, steps: [{ kind: 'derived' }, { kind: 'status' }, { kind: 'quality' }, { kind: 'finish' }], i: 0, notes: [] })`, env.ctx);
  const writesBefore = book.map['Award Summary'].writes;
  res = vm.runInContext('runJob_()', env.ctx);
  while (!res.done) res = vm.runInContext('runJob_()', env.ctx);
  assert.ok(!res.failed, res.message);
  assert.equal(book.map['Award Summary'].writes, writesBefore, 'Award Summary unchanged, so not rewritten');
  assert.ok(book.map.DASH_Health && book.map.DASH_Timeline);
  const idx = JSON.parse(vm.runInContext("PropertiesService.getScriptProperties().getProperty('DASH_INDEX')", env.ctx));
  ['DASH_Overview', 'DASH_Submissions', 'DASH_Awards', 'DASH_Expenditures', 'DASH_Health', 'DASH_Timeline', 'DASH_Check'].forEach(n => assert.ok(idx[n], n + ' indexed'));
});

test('a dataset added on the Data Dictionary loads, gets measures and charts, and replaces its Coming soon card', () => {
  // A made-up receivables export, matched to awards by number.
  const csv = require('../tools/csv');
  const awards = csv.parse(fs.readFileSync(path.join(DATA, 'InfoEd_Awards.csv'), 'utf8'));
  const ids = awards.slice(1, 41).map(r => r[0]);
  const rec = [['Invoice Number', 'Award Number', 'Invoice Date', 'Amount Due', 'Customer']].concat(ids.map((id, i) =>
    ['INV' + (1000 + i), id, (i % 6 + 7) + '/15/2026', String(1000 + i * 250), 'Sponsor ' + (i % 3)]));
  const text = rec.map(r => r.join(',')).join('\n');
  const files = driveFiles().concat([{ folder: 'FOLDER', getId: () => 'FREC', getName: () => 'AR_Receivables.csv', isTrashed: () => false,
    getLastUpdated: () => new Date(2026, 11, 20), getMimeType: () => 'text/csv', getBlob: () => ({ getDataAsString: () => text }) }]);
  let env = makeContext(null, files);
  const book = setupBook(env.api);
  // Dictionary rows for the new dataset (added at the end of the Fields section, before Workflows).
  const d = book.map['Data Dictionary'];
  const rows = d.cells.map(r => r.map(x => x.v));
  const wfAt = rows.findIndex(r => r[0] === 'Workflows');
  const H = rows[1];
  const mk = (field, yours, type, key) => { const r = H.map(() => ''); r[H.indexOf('Dataset')] = 'Receivables'; r[H.indexOf('Standard field')] = field;
    r[H.indexOf('Your column name')] = yours; r[H.indexOf('Type')] = type; r[H.indexOf('Key')] = key; return r; };
  const add = [mk('Invoice', 'Invoice Number', 'text', 'Record ID'), mk('Award Number', 'Award Number', 'text', 'Award'),
    mk('Invoice Date', 'Invoice Date', 'date', 'Date'), mk('Amount Due', 'Amount Due', 'money', 'Amount'), mk('Customer', 'Customer', 'text', '')];
  const all = rows.slice(0, wfAt - 1).concat(add, rows.slice(wfAt - 1));
  book.map['Data Dictionary'] = null; delete book.map['Data Dictionary'];
  const d2 = book.insertSheet('Data Dictionary');
  all.forEach((r, i) => r.forEach((v, j) => { d2.cell(i + 1, j + 1).v = v; }));
  // A chart of its own on the Charts tab.
  env = makeContext(book, files);
  const { api } = env;
  api.JOB.BUDGET_MS = 100000;
  const cfg = api.readConfig_();
  assert.ok(api.Engine.model.dataset('Receivables'), 'the dataset joined the model');
  assert.equal(cfg.settings.file_x_receivables, 'Receivables', 'file name defaults to the dataset name');
  let res = api.startLoad_(api.Engine.model.DATASETS.map(x => x.id));
  let runs = 1;
  while (!res.done && runs < 500) { res = vm.runInContext('runJob_()', env.ctx); runs++; }
  assert.ok(res.done && !res.failed, res.message);
  const sh = book.map.Receivables;
  assert.ok(sh, 'Receivables tab');
  assert.equal(sh.getLastRow() - 1, 40);
  const hdr = sh.cells[0].map(x => x.v);
  ['Fiscal Year', 'Fiscal Month', 'Proposal Key', 'Department Code', 'College Code', 'Sponsor', 'PI'].forEach(f => assert.ok(hdr.indexOf(f) >= 0, f + ' column added'));
  assert.ok(sh.cell(2, hdr.indexOf('Fiscal Year') + 1).f, 'Fiscal Year is a formula');
  const measures = book.map.Measures.cells.map(r => r[0].v);
  assert.ok(measures.indexOf('x_receivables_count') >= 0 && measures.indexOf('x_receivables_amount') >= 0, 'measures added to the Measures tab');
  const health = book.map.DASH_Health.cells.map(r => r[0].v);
  assert.ok(health.indexOf('[block] x_receivables_y') >= 0, 'formula block on DASH_Health');
  const pages = api.Engine.pages.list({});
  const hp = pages.find(p => p.id === 'Health');
  assert.ok(!hp.charts.some(c => c.id === 'hl_ar'), 'Coming soon card replaced');
  assert.ok(hp.charts.some(c => c.id === 'x_receivables_tiles') && hp.charts.some(c => c.id === 'x_receivables_dept'), 'charts in its place');
  const charts = book.map.Charts.cells.map(r => r[2] && r[2].v);
  assert.ok(charts.indexOf('x_receivables_years') >= 0, 'its charts are listed on the Charts tab');
  // Its formulas read the Receivables tab (the mock does not calculate; the LibreOffice check does).
  const dh = book.map.DASH_Health, at = health.indexOf('[block] x_receivables_y');
  const f = dh.cells[at + 2].map(x => x.f).filter(Boolean).join(' ');
  assert.ok(/Receivables!/.test(f) && /SUMIFS|COUNTIFS/.test(f), 'block formulas read the Receivables tab');
});


test('Install update downloads a release, backs up the code, replaces our files and republishes', () => {
  const files = driveFiles();
  let env = makeContext(null, files);
  const book = setupBook(env.api);
  env = makeContext(book, files);
  const ctx = env.ctx, crypto = require('crypto');
  const DIST = path.join(ROOT, 'dist', 'google');
  const release = JSON.parse(fs.readFileSync(path.join(DIST, 'release.json'), 'utf8'));
  // A pretend newer release on GitHub, made of today's built files.
  const project = { files: [{ name: 'Engine', type: 'SERVER_JS', source: 'old engine' }, { name: 'appsscript', type: 'JSON', source: '{}' },
    { name: 'MyOwnHelpers', type: 'SERVER_JS', source: 'function mine() {}' }] };
  const calls = [];
  let corrupt = false;
  ctx.UrlFetchApp = { fetch: (url, opt) => {
    opt = opt || {};
    calls.push((opt.method || 'get').toUpperCase() + ' ' + url.replace(/^https:\/\/[^/]+/, ''));
    const ok = body => ({ getResponseCode: () => 200, getContentText: () => (typeof body === 'string' ? body : JSON.stringify(body)) });
    // GitHub's API is often rate-limited for Apps Script: the Data Hub must not depend on it.
    if (/api\.github\.com/.test(url)) return { getResponseCode: () => 403, getContentText: () => '{"message":"API rate limit exceeded"}' };
    if (/raw\.githubusercontent\.com/.test(url)) {
      assert.ok(/\/(main|data-hub-v9\.9\.9)\/SA-1019-V1-Research-Administration-Data-Hub\/dist\/google\//.test(url), 'reads main or the release tag: ' + url);
      const f = decodeURIComponent(url.split('/').pop());
      let t = fs.readFileSync(path.join(DIST, f), 'utf8');
      if (f === 'release.json') { const j = JSON.parse(t); j.version = '9.9.9'; t = JSON.stringify(j); }
      if (/\/main\//.test(url) && f !== 'release.json') throw new Error('files come from the tag');
      if (corrupt && f === 'Engine.gs') t = t.slice(0, 100);
      return ok(t);
    }
    const m = /script\.googleapis\.com\/v1\/projects\/SCRIPT(\/.*)$/.exec(url);
    assert.ok(m, 'unexpected fetch ' + url);
    if (m[1] === '/content' && (opt.method || 'get') === 'get') return ok(project);
    if (m[1] === '/content') { project.files = JSON.parse(opt.payload).files; return ok({}); }
    if (m[1] === '/versions') return ok({ versionNumber: 7 });
    if (m[1] === '/deployments' && (opt.method || 'get') === 'get') return ok({ deployments: [{ deploymentId: 'HEAD', entryPoints: [] }, { deploymentId: 'WEB', entryPoints: [{ entryPointType: 'WEB_APP' }] }] });
    if (/^\/deployments\//.test(m[1])) { project.deployedVersion = JSON.parse(opt.payload).deploymentConfig.versionNumber; project.deployed = m[1]; return ok({}); }
    throw new Error('unexpected ' + url);
  } };
  ctx.ScriptApp.getScriptId = () => 'SCRIPT';
  ctx.ScriptApp.getOAuthToken = () => 'TOKEN';
  ctx.Utilities.DigestAlgorithm = { SHA_256: 'sha256' };
  ctx.Utilities.Charset = { UTF_8: 'utf8' };
  ctx.Utilities.computeDigest = (alg, text) => Array.from(crypto.createHash('sha256').update(text, 'utf8').digest()).map(b => (b > 127 ? b - 256 : b));
  const backups = [];
  ctx.DriveApp.createFile = (name, text) => { const f = { getId: () => 'BK' + backups.length, getUrl: () => 'https://drive/BK', name, text, moveTo() {}, getBlob: () => ({ getDataAsString: () => text }) }; backups.push(f); return f; };
  const getFile = ctx.DriveApp.getFileById;
  ctx.DriveApp.getFileById = id => backups.find(b => b.getId() === id) || getFile(id);
  const alerts = [];
  ctx.SpreadsheetApp.getUi = () => ({ alert: (a, b) => { alerts.push(String(b || a)); return 'YES'; }, Button: { YES: 'YES' }, ButtonSet: { YES_NO: 1, OK: 0 } });
  ctx.SpreadsheetApp.getActive = () => Object.assign(book, { toast() {} });

  assert.ok(ctx.compareVersions_('1.0.0-dev', '1.0.0') < 0 && ctx.compareVersions_('1.10.0', '1.9.3') > 0 && ctx.compareVersions_('2.0', '2.0.0') === 0);
  // A damaged download changes nothing.
  corrupt = true;
  vm.runInContext('menuInstallUpdate()', ctx);
  assert.ok(/did not download completely/.test(alerts.pop()));
  assert.equal(project.files[0].source, 'old engine');
  corrupt = false;
  vm.runInContext('menuInstallUpdate()', ctx);
  assert.ok(/Version 9\.9\.9 is installed/.test(alerts.pop()), 'installed');
  const names = project.files.map(f => f.name).sort();
  same(names, release.files.map(f => f.name).concat(['MyOwnHelpers']).sort());
  assert.equal(project.files.find(f => f.name === 'Engine').source, fs.readFileSync(path.join(DIST, 'Engine.gs'), 'utf8'));
  assert.equal(project.deployedVersion, 7);
  assert.equal(project.deployed, '/deployments/WEB', 'only the web app deployment is republished');
  assert.equal(backups.length, 1);
  assert.equal(JSON.parse(backups[0].text).files[0].source, 'old engine', 'old code backed up');
  assert.ok(env.triggers.some(t => t.getHandlerFunction() === 'afterUpdate'), 'finishes in the new code');
  vm.runInContext('afterUpdate()', ctx);
  assert.ok(!env.triggers.some(t => t.getHandlerFunction() === 'afterUpdate'));
  const log = book.map.Log.cells.map(r => r.map(x => x.v).join(' | '));
  assert.ok(log.some(l => /Now running version/.test(l)), 'after-update step logged');
  assert.ok(log.some(l => /Refresh started|Refresh \|/.test(l)), 'refresh started after the update');
  if (ctx.__.readJob_()) vm.runInContext('cancelLoad_()', ctx);
  // Undo puts the old code back.
  vm.runInContext('menuUndoUpdate()', ctx);
  assert.equal(project.files.find(f => f.name === 'Engine').source, 'old engine');
  assert.ok(project.files.some(f => f.name === 'MyOwnHelpers'));
});

function same(a, b) { assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b))); }

test('no Projects export: it is built from the others; the Org Map comes from a live hierarchy sheet; statuses come from Awards', () => {
  const csv = (name, updated, rows) => { const text = rows.map(r => r.map(v => '"' + v + '"').join(',')).join('\n'); return { folder: 'FOLDER', getId: () => name, getName: () => name, isTrashed: () => false,
    getLastUpdated: () => updated, getMimeType: () => 'text/csv', getBlob: () => ({ getDataAsString: () => text }) }; };
  const AH = ['Proposal ID', 'Current Proposal Status', 'Current Proposal Status Date', 'Sponsor', 'Department', 'Principal Investigator', 'Award Type', 'Award Increment Award Date', 'Award Increment Start Date', 'Award Increment End Date', ' Award Increment Total Sponsor Costs '];
  const awards = [['7001', 'Award Received', '6/1/2026', 'NSF', '110 Biology', 'Ada', 'Initial', '7/1/2025', '7/1/2025', '6/30/2027', ' $1,000.00 '], ['7001.M', 'Closed', '1/1/2026', 'Penn', 'Old Center (Inactive)', 'Bo', 'Initial', '7/1/2015', '7/1/2015', '6/30/2020', ' $500.00 '],
    ['5000900', 'Awarded', '6/1/2026', 'NIH', '110 Biology', 'Cy', 'Initial', '7/1/2025', '7/1/2025', '6/30/2027', ' $(20.00)']];
  const SH = ['System status', 'System sub-status', 'Dashboard status', 'Counts as submitted', 'Award state', 'Outcome', 'Effective from', 'Effective to'];
  const DOC = { Statuses: [SH, ['Award Received', '', 'Contracting', 'Yes', 'Pending', 'Won', '', ''], ['Awarded', '', '', 'Yes', 'Open', 'Won', '', ''], ['Closed', '', '', 'Yes', 'Closed', 'Won', '', '']],
    Types: [['Record', 'System type', 'Category', 'Counts', 'Include dollars', 'Include in days to award'], ['Submission', 'New', 'Original', 'Yes', 'Yes', 'Yes'], ['Award', 'Initial', 'Original', 'Yes', 'Yes', '']],
    Workflows: [['Workflow', 'Step', 'System status', 'System sub-status', 'Team', 'Clock', 'Waiting on', 'Target days', 'Ends the workflow'], ['New Award', 1, 'Award Received', '', 'Contracts', 'Running', '', 5, 'No'], ['New Award', 2, 'Awarded', '', '', 'Stopped', '', '', 'Yes'], ['New Award', 3, 'Closed', '', '', 'Stopped', '', '', 'Yes']] };
  const hb = new Book(); hb.id = 'HIER'; hb.insertSheet('Fund').appendRow(['not this one']);
  const H = hb.insertSheet('Department');
  [['Hierarchy Name:', '', '', '', '', 'x'], ['ALL', '', '', '', '', 'All'], ['', 'PRES', '', '', '', 'President'], ['', '', 'PROV', '', '', 'Provost'], ['', '', '', 'COAS', '', 'Arts and Sciences'], ['', '', '', '', 110, 'Biology']]
    .forEach((r, i) => r.forEach((v, j) => { H.cell(i + 1, j + 1).v = v; }));
  const files = [csv('Awards_06-30-2026.csv', new Date(2026, 6, 1), [AH].concat(awards)), csv('Awards_05-31-2026.csv', new Date(2026, 8, 1), [AH]),
    csv('Submissions_06-30-2026.csv', new Date(2026, 6, 1), [['Proposal ID', 'Current Proposal Status', 'Sponsor', 'Department', 'Submission Type', 'Submission Processed Date', ' Requested Increment Amount '], ['7001', 'Award Received', 'NSF', '110 Biology', 'New', '2/1/2025', ' $900.00 ']]),
    csv('Expenditures_06-30-2026.csv', new Date(2026, 6, 1), [['Award Number', 'Project Number', 'Expenditure Org Code', 'Fund Code', 'Expenditure Category', 'Accounting Period', ' Amount '],
      ['6000100', 'P1', '110', '4010', 'Salary', 'Jul-25', ' $100.00 '], ['6000200', 'P2', '110', '4010', 'Salary', 'Jul-16', ' $(40.00)'], ['5000900', 'P3', '110', '4010', 'F&A', 'Jul-25', ' $-   ']]),
    csv('Master ID List.csv', new Date(2026, 6, 1), [['Proposal ID', 'Award Number'], ['7001', '6000100'], ['7001.M', '6000200']]),
    csv('Cost Share_06-30-2026.csv', new Date(2026, 6, 1), [['Award Number', 'Project Number', 'Expenditure Org Code', 'Fund Code', 'Expenditure Category', 'Accounting Period', ' Amount '], ['6000100', 'P9', '110', '4019', 'Salary', 'Aug-25', ' $25.00 ']]),
    sheetFile('Statuses', DOC, new Date(2026, 6, 1)),
    { folder: 'FOLDER', book: hb, getId: () => 'HIER', getName: () => 'Organization Hierarchies for Reporting', isTrashed: () => false, getLastUpdated: () => new Date(2020, 0, 1), getMimeType: () => 'gsheet' }];
  const book = new Book(); book.insertSheet('Sheet1');
  const env = makeContext(book, files), { api, ctx } = env;
  ctx.Utilities.DigestAlgorithm = { MD5: 1 }; ctx.Utilities.computeDigest = (a, t) => Array.from(require('crypto').createHash('md5').update(t).digest()); ctx.Utilities.base64Encode = b => Buffer.from(b).toString('base64');
  vm.runInContext('buildTabs_({ presets: true })', ctx);
  book.map['Org Map Additions'].appendRow(['OLD', 'Old Center (Inactive)', 'COAS', 'Arts and Sciences']);
  api.saveSetupSettings({ dataFolder: 'https://drive.google.com/drive/folders/FOLDER', asOf: '2026-06-30', sameIds: 'Yes' }, [{ id: 'orgmap', file: 'Organization Hierarchies' }]);
  const scan = Object.fromEntries(api.scanExportsFolder().datasets.map(d => [d.dataset, d]));
  ['awards', 'submissions', 'expenditures', 'idlist', 'orgmap', 'statuses', 'costshare'].forEach(id => assert.deepEqual(Array.from(scan[id].missing), [], id + ' columns recognized'));
  assert.equal(scan.awards.file, 'Awards_06-30-2026.csv', 'the date in the name decides');
  assert.equal(scan.projects.file, '');
  assert.equal(scan.history.file, '', 'the Statuses document is not taken for a Status History');
  const run = r => { while (!r.done) r = vm.runInContext('runJob_()', ctx); assert.ok(!r.failed, r.message); return r; };
  run(api.setupStartLoad());
  const tab = n => { const c = book.map[n].cells.map(r => r.map(x => x.f || x.v)), h = c[0]; return c.slice(1).filter(r => r.some(v => v !== '')).map(r => Object.fromEntries(h.map((k, i) => [k, r[i]]))); };
  assert.deepEqual(tab('Projects').map(r => [r['Project Number'], r['Award ID'], r['Proposal ID'], r['Project Status'], r.PI]), [['P1', '6000100', '7001', 'Award Received', 'Ada'], ['P2', '6000200', '7001.M', 'Closed', 'Bo'], ['P3', '5000900', '5000900', 'Awarded', 'Cy'], ['P9', '6000100', '7001', 'Award Received', 'Ada']]);
  assert.deepEqual(tab('Projects').map(r => r['Cost Share']), ['', '', '', 'Yes'], 'a project seen only in the Cost Share file');
  assert.deepEqual(tab('Cost Share').map(r => r.Amount), [25]);
  assert.deepEqual(tab('Org Map').map(r => [r['Department Code'], r['College Code']]), [['110', 'COAS'], ['OLD', 'COAS']]);
  assert.deepEqual(tab('Expenditures').map(r => r.Amount), [100, -40, 0]);
  assert.deepEqual(tab('Award Summary').map(r => r['Proposal Key']), ['5000900', '7001', '7001.M']);
  const tr = tab('Status Tracking');
  assert.deepEqual(tr.map(r => [r['Record ID'], r['Days in Status'], r['Over Status Target']]), [['7001', 29, 'Yes']]);
  assert.match(book.map.Settings.cells.find(r => /^Today/.test(r[0].v))[1].f, /ISNUMBER\(\$B\$\d+\)/);
  // Status History was started from the statuses in the exports, dated by their status dates.
  assert.deepEqual(tab('Status History').map(r => [r['Proposal ID'], r.Status, r.Source]), [['5000900', 'Awarded', 'First status seen'], ['7001', 'Award Received', 'First status seen'], ['7001.M', 'Closed', 'First status seen']]);
  assert.deepEqual(tab('Submissions').map(r => [r.Status, r['Status Rule'], r['Outcome Rule'], r['Type Rule']]), [['Award Received', 'Award Received', 'Award Received', 'Submission › New']]);
  assert.deepEqual(tab('Statuses').map(r => [r.Rule, r['Dashboard status']]), [['Award Received', 'Contracting'], ['Awarded', 'Awarded'], ['Closed', 'Closed']]);
  // The morning run: nothing changed, so it only refreshes; a changed hierarchy sheet is noticed by its contents.
  vm.runInContext('dailyLoad()', ctx);
  while (api.readJob_()) vm.runInContext('runJob_()', ctx);
  const count = () => book.map.Log.cells.filter(r => r[1] && r[1].v === 'Load started').length;
  let before = count();
  vm.runInContext('dailyLoad()', ctx); while (api.readJob_()) vm.runInContext('runJob_()', ctx);
  assert.equal(count(), before, 'unchanged files are not loaded again');
  H.cell(7, 5).v = 120; H.cell(7, 6).v = 'Chemistry';
  vm.runInContext('dailyLoad()', ctx); while (api.readJob_()) vm.runInContext('runJob_()', ctx);
  assert.equal(count(), before + 1);
  assert.equal(tab('Org Map').length, 3);
  // Reloading Expenditures alone also rebuilds Projects.
  run(api.startLoad_(['expenditures'], { force: true }));
  assert.match(book.map.Log.cells.filter(r => r[1] && r[1].v === 'Load started').pop()[2].v, /Projects: .*Expenditures: /);
  // A mistake in the Statuses document: the last good version stays, the load goes on, and Checks says so.
  const doc = files.find(f => f.getName() === 'Statuses').book.map.Statuses;
  const reload = () => { vm.runInContext('dailyLoad()', ctx); while (api.readJob_()) vm.runInContext('runJob_()', ctx); };
  doc.cell(3, 6).v = 'Perhaps';
  reload();
  assert.equal(tab('Statuses')[1].Outcome, 'Won', 'last good version kept');
  assert.ok(tab('Checks').some(r => r['Check ID'] === 'AUTO-Statuses-document' && /Perhaps/.test(r['How to fix'])));
  // Changed in place: used, and logged as changing past numbers. Fixed: the check goes away.
  doc.cell(3, 6).v = 'Not won';
  reload();
  assert.equal(tab('Statuses')[1].Outcome, 'Not won');
  assert.ok(!tab('Checks').some(r => r['Check ID'] === 'AUTO-Statuses-document'));
  assert.ok(book.map.Log.cells.some(r => r[1] && r[1].v === 'Statuses document' && /Awarded: Outcome was Won, now Not won/.test(r[2].v) && r[3].v === 'REVIEW'));
  // A year-end snapshot, and the preview of base numbers.
  const n = vm.runInContext('saveSnapshot_(2026)', ctx);
  assert.equal(book.map['Year-End Snapshots'].getLastRow() - 1, n);
  run(api.startLoad_([], { refreshOnly: true }));
  assert.ok(tab('Checks').some(r => r['Check ID'] === 'SNAP-FY2026-awd_amount' && /ROUND/.test(r.Result)));
  const pv = vm.runInContext('previewIds(1, 0)', ctx);
  assert.deepEqual([pv.total, pv.examples[0].base], [1, '7001']);
  // The saved job stays under Google's 9 KB limit for one property, with every dataset loading.
  const job = vm.runInContext("JOB.BUDGET_MS = -1; startLoad_(loadOrder_(), { force: true }); JSON.stringify(readJob_()).length", ctx);
  assert.ok(job < 8500, 'job is ' + job + ' bytes');
});
