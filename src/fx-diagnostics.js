const capacity = 600;

// Created only for the explicit Vite development flag.
export function createFxDiagnostics() {
  const intervals = new Float64Array(capacity);
  const cpu = new Float64Array(capacity);
  let count = 0, cursor = 0, previous = 0, latest = null, gpuMs = null;
  function reset() {
    count = cursor = previous = 0;
    latest = gpuMs = null;
  }
  return {
    reset,
    recordGpu(ms) { gpuMs = Number.isFinite(ms) && ms > 0 ? ms : null; },
    record(now, cpuMs, metrics) {
      const interval = now - previous;
      if (previous && interval > 0 && interval < 250) {
        intervals[cursor] = interval;
        cpu[cursor] = cpuMs;
        cursor = (cursor + 1) % capacity;
        count = Math.min(count + 1, capacity);
      }
      previous = now;
      latest = metrics;
    },
    snapshot() {
      const ordered = intervals.slice(0, count).sort();
      const quantile = value => count ? ordered[Math.ceil(count * value) - 1] : null;
      const elapsed = ordered.reduce((total, ms) => total + ms, 0);
      const cpuTimes = cpu.slice(0, count).sort();
      return {
        ...latest, frames:count,
        fps:elapsed ? 1000 * count / elapsed : null,
        p50:quantile(.5), p95:quantile(.95), p99:quantile(.99),
        cpuFrameP50:count ? cpuTimes[Math.ceil(count * .5) - 1] : null,
        gpuMs,
      };
    },
  };
}
