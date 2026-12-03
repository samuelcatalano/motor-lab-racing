import * as T from 'three/webgpu';
import {kartodromoTracks} from './kartodromo-tracks.js';
import {readStored, writeStored, splitsKey} from './storage.js';
import {loadRecords, bestOf, conditionOf} from './records.js';
import {createTrackSurfaces} from './track-surfaces.js';
import {roundedSector} from './track-list.js';

// Tempos de checkpoint gravados com a melhor volta. Valor inválido vira lista vazia.
function readSplits(storage, track, wet, best) {
  try {
    const parsed = JSON.parse(readStored(storage, splitsKey(track.id, wet)) ?? '[]');
    return Array.isArray(parsed) && parsed.length === track.checkpoints.length - 1
      && parsed.every((time, i) => Number.isFinite(time) && time > (parsed[i - 1] ?? 0) && time < best)
      ? parsed : [];
  } catch {
    return [];
  }
}

const valeDoCedro = {
  id: 'vale-do-cedro-v1',
  name: 'Vale do Cedro',
  width: 8.5,
  seed: 42361,
  gates: [0, .18, .39, .61, .82],
  curbs: [[.12, .20], [.28, .33], [.45, .53], [.65, .72], [.81, .88]],
  paddock: {x: 13, z: -72},
  // X and Z in metres, ordered in the direction of travel.
  points: [[0, -56], [47, -56], [79, -47], [96, -22], [88, 2],
    [65, 9], [47, 2], [29, 12], [28, 37], [8, 55], [-25, 53],
    [-43, 35], [-40, 15], [-55, 7], [-78, 21], [-98, 12], [-108, -17],
    [-96, -44], [-65, -56], [-32, -56]],
};

export const tracks = [valeDoCedro, ...kartodromoTracks];

// Curvas reais a partir da amostra: curvatura com sinal medida numa janela de ~6 m.
// side = lado interno (+1 é o offset positivo de track.at); tight = curva fechada (caixa de brita).
export function findCorners(samples, length, {radius = 36, tightRadius = 15, minLength = 5} = {}) {
  const n = samples.length, step = length / n, span = Math.max(2, Math.round(3 / step));
  const heading = samples.map((_, i) => {
    const a = samples[(i - 1 + n) % n], b = samples[(i + 1) % n];
    return Math.atan2(b.z - a.z, b.x - a.x);
  });
  const curvature = heading.map((_, i) => {
    const d = heading[(i + span) % n] - heading[(i - span + n) % n];
    return Math.atan2(Math.sin(d), Math.cos(d)) / (2 * span * step);
  });
  const limit = 1 / radius;
  // Começa num trecho reto para não partir uma curva na volta do índice zero.
  let start = curvature.findIndex(k => Math.abs(k) < limit);
  if (start < 0) return [];
  const corners = [];
  let run = null;
  for (let j = 1; j <= n; j++) {
    const i = (start + j) % n, k = curvature[i], side = Math.sign(k);
    if (Math.abs(k) >= limit && (!run || run.side === side)) {
      run ??= {first: start + j, side, peak: 0};
      run.last = start + j;
      run.peak = Math.max(run.peak, Math.abs(k));
      continue;
    }
    if (run && (run.last - run.first) * step >= minLength) corners.push(run);
    run = Math.abs(k) >= limit ? {first: start + j, last: start + j, side, peak: Math.abs(k)} : null;
  }
  // Junta trechos do mesmo lado separados por menos de 4 m (curva de raio variável).
  for (let i = corners.length - 1; i > 0; i--) {
    const a = corners[i - 1], b = corners[i];
    if (a.side !== b.side || (b.first - a.last) * step > 4) continue;
    a.last = b.last;
    a.peak = Math.max(a.peak, b.peak);
    corners.splice(i, 1);
  }
  return corners.map(({first, last, side, peak}) => ({
    from: first / n, to: (last + 1) / n, side, tight: peak >= 1 / tightRadius,
  }));
}

export function makeTrack(definition) {
  let points = definition.points;
  let coordinateScale = 1;
  let curve = new T.CatmullRomCurve3(
    points.map(([x, z]) => new T.Vector3(x, 0, z)), true
  );
  curve.arcLengthDivisions = 4000;
  if (definition.referenceLength) {
    coordinateScale = definition.referenceLength / curve.getLength();
    points = points.map(([x, z]) => [x * coordinateScale, z * coordinateScale]);
    curve = new T.CatmullRomCurve3(
      points.map(([x, z]) => new T.Vector3(x, 0, z)), true
    );
    curve.arcLengthDivisions = 4000;
  }
  const length = curve.getLength();
  const count = Math.ceil(length / .8);
  const samples = Array.from({length: count}, (_, i) => curve.getPointAt(i / count));
  const at = (progress, offset = 0) => {
    const u = ((progress % 1) + 1) % 1;
    const point = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u);
    point.x -= tangent.z * offset;
    point.z += tangent.x * offset;
    return { point, tangent };
  };
  function nearest(x, z) {
    let index = 0, distance = Infinity;
    for (let i = 0; i < count; i++) {
      const p = samples[i];
      const squared = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (squared < distance) {
        index = i;
        distance = squared;
      }
    }
    const progress = index / count;
    const before = samples[(index - 1 + count) % count], after = samples[(index + 1) % count];
    const tangentX = after.x - before.x, tangentZ = after.z - before.z;
    const tangentLength = Math.hypot(tangentX, tangentZ) || 1;
    const dx = x - samples[index].x, dz = z - samples[index].z;
    // Match at(): the signed normal points along (-tangentZ, tangentX).
    const offset = (-tangentZ * dx + tangentX * dz) / tangentLength;
    return { distance: Math.sqrt(distance), progress, offset };
  }
  const paddock = definition.paddock && {
    x: definition.paddock.x * coordinateScale,
    z: definition.paddock.z * coordinateScale,
  };
  const corners = findCorners(samples, length);
  const track = {...definition, points, paddock, count, length, at, nearest, samples, corners,
    checkpoints: definition.gates.map(progress => at(progress))};
  track.surfaces = createTrackSurfaces(track);
  return track;
}

export function makeTrackMap(track) {
  const xs = track.samples.map(point => point.x);
  const zs = track.samples.map(point => point.z);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const scale = Math.min(224 / (maxX - minX), 117 / (maxZ - minZ));
  const project = ({x, z}) => ({
    x: 128 + (x - (minX + maxX) / 2) * scale,
    y: 75.5 + (z - (minZ + maxZ) / 2) * scale,
  });
  const coordinates = track.samples.map(point => {
    const {x, y} = project(point);
    return x.toFixed(2) + ' ' + y.toFixed(2);
  });
  return {project, path: 'M' + coordinates.join(' L') + ' Z'};
}

export function makeTimer(track, storage, wet = false) {
  // O recorde vem do armazenamento de recordes (traçado × clima). Quem grava a volta é o jogo, em persistLap.
  let best = bestOf(loadRecords(storage), track.id, conditionOf(wet))?.time ?? 0;
  let start = null, next = 0, last = 0, record = false, invalid = false;
  let lapSplits = [], lastSplit = null, bestSplits = readSplits(storage, track, wet, best);
  let lastResult = null, discarded = null;
  function reportSector(index, elapsed, at, reference) {
    const previousElapsed = lapSplits[index - 2] ?? 0;
    const time = roundedSector(elapsed, previousElapsed).ms / 1000;
    const delta = Number.isFinite(reference)
      ? (elapsed - previousElapsed) - (reference - (bestSplits[index - 2] ?? 0)) : null;
    lastSplit = {index, time, delta, at};
  }
  function cross(gate, before, after) {
    const {point, tangent} = gate;
    const a = (before.x - point.x) * tangent.x + (before.z - point.z) * tangent.z;
    const b = (after.x - point.x) * tangent.x + (after.z - point.z) * tangent.z;
    if (a >= 0 || b < 0) return null;
    const fraction = a / (a - b);
    const x = before.x + (after.x - before.x) * fraction;
    const z = before.z + (after.z - before.z) * fraction;
    return Math.abs((x - point.x) * tangent.z - (z - point.z) * tangent.x) <= track.width / 2
      ? fraction : null;
  }
  return {
    get best() { return best; }, get last() { return last; },
    get record() { return record; }, get invalid() { return invalid; },
    get lastSplit() { return lastSplit; },
    get lastResult() { return lastResult; },
    get discarded() { return discarded; },
    elapsed(time) { return start === null ? null : time - start; },
    reset() {
      start = null; next = 0; record = false; invalid = false;
      lapSplits = []; lastSplit = null; discarded = null;
    },
    update(before, after, time, dt, offTrack) {
      if (start !== null && offTrack) {
        invalid = true;
        lastSplit = null;
      }
      const finish = cross(track.checkpoints[0], before, after);
      if (finish !== null) {
        const crossingTime = time - dt * (1 - finish);
        discarded = null;
        if (start !== null && next === track.checkpoints.length && !invalid) {
          last = crossingTime - start;
          lastResult = {time:last, sectorEnds:[...lapSplits, last]};
          // Compara com o recorde anterior antes de gravar os novos parciais.
          reportSector(next, last, crossingTime, bestSplits.length ? best : null);
          record = !track.approximate && (!best || last < best);
          if (record) {
            best = last;
            bestSplits = lapSplits.slice();
            writeStored(storage, splitsKey(track.id, wet), JSON.stringify(bestSplits));
          }
        } else {
          record = false;
          lastSplit = null;
          if (start !== null) discarded = {at:crossingTime, reason:invalid ? 'off-track' : 'missing-sector'};
        }
        start = crossingTime;
        invalid = false;
        next = 1;
        lapSplits = [];
      } else if (start !== null && !invalid && next < track.checkpoints.length) {
        const fraction = cross(track.checkpoints[next], before, after);
        if (fraction !== null) {
          const at = time - dt * (1 - fraction);
          const split = at - start;
          reportSector(next, split, at, bestSplits[next - 1]);
          lapSplits[next - 1] = split;
          next++;
        }
      }
    },
  };
}
