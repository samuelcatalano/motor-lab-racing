// Persistência do jogo com prefixo único (FE-04).
// Chaves novas usam o prefixo `mlr.v1.`. As chaves antigas são lidas uma vez e copiadas para a nova.
// Nada é apagado: o valor antigo fica no armazenamento, inofensivo.

export const STORAGE_PREFIX = 'mlr.v1.';

// Lê a chave nova; se ausente, lê as antigas e copia o primeiro valor encontrado para a chave nova.
export function readStored(storage, key, legacyKeys = []) {
  let current = null;
  try {
    current = storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
  if (current !== null) return current;
  for (const legacy of legacyKeys) {
    let value = null;
    try {
      value = storage?.getItem(legacy) ?? null;
    } catch {
      continue;
    }
    if (value === null) continue;
    try {
      storage.setItem(key, value); // Copia para a chave nova. Armazenamento somente leitura ainda devolve o valor.
    } catch {
      /* Sem gravação: o valor antigo continua sendo lido a cada vez. */
    }
    return value;
  }
  return null;
}

export function writeStored(storage, key, value) {
  try {
    storage?.setItem(key, value);
  } catch {
    /* Armazenamento é opcional: a sessão continua sem gravar. */
  }
}

// Escolhas do jogador: traçado, clima e período.
export function choiceKey(name) {
  return STORAGE_PREFIX + 'choice.' + name;
}
export function choiceLegacyKeys(name) {
  return ['mlr.' + name];
}

// Melhor volta por traçado e clima (molhado ou não).
export function bestKey(trackId, wet = false) {
  return STORAGE_PREFIX + 'best.' + trackId + (wet ? '.wet' : '');
}
export function bestLegacyKeys(trackId, wet = false) {
  return ['motor-lab:best:' + trackId + (wet ? ':wet' : '')];
}

// Histórico de voltas válidas neste aparelho (6.5). Guarda até 60 entradas, da mais recente para a mais antiga.
export const HISTORY_LIMIT = 60;
export function historyKey() {
  return STORAGE_PREFIX + 'history';
}
export function readHistory(storage) {
  try {
    const parsed = JSON.parse(readStored(storage, historyKey(), []) ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
export function appendHistory(storage, entry) {
  const entries = [entry, ...readHistory(storage)].slice(0, HISTORY_LIMIT);
  writeStored(storage, historyKey(), JSON.stringify(entries));
  return entries;
}

// Tempos de checkpoint da melhor volta (6.2), por traçado e clima.
export function splitsKey(trackId, wet = false) {
  return STORAGE_PREFIX + 'splits.' + trackId + (wet ? '.wet' : '');
}

// Preferências de áudio.
export function soundKey() {
  return STORAGE_PREFIX + 'sound';
}
export const SOUND_LEGACY_KEYS = Object.freeze(['mlr.sound']);
