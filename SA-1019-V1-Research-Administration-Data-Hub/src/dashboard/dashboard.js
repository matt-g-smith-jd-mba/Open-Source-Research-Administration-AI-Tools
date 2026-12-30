/* Research Administration Data Hub — dashboard page.
 * Draws every chart from the formula blocks the server returns (Dashboard.gs › dashboardPage).
 * No libraries: charts are plain HTML and SVG, so the page works inside Google Apps Script and offline previews. */
(function () {
  'use strict';
  var CAT = ['#332288', '#44AA99', '#CC6677', '#DDCC77', '#88CCEE', '#882255', '#117733', '#AA4499', '#999933', '#DDDDDD'];
  var STATUS = { 'On target': ['#44AA99', '#1d5c52', '✓'], 'Watch': ['#AA9944', '#6b5f1d', '!'], 'Off target': ['#882255', '#882255', '✕'] };
  var AGE = ['#44AA99', '#DDCC77', '#CC6677', '#882255', '#332288', '#999999'];
  var boot = null, state = {}, page = 'Overview', mem = {}, current = null, endingWindow = 60;

  // ---------------------------------------------------------------- server calls
  var server = window.__server || function (fn, args, ok, fail) {
    var r = google.script.run.withSuccessHandler(ok).withFailureHandler(fail || showError);
    r[fn].apply(r, args || []);
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v) { return typeof v === 'number' ? v : (v === '' || v == null || isNaN(+v) ? null : +v); }

  // ---------------------------------------------------------------- formatting
  function money(v, exact) {
    v = num(v); if (v === null) return '—';
    if (exact) return (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    var a = Math.abs(v), s = v < 0 ? '−$' : '$';
    if (a >= 1e9) return s + (a / 1e9).toFixed(1) + 'B';
    if (a >= 1e6) return s + (a / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return s + Math.round(a / 1e3) + 'K';
    return s + Math.round(a);
  }
  function count(v) { v = num(v); return v === null ? '—' : Math.round(v).toLocaleString('en-US'); }
  function pct(v, d) { v = num(v); return v === null ? '—' : (v * 100).toFixed(d === undefined ? 1 : d) + '%'; }
  function fmt(v, kind, exact) {
    if (kind === 'money') return money(v, exact);
    if (kind === 'percent') return pct(v);
    if (kind === 'days') { v = num(v); return v === null ? '—' : Math.round(v) + (exact ? ' days' : ''); }
    return count(v);
  }
  function kindOf(id) { var m = boot.measures[id]; return m ? m.format : 'count'; }
  function colKind(h) {
    if (/^(Budget|Spent|Unspent|Overspent|Amount|Cost Share Spent)$/.test(h)) return 'money';
    if (/^Pct /.test(h)) return 'percent';
    if (/Days Left/.test(h)) return 'days';
    if (/^(First Start|Latest End|Latest Award Date)$/.test(h)) return 'date';
    return 'text';
  }
  function cell(v, kind) {
    if (kind === 'money') return money(v, true);
    if (kind === 'percent') return pct(v, 0);
    if (kind === 'days') return count(v);
    if (kind === 'date') return esc(usDate(v));
    return esc(v);
  }
  /** A date from the sheet: already yyyy-mm-dd, or a spreadsheet serial number (days since 1899-12-30). */
  function isoDate(v) {
    if (typeof v === 'number' && v > 20000 && v < 80000) { var d = new Date(Math.round((v - 25569) * 86400000)); return d.toISOString().slice(0, 10); }
    return String(v || '').slice(0, 10);
  }
  /** U.S. date for people: 12/23/2026 (short) or Dec 23, 2026 (long). */
  function usDate(v, long) {
    var s = isoDate(v), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return s;
    if (long) return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1];
    return (+m[2]) + '/' + (+m[3]) + '/' + m[1];
  }
  /** "College of Engineering (EN)": the name with its code; just the name when they are the same. */
  function collegeLabel(code) { var n = collegeName(code); return n && n !== code ? n + ' (' + code + ')' : String(code); }
  function deptLabel(code) { var n = deptName(code); return n && String(n) !== String(code) ? n + ' (' + code + ')' : String(code); }
  function collegeName(code) { var c = boot.filters.colleges.filter(function (x) { return x.code === code; })[0]; return c ? c.name : code; }
  function deptName(code) { var d = boot.filters.departments.filter(function (x) { return x.code === String(code); })[0]; return d ? d.name : code; }
  function years() { var out = []; for (var y = boot.fy - boot.yearsShown + 1; y <= boot.fy; y++) out.push(y); return out; }
  function narrow() { return window.innerWidth < 640; }
  /** Short year label for chart axes on phones (FY27), full label elsewhere. */
  function axisYear(y) { return narrow() ? 'FY' + String(y).slice(2) : yearLabel(y); }
  function yearLabel(y) { return 'FY' + y + (y === boot.fy && /to date/.test(boot.periods[state.period || 'ytd'].current) ? ' to date' : ''); }
  function delta(cur, prev, kind) {
    cur = num(cur); prev = num(prev);
    if (cur === null || prev === null) return { text: '', cls: 'flat' };
    if (kind === 'percent') { var pts = (cur - prev) * 100; return { text: (pts >= 0 ? '▲ ' : '▼ ') + Math.abs(pts).toFixed(1) + ' pts', cls: Math.abs(pts) < 0.05 ? 'flat' : pts > 0 ? 'up' : 'down' }; }
    if (prev === 0) return { text: '', cls: 'flat' };
    var d = (cur - prev) / Math.abs(prev);
    return { text: (d >= 0 ? '▲ ' : '▼ ') + Math.abs(d * 100).toFixed(0) + '%', cls: Math.abs(d) < 0.005 ? 'flat' : d > 0 ? 'up' : 'down' };
  }

  // ---------------------------------------------------------------- state in the URL
  var KEYS = ['period', 'college', 'department', 'sponsor', 'pi', 'fundingSource', 'type', 'costGroup'];
  function readHash() {
    var h = {};
    location.hash.replace(/^#/, '').split('&').forEach(function (p) { var kv = p.split('='); if (kv[0]) h[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || ''); });
    page = h.page && boot.pages.some(function (p) { return p.id === h.page; }) ? h.page : 'Overview';
    state = {};
    KEYS.forEach(function (k) { if (h[k]) state[k] = h[k]; });
    if (!state.period) state.period = 'ytd';
  }
  function writeHash() {
    var parts = ['page=' + encodeURIComponent(page)];
    KEYS.forEach(function (k) { if (state[k] && !(k === 'period' && state[k] === 'ytd')) parts.push(k + '=' + encodeURIComponent(state[k])); });
    history.replaceState(null, '', '#' + parts.join('&'));
  }

  /** A color mixed toward white by t (0 = the color, 1 = white). */
  function mix(hex, t) {
    var c = String(hex).replace('#', '');
    return '#' + [0, 2, 4].map(function (i) { var v = parseInt(c.substr(i, 2), 16); return ('0' + Math.round(v + (255 - v) * t).toString(16)).slice(-2); }).join('');
  }
  /** Whether white text on this color meets 4.5:1. */
  function whiteReadable(hex) {
    var c = String(hex).replace('#', '');
    var L = [0, 2, 4].map(function (i) { var x = parseInt(c.substr(i, 2), 16) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 1.05 / (0.2126 * L[0] + 0.7152 * L[1] + 0.0722 * L[2] + 0.05) >= 4.5;
  }

  /** Trim a logo's transparent margins so it fills its space; a logo the browser can't read is shown as it is. */
  function trimLogo(url, done) {
    var img = new Image();
    img.onload = function () {
      try {
        var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, 600 / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * k)), chh = Math.max(1, Math.round(h * k));
        var cv = document.createElement('canvas'); cv.width = cw; cv.height = chh;
        var cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, cw, chh);
        var d = cx.getImageData(0, 0, cw, chh).data, x0 = cw, y0 = chh, x1 = -1, y1 = -1;
        for (var y = 0; y < chh; y++) for (var x = 0; x < cw; x++) if (d[(y * cw + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 < 0 || (x0 === 0 && y0 === 0 && x1 === cw - 1 && y1 === chh - 1)) return done(url);
        var out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
        out.getContext('2d').drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
        done(out.toDataURL('image/png'));
      } catch (e) { done(url); }
    };
    img.onerror = function () { done(url); };
    if (!/^data:/.test(url)) img.crossOrigin = 'anonymous';
    img.src = url;
  }

  // ---------------------------------------------------------------- frame
  function frame() {
    var b = boot.brand;
    document.documentElement.style.setProperty('--brand', b.color || '#332288');
    document.documentElement.style.setProperty('--accent', b.accent || b.color || '#332288');
    if (b.palette && b.palette.length) CAT = b.palette.slice();
    document.documentElement.style.setProperty('--cur', b.years[b.years.length - 1]);
    var showLogo = function (u) {
      $('logo').hidden = !u;
      if (!u) { $('logo').innerHTML = ''; return; }
      trimLogo(u, function (t) { $('logo').innerHTML = '<img alt="" src="' + esc(t) + '">'; });
    };
    showLogo(b.logo);
    if (b.logoDrive) server('dashboardLogo', [], showLogo, function () { showLogo(''); });
    $('org').textContent = b.institution + (b.office ? ' · ' + b.office : '');
    $('through').textContent = 'Data through ' + usDate(boot.dataThrough, true);
    if (b.assistant) {
      var a = $('assistant');
      a.href = b.assistant; a.hidden = false;
    }
    $('foot').innerHTML = 'Every number is a formula in the Data Hub workbook. Use Download on any chart for the numbers and the formulas behind them.' +
      (b.contact ? ' Questions: ' + (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.contact) ? '<a href="mailto:' + esc(b.contact) + '">' + esc(b.contact) + '</a>' : esc(b.contact)) + '.' : '') +
      ' <span title="Version ' + esc(boot.version) + '">(SA-1019-V1)</span>.';
    $('f_period').innerHTML = Object.keys(boot.periods).map(function (k) { return '<option value="' + k + '">' + esc(boot.periods[k].label) + '</option>'; }).join('');
    $('f_college').innerHTML = '<option value="">All colleges</option>' + boot.filters.colleges.map(function (c) { return '<option value="' + esc(c.code) + '">' + esc(collegeLabel(c.code)) + '</option>'; }).join('');
    $('f_fundingSource').innerHTML = '<option value="">All sources</option>' + boot.filters.fundingSources.map(function (v) { return '<option>' + esc(v) + '</option>'; }).join('');
    $('f_type').innerHTML = '<option value="">All types</option>' + boot.filters.types.map(function (v) { return '<option>' + esc(v) + '</option>'; }).join('');
    ['f_period', 'f_college', 'f_fundingSource', 'f_type'].forEach(function (id) {
      $(id).onchange = function () { var k = id.slice(2); state[k] = this.value; if (!state[k]) delete state[k]; go(); };
    });
    $('f_focus').onchange = function () { delete state.department; delete state.sponsor; delete state.pi; focusUi(); if (!this.value) go(); else $('f_focusValue').focus(); };
    $('f_focusValue').onchange = function () {
      var kind = $('f_focus').value, v = this.value.trim();
      delete state.department; delete state.sponsor; delete state.pi;
      if (kind === 'department') { var d = boot.filters.departments.filter(function (x) { return x.name === v || x.code === v || deptLabel(x.code) === v || (x.code + ' ' + x.name) === v; })[0]; if (d) state.department = d.code; }
      else if (kind && v) state[kind] = v;
      go();
    };
    $('reset').onclick = function () { state = { period: 'ytd' }; go(); };
    $('howBtn').onclick = howToRead;
    $('glossBtn').onclick = glossary;
    $('dlgClose').onclick = function () { $('dlg').close(); };
    document.addEventListener('mouseover', tipOn); document.addEventListener('mousemove', tipMove); document.addEventListener('mouseout', tipOff);
    document.addEventListener('focusin', tipOn); document.addEventListener('focusout', tipOff);
    window.addEventListener('hashchange', function () { readHash(); syncUi(); load(); });
  }

  function focusUi() {
    var kind = $('f_focus').value;
    $('focusWrap').hidden = !kind;
    var list = kind === 'department' ? boot.filters.departments.map(function (d) { return deptLabel(d.code); }) : kind === 'sponsor' ? boot.filters.sponsors : kind === 'pi' ? boot.filters.pis : [];
    $('focusLabel').textContent = kind === 'department' ? 'Department' : kind === 'sponsor' ? 'Sponsor' : 'Principal investigator';
    $('focusList').innerHTML = list.slice(0, 2000).map(function (v) { return '<option value="' + esc(v) + '">'; }).join('');
    var cur = kind === 'department' && state.department ? deptLabel(state.department) : state[kind] || '';
    $('f_focusValue').value = cur;
  }

  function syncUi() {
    $('f_period').value = state.period || 'ytd';
    $('f_college').value = state.college || '';
    $('f_fundingSource').value = state.fundingSource || '';
    $('f_type').value = state.type || '';
    $('f_focus').value = state.department ? 'department' : state.sponsor ? 'sponsor' : state.pi ? 'pi' : '';
    focusUi();
    $('tabs').innerHTML = boot.pages.map(function (p) {
      return '<a href="#page=' + p.id + '" data-page="' + p.id + '"' + (p.id === page ? ' aria-current="page"' : '') + '>' + esc(p.title) + '</a>';
    }).join('');
    Array.prototype.forEach.call($('tabs').querySelectorAll('a'), function (a) {
      a.onclick = function (e) { e.preventDefault(); page = a.dataset.page; if (page !== 'Expenditures') delete state.costGroup; go(); };
    });
    var bits = ['Showing <strong>' + esc(boot.periods[state.period || 'ytd'].current) + '</strong>'];
    if (boot.periods[state.period || 'ytd'].compare) bits.push('compared with the same months of earlier years');
    bits.push(state.college ? esc(collegeLabel(state.college)) : 'All colleges');
    if (state.department) bits.push('Department: ' + esc(deptLabel(state.department)));
    if (state.sponsor) bits.push('Sponsor: ' + esc(state.sponsor));
    if (state.pi) bits.push('PI: ' + esc(state.pi));
    bits.push(state.fundingSource ? esc(state.fundingSource) : 'All funding sources');
    bits.push(state.type ? esc(state.type) : 'All types');
    $('summary').innerHTML = bits.join(' · ');
  }

  function go() { writeHash(); syncUi(); load(); }

  // ---------------------------------------------------------------- loading
  function load() {
    var key = page + '|' + JSON.stringify(state);
    if (mem[key]) return draw(mem[key]);
    var pg = boot.pages.filter(function (p) { return p.id === page; })[0];
    $('page').innerHTML = '<h1>' + esc(pg.title) + '</h1><p class="headline">Working out the numbers…</p><div class="grid"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>';
    var want = key;
    server('dashboardPage', [page, state], function (data) {
      mem[want] = data;
      if (want === page + '|' + JSON.stringify(state)) draw(data);
    });
  }

  function showError(e) {
    $('page').innerHTML = '<div class="err" role="alert"><strong>Something went wrong.</strong> ' + esc(e && e.message || e) + '</div>';
  }

  // ---------------------------------------------------------------- page
  function draw(data) {
    current = data;
    var pg = boot.pages.filter(function (p) { return p.id === page; })[0];
    var h = '<h1>' + esc(pg.title) + (page === 'Expenditures' ? ' · ' + (state.costGroup || 'Direct + Indirect') : '') + '</h1>';
    h += '<p class="headline">' + headline(data) + '</p>';
    if (page === 'Expenditures') {
      h += '<div class="seg" role="group" aria-label="Which costs">' + [['', 'Direct + Indirect'], ['Direct', 'Direct'], ['Indirect', 'Indirect']].map(function (o) {
        return '<button type="button" data-cg="' + o[0] + '" aria-pressed="' + ((state.costGroup || '') === o[0]) + '">' + o[1] + '</button>';
      }).join('') + '</div>';
    }
    var charts = pg.charts.slice();
    var body = '';
    charts.forEach(function (ch) {
      if (ch.style === 'tiles' || ch.style === 'tiles-now') { h += tiles(ch, data); return; }
      body += card(ch, data);
    });
    h += '<div class="grid">' + body + '</div>';
    $('page').innerHTML = h;
    wire(data);
  }

  function card(ch, data) {
    var wide = /^(lines-cumulative|stack-years|share-years|bars-years|dot-bars|bars-current|columns-line)$/.test(ch.style) ? '' : ' wide';
    if (/^(month-columns|heatmap|gantt|aging|table)$/.test(ch.style)) wide = ' wide';
    var defs = (ch.measure || '').split(/\s*,\s*/).map(function (id) { return boot.measures[id]; }).filter(Boolean);
    var tip = defs.map(function (m) { return m.name + ': ' + m.description; }).join(' ');
    if (ch.missing && ch.missing.length || ch.style === 'coming-soon') return comingSoon(ch, ch.style === 'coming-soon' ? '' : wide);
    var body;
    try { body = RENDER[ch.style] ? RENDER[ch.style](ch, data) : '<div class="empty">Chart style “' + esc(ch.style) + '” is not available.</div>'; }
    catch (e) { body = '<div class="empty">This chart could not be drawn (' + esc(e.message) + ').</div>'; }
    return '<section class="card' + wide + '" aria-labelledby="h_' + ch.id + '"><div class="card-head"><h2 id="h_' + ch.id + '">' + esc(ch.title) +
      (tip ? ' <button type="button" class="info" aria-label="Definition of ' + esc(ch.title) + '" data-tip="' + esc(tip) + '" data-def="' + ch.id + '">i</button>' : '') + '</h2>' +
      '<div class="actions">' + (ch.block || ch.style === 'aging' ? '<button type="button" class="btn small" data-table="' + ch.id + '" aria-expanded="false">View as table</button>' +
      '<button type="button" class="btn small" data-dl="' + ch.id + '">Download</button>' : '') + '</div></div>' +
      (ch.caption ? '<p class="cap">' + esc(ch.caption) + '</p>' : '') +
      '<p class="dlnote" id="n_' + ch.id + '" role="status" hidden></p>' +
      '<div id="v_' + ch.id + '">' + body + '</div><div id="t_' + ch.id + '" hidden></div></section>';
  }

  /** A chart whose data is not in the Data Hub yet. */
  function comingSoon(ch, wide) {
    var what = (ch.missing || []).join(', ');
    return '<section class="card soon' + wide + '" aria-labelledby="h_' + ch.id + '"><div class="card-head"><h2 id="h_' + ch.id + '">' + esc(ch.title) + '</h2>' +
      '<span class="badge-soon">Coming soon</span></div>' +
      (ch.caption ? '<p class="cap">' + esc(ch.caption) + '</p>' : '') +
      '<div class="soon-body">This appears once the ' + esc(what || 'data') + ' data is loaded into the Data Hub.</div></section>';
  }

  function wire(data) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-cg]'), function (b) { b.onclick = function () { state.costGroup = b.dataset.cg; if (!state.costGroup) delete state.costGroup; go(); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-table]'), function (b) {
      b.onclick = function () {
        var id = b.dataset.table, t = $('t_' + id), v = $('v_' + id), show = t.hidden;
        if (show && !t.innerHTML) t.innerHTML = tableOf(chartById(id), data);
        t.hidden = !show; v.hidden = show; b.textContent = show ? 'View as chart' : 'View as table'; b.setAttribute('aria-expanded', String(show));
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-dl]'), function (b) {
      b.onclick = function () {
        var note = $('n_' + b.dataset.dl);
        b.disabled = true; b.textContent = 'Preparing…';
        if (note) { note.hidden = false; note.textContent = 'Building the workbook with every data row behind this chart. This usually takes under a minute, but large charts can take several minutes. Please keep this page open.'; }
        var t0 = Date.now(), timer = setInterval(function () { b.textContent = 'Preparing… ' + Math.round((Date.now() - t0) / 1000) + ' s'; }, 1000);
        var done = function () { clearInterval(timer); b.disabled = false; b.textContent = 'Download'; };
        server('dashboardDownload', [page, b.dataset.dl, state], function (f) {
          done();
          if (note) note.textContent = 'Downloaded ' + f.name + ' (' + f.rows.toLocaleString('en-US') + ' data rows).';
          var bytes = atob(f.base64), arr = new Uint8Array(bytes.length);
          for (var i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
          var url = URL.createObjectURL(new Blob([arr], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
          var a = document.createElement('a'); a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
        }, function (e) { done(); if (note) note.textContent = 'The download could not be built: ' + (e.message || e); });
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-def]'), function (b) {
      b.onclick = function () { dialog(chartById(b.dataset.def).title, '<p>' + esc(b.dataset.tip) + '</p>'); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-focus]'), function (b) {
      b.onclick = function () {
        var k = b.dataset.focus, v = b.dataset.value;
        if (k === 'college') state.college = v; else { delete state.department; delete state.sponsor; delete state.pi; state[k] = v; }
        go();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-win]'), function (b) {
      b.onclick = function () { endingWindow = +b.dataset.win; draw(current); };
    });
  }

  function chartById(id) {
    var pg = boot.pages.filter(function (p) { return p.id === page; })[0];
    return pg.charts.filter(function (c) { return c.id === id; })[0];
  }

  // ---------------------------------------------------------------- data helpers
  function blk(data, id) { return data.blocks[id] || { header: [], rows: [] }; }
  function rowOf(data, block, id) { return blk(data, block).rows.filter(function (r) { return r[1] === id; })[0] || []; }
  function yv(row) { return years().map(function (y, i) { return num(row[2 + i]) || 0; }); }
  function curOf(data, block, id) { var r = rowOf(data, block, id); return num(r[1 + boot.yearsShown]); }
  function prevOf(data, block, id) { var r = rowOf(data, block, id); return num(r[boot.yearsShown]); }
  function single(data, block, id) { var r = rowOf(data, block, id); return num(r[2]); }

  // ---------------------------------------------------------------- headlines
  function headline(data) {
    var per = boot.periods[state.period || 'ytd'].current;
    var ch = function (cur, prev) { var d = delta(cur, prev); return d.text ? (d.cls === 'up' ? 'up ' : d.cls === 'down' ? 'down ' : 'level, ') + d.text.replace(/^[▲▼] /, '') : 'no change'; };
    if (page === 'Overview') {
      return 'For ' + esc(per) + ', awards received are <strong>' + ch(curOf(data, 'tiles', 'awd_amount'), prevOf(data, 'tiles', 'awd_amount')) + '</strong> on the same months last year, submissions are ' +
        ch(curOf(data, 'tiles', 'sub_count'), prevOf(data, 'tiles', 'sub_count')) + ', and spending on sponsored projects is ' + ch(curOf(data, 'tiles', 'exp_total'), prevOf(data, 'tiles', 'exp_total')) + '.';
    }
    if (page === 'Submissions') {
      var r = blk(data, 'tiles').rows, n = 0, a = 0;
      r.forEach(function (x) { if (x[1] === 'sub_decided') n = yv(x).reduce(function (s, v) { return s + v; }, 0); if (x[1] === 'sub_awarded') a = yv(x).reduce(function (s, v) { return s + v; }, 0); });
      return count(curOf(data, 'tiles', 'sub_count')) + ' proposals requesting <strong>' + money(curOf(data, 'tiles', 'sub_amount')) + '</strong> in ' + esc(per) + ', ' +
        ch(curOf(data, 'tiles', 'sub_count'), prevOf(data, 'tiles', 'sub_count')) + ' on last year. Over ' + (boot.yearsShown === 5 ? 'five' : boot.yearsShown) + ' years, ' + (n ? pct(a / n, 0) : '—') + ' of decided proposals were won.';
    }
    if (page === 'Awards') {
      return '<strong>' + money(curOf(data, 'tiles', 'awd_amount')) + ' across ' + count(curOf(data, 'tiles', 'awd_count')) + ' award increments</strong> in ' + esc(per) + ' (' +
        ch(curOf(data, 'tiles', 'awd_amount'), prevOf(data, 'tiles', 'awd_amount')) + '), including ' + count(curOf(data, 'tiles', 'awd_new')) + ' new awards.';
    }
    if (page === 'Expenditures') {
      var view = state.costGroup ? state.costGroup.toLowerCase() + ' spending' : 'Sponsored projects have spent';
      return (state.costGroup ? view.charAt(0).toUpperCase() + view.slice(1) + ' is ' : view + ' ') + '<strong>' + money(curOf(data, 'tiles', 'exp_total')) + '</strong> in ' + esc(per) + ', ' +
        ch(curOf(data, 'tiles', 'exp_total'), prevOf(data, 'tiles', 'exp_total')) + ' on the same months last year.' +
        (state.costGroup ? '' : ' The effective indirect rate is ' + pct(curOf(data, 'tiles', 'exp_rate')) + '. Cost share (' + money(curOf(data, 'tiles', 'exp_costshare')) + ') is shown on the Executive Overview.');
    }
    if (page === 'Health') {
      var un = blk(data, 'unspent').rows.filter(function (x) { return x[1] === 'hl_unspent'; })[0] || [], up = blk(data, 'unspent').rows.filter(function (x) { return x[1] === 'hl_unspent_pct'; })[0] || [];
      var last = boot.yearsShown; // previous fiscal year column
      return count(single(data, 'now', 'hl_active')) + ' awards are active today. <strong>' + count(single(data, 'now', 'hl_end60')) + ' end in the next 60 days</strong>, and ' +
        count(single(data, 'now', 'hl_behind')) + ' are behind on spending. Awards closed after ending in FY' + (boot.fy - 1) + ' left ' + money(un[last]) + ' unspent (' + pct(up[last]) + ' of their budgets).';
    }
    if (page === 'Timeline') return 'Each bar runs from an award\u2019s first start to the end of its latest awarded increment. This page shows today\u2019s position and ignores the Period filter.';
    return '';
  }

  // ---------------------------------------------------------------- tiles
  function tiles(ch, data) {
    var ids = (ch.measure || '').split(/\s*,\s*/).filter(Boolean);
    var html = '<section class="tiles' + (ids.length >= 7 ? ' seven' : '') + '" aria-label="' + esc(ch.title) + '">';
    ids.forEach(function (id) {
      var m = boot.measures[id] || { name: id, description: '', format: 'count' };
      var label = (ch.labels && ch.labels[id]) || m.name;
      if (m.dataset && (boot.missingData || []).indexOf(m.dataset) >= 0) {
        html += '<div class="tile soon"><div class="lab">' + esc(label) + '</div><div class="val">—</div><div class="cmp">Coming soon</div></div>';
        return;
      }
      var cur, cmp;
      if (ch.style === 'tiles-now') {
        cur = single(data, ch.block, id); cmp = '<span class="flat">Today</span>';
      } else {
        cur = curOf(data, ch.block, id);
        var prev = prevOf(data, ch.block, id), d = delta(cur, prev, m.format);
        cmp = '<span class="' + d.cls + '">' + esc(d.text) + '</span> vs ' + fmt(prev, m.format) + ' last year';
      }
      if (id === 'sub_success') {
        var r = blk(data, ch.block).rows, n = 0, a = 0;
        r.forEach(function (x) { if (x[1] === 'sub_decided') n = yv(x).reduce(function (s, v) { return s + v; }, 0); if (x[1] === 'sub_awarded') a = yv(x).reduce(function (s, v) { return s + v; }, 0); });
        // All the years shown together; part of a year means the same months of each.
        var pd = boot.periods[state.period || 'ytd'] || {}, part = pd.from && pd.to && pd.to - pd.from < 11;
        cur = n ? a / n : null;
        cmp = count(a) + ' won of ' + count(n) + ' decided, ' + (part ? 'same months of ' : '') + 'FY' + (boot.fy - boot.yearsShown + 1) + '–FY' + boot.fy + '. Proposals awaiting a decision are not included.';
      }
      html += '<div class="tile"><div class="lab">' + esc(label) + ' <button type="button" class="info" aria-label="Definition of ' + esc(label) + '" data-tip="' + esc(m.description) + '">i</button></div>' +
        '<div class="val">' + fmt(cur, m.format) + '</div><div class="cmp">' + cmp + '</div></div>';
    });
    return html + '</section>';
  }

  // ---------------------------------------------------------------- SVG helpers
  function niceMax(v) { if (!(v > 0)) return 1; var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }
  function svgOpen(w, h, label) { return '<svg viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(label) + '" style="width:100%;max-width:' + Math.round(w * 1.25) + 'px;height:auto;display:block;margin:0 auto">'; }
  function gridY(x0, x1, y0, y1, max, kind, steps) {
    var s = '';
    if ((kind === 'count' || kind === 'days') && (max / steps) % 1) steps = max % 5 === 0 ? 5 : max % 2 === 0 ? 2 : 1;
    for (var i = 0; i <= steps; i++) {
      var y = y1 - (y1 - y0) * i / steps, v = max * i / steps;
      s += '<line x1="' + x0 + '" x2="' + x1 + '" y1="' + y + '" y2="' + y + '" stroke="' + (i ? '#ecebf2' : '#cfcbe0') + '"/>';
      if (narrow()) { if (i) s += '<text x="' + (x0 + 4) + '" y="' + (y - 5) + '" font-size="11" fill="#5b5870">' + fmt(v, kind) + '</text>'; }
      else s += '<text x="' + (x0 - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="11" fill="#5b5870">' + fmt(v, kind) + '</text>';
    }
    return s;
  }
  function legend(items) { return '<div class="legend">' + items.map(function (it) { return '<span><i class="sw ' + (it.kind || '') + '" style="background:' + it.color + '"></i>' + esc(it.label) + '</span>'; }).join('') + '</div>'; }
  function emptyIf(cond, msg) { return cond ? '<div class="empty">' + esc(msg || 'Nothing to show for these filters.') + '</div>' : null; }

  // ---------------------------------------------------------------- renderers
  var RENDER = {};

  /** Stacked columns per fiscal year. Rows are series (measures or categories). */
  RENDER['stack-years'] = function (ch, data) {
    var b = blk(data, ch.block), ys = years();
    var series = b.rows.map(function (r, i) {
      var label = b.type === 'years' ? (boot.measures[r[1]] || { name: r[0] }).name : (r[0] === '' ? '(blank)' : String(r[0]));
      return { label: label, vals: yv(r) };
    }).filter(function (s) { return s.vals.some(function (v) { return v; }); });
    var e = emptyIf(!series.length); if (e) return e;
    series.sort(function (a, c) { return c.vals[c.vals.length - 1] - a.vals[a.vals.length - 1]; });
    var tot = ys.map(function (y, i) { return series.reduce(function (s, x) { return s + Math.max(0, x.vals[i]); }, 0); });
    var max = niceMax(Math.max.apply(null, tot)), W = 640, H = 280, x0 = 64, x1 = 620, y0 = 24, y1 = 240, bw = (x1 - x0) / ys.length;
    var kind = kindOf((ch.measure || '').split(',')[0].trim()) || 'money';
    var s = svgOpen(W, H, ch.title) + gridY(x0, x1, y0, y1, max, kind, 4);
    ys.forEach(function (y, i) {
      var cx = x0 + bw * i + bw * 0.2, w = bw * 0.6, top = y1;
      series.forEach(function (se, k) {
        var v = Math.max(0, se.vals[i]), h = (y1 - y0) * v / max;
        top -= h;
        s += '<rect x="' + cx + '" y="' + top + '" width="' + w + '" height="' + h + '" fill="' + CAT[k % CAT.length] + '" data-tip="' + esc(yearLabel(y) + ' · ' + se.label + ': ' + fmt(se.vals[i], kind, true)) + '"/>';
      });
      s += '<text x="' + (cx + w / 2) + '" y="' + (top - 6) + '" text-anchor="middle" font-size="12" font-weight="' + (y === boot.fy ? 700 : 500) + '" fill="#1f1d2b">' + fmt(tot[i], kind) + '</text>';
      s += '<text x="' + (cx + w / 2) + '" y="' + (y1 + 18) + '" text-anchor="middle" font-size="12" font-weight="' + (y === boot.fy ? 700 : 400) + '" fill="#2e2b40">' + esc(axisYear(y)) + '</text>';
    });
    return legend(series.map(function (se, k) { return { label: se.label, color: CAT[k % CAT.length] }; })) + s + '</svg>';
  };

  /** One measure as columns per year, earlier years in lighter tints. */
  RENDER['bars-years'] = function (ch, data) {
    var r = rowOf(data, ch.block, ch.row), ys = years(), v = yv(r), kind = kindOf(ch.row);
    var e = emptyIf(!r.length || !v.some(function (x) { return x; })); if (e) return e;
    var max = niceMax(Math.max.apply(null, v)), W = 640, H = 260, x0 = 64, x1 = 620, y0 = 24, y1 = 220, bw = (x1 - x0) / ys.length;
    var s = svgOpen(W, H, ch.title) + gridY(x0, x1, y0, y1, max, kind, 4);
    ys.forEach(function (y, i) {
      var h = (y1 - y0) * Math.max(0, v[i]) / max, cx = x0 + bw * i + bw * 0.22, w = bw * 0.56;
      s += '<rect x="' + cx + '" y="' + (y1 - h) + '" width="' + w + '" height="' + h + '" rx="3" fill="' + boot.brand.years[i] + '" data-tip="' + esc(yearLabel(y) + ': ' + fmt(v[i], kind, true)) + '"/>';
      s += '<text x="' + (cx + w / 2) + '" y="' + (y1 - h - 6) + '" text-anchor="middle" font-size="12" font-weight="' + (y === boot.fy ? 700 : 500) + '" fill="#1f1d2b">' + fmt(v[i], kind) + '</text>';
      s += '<text x="' + (cx + w / 2) + '" y="' + (y1 + 18) + '" text-anchor="middle" font-size="12" font-weight="' + (y === boot.fy ? 700 : 400) + '" fill="#2e2b40">' + esc(axisYear(y)) + '</text>';
    });
    return s + '</svg>';
  };

  /** 100% bars: each year's mix across categories. */
  RENDER['share-years'] = function (ch, data) {
    var b = blk(data, ch.block), ys = years();
    var cats = b.rows.map(function (r) { return { label: r[0] === '' ? '(blank)' : String(r[0]), vals: yv(r) }; }).filter(function (c) { return c.vals.some(function (v) { return v; }); });
    var e = emptyIf(!cats.length); if (e) return e;
    cats.sort(function (a, c) { return c.vals[c.vals.length - 1] - a.vals[a.vals.length - 1]; });
    var html = '<div class="dotbars">';
    ys.forEach(function (y, i) {
      var tot = cats.reduce(function (s, c) { return s + Math.max(0, c.vals[i]); }, 0);
      html += '<div class="db-row"><span class="nm" style="width:110px;font-weight:' + (y === boot.fy ? 700 : 500) + '">' + esc(yearLabel(y)) + '</span><div style="flex:1;display:flex;height:22px;border-radius:4px;overflow:hidden;background:#f1f0f6">';
      cats.forEach(function (c, k) {
        var sh = tot ? Math.max(0, c.vals[i]) / tot : 0;
        if (sh > 0) html += '<div style="width:' + (sh * 100).toFixed(2) + '%;background:' + CAT[k % CAT.length] + '" data-tip="' + esc(yearLabel(y) + ' · ' + c.label + ': ' + pct(sh) + ' (' + money(c.vals[i]) + ')') + '"></div>';
      });
      html += '</div></div>';
    });
    return legend(cats.map(function (c, k) { return { label: c.label, color: CAT[k % CAT.length] }; })) + html + '</div>';
  };

  /** Running totals through the fiscal year, one line per year. */
  RENDER['lines-cumulative'] = function (ch, data) {
    var b = blk(data, ch.block), ys = years(), kind = kindOf(ch.measure);
    var cum = ys.map(function (y, i) { var s = 0; return b.rows.map(function (r, m) { s += num(r[2 + i]) || 0; return s; }); });
    var last = cum.map(function (c, i) { return ys[i] === boot.fy ? c.slice(0, boot.fm) : c; });
    var max = niceMax(Math.max.apply(null, last.map(function (c) { return c.length ? c[c.length - 1] : 0; })));
    var e = emptyIf(!(max > 1)); if (e) return e;
    var W = 640, H = 270, x0 = 64, x1 = 620, y0 = 20, y1 = 230, X = function (m) { return x0 + (x1 - x0) * m / 11; }, Y = function (v) { return y1 - (y1 - y0) * v / max; };
    var s = svgOpen(W, H, ch.title) + gridY(x0, x1, y0, y1, max, kind, 4);
    last.forEach(function (c, i) {
      if (!c.length) return;
      var isCur = ys[i] === boot.fy;
      s += '<polyline fill="none" stroke="' + boot.brand.years[i] + '" stroke-width="' + (isCur ? 4 : 2) + '" stroke-linejoin="round" stroke-linecap="round" points="' + c.map(function (v, m) { return X(m) + ',' + Y(v); }).join(' ') + '"/>';
      c.forEach(function (v, m) { s += '<circle cx="' + X(m) + '" cy="' + Y(v) + '" r="' + (isCur ? 4 : 3) + '" fill="' + boot.brand.years[i] + '" data-tip="' + esc(yearLabel(ys[i]) + ' through ' + boot.months[m] + ': ' + fmt(v, kind, true)) + '"/>'; });
      if (isCur) { var m = c.length - 1; s += '<text x="' + (X(m) - 8) + '" y="' + (Y(c[m]) - 10) + '" text-anchor="end" font-size="13" font-weight="700" fill="' + boot.brand.years[i] + '">FY' + ys[i] + ': ' + fmt(c[m], kind) + '</text>'; }
    });
    boot.months.forEach(function (lab, m) { s += '<text x="' + X(m) + '" y="' + (y1 + 18) + '" text-anchor="middle" font-size="11" fill="#5b5870">' + lab + '</text>'; });
    return s + '</svg>' + legend(ys.map(function (y, i) { return { label: 'FY' + y, color: boot.brand.years[i], kind: 'line' }; }));
  };

  /** Years × months grid, darker for larger values. */
  RENDER.heatmap = function (ch, data) {
    var b = blk(data, ch.block), ys = years(), kind = kindOf(ch.measure);
    var max = 0;
    b.rows.forEach(function (r) { ys.forEach(function (y, i) { max = Math.max(max, num(r[2 + i]) || 0); }); });
    var e = emptyIf(!max); if (e) return e;
    var base = boot.brand.years[boot.brand.years.length - 1] || '#332288';
    var shades = [0.9, 0.72, 0.5, 0.25, 0].map(function (t) { return mix(base, t); });
    var h = '<div class="scroll"><div class="heat" style="grid-template-columns:90px repeat(12,minmax(34px,1fr))"><span></span>' +
      boot.months.map(function (m) { return '<span style="text-align:center;color:#5b5870">' + m + '</span>'; }).join('');
    ys.forEach(function (y, i) {
      h += '<span style="align-self:center;font-weight:' + (y === boot.fy ? 700 : 500) + '">FY' + y + '</span>';
      b.rows.forEach(function (r, m) {
        if (y === boot.fy && m >= boot.fm) { h += '<span class="c" style="background:#f6f5fa"></span>'; return; }
        var v = num(r[2 + i]) || 0, k = Math.min(4, Math.floor(v / max * 4.999));
        h += '<span class="c" style="background:' + shades[k] + ';color:' + (whiteReadable(shades[k]) ? '#fff' : '#1f1d2b') + '" data-tip="' + esc('FY' + y + ' ' + boot.months[m] + ': ' + fmt(v, kind, true)) + '">' + fmt(v, kind) + '</span>';
      });
    });
    return h + '</div></div>';
  };

  /** Horizontal bars for the current year with dots for earlier years (categories and top-10 lists). */
  RENDER['dot-bars'] = function (ch, data) {
    var b = blk(data, ch.block), ys = years(), isTop = /:top$/.test(ch.block), kind = kindOf((ch.measure || '').split(',')[0].trim());
    var field = isTop ? b.header[1] : b.header[0];
    var rows = b.rows.map(function (r) { return { key: String(isTop ? r[1] : r[0]), vals: yv(r) }; })
      .filter(function (r) { return r.key !== '' && r.vals.some(function (v) { return v; }); });
    if (!isTop) rows.sort(function (a, c) { return c.vals[c.vals.length - 1] - a.vals[a.vals.length - 1]; });
    var e = emptyIf(!rows.length); if (e) return e;
    var max = Math.max.apply(null, rows.map(function (r) { return Math.max.apply(null, r.vals); })) || 1;
    var focus = field === 'College Code' ? 'college' : field === 'Sponsor' ? 'sponsor' : field === 'PI' ? 'pi' : field === 'Department Code' ? 'department' : '';
    var h = '<div class="dotbars">';
    rows.forEach(function (r) {
      var name = field === 'College Code' ? collegeName(r.key) : field === 'Department Code' ? deptName(r.key) : r.key;
      var full = field === 'College Code' ? collegeLabel(r.key) : field === 'Department Code' ? deptLabel(r.key) : r.key;
      var cur = r.vals[r.vals.length - 1];
      var tip = ys.map(function (y, i) { return yearLabel(y) + ': ' + fmt(r.vals[i], kind, true); }).join(' · ');
      h += '<div class="db-row">' + (focus ? '<button type="button" class="nm" data-focus="' + focus + '" data-value="' + esc(r.key) + '" title="Focus the page on ' + esc(full) + '">' + esc(name) + '</button>' : '<span class="nm" title="' + esc(name) + '">' + esc(name) + '</span>') +
        '<div class="db-track" data-tip="' + esc(full + ' — ' + tip) + '"><div class="db-bar" style="width:' + Math.max(0, cur / max * 100).toFixed(2) + '%;background:' + boot.brand.years[ys.length - 1] + '"></div>';
      r.vals.slice(0, -1).forEach(function (v, i) { if (v) h += '<span class="db-dot" style="left:' + Math.max(0, Math.min(100, v / max * 100)).toFixed(2) + '%;background:' + boot.brand.years[i] + '"></span>'; });
      h += '</div><span class="v">' + fmt(cur, kind) + '</span></div>';
    });
    return h + '</div>' + legend([{ label: yearLabel(boot.fy), color: boot.brand.years[ys.length - 1] }].concat(ys.slice(0, -1).map(function (y, i) { return { label: 'FY' + y, color: boot.brand.years[i], kind: 'dot' }; })));
  };

  /** Monthly columns for the current year with dots for the same month in earlier years. */
  RENDER['month-columns'] = function (ch, data) {
    var b = blk(data, ch.block), ys = years(), kind = kindOf(ch.measure);
    var max = 0;
    b.rows.forEach(function (r) { ys.forEach(function (y, i) { max = Math.max(max, num(r[2 + i]) || 0); }); });
    var e = emptyIf(!max); if (e) return e;
    max = niceMax(max);
    var W = 900, H = 270, x0 = 64, x1 = 880, y0 = 20, y1 = 230, bw = (x1 - x0) / 12;
    var s = svgOpen(W, H, ch.title) + gridY(x0, x1, y0, y1, max, kind, 4);
    b.rows.forEach(function (r, m) {
      var cx = x0 + bw * m + bw / 2, cur = num(r[1 + ys.length]) || 0;
      if (!(boot.fy === ys[ys.length - 1] && m >= boot.fm)) {
        var h = (y1 - y0) * Math.max(0, cur) / max;
        s += '<rect x="' + (cx - bw * 0.3) + '" y="' + (y1 - h) + '" width="' + bw * 0.6 + '" height="' + h + '" rx="3" fill="' + boot.brand.years[ys.length - 1] + '" data-tip="' + esc(yearLabel(boot.fy) + ' ' + boot.months[m] + ': ' + fmt(cur, kind, true)) + '"/>';
      }
      ys.slice(0, -1).forEach(function (y, i) {
        var v = num(r[2 + i]) || 0;
        if (v) s += '<circle cx="' + cx + '" cy="' + (y1 - (y1 - y0) * v / max) + '" r="5" fill="' + boot.brand.years[i] + '" stroke="#fff" data-tip="' + esc('FY' + y + ' ' + boot.months[m] + ': ' + fmt(v, kind, true)) + '"/>';
      });
      s += '<text x="' + cx + '" y="' + (y1 + 18) + '" text-anchor="middle" font-size="12" fill="#2e2b40">' + boot.months[m] + '</text>';
    });
    return s + '</svg>' + legend([{ label: 'FY' + boot.fy, color: boot.brand.years[ys.length - 1] }].concat(ys.slice(0, -1).map(function (y, i) { return { label: 'FY' + y, color: boot.brand.years[i], kind: 'dot' }; })));
  };

  /** Current-year values as columns (size brackets). */
  RENDER['bars-current'] = function (ch, data) {
    var b = blk(data, ch.block), n = boot.yearsShown, kind = kindOf(ch.measure);
    var v = b.rows.map(function (r) { return num(r[1 + n]) || 0; });
    var e = emptyIf(!v.some(function (x) { return x; })); if (e) return e;
    var max = niceMax(Math.max.apply(null, v)), W = 640, H = 270, x0 = 50, x1 = 620, y0 = 24, y1 = 220, bw = (x1 - x0) / v.length;
    var s = svgOpen(W, H, ch.title) + gridY(x0, x1, y0, y1, max, kind, 4);
    b.rows.forEach(function (r, i) {
      var h = (y1 - y0) * v[i] / max, cx = x0 + bw * i + bw * 0.18, w = bw * 0.64;
      s += '<rect x="' + cx + '" y="' + (y1 - h) + '" width="' + w + '" height="' + h + '" rx="3" fill="' + boot.brand.years[n - 1] + '" data-tip="' + esc(r[0] + ': ' + fmt(v[i], kind, true)) + '"/>';
      s += '<text x="' + (cx + w / 2) + '" y="' + (y1 - h - 6) + '" text-anchor="middle" font-size="12" font-weight="600">' + fmt(v[i], kind) + '</text>';
      s += '<text x="' + (cx + w / 2) + '" y="' + (y1 + 18) + '" text-anchor="middle" font-size="11" fill="#2e2b40">' + esc(r[0]) + '</text>';
    });
    return s + '</svg>';
  };

  /** Unspent dollars as columns and percent of budget as a line. */
  RENDER['columns-line'] = function (ch, data) {
    var ys = years(), usd = yv(rowOf(data, ch.block, 'hl_unspent')), pc = yv(rowOf(data, ch.block, 'hl_unspent_pct'));
    var e = emptyIf(!usd.some(function (x) { return x; }), 'No closed awards with unspent budget in these years.'); if (e) return e;
    var max = niceMax(Math.max.apply(null, usd)), pmax = Math.max(0.05, niceMax(Math.max.apply(null, pc)));
    var W = 640, H = 280, x0 = 64, x1 = 590, y0 = 24, y1 = 230, bw = (x1 - x0) / ys.length;
    var s = svgOpen(W, H, ch.title) + gridY(x0, x1, y0, y1, max, 'money', 4);
    for (var i = 0; i <= 4; i++) s += '<text x="' + (x1 + 8) + '" y="' + (y1 - (y1 - y0) * i / 4 + 4) + '" font-size="11" fill="#882255">' + pct(pmax * i / 4, 0) + '</text>';
    var pts = [];
    ys.forEach(function (y, i) {
      var h = (y1 - y0) * usd[i] / max, cx = x0 + bw * i + bw / 2;
      s += '<rect x="' + (cx - bw * 0.28) + '" y="' + (y1 - h) + '" width="' + bw * 0.56 + '" height="' + h + '" rx="3" fill="' + boot.brand.years[i] + '" data-tip="' + esc('Ended FY' + y + ': ' + money(usd[i], true) + ' unspent, ' + pct(pc[i]) + ' of budget') + '"/>';
      s += '<text x="' + cx + '" y="' + (y1 + 18) + '" text-anchor="middle" font-size="12">' + esc(axisYear(y)) + '</text>';
      pts.push([cx, y1 - (y1 - y0) * pc[i] / pmax]);
    });
    s += '<polyline fill="none" stroke="#882255" stroke-width="3" points="' + pts.map(function (p) { return p.join(','); }).join(' ') + '"/>';
    pts.forEach(function (p, i) { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="5" fill="#882255"/><text x="' + (p[0] + 8) + '" y="' + (p[1] - 8) + '" font-size="12" font-weight="600" fill="#882255">' + pct(pc[i]) + '</text>'; });
    return s + '</svg>' + legend([{ label: 'Unspent dollars', color: boot.brand.years[ys.length - 1] }, { label: 'Percent of budget', color: '#882255', kind: 'line' }]);
  };

  /** Spending pace: % of time elapsed against % of budget spent. */
  RENDER.scatter = function (ch, data) {
    var b = blk(data, ch.block), h = b.header;
    var c = function (n) { return h.indexOf(n); };
    var rows = b.rows.filter(function (r) { return r[1] !== '' && r[1] != null; });
    var e = emptyIf(!rows.length, 'No active awards for these filters.'); if (e) return e;
    var W = 600, H = 380, x0 = 56, x1 = 580, y0 = 20, y1 = 320, X = function (v) { return x0 + (x1 - x0) * Math.min(1, Math.max(0, v)); }, Y = function (v) { return y1 - (y1 - y0) * Math.min(1.1, Math.max(0, v)) / 1.1; };
    var s = svgOpen(W, H, ch.title) + '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" fill="#fbfbfd" stroke="#ecebf2"/>';
    s += '<line x1="' + X(0) + '" y1="' + Y(0) + '" x2="' + X(1) + '" y2="' + Y(1) + '" stroke="#8a879c" stroke-dasharray="5 5"/>';
    [0, 0.25, 0.5, 0.75, 1].forEach(function (t) {
      s += '<text x="' + X(t) + '" y="' + (y1 + 16) + '" text-anchor="middle" font-size="11" fill="#5b5870">' + pct(t, 0) + '</text>';
      s += '<text x="' + (x0 - 6) + '" y="' + (Y(t) + 4) + '" text-anchor="end" font-size="11" fill="#5b5870">' + pct(t, 0) + '</text>';
    });
    s += '<text x="' + ((x0 + x1) / 2) + '" y="' + (H - 12) + '" text-anchor="middle" font-size="12" fill="#4b4763">Time elapsed through the latest awarded increment</text>';
    s += '<text x="14" y="' + ((y0 + y1) / 2) + '" text-anchor="middle" font-size="12" fill="#4b4763" transform="rotate(-90 14 ' + ((y0 + y1) / 2) + ')">Budget spent</text>';
    rows.forEach(function (r) {
      var t = num(r[c('Pct Time')]), p = num(r[c('Pct Spent')]), pace = r[c('Pace')];
      if (t === null || p === null) return;
      var x = X(t), y = Y(p), tip = esc(r[1] + ' / ' + (r[c('Award ID')] || '') + ' · ' + (r[c('Title')] || '') + ' · ' + (r[c('PI')] || '') + ' · ' + r[c('Sponsor')] + ' · ' + pct(p, 0) + ' spent, ' + pct(t, 0) + ' of time · budget ' + money(r[c('Budget')]));
      if (pace === 'Behind') s += '<rect x="' + (x - 5) + '" y="' + (y - 5) + '" width="10" height="10" fill="#CC6677" stroke="#fff" data-tip="' + tip + '"/>';
      else if (pace === 'Ahead') s += '<rect x="' + (x - 5) + '" y="' + (y - 5) + '" width="10" height="10" transform="rotate(45 ' + x + ' ' + y + ')" fill="#DDCC77" stroke="#fff" data-tip="' + tip + '"/>';
      else s += '<circle cx="' + x + '" cy="' + y + '" r="5" fill="#44AA99" stroke="#fff" data-tip="' + tip + '"/>';
    });
    return s + '</svg>' + legend([{ label: 'On pace (within ' + boot.tolerance + ' points)', color: '#44AA99', kind: 'dot' }, { label: 'Behind on spending', color: '#CC6677' }, { label: 'Ahead of time', color: '#DDCC77' }]);
  };

  /** A ranked list as a table. The ending-soon table has a 30/60/90-day switch. */
  RENDER.table = function (ch, data) {
    var b = blk(data, ch.block), h = b.header.slice(1);
    var rows = b.rows.filter(function (r) { return r[1] !== '' && r[1] != null; }).map(function (r) { return r.slice(1); });
    var extra = '';
    if (ch.block === 'ending') {
      var di = h.indexOf('Days Left');
      rows = rows.filter(function (r) { return num(r[di]) !== null && num(r[di]) <= endingWindow; });
      extra = '<div class="seg" role="group" aria-label="Window">' + (boot.endingSoon || [30, 60, 90]).map(function (d) { return '<button type="button" data-win="' + d + '" aria-pressed="' + (+d === endingWindow) + '">' + d + ' days</button>'; }).join('') + '</div>';
    }
    var e = emptyIf(!rows.length); if (e) return extra + e;
    var kinds = h.map(colKind);
    var label = colLabel;
    var t = '<div class="scroll"><table class="t"><thead><tr>' + h.map(function (x, i) { return '<th scope="col"' + (kinds[i] !== 'text' && kinds[i] !== 'date' ? ' class="n"' : '') + '>' + esc(label(x)) + '</th>'; }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r) {
      t += '<tr>' + r.map(function (v, i) {
        var k = kinds[i], txt = h[i] === 'College Code' ? esc(collegeLabel(v)) : h[i] === 'Department Code' ? esc(deptLabel(v)) : h[i] === 'Title' ? '<span class="clip" title="' + esc(v) + '">' + esc(v) + '</span>' : cell(v, k);
        if (h[i] === 'Pct Spent') txt = '<div style="display:flex;align-items:center;gap:8px;justify-content:flex-end"><div class="bar-in" style="width:70px"><div style="width:' + Math.min(100, (num(v) || 0) * 100) + '%;background:' + ((num(v) || 0) < 0.5 ? '#CC6677' : 'var(--cur)') + '"></div></div>' + pct(v, 0) + '</div>';
        return i === 0 ? '<th scope="row" style="font-weight:500">' + txt + '</th>' : '<td' + (k !== 'text' && k !== 'date' ? ' class="n"' : '') + '>' + txt + '</td>';
      }).join('') + '</tr>';
    });
    return extra + t + '</tbody></table></div>';
  };

  /** Active awards as bars across fiscal years. The years stay in view, and a line divides each one, all the way down. */
  RENDER.gantt = function (ch, data) {
    var b = blk(data, ch.block), h = b.header, c = function (n) { return h.indexOf(n); };
    var rows = b.rows.filter(function (r) { return r[1] !== '' && r[1] != null && r[c('First Start')] && r[c('Latest End')]; });
    var e = emptyIf(!rows.length, 'No active awards for these filters.'); if (e) return e;
    var day = function (v) { return new Date(isoDate(v) + 'T00:00:00'); }, m0 = boot.fyStartMonth || 7;
    var fyOf = function (d) { return d.getFullYear() + (m0 > 1 && d.getMonth() + 1 >= m0 ? 1 : 0); };
    var fyStart = function (y) { return new Date(m0 > 1 ? y - 1 : y, m0 - 1, 1).getTime(); };
    var starts = rows.map(function (r) { return day(r[c('First Start')]).getTime(); }), ends = rows.map(function (r) { return day(r[c('Latest End')]).getTime(); });
    var today = Date.now(), y0 = fyOf(new Date(Math.min.apply(null, starts))), y1 = fyOf(new Date(Math.max.apply(null, ends.concat([today])))), now = fyOf(new Date(today));
    var x0 = fyStart(y0), span = fyStart(y1 + 1) - x0, at = function (t) { return ((t - x0) / span * 100).toFixed(3) + '%'; };
    var heads = '', lines = '';
    for (var y = y0; y <= y1; y++) {
      var cur = y === now, pos = 'left:' + at(fyStart(y)) + ';width:' + ((fyStart(y + 1) - fyStart(y)) / span * 100).toFixed(3) + '%';
      heads += '<div class="g-fy' + (cur ? ' cur' : '') + '" style="' + pos + '">' + (y1 - y0 > 11 ? 'FY' + String(y).slice(2) : 'FY' + y) + '</div>';
      lines += '<div class="g-col' + (cur ? ' cur' : '') + '" style="' + pos + '"></div>';
    }
    var out = '<div class="gantt"><div class="g-in"><div class="g-head"><div class="g-name">Award</div><div class="g-plot">' + heads + '<span class="g-today" style="left:' + at(today) + '">Today</span></div></div>' +
      '<div class="g-body"><div class="g-lines" aria-hidden="true">' + lines + '<div class="g-now" style="left:' + at(today) + '"></div></div>';
    rows.forEach(function (r, i) {
      var lab = [r[1] + (r[c('Award ID')] ? ' / ' + r[c('Award ID')] : ''), r[c('Title')], r[c('PI')], r[c('Sponsor')]].filter(function (x) { return x !== '' && x != null; }).join(' · ');
      out += '<div class="g-row"><div class="g-name" title="' + esc(lab) + '">' + esc(lab) + '</div><div class="g-plot"><div class="g-bar" data-tip="' +
        esc(lab + ' · ' + collegeName(r[c('College Code')]) + ' · ' + usDate(r[c('First Start')]) + ' to ' + usDate(r[c('Latest End')]) + (num(r[c('Pct Spent')]) === null ? '' : ' · ' + pct(r[c('Pct Spent')], 0) + ' spent')) +
        '" style="left:' + at(starts[i]) + ';width:' + ((ends[i] - starts[i]) / span * 100).toFixed(3) + '%"></div></div></div>';
    });
    return out + '</div></div></div>' + (rows.length >= 150 ? '<p class="cap">Showing the 150 awards ending soonest. Use the filters above to see others.</p>' : '');
  };

  /** Service levels: items waiting in each area today. */
  RENDER.aging = function (ch, data) {
    var a = data.aging || { areas: [] };
    if (!a.areas || !a.areas.length) return '<div class="empty">' + esc(a.note || 'No workflows yet. Fill in the Workflows tab of your Statuses document.') + '</div>';
    var groups = a.areas[0].groups;
    var h = legend(groups.map(function (g, i) { return { label: g, color: AGE[i] }; })) + '<div class="aging">';
    a.areas.forEach(function (ar) {
      var st = STATUS[ar.status];
      h += '<div class="area"><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><strong>' + esc(ar.area) + '</strong><span style="font-size:12px;color:#5b5870">' + esc(ar.workflow) + '</span></div>' +
        '<div style="display:flex;align-items:baseline;gap:8px"><span class="n">' + count(ar.count) + '</span><span style="font-size:13px;color:#4b4763">items' + (ar.count ? ' · median ' + count(ar.median) + ' days' : '') + '</span></div>' +
        '<div class="stackbar">' + (ar.count ? ar.byGroup.map(function (v, i) { return v ? '<div data-tip="' + esc(groups[i] + ': ' + v) + '" style="width:' + (v / ar.count * 100) + '%;background:' + AGE[i] + '"></div>' : ''; }).join('') : '') + '</div>' +
        (st ? '<span class="status" style="color:' + st[1] + '"><i style="background:' + st[0] + '" aria-hidden="true">' + st[2] + '</i>' + esc(ar.status) + '</span>' : ar.statusTimed ? '' : '<span style="font-size:12px;color:#5b5870">No target set</span>') +
        '<div style="font-size:12px;color:#4b4763">' + (ar.target ? 'Target ' + ar.target + ' days with the team · ' + count(ar.over) + ' over' : ar.statusTimed ? '' : 'Set a target in the Statuses document') +
        (ar.statusTimed ? (ar.target ? ' · ' : '') + count(ar.statusOver) + ' of ' + count(ar.statusTimed) + ' over their step target' : '') +
        (Object.keys(ar.holds || {}).length ? ' · ' + Object.keys(ar.holds).map(function (k) { return ar.holds[k] + ' ' + esc(k.toLowerCase()); }).join(', ') : '') + '</div></div>';
    });
    h += '</div>';
    return h;
  };

  /** Service levels as a table: one row per area. */
  function agingTable(data) {
    var a = data.aging || { areas: [] };
    if (!a.areas || !a.areas.length) return '<div class="empty">' + esc(a.note || 'No workflow areas yet.') + '</div>';
    var g = a.areas[0].groups;
    var head = ['Workflow', 'Area', 'Items', 'Median days', 'Median team days'].concat(g, ['Target days', 'Over target', 'Over step target', 'On hold']);
    var t = '<div class="scroll"><table class="t"><thead><tr>' + head.map(function (x) { return '<th scope="col">' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>';
    a.areas.forEach(function (ar) {
      var holds = Object.keys(ar.holds || {}).map(function (k) { return ar.holds[k] + ' ' + k.toLowerCase(); }).join(', ');
      var cells = [esc(ar.workflow), esc(ar.area), count(ar.count), ar.count ? count(ar.median) : '—', ar.count ? count(ar.team) : '—'].concat(ar.byGroup.map(count),
        [ar.target ? count(ar.target) : 'Not set', ar.target ? count(ar.over) : '—', ar.statusTimed ? count(ar.statusOver) + ' of ' + count(ar.statusTimed) : '—', esc(holds || 'None')]);
      t += '<tr>' + cells.map(function (c, i) { return '<td' + (i >= 2 && i < head.length - 1 ? ' class="n"' : '') + '>' + c + '</td>'; }).join('') + '</tr>';
    });
    return t + '</tbody></table></div>';
  }

  /** Column headings people read. */
  function colLabel(x) {
    return { 'Proposal Key': 'Proposal ID', 'College Code': 'College', 'Department Code': 'Department', 'Pct Spent': '% spent', 'Pct Time': '% of time',
      'Measure ID': 'Measure ID', 'Days Left': 'Days left', 'Latest End': 'Ends', 'First Start': 'Starts' }[x] || x;
  }

  /** Any chart as a table (View as table): no internal columns, no empty ranks, names with their codes. */
  function tableOf(ch, data) {
    if (ch.style === 'aging') return agingTable(data);
    var b = blk(data, ch.block);
    var head = b.header.map(String);
    var drop = head.map(function (x) { return x === 'Criterion' || x === 'Tie-break' || x === 'Current year (ranking)'; });
    var labelCol = head[0] === 'Rank' ? 1 : 0;
    var rows = b.rows.filter(function (r) { var v = r[labelCol]; return v !== '' && v != null && r.some(function (x, i) { return i > labelCol && x !== '' && x != null; }); });
    var kinds = head.map(function (x) {
      if (/^\d{4}$/.test(x)) { var m = (b.type === 'years' || b.type === 'single') ? null : (ch.measure || '').split(',')[0].trim(); return m ? kindOf(m) : 'row'; }
      return colKind(x);
    });
    var t = '<div class="scroll"><table class="t"><thead><tr>' + head.map(function (x, i) { return drop[i] ? '' : '<th scope="col">' + esc(/^\d{4}$/.test(x) ? yearLabel(+x) : colLabel(x)) + '</th>'; }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r) {
      var rowKind = b.type === 'years' || b.type === 'single' ? kindOf(r[1]) : null;
      t += '<tr>' + r.map(function (v, i) {
        if (drop[i]) return '';
        var h = head[i], k = kinds[i] === 'row' || (rowKind && i >= 2) ? rowKind : kinds[i];
        var txt = h === 'College Code' ? esc(collegeLabel(v)) : h === 'Department Code' ? esc(deptLabel(v)) :
          k === 'date' ? esc(usDate(v)) : typeof v === 'number' && k && k !== 'text' ? fmt(v, k, true) : esc(v);
        return '<td' + (typeof v === 'number' && k !== 'date' ? ' class="n"' : '') + '>' + txt + '</td>';
      }).join('') + '</tr>';
    });
    return t + '</tbody></table></div>';
  }

  // ---------------------------------------------------------------- dialogs and tips
  function dialog(title, html) { $('dlgTitle').textContent = title; $('dlgBody').innerHTML = html; if ($('dlg').showModal) $('dlg').showModal(); else $('dlg').setAttribute('open', ''); }
  function howToRead() {
    dialog('How to read this page', '<p>Each page opens with a sentence that sums it up. The filters at the top apply to every chart unless a chart says it shows today\u2019s position.</p>' +
      '<ul><li><strong>Current year</strong> is always the darkest color; earlier years are lighter, oldest lightest.</li>' +
      '<li><strong>Periods</strong> compare the same fiscal months across years. A period still running is labeled “to date”.</li>' +
      '<li><strong>Hover</strong> any bar, dot or line for exact numbers. <strong>ⓘ</strong> gives the definition.</li>' +
      '<li><strong>Click</strong> a college, sponsor, department or PI name to focus the whole page on it. Reset filters clears it.</li>' +
      '<li><strong>View as table</strong> shows the numbers behind a chart; <strong>Download</strong> gives a workbook with each number\u2019s formula.</li>' +
      '<li>Status colors always come with an icon and a word: ✓ On target, ! Watch, ✕ Off target.</li></ul>' +
      (boot.brand.contact ? '<p>Questions about the numbers: ' + esc(boot.brand.contact) + '</p>' : ''));
  }
  function glossary() {
    var items = Object.keys(boot.measures).map(function (k) { return boot.measures[k]; }).filter(function (m) { return m.description; })
      .sort(function (a, b) { return a.name.localeCompare(b.name); });
    dialog('Glossary', '<dl class="gloss">' + boot.notes.map(function (n) { return '<dt>' + esc(n.topic) + '</dt><dd>' + esc(n.note) + '</dd>'; }).join('') +
      items.map(function (m) { return '<dt>' + esc(m.name) + '</dt><dd>' + esc(m.description) + '</dd>'; }).join('') + '</dl>');
  }
  var tipEl = null;
  function tipOn(e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-tip]') : null;
    if (!t || !t.getAttribute('data-tip')) return;
    tipEl = $('tip'); tipEl.textContent = t.getAttribute('data-tip'); tipEl.hidden = false;
    if (e.type === 'focusin') { var r = t.getBoundingClientRect(); place(r.left, r.bottom + 6); }
    else tipMove(e);
  }
  function tipMove(e) { if (tipEl && !tipEl.hidden && e.clientX !== undefined) place(e.clientX + 14, e.clientY + 14); }
  function place(x, y) { var w = tipEl.offsetWidth, h = tipEl.offsetHeight; tipEl.style.left = Math.min(x, innerWidth - w - 8) + 'px'; tipEl.style.top = (y + h > innerHeight ? y - h - 24 : y) + 'px'; }
  function tipOff(e) { if (tipEl) tipEl.hidden = true; }

  // ---------------------------------------------------------------- start
  server('dashboardBoot', [], function (b) {
    boot = b;
    frame(); readHash(); syncUi(); load();
  });
})();
