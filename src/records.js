// Recordes e voltas gravados neste aparelho (Fase 3).
// Formato v2 em `mlr.v1.records` (o prefixo é o do armazenamento; a versão do formato vai dentro do JSON):
//   { version: 2, tracks: { [trackId]: { dry|wet|unrecorded: { best, count, laps } } } }
//   best: { time, at, period } | null   o recorde nunca sai por causa do limite de voltas
//   count: total de voltas gravadas nessa condição (não é limitado)
//   laps: últimas LAP_LIMIT voltas, da mais recente para a mais antiga
// O formato antigo (`mlr.v1.best.*`, `motor-lab:best:*` e `mlr.v1.history`) nunca é apagado: a migração só copia.
import { STORAGE_PREFIX } from './storage.js';

export const RECORDS_KEY = STORAGE_PREFIX + 'records';
export const RECORDS_BACKUP_KEY = STORAGE_PREFIX + 'records.backup';
export const RECORDS_VERSION = 2;
export const LAP_LIMIT = 20;
export const PERIODS = Object.freeze(['day', 'dusk', 'night']);

const LEGACY_BEST_PREFIX = STORAGE_PREFIX + 'best.';
const LEGACY_BEST_PREFIX_OLD = 'motor-lab:best:';
const LEGACY_HISTORY_KEY = STORAGE_PREFIX + 'history';

// Tempo válido: número finito e positivo. Arredonda para milissegundos, como o cronômetro mostra.
export function validTime(value) {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  return Number.isFinite(number) && number > 0 ? Math.round(number * 1000) / 1000 : null;
}

// Clima de uma volta. Só `true` e `false` contam; qualquer outra coisa é "condição não registrada".
export function conditionOf(wet) {
  if (wet === true) return 'wet';
  if (wet === false) return 'dry';
  return 'unrecorded';
}

export function emptyRecords() {
  return {version: RECORDS_VERSION, tracks: {}};
}

function bucket(store, trackId, condition) {
  const track = store.tracks[trackId] ??= {};
  return track[condition] ??= {best: null, count: 0, laps: []};
}

function safeGet(storage, key) {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeSet(storage, key, value) {
  try {
    storage?.setItem(key, value);
  } catch {
    /* Sem gravação: o jogo segue com os dados da sessão. */
  }
}

// Lê o formato v2 e devolve null se algo estiver fora do formato. Não tenta consertar: qualquer dúvida cai na migração.
function parseRecords(raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || data.version !== RECORDS_VERSION) return null;
  if (!data.tracks || typeof data.tracks !== 'object' || Array.isArray(data.tracks)) return null;
  const isLap = lap => lap && validTime(lap.time) !== null && (lap.at === null || Number.isFinite(lap.at));
  for (const conditions of Object.values(data.tracks)) {
    if (!conditions || typeof conditions !== 'object') return null;
    for (const entry of Object.values(conditions)) {
      if (!entry || typeof entry !== 'object') return null;
      if (entry.best !== null && !isLap(entry.best)) return null;
      if (!Array.isArray(entry.laps) || !entry.laps.every(isLap)) return null;
      if (!Number.isInteger(entry.count) || entry.count < 0) return null;
    }
  }
  return data;
}

// Lê todas as chaves antigas que começam com os prefixos conhecidos, não só as de traçados atuais.
function collectLegacy(storage) {
  const bests = [];
  let history = [];
  let keys = [];
  try {
    for (let i = 0; i < (storage?.length ?? 0); i++) keys.push(storage.key(i));
  } catch {
    keys = [];
  }
  for (const key of keys) {
    if (!key) continue;
    let rest = null;
    let wet = false;
    if (key.startsWith(LEGACY_BEST_PREFIX)) {
      rest = key.slice(LEGACY_BEST_PREFIX.length);
      wet = rest.endsWith('.wet');
    } else if (key.startsWith(LEGACY_BEST_PREFIX_OLD)) {
      rest = key.slice(LEGACY_BEST_PREFIX_OLD.length);
      wet = rest.endsWith(':wet');
    } else {
      continue;
    }
    const trackId = wet ? rest.slice(0, -4) : rest;
    const time = validTime(safeGet(storage, key));
    if (trackId && time !== null) bests.push({trackId, condition: wet ? 'wet' : 'dry', time});
  }
  try {
    const parsed = JSON.parse(safeGet(storage, LEGACY_HISTORY_KEY) ?? '[]');
    if (Array.isArray(parsed)) history = parsed;
  } catch {
    history = [];
  }
  return {bests, history};
}

// Migração pura: dados antigos (já lidos) -> formato v2. Idempotente por construção: mesma entrada, mesma saída.
export function migrateLegacy({bests = [], history = []} = {}) {
  const store = emptyRecords();
  for (const {trackId, condition, time} of bests) {
    const entry = bucket(store, trackId, condition);
    if (!entry.best || time < entry.best.time) entry.best = {time, at: null, period: null};
  }
  // O histórico antigo vem da mais recente para a mais antiga e é mantido inteiro: a migração não corta voltas.
  for (const item of history) {
    const time = validTime(item?.time);
    if (time === null || typeof item.track !== 'string' || !item.track) continue;
    const condition = conditionOf(item.wet);
    const entry = bucket(store, item.track, condition);
    const at = Number.isFinite(item.at) ? item.at : null;
    entry.laps.push({time, at, period: null});
    entry.count += 1;
    if (!entry.best || time < entry.best.time) entry.best = {time, at, period: null};
  }
  for (const conditions of Object.values(store.tracks)) {
    for (const entry of Object.values(conditions)) {
      if (entry.best && entry.count === 0) entry.count = 1; // recorde sem histórico: ao menos uma volta existiu
    }
  }
  return store;
}

// Carrega o formato v2. Se não existir, migra os dados antigos e grava. Se existir mas estiver corrompido,
// guarda uma cópia em `RECORDS_BACKUP_KEY` e migra de novo a partir das chaves antigas, que nunca são apagadas.
export function loadRecords(storage) {
  const raw = safeGet(storage, RECORDS_KEY);
  if (raw !== null) {
    const parsed = parseRecords(raw);
    if (parsed) return parsed;
    safeSet(storage, RECORDS_BACKUP_KEY, raw);
  }
  const migrated = migrateLegacy(collectLegacy(storage));
  safeSet(storage, RECORDS_KEY, JSON.stringify(migrated));
  return migrated;
}

// Acrescenta uma volta. `provisional` (traçado sem metragem publicada) grava a volta, mas nunca vira recorde.
export function addLap(store, {track, wet, period = null, time, at = Date.now(), provisional = false}) {
  const next = structuredClone(store);
  const condition = conditionOf(wet);
  const value = validTime(time);
  if (value === null || typeof track !== 'string' || !track) return {store, condition, lap: null, newBest: false, previousBest: null};
  const entry = bucket(next, track, condition);
  const previousBest = entry.best?.time ?? null;
  const lap = {time: value, at: Number.isFinite(at) ? at : null, period: PERIODS.includes(period) ? period : null};
  const newBest = !provisional && (!entry.best || value < entry.best.time);
  if (newBest) entry.best = lap;
  entry.laps = [lap, ...entry.laps].slice(0, LAP_LIMIT);
  entry.count += 1;
  return {store: next, condition, lap, newBest, previousBest};
}

// Grava uma volta no armazenamento. Usado pelo jogo ao fim de cada volta válida.
export function persistLap(storage, args) {
  const result = addLap(loadRecords(storage), args);
  if (result.lap) safeSet(storage, RECORDS_KEY, JSON.stringify(result.store));
  return result;
}

export function bestOf(store, trackId, condition) {
  return store.tracks[trackId]?.[condition]?.best ?? null;
}

export function countOf(store, trackId, condition) {
  return store.tracks[trackId]?.[condition]?.count ?? 0;
}

export function lapsOf(store, trackId, condition) {
  return store.tracks[trackId]?.[condition]?.laps ?? [];
}

export function totalLapCount(store) {
  return Object.values(store.tracks).reduce(
    (sum, conditions) => sum + Object.values(conditions).reduce((inner, entry) => inner + entry.count, 0), 0);
}
