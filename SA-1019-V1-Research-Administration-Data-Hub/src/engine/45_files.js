/**
 * Which export file belongs to which dataset, and which one is newest.
 *
 * A file belongs to the dataset whose "file name contains" text it matches; when several match ("Award Projects.csv"
 * contains both "Award" and "Project"), the longest text wins. The newest file is the one with the latest date in its
 * name ("Awards_06-30-2026.csv"), so re-saving an old export never makes it current. A file with no date in its name
 * is dated by when it was last changed.
 */
Engine.files = (function () {
  var U = Engine.util;

  function textFor(id, settings) { return U.nameKey(settings['file_' + id]); }

  /** files: [{ name, updated (Date), folder (optional) }]. Files that belong to a dataset. */
  function matching(id, files, settings) {
    var text = textFor(id, settings);
    if (!text) return [];
    var folder = function (x) { return U.text(settings['folder_' + x]); };
    return files.filter(function (f) {
      var n = U.nameKey(f.name);
      if (n.indexOf(text) < 0) return false;
      return !Engine.model.DATASETS.some(function (d) {
        var t = textFor(d.id, settings);
        // A cost share file is never taken for sponsored spending, whatever else its name says ("Cost Share Expenditures.csv").
        if (id === 'costshare' && d.id === 'expenditures') return false;
        return d.id !== id && (t.length > text.length || (id === 'expenditures' && d.id === 'costshare' && t)) && n.indexOf(t) >= 0 && folder(d.id) === folder(id);
      });
    });
  }

  function stamp(f) {
    var d = U.nameDate(f.name), up = f.updated ? new Date(f.updated).getTime() : 0;
    return { day: d ? d.getTime() : up, up: up };
  }

  function newest(files) {
    var best = null, bs = null;
    files.forEach(function (f) {
      var s = stamp(f);
      if (!best || s.day > bs.day || (s.day === bs.day && s.up > bs.up)) { best = f; bs = s; }
    });
    return best;
  }

  return { matching: matching, newest: newest };
})();

/**
 * An indented hierarchy (each level one column further right, the description in the last column) turned into the
 * Org Map's four columns. Departments are the entries with nothing under them.
 */
Engine.hierarchy = (function () {
  var U = Engine.util;
  var HEAD = ['Department Code', 'Department Name', 'College Code', 'College Name'];

  /** rows: the whole tab, title rows included. Returns [header, ...rows], or null when it is not a hierarchy. */
  function toOrgMap(rows, level) {
    rows = (rows || []).filter(function (r) { return r.some(function (v) { return U.text(v) !== ''; }); }); // sheets often have blank rows below
    if (rows.length < 5) return null;
    var width = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
    var depthOf = function (r) { for (var i = 0; i < width - 1; i++) if (U.text(r[i]) !== '') return i; return -1; };
    // The entries: one code, further left than the description, and nothing between them.
    var items = [], maxDepth = 0;
    rows.forEach(function (r) {
      var d = depthOf(r), name = U.text(r[width - 1]);
      if (d < 0 || !name || r[width - 1] instanceof Date) return;
      for (var i = d + 1; i < width - 1; i++) if (U.text(r[i]) !== '') return;
      items.push({ depth: d, code: U.text(r[d]), name: name });
      maxDepth = Math.max(maxDepth, d);
    });
    if (items.length < 4 || maxDepth < 2 || items.length < rows.length * 0.5) return null;
    var top = items.findIndex(function (x) { return x.depth === 0; });
    if (top < 0) return null;
    items = items.slice(top);
    var out = [HEAD.slice()], path = [], want = Math.max(1, Number(level) || 4) - 1;
    items.forEach(function (it, k) {
      path = path.slice(0, it.depth);
      path[it.depth] = it;
      var next = items[k + 1];
      if (next && next.depth > it.depth) return; // a group
      if (it.depth === 0) return;
      var up = path.filter(function (x, i) { return x && i < it.depth; });
      var college = path[want] && want < it.depth ? path[want] : up[up.length - 1];
      out.push([it.code, it.name, college.code, college.name]);
    });
    return out.length > 1 ? out : null;
  }

  return { toOrgMap: toOrgMap, HEAD: HEAD };
})();
