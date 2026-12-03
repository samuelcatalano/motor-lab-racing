// Funções puras da lista de traçados: busca, ordenação, grupos e textos de tempo e metragem.
// Mantidas fora do DOM para testar com `node --test`.

// Sem diferenciar maiúsculas nem acentos.
export function normalizeText(value) {
  return String(value).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

// Tempo em mm:ss.mmm, como o cronômetro do jogo.
export function formatLapTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  return formatMilliseconds(Math.round(seconds * 1000));
}

export function formatMilliseconds(ms) {
  return String(Math.floor(ms / 60000)).padStart(2, '0') + ':'
    + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.'
    + String(ms % 1000).padStart(3, '0');
}

export function roundedSector(elapsed, previousElapsed) {
  // Arredonda os acumulados antes de subtrair para as parciais fecharem com o total.
  const total = Math.round(elapsed * 1000);
  return {ms: total - Math.round(previousElapsed * 1000), total};
}

// Diferença com vírgula decimal e sinal explícito: "+0,412 s" / "−0,412 s". Espaço não separável antes da unidade.
export function formatDelta(seconds) {
  if (!Number.isFinite(seconds)) return '';
  const sign = seconds > 0 ? '+' : seconds < 0 ? '−' : '±';
  return sign + Math.abs(seconds).toFixed(3).replace('.', ',') + ' s';
}

// Metragem com espaço não separável; traçado sem metragem publicada não recebe número.
export function formatMeters(length) {
  return Number.isFinite(length) && length > 0 ? Math.round(length) + ' m' : 'metragem a confirmar';
}

// Espaço não separável entre número e palavra, para o número não ficar sozinho no fim da linha.
export function pluralVoltas(count) {
  return count === 1 ? '1\u00A0volta' : count + '\u00A0voltas';
}

// Grupos por kartódromo, na ordem em que aparecem: original primeiro, depois Nova Odessa.
export function groupOf(item) {
  return item.source ? 'venue' : 'original';
}

// Ordem alfabética em português, sem diferenciar acentos. Traçados sem número ficam no fim.
const collator = new Intl.Collator('pt-BR', {sensitivity: 'base', numeric: true});
export function compareNames(a, b) {
  return collator.compare(a.name, b.name);
}

// `by`: 'name' (alfabética), 'length' (extensão, menor primeiro), 'record' (melhor tempo primeiro).
export function sortTracks(items, by = 'name', recordOf = () => null) {
  const copy = items.slice();
  if (by === 'length') {
    return copy.sort((a, b) => (a.referenceLength ?? Infinity) - (b.referenceLength ?? Infinity) || compareNames(a, b));
  }
  if (by === 'record') {
    return copy.sort((a, b) => (recordOf(a) ?? Infinity) - (recordOf(b) ?? Infinity) || compareNames(a, b));
  }
  return copy.sort(compareNames);
}

// Busca por nome. Termo vazio devolve tudo.
export function filterTracks(items, query) {
  const term = normalizeText(query ?? '');
  if (!term) return items.slice();
  return items.filter(item => normalizeText(item.name).includes(term));
}
