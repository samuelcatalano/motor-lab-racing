import test from 'node:test';
import assert from 'node:assert/strict';
import {tracks, makeTrack} from '../src/track.js';
import {valeLandmarkPlacements, valeLandmarkClearings, inValeLandmarkClearing} from '../src/vale-landmarks.js';

test('Vale landmarks stay outside the track and do not appear on other circuits', () => {
  const vale = makeTrack(tracks.find(track => track.id === 'vale-do-cedro-v1'));
  const other = makeTrack(tracks.find(track => track.id !== 'vale-do-cedro-v1'));
  assert.deepEqual(valeLandmarkPlacements(other), []);
  const landmarks = valeLandmarkPlacements(vale);
  assert.ok(landmarks.length > 0);
  for (const {x, z, radius} of landmarks) {
    assert.ok(vale.nearest(x, z).distance - radius >= 20, `landmark at ${x}, ${z} is too close`);
  }
});

test('tree clearings protect sightlines and do not affect other circuits', () => {
  const vale = makeTrack(tracks[0]);
  const other = makeTrack(tracks[1]);
  const clearings = valeLandmarkClearings(vale);
  for (const mark of clearings) {
    assert.equal(inValeLandmarkClearing((mark.x + mark.approach.x) / 2, (mark.z + mark.approach.z) / 2, clearings), true);
  }
  assert.equal(inValeLandmarkClearing(0, 0, valeLandmarkClearings(other)), false);
});
