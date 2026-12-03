import {random} from './surfaces.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const wrap = value => ((value % 1) + 1) % 1;

function inRange(progress, from, to) {
  const p = wrap(progress);
  return (p >= from && p <= to) || (p - 1 >= from && p - 1 <= to)
    || (p + 1 >= from && p + 1 <= to);
}

function pointClear(track, point, progress, extra = 0) {
  const clearance = track.width / 2 + .35 + extra;
  const localProgress = 6 / track.length;
  for (let i = 0; i < track.samples.length; i++) {
    const sampleProgress = i / track.count;
    const delta = Math.abs(sampleProgress - progress);
    if (Math.min(delta, 1 - delta) <= localProgress) continue;
    const sample = track.samples[i];
    if ((sample.x - point.x) ** 2 + (sample.z - point.z) ** 2 < clearance ** 2) return false;
  }
  return true;
}

function segmentClear(track, a, b, progress) {
  const clearance = track.width / 2 + .35;
  const clearanceSquared = clearance * clearance;
  const localProgress = 6 / track.length;
  const vx = b.x - a.x, vz = b.z - a.z;
  const segmentLengthSquared = vx * vx + vz * vz;
  for (let i = 0; i < track.samples.length; i++) {
    const sampleProgress = i / track.count;
    const delta = Math.abs(sampleProgress - progress);
    if (Math.min(delta, 1 - delta) <= localProgress) continue;
    const sample = track.samples[i];
    const t = clamp(((sample.x - a.x) * vx + (sample.z - a.z) * vz) / segmentLengthSquared, 0, 1);
    const dx = sample.x - (a.x + t * vx), dz = sample.z - (a.z + t * vz);
    if (dx * dx + dz * dz < clearanceSquared) return false;
  }
  return true;
}

function gravelWidth(zone, progress) {
  const span = zone.to - zone.from;
  const relative = (wrap(progress) - wrap(zone.from) + 1) % 1;
  const sample = clamp(relative / span, 0, 1) * (zone.widths.length - 1);
  const lower = Math.floor(sample), upper = Math.min(zone.widths.length - 1, lower + 1);
  return zone.widths[lower] + (zone.widths[upper] - zone.widths[lower]) * (sample - lower);
}

export function gravelOuterOffset(zone, progress) {
  return zone.side * (zone.innerOffset + gravelWidth(zone, progress));
}

function compareSpans(a, b) {
  return a.from - b.from || a.to - b.to;
}

function activeBarrier(spans, progress, maxSpan) {
  let best = null;
  const normalized = wrap(progress);
  for (let copy = -1; copy <= 1; copy++) {
    const p = normalized + copy;
    let low = 0, high = spans.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (spans[middle].from <= p) low = middle + 1;
      else high = middle;
    }
    for (let i = low - 1; i >= 0 && p - spans[i].from <= maxSpan; i--) {
      const barrier = spans[i];
      if (p < barrier.from || p > barrier.to) continue;
      if (!best || Math.abs(barrier.offset) < Math.abs(best.offset)) best = barrier;
    }
  }
  return best;
}

export function createTrackSurfaces(track) {
  const half = track.width / 2;
  const curbs = track.corners.map(({from, to, side}) => ({
    from, to, side, innerOffset: half - .05, outerOffset: half + .45,
  }));
  const pad = 4 / track.length;
  const gravel = track.corners.filter(corner => corner.tight).map(({from, to, side}) => {
    const zone = {
      from: from - pad,
      to: to + pad * 2.5,
      side: -side,
      innerOffset: half + .23,
      widths: [],
    };
    const span = zone.to - zone.from;
    const steps = Math.ceil(span * track.length / 1.1);
    const rng = random(track.seed + Math.round(zone.from * 1e5));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      let width = 1.2 + 4.1 * Math.sin(Math.PI * t) ** .6 + rng() * .9;
      const progress = zone.from + t * span;
      const wrapped = wrap(progress);
      while (width > .4 && !pointClear(track,
        track.at(wrapped, zone.side * (zone.innerOffset + width + .6)).point,
        wrapped)) width -= .5;
      zone.widths.push(Math.max(width, .4));
    }
    return zone;
  });

  const barriers = [];
  const railOffset = half + 6.87;
  const railCount = Math.ceil(track.length / 3);
  for (const side of [-1, 1]) {
    for (let i = 0; i < railCount; i++) {
      const from = i / railCount, to = (i + 1) / railCount;
      const a = track.at(from, railOffset * side).point;
      const b = track.at(to, railOffset * side).point;
      if (pointClear(track, a, from)) {
        const postHalfSpan = .08 / track.length;
        barriers.push({kind:'post', side, progress:from, from:from - postHalfSpan,
          to:from + postHalfSpan, offset:side * railOffset});
      }
      if (!segmentClear(track, a, b, (from + to) / 2)) continue;
      barriers.push({kind:'rail', side, from, to, offset:side * railOffset});
    }
  }

  // Tire stacks follow the exact outer edge of gravel and the existing Vale curb stacks.
  const gravelTires = [];
  for (const zone of gravel) {
    const count = Math.ceil((zone.to - zone.from) * track.length / .67);
    for (let i = 0; i < count; i++) {
      const t = (i + .5) / count;
      const progress = wrap(zone.from + t * (zone.to - zone.from));
      const offset = gravelOuterOffset(zone, progress) + zone.side * .5;
      const point = track.at(progress, offset).point;
      if (!pointClear(track, point, progress, .45)) continue;
      const halfSpan = .335 / track.length;
      gravelTires.push({kind:'tire', side:zone.side, progress, from:progress - halfSpan,
        to:progress + halfSpan, offset, point});
    }
  }
  barriers.push(...gravelTires);

  const curbTires = [];
  for (const [from, to] of track.curbs ?? []) {
    const middle = (from + to) / 2;
    const a = track.at(middle - .009).tangent;
    const b = track.at(middle + .009).tangent;
    const side = a.x * b.z - a.z * b.x > 0 ? -1 : 1;
    const span = Math.min((to - from) * .54, 26 / track.length);
    const count = Math.ceil(span * track.length / .67);
    for (let i = 0; i < count; i++) {
      const progress = middle - span / 2 + (i + .5) * span / count;
      const offset = side * (half + 6.56);
      const point = track.at(progress, offset).point;
      if (gravelTires.some(other => other.point.distanceToSquared(point) <= 2.25)) continue;
      const halfSpan = .335 / track.length;
      curbTires.push({kind:'tire', side, progress, from:progress - halfSpan,
        to:progress + halfSpan, offset, point});
    }
  }
  barriers.push(...curbTires);
  barriers.sort(compareSpans);

  const barriersBySide = new Map([[-1, []], [1, []]]);
  for (const barrier of barriers) barriersBySide.get(barrier.side).push(barrier);
  const maxBarrierSpan = 3.1 / track.length;
  return {
    curbs,
    gravel,
    barriers,
    classify(progress, lateralOffset) {
      const magnitude = Math.abs(lateralOffset);
      const side = Math.sign(lateralOffset);
      for (const curb of curbs) {
        if (side === curb.side && inRange(progress, curb.from, curb.to)
          && magnitude >= curb.innerOffset && magnitude <= curb.outerOffset) return 'kerb';
      }
      for (const zone of gravel) {
        if (side !== zone.side || !inRange(progress, zone.from, zone.to)) continue;
        const outer = Math.abs(gravelOuterOffset(zone, progress));
        if (magnitude > zone.innerOffset && magnitude <= outer) return 'gravel';
      }
      if (magnitude > half && magnitude <= half + .23) return 'gravel';
      if (magnitude > half) return 'grass';
      return 'asphalt';
    },
    barrierAt(progress, side) {
      return activeBarrier(barriersBySide.get(side) ?? [], progress, maxBarrierSpan);
    },
  };
}
