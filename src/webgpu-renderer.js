import {Renderer, StandardNodeLibrary, WebGPUBackend} from 'three/webgpu';

function createRenderer(canvas, options) {
  const parameters = {canvas, ...options};
  const renderer = new Renderer(new WebGPUBackend(parameters), parameters);
  renderer.library = new StandardNodeLibrary();
  return renderer;
}

export class WebGPUUnavailableError extends Error {
  constructor(cause) {
    super('Este jogo exige suporte a WebGPU neste navegador e dispositivo.', {cause});
    this.name = 'WebGPUUnavailableError';
    this.code = 'webgpu-unavailable';
  }
}

export async function createWebGpuRenderer(canvas, {
  gpu = globalThis.navigator?.gpu,
  rendererFactory = createRenderer,
  onDeviceLost,
} = {}) {
  if (!gpu || typeof gpu.requestAdapter !== 'function') {
    throw new WebGPUUnavailableError();
  }

  let adapter;
  try {
    adapter = await gpu.requestAdapter();
  } catch (error) {
    throw new WebGPUUnavailableError(error);
  }
  if (!adapter) throw new WebGPUUnavailableError();

  let renderer;
  try {
    renderer = rendererFactory(canvas, {antialias: true});
    if (onDeviceLost) {
      const handleLoss = renderer.onDeviceLost?.bind(renderer);
      renderer.onDeviceLost = info => {
        handleLoss?.(info);
        onDeviceLost(info);
      };
    }
    await renderer.init();
    if (renderer.backend?.isWebGPUBackend !== true) {
      throw new Error('Three.js initialized a non-WebGPU backend.');
    }
    return renderer;
  } catch (error) {
    try {
      await renderer?.dispose?.();
    } catch {
      // O Three.js pode rejeitar o descarte com a mesma promise de inicialização.
    }
    throw new WebGPUUnavailableError(error);
  }
}
