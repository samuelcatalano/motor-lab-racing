import assert from 'node:assert/strict';
import test from 'node:test';
import { createRenderQuality } from '../src/render-quality.js';

const run = (quality, frames, ms) => {
  for (let i = 0; i < frames; i++) quality.sample(ms);
};

test('preserves high quality by default and keeps manual scales fixed under pressure', () => {
  const quality = createRenderQuality('unknown');
  assert.equal(quality.profile, 'high');
  assert.equal(quality.scale, 1);
  quality.select('balanced');
  run(quality, 250, 24);
  assert.equal(quality.scale, .8);
  quality.select('performance');
  assert.equal(quality.scale, .65);
});

test('automatic quality decreases under sustained load and recovers gradually with headroom', () => {
  const quality = createRenderQuality('auto');
  assert.equal(quality.scale, 1);
  run(quality, 80, 20);
  assert.equal(quality.scale, .8);
  run(quality, 80, 20);
  assert.equal(quality.scale, .65);
  run(quality, 120, 10);
  assert.equal(quality.scale, .65);
  run(quality, 1200, 10);
  assert.equal(quality.scale, .8);
  run(quality, 1500, 10);
  assert.equal(quality.scale, 1);
});

test('a lone stalled frame and the time spent paused do not change quality', () => {
  const quality = createRenderQuality('auto');
  run(quality, 75, 20);
  quality.resetSamples();
  quality.sample(300);
  run(quality, 75, 20);
  assert.equal(quality.scale, 1);
  run(quality, 5, 20);
  assert.equal(quality.scale, .8);
});
