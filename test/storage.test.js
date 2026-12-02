import test from 'node:test';
import assert from 'node:assert/strict';
import { readStored, writeStored, choiceKey, soundKey, SOUND_LEGACY_KEYS, STORAGE_PREFIX, CONTROLS_ONBOARDING_KEY, controlsOnboardingDone, confirmControlsOnboarding } from '../src/storage.js';

// Chaves de recorde antigas (o armazenamento de recordes agora é records.js; aqui só se testa a cópia genérica).
const bestKey = (trackId, wet = false) => STORAGE_PREFIX + 'best.' + trackId + (wet ? '.wet' : '');
const bestLegacyKeys = (trackId, wet = false) => ['motor-lab:best:' + trackId + (wet ? ':wet' : '')];

function memory(initial = {}) {
  const data = new Map(Object.entries(initial));
  return { data, getItem: key => (data.has(key) ? data.get(key) : null), setItem: (key, value) => data.set(key, String(value)) };
}

test('new keys use one prefix and never collide with legacy keys', () => {
  assert.ok(choiceKey('track').startsWith(STORAGE_PREFIX));
  assert.ok(bestKey('vale-do-cedro-v1', true).startsWith(STORAGE_PREFIX));
  assert.ok(soundKey().startsWith(STORAGE_PREFIX));
  assert.notEqual(choiceKey('track'), 'mlr.track');
});

test('a legacy record is read once and copied to the new key', () => {
  const storage = memory({ 'motor-lab:best:vale-do-cedro-v1': '25.5' });
  const value = readStored(storage, bestKey('vale-do-cedro-v1'), bestLegacyKeys('vale-do-cedro-v1'));
  assert.equal(value, '25.5');
  assert.equal(storage.data.get(bestKey('vale-do-cedro-v1')), '25.5');
});

test('wet and dry records stay separate, legacy wet key maps to the new wet key', () => {
  const storage = memory({ 'motor-lab:best:vale-do-cedro-v1:wet': '40' });
  assert.equal(readStored(storage, bestKey('vale-do-cedro-v1'), bestLegacyKeys('vale-do-cedro-v1')), null);
  assert.equal(readStored(storage, bestKey('vale-do-cedro-v1', true), bestLegacyKeys('vale-do-cedro-v1', true)), '40');
});

test('the new key wins over a legacy value', () => {
  const storage = memory({ [choiceKey('weather')]: 'rain', 'mlr.weather': 'clear' });
  assert.equal(readStored(storage, choiceKey('weather'), ['mlr.weather']), 'rain');
});

test('sound settings migrate from the legacy key', () => {
  const storage = memory({ 'mlr.sound': '{"master":0.5}' });
  assert.equal(readStored(storage, soundKey(), SOUND_LEGACY_KEYS), '{"master":0.5}');
});

test('missing or throwing storage degrades to null without throwing', () => {
  assert.equal(readStored(null, 'k', ['old']), null);
  assert.doesNotThrow(() => writeStored(null, 'k', 'v'));
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(readStored(broken, 'k'), null);
  assert.doesNotThrow(() => writeStored(broken, 'k', 'v'));
});

test('controls onboarding persists only an explicit confirmation under the versioned key', () => {
  const storage = memory();
  assert.equal(CONTROLS_ONBOARDING_KEY, STORAGE_PREFIX + 'controls-onboarding');
  assert.equal(controlsOnboardingDone(storage), false);
  assert.equal(storage.data.size, 0);

  confirmControlsOnboarding(storage);

  assert.equal(storage.data.size, 1);
  assert.equal(storage.data.get(CONTROLS_ONBOARDING_KEY), '1');
  assert.equal(controlsOnboardingDone(storage), true);
});

test('controls onboarding works when browser storage is inaccessible', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(controlsOnboardingDone(null), false);
  assert.equal(controlsOnboardingDone(broken), false);
  assert.doesNotThrow(() => confirmControlsOnboarding(null));
  assert.doesNotThrow(() => confirmControlsOnboarding(broken));
});
