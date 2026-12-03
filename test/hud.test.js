import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSpeedKmh, formatDelta, lapNote, splitNote, hudStatus, hudFields, writeHud, HUD_MESSAGES } from '../src/ui/hud.js';

test('speed is shown in km/h, rounded, always three digits', () => {
  assert.equal(formatSpeedKmh(0), '000');
  assert.equal(formatSpeedKmh(5), '018');
  assert.equal(formatSpeedKmh(27.8), '100');
});

test('deltas use a sign, a decimal comma and seconds', () => {
  assert.equal(formatDelta(-0.41), '−0,41 s');
  assert.equal(formatDelta(0.12), '+0,12 s');
  assert.equal(lapNote(-0.5), 'Volta · −0,50 s em relação ao melhor');
  assert.equal(lapNote(null), '');
  assert.equal(splitNote({ index: 2, time: 9.1, delta: 0.3 }, 5), 'Setor 2/5 · 00:09.100 · +0,30 s');
  assert.equal(splitNote({ index: 5, time: 9.1, delta: null }, 5), 'Setor 5/5 · 00:09.100');
});

test('status prefers invalid or discarded laps over regular timing notices', () => {
  assert.equal(hudStatus({ invalid: true, elapsed: null, record: true }), HUD_MESSAGES.invalid);
  assert.equal(hudStatus({ invalid: false, elapsed: null, record: false }), HUD_MESSAGES.start);
  assert.equal(hudStatus({ invalid: false, elapsed: 2, record: true }), HUD_MESSAGES.record);
  assert.equal(hudStatus({ elapsed:1, record:true, medal:'Prata' }), 'Medalha conquistada · Prata');
  assert.equal(hudStatus({ invalid:true, elapsed:1, medal:'Prata' }), HUD_MESSAGES.invalid);
  assert.equal(hudStatus({ invalid: false, elapsed: 5, record: true, lapNote: 'Volta · +0,10 s em relação ao melhor' }), 'Volta · +0,10 s em relação ao melhor');
  assert.equal(hudStatus({ discarded:'off-track', elapsed:1, record:false }), HUD_MESSAGES.discardedOffTrack);
  assert.equal(hudStatus({ discarded:'missing-sector', elapsed:1, record:false }), HUD_MESSAGES.discardedMissingSector);
  assert.equal(hudStatus({ invalid: false, elapsed: 5, record: false }), '');
});

test('writeHud writes each HUD field once, in the documented order', () => {
  const calls = [];
  const fields = hudFields({ lapTime: '00:01.000', last: 0, best: 0, speedMs: 10, status: '' }, value => String(value));
  writeHud((id, value) => calls.push([id, value]), fields);
  assert.deepEqual(calls.map(([id]) => id), ['current', 'last', 'best', 'speed', 'status']);
  assert.equal(calls.find(([id]) => id === 'speed')[1], '036');
});
