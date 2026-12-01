import { readStored, writeStored, soundKey, SOUND_LEGACY_KEYS } from './storage.js';
const DEFAULT_SETTINGS = Object.freeze({master:1, music:1, sfx:1, ambient:1, muted:false});
const clamp = value => Number.isFinite(Number(value)) ? Math.max(0, Math.min(1, Number(value))) : null;

export function normalizeSettings(value = {}) {
  return Object.fromEntries(Object.entries(DEFAULT_SETTINGS).map(([key, fallback]) => {
    if (key === 'muted') return [key, typeof value?.muted === 'boolean' ? value.muted : fallback];
    return [key, clamp(value?.[key]) ?? fallback];
  }));
}

function parameter(param, value, now, duration = .08) {
  param.cancelScheduledValues(now);
  param.setTargetAtTime(value, now, duration);
}

function envelope(ctx, node, bus, start, peak, attack = .008, release = .12) {
  const level = ctx.createGain();
  level.gain.setValueAtTime(0, start);
  level.gain.linearRampToValueAtTime(peak, start + attack);
  level.gain.setValueAtTime(peak, start + Math.max(attack, release * .35));
  level.gain.exponentialRampToValueAtTime(.0001, start + release);
  node.connect(level).connect(bus);
  node.start(start);
  node.stop(start + release + .02);
}

function tireVoice(ctx, noise, bus, side) {
  const tone = ctx.createOscillator();
  tone.type = 'triangle';
  const overtone = ctx.createOscillator();
  const overtoneLevel = ctx.createGain();
  overtoneLevel.gain.value = .16;
  const scrape = ctx.createBufferSource();
  scrape.buffer = noise;
  scrape.loop = true;
  const rubber = ctx.createBiquadFilter();
  rubber.type = 'bandpass';
  rubber.Q.value = .85;
  const scrapeLevel = ctx.createGain();
  scrapeLevel.gain.value = 1.35;
  const level = ctx.createGain();
  level.gain.value = 0;
  const pan = ctx.createStereoPanner();
  pan.pan.value = side * .46;
  tone.connect(level);
  overtone.connect(overtoneLevel).connect(level);
  scrape.connect(rubber).connect(scrapeLevel).connect(level);
  level.connect(pan).connect(bus);
  tone.start();
  overtone.start();
  scrape.start(0, side < 0 ? .21 : .69);
  let previous = 0;
  return (squeal, speed, steer, time) => {
    const pitch = (825 + squeal * 360 + speed * 7) * (1 + .029 * side)
      + Math.sin(time * 46 + side) * 24 + Math.sin(time * 91 - side) * 10;
    const grip = squeal * (1 - steer * side * .26);
    const volume = .135 * grip ** 1.25 * (1 + .14 * Math.sin(time * 54 + side));
    tone.frequency.setTargetAtTime(pitch, time, .015);
    overtone.frequency.setTargetAtTime(pitch * 2.06, time, .015);
    rubber.frequency.setTargetAtTime(1260 + speed * 29, time, .05);
    level.gain.setTargetAtTime(volume, time, volume > previous ? .018 : .052);
    previous = volume;
  };
}

export function makeSound(options = {}) {
  let storage = options.storage;
  if (!Object.hasOwn(options, 'storage')) {
    try { storage = globalThis.localStorage; } catch { storage = null; }
  }
  let ctx, tires, rainLevel, rainTone, masterBus, musicBus, sfxBus, ambientBus, garageBus, garageTone, garageLevel, garageRainLevel, garageFilter, reactorLevel;
  let menuEngineGain, menuEngineSource = null, menuEngineBuffer = null, menuEngineLoad = null;
  let menuEngineLoopStart = 0, menuEngineLoopEnd = 0;
  let raceAudioSource = null, raceAudioBuffer = null, raceAudioLoad = null, raceAudioGain = null;
  let raceAudioLoopStart = 0, raceAudioLoopEnd = 0;
  let settings = normalizeSettings();
  let mode = 'menu';
  let wet = false;
  let hour = 'day';
  // Alvos do áudio ambiente da garagem por hora: ruído seco/molhado, corte do filtro,
  // zumbido do reator (só à noite) e fator da chuva no telhado (noite ~25% mais presente).
  const GARAGE_MIX = Object.freeze({
    day:   {dry:.012,  wet:.006,  cutoff:260, hum:0,    rain:1},
    dusk:  {dry:.0096, wet:.0048, cutoff:220, hum:0,    rain:1},
    night: {dry:.007,  wet:.0035, cutoff:200, hum:.0012, rain:1.25}
  });
  const CONDITION_TAU = .25; // ~98% em 4τ = 1,0 s, igual para clima e hora
  try { const saved = readStored(storage, soundKey(), SOUND_LEGACY_KEYS); if (saved) settings = normalizeSettings(JSON.parse(saved)); } catch { /* Audio preferences are optional. */ }

  function ramp(param, value, now = ctx?.currentTime ?? 0, seconds = .16) {
    if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(now);
    else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
    }
    param.linearRampToValueAtTime(value, now + seconds);
  }
  function applySettings() {
    if (!ctx) return;
    const now = ctx.currentTime;
    ramp(masterBus.gain, settings.muted ? 0 : settings.master, now, .12);
    ramp(musicBus.gain, settings.music * (mode === 'menu' ? .46 : 0), now);
    ramp(sfxBus.gain, settings.sfx * .72, now);
    ramp(ambientBus.gain, settings.ambient * (mode === 'menu' ? .7 : .55), now);
    ramp(garageBus.gain, mode === 'menu' ? .72 : 0, now);
    if (mode === 'menu' && !settings.muted && settings.music > 0) {
      if (menuEngineBuffer) startMenuEngine();
      else void loadMenuEngine();
    } else stopMenuEngine();
    if (mode === 'drive' && !settings.muted && settings.sfx > 0) {
      if (raceAudioBuffer) startRaceEngine();
      else void loadRaceAudio();
    } else stopRaceAudio();
  }
  function startMenuEngine() {
    if (!ctx || !menuEngineBuffer || menuEngineSource || mode !== 'menu' || settings.muted || !settings.music) return;
    menuEngineGain.gain.setValueAtTime(0, ctx.currentTime);
    menuEngineSource = ctx.createBufferSource();
    menuEngineSource.buffer = menuEngineBuffer;
    menuEngineSource.loop = true;
    menuEngineSource.loopStart = menuEngineLoopStart;
    menuEngineSource.loopEnd = menuEngineLoopEnd;
    menuEngineSource.connect(menuEngineGain).connect(musicBus);
    menuEngineSource.start(0, menuEngineLoopStart);
    ramp(menuEngineGain.gain, .8, ctx.currentTime, .24);
  }
  function stopMenuEngine() {
    if (!menuEngineSource) return;
    const source = menuEngineSource;
    menuEngineSource = null;
    if (ctx) ramp(menuEngineGain.gain, 0, ctx.currentTime, .16);
    try { source.stop(ctx ? ctx.currentTime + .18 : undefined); } catch { /* The source may already have ended. */ }
    source.addEventListener('ended', () => source.disconnect(), {once:true});
  }
  function loadMenuEngine() {
    if (!ctx || menuEngineBuffer) return Promise.resolve();
    if (menuEngineLoad) return menuEngineLoad;
    const audioContext = ctx;
    menuEngineLoad = fetch(import.meta.env.BASE_URL + 'audio/kart-idle.mp3')
      .then(response => {
        if (!response.ok) throw new Error(`Kart idle audio request failed: ${response.status}`);
        return response.arrayBuffer();
      })
      .then(bytes => audioContext.decodeAudioData(bytes))
      .then(buffer => {
        const rate = buffer.sampleRate;
        const head = Math.round(.24 * rate);
        const fade = Math.round(.20 * rate);
        const end = buffer.length - Math.round(.08 * rate);
        const fadeStart = end - fade;
        if (fadeStart <= head + fade) throw new Error('O trecho de áudio é curto demais para formar o loop');
        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
          const samples = buffer.getChannelData(channel);
          for (let i = 0; i < fade; i++) {
            const blend = (i + 1) / fade;
            const tailWeight = Math.cos(blend * Math.PI / 2);
            const headWeight = Math.sin(blend * Math.PI / 2);
            samples[fadeStart + i] = samples[fadeStart + i] * tailWeight + samples[head + i] * headWeight;
          }
        }
        menuEngineLoopStart = (head + fade) / rate;
        menuEngineLoopEnd = end / rate;
        menuEngineBuffer = buffer;
        if (ctx === audioContext) startMenuEngine();
      })
      .catch(error => {
        menuEngineLoad = null;
        console.warn('Não foi possível carregar o áudio de marcha lenta do kart', error);
      });
    return menuEngineLoad;
  }
  function startRaceEngine() {
    if (!ctx || !raceAudioBuffer || raceAudioSource || mode !== 'drive' || settings.muted || !settings.sfx) return;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0, now);
    raceAudioGain = gain;
    raceAudioSource = ctx.createBufferSource();
    raceAudioSource.buffer = raceAudioBuffer;
    raceAudioSource.loop = true;
    raceAudioSource.loopStart = raceAudioLoopStart;
    raceAudioSource.loopEnd = raceAudioLoopEnd;
    raceAudioSource.playbackRate.setValueAtTime(.76, now);
    raceAudioSource.connect(gain).connect(sfxBus);
    raceAudioSource.start(now, raceAudioLoopStart);
    ramp(gain.gain, .44, now, .28);
  }
  function stopRaceAudio() {
    if (!raceAudioSource) return;
    const source = raceAudioSource;
    const gain = raceAudioGain;
    raceAudioSource = null;
    raceAudioGain = null;
    if (ctx && gain) ramp(gain.gain, 0, ctx.currentTime, .22);
    try { source.stop(ctx ? ctx.currentTime + .24 : undefined); } catch { /* The source may already have ended. */ }
    source.addEventListener('ended', () => {
      source.disconnect();
      gain?.disconnect();
    }, {once:true});
  }
  function loadRaceAudio() {
    if (!ctx || raceAudioBuffer) return Promise.resolve();
    if (raceAudioLoad) return raceAudioLoad;
    const audioContext = ctx;
    raceAudioLoad = fetch(import.meta.env.BASE_URL + 'audio/kart-racing.mp3')
      .then(response => {
        if (!response.ok) throw new Error(`Kart racing audio request failed: ${response.status}`);
        return response.arrayBuffer();
      })
      .then(bytes => audioContext.decodeAudioData(bytes))
      .then(buffer => {
        const rate = buffer.sampleRate;
        const head = Math.round(.24 * rate);
        const fade = Math.round(.24 * rate);
        const end = Math.round(4.5 * rate);
        const fadeStart = end - fade;
        if (fadeStart <= head + fade || end >= buffer.length) throw new Error('O trecho está curto demais para formar o loop do motor');
        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
          const samples = buffer.getChannelData(channel);
          for (let i = 0; i < fade; i++) {
            const blend = (i + 1) / fade;
            const tailWeight = Math.cos(blend * Math.PI / 2);
            const headWeight = Math.sin(blend * Math.PI / 2);
            samples[fadeStart + i] = samples[fadeStart + i] * tailWeight + samples[head + i] * headWeight;
          }
        }
        raceAudioLoopStart = (head + fade) / rate;
        raceAudioLoopEnd = end / rate;
        raceAudioBuffer = buffer;
        if (ctx === audioContext && mode === 'drive' && !settings.muted && settings.sfx > 0) startRaceEngine();
      })
      .catch(error => {
        raceAudioLoad = null;
        console.warn('Não foi possível carregar o áudio de corrida do kart', error);
      });
    return raceAudioLoad;
  }
  function persist() {
    try { writeStored(storage, soundKey(), JSON.stringify(settings)); } catch { /* Audio preferences are optional. */ }
  }
  function garageMix() {
    const m = GARAGE_MIX[hour];
    return {level: wet ? m.wet : m.dry, cutoff: m.cutoff, hum: m.hum, rain: wet ? .012 * m.rain : 0};
  }
  // Aplica hora e clima a partir do valor atual (cancelScheduledValues + setTargetAtTime), sem empilhar.
  function applyConditions() {
    if (!ctx || !garageLevel) return;
    const now = ctx.currentTime, m = garageMix();
    parameter(garageLevel.gain, m.level, now, CONDITION_TAU);
    parameter(garageFilter.frequency, m.cutoff, now, CONDITION_TAU);
    parameter(reactorLevel.gain, m.hum, now, CONDITION_TAU);
    parameter(garageRainLevel.gain, m.rain, now, CONDITION_TAU);
  }
  function createAudio() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return;
    ctx = new Audio();
    masterBus = ctx.createGain();
    musicBus = ctx.createGain();
    sfxBus = ctx.createGain();
    ambientBus = ctx.createGain();
    garageBus = ctx.createGain();
    for (const bus of [musicBus, sfxBus, ambientBus]) bus.connect(masterBus);
    garageBus.connect(ambientBus);
    masterBus.connect(ctx.destination);
    masterBus.gain.value = 0;
    musicBus.gain.value = 0;
    sfxBus.gain.value = 0;
    ambientBus.gain.value = 0;
    garageBus.gain.value = 0;

    menuEngineGain = ctx.createGain();
    menuEngineGain.gain.value = 0;

    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    tires = [-1, 1].map(side => tireVoice(ctx, noise, sfxBus, side));
    const rain = ctx.createBufferSource();
    rain.buffer = noise;
    rain.loop = true;
    rainTone = ctx.createBiquadFilter();
    rainTone.type = 'lowpass';
    rainLevel = ctx.createGain();
    rainLevel.gain.value = 0;
    rain.connect(rainTone).connect(rainLevel).connect(ambientBus);
    rain.start();

    const garageNoise = ctx.createBufferSource();
    garageNoise.buffer = noise;
    garageNoise.loop = true;
    garageFilter = ctx.createBiquadFilter();
    garageFilter.type = 'lowpass';
    garageFilter.frequency.value = 260;
    garageLevel = ctx.createGain();
    garageLevel.gain.value = garageMix().level;
    garageTone = ctx.createOscillator();
    garageTone.type = 'sine';
    garageTone.frequency.value = 48;
    const humLevel = ctx.createGain();
    humLevel.gain.value = .002;
    garageNoise.connect(garageFilter).connect(garageLevel).connect(garageBus);
    garageTone.connect(humLevel).connect(garageBus);
    // Zumbido elétrico dos refletores: 100 Hz + harmônico de 200 Hz, ganho próprio que sobe à noite.
    reactorLevel = ctx.createGain();
    reactorLevel.gain.value = garageMix().hum;
    for (const [freq, share] of [[100, 1], [200, .5]]) {
      const reactor = ctx.createOscillator();
      const part = ctx.createGain();
      reactor.type = 'sine';
      reactor.frequency.value = freq;
      part.gain.value = share;
      reactor.connect(part).connect(reactorLevel);
      reactor.start();
    }
    reactorLevel.connect(garageBus);
    garageFilter.frequency.value = garageMix().cutoff;
    garageNoise.start();
    garageTone.start();

    const garageRain = ctx.createBufferSource();
    garageRain.buffer = noise;
    garageRain.loop = true;
    const garageRainFilter = ctx.createBiquadFilter();
    garageRainFilter.type = 'lowpass';
    garageRainFilter.frequency.value = 1250;
    garageRainLevel = ctx.createGain();
    garageRainLevel.gain.value = garageMix().rain;
    garageRain.connect(garageRainFilter).connect(garageRainLevel).connect(garageBus);
    garageRain.start();

    applySettings();
  }
  function setMode(nextMode) {
    if (!['menu', 'drive', 'pause'].includes(nextMode)) return;
    mode = nextMode;
    applySettings();
  }
  const visibility = () => {
    if (!ctx) return;
    if (globalThis.document?.hidden) void ctx.suspend?.().catch?.(() => {});
    else void ctx.resume?.().catch?.(() => {});
  };
  globalThis.document?.addEventListener?.('visibilitychange', visibility);

  const sound = {
    get enabled() { return !settings.muted; },
    get settings() { return {...settings}; },
    async activate() {
      try {
        if (!ctx) createAudio();
        if (!ctx) return;
        await ctx.resume();
        applySettings();
      } catch { /* Driving works without audio. */ }
    },
    configure(partial = {}) {
      settings = normalizeSettings({...settings, ...partial});
      persist();
      applySettings();
      return {...settings};
    },
    toggle() { return this.configure({muted:!settings.muted}); },
    setMode,
    setConditions(nextHour, value) {
      if (GARAGE_MIX[nextHour]) hour = nextHour;
      wet = Boolean(value);
      applyConditions(); // antes de activate() só guarda o estado; createAudio() o aplica
    },
    setWeather(value) { sound.setConditions(hour, value); },
    playUiCue(name = 'select') {
      if (!ctx || settings.muted || !settings.sfx) return;
      const now = ctx.currentTime;
      const cue = {
        select:[880, .035, 'triangle'], toggle:[640, .055, 'sine'], start:[440, .16, 'triangle'],
        pause:[330, .13, 'sine'], confirm:[660, .11, 'triangle'],
      }[name] || [880, .035, 'triangle'];
      const osc = ctx.createOscillator();
      osc.type = cue[2];
      osc.frequency.setValueAtTime(cue[0], now);
      if (name === 'start') osc.frequency.linearRampToValueAtTime(990, now + .14);
      envelope(ctx, osc, sfxBus, now, .045, .006, cue[1]);
    },
    update(active, speed, throttle, squeal = 0, steer = 0, wetness = 0) {
      if (!rainLevel) return;
      const time = ctx.currentTime;
      if (!active || settings.muted || !settings.sfx) stopRaceAudio();
      else if (raceAudioBuffer && !raceAudioSource) startRaceEngine();
      if (raceAudioSource && raceAudioGain) {
        const speedMix = Math.max(0, Math.min(1, speed / 20));
        const throttleMix = Math.max(0, Math.min(1, throttle));
        raceAudioSource.playbackRate.setTargetAtTime(.76 + speedMix * .42 + throttleMix * .16, time, .12);
        raceAudioGain.gain.setTargetAtTime(.44 + speedMix * .07 + throttleMix * .04, time, .14);
      }
      const stress = !settings.muted && active ? squeal : 0;
      for (const updateTire of tires) updateTire(stress, speed, steer, time);
      rainTone.frequency.setTargetAtTime(870 + speed * 60, time, .19);
      rainLevel.gain.setTargetAtTime(!settings.muted && active ? wetness * (.105 + speed * .004) : 0, time, .14);
    },
  };
  const firstGesture = () => {
    globalThis.document?.removeEventListener?.('pointerdown', firstGesture);
    globalThis.document?.removeEventListener?.('keydown', firstGesture);
    void sound.activate();
  };
  globalThis.document?.addEventListener?.('pointerdown', firstGesture, {once:true, passive:true});
  globalThis.document?.addEventListener?.('keydown', firstGesture, {once:true});
  return sound;
}
