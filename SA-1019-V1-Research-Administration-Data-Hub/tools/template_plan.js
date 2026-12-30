#!/usr/bin/env node
/**
 * Plan the complete template workbook (every tab, in order, with the sample data loaded) as JSON, the same
 * contents Setup.gs buildTemplate() makes in Google. tools/write_xlsx.py turns it into an .xlsx that can be
 * uploaded to Drive and opened as a Google Sheet.
 *
 * Usage: node tools/template_plan.js <sample-data folder> <out.json>
 */
const fs = require('fs');
const path = require('path');
const E = require('../tests/load_engine')();
const parseCsv = require('./csv').parse;

const [folder, outFile] = process.argv.slice(2);
const FILES = { awards: 'InfoEd_Awards.csv', submissions: 'InfoEd_Submissions.csv', expenditures: 'Oracle_Expenditures.csv',
  projects: 'Oracle_Projects.csv', orgmap: 'Org_Map.csv', funds: 'Fund_List.csv', statuses: 'Statuses.csv', types: 'Types.csv', wfsteps: 'Workflows.csv',
  history: 'Status_History.csv', costshare: 'Cost_Share.csv' };

const settingsRows = E.settings.templateRows();
settingsRows.forEach(r => { if (r[0] === 'Sample data loaded') r[1] = 'Yes'; });
const settings = E.settings.parse(settingsRows);
const presetIds = {};
E.presets.PRESETS.forEach(p => { if (!presetIds[p.dataset]) presetIds[p.dataset] = p.id; });
const config = E.dictionary.parse(E.dictionary.templateRows(presetIds));
const prepared = {};
for (const [id, f] of Object.entries(FILES)) {
  const rows = parseCsv(fs.readFileSync(path.join(folder, f), 'utf8')).filter(r => r.some(v => v !== ''));
  prepared[id] = E.load.prepare(id, rows[0], rows.slice(1), config, settings);
  if (prepared[id].problems.some(p => p.level === 'FAIL')) throw new Error(id + ': ' + JSON.stringify(prepared[id].problems));
}
const today = E.util.date(process.env.TODAY || new Date().toISOString().slice(0, 10));
const st = require('./status_steps')(E, prepared, settings, today);
const plan = E.workbook.plan(prepared, config, settings, { platform: 'values', measures: E.measures.defaults() });
const byName = {};
plan.sheets.forEach(s => { byName[s.name] = s; });
// Settings: keep each setting's typed value; the "Today" row stays a live formula.
const cfgTab = byName.Settings;
cfgTab.rows.forEach((r, i) => { if (i && settingsRows[i] && settingsRows[i][0] === r[0]) r[1] = settingsRows[i][1]; });
cfgTab.rows.forEach(r => { if (String(r[0]).indexOf('Today') === 0) r[1] = '=IF(ISNUMBER(' + plan.names.CFG_asOf.replace('Settings!', '') + '),' + plan.names.CFG_asOf.replace('Settings!', '') + ',TODAY())'; });
cfgTab.rows.forEach(r => { if (r[0] === 'Sample data loaded') r[1] = 'Yes'; });

// Status Tracking, Finished Times and Data Quality from the sample Status History.
const at = (H, names) => names.map(n => H.indexOf(n) + 1);
const tracking = { name: 'Status Tracking', rows: st.tracking, hidden: true, freeze: 1, textCols: [1, 2], dateCols: at(E.workflows.TRACK_HEADERS, ['Status Date', 'Area Entered', 'Workflow Entered']) };
const finished = { name: 'Finished Times', rows: st.finished, hidden: true, freeze: 1, textCols: [1, 2], dateCols: at(E.workflows.FINISHED_HEADERS, ['Entered', 'Left']) };
const qualitySections = E.checks.dataQuality({}, st.unmapped);
qualitySections.sort((a, b) => (b.headers[0] === 'Unmapped status') - (a.headers[0] === 'Unmapped status'));
const qh = 2 + qualitySections.reduce((m, s) => Math.max(m, s.rows.length), 0);
const qw = qualitySections.reduce((w, s) => w + s.headers.length + 1, 0);
const grid = Array.from({ length: qh }, () => new Array(qw).fill(''));
let col = 0;
qualitySections.forEach(s => {
  grid[0][col] = s.title + (s.rows.length ? ' (' + s.rows.length + ')' : ' (none)');
  s.headers.forEach((h, i) => { grid[1][col + i] = h; });
  s.rows.forEach((r, k) => r.forEach((v, i) => { grid[2 + k][col + i] = v; }));
  col += s.headers.length + 1;
});

const fields = E.dictionary.templateRows(presetIds);
const dictRows = [['Fields']].concat(fields).concat([[''], ['Notes']]).concat([E.template.NOTE_HEADERS]).concat(E.template.NOTES);
const sectionRows = [1, fields.length + 3];

const sheets = [];
E.template.TABS.forEach(t => {
  let s;
  switch (t.name) {
    case 'Start Here':
      s = { name: t.name, rows: E.template.startHere(settings, { dataThrough: plan.dataThrough ? E.util.iso(plan.dataThrough) : '', lastLoad: 'sample data', checks: 'see Checks' }).map(r => [r[0]]),
        styles: E.template.startHere(settings, {}).map(r => r[1]), guide: true };
      break;
    case 'Data Dictionary': s = { name: t.name, rows: dictRows, textAll: true, sectionRows }; break;
    case 'Measures': s = { name: t.name, rows: E.measures.templateRows(), textAll: true, freeze: 1 }; break;
    case 'Charts': s = { name: t.name, rows: E.pages.chartRows(), freeze: 1 }; break;
    case 'Status Tracking': s = tracking; break;
    case 'Finished Times': s = finished; break;
    case 'Year-End Snapshots': s = { name: t.name, rows: [E.snapshots.HEADERS], freeze: 1 }; break;
    case 'Org Map Additions': s = { name: t.name, rows: [E.hierarchy.HEAD], textAll: true, freeze: 1 }; break;
    case 'Data Quality': s = { name: t.name, rows: grid, freeze: 2 }; break;
    case 'Log': s = { name: t.name, rows: [['When', 'Action', 'Detail', 'Status', 'Rows', 'Who'], [{ d: E.util.iso(today) }, 'Template', 'Built with made-up sample data for Example University.', 'OK', '', '']] }; break;
    default: s = byName[t.name];
  }
  if (!s) throw new Error('No contents for ' + t.name);
  s.hidden = t.hidden;
  s.kind = t.kind;
  sheets.push(s);
});
const enc = v => (v && typeof v === 'object' && typeof v.getTime === 'function') ? { d: E.util.iso(v), t: [v.getHours(), v.getMinutes(), v.getSeconds()] } : v;
fs.writeFileSync(outFile, JSON.stringify({ names: plan.names, sheets: sheets.map(s => ({ ...s, rows: s.rows.map(r => r.map(enc)) })) }));
console.log(sheets.map(s => s.name + ' ' + s.rows.length).join(' · '));
