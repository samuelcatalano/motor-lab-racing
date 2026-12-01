import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTimer } from '../src/track.js';
import { persistLap, bestOf, countOf, lapsOf } from '../src/records.js';

// Circuito reto de 50 m com cinco portões a cada 10 m. O kart anda a 10 m/s, em passos de 0,05 s.
const straight = {
  id: 'kno-teste',
  width: 8.5,
  checkpoints: [0, 10, 20, 30, 40].map(x => ({point: {x, z: 0}, tangent: {x: 1, z: 0}})),
};

function driveLap(timer, startTime, speedScale = 1) {
  const dt = 0.05;
  const speed = 10 * speedScale;
  let time = startTime;
  for (let x = -0.5; x < 50.5; x += speed * dt) {
    const before = {x, z: 0};
    const after = {x: x + speed * dt, z: 0};
    time += dt;
    timer.update(before, after, time, dt, false);
  }
  return time;
}

function memory() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    get length() { return map.size; },
    key: index => [...map.keys()][index] ?? null,
  };
}

test('uma volta seca e uma volta molhada vão para baldes diferentes, cada uma com o próprio recorde', () => {
  const storage = memory();

  const dry = makeTimer(straight, storage, false);
  driveLap(dry, 0);
  driveLap(dry, 100);                    // segunda volta: o cronômetro conta a partir do primeiro portão
  assert.ok(dry.last > 0, 'a segunda volta completa foi medida');
  const dryTime = dry.last;
  const dryMs = Math.round(dryTime * 1000) / 1000; // o armazenamento guarda milissegundos
  const saved = persistLap(storage, {track: straight.id, wet: false, period: 'day', time: dryTime, at: 1});
  assert.equal(saved.condition, 'dry');
  assert.equal(saved.newBest, true, 'primeira volta seca é recorde');

  // O cronômetro molhado não herda o recorde seco: parte do zero.
  const wet = makeTimer(straight, storage, true);
  assert.equal(wet.best, 0, 'recorde molhado começa vazio, mesmo com recorde seco gravado');
  driveLap(wet, 200);
  driveLap(wet, 300, 0.8);               // volta molhada mais lenta
  const wetTime = wet.last;
  const wetMs = Math.round(wetTime * 1000) / 1000;
  assert.ok(wetTime > dryTime, 'volta molhada é mais lenta neste teste');
  const savedWet = persistLap(storage, {track: straight.id, wet: true, period: 'night', time: wetTime, at: 2});
  assert.equal(savedWet.condition, 'wet');

  const records = persistLap(storage, {track: straight.id, wet: false, period: 'day', time: dryTime + 1, at: 3}).store;
  assert.equal(bestOf(records, straight.id, 'dry').time, dryMs, 'volta seca mais lenta não tira o recorde');
  assert.equal(bestOf(records, straight.id, 'wet').time, wetMs);
  assert.equal(countOf(records, straight.id, 'dry'), 2);
  assert.equal(countOf(records, straight.id, 'wet'), 1);
  assert.equal(lapsOf(records, straight.id, 'wet')[0].period, 'night');
});

test('o cronômetro usa o recorde gravado na condição atual', () => {
  const storage = memory();
  persistLap(storage, {track: straight.id, wet: true, period: 'day', time: 42.5, at: 1});
  assert.equal(makeTimer(straight, storage, true).best, 42.5);
  assert.equal(makeTimer(straight, storage, false).best, 0);
});
