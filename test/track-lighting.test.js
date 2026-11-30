import assert from 'node:assert/strict';
import test from 'node:test';
import { positionLocal, uniform, vec3 } from 'three/tsl';
import { createAtmosphereColor, createSkyMaterial } from '../src/track-lighting.js';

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
