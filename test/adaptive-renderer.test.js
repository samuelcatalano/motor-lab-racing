import assert from 'node:assert/strict';
import test from 'node:test';
import {createAdaptiveRenderer} from '../src/adaptive-renderer.js';
import {UnsignedByteType} from 'three/webgpu';

const fakeRenderer = backend => ({backend, async init() {}, dispose() {}});

test('prefers WebGPU and reports the native HDR path when it initializes', async () => {
  const renderer = fakeRenderer({isWebGPUBackend:true});
  const result = await createAdaptiveRenderer({}, {rendererFactory: (_canvas, options) => {
    assert.equal(options.forceWebGL, false);
    return renderer;
  }});
  assert.equal(result, renderer);
  assert.deepEqual(result.motorLabCapabilities, {backend:'webgpu', fallback:false, hdr:true});
});

test('reports the backend that actually initialized and whether it fell back', async () => {
  const renderer = fakeRenderer({isWebGLBackend:true});
  const result = await createAdaptiveRenderer({}, {rendererFactory: () => renderer});
  assert.deepEqual(result.motorLabCapabilities, {backend:'webgl', fallback:true, hdr:false});
  assert.equal(result._outputBufferType, UnsignedByteType);
});

for (const complete of [true, false]) {
  test(`uses only a complete WebGL HDR framebuffer (complete: ${complete})`, async () => {
    const calls = [];
    const gl = {
      TEXTURE_2D:1, TEXTURE_BINDING_2D:2, DRAW_FRAMEBUFFER:3, DRAW_FRAMEBUFFER_BINDING:4,
      COLOR_ATTACHMENT0:8, COLOR_ATTACHMENT1:9, DEPTH_ATTACHMENT:10, RGBA16F:11,
      DEPTH_COMPONENT24:12, FRAMEBUFFER_COMPLETE:13, MAX_TEXTURE_SIZE:14, MAX_RENDERBUFFER_SIZE:15,
      RENDERBUFFER:16, SAMPLES:17,
      getExtension: () => ({}),
      getParameter: parameter => ({2:'old texture', 4:'old draw framebuffer', 14:8192, 15:4096})[parameter],
      createFramebuffer: () => 'probe framebuffer',
      createTexture: () => ({}),
      bindFramebuffer: (...args) => calls.push(['framebuffer', ...args]),
      bindTexture: (...args) => calls.push(['texture', ...args]),
      texStorage2D() {}, framebufferTexture2D() {}, drawBuffers() {},
      checkFramebufferStatus: () => complete ? 13 : 0,
      getInternalformatParameter: (_target, format) => format === 11 ? [8, 2] : [8, 4, 2],
      deleteTexture: texture => calls.push(['delete texture', texture]),
      deleteFramebuffer: framebuffer => calls.push(['delete framebuffer', framebuffer]),
    };
    const renderer = fakeRenderer({isWebGLBackend:true, gl});
    renderer.samples = 4;
    await createAdaptiveRenderer({}, {backend:'webgl', rendererFactory: () => renderer});
    assert.equal(renderer.motorLabCapabilities.hdr, complete);
    assert.equal(renderer.motorLabCapabilities.maxRenderSize, 4096);
    assert.equal(renderer.motorLabCapabilities.hdrSamples, complete ? 2 : undefined);
    assert.equal(renderer._outputBufferType, complete ? undefined : UnsignedByteType);
    assert.ok(calls.some(([method, , value]) => method === 'texture' && value === 'old texture'));
    assert.ok(calls.some(([method, , value]) => method === 'framebuffer' && value === 'old draw framebuffer'));
    assert.equal(calls.filter(([method]) => method === 'delete texture').length, 3);
    assert.ok(calls.some(([method]) => method === 'delete framebuffer'));
  });
}

test('forces WebGL only on request and preserves loss notification', async () => {
  let options;
  const calls = [];
  const renderer = fakeRenderer({isWebGLBackend:true});
  renderer.onDeviceLost = info => calls.push(['renderer', info]);
  await createAdaptiveRenderer({}, {backend:'webgl', rendererFactory: (_canvas, value) => { options = value; return renderer; }, onDeviceLost: info => calls.push(['game', info])});
  assert.equal(options.forceWebGL, true);
  assert.equal(renderer.motorLabCapabilities.fallback, false);
  renderer.onDeviceLost({api:'WebGL'});
  assert.deepEqual(calls, [['renderer', {api:'WebGL'}], ['game', {api:'WebGL'}]]);
});

test('reports initialization failure and disposes partial renderer', async () => {
  const error = new Error('failed');
  let disposed = false;
  const renderer = {
    async init() { throw error; },
    dispose() { disposed = true; throw new Error('device was never initialized'); },
  };
  await assert.rejects(createAdaptiveRenderer({}, {rendererFactory: () => renderer}), {code:'graphics-unavailable', cause:error});
  assert.equal(disposed, true);
});
