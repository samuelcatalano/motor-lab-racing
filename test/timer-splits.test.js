import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTimer } from '../src/track.js';
import { persistLap } from '../src/records.js';
import { summarizeLap } from '../src/lap-results.js';
import { splitNote } from '../src/ui/hud.js';
import { formatMilliseconds } from '../src/track-list.js';

function memory() {
  const data = new Map();
  return { data, getItem: key => (data.has(key) ? data.get(key) : null), setItem: (key, value) => data.set(key, String(value)) };
}

// Pista em linha circular de 30 unidades, portões em x = 0, 10 e 20, velocidade de 10 unidades por segundo.
function line(approximate = false) {
  const gate = x => ({ point: { x, z: 0 }, tangent: { x: 1, z: 0 } });
  return { id: 'line-test', width: 8, approximate, checkpoints: [gate(0), gate(10), gate(20)] };
}

function drive(timer, seconds, state) {
  const dt = 0.05;
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    const before = { x: state.x, z: 0 };
    state.x += 10 * dt;
    if (state.x >= 25) state.x -= 30;
    state.time += dt;
    timer.update(before, { x: state.x, z: 0 }, state.time, dt, false);
  }
}

test('a full lap records the lap time and the checkpoint splits', () => {
  const storage = memory();
  const timer = makeTimer(line(), storage, false);
  const state = { x: -5, time: 0 };
  drive(timer, 8, state);
  assert.ok(Math.abs(timer.best - 3) < 0.06, 'best lap ~3 s, got ' + timer.best);
  const splits = JSON.parse(storage.data.get('mlr.v1.splits.line-test'));
  assert.equal(splits.length, 2);
  assert.ok(Math.abs(splits[0] - 1) < 0.06 && Math.abs(splits[1] - 2) < 0.06, 'splits ~1 s and ~2 s: ' + splits);
});

test('later laps report a sector delta against the stored best', () => {
  const storage = memory();
  const timer = makeTimer(line(), storage, false);
  const state = { x: -5, time: 0 };
  drive(timer, 8, state);
  // Em 8 s já houve dois giros completos; o último setor marcado é o primeiro setor do terceiro giro (t = 7,5 s).
  assert.ok(timer.lastSplit, 'a split is reported after crossing a gate');
  assert.equal(timer.lastSplit.index, 1);
  assert.ok(Math.abs(timer.lastSplit.delta) < 0.06, 'same pace gives a delta near zero: ' + timer.lastSplit.delta);
});

test('a provisional track never records a best lap or splits', () => {
  const storage = memory();
  const timer = makeTimer(line(true), storage, false);
  const state = { x: -5, time: 0 };
  drive(timer, 8, state);
  assert.equal(timer.record, false);
  assert.equal(storage.data.has('mlr.v1.best.line-test'), false);
  assert.equal(storage.data.has('mlr.v1.splits.line-test'), false);
});

test('sector deltas use interval times and include the finish against the previous best', () => {
  const storage = memory();
  persistLap(storage, {track:'line-test', wet:false, time:6});
  storage.setItem('mlr.v1.splits.line-test', '[2,4]');
  const timer = makeTimer(line(), storage, false);
  const cross = (x, at) => timer.update({x:x-1,z:0}, {x:x+1,z:0}, at + .05, .1, false);
  cross(0, .5);
  cross(10, 3);
  assert.equal(timer.lastSplit.time, 2.5);
  assert.equal(timer.lastSplit.delta, .5);
  cross(20, 4.5);
  assert.equal(timer.lastSplit.time, 1.5);
  assert.equal(timer.lastSplit.delta, -.5);
  cross(0, 6);
  assert.equal(timer.last, 5.5);
  assert.deepEqual(timer.lastResult.sectorEnds, [2.5, 4, 5.5]);
  assert.deepEqual(timer.lastSplit, {index:3, time:1.5, delta:-.5, at:6});
  assert.deepEqual(JSON.parse(storage.getItem('mlr.v1.splits.line-test')), [2.5, 4]);
});

test('sector times displayed during the lap match the result to the millisecond', () => {
  const track = line();
  const timer = makeTimer(track, memory());
  const cross = (x, at) => timer.update({x:x-1,z:0}, {x:x+1,z:0}, at + .05, .1, false);
  cross(0, .5);
  const live = [[10, 13.8336], [20, 29.4994], [0, 42.038]].map(([x, at]) => {
    cross(x, at);
    return splitNote(timer.lastSplit, track.checkpoints.length);
  });
  const result = summarizeLap(track, 'dry', 'day', timer.lastResult, null);
  assert.deepEqual(live, result.sectors.map(({ms}, index) => `Setor ${index + 1}/3 · ${formatMilliseconds(ms)}`));
});

test('off-track and missing gates discard the lap without flashing a sector or changing the best', () => {
  const timer = makeTimer(line(), memory());
  const cross = (x, at, offTrack = false) =>
    timer.update({x:x-1,z:0}, {x:x+1,z:0}, at + .05, .1, offTrack);
  cross(0, 1);
  cross(10, 2);
  cross(20, 3, true);
  assert.equal(timer.lastSplit, null);
  assert.equal(timer.invalid, true);
  cross(0, 4);
  assert.equal(timer.discarded.reason, 'off-track');
  assert.equal(timer.lastResult, null);
  assert.equal(timer.invalid, false);
  cross(20, 6);
  cross(0, 7);
  assert.equal(timer.discarded.reason, 'missing-sector');
  assert.equal(timer.best, 0);
  assert.equal(timer.lastSplit, null);
});

test('non-monotonic stored checkpoint times are ignored for the current condition', () => {
  const storage = memory();
  persistLap(storage, {track:'line-test', wet:true, time:6});
  storage.setItem('mlr.v1.splits.line-test.wet', '[3,2]');
  const timer = makeTimer(line(), storage, true);
  timer.update({x:-1,z:0}, {x:1,z:0}, 1, .1, false);
  timer.update({x:9,z:0}, {x:11,z:0}, 3, .1, false);
  assert.equal(timer.lastSplit.delta, null);
});
