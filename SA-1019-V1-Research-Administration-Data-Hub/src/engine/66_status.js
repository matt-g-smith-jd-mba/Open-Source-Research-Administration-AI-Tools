/**
 * Statuses: what each status and type means, and which of a record's statuses applies.
 *
 * Two sources, kept apart:
 *   the Statuses document   definitions, kept by hand (tabs Statuses, Types and Workflows)
 *   Status History          every status each record has had, with dates (exported, or built up by the Data Hub)
 * Status History is the only source of a record's status. The Statuses document is the only source of what counts.
 *
 * When Awards and Submissions are loaded, each row is given the name ("Rule") of the Statuses and Types rows that apply to
 * it, as in effect on its award or submission date. The formulas look the answer up there, so a person can follow it, and
 * a rule that changes from a date leaves earlier records as they were.
 */
Engine.status = (function () {
  var U = Engine.util;
  var FOREVER = 8.64e15;
  var CHOICES = {
    statuses: { 'Counts as submitted': ['Yes', 'No'], 'Award state': ['None', 'Pending', 'Open', 'Closed'], 'Outcome': ['Undecided', 'Won', 'Not won', 'Leave out'] },
    types: { 'Record': ['Submission', 'Award'], 'Counts': ['Yes', 'No', 'Separately'], 'Include dollars': ['Yes', 'No'], 'Include in days to award': ['Yes', 'No'],
      'Category': ['Original', 'Resubmission', 'Renewal', 'Supplement', 'Continuation', 'Pre-proposal', 'No-cost extension', 'Correction', 'Other'] },
    wfsteps: { 'Clock': ['Running', 'On hold', 'Stopped'], 'Ends the workflow': ['Yes', 'No'] }
  };
  /** Columns a sub-status row takes from its status row when they are left blank. */
  var INHERIT = ['Dashboard status', 'Stage', 'Counts as submitted', 'Award state', 'Outcome'];

  function cols(p) { var h = p.header; return function (n) { return h.indexOf(n); }; }
  function low(v) { return U.text(v).toLowerCase(); }
  /** Statuses and types match on their text, ignoring capitals, extra spaces and a trailing "*". */
  function nameKey(v) { return low(v).replace(/\s+/g, ' ').replace(/\s*\*+$/, ''); }
  function span(r, c) {
    var f = U.date(r[c('Effective from')]), t = U.date(r[c('Effective to')]);
    return { from: f ? f.getTime() : -FOREVER, to: t ? t.getTime() + 86399999 : FOREVER, f: f, t: t };
  }
  function overlap(a, b) { return a.from <= b.to && b.from <= a.to; }

  /**
   * Check and complete the three tabs of the Statuses document, in place.
   * docs: { statuses, types, wfsteps } as Engine.load.prepare returns them.
   * Returns [{ level, message }]: a FAIL means the document must not be used.
   */
  function complete(docs) {
    var out = [], fail = function (m) { out.push({ level: 'FAIL', message: m }); }, review = function (m) { out.push({ level: 'REVIEW', message: m }); };
    ['statuses', 'types', 'wfsteps'].forEach(function (id) {
      var p = docs[id];
      if (!p) return;
      var c = cols(p), tab = Engine.model.dataset(id).tab;
      Object.keys(CHOICES[id]).forEach(function (n) {
        var ok = CHOICES[id][n], bad = {};
        p.rows.forEach(function (r) {
          var v = low(r[c(n)]);
          if (!v) return;
          var m = ok.filter(function (x) { return x.toLowerCase() === v; })[0];
          if (m) r[c(n)] = m; else bad[U.text(r[c(n)])] = true;
        });
        if (Object.keys(bad).length) fail(tab + ': "' + n + '" must be ' + ok.join(', ') + '. Found: ' + Object.keys(bad).slice(0, 5).join(', ') + '.');
      });
      p.rows.forEach(function (r) { var s = span(r, c); if (s.from > s.to) fail(tab + ': "Effective from" is after "Effective to" for ' + U.text(r[c(id === 'types' ? 'System type' : 'System status')]) + '.'); });
    });
    // Statuses: one rule per status and sub-status at a time; sub-status rows borrow from their status.
    var S = docs.statuses, c = cols(S), main = {}, seen = {}, names = {};
    if (!S.rows.length) fail('The Statuses tab has no rows.');
    S.rows.forEach(function (r) { if (!U.text(r[c('System sub-status')])) (main[nameKey(r[c('System status')])] = main[nameKey(r[c('System status')])] || []).push(r); });
    var dup = [], blank = [];
    S.rows.forEach(function (r) {
      var st = U.text(r[c('System status')]), sub = U.text(r[c('System sub-status')]), k = nameKey(st) + '\u0001' + nameKey(sub), s = span(r, c), label = st + (sub ? ' › ' + sub : '');
      if ((seen[k] || []).some(function (x) { return overlap(x, s); })) dup.push(label);
      (seen[k] = seen[k] || []).push(s);
      if (sub) {
        var up = (main[nameKey(st)] || []).filter(function (m) { return overlap(span(m, c), s); }).sort(function (a, b) { return span(b, c).from - span(a, c).from; })[0];
        INHERIT.forEach(function (n) { if (up && !U.text(r[c(n)])) r[c(n)] = up[c(n)]; });
      }
      if (!U.text(r[c('Dashboard status')])) r[c('Dashboard status')] = st;
      if (['Counts as submitted', 'Award state', 'Outcome'].some(function (n) { return !U.text(r[c(n)]); })) blank.push(label);
      var rule = label + (s.f ? ' (from ' + U.iso(s.f) + ')' : '');
      if (names[rule]) rule += ' (row ' + (names[rule]++ + 1) + ')'; else names[rule] = 1;
      r[c('Rule')] = rule;
    });
    if (dup.length) fail('Statuses: more than one row in effect at the same time for ' + dup.slice(0, 5).join('; ') + '. End the old row with "Effective to".');
    if (blank.length) fail('Statuses: fill in "Counts as submitted", "Award state" and "Outcome" for ' + blank.slice(0, 5).join('; ') + '.');
    // Types.
    var T = docs.types, t = cols(T), tseen = {}, tdup = [], tblank = [], tn = {};
    if (!T.rows.length) fail('The Types tab has no rows.');
    T.rows.forEach(function (r) {
      var rec = U.text(r[t('Record')]), ty = U.text(r[t('System type')]), k = low(rec) + '\u0001' + nameKey(ty), s = span(r, t);
      if ((tseen[k] || []).some(function (x) { return overlap(x, s); })) tdup.push(rec + ' › ' + ty);
      (tseen[k] = tseen[k] || []).push(s);
      if (['Record', 'Category', 'Counts', 'Include dollars'].some(function (n) { return !U.text(r[t(n)]); })) tblank.push(rec + ' › ' + ty);
      var rule = rec + ' › ' + ty + (s.f ? ' (from ' + U.iso(s.f) + ')' : '');
      if (tn[rule]) rule += ' (row ' + (tn[rule]++ + 1) + ')'; else tn[rule] = 1;
      r[t('Rule')] = rule;
    });
    if (tdup.length) fail('Types: more than one row in effect at the same time for ' + tdup.slice(0, 5).join('; ') + '. End the old row with "Effective to".');
    if (tblank.length) fail('Types: fill in "Category", "Counts" and "Include dollars" for ' + tblank.slice(0, 5).join('; ') + '.');
    // Workflows: a step nobody can reach is a spelling mistake.
    if (docs.wfsteps) {
      var W = docs.wfsteps, w = cols(W), lost = {};
      W.rows.forEach(function (r) { if (!seen[nameKey(r[w('System status')]) + '\u0001' + nameKey(r[w('System sub-status')])]) lost[U.text(r[w('System status')]) + (U.text(r[w('System sub-status')]) ? ' › ' + U.text(r[w('System sub-status')]) : '')] = true; });
      if (Object.keys(lost).length) review('Workflows: not on the Statuses tab: ' + Object.keys(lost).slice(0, 5).join('; ') + '.');
    }
    return out;
  }

  /**
   * The rules as lookups. statuses and types: { header, rows } (completed, or as read back from the tabs).
   * Returns { status(name, sub, date), type(record, name, date) }; each gives the rule object or null.
   */
  function rules(statuses, types) {
    var S = {}, T = {};
    if (statuses && statuses.rows) {
      var c = cols(statuses);
      statuses.rows.forEach(function (r) {
        if (!U.text(r[c('System status')])) return;
        var s = span(r, c), k = nameKey(r[c('System status')]);
        (S[k] = S[k] || []).push({ rule: U.text(r[c('Rule')]), sub: nameKey(r[c('System sub-status')]), from: s.from, to: s.to, dash: U.text(r[c('Dashboard status')]) || U.text(r[c('System status')]),
          dashSub: U.text(r[c('Dashboard sub-status')]) || U.text(r[c('System sub-status')]), counts: U.text(r[c('Counts as submitted')]), state: U.text(r[c('Award state')]), outcome: U.text(r[c('Outcome')]) });
      });
    }
    if (types && types.rows) {
      var t = cols(types);
      types.rows.forEach(function (r) {
        if (!U.text(r[t('System type')])) return;
        var s = span(r, t), k = low(r[t('Record')]) + '\u0001' + nameKey(r[t('System type')]);
        (T[k] = T[k] || []).push({ rule: U.text(r[t('Rule')]), from: s.from, to: s.to, category: U.text(r[t('Category')]), counts: U.text(r[t('Counts')]) });
      });
    }
    var on = function (list, when) { return list.filter(function (x) { return x.from <= when && when <= x.to; })[0] || null; };
    var ms = function (d) { return d instanceof Date ? d.getTime() : typeof d === 'number' ? d : (d && d.getTime ? d.getTime() : Date.now()); };
    return {
      size: Object.keys(S).length,
      status: function (name, sub, date) {
        var list = S[nameKey(name)], w = ms(date), k = nameKey(sub);
        if (!list) return null;
        return (k && on(list.filter(function (x) { return x.sub === k; }), w)) || on(list.filter(function (x) { return !x.sub; }), w);
      },
      /** Is this exact status and sub-status in the document, at any date? */
      knows: function (name, sub) { var list = S[nameKey(name)], k = nameKey(sub); return !!list && (!k || list.some(function (x) { return x.sub === k; })); },
      type: function (record, name, date) { var list = T[low(record) + '\u0001' + (nameKey(name) || '(blank)')]; return list ? on(list, ms(date)) : null; }
    };
  }

  /** Sort Status History by record and time, drop repeats, and number the statuses of each record in order. */
  function tidyHistory(p) {
    var c = cols(p), id = c('Proposal ID'), dt = c('Status Date'), sq = c('Sequence'), st = c('Status'), rows = [], noDate = 0;
    p.rows.forEach(function (r, i) {
      if (!U.text(r[id]) || !U.text(r[st])) return;
      if (!r[dt]) { noDate++; return; }
      rows.push({ r: r, i: i, id: U.text(r[id]), t: r[dt].getTime(), s: typeof r[sq] === 'number' ? r[sq] : null });
    });
    // A report listing the newest status first, with no sequence, has same-day statuses in reverse order.
    var up = 0, down = 0;
    for (var i = 1; i < rows.length; i++) if (rows[i].id === rows[i - 1].id) { if (rows[i].t > rows[i - 1].t) up++; else if (rows[i].t < rows[i - 1].t) down++; }
    var dir = down > up ? -1 : 1, seen = {}, n = {}, out = [];
    rows.sort(function (a, b) {
      return a.id < b.id ? -1 : a.id > b.id ? 1 : (a.t - b.t) || (a.s !== null && b.s !== null ? a.s - b.s : 0) || dir * (a.i - b.i);
    });
    rows.forEach(function (x) {
      var k = [x.id, U.text(x.r[c('Action Number')]), low(x.r[st]), low(x.r[c('Sub-status')]), x.t].join('\u0001');
      if (seen[k]) return;
      seen[k] = true;
      n[x.id] = (n[x.id] || 0) + 1;
      x.r[sq] = n[x.id];
      out.push(x.r);
    });
    if (noDate) p.problems.push({ level: 'REVIEW', message: noDate + ' status(es) have no date and were left out.' });
    p.rows = out;
    p.stats.kept = out.length;
    return p;
  }

  /**
   * Status History built up by the Data Hub, for systems that can only say what the status is now.
   * existing: the tab as it is; report: [{ id, status, sub, date, type }]; day: today or the as-of date.
   * A status is added when it differs from the record's last one.
   */
  function observe(existing, report, day, fields) {
    var header = fields.map(function (f) { return f.name; }), p = { header: header, rows: [], stats: { read: report.length, kept: 0 }, problems: [], used: {} };
    var c = cols(p), last = {}, count = {}, added = 0;
    (existing && existing.rows || []).forEach(function (r) {
      var o = header.map(function (h) { var i = existing.header.indexOf(h); return i < 0 ? '' : r[i]; });
      var id = U.text(o[c('Proposal ID')]);
      if (!id) return;
      o[c('Status Date')] = U.dateTime(o[c('Status Date')]) || '';
      last[id] = o; count[id] = (count[id] || 0) + 1;
      p.rows.push(o);
    });
    report.forEach(function (x) {
      var id = U.text(x.id), prev = last[id];
      if (!id || !U.text(x.status)) return;
      if (prev && nameKey(prev[c('Status')]) === nameKey(x.status) && nameKey(prev[c('Sub-status')]) === nameKey(x.sub)) return;
      var d = x.date || null, o = header.map(function () { return ''; });
      if (prev && d && prev[c('Status Date')] && d < prev[c('Status Date')]) d = null; // an older date than the last status: use today
      o[c('Proposal ID')] = id; o[c('Status')] = U.text(x.status); o[c('Sub-status')] = U.text(x.sub);
      o[c('Status Date')] = d || day; o[c('Sequence')] = count[id] = (count[id] || 0) + 1;
      o[c('Source')] = prev ? (d ? 'Added by the Data Hub' : 'Added by the Data Hub, dated when seen') : (d ? 'First status seen' : 'First status seen, dated when seen');
      last[id] = o; added++;
      p.rows.push(o);
    });
    p.stats.kept = p.rows.length; p.stats.added = added;
    return tidyHistory(p);
  }

  /** Status History as { id: [entries, oldest first] }, up to the as-of date. */
  function index(p, asOf) {
    var by = {}, n = 0, end = asOf ? new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate(), 23, 59, 59).getTime() : FOREVER;
    if (p && p.rows && p.rows.length) {
      var c = cols(p), g = {};
      ['Proposal ID', 'Action Number', 'Action Type', 'Status', 'Sub-status', 'Status Date', 'Sequence', 'Source'].forEach(function (x) { g[x] = c(x); });
      p.rows.forEach(function (r) {
        var id = U.text(r[g['Proposal ID']]), d = U.dateTime(r[g['Status Date']]);
        if (!id || !d || d.getTime() > end) return;
        (by[id] = by[id] || []).push({ action: U.text(r[g['Action Number']]), type: U.text(r[g['Action Type']]).replace(/\s*\*+$/, ''), status: U.text(r[g.Status]), sub: U.text(r[g['Sub-status']]),
          t: d.getTime(), date: d, seq: Number(r[g.Sequence]) || 0, source: g.Source >= 0 ? U.text(r[g.Source]) : '' });
        n++;
      });
      Object.keys(by).forEach(function (id) { by[id].sort(function (a, b) { return (a.t - b.t) || (a.seq - b.seq); }); });
    }
    return { by: by, count: n, get: function (id) { return by[id] || by[U.baseId(id)] || []; } };
  }

  function day(d) { return d && d.getTime ? new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() : null; }

  /**
   * Give every submission its status, its rules and what decided it, in place.
   * A submission's own statuses are the ones with its action number; without one, the statuses from its date up to the
   * record's next submission. Its outcome is the last of them that says won, not won or left out.
   */
  function fillSubmissions(p, hist, R) {
    var c = cols(p), by = {}, missing = {}, noType = {}, noStatus = {};
    p.rows.forEach(function (r) { var id = U.text(r[c('Proposal ID')]); (by[id] = by[id] || []).push(r); });
    Object.keys(by).forEach(function (id) {
      var all = hist.get(id), last = all[all.length - 1], group = by[id].slice();
      var dates = group.map(function (r) { return day(r[c('Submission Date')]); }).filter(function (x) { return x !== null; }).sort(function (a, b) { return a - b; });
      // With action numbers in the history, an action's statuses stay together: they belong to the submission in whose
      // time the action began, and an original award always belongs to the first submission.
      var starts = null;
      if (all.some(function (e) { return e.action; })) {
        starts = {};
        all.forEach(function (e) {
          if (!(e.action in starts)) starts[e.action] = e.t;
          var k = e.type && (R.type('Award', e.type, e.t) || R.type('Submission', e.type, e.t));
          if (k && k.category === 'Original') starts[e.action] = dates.length ? dates[0] : e.t;
        });
      }
      group.forEach(function (r) {
        var when = day(r[c('Submission Date')]), own = [], how = '', no = c('Action Number') >= 0 ? U.text(r[c('Action Number')]) : '';
        var ty = R.type('Submission', r[c('Submission Type')], when === null ? undefined : when);
        r[c('Type Rule')] = ty ? ty.rule : '';
        if (!ty) noType[U.text(r[c('Submission Type')]) || '(blank)'] = true;
        ['Status', 'Sub-status', 'Status Date', 'Status Rule', 'Outcome Rule', 'Status Matched By'].forEach(function (n) { r[c(n)] = ''; });
        if (!last) { missing[id] = true; return; }
        r[c('Status')] = last.status; r[c('Sub-status')] = last.sub; r[c('Status Date')] = U.date(last.date);
        if (no) { own = all.filter(function (e) { return e.action === no; }); how = 'Action number'; }
        if (!own.length && when !== null) {
          var next = dates.filter(function (x) { return x > when; })[0], from = when === dates[0] ? -FOREVER : when;
          var inside = function (t) { return t >= from && (next === undefined || t < next); };
          own = all.filter(function (e) { return inside(starts ? starts[e.action] : e.t); }); how = 'Date';
        }
        if (!own.length) { own = [last]; how = 'Latest status of the record'; }
        var tail = own[own.length - 1], sr = R.status(tail.status, tail.sub, when === null ? undefined : when);
        r[c('Status Rule')] = sr ? sr.rule : '';
        r[c('Status Matched By')] = how;
        if (!sr) noStatus[tail.status] = true;
        for (var i = own.length - 1; i >= 0; i--) {
          var d = R.status(own[i].status, own[i].sub, when === null ? undefined : when);
          if (d && d.outcome && d.outcome !== 'Undecided') { r[c('Outcome Rule')] = d.rule; break; }
        }
      });
    });
    note(p, missing, noType, noStatus, 'submission');
    return p;
  }

  /** Give every award row the record's current status and its rules, in place. */
  function fillAwards(p, hist, R, today) {
    var c = cols(p), missing = {}, noType = {}, noStatus = {};
    p.rows.forEach(function (r) {
      var id = U.text(r[c('Proposal ID')]), all = hist.get(id), last = all[all.length - 1], ty = R.type('Award', r[c('Award Type')], day(r[c('Award Date')]) || undefined);
      r[c('Type Rule')] = ty ? ty.rule : '';
      if (!ty) noType[U.text(r[c('Award Type')]) || '(blank)'] = true;
      ['Status', 'Sub-status', 'Status Date', 'Status Rule'].forEach(function (n) { r[c(n)] = ''; });
      if (!last) { missing[id] = true; return; }
      var sr = R.status(last.status, last.sub, today);
      r[c('Status')] = last.status; r[c('Sub-status')] = last.sub; r[c('Status Date')] = U.date(last.date); r[c('Status Rule')] = sr ? sr.rule : '';
      if (!sr) noStatus[last.status] = true;
    });
    note(p, missing, noType, noStatus, 'award');
    return p;
  }

  function note(p, missing, noType, noStatus, what) {
    var say = function (o, text) { var k = Object.keys(o); if (k.length) p.problems.push({ level: 'REVIEW', message: text(k.length, k.slice(0, 5).join('; ') + (k.length > 5 ? ' and ' + (k.length - 5) + ' more' : '')) }); };
    say(missing, function (n, l) { return n + ' record(s) are not in Status History' + (what === 'submission' ? ', so they are not counted' : '') + ': ' + l + '.'; });
    say(noType, function (n, l) { return n + ' ' + what + ' type(s) are not on the Types tab, so they are not counted: ' + l + '.'; });
    say(noStatus, function (n, l) { return n + ' status(es) are not on the Statuses tab' + (what === 'submission' ? ', so their submissions are not counted' : '') + ': ' + l + '.'; });
  }

  /** Statuses in Status History that the Statuses document does not define: [{ status, count }]. */
  function undefinedIn(hist, R) {
    var o = {};
    Object.keys(hist.by).forEach(function (id) {
      hist.by[id].forEach(function (e) { if (!R.knows(e.status, e.sub)) { var k = e.status + (e.sub ? ' › ' + e.sub : ''); o[k] = (o[k] || 0) + 1; } });
    });
    return Object.keys(o).sort().map(function (k) { return { status: k, count: o[k] }; });
  }

  /**
   * What changed in the Statuses document since it was last loaded, in words. before, after: { header, rows } per tab.
   * A changed answer on a row that is not a new period is marked, because it changes past numbers too.
   */
  function changes(before, after) {
    var out = [], past = [];
    ['statuses', 'types'].forEach(function (id) {
      var b = before[id], a = after[id];
      if (!b || !a || !b.rows.length) return;
      var watch = id === 'statuses' ? ['Counts as submitted', 'Award state', 'Outcome'] : ['Category', 'Counts', 'Include dollars', 'Include in days to award'];
      var read = function (p) { var c = cols(p), o = {}; p.rows.forEach(function (r) { var k = U.text(r[c('Rule')]); if (k) o[k] = watch.map(function (w) { return U.text(r[c(w)]); }); }); return o; };
      var B = read(b), A = read(a);
      Object.keys(A).forEach(function (k) {
        if (!B[k]) { out.push('added ' + k); return; }
        watch.forEach(function (w, i) { if (A[k][i] !== B[k][i]) { var m = k + ': ' + w + ' was ' + (B[k][i] || 'blank') + ', now ' + (A[k][i] || 'blank'); out.push(m); past.push(m); } });
      });
      Object.keys(B).forEach(function (k) { if (!A[k]) out.push('removed ' + k); });
    });
    return { all: out, past: past };
  }

  return { CHOICES: CHOICES, nameKey: nameKey, complete: complete, rules: rules, tidyHistory: tidyHistory, observe: observe, index: index, fillSubmissions: fillSubmissions, fillAwards: fillAwards,
    undefinedIn: undefinedIn, changes: changes };
})();
