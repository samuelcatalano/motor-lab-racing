import assert from 'node:assert/strict';
import test from 'node:test';
import { positionLocal, uniform, vec3 } from 'three/tsl';
import { createAtmosphereColor, createSkyMaterial, duskSchedule } from '../src/track-lighting.js';

test('sky dome material is not blended into scene fog', () => {
  const material = createSkyMaterial();
  assert.equal(material.fog, false);
  assert.equal(material.depthWrite, false);
  assert.equal(material.depthTest, false);
  material.dispose();
});

test('procedural atmosphere can build without a photographic sky', () => {
  const color = createAtmosphereColor(positionLocal, {
    photo: null,
    phase: uniform(0),
    rain: uniform(0),
    clock: uniform(0),
    sun: vec3(0, 1, 0),
  });

  assert.equal(color.isNode, true);
});

test('nightfall steps the sky and switches panels on one at a time', () => {
  const start = duskSchedule(0, 0, 1, 120);
  assert.ok(start.blend > 0 && start.blend < 1);
  assert.equal(start.lit, 1);
  const later = duskSchedule(1, 0, 1, 120);
  assert.ok(later.lit > start.lit && later.lit < 120);
  assert.equal(duskSchedule(.1, 0, 1, 120).blend, start.blend, 'blend moves in steps, not smoothly');
  assert.equal(duskSchedule(20, 0, 1, 120).done, true);
  assert.equal(duskSchedule(20, 1, 0, 120).lit, 0);
});
