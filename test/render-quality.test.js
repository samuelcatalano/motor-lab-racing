import assert from 'node:assert/strict';
import test from 'node:test';
import { createRenderQuality } from '../src/render-quality.js';

const run = (quality, count, interval, cpuMs) => {
  for (let i = 0; i < count; i++) quality.sample(interval, cpuMs);
};

test('migrates saved resolution choices and holds manual or Off settings under load', () => {
  const quality = createRenderQuality('balanced');
  assert.deepEqual(quality.settings, {profile:'medium', resolution:'balanced', target:60});
  assert.equal(quality.scale, .8);
  quality.select({profile:'off', resolution:'native', target:30});
  run(quality, 400, 24, 3);
  assert.equal(quality.scale, 1);
  assert.equal(quality.graphics.enabled, false);
  quality.select({profile:'invalid', resolution:'invalid', target:999});
  assert.deepEqual(quality.settings, {profile:'auto', resolution:'auto', target:60});
});

test('Auto warms up and changes one rung after sustained misses, then recovers gradually', () => {
  const quality = createRenderQuality();
  const start = quality.scale;
  run(quality, 80, 25, 4);
  assert.equal(quality.scale, start);
  run(quality, 90, 25, 4);
  assert.ok(quality.scale < start);
  const reduced = quality.scale;
  run(quality, 180, 12, 4);
  assert.equal(quality.scale, reduced);
  run(quality, 900, 12, 4);
  assert.ok(quality.scale > reduced);
});

test('Auto ignores paused, stalled and CPU-bound samples and honors a manual resolution', () => {
  const quality = createRenderQuality();
  const start = quality.scale;
  for (let i = 0; i < 10; i++) {
    run(quality, 45, 30, 2);
    quality.resetSamples();
    quality.sample(350, 2);
  }
  run(quality, 500, 25, 22);
  assert.equal(quality.scale, start);
  quality.select({profile:'auto', resolution:'quality', target:120});
  run(quality, 500, 17, 2);
  assert.equal(quality.scale, .75);
});
