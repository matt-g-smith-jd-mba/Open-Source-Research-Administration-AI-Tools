#!/usr/bin/env node
/**
 * Build the guides from docs/src/*.md, filling the reference tables from the code so they never drift:
 *   {{SETTINGS}}  every setting, by group, with its default and help
 *   {{MEASURES}}  every built-in measure and its definition
 *   {{PAGES}}     every dashboard page and its charts, with captions
 *   {{STYLES}}    chart styles that can be used on the Charts tab
 *   {{MENU}}      the Data Hub menu
 *   {{VERSION}}   the engine version
 *   {{TOC}}       a linked table of contents, from the guide's own headings
 *   {{TABS}}, {{MEASURE_RULES}}, {{CHECKS}}   for the reference, from tools/reference.js
 *   {{DEF:id}}    one setting's default
 * Usage: node tools/make_guides.js   (writes docs/<name>.md)
 */
const fs = require('fs');
const path = require('path');
const E = require('../tests/load_engine')();
const root = path.resolve(__dirname, '..');
const cell = v => String(v === undefined || v === null ? '' : v).replace(/\|/g, '\\|').replace(/\n/g, ' ');

// The owner's own wording for the guides, where it says more than the Settings tab does.
const WORDS = {
  loadHistory: 'Yes = awards and expenditures from before the first fiscal year are loaded too, so each award\'s budget, spending, sponsor, and PI are as complete as possible; few awards will exceed this length of time. They are never charted by year.'
};

function settings() {
  const groups = {};
  E.settings.DEFS.filter(d => d.group !== 'Internal' && !d.dataset).forEach(d => { (groups[d.group] = groups[d.group] || []).push(d); });
  let out = '';
  Object.keys(groups).forEach(g => {
    out += '\n**' + g + '**\n\n| Setting | Default | What it does |\n|---|---|---|\n';
    groups[g].forEach(d => {
      const def = Array.isArray(d.def) ? d.def.join(', ') : d.def;
      out += '| ' + cell(d.name) + ' | ' + cell(def === '' ? '(blank)' : def) + ' | ' + cell(WORDS[d.id] || d.help || '') + ' |\n';
    });
  });
  out += '\n**Data (one set per export)**\n\n| Setting | What it does |\n|---|---|\n' +
    '| *Export* file name contains | Text in the export\'s file name that says which dataset it is (for example "Award"). The newest matching file in the folder is loaded. |\n' +
    '| *Export* folder | A different Drive folder for this export only. Blank = the Exports folder. |\n' +
    '| *Export* preset | The column names of a known system (InfoEd, Oracle), or Custom to use the Data Dictionary\'s "Your column name." |\n';
  return out;
}

function measures() {
  const ms = E.measures.defaults();
  let out = '| Measure ID | Name | Definition | Worked out from |\n|---|---|---|---|\n';
  Object.keys(ms).forEach(id => { const m = ms[id]; out += '| `' + id + '` | ' + cell(m.name) + ' | ' + cell(m.description) + ' | ' + cell(m.dataset) + ' |\n'; });
  return out;
}

function pages() {
  let out = '';
  E.pages.list({}).filter(p => !p.hidden).forEach(p => {
    out += '\n**' + p.title + '**\n\n';
    p.charts.forEach(ch => { out += '- **' + ch.title + '.** ' + (ch.caption || (ch.style === 'tiles' ? 'Headline figures with the change on last year.' : /^tiles|single/.test(ch.style) || ch.title === 'Today' ? 'Headline figures as of today.' : '')) + (ch.style === 'coming-soon' ? ' *(Coming soon until its data is loaded.)*' : '') + '\n'; });
  });
  return out;
}

function styles() {
  const what = {
    tiles: 'Headline figures for the measures listed, each with the change on the same months last year.',
    'bars-years': 'Bars for each fiscal year shown, the current year darkest (first measure).',
    'stack-years': 'Stacked bars by fiscal year, one color per measure (for parts of a whole, like direct and indirect costs).',
    'lines-cumulative': 'A running total through the fiscal year, one line per year (first measure).',
    'month-columns': 'This year\'s months as columns, with dots for the same month in earlier years (first measure).',
    heatmap: 'A grid of fiscal years by months, darker for more (first measure).',
    'dot-bars': 'A ranked list: bars for this year and dots for earlier years. Write "by" and a column under Formula block (for example "by Sponsor"), and the number to show under Top N.'
  };
  return '| Chart style | What it draws |\n|---|---|\n' + E.custom.STYLES.map(s => '| `' + s + '` | ' + what[s] + ' |').join('\n') + '\n';
}

function menu() {
  const src = fs.readFileSync(path.join(root, 'src', 'google', 'Menu.gs'), 'utf8');
  const items = [...src.matchAll(/addItem\('([^']+)'/g)].map(m => m[1]);
  const what = {
    'Set up…': 'Opens the Set up panel: branding, fiscal year, exports, Org Map, first load, schedule, dashboard.',
    'Load all exports now': 'Loads every export found in the exports folder, in the background.',
    'Reload one export…': 'Loads a single export again (for example after fixing a file).',
    'Load status': 'Shows how far the current load or refresh has got.',
    'Resume load': 'Restarts a load that has stopped moving (it carries on where it was).',
    'Cancel load': 'Stops the current load and puts the previous data back.',
    'Refresh summaries and checks': 'Rebuilds the summaries, checks, and dashboard tabs without loading files (also writes the AI copy).',
    'Write the AI copy now': 'Writes the values-only copy the Data Hub Assistant answers from.',
    'Show technical tabs': 'Shows the tabs the Data Hub rebuilds by itself (Award Summary, Log, DASH_ tabs and so on).',
    'Hide technical tabs': 'Hides them again.',
    'Repair missing tabs': 'Puts back any standard tab that was deleted or renamed.',
    'Run test build (timing)': 'Times every dashboard page against your data and reports any formula errors.',
    'Check for updates': 'Says whether a newer version of the Data Hub is on GitHub.',
    'Install update…': 'Installs the newest version: backs up the current code, installs the new code, republishes the dashboard.',
    'Undo last update': 'Puts back the code saved before the last update.'
  };
  return '| Menu item | What it does |\n|---|---|\n' + items.map(i => '| ' + cell(i) + ' | ' + cell(what[i] || '') + ' |').join('\n') + '\n';
}

const ref = require('./reference')(E);
const MONTHS = { 1: 'January', 7: 'July', 10: 'October' };
function def(id) {
  const d = E.settings.DEFS.filter(x => x.id === id)[0];
  if (!d) throw new Error('No setting ' + id);
  return cell(id === 'fyStartMonth' ? MONTHS[d.def] : Array.isArray(d.def) ? d.def.join(', ') : d.def);
}

const fills = { SETTINGS: settings(), MEASURES: measures(), PAGES: pages(), STYLES: styles(), MENU: menu(), VERSION: E.VERSION,
  TABS: ref.tabs(), MEASURE_RULES: ref.measureRules(), CHECKS: ref.checks() };
/** Sections as a numbered list, with their parts on the line below. Links follow GitHub's rule for heading anchors. */
function contents(text) {
  const link = h => '[' + h.replace(/^\d+(\.\d+)?\.? /, '') + '](#' + h.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/ /g, '-') + ')';
  const out = [];
  text.split('\n').forEach(line => {
    const m = /^(##|###) (.+)$/.exec(line);
    if (!m || m[2] === 'Contents') return;
    if (m[1] === '##') out.push({ top: m[2], parts: [] });
    else if (out.length) out[out.length - 1].parts.push(m[2]);
  });
  return out.map((s, i) => (i + 1) + '. **' + link(s.top) + '**' + (s.parts.length ? '<br>' + s.parts.map(link).join(' · ') : '')).join('\n');
}

const srcDir = path.join(root, 'docs', 'src');
for (const f of fs.readdirSync(srcDir).filter(x => x.endsWith('.md'))) {
  const text = fs.readFileSync(path.join(srcDir, f), 'utf8').replace(/\{\{DEF:(\w+)\}\}/g, (m, id) => def(id)).replace(/\{\{(\w+)\}\}/g, (m, k) => (k in fills ? fills[k].trim() : m));
  fs.writeFileSync(path.join(root, 'docs', f), text.replace('{{TOC}}', () => contents(text)));
  console.log('Wrote docs/' + f);
}
