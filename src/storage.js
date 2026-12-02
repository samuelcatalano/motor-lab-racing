// Persistência do jogo com prefixo único (FE-04).
// Chaves novas usam o prefixo `mlr.v1.`. As chaves antigas são lidas uma vez e copiadas para a nova.
// Nada é apagado: o valor antigo fica no armazenamento, inofensivo.

export const STORAGE_PREFIX = 'mlr.v1.';
export const CONTROLS_ONBOARDING_KEY = STORAGE_PREFIX + 'controls-onboarding';

export function controlsOnboardingDone(storage) {
  return readStored(storage, CONTROLS_ONBOARDING_KEY) === '1';
}

export function confirmControlsOnboarding(storage) {
  writeStored(storage, CONTROLS_ONBOARDING_KEY, '1');
}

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

// Recordes e voltas (traçado × clima) ficam em records.js. Aqui sobram só os tempos de checkpoint

// Tempos de checkpoint da melhor volta (6.2), por traçado e clima.
export function splitsKey(trackId, wet = false) {
  return STORAGE_PREFIX + 'splits.' + trackId + (wet ? '.wet' : '');
}

// Preferências de áudio.
export function soundKey() {
  return STORAGE_PREFIX + 'sound';
}
export const SOUND_LEGACY_KEYS = Object.freeze(['mlr.sound']);
