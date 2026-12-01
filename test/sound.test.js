import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSound, normalizeSettings } from '../src/sound.js';
import { soundKey } from '../src/storage.js';

test('normalizes persisted audio gains and clamps out-of-range values', () => {
  assert.deepEqual(normalizeSettings({master:1.4, music:-1, sfx:.25, ambient:'bad', song:3}), {
    master:1, music:0, sfx:.25, ambient:1, song:1, muted:false,
  });
});

test('sound configure persists partial updates and settings returns a copy', () => {
  const values = new Map();
  const storage = {getItem:key => values.get(key) ?? null, setItem:(key, value) => values.set(key, value)};
  const sound = makeSound({storage});
  sound.configure({music:.42, muted:true});
  const snapshot = sound.settings;
  snapshot.music = 0;
  assert.deepEqual(sound.settings, {master:1, music:.42, sfx:1, ambient:1, song:1, muted:true});
  assert.deepEqual(JSON.parse(values.get(soundKey())), sound.settings);
});


test('a saved preference without `song` gains the default and keeps the Motor (`music`) value', () => {
  assert.deepEqual(normalizeSettings({master:.5, music:.3, sfx:.2, ambient:.1, muted:true}),
    {master:.5, music:.3, sfx:.2, ambient:.1, song:1, muted:true});
  const storage = {getItem:key => key === soundKey() ? '{"music":0.25}' : null, setItem() {}};
  assert.deepEqual(makeSound({storage}).settings, {master:1, music:.25, sfx:1, ambient:1, song:1, muted:false});
});

// Web Audio falso, mínimo, para inspecionar o grafo sem navegador.
class Param {
  value = 0;
  events = [];
  cancelAndHoldAtTime(time) { this.events.push(['hold', time]); }
  cancelScheduledValues(time) { this.events.push(['cancel', time]); }
  setValueAtTime(value, time) { this.value = value; this.events.push(['set', value, time]); }
  linearRampToValueAtTime(value, time) { this.value = value; this.events.push(['ramp', value, time]); }
  exponentialRampToValueAtTime(value, time) { this.value = value; this.events.push(['exp', value, time]); }
  setTargetAtTime(value, time, constant) { this.value = value; this.events.push(['target', value, time, constant]); }
}
class Node {
  connections = [];
  gain = new Param();
  frequency = new Param();
  playbackRate = new Param();
  pan = new Param();
  Q = new Param();
  events = [];
  connect(node) { this.connections.push(node); return node; }
  disconnect() { this.connections = []; this.events.push(['disconnect']); }
  start(...args) { this.events.push(['start', ...args]); }
  stop(...args) { this.events.push(['stop', ...args]); }
  addEventListener() {}
}
class Context {
  static instances = [];
  state = 'running';
  currentTime = 0;
  sampleRate = 64;
  nodes = [];
  destination = new Node();
  constructor() { Context.instances.push(this); }
  createGain() { return this.node('gain'); }
  createOscillator() { return this.node('oscillator'); }
  createBiquadFilter() { return this.node('filter'); }
  createStereoPanner() { return this.node('panner'); }
  createBufferSource() { return this.node('buffer-source'); }
  createBuffer(_channels, length) { const channel = new Float32Array(length); return {getChannelData:() => channel}; }
  async resume() {}
  async suspend() {}
  node(type) { const node = new Node(); node.kind = type; this.nodes.push(node); return node; }
}
// Troca AudioContext, timers e fetch por versões falsas; nenhum timer real fica pendente.
async function withFakeAudio(run) {
  const saved = {AudioContext:globalThis.AudioContext, setTimeout:globalThis.setTimeout, clearTimeout:globalThis.clearTimeout, fetch:globalThis.fetch};
  const timers = new Map();
  let id = 0;
  Context.instances = [];
  globalThis.AudioContext = Context;
  globalThis.setTimeout = (callback, delay) => { timers.set(++id, {callback, delay}); return id; };
  globalThis.clearTimeout = key => timers.delete(key);
  globalThis.fetch = () => new Promise(() => {});
  try { await run(timers); } finally { Object.assign(globalThis, saved); }
}
const rampsOf = param => param.events.filter(event => event[0] === 'ramp');

test('nothing creates an AudioContext before activate()', () => withFakeAudio(async () => {
  const sound = makeSound({storage:null});
  sound.configure({song:.5});
  sound.setMode('drive');
  sound.setMode('menu');
  sound.playUiCue('click');
  sound.startEngine();
  assert.equal(Context.instances.length, 0);
  await sound.activate();
  assert.equal(Context.instances.length, 1);
}));

test('playUiCue ignores the same cue within 80 ms but not other cues', () => withFakeAudio(async () => {
  let t = 1000;
  const sound = makeSound({storage:null, now:() => t});
  await sound.activate();
  const context = Context.instances[0];
  const oscillators = () => context.nodes.filter(node => node.kind === 'oscillator').length;
  let before = oscillators();
  sound.playUiCue('favorite');
  assert.equal(oscillators() - before, 1, 'first favorite plays');
  before = oscillators();
  t += 79;
  sound.playUiCue('favorite');
  assert.equal(oscillators(), before, 'second favorite inside 80 ms is ignored');
  sound.playUiCue('pause');
  assert.equal(oscillators() - before, 1, 'a different cue still plays');
  before = oscillators();
  t += 2;
  sound.playUiCue('favorite');
  assert.equal(oscillators() - before, 1, 'favorite plays again after 80 ms');
}));

test('the song channel fades out on engine start, stays silent in drive and fades back in the menu', () => withFakeAudio(async timers => {
  const sound = makeSound({storage:null});
  await sound.activate();
  const context = Context.instances[0];
  const master = context.nodes.find(node => node.kind === 'gain' && node.connections.includes(context.destination));
  const song = context.nodes.find(node => node.kind === 'gain' && node.connections.includes(master)
    && rampsOf(node.gain).some(event => Math.abs(event[1] - .35) < 1e-9));
  assert.ok(song, 'song bus ramps to 0.35 of the channel in the menu');
  assert.ok([...timers.values()].some(timer => timer.delay === 25), 'the music loop runs a lookahead scheduler');

  context.currentTime = 5;
  sound.startEngine();
  assert.deepEqual(rampsOf(song.gain).at(-1), ['ramp', 0, 5.6], 'song fades out over 0.6 s');
  const starter = context.nodes.filter(node => node.kind === 'oscillator' && node.frequency.events.some(event => event[0] === 'exp' && event[1] === 520));
  sound.startEngine();
  assert.equal(context.nodes.filter(node => node.kind === 'oscillator' && node.frequency.events.some(event => event[0] === 'exp' && event[1] === 520)).length,
    starter.length, 'a second startEngine does not stack');

  sound.setMode('drive');
  assert.equal(rampsOf(song.gain).at(-1)[1], 0, 'no song in drive');
  // O agendador para depois do fade: dispara o timer de parada e confirma que sobra só nada.
  for (const [key, timer] of timers) if (timer.delay !== 25) { timers.delete(key); timer.callback(); }
  assert.ok(![...timers.values()].some(timer => timer.delay === 25), 'music scheduler is cleared after the fade');

  context.currentTime = 20;
  sound.setMode('menu');
  assert.deepEqual(rampsOf(song.gain).at(-1), ['ramp', .35, 21.2], 'song fades back in over 1.2 s');
  sound.configure({song:0});
  assert.equal(rampsOf(song.gain).at(-1)[1], 0, 'song volume 0 is silent');
}));

test('startMusic skips missed steps after a stall and stop() leaves no timer or connection', async () => {
  const { startMusic } = await import('../src/music.js');
  await withFakeAudio(async timers => {
    const context = new Context();
    const stop = startMusic(context, context.destination);
    const out = context.nodes[0];
    assert.ok(context.nodes.some(node => node.kind === 'oscillator'), 'first steps are scheduled at once');
    const before = context.nodes.length;
    context.currentTime = 10.6;
    const [[key, tick]] = timers;
    timers.delete(key);
    tick.callback();
    const starts = context.nodes.slice(before).flatMap(node => node.events.filter(event => event[0] === 'start').map(event => event[1]));
    assert.ok(starts.length > 0 && starts.every(time => time >= 10.6), 'no backlog: ' + JSON.stringify(starts));
    stop();
    assert.equal(timers.size, 0);
    assert.deepEqual(out.connections, []);
  });
});
