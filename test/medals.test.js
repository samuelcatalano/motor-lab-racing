import assert from 'node:assert/strict';
import test from 'node:test';
import { medalTargets, medalFor } from '../src/medals.js';

const track = {length:600};
test('medal targets are fixed by circuit length and weather', () => {
  assert.deepEqual(medalTargets(track, 'dry').map(target => target.ms), [48000, 41538, 36000]);
  assert.deepEqual(medalTargets(track, 'wet').map(target => target.ms), [60000, 51428, 44081]);
  assert.deepEqual(medalTargets({length:1200}, 'dry').map(target => target.ms), [96000, 83076, 72000]);
  assert.equal(medalTargets({length:599.999, referenceLength:600}, 'dry')[0].ms, 48000);
});

test('the highest tier wins, including the exact displayed millisecond', () => {
  const dry = medalTargets(track, 'dry');
  assert.equal(medalFor(dry, 36)?.id, 'gold');
  assert.equal(medalFor(dry, 36.001)?.id, 'silver');
  assert.equal(medalFor(dry, 41.538)?.id, 'silver');
  assert.equal(medalFor(dry, 41.539)?.id, 'bronze');
  assert.equal(medalFor(dry, 48)?.id, 'bronze');
  assert.equal(medalFor(dry, 48.001), null);
});

test('provisional tracks, missing conditions and missing records cannot earn medals', () => {
  assert.deepEqual(medalTargets({...track, approximate:true}, 'dry'), []);
  assert.deepEqual(medalTargets(track, 'unrecorded'), []);
  assert.deepEqual(medalTargets({length:0}, 'wet'), []);
  const wet = medalTargets(track, 'wet');
  for (const time of [null, NaN, 0, -1]) assert.equal(medalFor(wet, time), null);
});
