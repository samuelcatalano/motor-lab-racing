import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RECORDS_KEY, RECORDS_BACKUP_KEY, LAP_LIMIT, emptyRecords, migrateLegacy, loadRecords,
  addLap, persistLap, bestOf, countOf, lapsOf, totalLapCount,
} from '../src/records.js';

// Armazenamento em memória com a mesma interface do localStorage usada pelo jogo.
function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: k => { map.delete(k); },
    dump: () => Object.fromEntries(map),
  };
}

const oldHistory = entries => JSON.stringify(entries);

test('armazenamento vazio gera formato v2 vazio e grava a chave nova', () => {
  const storage = fakeStorage();
  const store = loadRecords(storage);
  assert.deepEqual(store, emptyRecords());
  assert.equal(store.version, 2);
  assert.ok(storage.getItem(RECORDS_KEY), 'grava o formato v2');
});

test('uma volta antiga vira recorde e volta na condição certa', () => {
  const storage = fakeStorage({
    'mlr.v1.history': oldHistory([{track: 'kno-rosberg', wet: false, time: 52.39, at: 1000}]),
  });
  const store = loadRecords(storage);
  assert.equal(bestOf(store, 'kno-rosberg', 'dry').time, 52.39);
  assert.equal(countOf(store, 'kno-rosberg', 'dry'), 1);
  assert.equal(bestOf(store, 'kno-rosberg', 'wet'), null);
  assert.equal(lapsOf(store, 'kno-rosberg', 'dry')[0].period, null, 'hora não era registrada: fica nula');
});

test('recordes antigos das chaves por traçado são copiados, inclusive de traçados fora da lista atual', () => {
  const storage = fakeStorage({
    'mlr.v1.best.kno-rosberg': '52.39',
    'mlr.v1.best.kno-rosberg.wet': '58.107',
    'motor-lab:best:id-antigo': '61.5',
    'motor-lab:best:id-antigo:wet': '70',
  });
  const store = loadRecords(storage);
  assert.equal(bestOf(store, 'kno-rosberg', 'dry').time, 52.39);
  assert.equal(bestOf(store, 'kno-rosberg', 'wet').time, 58.107);
  assert.equal(bestOf(store, 'id-antigo', 'dry').time, 61.5);
  assert.equal(bestOf(store, 'id-antigo', 'wet').time, 70);
  assert.equal(countOf(store, 'id-antigo', 'dry'), 1, 'recorde sem histórico conta como uma volta');
});

test('nenhuma chave antiga é apagada pela migração', () => {
  const legacy = {
    'mlr.v1.best.kno-rosberg': '52.39',
    'mlr.v1.history': oldHistory([{track: 'kno-rosberg', wet: true, time: 58.1, at: 2}]),
  };
  const storage = fakeStorage(legacy);
  loadRecords(storage);
  for (const [key, value] of Object.entries(legacy)) assert.equal(storage.getItem(key), value);
});

test('dados corrompidos são ignorados sem derrubar o restante', () => {
  const store = migrateLegacy({
    bests: [{trackId: 'kno-a', condition: 'dry', time: 50}],
    history: [
      {track: 'kno-a', wet: false, time: 'abc'},          // tempo inválido
      {track: 'kno-a', wet: false, time: -4},             // tempo negativo
      {track: '', wet: false, time: 49},                  // traçado vazio
      null,                                               // entrada nula
      {track: 'kno-a', wet: 'sim', time: 51},             // clima não booleano: condição não registrada
    ],
  });
  assert.equal(bestOf(store, 'kno-a', 'dry').time, 50);
  assert.equal(countOf(store, 'kno-a', 'unrecorded'), 1);
  assert.equal(countOf(store, 'kno-a', 'dry'), 1, 'só o recorde da chave antiga, sem voltas válidas do histórico');
});

test('histórico antigo corrompido (JSON inválido ou não é lista) não impede a migração das bests', () => {
  const badJson = fakeStorage({'mlr.v1.history': '{não é json', 'mlr.v1.best.kno-a': '50'});
  assert.equal(bestOf(loadRecords(badJson), 'kno-a', 'dry').time, 50);
  const notList = fakeStorage({'mlr.v1.history': '{"track":"x"}', 'mlr.v1.best.kno-a': '51'});
  assert.equal(bestOf(loadRecords(notList), 'kno-a', 'dry').time, 51);
});

test('v2 corrompido vai para cópia de segurança e a migração recomeça das chaves antigas', () => {
  const storage = fakeStorage({'mlr.v1.best.kno-a': '50', [RECORDS_KEY]: '{"version":2,"tracks":"quebrado'});
  const store = loadRecords(storage);
  assert.equal(bestOf(store, 'kno-a', 'dry').time, 50);
  assert.equal(storage.getItem(RECORDS_BACKUP_KEY), '{"version":2,"tracks":"quebrado');
});

test('rodar a migração duas vezes dá o mesmo resultado', () => {
  const storage = fakeStorage({
    'mlr.v1.best.kno-a': '50',
    'mlr.v1.history': oldHistory([{track: 'kno-a', wet: false, time: 50.5, at: 1}]),
  });
  const first = loadRecords(storage);
  // Depois da primeira carga, a chave antiga muda: a segunda carga lê o v2 e não migra de novo.
  storage.setItem('mlr.v1.best.kno-a', '40');
  const second = loadRecords(storage);
  assert.deepEqual(second, first);
  assert.equal(bestOf(second, 'kno-a', 'dry').time, 50);
});

test('uma volta só', () => {
  const store = addLap(emptyRecords(), {track: 'kno-a', wet: false, time: 61.2, at: 5});
  assert.equal(bestOf(store.store, 'kno-a', 'dry').time, 61.2);
  assert.equal(store.newBest, true);
  assert.equal(countOf(store.store, 'kno-a', 'dry'), 1);
});

test('o recorde nunca sai por causa do limite de voltas', () => {
  let store = emptyRecords();
  store = addLap(store, {track: 'kno-a', wet: false, time: 40, at: 1}).store; // recorde no começo
  for (let i = 0; i < LAP_LIMIT + 5; i++) {
    store = addLap(store, {track: 'kno-a', wet: false, time: 60 + i, at: i + 2}).store;
  }
  assert.equal(lapsOf(store, 'kno-a', 'dry').length, LAP_LIMIT, 'laps limitadas a 20');
  assert.equal(countOf(store, 'kno-a', 'dry'), LAP_LIMIT + 6, 'contagem total continua');
  assert.equal(bestOf(store, 'kno-a', 'dry').time, 40, 'recorde preservado');
});

test('voltas migradas não são cortadas na migração, só o acréscimo aplica o limite', () => {
  const history = Array.from({length: 45}, (_, i) => ({track: 'kno-a', wet: false, time: 70 + i / 10, at: i}));
  const store = migrateLegacy({history});
  assert.equal(lapsOf(store, 'kno-a', 'dry').length, 45);
  assert.equal(countOf(store, 'kno-a', 'dry'), 45);
  const next = addLap(store, {track: 'kno-a', wet: false, time: 99, at: 999}).store;
  assert.equal(lapsOf(next, 'kno-a', 'dry').length, LAP_LIMIT);
});

test('traçado provisório grava volta, mas nunca recorde', () => {
  const result = addLap(emptyRecords(), {track: 'kno-alfa', wet: false, time: 66, at: 1, provisional: true});
  assert.equal(bestOf(result.store, 'kno-alfa', 'dry'), null);
  assert.equal(result.newBest, false);
  assert.equal(countOf(result.store, 'kno-alfa', 'dry'), 1);
});

test('volta seca e volta molhada vão para baldes diferentes', () => {
  let storage = fakeStorage();
  persistLap(storage, {track: 'kno-a', wet: false, period: 'day', time: 50, at: 1});
  const wet = persistLap(storage, {track: 'kno-a', wet: true, period: 'night', time: 58, at: 2});
  assert.equal(wet.condition, 'wet');
  const store = loadRecords(storage);
  assert.equal(bestOf(store, 'kno-a', 'dry').time, 50);
  assert.equal(bestOf(store, 'kno-a', 'wet').time, 58);
  assert.equal(lapsOf(store, 'kno-a', 'wet')[0].period, 'night');
  assert.equal(totalLapCount(store), 2);
});

test('periodo fora da lista vira nulo e tempo inválido não grava nada', () => {
  const result = addLap(emptyRecords(), {track: 'kno-a', wet: false, period: 'tarde', time: 50});
  assert.equal(result.lap.period, null);
  const none = addLap(emptyRecords(), {track: 'kno-a', wet: false, time: 0});
  assert.equal(none.lap, null);
  assert.equal(totalLapCount(none.store), 0);
});
