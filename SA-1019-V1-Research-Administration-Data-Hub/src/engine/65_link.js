/**
 * Linking the financial system to the proposal system when neither export carries the other's number.
 *
 * The ID List says which proposal each award number belongs to. When the two systems use the same number for newer
 * awards (Settings › "Award numbers can equal proposal IDs"), a number that is not on the list is looked for in Awards.
 * The list always comes first. An award number that leads to no award stays unlinked, so Checks and Data Quality show it.
 */
Engine.link = (function () {
  var U = Engine.util;

  /** Read a prepared or loaded ID List: { byAward: { award: proposal }, own: { 'proposal IDs with "-" or "."': true } }. */
  function index(header, rows) {
    var out = { byAward: {}, own: {} };
    var p = (header || []).indexOf('Proposal ID'), a = (header || []).indexOf('Award ID');
    if (p < 0 || a < 0) return out;
    (rows || []).forEach(function (r) {
      var pid = U.text(r[p]), aid = U.text(r[a]);
      if (!pid) return;
      if (U.baseId(pid) !== pid) out.own[pid] = true;
      if (aid && !(aid in out.byAward)) out.byAward[aid] = pid;
    });
    return out;
  }

  /** A finder: award number → proposal ID in Awards, or ''. */
  function finder(awards, ids, settings) {
    var known = {}, base = {}, byAward = {};
    var p = awards.header.indexOf('Proposal ID'), a = awards.header.indexOf('Award ID');
    awards.rows.forEach(function (r) {
      var pid = U.text(r[p]);
      if (!pid) return;
      known[pid] = true;
      if (!ids.own[pid]) base[U.baseId(pid)] = true;
      var aid = a >= 0 ? U.text(r[a]) : '';
      if (aid && !(aid in byAward)) byAward[aid] = pid;
    });
    var ok = function (id) { return known[id] ? id : settings.joinOnBase && base[id] ? id : ''; };
    return function (award) {
      var x = U.text(award), b = settings.joinOnBase ? U.baseId(x) : x;
      if (!x) return '';
      var listed = ids.byAward[x] || ids.byAward[b];
      if (listed) return ok(listed);
      if (byAward[x] || byAward[b]) return byAward[x] || byAward[b];
      return settings.sameIds ? ok(x) || ok(b) : '';
    };
  }

  /**
   * A Projects dataset worked out from the others, in the same shape as Engine.load.prepare returns: one row per project,
   * its award, the proposal the award belongs to, and that proposal's current status as the project status.
   */
  function projects(expenditures, awards, ids, config, settings, R) {
    var fields = config.datasets.projects.fields, header = fields.map(function (f) { return f.name; });
    var ec = function (n) { return expenditures.header.indexOf(n); }, ac = function (n) { return awards.header.indexOf(n); };
    var find = finder(awards, ids, settings), latest = {};
    Engine.summaries.awardKeys(awards.header, awards.rows, Object.assign({}, settings, { ownIds: ids.own })).forEach(function (k) { latest[k.key] = awards.rows[k.row - 2]; });
    var span = {};
    awards.rows.forEach(function (r) {
      var id = U.text(r[ac('Proposal ID')]), s = r[ac('Start Date')], e = r[ac('End Date')], x = span[id] = span[id] || {};
      if (s && (!x.s || s < x.s)) x.s = s;
      if (e && (!x.e || e > x.e)) x.e = e;
    });
    var seen = {}, rows = [], unlinked = 0;
    expenditures.rows.forEach(function (r, i) {
      var pn = U.text(r[ec('Project Number')]);
      if (!pn) return;
      var aid = U.text(r[ec('Award ID')]);
      if (seen[pn]) { if (aid && !seen[pn].aid) seen[pn].aid = aid; return; }
      // A project seen only in the Cost Share file is a cost share project.
      seen[pn] = { cs: expenditures.costShareFrom !== undefined && i >= expenditures.costShareFrom, pn: pn, aid: aid, fund: U.text(r[ec('Fund Code')]), dept: U.text(r[ec('Department')]) };
    });
    Object.keys(seen).forEach(function (pn) {
      var x = seen[pn], pid = find(x.aid), key = pid && (ids.own[pid] || !settings.joinOnBase ? pid : U.baseId(pid));
      var a = key ? latest[key] : null, g = function (n) { return a && ac(n) >= 0 ? a[ac(n)] : ''; }, sp = span[pid] || {};
      if (!pid) unlinked++;
      // The Statuses document says which statuses close an award; the project then reads "Closed" whatever the status is called.
      var state = a && R ? R.status(g('Status'), g('Sub-status'), settings.asOf || new Date()) : null, closed = state && state.state === 'Closed';
      var v = { 'Cost Share': x.cs ? 'Yes' : '', 'Project Number': pn, 'Award ID': x.aid, 'Proposal ID': pid, 'Title': g('Title'), 'Project Status': !pid ? 'Not linked' : closed ? 'Closed' : state && settings.closedProjectStatuses.indexOf(g('Status')) >= 0 ? 'Open: ' + g('Status') : g('Status') || 'No status',
        'Department': x.dept, 'Fund Code': x.fund, 'PI': g('PI'), 'Start Date': sp.s || '', 'End Date': sp.e || '' };
      rows.push(header.map(function (h, i) { return fields[i].calc ? '' : v[h] === undefined ? '' : v[h]; }));
    });
    var problems = unlinked ? [{ level: 'REVIEW', message: unlinked + ' project(s) belong to an award that is not in Awards (Data Quality lists those with spending).' }] : [];
    return { header: header, rows: rows, stats: { read: rows.length, kept: rows.length, unlinked: unlinked }, problems: problems, used: {} };
  }

  /** A Projects export without proposal IDs: fill the blank ones from the ID List. */
  function fillProjects(prepared, awards, ids, settings) {
    var p = prepared.header.indexOf('Proposal ID'), a = prepared.header.indexOf('Award ID');
    if (p < 0 || a < 0) return prepared;
    var find = finder(awards, ids, settings);
    prepared.rows.forEach(function (r) { if (!U.text(r[p])) r[p] = find(r[a]); });
    return prepared;
  }

  /**
   * Today's status of every record, from the status columns of Awards and Submissions. Used only until there is a Status
   * History export. Awards wins when both have the record. Returns [{ id, status, sub, date }].
   */
  function statusReport(awards, submissions) {
    var by = {}, order = [];
    [[submissions, 'Submission Date'], [awards, 'Award Date']].forEach(function (x) {
      var t = x[0];
      if (!t || !t.header) return;
      var c = function (n) { return t.header.indexOf(n); };
      if (c('Status') < 0) return;
      var latest = {};
      t.rows.forEach(function (r) {
        var id = U.text(r[c('Proposal ID')]), st = U.text(r[c('Status')]);
        if (!id || !st) return;
        var when = U.date(r[c(x[1])]), w = when ? when.getTime() : 0;
        if (latest[id] !== undefined && w < latest[id]) return;
        latest[id] = w;
        if (!by[id]) order.push(id);
        by[id] = { id: id, status: st, sub: c('Sub-status') >= 0 ? U.text(r[c('Sub-status')]) : '', date: (c('Status Date') >= 0 && U.date(r[c('Status Date')])) || '' };
      });
    });
    return order.map(function (id) { return by[id]; });
  }

  /** The spending rows Projects is worked out from: sponsored spending, then cost share. */
  function spending(expenditures, costShare) {
    if (!costShare || !costShare.rows.length) return expenditures;
    var at = expenditures.header.map(function (h) { return costShare.header.indexOf(h); });
    return { header: expenditures.header, rows: expenditures.rows.concat(costShare.rows.map(function (r) { return at.map(function (i) { return i < 0 ? '' : r[i]; }); })), costShareFrom: expenditures.rows.length };
  }

  /** The Org Map with the hand-typed additions: departments the file does not have. additions: [header, ...rows]. */
  function addDepartments(prepared, additions) {
    if (!additions || additions.length < 2) return prepared;
    var h = additions[0].map(U.key), have = {}, c = prepared.header.indexOf('Department Code');
    prepared.rows.forEach(function (r) { have[U.text(r[c])] = true; });
    additions.slice(1).forEach(function (r) {
      var row = prepared.header.map(function (n) { var i = h.indexOf(U.key(n)); return i < 0 ? '' : U.text(r[i]); });
      if (!row[c] || have[row[c]]) return;
      have[row[c]] = true;
      prepared.rows.push(row);
    });
    prepared.stats.kept = prepared.rows.length;
    return prepared;
  }

  return { index: index, finder: finder, projects: projects, fillProjects: fillProjects, statusReport: statusReport, spending: spending, addDepartments: addDepartments };
})();
