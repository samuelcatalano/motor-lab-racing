const presets = Object.freeze({
  off: [1, 'ultra'],
  low: [.67, 'low'],
  medium: [.75, 'medium'],
  high: [.85, 'high'],
  ultra: [1, 'ultra'],
});
const scales = Object.freeze({native:1, 'ultra-quality':.85, quality:.75, balanced:.8, performance:.65});
const autoLevels = [.67, .75, .85, 1];
const tiers = ['low', 'medium', 'high', 'high'];
const targets = [30, 60, 120];
const legacy = {
  auto:{profile:'auto'},
  high:{profile:'high', resolution:'native'},
  balanced:{profile:'medium', resolution:'balanced'},
  performance:{profile:'low', resolution:'performance'},
};

export function graphicsPreferences(input) {
  if (typeof input === 'string') input = Object.hasOwn(legacy, input) ? legacy[input] : null;
  const {profile, resolution, target} = input ?? {};
  return {
    profile: Object.hasOwn(presets, profile) ? profile : 'auto',
    resolution: Object.hasOwn(scales, resolution) ? resolution : 'auto',
    target: targets.includes(target) ? target : 60,
  };
}

export function createRenderQuality(initialSettings) {
  let settings, level, graphics, elapsed, healthy, cooldown, warmup, frames, misses, cpuBusy;
  function resetWindow() {
    elapsed = frames = misses = cpuBusy = 0;
  }
  function resetSamples() {
    resetWindow();
    healthy = 0;
    warmup = 2000;
  }
  function updateGraphics() {
    const {profile, resolution} = settings;
    const [defaultScale, tier] = presets[profile] ?? [autoLevels[level], tiers[level]];
    graphics = {enabled:profile !== 'off', tier, scale:scales[resolution] ?? defaultScale, singleSample:profile === 'low'};
  }
  function select(next) {
    settings = graphicsPreferences(next);
    level = 2;
    cooldown = 0;
    resetSamples();
    updateGraphics();
  }
  select(initialSettings);
  return {
    select, resetSamples,
    get settings() { return settings; },
    get graphics() { return graphics; },
    get scale() { return graphics.scale; },
    get adapting() { return settings.profile === 'auto' && settings.resolution === 'auto'; },
    sample(ms, cpuMs) {
      if (settings.profile !== 'auto' || settings.resolution !== 'auto' || ms <= 0) return false;
      if (!Number.isFinite(ms) || ms >= 250) { resetSamples(); return false; }
      if (warmup > 0) {
        warmup -= ms;
        return false;
      }
      const budget = 1000 / settings.target;
      cooldown = Math.max(0, cooldown - ms);
      elapsed += ms;
      frames++;
      if (ms > budget * 1.13) {
        misses++;
        // CPU frame work can explain a miss even when GPU timing is unavailable.
        if (cpuMs >= budget * .88) cpuBusy++;
      }
      if (elapsed < 1600) return false;
      const missedFraction = misses / frames;
      const cpuBound = cpuBusy > misses / 2;
      resetWindow();
      if (cooldown > 0) return false;
      if (missedFraction >= .20 && !cpuBound && level > 0) {
        level--;
      } else if (missedFraction > .03 || level === autoLevels.length - 1 || ++healthy < 4) {
        if (missedFraction > .03) healthy = 0;
        return false;
      } else {
        level++;
      }
      healthy = 0;
      cooldown = 5500;
      updateGraphics();
      return true;
    },
  };
}
