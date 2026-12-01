import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTimer } from '../src/track.js';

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
