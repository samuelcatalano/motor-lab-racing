const fixed = {performance:.65, balanced:.8, high:1};
const levels = [.65, .8, 1];
const windowMs = 1600;
const slowFrame = 18.5;
const recoveryDelay = 8000;

export function createRenderQuality(initialProfile) {
  let profile, level, cooldown;
  let elapsed = 0, frames = 0, slow = 0, healthy = 0;
  function resetWindow() { elapsed = frames = slow = 0; }
  function resetSamples() { resetWindow(); healthy = 0; }
  function select(next) {
    profile = next === 'auto' || Object.hasOwn(fixed, next) ? next : 'high';
    level = levels.length - 1;
    cooldown = 0;
    resetSamples();
  }
  select(initialProfile);
  return {
    select, resetSamples,
    get profile() { return profile; },
    get scale() { return profile === 'auto' ? levels[level] : fixed[profile]; },
    sample(ms) {
      if (profile !== 'auto' || ms <= 0) return false;
      if (!Number.isFinite(ms) || ms >= 250) { resetSamples(); return false; }
      elapsed += ms;
      cooldown = Math.max(0, cooldown - ms);
      frames++;
      if (ms > slowFrame) slow++;
      if (elapsed < windowMs) return false;
      const missed = slow / frames;
      resetWindow();
      if (missed >= .20 && level > 0) {
        level--;
        healthy = 0;
        cooldown = recoveryDelay;
        return true;
      }
      if (missed > .02 || cooldown > 0 || level === levels.length - 1) {
        healthy = 0;
        return false;
      }
      // Let quality recover one step at a time after sustained stable playback.
      if (++healthy < 3) return false;
      level++;
      healthy = 0;
      cooldown = recoveryDelay;
      return true;
    },
  };
}
