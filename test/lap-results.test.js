import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeLap } from '../src/lap-results.js';

const track = {name:'Circuito de teste', length:600};
const lap = {time:41.538, sectorEnds:[13.3336, 28.9994, 41.5381]};

test('sector durations sum to the displayed lap and reference deltas use the prior record', () => {
  const result = summarizeLap(track, 'dry', 'day', lap, 42.1);
  assert.deepEqual(result.sectors, [
    {ms:13334, total:13334},
    {ms:15665, total:28999},
    {ms:12539, total:41538},
  ]);
  assert.equal(result.sectors.reduce((sum, sector) => sum + sector.ms, 0), result.ms);
  assert.equal(result.reference, 42100);
  assert.equal(result.delta, -562);
  assert.equal(result.medal?.id, 'silver');
  assert.equal(result.newMedal, true);
});

test('a slower lap shows the medal for its own pace without another unlock', () => {
  const result = summarizeLap(track, 'dry', 'night', lap, 35.4);
  assert.equal(result.delta, 6138);
  assert.equal(result.medal?.id, 'silver');
  assert.equal(result.newMedal, false);
  assert.equal(result.hour, 'night');
});

test('first, wet and provisional results do not borrow a record or a medal from another condition', () => {
  const first = summarizeLap(track, 'wet', 'dusk', lap, null);
  assert.equal(first.reference, null);
  assert.equal(first.delta, null);
  assert.equal(first.medal?.id, 'gold');
  assert.equal(first.newMedal, true);
  const provisional = summarizeLap({...track, approximate:true}, 'dry', 'day', lap, 51);
  assert.equal(provisional.reference, null);
  assert.equal(provisional.medal, null);
  assert.equal(provisional.newMedal, false);
  assert.equal(provisional.sectors.length, 3);
});
