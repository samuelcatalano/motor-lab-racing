import {UnsignedByteType, WebGPURenderer} from 'three/webgpu';

function supportsWebGlHdr(gl) {
  if (!gl?.getExtension('EXT_color_buffer_float')) return false;
  const oldTexture = gl.getParameter(gl.TEXTURE_BINDING_2D);
  const oldDraw = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
  const framebuffer = gl.createFramebuffer();
  if (!framebuffer) return false;
  const textures = [];
  try {
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, framebuffer);
    // Exercise the two half-float outputs and depth used by the track's HDR path.
    for (const [attachment, format] of [
      [gl.COLOR_ATTACHMENT0, gl.RGBA16F], [gl.COLOR_ATTACHMENT1, gl.RGBA16F],
      [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24],
    ]) {
      const texture = gl.createTexture();
      if (!texture) return false;
      textures.push(texture);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, 4, 4);
      gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, attachment, gl.TEXTURE_2D, texture, 0);
    }
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    return gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  } finally {
    gl.bindTexture(gl.TEXTURE_2D, oldTexture);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, oldDraw);
    for (const texture of textures) gl.deleteTexture(texture);
    gl.deleteFramebuffer(framebuffer);
  }
}

export class GraphicsUnavailableError extends Error {
  constructor(cause) {
    super('Não foi possível iniciar WebGPU ou WebGL 2 neste navegador.', {cause});
    this.name = 'GraphicsUnavailableError';
    this.code = 'graphics-unavailable';
  }
}

export async function createAdaptiveRenderer(canvas, {
  backend, onDeviceLost,
  rendererFactory = (target, options) => new WebGPURenderer({canvas:target, ...options}),
} = {}) {
  let renderer;
  try {
    renderer = rendererFactory(canvas, {antialias:true, forceWebGL:backend === 'webgl'});
    let fallbackReason;
    if (renderer._getFallback) {
      const getFallback = renderer._getFallback;
      renderer._getFallback = error => {
        fallbackReason = error?.message || 'WebGPU indisponível';
        return getFallback(error);
      };
    }
    if (onDeviceLost) {
      const handleLoss = renderer.onDeviceLost?.bind(renderer);
      renderer.onDeviceLost = info => {
        handleLoss?.(info);
        onDeviceLost(info);
      };
    }
    await renderer.init();
    const actual = renderer.backend?.isWebGPUBackend ? 'webgpu'
      : renderer.backend?.isWebGLBackend ? 'webgl' : null;
    if (!actual) throw new Error('Backend gráfico desconhecido.');
    const gl = renderer.backend.gl;
    const hdr = actual === 'webgpu' || supportsWebGlHdr(gl);
    const maxRenderSize = gl
      ? Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))
      : renderer.backend.device?.limits.maxTextureDimension2D;
    // Three's output framebuffer defaults to half float, even without post-processing.
    if (!hdr) renderer._outputBufferType = UnsignedByteType;
    renderer.motorLabCapabilities = {backend:actual, fallback:actual === 'webgl' && backend !== 'webgl', hdr};
    if (maxRenderSize > 0) renderer.motorLabCapabilities.maxRenderSize = maxRenderSize;
    if (gl && hdr && renderer.samples > 0) {
      const colorSamples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
      const depthSamples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, gl.SAMPLES);
      let supported = 0;
      for (const count of colorSamples ?? []) {
        if (count <= renderer.samples && depthSamples?.includes(count)) supported = Math.max(supported, count);
      }
      renderer.motorLabCapabilities.hdrSamples = supported;
    }
    if (fallbackReason) renderer.motorLabCapabilities.fallbackReason = fallbackReason;
    return renderer;
  } catch (error) {
    try { await renderer?.dispose?.(); } catch { /* initialization may not have completed */ }
    throw new GraphicsUnavailableError(error);
  }
}
