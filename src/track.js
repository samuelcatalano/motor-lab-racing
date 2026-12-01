import * as T from 'three/webgpu';
import {kartodromoTracks} from './kartodromo-tracks.js';
import {bestKey, bestLegacyKeys, readStored, writeStored, splitsKey} from './storage.js';

// Tempos de checkpoint gravados com a melhor volta. Valor inválido vira lista vazia.
function readSplits(storage, trackId, wet) {
  try {
    const parsed = JSON.parse(readStored(storage, splitsKey(trackId, wet), []) ?? '[]');
    return Array.isArray(parsed) ? parsed.map(Number) : [];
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
    return { distance: Math.sqrt(distance), progress: index / count };
  }
  const paddock = definition.paddock && {
    x: definition.paddock.x * coordinateScale,
    z: definition.paddock.z * coordinateScale,
  };
  return {...definition, points, paddock, count, length, at, nearest, samples,
    checkpoints: definition.gates.map(progress => at(progress))};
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
  const key = bestKey(track.id, wet);
  let best;
  best = Number(readStored(storage, key, bestLegacyKeys(track.id, wet)));
  if (!Number.isFinite(best) || best <= 0) best = 0;
  let start = null, next = 0, last = 0, record = false, invalid = false;
  let lapSplits = [], lastSplit = null, bestSplits = readSplits(storage, track.id, wet);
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
    elapsed(time) { return start === null ? null : time - start; },
    reset() { start = null; next = 0; record = false; invalid = false; lapSplits = []; lastSplit = null; },
    update(before, after, time, dt, offTrack) {
      if (start !== null && offTrack) invalid = true;
      const finish = cross(track.checkpoints[0], before, after);
      if (finish !== null) {
        const crossingTime = time - dt * (1 - finish);
        if (start !== null && next === track.checkpoints.length && !invalid) {
          last = crossingTime - start;
          record = !track.approximate && (!best || last < best);
          if (record) {
            best = last;
            writeStored(storage, key, String(best));
            bestSplits = lapSplits.slice();
            writeStored(storage, splitsKey(track.id, wet), JSON.stringify(bestSplits));
          }
        } else {
          record = false;
        }
        start = crossingTime;
        invalid = false;
        next = 1;
        lapSplits = [];
        lastSplit = null;
      } else if (start !== null && next < track.checkpoints.length) {
        const fraction = cross(track.checkpoints[next], before, after);
        if (fraction !== null) {
          const split = time - dt * (1 - fraction) - start;
          lapSplits[next - 1] = split;
          const reference = bestSplits[next - 1];
          lastSplit = {
            index: next,
            time: split,
            delta: Number.isFinite(reference) ? split - reference : null,
            at: time,
          };
          next++;
        }
      }
    },
  };
}
