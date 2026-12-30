// Built from src/google/Dashboard.gs by tools/build.js. Edit the source, not this file.
/**
 * Dashboard.gs — serves the dashboard web app and answers its data requests from the DASH_ tabs.
 * Pages are defined in Engine.pages; each page has a DASH_<page> tab of formula blocks.
 */

const DASH = { CACHE_PREFIX: 'dash:', CACHE_SECONDS: 21600, TEST_TAB: 'Test Results' };

/** The DASH_ pages to build, as engine block lists. */
function dashPages_(cfg) {
  if (typeof Engine.pages === 'undefined') return [];
  return Engine.pages.all(cfg, candidates_());
}

/** Distinct values the breakdowns and ranked charts choose from, read from the data tabs. */
function candidates_() {
  const out = {};
  [['Awards', ['Sponsor', 'PI', 'Department Code', 'College Code', 'Research Group', 'Funding Source']], ['Submissions', ['Sponsor', 'Funding Source', 'Research Group']],
   ['Expenditures', ['Sponsor', 'Department Code', 'Cost Category', 'Research Group']], ['Org Map', ['College Code']],
   ['Award Summary', ['Sponsor', 'Department Code']], ['Finished Times', ['Type', 'Team']]].concat(Engine.custom.list().map(d => [d.tab, ['Department Code', 'College Code', 'Sponsor', 'PI']])).forEach(([tab, fields]) => {
    const sh = hub_().getSheetByName(tab);
    if (!sh || sh.getLastRow() < 2) return;
    const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    fields.forEach(f => {
      const c = h.indexOf(f);
      if (c < 0) return;
      const set = {};
      sh.getRange(2, c + 1, sh.getLastRow() - 1, 1).getValues().forEach(r => { const x = r[0]; if (x !== '' && x !== 'NOT FOUND') set[x] = true; });
      out[tab + '|' + f] = Object.keys(set).sort();
    });
  });
  return out;
}

function clearDashCache_() {
  PropertiesService.getScriptProperties().setProperty('DASH_STAMP', String(Date.now()));
}

/**
 * Work out one page for a dashboard state: type the choices into the DASH tab's column B, let the Sheet
 * recalculate, read the blocks. state: { period: ytd|full|q1..q4|latest, college, department, sponsor, pi, fundingSource, type }.
 * Returns { page, state, blocks: { id: { header: [...], rows: [[...]] } }, seconds }.
 */
function pageData_(pageId, state) {
  const t0 = Date.now();
  state = state || {};
  const props = PropertiesService.getScriptProperties();
  const cfg = readConfig_();
  const sh = sheet_('DASH_' + pageId);
  const index = JSON.parse(props.getProperty('DASH_INDEX') || '{}')['DASH_' + pageId];
  if (!index) throw new Error('DASH_' + pageId + ' has not been built yet. Run Data Hub › Refresh summaries and checks.');
  const through = Engine.util.date(props.getProperty('DATA_THROUGH')) || new Date();
  const cur = Engine.fiscal.current(through, cfg.settings.fyStartMonth);
  const fy = /^\d{4}$/.test(String(cfg.settings.dashboardYear)) ? Number(cfg.settings.dashboardYear) : cur.fy;
  const range = Engine.fiscal.periodRange(state.period || 'ytd', fy === cur.fy ? cur.fm : 12);
  const choices = Engine.dash.choices(Object.assign({}, state, { from: range.from, to: range.to }), cfg.settings.yearsShown, fy);
  const lastFilterRow = Math.max.apply(null, Object.keys(choices).map(Number));
  const colB = sh.getRange(1, 2, lastFilterRow, 1).getValues();
  Object.keys(choices).forEach(r => { colB[r - 1][0] = choices[r]; });
  sh.getRange(1, 2, lastFilterRow, 1).setValues(colB);
  SpreadsheetApp.flush();
  const last = sh.getLastRow(), width = sh.getLastColumn();
  const v = sh.getRange(1, 1, last, width).getValues();
  const blocks = {};
  Object.keys(index).forEach(id => {
    const b = index[id];
    const header = v[b.header - 1].filter((x, i) => i < width);
    const rows = v.slice(b.first - 1, b.first - 1 + b.rows);
    blocks[id] = { type: b.type, header, rows };
  });
  return { page: pageId, state, fy, months: range, blocks, seconds: (Date.now() - t0) / 1000 };
}

/* ------------------------------------------------------------------ */
/* Test build (step 3)                                                 */
/* ------------------------------------------------------------------ */

/**
 * Time the Expenditures page under several filter states and check the FILTER/SORT page.
 * Writes one row per state to the "Test Results" tab and returns a short summary.
 */
function runTestBuild() {
  const cfg = readConfig_();
  const cand = candidates_();
  const college = (cand['Org Map|College Code'] || [])[0] || '';
  const sponsor = (cand['Expenditures|Sponsor'] || [])[0] || '';
  const states = [
    ['Year to date, everything', { period: 'ytd' }],
    ['Full fiscal year', { period: 'full' }],
    ['Q1', { period: 'q1' }],
    ['Latest month', { period: 'latest' }],
    ['One college: ' + college, { period: 'ytd', college }],
    ['One sponsor: ' + sponsor, { period: 'ytd', sponsor }],
    ['Research only', { period: 'ytd', type: 'Research' }],
    ['Year to date again (warm)', { period: 'ytd' }]
  ];
  const rowsLoaded = Math.max(0, sheet_('Expenditures').getLastRow() - 1);
  const out = [];
  states.forEach(([label, st]) => {
    const res = pageData_('Expenditures', st);
    const errors = countErrors_(res.blocks);
    const tiles = res.blocks.tiles.rows;
    const total = tiles.length ? tiles[0][tiles[0].length - 1] : '';
    const top = res.blocks['top_sponsors:top'] ? res.blocks['top_sponsors:top'].rows.filter(r => r[1]).length : 0;
    out.push([new Date(), 'Expenditures', label, Math.round(res.seconds * 10) / 10, rowsLoaded, errors, total, top]);
  });
  const chk = pageData_('Check', { period: 'full' });
  const med = chk.blocks.medians.rows;
  const rank = chk.blocks.underspent.rows.filter(r => r[1] !== '');
  out.push([new Date(), 'Check', 'MEDIAN(FILTER) and SORT(FILTER)', Math.round(chk.seconds * 10) / 10, rowsLoaded, countErrors_(chk.blocks),
    'Median award (current year): ' + (med[0] ? med[0][med[0].length - 1] : ''), rank.length + ' ranked rows']);
  const sh = sheet_(DASH.TEST_TAB, true);
  if (sh.getLastRow() === 0) {
    sh.appendRow(['When', 'Page', 'State', 'Seconds', 'Expenditure rows', 'Formula errors', 'Current-year total', 'Top-10 rows filled']);
    sh.getRange(1, 1, 1, 8).setBackground('#332288').setFontColor('#ffffff').setFontWeight('bold');
  }
  sh.getRange(sh.getLastRow() + 1, 1, out.length, 8).setValues(out);
  const slowest = Math.max.apply(null, out.map(r => r[3]));
  const errs = out.reduce((n, r) => n + r[5], 0);
  const msg = 'Test build: ' + out.length + ' runs over ' + rowsLoaded.toLocaleString() + ' expenditure rows. Slowest ' + slowest + ' s (target under 30 s). ' +
    (errs ? errs + ' formula errors — see the Test Results tab.' : 'No formula errors.');
  log_('Test build', msg, errs || slowest > 30 ? 'REVIEW' : 'OK');
  return msg;
}

function countErrors_(blocks) {
  let n = 0;
  Object.keys(blocks).forEach(id => blocks[id].rows.forEach(r => r.forEach(x => { if (typeof x === 'string' && /^#(N\/A|REF!|VALUE!|NAME\?|DIV\/0!|ERROR!|NUM!)/.test(x)) n++; })));
  return n;
}

/* ------------------------------------------------------------------ */
/* The web app                                                         */
/* ------------------------------------------------------------------ */

function doGet(e) {
  return HtmlService.createTemplateFromFile('DashboardPage').evaluate()
    .setTitle('Research Administration Data Hub')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/** Everything the page needs before the first chart (cached until the next load or refresh). */
function dashboardBoot() {
  const props = PropertiesService.getScriptProperties();
  const key = 'boot:' + (props.getProperty('DASH_STAMP') || '') + ':' + (props.getProperty('DATA_THROUGH') || '');
  const cache = CacheService.getScriptCache();
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const out = bootData_();
  const text = JSON.stringify(out);
  if (text.length < 95000) cache.put(key, text, DASH.CACHE_SECONDS);
  return out;
}

/** Branding, filters, pages, definitions and labels, read from the Sheet. */
function bootData_() {
  const cfg = readConfig_();
  const s = cfg.settings;
  const props = PropertiesService.getScriptProperties();
  const through = Engine.util.date(props.getProperty('DATA_THROUGH')) || new Date();
  const cur = Engine.fiscal.current(through, s.fyStartMonth);
  const fy = /^\d{4}$/.test(String(s.dashboardYear)) ? Number(s.dashboardYear) : cur.fy;
  const fmNow = fy === cur.fy ? cur.fm : 12;
  const org = values_('Org Map');
  const colleges = {}, departments = [];
  if (org.length > 1) {
    const h = org[0].map(String), c = n => h.indexOf(n);
    org.slice(1).forEach(r => {
      const cc = String(r[c('College Code')] || ''), dc = String(r[c('Department Code')] || '');
      if (cc) colleges[cc] = String(r[c('College Name')] || cc);
      if (dc) departments.push({ code: dc, name: String(r[c('Department Name')] || dc), college: cc });
    });
  }
  const cand = candidates_();
  const uniq = arr => Array.from(new Set(arr)).sort();
  const overrides = Engine.pages.chartOverrides(values_(TAB.CHARTS));
  // Datasets with no rows yet: their charts show "Coming soon".
  const hasRows = {};
  const loaded = name => {
    if (!(name in hasRows)) { const sh = hub_().getSheetByName(name); hasRows[name] = !!sh && sh.getLastRow() > 1; }
    return hasRows[name];
  };
  const pages = Engine.pages.list(cand).filter(p => !p.hidden).map(p => ({
    id: p.id, title: p.title,
    charts: p.charts.map(ch => {
      const o = overrides[ch.id] || {};
      const missing = Engine.pages.needs(p, ch, cfg.measures).filter(d => !loaded(d));
      return { id: ch.id, block: ch.block, style: ch.style, row: ch.row || '', measure: ch.measure || '', follows: ch.follows || 'Yes', labels: ch.labels || {}, missing,
        title: o.title || ch.title, caption: o.caption !== undefined && o.caption !== '' ? o.caption : (ch.caption || ''), on: o.on !== false, order: o.order };
    }).filter(ch => ch.on)
  }));
  const measures = {};
  Object.keys(cfg.measures).forEach(id => { const m = cfg.measures[id]; measures[id] = { name: m.name, description: m.description, format: m.format, target: m.target, warning: m.warning, better: m.better, dataset: m.dataset }; });
  const missingData = Object.keys(hasRows).filter(k => !hasRows[k]);
  Object.keys(measures).forEach(id => { if (measures[id].dataset && !loaded(measures[id].dataset)) missingData.indexOf(measures[id].dataset) < 0 && missingData.push(measures[id].dataset); });
  const periods = {};
  Engine.fiscal.PERIODS.forEach(p => {
    const r = Engine.fiscal.periodRange(p.id, fmNow);
    periods[p.id] = { label: p.label, current: fy === cur.fy ? Engine.fiscal.periodLabel(p.id, through, s.fyStartMonth) : 'FY' + fy + ' ' + p.label,
      from: r.from, to: r.to, compare: Engine.fiscal.comparisonLabel(p.id, fy - 1, fmNow, s.fyStartMonth) };
  });
  const dict = values_(TAB.DICTIONARY);
  const notes = (section_(dict, 'Notes') || []).slice(1).filter(r => r[0]).map(r => ({ topic: String(r[0]), note: String(r[1]) }));
  return {
    version: Engine.VERSION, missingData,
    brand: { institution: s.institutionName, office: s.officeName, contact: s.contact, logo: logoDriveId_(s.logoUrl) ? '' : logoPreviewUrl(s.logoUrl), logoDrive: !!logoDriveId_(s.logoUrl), color: s.brandColor, accent: s.accentColor || '', palette: Engine.colors.palette(s.brandColor, s.accentColor).palette,
      assistant: /^https:\/\//.test(String(s.assistantUrl || '')) ? s.assistantUrl : '',
      years: Engine.template.yearColors(s.currentYearColor, s.yearsShown) },
    dataThrough: Engine.util.iso(through), fy, fm: fmNow, fyStartMonth: s.fyStartMonth, yearsShown: s.yearsShown,
    months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => Engine.fiscal.monthShort(m, s.fyStartMonth)),
    periods, pages, measures, notes,
    filters: {
      colleges: Object.keys(colleges).sort().map(k => ({ code: k, name: colleges[k] })),
      departments: departments.sort((a, b) => a.name.localeCompare(b.name)),
      sponsors: uniq((cand['Awards|Sponsor'] || []).concat(cand['Submissions|Sponsor'] || [])),
      pis: cand['Awards|PI'] || [],
      fundingSources: uniq((cand['Awards|Funding Source'] || []).concat(cand['Submissions|Funding Source'] || [])),
      types: uniq((cand['Awards|Research Group'] || []).concat(cand['Expenditures|Research Group'] || []))
    },
    tolerance: s.burnTolerance, endingSoon: s.endingSoonDays, underspendMinimum: s.underspendMinimum
  };
}

/**
 * One page for a state (the web page calls this). state: { period, college, department, sponsor, pi, fundingSource, type, costGroup }.
 * Cached for 6 hours per page and state; every load or refresh starts a fresh cache.
 */
function dashboardPage(pageId, state) {
  state = cleanState_(state);
  const props = PropertiesService.getScriptProperties();
  const key = DASH.CACHE_PREFIX + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5,
    [pageId, JSON.stringify(state), props.getProperty('DASH_STAMP') || '', props.getProperty('DATA_THROUGH') || ''].join('|')));
  const cache = CacheService.getScriptCache();
  const hit = cache.get(key);
  if (hit) { const o = JSON.parse(hit); o.cached = true; return o; }
  busyCheck_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(45000)) throw new Error(busyMessage_());
  let res;
  try {
    res = pageData_(pageId, state);
  } finally { lock.releaseLock(); }
  const out = { page: pageId, state, fy: res.fy, months: res.months, seconds: res.seconds, blocks: {} };
  Object.keys(res.blocks).forEach(id => {
    const b = res.blocks[id];
    // Trim trailing empty cells and send numbers as numbers, dates as yyyy-mm-dd.
    out.blocks[id] = { type: b.type, header: b.header.filter(x => x !== '').map(String), rows: b.rows.map(r => {
      let e = r.length; while (e > 0 && r[e - 1] === '') e--;
      return r.slice(0, e).map(v => (v instanceof Date ? Engine.util.iso(v) : v));
    }) };
  });
  if (pageId === 'Health') out.aging = agingNow_(state);
  const text = JSON.stringify(out);
  if (text.length < 95000) cache.put(key, text, DASH.CACHE_SECONDS);
  return out;
}

/** While a load or refresh is running, pages not already worked out wait for it: say so instead of waiting. */
function busyCheck_() {
  const job = readJob_();
  if (job) throw new Error(busyMessage_(job));
}
function busyMessage_(job) {
  job = job || readJob_();
  return job ? 'The Data Hub is ' + (job.refreshOnly ? 'refreshing' : 'loading new data') + ' (' + progress_(job) + '% done). Pages you have already opened still show; others come back in a few minutes.'
    : 'The dashboard is busy working out another view. Please try again in a moment.';
}

/** The logo for the dashboard header, kept in the cache in pieces (a logo can be larger than one cache entry). */
function dashboardLogo() {
  const cache = CacheService.getScriptCache(), props = PropertiesService.getScriptProperties();
  const key = 'logo:' + (props.getProperty('DASH_STAMP') || '');
  const n = Number(cache.get(key + ':n') || 0);
  if (n) {
    const parts = cache.getAll(Array.from({ length: n }, (x, i) => key + ':' + i));
    const all = Array.from({ length: n }, (x, i) => parts[key + ':' + i]);
    if (all.every(p => p)) return all.join('');
  }
  const url = logoPreviewUrl(Engine.settings.parse(values_(TAB.SETTINGS)).logoUrl);
  const size = 90000, put = {};
  for (let i = 0; i * size < url.length; i++) put[key + ':' + i] = url.slice(i * size, (i + 1) * size);
  put[key + ':n'] = String(Object.keys(put).length);
  try { cache.putAll(put, 21600); } catch (e) { /* too large to cache: served fresh each time */ }
  return url;
}

function cleanState_(st) {
  const o = {};
  ['period', 'college', 'department', 'sponsor', 'pi', 'fundingSource', 'type', 'costGroup'].forEach(k => {
    if (st && st[k] !== undefined && st[k] !== null && String(st[k]) !== '' && String(st[k]) !== 'All') o[k] = String(st[k]).slice(0, 200);
  });
  if (!/^(ytd|full|q[1-4]|latest)$/.test(o.period || '')) o.period = 'ytd';
  if (o.costGroup && !/^(Direct|Indirect)$/.test(o.costGroup)) delete o.costGroup;
  return o;
}

/** Service levels today, from Status Tracking (filtered by college when the record's award is known). */
/** Status Tracking rows for the filters (by the award they belong to), each with its Data Hub row number. */
function trackingRows_(state) {
  const v = values_(TAB.TRACKING);
  if (v.length < 2) return null;
  const h = v[0].map(String);
  let rows = v.slice(1).map((r, i) => { const o = { __row: i + 2, __values: r }; h.forEach((k, j) => { o[k] = r[j]; }); return o; })
    .filter(o => o['Record ID'] !== '' && o['Record ID'] != null);
  const as = values_(TAB.AWARD_SUMMARY);
  const ah = (as[0] || []).map(String), c = n => ah.indexOf(n);
  const byKey = {};
  as.slice(1).forEach(r => { byKey[String(r[0])] = r; });
  const awardOf = t => byKey[String(t['Record ID'])] || byKey[Engine.util.baseId(t['Record ID'])];
  if (state.college || state.sponsor || state.pi || state.department) {
    rows = rows.filter(t => {
      const r = awardOf(t);
      if (!r) return false;
      if (state.college && String(r[c('College Code')]) !== state.college) return false;
      if (state.department && String(r[c('Department Code')]) !== state.department) return false;
      if (state.sponsor && String(r[c('Sponsor')]) !== state.sponsor) return false;
      if (state.pi && String(r[c('PI')]) !== state.pi) return false;
      return true;
    });
  }
  return { header: h, rows, awardOf, col: c };
}

function agingNow_(state) {
  const cfg = readConfig_();
  const tr = trackingRows_(state);
  if (!tr) return { areas: [], note: 'No statuses to time yet. Service levels appear once the Statuses document lists your workflows and Status History has dates.' };
  const rows = tr.rows;
  const ag = Engine.workflows.aging(rows, cfg.workflows, cfg.settings);
  return { areas: ag.map(a => ({ workflow: a.workflow, area: a.area, target: a.target, statusTimed: a.statusTimed, statusOver: a.statusOver, count: a.count, groups: a.groups, byGroup: a.byGroup,
    median: a.median, team: a.team, over: a.over, holds: a.holds,
    status: a.target === null || a.target === '' ? '' : Engine.measures.slaStatus({ target: a.target, warning: a.target * 1.25, better: 'Lower' }, a.team) })) };
}

/**
 * A verification workbook for one chart: the numbers, the formula behind each number (as text), the filters and
 * the sources. Returns { name, base64 } for the browser to save as .xlsx.
 */
/**
 * Download one chart as a self-contained workbook:
 *  - Chart: the filter cells (rows 1–23) and the chart's formula blocks at the same addresses as on DASH_<page>, live;
 *  - one tab per data tab the formulas read, named as in the Data Hub, holding the rows behind the chart under the
 *    current filters, as values, with every column (calculated ones included), college and department names,
 *    and the Data Hub row number at the end (so column letters match the Data Hub);
 *  - for award charts (Portfolio Health, Timeline), the award increments and expenditures of the awards listed;
 *  - Formulas (as text) and Filters and sources, as before.
 */
function dashboardDownload(pageId, chartId, state) {
  state = cleanState_(state);
  const boot = dashboardBoot();
  const page = boot.pages.filter(p => p.id === pageId)[0];
  const chart = page && page.charts.filter(c => c.id === chartId)[0];
  if (chart && chart.style === 'aging') { busyCheck_(); return agingDownload_(page, chart, state, boot); }
  if (!chart || !chart.block) throw new Error('This chart has no formula block to download.');
  busyCheck_();
  const index = JSON.parse(PropertiesService.getScriptProperties().getProperty('DASH_INDEX') || '{}')['DASH_' + pageId];
  if (!index) throw new Error('DASH_' + pageId + ' has not been built yet. Run Data Hub › Refresh summaries and checks.');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(45000)) throw new Error(busyMessage_());
  let res, grid, width, ids;
  try {
    res = pageData_(pageId, state);
    const sh = sheet_('DASH_' + pageId);
    width = sh.getLastColumn();
    ids = downloadBlocks_(index, chart.block, sh, width);
    const last = Math.max.apply(null, ids.map(id => index[id].first + index[id].rows - 1));
    const rng = sh.getRange(1, 1, last, width);
    grid = { f: rng.getFormulas(), v: rng.getValues() };
  } finally { lock.releaseLock(); }

  // Rows of the DASH tab to copy: the filter cells and each block (its [block] line, header and rows).
  const keep = {};
  for (let r = 1; r <= Engine.dash.BLOCK_START - 2; r++) keep[r] = true;
  ids.forEach(id => { const b = index[id]; for (let r = b.header - 1; r < b.first + b.rows; r++) keep[r] = true; });
  const cells = chartCells_(grid, keep, width);
  const formulaText = cells.map(r => r.join('\t')).join('\n');

  // Data rows behind the chart.
  const cfg = readConfig_();
  const types = ids.map(id => index[id].type);
  const years = [];
  for (let k = 0; k < Number(cfg.settings.yearsShown || 5); k++) years.push(res.fy - k);
  const ctx = { state, years, from: res.months.from, to: res.months.to, allMonths: types.indexOf('months') >= 0 || types.indexOf('rank') >= 0 };
  const names = { college: {}, dept: {} };
  boot.filters.colleges.forEach(c => { names.college[c.code] = c.name; });
  boot.filters.departments.forEach(d => { names.dept[d.code] = d.name; });
  const tabs = Engine.download.tabsIn(formulaText);
  const data = tabs.map(t => {
    const sel = Engine.download.select(t, readTab_(t), Object.assign({}, ctx, t === 'Award Summary' ? { years: [] } : {}));
    return Object.assign({ tab: t }, withNames_(sel, names));
  });

  // Award detail for award lists: increments and expenditures of the awards shown.
  const keys = listedKeys_(ids, index, grid);
  if (keys.length && tabs.indexOf('Award Summary') >= 0) {
    const awards = withNames_(Engine.download.byKeys(readTab_('Awards'), keys), names);
    data.push(Object.assign({ tab: 'Award detail - Awards', detail: true }, awards));
    if (keys.length <= 500) data.push(Object.assign({ tab: 'Award detail - Expenditures', detail: true }, withNames_(Engine.download.byKeys(readTab_('Expenditures'), keys), names)));
  }

  const tmp = SpreadsheetApp.create('Data Hub download ' + chartId + ' ' + new Date().toISOString());
  try {
    const first = tmp.getSheets()[0];
    const sCh = tmp.insertSheet('Chart', 0);
    tmp.deleteSheet(first);
    // Data tabs first, so the formulas on Chart find them when they are written.
    data.forEach(d => writeDownloadTab_(tmp, d));
    const named = hub_().getRangeByName('CFG_today');
    const today = (named && named.getValue()) || new Date();
    const out = cells.map(r => r.map(x => (x === '=CFG_today' ? today : x)));
    ensureSize_(sCh, out.length, width);
    sCh.getRange(1, 1, out.length, width).setValues(out);
    sCh.getRange(3, 1, 1, 4).setFontWeight('bold');
    ids.forEach(id => sCh.getRange(index[id].header, 1, 1, width).setFontWeight('bold').setBackground('#332288').setFontColor('#ffffff'));
    sCh.setFrozenColumns(1);

    const sF = tmp.insertSheet('Formulas');
    const ftxt = cells.map(r => r.map(x => (typeof x === 'string' && x.charAt(0) === '=' ? "'" + x : x)));
    ensureSize_(sF, ftxt.length, width);
    sF.getRange(1, 1, ftxt.length, width).setValues(ftxt);

    const sS = tmp.insertSheet('Filters and sources');
    const per = boot.periods[state.period || 'ytd'];
    const label = (k, v) => (v ? v + (names[k][v] && names[k][v] !== v ? ' — ' + names[k][v] : '') : 'All');
    const rows = [['Chart', chart.title], ['Page', page.title], ['Caption', chart.caption || ''], ['Period', per.current],
      ['Fiscal months used', res.months.from + '–' + res.months.to + ' (same months every year)'],
      ['College', label('college', state.college)], ['Department', label('dept', state.department)], ['Sponsor', state.sponsor || 'All'], ['PI', state.pi || 'All'],
      ['Funding source', state.fundingSource || 'All'], ['Expenditure type', state.type || 'All'], ['Cost group', state.costGroup || 'Direct + Indirect'],
      ['Data through', boot.dataThrough], ['Downloaded', new Date().toISOString()], ['Data Hub', hub_().getName()],
      ['Formula tab', 'DASH_' + pageId + ' (the Chart sheet uses the same row and column positions)'], ['', ''],
      ['How it works', 'The Chart sheet holds the live formulas. They read the data tabs of this workbook, which hold every row behind the chart under the filters above, so the file works on its own. Change a value on a data tab and the chart numbers recalculate.'],
      ['Data Hub row', 'The last column of each data tab gives the row the record sits on in the Data Hub, for tracing it back.'],
      ['Rows left out', 'Rows outside the years, months and filters above are left out; they cannot change the numbers. Conditions that belong to a measure (for example, excluding cost share) are applied by the formulas, so rows they skip are still included here.']];
    data.forEach(d => rows.push([d.tab, d.rows.length.toLocaleString('en-US') + ' rows' + (d.detail ? ' (for the awards listed; not used by the formulas)' : '')]));
    if (keys.length > 500) rows.push(['Award detail - Expenditures', 'Left out: more than 500 awards are listed. Filter the dashboard to fewer awards to include them.']);
    (chart.measure || '').split(/\s*,\s*/).forEach(id => { const m = boot.measures[id]; if (m) rows.push(['Definition: ' + m.name, m.description]); });
    sS.getRange(1, 1, rows.length, 2).setValues(rows);
    sS.setColumnWidth(1, 220); sS.setColumnWidth(2, 700);
    SpreadsheetApp.flush();
    const url = 'https://docs.google.com/spreadsheets/d/' + tmp.getId() + '/export?format=xlsx';
    const blob = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } }).getBlob();
    const name = (page.title + ' - ' + chart.title).replace(/[^\w\s-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 90) + '.xlsx';
    return { name, base64: Utilities.base64Encode(blob.getBytes()), rows: data.reduce((n, d) => n + d.rows.length, 0) };
  } finally {
    DriveApp.getFileById(tmp.getId()).setTrashed(true);
  }
}

/**
 * Service levels download: the items waiting (Status Tracking rows for the filters, with the award's college,
 * department, sponsor and PI), the Workflows tab, and a Chart sheet whose counts and medians are live formulas
 * over the items.
 */
function agingDownload_(page, chart, state, boot) {
  const cfg = readConfig_();
  const tr = trackingRows_(state);
  if (!tr) throw new Error('There are no statuses to time yet, so there is nothing to download.');
  const names = { college: {}, dept: {} };
  boot.filters.colleges.forEach(c => { names.college[c.code] = c.name; });
  boot.filters.departments.forEach(d => { names.dept[d.code] = d.name; });
  const extra = ['College Code', 'College Name', 'Department Code', 'Department Name', 'Sponsor', 'PI', 'Data Hub row'];
  const header = tr.header.concat(extra);
  const rows = tr.rows.map(t => {
    const a = tr.awardOf(t), g = n => (a ? a[tr.col(n)] : '');
    const cc = g('College Code'), dc = g('Department Code');
    return t.__values.slice(0, tr.header.length).concat([cc, names.college[cc] || '', dc, names.dept[dc] || '', g('Sponsor'), g('PI'), t.__row]);
  });
  const ag = Engine.workflows.aging(tr.rows, cfg.workflows, cfg.settings);
  const groups = ag.length ? ag[0].groups : Engine.workflows.groups(['15', '30', '60']);
  const n = rows.length + 1, I = "'Items waiting'!";
  const col = f => { const i = tr.header.indexOf(f); if (i < 0) throw new Error('Status Tracking has no ' + f + ' column.'); return Engine.util.colLetter(i + 1); };
  const R = f => I + '$' + col(f) + '$2:$' + col(f) + '$' + Math.max(2, n);
  const chartHead = ['Workflow', 'Area', 'Items', 'Median days'].concat(groups, ['Target days', 'Over target', 'On hold']);
  const T = Engine.util.colLetter(chartHead.length - 2);
  const grid = [chartHead].concat(ag.map((a, i) => {
    const r = i + 2, where = R('Workflow') + ',$A' + r + ',' + R('Area') + ',$B' + r;
    return [a.workflow, a.area, '=COUNTIFS(' + where + ')',
      '=IFERROR(ARRAYFORMULA(MEDIAN(IF((' + R('Workflow') + '=$A' + r + ')*(' + R('Area') + '=$B' + r + '),' + R('Days in Area') + '))),"")']
      .concat(groups.map((g, j) => '=COUNTIFS(' + where + ',' + R('Age Group') + ',' + Engine.util.colLetter(5 + j) + '$1)'),
        [a.target === null || a.target === '' ? '' : a.target,
          '=IF($' + T + r + '="","",COUNTIFS(' + where + ',' + R('Team Days') + ',">"&$' + T + r + '))',
          '=COUNTIFS(' + where + ',' + R('Hold reason') + ',"?*")']);
  }));
  const tmp = SpreadsheetApp.create('Data Hub download service levels ' + new Date().toISOString());
  try {
    const first = tmp.getSheets()[0];
    const sCh = tmp.insertSheet('Chart', 0);
    tmp.deleteSheet(first);
    writeDownloadTab_(tmp, { tab: 'Items waiting', header, rows });
    const wf = values_('Workflows');
    if (wf.length) {
      const w = wf.reduce((m, r) => Math.max(m, r.length), 1);
      writeDownloadTab_(tmp, { tab: 'Workflows', header: wf[0].slice(0, w), rows: wf.slice(1).filter(r => r.some(x => x !== '')).map(r => r.slice(0, w)) });
    }
    ensureSize_(sCh, grid.length, chartHead.length);
    sCh.getRange(1, 1, grid.length, chartHead.length).setValues(grid);
    sCh.getRange(1, 1, 1, chartHead.length).setFontWeight('bold').setBackground('#332288').setFontColor('#ffffff');
    sCh.setFrozenRows(1);
    const sF = tmp.insertSheet('Formulas');
    const ftxt = grid.map(r => r.map(x => (typeof x === 'string' && x.charAt(0) === '=' ? "'" + x : x)));
    ensureSize_(sF, ftxt.length, chartHead.length);
    sF.getRange(1, 1, ftxt.length, chartHead.length).setValues(ftxt);
    const sS = tmp.insertSheet('Filters and sources');
    const label = (k, v) => (v ? v + (names[k][v] && names[k][v] !== v ? ' — ' + names[k][v] : '') : 'All');
    const info = [['Chart', chart.title], ['Page', page.title], ['Caption', chart.caption || ''],
      ['College', label('college', state.college)], ['Department', label('dept', state.department)], ['Sponsor', state.sponsor || 'All'], ['PI', state.pi || 'All'],
      ['Period', 'Not used: service levels show items waiting today'], ['Data through', boot.dataThrough], ['Downloaded', new Date().toISOString()], ['Data Hub', hub_().getName()], ['', ''],
      ['How it works', 'The Chart sheet counts the Items waiting rows with live formulas: items per area, the median days in the area, items in each age group, items over the target and items with a hold reason. Change a row on Items waiting and the Chart sheet recalculates.'],
      ['Items waiting', rows.length.toLocaleString('en-US') + ' rows from Status Tracking. Days in Area counts from when the item entered the area; Team Days and Hold Days split it into time with the team and time on hold, as of the last load. Targets are compared with Team Days. The last columns add the award\'s college, department, sponsor and PI, and the row the item sits on in the Data Hub.'],
      ['Workflows', 'The Workflows tab of your Statuses document: the steps, teams, hold reasons and targets. An area is the dashboard status that steps share.']];
    if (state.college || state.department || state.sponsor || state.pi) info.push(['Filtered items', 'Only items whose record matches an award in the filters are included; items with no matching award are left out.']);
    sS.getRange(1, 1, info.length, 2).setValues(info);
    sS.setColumnWidth(1, 220); sS.setColumnWidth(2, 700);
    SpreadsheetApp.flush();
    const url = 'https://docs.google.com/spreadsheets/d/' + tmp.getId() + '/export?format=xlsx';
    const blob = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } }).getBlob();
    return { name: page.title + ' - Service levels.xlsx', base64: Utilities.base64Encode(blob.getBytes()), rows: rows.length };
  } finally {
    DriveApp.getFileById(tmp.getId()).setTrashed(true);
  }
}

/** The chart's block, its ":" companions and any block its formulas point at (a ranked list's helper), in sheet order. */
function downloadBlocks_(index, block, sh, width) {
  const want = {};
  Object.keys(index).forEach(id => { if (id === block || id.indexOf(block + ':') === 0) want[id] = true; });
  for (let pass = 0; pass < 3; pass++) {
    const rows = {};
    Object.keys(want).forEach(id => {
      const b = index[id];
      sh.getRange(b.first, 1, b.rows, width).getFormulas().forEach(r => r.forEach(f => {
        String(f).replace(/'[^']*'!\$?[A-Z]+:\$?[A-Z]+/g, '').replace(/(?:^|[^A-Za-z0-9_!'])\$?[A-Z]{1,3}\$?(\d+)/g, (m, n) => { rows[n] = true; return m; });
      }));
    });
    let added = false;
    Object.keys(rows).map(Number).forEach(n => Object.keys(index).forEach(id => {
      const b = index[id];
      if (n >= b.header && n < b.first + b.rows && !want[id]) { want[id] = true; added = true; }
    }));
    if (!added) break;
  }
  return Object.keys(want).sort((x, y) => index[x].header - index[y].header);
}

/** The cells to write on the Chart sheet: formulas where there are any, values otherwise; blank where an array formula spills. */
function chartCells_(grid, keep, width) {
  const SPILLS = /^=\s*(SORT|SORTBY|FILTER|ARRAYFORMULA|UNIQUE)\(/i;
  const spill = [];
  return grid.f.map((fr, r) => {
    if (!keep[r + 1] || /^\[block\]/.test(String(grid.v[r][0]))) spill.length = 0;
    if (!keep[r + 1]) return fr.map(() => '');
    return fr.slice(0, width).map((f, c) => {
      if (f) { spill[c] = SPILLS.test(f); return f; }
      if (spill[c]) return '';
      return grid.v[r][c];
    });
  });
}

/** Proposal Keys listed by the chart's ranked lists (column B of each rank block). */
function listedKeys_(ids, index, grid) {
  const keys = {};
  ids.forEach(id => {
    const b = index[id];
    if (b.type !== 'rank') return;
    for (let r = b.first - 1; r < b.first - 1 + b.rows; r++) { const k = grid.v[r] && grid.v[r][1]; if (k !== '' && k != null) keys[String(k)] = true; }
  });
  return Object.keys(keys);
}

function readTab_(name) {
  const sh = hub_().getSheetByName(name);
  if (!sh || sh.getLastRow() < 1) return [];
  return sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
}

/** Add College name / Department name columns (before Data Hub row) where a tab has the code but not the name. */
function withNames_(sel, names) {
  const h = sel.header;
  if (!h.length) return sel;
  const tail = h.length - 1, add = [];
  const cc = h.indexOf('College Code'), dc = h.indexOf('Department Code');
  if (cc >= 0 && h.indexOf('College Name') < 0) add.push(['College Name', cc, names.college]);
  if (dc >= 0 && h.indexOf('Department Name') < 0) add.push(['Department Name', dc, names.dept]);
  if (!add.length) return sel;
  const header = h.slice(0, tail).concat(add.map(a => a[0]), [h[tail]]);
  const rows = sel.rows.map(r => r.slice(0, tail).concat(add.map(a => a[2][r[a[1]]] || ''), [r[tail]]));
  return { header, rows };
}

function writeDownloadTab_(ss, d) {
  const sh = ss.insertSheet(d.tab);
  const w = Math.max(1, d.header.length), n = d.rows.length + 1;
  ensureSize_(sh, n, w);
  sh.getRange(1, 1, 1, w).setValues([d.header]).setFontWeight('bold').setBackground('#332288').setFontColor('#ffffff');
  const CHUNK = 20000;
  for (let i = 0; i < d.rows.length; i += CHUNK) {
    const part = d.rows.slice(i, i + CHUNK).map(r => { const o = r.slice(0, w); while (o.length < w) o.push(''); return o; });
    sh.getRange(2 + i, 1, part.length, w).setValues(part);
  }
  sh.setFrozenRows(1);
}

function ensureSize_(sh, rows, cols) {
  if (sh.getMaxRows() < rows) sh.insertRowsAfter(sh.getMaxRows(), rows - sh.getMaxRows());
  if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
}
