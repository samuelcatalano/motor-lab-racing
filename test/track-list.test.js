import test from 'node:test';
import assert from 'node:assert/strict';
import {tracks} from '../src/track.js';
import {
  normalizeText, formatLapTime, formatDelta, formatMeters, pluralVoltas,
  sortTracks, filterTracks, groupOf,
} from '../src/track-list.js';

test('busca ignora maiúsculas e acentos', () => {
  assert.equal(normalizeText('Catalúnia  '), 'catalunia');
  const names = filterTracks(tracks, 'CATALUN').map(item => item.name).sort();
  assert.deepEqual(names, ['Catalunha', 'Catalunha Longo']);
  assert.equal(filterTracks(tracks, 'zzz').length, 0, 'sem resultado');
  assert.equal(filterTracks(tracks, '').length, tracks.length, 'termo vazio mostra tudo');
});

test('dentro de cada grupo a ordem é alfabética', () => {
  for (const group of ['original', 'venue']) {
    const names = sortTracks(tracks.filter(item => groupOf(item) === group)).map(item => item.name);
    assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'pt-BR')), group);
  }
});

test('ordenar por extensão e por recorde', () => {
  const byLength = sortTracks(tracks.filter(item => groupOf(item) === 'venue'), 'length');
  const lengths = byLength.map(item => item.referenceLength ?? Infinity);
  assert.deepEqual(lengths, [...lengths].sort((a, b) => a - b), 'menor extensão primeiro');
  const times = {'kno-norris': 60, 'kno-sainz': 50};
  const byRecord = sortTracks(tracks, 'record', item => times[item.id] ?? null);
  assert.equal(byRecord[0].id, 'kno-sainz');
  assert.equal(byRecord[1].id, 'kno-norris');
});

test('metragem usa espaço não separável e nunca inventa número', () => {
  assert.equal(formatMeters(970), '970 m');
  assert.equal(formatMeters(null), 'metragem a confirmar');
  assert.equal(formatMeters(0), 'metragem a confirmar');
});

test('singular e plural das voltas', () => {
  assert.equal(pluralVoltas(1), '1\u00A0volta');
  assert.equal(pluralVoltas(0), '0\u00A0voltas');
  assert.equal(pluralVoltas(12), '12\u00A0voltas');
});

test('tempo e diferença com vírgula decimal e sinal', () => {
  assert.equal(formatLapTime(52.39), '00:52.390');
  assert.equal(formatLapTime(39.0546), '00:39.055', 'mesmo arredondamento usado pelo recorde e pela medalha');
  assert.equal(formatLapTime(0), '—', 'nunca 00:00.000');
  assert.equal(formatDelta(0.412), '+0,412 s');
  assert.equal(formatDelta(-0.5), '−0,500 s');
});
