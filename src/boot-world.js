import * as T from 'three/webgpu';
import { loadGarageKartBody, loadKartBody } from './kart-view.js';
import { loadTrackFinishes } from './track-finishes.js';
import { loadBarrierTyres } from './barrier-tyres.js';
import { createGaragePreview } from './garage-view.js';
import { loadWorkshopProps } from './workshop-props.js';
import { createAdaptiveRenderer } from './adaptive-renderer.js';
import { makeContactShadow } from './contact-shadow.js';

export async function createWorld(canvas, track, {
  onProgress = () => {}, garageCanvas, onGarageReady = () => {},
  initialHour = 'day', initialWet = false, initialGraphics, backend, onDeviceLost,
} = {}) {
  const manager = new T.LoadingManager();
  let loadingAssets = true;
  const assetProgress = (_url, loaded, total) => {
    if (loadingAssets) onProgress({stage:'assets', loaded, total});
  };
  manager.onStart = manager.onProgress = assetProgress;
  let disposed = false;
  let garage, disposeTrack;
  const pendingCompiles = new Set();
  function dispose() {
    if (disposed) return;
    disposed = true;
    void Promise.allSettled([...pendingCompiles, garage?.pendingCompile])
      .then(async () => {
        garage?.dispose();
        garage = undefined;
        disposeTrack?.();
        const renderer = await rendererPromise.catch(() => null);
        await renderer?.dispose();
      })
      .catch(error => console.warn('Não foi possível liberar o renderer', error));
  }
  let rejectIfLost;
  const deviceLost = new Promise((_resolve, reject) => { rejectIfLost = reject; });
  onProgress({stage:'renderer'});
  const rendererPromise = createAdaptiveRenderer(canvas, {backend, onDeviceLost: info => {
    if (disposed) return;
    rejectIfLost(new Error(info.message));
    onDeviceLost?.(info);
  }}).then(renderer => {
    onProgress({stage:'renderer-ready', ...renderer.motorLabCapabilities});
    return renderer;
  });
  const kartBodyPromise = loadKartBody(manager, onProgress).then(kartBody => {
    onProgress({stage:'models-ready'});
    return kartBody;
  });
  const sceneAssets = Promise.all([loadTrackFinishes(manager), kartBodyPromise, rendererPromise, loadBarrierTyres(manager)]);
  const garageManager = new T.LoadingManager();
  const garageBodyPromise = garageCanvas ? Promise.all([loadGarageKartBody(garageManager), loadWorkshopProps(garageManager)]) : Promise.resolve([null, null]);
  try {
    const garageReady = Promise.all([rendererPromise, garageBodyPromise]).then(([renderer, [garageBody, workshopProps]]) => {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFShadowMap;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      if (!garageCanvas || !loadingAssets) return;
      try {
        garage = createGaragePreview(renderer, garageCanvas, garageBody, makeContactShadow(), initialHour, initialWet, workshopProps, initialGraphics);
        garage.render(performance.now());
        onGarageReady(garage);
      } catch (error) {
        garage?.dispose();
        garage = undefined;
        console.warn('Não foi possível exibir a garagem', error);
      }
    });
    // Track textures and models download alongside the garage. Load the track
    // renderer after the garage has submitted its first frame.
    const trackScene = garageReady.then(() => {
      if (!disposed) return import('./world.js');
    });
    const [assets, sceneModule] = await Promise.race([Promise.all([sceneAssets, trackScene]), deviceLost]);
    loadingAssets = false;
    if (disposed) return null;
    const world = await Promise.race([deviceLost, sceneModule.createTrackScene(assets, {
      track, canvas, garage, initialHour, initialWet, initialGraphics, onProgress, dispose,
      isDisposed: () => disposed,
      registerDisposal: callback => { disposeTrack = callback; },
      compileScene: async (...args) => {
        const pending = assets[2].compileAsync(...args);
        pendingCompiles.add(pending);
        try {
          return await pending;
        } finally {
          pendingCompiles.delete(pending);
        }
      },
    })]);
    if (world) world.capabilities = assets[2].motorLabCapabilities;
    return world;
  } catch (error) {
    dispose();
    throw error;
  } finally {
    loadingAssets = false;
  }
}
