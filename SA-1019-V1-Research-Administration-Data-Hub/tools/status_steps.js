/**
 * The status work of a load, in the order SheetIO.gs does it: check the Statuses document, tidy Status History, fill in
 * Awards and Submissions, and time the workflows. Used by the tools and tests that plan a workbook without Google.
 */
module.exports = function (E, prepared, settings, today) {
  const problems = E.status.complete({ statuses: prepared.statuses, types: prepared.types, wfsteps: prepared.wfsteps });
  if (problems.some(p => p.level === 'FAIL')) throw new Error(JSON.stringify(problems));
  const R = E.status.rules(prepared.statuses, prepared.types);
  if (!prepared.history) prepared.history = E.status.observe(null, E.link.statusReport(prepared.awards, prepared.submissions), today, E.model.fields('history'));
  else E.status.tidyHistory(prepared.history);
  const hist = E.status.index(prepared.history, settings.asOf);
  E.status.fillAwards(prepared.awards, hist, R, today);
  E.status.fillSubmissions(prepared.submissions, hist, R);
  const map = prepared.wfsteps ? E.workflows.parse([prepared.wfsteps.header].concat(prepared.wfsteps.rows), R) : E.workflows.parse([E.workflows.HEADERS], R);
  const times = E.workflows.run(hist, map, R, today, settings, E.workflows.datedTypes(prepared.awards, prepared.submissions));
  const grid = (H, rows) => [H].concat(rows.map(t => H.map(k => t[k])));
  return { R, hist, map, times, unmapped: E.status.undefinedIn(hist, R), problems,
    tracking: grid(E.workflows.TRACK_HEADERS, times.tracking), finished: grid(E.workflows.FINISHED_HEADERS, times.finished) };
};
