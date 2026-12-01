import { readStored, writeStored, soundKey, SOUND_LEGACY_KEYS } from './storage.js';
import { startMusic } from './music.js';
// `music` é o canal "Motor" (marcha lenta da garagem e partida); `song` é o canal "Música".
const DEFAULT_SETTINGS = Object.freeze({master:1, music:1, sfx:1, ambient:1, song:1, muted:false});
const SONG_LEVEL = .35;
const CUE_DEDUPE_MS = 80;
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
  if (typeof node.start !== 'function') return; // filtro: a fonte a montante é iniciada por quem chamou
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
  const clock = options.now ?? (() => globalThis.performance?.now?.() ?? Date.now());
  let noiseBuffer, songBus, stopSong = null, songStopTimer = null, songOn = false, engineStarted = false;
  const lastCue = new Map();
  const cueLog = import.meta.env?.DEV ? [] : null;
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
    // Fora do menu a marcha lenta já para pelo próprio ganho; o barramento fica aberto
    // para a partida do motor (startEngine) soar inteira mesmo após setMode('drive').
    ramp(musicBus.gain, settings.music * .46, now);
    ramp(sfxBus.gain, settings.sfx * .72, now);
    applySong(now);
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
    menuEngineLoad = fetch((import.meta.env?.BASE_URL ?? '/') + 'audio/kart-idle.mp3')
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
    raceAudioLoad = fetch((import.meta.env?.BASE_URL ?? '/') + 'audio/kart-racing.mp3')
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
  // Música só na garagem e antes da partida: sai em .6 s, volta em 1,2 s.
  // O loop roda apenas enquanto audível; para depois que o fade termina.
  function applySong(time) {
    const on = mode === 'menu' && !engineStarted;
    const audible = on && !settings.muted && settings.song > 0;
    let seconds = on === songOn ? .16 : on ? 1.2 : .6;
    songOn = on;
    clearTimeout(songStopTimer);
    songStopTimer = null;
    if (audible && !stopSong) {
      songBus.gain.cancelScheduledValues(time);
      songBus.gain.setValueAtTime(0, time);
      stopSong = startMusic(ctx, songBus);
      seconds = 1.2;
    }
    ramp(songBus.gain, on ? settings.song * SONG_LEVEL : 0, time, seconds);
    if (!audible && stopSong) songStopTimer = setTimeout(() => { stopSong?.(); stopSong = null; songStopTimer = null; }, (seconds + .1) * 1000);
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
    songBus = ctx.createGain();
    songBus.gain.value = 0;
    for (const bus of [musicBus, sfxBus, ambientBus, songBus]) bus.connect(masterBus);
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
    noiseBuffer = noise;
    tires =[-1, 1].map(side => tireVoice(ctx, noise, sfxBus, side));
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
    if (nextMode === 'menu' && mode !== 'menu') engineStarted = false;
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
      const t = clock();
      if (t - (lastCue.get(name) ?? -Infinity) < CUE_DEDUPE_MS) return;
      lastCue.set(name, t);
      if (cueLog) { cueLog.push({name, t}); if (cueLog.length > 50) cueLog.shift(); }
      const now = ctx.currentTime;
      // Todos sintetizados e < 200 ms, exceto 'record' (~260 ms).
      const tone = (freq, length, type = 'triangle', peak = .045, to = freq, delay = 0) => {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + delay);
        if (to !== freq) osc.frequency.linearRampToValueAtTime(to, now + delay + length * .8);
        envelope(ctx, osc, sfxBus, now + delay, peak, .004, length);
      };
      if (name === 'click') {
        const tick = ctx.createBufferSource();
        tick.buffer = noiseBuffer;
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = 3200;
        band.Q.value = 2.2;
        tick.connect(band);
        envelope(ctx, band, sfxBus, now, .09, .002, .03);
        tick.start(now, Math.random() * .5);
        tick.stop(now + .05);
        tone(1800, .025, 'square', .012);
      } else if (name === 'favorite') tone(1320, .06, 'sine', .03, 1560);
      else if (name === 'confirm') { tone(660, .07); tone(990, .08, 'triangle', .04, 990, .05); }
      else if (name === 'start') { tone(440, .18, 'triangle', .055, 990); tone(660, .14, 'sine', .03, 1320, .04); }
      else if (name === 'record') [784, 988, 1319].forEach((freq, i) => tone(freq, .12, 'triangle', .045, freq, i * .07));
      else {
        const [freq, length, type] = {toggle:[640, .055, 'sine'], pause:[330, .13, 'sine']}[name] || [880, .035, 'triangle'];
        tone(freq, length, type);
      }
    },
    startEngine() {
      if (!ctx || settings.muted || engineStarted) return;
      engineStarted = true;
      applySong(ctx.currentTime);
      if (!settings.music) return;
      // Motor de arranque: zumbido serrilhado subindo de tom + ruído mecânico, ~0,9 s, no canal "Motor".
      const now = ctx.currentTime, end = now + .9;
      const whine = ctx.createOscillator();
      whine.type = 'sawtooth';
      whine.frequency.setValueAtTime(140, now);
      whine.frequency.exponentialRampToValueAtTime(520, end - .1);
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.setValueAtTime(900, now);
      tone.frequency.linearRampToValueAtTime(2200, end);
      whine.connect(tone);
      envelope(ctx, tone, musicBus, now, .32, .06, .9);
      whine.start(now);
      whine.stop(end + .02);
      const grind = ctx.createBufferSource();
      grind.buffer = noiseBuffer;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.setValueAtTime(600, now);
      band.frequency.linearRampToValueAtTime(1800, end);
      grind.connect(band);
      envelope(ctx, band, musicBus, now, .12, .03, .9);
      grind.start(now);
      grind.stop(end + .02);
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
  if (import.meta.env?.DEV) {
    // Gancho só de desenvolvimento para verificar o áudio pelo console; some do build de produção.
    globalThis.__mlrAudio = {
      ready: () => ({contextState: ctx?.state ?? 'none', activated: Boolean(ctx)}),
      gains: () => ({master: masterBus?.gain.value ?? 0, music: musicBus?.gain.value ?? 0, song: songBus?.gain.value ?? 0,
        sfx: sfxBus?.gain.value ?? 0, ambient: ambientBus?.gain.value ?? 0}),
      cues: () => cueLog.slice(),
      mode: () => mode,
    };
  }
  return sound;
}
