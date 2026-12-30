/**
 * Workflows and service levels, worked out from Status History.
 *
 * The Statuses document's Workflows tab lists each workflow's steps: the status (and sub-status), the team that has the
 * record, whether the clock is running, on hold or stopped, and the target days. Every record's statuses are walked in
 * order, so the times are the same however often the Data Hub is refreshed:
 *   Status Tracking   the records in a step now, with the days there: total, with the team, and on hold
 *   Finished Times    one row for every step that has ended, and one for every workflow that has finished
 * An "area" is the dashboard status: the steps that share one are shown together.
 */
Engine.workflows = (function () {
  var U = Engine.util;

  var HEADERS = ['Workflow', 'Step', 'System status', 'System sub-status', 'Team', 'Clock', 'Waiting on', 'Target days', 'Next steps', 'Ends the workflow', 'Effective from', 'Effective to', 'Notes'];
  var TRACK_HEADERS = ['Record ID', 'Action', 'Type', 'Workflow', 'Status', 'Sub-status', 'Status Date', 'Area', 'Team', 'Hold reason', 'Area Entered', 'Days in Status', 'Days in Area',
    'Team Days', 'Hold Days', 'Age Group', 'Target days', 'Over Target', 'Status target days', 'Over Status Target', 'Workflow Entered', 'Timed by'];
  var FINISHED_HEADERS = ['Record ID', 'Action', 'Type', 'Workflow', 'Level', 'Status', 'Sub-status', 'Team', 'Clock', 'Waiting on', 'Entered', 'Left', 'Days', 'Team Days', 'Hold Days',
    'How it left', 'Timed by', 'Fiscal Year', 'Fiscal Month'];
  var WHOLE = 'Whole workflow', STEP = 'Step';

  /** Read the Workflows tab. R: Engine.status.rules(...), which gives each status its dashboard name. */
  function parse(rows, R) {
    var hdr = (rows[0] || []).map(U.key), at = {}, byStatus = {}, areas = {}, wfs = [];
    HEADERS.forEach(function (h) { at[h] = hdr.indexOf(U.key(h)); });
    var g = function (r, n) { return at[n] < 0 ? '' : r[at[n]]; };
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i], st = U.text(g(r, 'System status'));
      if (!st) continue;
      var f = U.date(g(r, 'Effective from')), t = U.date(g(r, 'Effective to')), rule = R && R.status(st, g(r, 'System sub-status'), f || undefined);
      var e = { workflow: U.text(g(r, 'Workflow')) || 'Default', status: st, sub: U.text(g(r, 'System sub-status')), team: U.text(g(r, 'Team')), clock: U.text(g(r, 'Clock')) || 'Running',
        waiting: U.text(g(r, 'Waiting on')), target: U.num(g(r, 'Target days')), ends: /^y/i.test(U.text(g(r, 'Ends the workflow'))), area: (rule && rule.dash) || st,
        from: f ? f.getTime() : -8.64e15, to: t ? t.getTime() + 86399999 : 8.64e15, now: !t || t.getTime() >= Date.now() - 86400000 };
      var k = Engine.status.nameKey(st);
      (byStatus[k] = byStatus[k] || []).push(e);
      if (wfs.indexOf(e.workflow) < 0) wfs.push(e.workflow);
      if (e.ends || e.clock === 'Stopped' || !e.now) continue;
      var ak = e.workflow + '|' + e.area, a = areas[ak] = areas[ak] || { workflow: e.workflow, area: e.area, target: null, order: Object.keys(areas).length, main: 0 };
      // The area's own target comes from its one running row without a sub-status.
      if (!e.sub && e.clock === 'Running') { a.main++; a.target = a.main === 1 ? e.target : null; }
    }
    return { byStatus: byStatus, areas: areas, workflows: wfs };
  }

  /** The step for a status: the workflow the record is already in first, the sub-status's own row before the status's. */
  function lookup(map, status, sub, workflow, when) {
    var list = (map.byStatus[Engine.status.nameKey(status)] || []).filter(function (e) { return when === undefined || (e.from <= when && when <= e.to); });
    if (!list.length) return null;
    var k = Engine.status.nameKey(sub), nk = Engine.status.nameKey;
    var exact = k ? list.filter(function (e) { return nk(e.sub) === k; }) : [], plain = list.filter(function (e) { return !e.sub; });
    var pick = function (l) { return (workflow && l.filter(function (e) { return e.workflow === workflow; })[0]) || null; };
    return pick(exact) || pick(plain) || exact[0] || plain[0] || null;
  }

  function days(from, to, settings) {
    return settings.businessDays ? U.businessDaysBetween(from, to, settings.holidays) : U.daysBetween(from, to);
  }

  function groups(buckets) {
    var b = buckets.map(Number), out = [], lo = 0;
    b.forEach(function (x) { out.push(lo + '–' + x + ' days'); lo = x + 1; });
    out.push('Over ' + b[b.length - 1] + ' days');
    return out;
  }
  function ageGroup(d, buckets) {
    var b = buckets.map(Number), gs = groups(buckets);
    for (var i = 0; i < b.length; i++) if (d <= b[i]) return gs[i];
    return gs[b.length];
  }
  function bucketsOf(settings) { return settings.agingBuckets && settings.agingBuckets.length ? settings.agingBuckets : ['15', '30', '60']; }

  /**
   * Time every record.
   * hist: Engine.status.index(...); map: parse(...); R: the rules; today: Date;
   * dated: { id: [{ t, record: 'Award' | 'Submission', type }] }, used to name the type when the history has none.
   */
  function run(hist, map, R, today, settings, dated) {
    var tracking = [], finished = [], buckets = bucketsOf(settings), end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    var category = function (type, when) { var x = type && (R.type('Award', type, when) || R.type('Submission', type, when)); return x ? x.category : type; };
    var typeNear = function (id, from, to) {
      var list = (dated && (dated[id] || dated[U.baseId(id)])) || [], best = null;
      list.forEach(function (x) { if (x.t < from - 7 * 86400000 || x.t > to + 14 * 86400000) return; var gap = Math.abs(x.t - to); if (!best || gap < best.gap) best = { gap: gap, x: x }; });
      return best ? category(best.x.type, best.x.t) : '';
    };
    Object.keys(hist.by).forEach(function (id) {
      var byAction = {}, order = [];
      hist.by[id].forEach(function (e) { if (!byAction[e.action]) { byAction[e.action] = []; order.push(e.action); } byAction[e.action].push(e); });
      order.forEach(function (action) {
        var list = byAction[action], how = action ? 'Action number' : 'Date', named = '';
        list.forEach(function (e) { if (e.type) named = e.type; });
        var cur = null; // the workflow the record is in
        var row = function (x) {
          x['Record ID'] = id; x.Action = action; x.Workflow = cur.workflow; x['Timed by'] = how;
          x.Type = named ? category(named, cur.start) : typeNear(id, cur.start, x.Left.getTime());
          x['Fiscal Year'] = Engine.fiscal.year(x.Left, settings.fyStartMonth); x['Fiscal Month'] = Engine.fiscal.month(x.Left, settings.fyStartMonth);
          finished.push(x);
        };
        list.forEach(function (e, i) {
          var def = lookup(map, e.status, e.sub, cur && cur.workflow, e.t), at = U.date(e.date), next = list[i + 1], left = next ? U.date(next.date) : end;
          if (!def || (cur && def.workflow !== cur.workflow)) cur = null; // moved on to something that is not in this workflow
          if (!def) return;
          if (def.ends) {
            if (cur && !cur.partial && cur.timed) {
              row({ Level: WHOLE, Status: e.status, 'Sub-status': e.sub, Team: '', Clock: '', 'Waiting on': '', Entered: cur.from, Left: at, Days: days(cur.from, at, settings), 'Team Days': cur.team, 'Hold Days': cur.hold, 'How it left': 'Finished (' + e.status + ')' });
            }
            cur = null;
            return;
          }
          var first = /^First status seen/.test(e.source), guessed = /dated when seen$/.test(e.source);
          if (!cur) cur = { workflow: def.workflow, start: e.t, from: at, team: 0, hold: 0, partial: first, timed: false, area: '', areaFrom: at, areaTeam: 0, areaHold: 0, step: null };
          if (def.clock !== 'Stopped' && !cur.timed) { cur.timed = true; cur.from = at; }
          if (cur.area !== def.area) { cur.area = def.area; cur.areaFrom = at; cur.areaTeam = 0; cur.areaHold = 0; }
          var same = cur.step && cur.step.def === def, n = days(at, left, settings), run = def.clock === 'Running' ? n : 0, held = def.clock === 'On hold' ? n : 0;
          if (!same) cur.step = { def: def, from: at, days: 0, guessed: guessed && first };
          cur.step.days += n; cur.team += run; cur.hold += held; cur.areaTeam += run; cur.areaHold += held;
          if (def.clock === 'Stopped') return;
          if (next) {
            var nd = lookup(map, next.status, next.sub, cur.workflow, next.t);
            if (nd === def) return; // the same step set again: carry on counting
            if (!cur.step.guessed) row({ Level: STEP, Status: e.status, 'Sub-status': e.sub, Team: def.team, Clock: def.clock, 'Waiting on': def.waiting, Entered: cur.step.from, Left: left, Days: cur.step.days,
              'Team Days': def.clock === 'Running' ? cur.step.days : 0, 'Hold Days': def.clock === 'On hold' ? cur.step.days : 0, 'How it left': 'Moved to ' + next.status + (next.sub ? ' › ' + next.sub : '') });
            return;
          }
          var a = map.areas[cur.workflow + '|' + def.area] || {}, dA = days(cur.areaFrom, end, settings), target = a.target === undefined ? null : a.target;
          tracking.push({ 'Record ID': id, 'Action': action, 'Type': named ? category(named, cur.start) : typeNear(id, cur.start, end.getTime()), 'Workflow': cur.workflow, 'Status': e.status, 'Sub-status': e.sub, 'Status Date': at,
            'Area': def.area, 'Team': def.team, 'Hold reason': def.clock === 'On hold' ? (def.waiting ? 'Waiting on ' + def.waiting : 'On hold') : '', 'Area Entered': cur.areaFrom, 'Days in Status': cur.step.days, 'Days in Area': dA,
            'Team Days': cur.areaTeam, 'Hold Days': cur.areaHold, 'Age Group': ageGroup(dA, buckets), 'Target days': target === null ? '' : target, 'Over Target': target === null ? '' : cur.areaTeam > target ? 'Yes' : 'No',
            'Status target days': def.target === null ? '' : def.target, 'Over Status Target': def.target === null ? '' : cur.step.days > def.target ? 'Yes' : 'No', 'Workflow Entered': cur.from, 'Timed by': how });
        });
      });
    });
    return { tracking: tracking, finished: finished };
  }

  /** Current aging per area: counts by age group, median days, over target (days with the team), by hold reason. */
  function aging(tracking, map, settings) {
    var gs = groups(bucketsOf(settings)), out = [];
    Object.keys(map.areas).sort(function (x, y) { return map.areas[x].order - map.areas[y].order; }).forEach(function (k) {
      var a = map.areas[k];
      var items = tracking.filter(function (t) { return t['Workflow'] === a.workflow && t['Area'] === a.area; });
      var byGroup = gs.map(function (g) { return items.filter(function (t) { return t['Age Group'] === g; }).length; });
      var holds = {};
      items.forEach(function (t) { if (t['Hold reason']) holds[t['Hold reason']] = (holds[t['Hold reason']] || 0) + 1; });
      var over = a.target === null ? null : items.filter(function (t) { return Number(t['Team Days']) > a.target; }).length;
      var timed = items.filter(function (t) { return U.text(t['Status target days']) !== ''; });
      out.push({ workflow: a.workflow, area: a.area, target: a.target, statusTimed: timed.length,
        statusOver: timed.filter(function (t) { return U.text(t['Over Status Target']) === 'Yes'; }).length, count: items.length, groups: gs, byGroup: byGroup,
        median: U.median(items.map(function (t) { return t['Days in Area']; })), team: U.median(items.map(function (t) { return Number(t['Team Days']); })), over: over, holds: holds });
    });
    return out;
  }

  /** Award and submission dates by record, so a finished workflow can be given its type. */
  function datedTypes(awards, submissions) {
    var out = {};
    [[awards, 'Award', 'Award Date', 'Award Type'], [submissions, 'Submission', 'Submission Date', 'Submission Type']].forEach(function (x) {
      var p = x[0];
      if (!p || !p.rows) return;
      var id = p.header.indexOf('Proposal ID'), d = p.header.indexOf(x[2]), t = p.header.indexOf(x[3]);
      if (id < 0 || d < 0 || t < 0) return;
      p.rows.forEach(function (r) { var k = U.text(r[id]), w = U.date(r[d]); if (k && w && U.text(r[t])) (out[k] = out[k] || []).push({ t: w.getTime(), record: x[1], type: U.text(r[t]).replace(/\s*\*+$/, '') }); });
    });
    return out;
  }

  return { WHOLE: WHOLE, STEP: STEP, HEADERS: HEADERS, TRACK_HEADERS: TRACK_HEADERS, FINISHED_HEADERS: FINISHED_HEADERS, parse: parse, lookup: lookup,
    run: run, aging: aging, ageGroup: ageGroup, groups: groups, datedTypes: datedTypes };
})();
