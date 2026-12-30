#!/usr/bin/env node
/**
 * Plan a whole workbook from a folder of exports (CSV), using the engine, and write it as JSON.
 * The JSON is what tests/verify_workbook.py turns into an .xlsx and recalculates.
 *
 * Usage: node tools/plan_workbook.js <folder> <out.json> [--platform values|google|excel] [--today 2026-12-24]
 */
const fs = require('fs');
const path = require('path');
const E = require('../tests/load_engine')();

const args = process.argv.slice(2);
const folder = args[0], outFile = args[1];
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const platform = opt('--platform', 'values');
const today = E.util.date(opt('--today', '2026-12-24'));

const parseCsv = require('./csv').parse;

const FILES = { awards: 'InfoEd_Awards.csv', submissions: 'InfoEd_Submissions.csv', expenditures: 'Oracle_Expenditures.csv',
  projects: 'Oracle_Projects.csv', orgmap: 'Org_Map.csv', funds: 'Fund_List.csv', statuses: 'Statuses.csv', types: 'Types.csv', wfsteps: 'Workflows.csv',
  history: 'Status_History.csv', costshare: 'Cost_Share.csv' };

const settings = E.settings.parse([['First fiscal year to load', 2021]]);
const presetIds = {};
const raw = {};
for (const [id, file] of Object.entries(FILES)) {
  const p = path.join(folder, file);
  if (!fs.existsSync(p)) continue;
  raw[id] = parseCsv(fs.readFileSync(p, 'utf8'));
  const best = E.presets.detect(id, raw[id][0]);
  if (best && !best.result.missing.length) presetIds[id] = best.preset.id;
}
// --custom: a made-up Receivables export (Receivables.csv in the folder), added on the Data Dictionary as a new dataset.
const dictRows = E.dictionary.templateRows(presetIds);
if (args.includes('--custom') && fs.existsSync(path.join(folder, 'Receivables.csv'))) {
  const H = dictRows[0];
  const mk = (field, yours, type, key) => { const r = H.map(() => ''); r[H.indexOf('Dataset')] = 'Receivables'; r[H.indexOf('Standard field')] = field;
    r[H.indexOf('Your column name')] = yours; r[H.indexOf('Type')] = type; r[H.indexOf('Key')] = key; return r; };
  dictRows.push(mk('Invoice', 'Invoice Number', 'text', 'Record ID'), mk('Award Number', 'Award Number', 'text', 'Award'),
    mk('Invoice Date', 'Invoice Date', 'date', 'Date'), mk('Amount Due', 'Amount Due', 'money', 'Amount'), mk('Customer', 'Customer', 'text', ''));
  E.custom.register(E.custom.fromDictionary(dictRows), settings);
  raw.x_receivables = parseCsv(fs.readFileSync(path.join(folder, 'Receivables.csv'), 'utf8'));
}
const config = E.dictionary.parse(dictRows);
const prepared = {};
const report = {};
for (const id of Object.keys(raw)) {
  const p = E.load.prepare(id, raw[id][0], raw[id].slice(1), config, settings);
  prepared[id] = p;
  report[id] = { preset: presetIds[id], stats: p.stats, problems: p.problems };
}
const st = require('./status_steps')(E, prepared, settings, today);

const dash = [{ id: 'Test', blocks: [
  { id: 'exp_years', type: 'years', measures: ['exp_total', 'exp_direct', 'exp_indirect', 'exp_costshare', 'exp_rate'] },
  { id: 'awd_years', type: 'years', measures: ['awd_amount', 'awd_count', 'awd_new', 'awd_median'] },
  { id: 'sub_years', type: 'years', measures: ['sub_count', 'sub_amount', 'sub_awarded', 'sub_decided', 'sub_undecided', 'sub_success', 'sub_days'] },
  { id: 'sl_years', type: 'years', measures: ['sl_days', 'sl_team', 'sl_hold', 'sl_count'] },
  { id: 'awd_college', type: 'categories', measure: 'awd_amount', field: 'College Code', values: ['AS', 'EN', 'HS', 'ED', 'BU', 'RS'] },
  { id: 'awd_months', type: 'months', measure: 'awd_amount' },
  { id: 'top_sponsors', type: 'top', measure: 'awd_amount', field: 'Sponsor', n: 10,
    candidates: Array.from(new Set(prepared.awards.rows.map(r => r[prepared.awards.header.indexOf('Sponsor')]))).sort() },
  { id: 'health', type: 'single', measures: ['hl_active', 'hl_behind'] },
  { id: 'unspent_years', type: 'years', measures: ['hl_unspent', 'hl_unspent_n', 'hl_budget_closed', 'hl_unspent_pct', 'hl_overspent_n'] },
  { id: 'underspent', type: 'rank', dataset: 'Award Summary', sortField: 'Unspent', filters: 'Financial Status=Closed; Unspent>0', yearField: 'Ended FY', yearOffset: 1,
    columns: ['Sponsor', 'Unspent', 'Budget', 'Spent'], n: 5 }
] }, { id: 'TestFiltered', state: { college: 'EN', from: 1, to: 6 }, blocks: [
  { id: 'exp_years', type: 'years', measures: ['exp_total', 'exp_rate'] },
  { id: 'awd_years', type: 'years', measures: ['awd_amount', 'awd_count', 'awd_median'] },
  { id: 'sub_years', type: 'years', measures: ['sub_count', 'sub_success'] }
] }, { id: 'TestFocus', state: { sponsor: 'National Science Foundation', fundingSource: 'Federal', type: 'Research' }, blocks: [
  { id: 'exp_years', type: 'years', measures: ['exp_total'] },
  { id: 'awd_years', type: 'years', measures: ['awd_amount', 'awd_count'] }
] }];

if (args.includes('--pages')) {
  // Every real page, with candidates from the data (as Dashboard.gs candidates_ reads them).
  const cand = {};
  const add = (id, tab, f) => { const p = prepared[id]; if (!p) return; const i = p.header.indexOf(f); if (i < 0) return;
    cand[tab + '|' + f] = Array.from(new Set(p.rows.map(r => r[i]).filter(v => v !== '' && v != null))).sort(); };
  add('awards', 'Awards', 'Sponsor'); add('awards', 'Awards', 'PI'); add('awards', 'Awards', 'Funding Source');
  add('submissions', 'Submissions', 'Sponsor'); add('submissions', 'Submissions', 'Funding Source');
  add('expenditures', 'Expenditures', 'Cost Category'); add('orgmap', 'Org Map', 'College Code');
  // Calculated fields are formulas in the sheet; for candidates use the source values they come from.
  cand['Awards|Research Group'] = ['Research', 'Instruction', 'Other Sponsored Activities'];
  cand['Expenditures|Research Group'] = cand['Awards|Research Group'];
  cand['Expenditures|Sponsor'] = cand['Awards|Sponsor'];
  cand['Award Summary|Sponsor'] = cand['Awards|Sponsor'];
  cand['Award Summary|Department Code'] = prepared.orgmap.rows.map(r => r[0]);
  cand['Finished Times|Type'] = Array.from(new Set(st.times.finished.map(x => x.Type).filter(Boolean))).sort();
  cand['Finished Times|Team'] = Array.from(new Set(st.times.finished.map(x => x.Team).filter(Boolean))).sort();
  dash.length = 0;
  E.pages.all({}, cand).forEach(p => dash.push(p));
  dash.push({ id: 'ExpDirect', state: { costGroup: 'Direct' }, blocks: E.pages.list(cand).find(p => p.id === 'Expenditures').blocks });
}
if (args.includes('--custom') && prepared.x_receivables) {
  const ms = Object.assign({}, E.measures.defaults(), E.custom.measures());
  E.pages.useContext({ chartRows: null, measures: ms });
  const cand = { 'Receivables|Department Code': prepared.orgmap.rows.map(r => r[0]) };
  const hp = E.pages.list(cand).find(p => p.id === 'Health');
  dash.length = 0;
  dash.push({ id: 'Custom', blocks: hp.blocks.filter(b => /^x_receivables/.test(b.id)) });
}
const plan = E.workbook.plan(prepared, config, settings, { platform, today, dash, measures: Object.assign({}, E.measures.defaults(), E.custom.measures()) });
plan.sheets.push({ name: 'Finished Times', rows: st.finished, hidden: true }, { name: 'Status Tracking', rows: st.tracking, hidden: true });
const enc = (v) => (v && typeof v === 'object' && typeof v.getTime === 'function') ? { d: E.util.iso(v) } : v;
const out = {
  report, names: plan.names, dataThrough: plan.dataThrough && E.util.iso(plan.dataThrough), currentFy: plan.currentFy,
  sheets: plan.sheets.map(s => ({ ...s, rows: s.rows.map(r => r.map(enc)) }))
};
fs.writeFileSync(outFile, JSON.stringify(out));
const formulas = out.sheets.reduce((n, s) => n + s.rows.reduce((m, r) => m + r.filter(v => typeof v === 'string' && v[0] === '=').length, 0), 0);
console.log(JSON.stringify({ presets: presetIds, rows: Object.fromEntries(Object.entries(report).map(([k, v]) => [k, v.stats.kept])),
  problems: Object.fromEntries(Object.entries(report).map(([k, v]) => [k, v.problems.map(p => p.level + ': ' + p.message)])), formulas, dataThrough: out.dataThrough }, null, 1));
