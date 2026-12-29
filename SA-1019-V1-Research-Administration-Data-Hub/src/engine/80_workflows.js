/**
 * Workflows and service levels (current aging).
 *
 * Each institution lists its workflows on the Data Dictionary's Workflows section, one row per status:
 *   Workflow | Status (exactly as exported) | Area | Hold reason | Target days for the area | Ends the workflow?
 * Statuses are grouped into areas. Each morning the current-status report is loaded; for each record the
 * Data Hub keeps the date it entered its current area, and keeps it while the record moves between statuses
 * inside that area. When a record leaves an area, its time there is saved (finished times, shown later).
 */
Engine.workflows = (function () {
  var U = Engine.util;

  var HEADERS = ['Workflow', 'Status', 'Area', 'Hold reason', 'Target days', 'Ends the workflow'];
  var TRACK_HEADERS = ['Record ID', 'Workflow', 'Status', 'Status Date', 'Area', 'Hold reason', 'Area Entered', 'Days in Status', 'Days in Area', 'Age Group', 'Target days', 'Over Target', 'First Seen', 'Last Seen'];
  var FINISHED_HEADERS = ['Record ID', 'Workflow', 'Area', 'Entered', 'Left', 'Days', 'How it left'];

  /** Read the Workflows table into { byStatus: {statusKey: [entries]}, areas: {wf|area: {target}} , workflows: [] }. */
  function parse(rows) {
    var hdr = (rows[0] || []).map(U.key);
    function ci(n, alt) { var i = hdr.indexOf(U.key(n)); return i >= 0 ? i : (alt !== undefined ? hdr.indexOf(U.key(alt)) : -1); }
    var c = { wf: ci('Workflow'), st: ci('Status', 'Status (exactly as exported)'), area: ci('Area'), hold: ci('Hold reason', 'Hold reason (optional)'),
      target: ci('Target days', 'Target days for the area (optional)'), ends: ci('Ends the workflow', 'Ends the workflow?') };
    var byStatus = {}, areas = {}, wfs = [];
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i];
      var st = U.text(r[c.st]);
      if (!st) continue;
      var e = { workflow: U.text(r[c.wf]) || 'Default', status: st, area: U.text(r[c.area]), hold: c.hold >= 0 ? U.text(r[c.hold]) : '',
        target: c.target >= 0 ? U.num(r[c.target]) : null, ends: c.ends >= 0 && /^y/i.test(U.text(r[c.ends])) };
      (byStatus[U.key(st)] = byStatus[U.key(st)] || []).push(e);
      if (wfs.indexOf(e.workflow) < 0) wfs.push(e.workflow);
      if (e.area) {
        var ak = e.workflow + '|' + e.area;
        var a = areas[ak] = areas[ak] || { workflow: e.workflow, area: e.area, target: null, order: Object.keys(areas).length };
        if (e.target !== null && e.target !== undefined) a.target = e.target;
      }
    }
    return { byStatus: byStatus, areas: areas, workflows: wfs };
  }

  /** The Workflows entry for a status (and workflow, when the report gives one). */
  function lookup(map, status, workflow) {
    var list = map.byStatus[U.key(status)];
    if (!list) return null;
    if (workflow) {
      var m = list.filter(function (e) { return U.key(e.workflow) === U.key(workflow); })[0];
      if (m) return m;
    }
    return list[0];
  }

  function days(from, to, settings) {
    return settings.businessDays ? U.businessDaysBetween(from, to, settings.holidays) : U.daysBetween(from, to);
  }

  function ageGroup(d, buckets) {
    var b = buckets.map(Number);
    var lo = 0;
    for (var i = 0; i < b.length; i++) {
      if (d <= b[i]) return lo + '–' + b[i] + ' days';
      lo = b[i] + 1;
    }
    return 'Over ' + b[b.length - 1] + ' days';
  }

  function groups(buckets) {
    var b = buckets.map(Number), out = [], lo = 0;
    b.forEach(function (x) { out.push(lo + '–' + x + ' days'); lo = x + 1; });
    out.push('Over ' + b[b.length - 1] + ' days');
    return out;
  }

  /**
   * Process today's report.
   * report: [{ id, workflow, status, date }] (one per record after de-duplication: increments of one record
   *         carry the same status, so the first row of each record is kept).
   * previous: tracking rows from yesterday (objects with TRACK_HEADERS keys), or [].
   * Returns { tracking: [...], finished: [...], unmapped: [{status, count}], ambiguous: [...] }.
   */
  function snapshot(report, previous, map, today, settings) {
    var prev = {};
    (previous || []).forEach(function (p) { prev[U.text(p['Record ID'])] = p; });
    var seen = {}, tracking = [], finished = [], unmapped = {};
    var buckets = settings.agingBuckets && settings.agingBuckets.length ? settings.agingBuckets : ['15', '30', '60'];
    report.forEach(function (r) {
      var id = U.text(r.id);
      if (!id || seen[id]) return;
      seen[id] = true;
      var e = lookup(map, r.status, r.workflow);
      var p = prev[id];
      var sdate = r.date instanceof Date ? r.date : (U.date(r.date) || today);
      if (!e) { unmapped[r.status] = (unmapped[r.status] || 0) + 1; }
      var area = e && !e.ends ? e.area : '';
      var wf = e ? e.workflow : U.text(r.workflow);
      var entered = '';
      if (area) {
        if (p && p['Area'] === area && p['Workflow'] === wf && p['Area Entered']) entered = U.date(p['Area Entered']) || sdate;
        else entered = sdate;
      }
      // Leaving an area: save the finished time.
      if (p && p['Area'] && (p['Area'] !== area || p['Workflow'] !== wf)) {
        var pe = U.date(p['Area Entered']);
        var left = sdate < (pe || sdate) ? today : sdate;
        if (pe) finished.push({ 'Record ID': id, 'Workflow': p['Workflow'], 'Area': p['Area'], 'Entered': pe, 'Left': left,
          'Days': days(pe, left, settings), 'How it left': area ? 'Moved to ' + area : (e && e.ends ? 'Finished (' + r.status + ')' : 'Moved on (' + r.status + ')') });
      }
      if (!area) return; // only records waiting in an area are tracked
      var dS = days(sdate, today, settings), dA = days(entered, today, settings);
      var a = map.areas[wf + '|' + area] || {};
      var target = a.target === undefined ? null : a.target;
      tracking.push({ 'Record ID': id, 'Workflow': wf, 'Status': r.status, 'Status Date': sdate, 'Area': area, 'Hold reason': e.hold,
        'Area Entered': entered, 'Days in Status': dS, 'Days in Area': dA, 'Age Group': ageGroup(dA, buckets),
        'Target days': target === null ? '' : target, 'Over Target': target === null ? '' : (dA > target ? 'Yes' : 'No'),
        'First Seen': p && p['First Seen'] ? U.date(p['First Seen']) || today : today, 'Last Seen': today });
    });
    // Records that dropped out of the report while in an area.
    Object.keys(prev).forEach(function (id) {
      var p = prev[id];
      if (seen[id] || !p['Area']) return;
      var pe = U.date(p['Area Entered']);
      if (pe) finished.push({ 'Record ID': id, 'Workflow': p['Workflow'], 'Area': p['Area'], 'Entered': pe, 'Left': today,
        'Days': days(pe, today, settings), 'How it left': 'No longer in the status report' });
    });
    var um = Object.keys(unmapped).sort().map(function (s) { return { status: s, count: unmapped[s] }; });
    return { tracking: tracking, finished: finished, unmapped: um };
  }

  /** Current aging per area: counts by age group, median days, over target, by hold reason. */
  function aging(tracking, map, settings) {
    var buckets = settings.agingBuckets && settings.agingBuckets.length ? settings.agingBuckets : ['15', '30', '60'];
    var gs = groups(buckets);
    var out = [];
    Object.keys(map.areas).sort(function (x, y) { return map.areas[x].order - map.areas[y].order; }).forEach(function (k) {
      var a = map.areas[k];
      var items = tracking.filter(function (t) { return t['Workflow'] === a.workflow && t['Area'] === a.area; });
      var byGroup = gs.map(function (g) { return items.filter(function (t) { return t['Age Group'] === g; }).length; });
      var holds = {};
      items.forEach(function (t) { if (t['Hold reason']) holds[t['Hold reason']] = (holds[t['Hold reason']] || 0) + 1; });
      var med = U.median(items.map(function (t) { return t['Days in Area']; }));
      var over = a.target === null ? null : items.filter(function (t) { return t['Days in Area'] > a.target; }).length;
      out.push({ workflow: a.workflow, area: a.area, target: a.target, count: items.length, groups: gs, byGroup: byGroup,
        median: med, over: over, holds: holds });
    });
    return out;
  }

  /** Rows for a fresh Workflows section, as an example the institution edits. */
  function templateRows() {
    return [HEADERS.slice(),
      ['New Award', 'Award Received', 'Award Review', '', '', 'No'],
      ['New Award', 'Agreement Review in Progress', 'Award Review', '', '', 'No'],
      ['New Award', 'Award Review Hold - Waiting on Sponsor', 'Award Review', 'Waiting on Sponsor', '', 'No'],
      ['New Award', 'Award Review Hold - Waiting on PI', 'Award Review', 'Waiting on PI / department', '', 'No'],
      ['New Award', 'Award Setup in Progress', 'Award Setup', '', '', 'No'],
      ['New Award', 'Awarded', '', '', '', 'Yes'],
      ['New Award', 'Closed', '', '', '', 'Yes'],
      ['Modification', 'Modification Received', 'Modification Review', '', '', 'No'],
      ['Modification', 'Modification Hold', 'Modification Review', 'On hold', '', 'No'],
      ['Modification', 'Modification Setup', 'Modification Setup', '', '', 'No'],
      ['Modification', 'No-Cost Extension Requested', 'No-cost extension approval', '', '', 'No'],
      ['Modification', 'Modification Complete', '', '', '', 'Yes']];
  }

  return { HEADERS: HEADERS, TRACK_HEADERS: TRACK_HEADERS, FINISHED_HEADERS: FINISHED_HEADERS, parse: parse, lookup: lookup,
    snapshot: snapshot, aging: aging, ageGroup: ageGroup, groups: groups, templateRows: templateRows };
})();
