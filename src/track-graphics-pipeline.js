import {RenderPipeline} from 'three/webgpu';
import {abs, emissive, Fn, If, max, min, mix, mrt, output, pass, smoothstep, textureSize, uniform, uv, vec2, vec4} from 'three/tsl';
import {bloom} from 'three/addons/tsl/display/BloomNode.js';

const MIN_SCALE = .5;
const MAX_DPR = 1.75;
const DEFAULT_GRAPHICS = {enabled:false, tier:'high', scale:1};
const TIERS = new Set(['low', 'medium', 'high', 'ultra']);

function normalizeGraphics(graphics = {}) {
  const scale = Number(graphics.scale);
  return {
    enabled: graphics.enabled === true,
    singleSample: graphics.singleSample === true,
    tier: TIERS.has(graphics.tier) ? graphics.tier : DEFAULT_GRAPHICS.tier,
    scale: Number.isFinite(scale) ? Math.min(1, Math.max(MIN_SCALE, scale)) : 1,
  };
}

function createSpatialAaNode(source, strength) {
  const texelSize = vec2(1).div(vec2(textureSize(source)));
  const sampleColor = (coords, x, y) => source.sample(
    coords.add(texelSize.mul(vec2(x, y))).clamp(vec2(0), vec2(1)),
  );
  const luminance = color => color.r.mul(.2126).add(color.g.mul(.7152)).add(color.b.mul(.0722));

  return Fn(() => {
    const coords = uv();
    const center = sampleColor(coords, 0, 0);
    const result = center.toVar();
    // Auto changes filter strength and target size without replacing its shader.
    If(strength.greaterThan(0), () => {
      const north = sampleColor(coords, 0, -1), east = sampleColor(coords, 1, 0);
      const south = sampleColor(coords, 0, 1), west = sampleColor(coords, -1, 0);
      const lNorth = luminance(north), lEast = luminance(east);
      const lSouth = luminance(south), lWest = luminance(west);
      const horizontalContrast = abs(lEast.sub(lWest));
      const verticalContrast = abs(lNorth.sub(lSouth));
      const highest = max(max(lNorth, lEast), max(lSouth, lWest));
      const lowest = min(min(lNorth, lEast), min(lSouth, lWest));
      const acrossEdge = horizontalContrast.greaterThan(verticalContrast)
        .select(east.rgb.add(west.rgb), north.rgb.add(south.rgb)).mul(.5);
      const blend = smoothstep(.035, .20, highest.sub(lowest)).mul(strength);
      result.assign(vec4(mix(center.rgb, acrossEdge, blend), center.a));
    });
    return result;
  })();
}

/**
 * Owns the track scene's render pass and final output pipeline.
 *
 * When FX is disabled, the HDR route matches the existing MRT + bloom pipeline.
 * Enabled spatial mode keeps a native-size presentation target and scales only
 * the scene pass; the final pipeline draw performs the spatial upscale.
 */
export function createTrackGraphicsPipeline(renderer, scene, camera, initialGraphics = DEFAULT_GRAPHICS) {
  // Keep the existing post path on every backend that reports float HDR support.
  // WebGL without EXT_color_buffer_float is routed around half-float PassNodes.
  const hdr = renderer.motorLabCapabilities?.hdr === true;
  let graphics = normalizeGraphics(initialGraphics);
  const aaStrength = settings => settings.tier === 'low' && !settings.singleSample ? 0 : .24;
  const strength = uniform(aaStrength(graphics));
  let scenePass = null;
  let bloomPass = null;
  let pipeline = null;
  let cssWidth = 1;
  let cssHeight = 1;
  let dpr = 1;
  let width = 1;
  let height = 1;
  let disposed = false;
  let path = 'direct';

  function getPath(settings) {
    if (!hdr) return 'direct';
    if (!settings.enabled) return 'baseline-hdr';
    if (settings.singleSample) return 'spatial-aa-low';
    return settings.tier === 'ultra' ? 'spatial-aa+bloom' : 'spatial-aa';
  }

  function releasePipeline() {
    pipeline?.dispose();
    pipeline = null;
    bloomPass?.dispose?.();
    bloomPass = null;
    scenePass?.dispose?.();
    scenePass = null;
  }

  function buildPipeline() {
    releasePipeline();
    path = getPath(graphics);
    if (path === 'direct') return;

    const samples = path === 'spatial-aa-low' ? 0 : renderer.motorLabCapabilities?.hdrSamples;
    scenePass = pass(scene, camera, samples === undefined ? {} : {samples});
    if (path === 'baseline-hdr' || path === 'spatial-aa+bloom') {
      scenePass.setMRT(mrt({output, emissive}));
    }
    const sceneColor = scenePass.getTextureNode('output');
    let outputNode = sceneColor;

    if (path === 'baseline-hdr' || path === 'spatial-aa+bloom') {
      bloomPass = bloom(scenePass.getTextureNode('emissive'), .14, .18, .22);
      outputNode = sceneColor.add(bloomPass);
    }

    if (path.startsWith('spatial-')) {
      const resolvedColor = createSpatialAaNode(sceneColor, strength);
      outputNode = path === 'spatial-aa+bloom' ? resolvedColor.add(bloomPass) : resolvedColor;
    }

    pipeline = new RenderPipeline(renderer, outputNode);
  }

  function resize(nextCssWidth, nextCssHeight, nextDpr) {
    if (disposed) return;
    cssWidth = Math.max(1, Number(nextCssWidth) || 1);
    cssHeight = Math.max(1, Number(nextCssHeight) || 1);
    const requestedDpr = Number(nextDpr);
    dpr = Math.min(MAX_DPR, Number.isFinite(requestedDpr) && requestedDpr > 0 ? requestedDpr : 1,
      (renderer.motorLabCapabilities?.maxRenderSize ?? Infinity) / Math.max(cssWidth, cssHeight));

    const spatial = path.startsWith('spatial-');
    const bufferScale = spatial ? 1 : graphics.scale;
    const passScale = spatial ? graphics.scale : 1;
    scenePass?.setResolutionScale(passScale);
    renderer.setDrawingBufferSize(cssWidth, cssHeight, dpr * bufferScale);

    width = Math.max(1, Math.floor(Math.floor(cssWidth * dpr * bufferScale) * passScale));
    height = Math.max(1, Math.floor(Math.floor(cssHeight * dpr * bufferScale) * passScale));
  }

  buildPipeline();

  return {
    setGraphics(nextGraphics) {
      if (disposed) return;
      const next = normalizeGraphics(nextGraphics);
      const nextPath = getPath(next);
      const shouldRebuild = nextPath !== path;
      graphics = next;
      strength.value = aaStrength(graphics);
      if (shouldRebuild) buildPipeline();
      resize(cssWidth, cssHeight, dpr);
    },
    resize,
    render() {
      if (disposed) return;
      if (pipeline) pipeline.render();
      else renderer.render(scene, camera);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      releasePipeline();
    },
    get internalWidth() { return width; },
    get internalHeight() { return height; },
    get msaaSamples() { return scenePass?.renderTarget.samples ?? 0; },
    get path() { return path === 'spatial-aa' && strength.value === 0 ? 'spatial-upscale' : path; },
  };
}
