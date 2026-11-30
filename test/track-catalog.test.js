import test from 'node:test';
import assert from 'node:assert/strict';
import {makeTrack, makeTrackMap, tracks} from '../src/track.js';
import {spawn} from '../src/drive.js';

const publishedNames = [
  'Rosberg', 'Sainz', 'Vestappen', 'Vettel', 'Yas Marina', 'Alfa Romeo',
  'Alonso', 'Aston Martin', 'Catalunha', 'Donnington Park', 'Fangio',
  'Hungaroring', 'Laguna Seca II', 'Mario Andretti', 'Norris', 'Raul Boesel',
  'Russel', 'Barrichello', 'Traçado Catalunha', 'Hamilton', 'Lamborghini',
  'Leclerc', 'Perez',
];

test('includes every Nova Odessa circuit with the published names', () => {
  assert.deepEqual(tracks.slice(1).map(track => track.name), publishedNames);
  assert.equal(tracks.length, 24);
  assert.equal(new Set(tracks.map(track => track.id)).size, tracks.length);
});

test('all circuits create a closed playable route with timing gates', () => {
  for (const definition of tracks) {
    const track = makeTrack(definition);
    assert.ok(track.length > 500, `${track.name} should be long enough to race`);
    assert.equal(track.checkpoints.length, 5, `${track.name} should have five timing gates`);
    assert.ok(track.samples.length > 500, `${track.name} should be sampled for road geometry`);
    assert.match(makeTrackMap(track).path, /^M[\d.]+ [\d.]+ L.* Z$/, track.name);
    assert.ok(track.samples.every(({x, z}) => Number.isFinite(x) && Number.isFinite(z)), track.name);
    const kart = spawn(track);
    assert.ok(track.nearest(kart.x, kart.z).distance < .5, `${track.name} should spawn on its route`);
  }
});

test('official routes keep source lengths without misplaced paddocks or raster previews', () => {
  for (const definition of tracks.slice(1)) {
    assert.equal(definition.paddock, undefined, `${definition.name} must not place the Vale paddock at its start`);
    assert.equal(definition.image, undefined, `${definition.name} must use the vector outline preview`);
    assert.ok(definition.source?.startsWith('https://'), definition.name);
    if (definition.name === 'Alfa Romeo') {
      assert.equal(definition.approximate, true);
      assert.equal(definition.referenceLength, null);
      continue;
    }
    const track = makeTrack(definition);
    assert.ok(Math.abs(track.length - definition.referenceLength) < .01, definition.name);
  }
});
