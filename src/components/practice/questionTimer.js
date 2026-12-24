// The exam clock keeps running in the background. Question time only counts
// visits to the visible question, including time spent revisiting it.
export function questionTimer(totals, deadline, now = Date.now) {
  let start = null;
  let item = null;
  function pause() {
    if (start == null) return;
    const elapsed = Math.max(0, Math.min(deadline, now()) - start);
    if (elapsed > 0) totals[item] = (totals[item] || 0) + elapsed;
    start = null;
  }
  function visit(id) {
    pause();
    if (id == null) return;
    item = id;
    start = now();
  }
  return {visit, pause};
}
