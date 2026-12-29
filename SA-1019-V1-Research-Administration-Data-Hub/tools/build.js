#!/usr/bin/env node
/**
 * Build: join the modular source into the files that go inside the Google Sheet template.
 *
 *   src/engine/*.js     → dist/google/Engine.gs     (platform-neutral, shared with the Excel edition)
 *   src/google/*.gs     → dist/google/<same name>   (SheetIO.gs, Dashboard.gs, Menu.gs, …)
 *   src/dashboard/*     → dist/google/DashboardPage.html (one self-contained page)
 *
 * Usage: node tools/build.js            (writes dist/)
 *        node tools/build.js --check    (fails if dist/ is out of date; used before a release)
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist', 'google');
const check = process.argv.includes('--check');

function read(p) { return fs.readFileSync(p, 'utf8'); }
function list(dir, ext) {
  const d = path.join(root, dir);
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter(f => f.endsWith(ext)).sort().map(f => path.join(d, f));
}

const files = {};
const banner = (src) => `// Built from ${src} by tools/build.js. Edit the source, not this file.\n`;

const engine = list('src/engine', '.js');
files['Engine.gs'] = banner('src/engine') + engine.map(f => `\n// ---- ${path.basename(f)} ----\n` + read(f)).join('\n');

for (const f of list('src/google', '.gs')) files[path.basename(f)] = banner('src/google/' + path.basename(f)) + read(f);
for (const f of list('src/google', '.html')) files[path.basename(f)] = read(f);
for (const f of list('src/google', '.json')) files[path.basename(f)] = read(f);

const page = path.join(root, 'src', 'dashboard', 'DashboardPage.html');
if (fs.existsSync(page)) {
  let html = read(page);
  // Inline local includes: <!-- include: name.js --> or <!-- include: name.css -->
  html = html.replace(/<!--\s*include:\s*([\w.\-]+)\s*-->/g, (m, name) => {
    const p = path.join(root, 'src', 'dashboard', name);
    const body = read(p);
    return name.endsWith('.css') ? `<style>\n${body}\n</style>` : `<script>\n${body}\n</script>`;
  });
  files['DashboardPage.html'] = html; // not "Dashboard": Apps Script refuses an HTML file named like a script file
}

// release.json: what Data Hub › Install update downloads, with a checksum for each file.
{
  const crypto = require('crypto');
  const version = /VERSION\s*[:=]\s*'([^']+)'/.exec(files['Engine.gs'])[1];
  const type = n => (n.endsWith('.gs') ? 'SERVER_JS' : n.endsWith('.html') ? 'HTML' : 'JSON');
  const notesFile = path.join(__dirname, '..', 'docs', 'maintainers', 'Release notes.md');
  let notes = '';
  if (fs.existsSync(notesFile)) {
    const m = new RegExp('^## ' + version.replace(/\./g, '\\.') + '\\b[^\\n]*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))', 'm').exec(fs.readFileSync(notesFile, 'utf8'));
    notes = m ? m[1].trim() : '';
  }
  files['release.json'] = JSON.stringify({ product: 'data-hub', version, notes,
    files: Object.keys(files).filter(n => n !== 'release.json').sort().map(n => ({ name: n.replace(/\.(gs|html|json)$/, ''), type: type(n), file: n,
      sha256: crypto.createHash('sha256').update(files[n], 'utf8').digest('hex') })) }, null, 2) + '\n';
}

let stale = [];
fs.mkdirSync(out, { recursive: true });
for (const [name, body] of Object.entries(files)) {
  const p = path.join(out, name);
  const cur = fs.existsSync(p) ? read(p) : null;
  if (cur !== body) {
    stale.push(name);
    if (!check) fs.writeFileSync(p, body);
  }
}
if (check && stale.length) { console.error('dist/ is out of date: ' + stale.join(', ') + '. Run node tools/build.js'); process.exit(1); }
console.log((check ? 'Up to date: ' : 'Built: ') + Object.keys(files).join(', ') + (stale.length && !check ? `  (changed: ${stale.join(', ')})` : ''));
