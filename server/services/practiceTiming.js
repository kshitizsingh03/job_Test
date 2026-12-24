// Client timings are for self-review only. Reject malformed or overlapping
// samples rather than silently turning missing time into a fast answer.
export function questionTimes(questions, timeMs, seconds) {
  const samples = new Map();
  if (!timeMs || typeof timeMs !== 'object' || Array.isArray(timeMs)) return samples;
  let sum = 0;
  for (const {id} of questions) {
    const value = timeMs[id];
    if (value == null || value === 0) continue;
    if (!Number.isSafeInteger(value) || value < 0) return new Map();
    samples.set(id, value);
    sum += value;
  }
  // The client rounds the total session duration down to full seconds.
  if (!Number.isInteger(seconds) || seconds < 0 || sum >= (seconds + 1) * 1000) return new Map();
  return samples;
}
