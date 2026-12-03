// Estado e formatação do HUD da corrida como funções puras.
// Não importa three, DOM nem o loop de simulação: o HUD pode ser testado sozinho (FE-01).
import { formatLapTime } from '../track-list.js';

export const HUD_MESSAGES = Object.freeze({
  invalid: 'Volta inválida · passe pela linha para tentar de novo',
  discardedOffTrack: 'Volta descartada · saída de pista',
  discardedMissingSector: 'Volta descartada · setor não concluído',
  start: 'Cruze a linha para iniciar a volta',
  record: 'Novo recorde pessoal',
});

// Velocidade em km/h com três dígitos, a partir de m/s.
export function formatSpeedKmh(speedMs) {
  return String(Math.round(speedMs * 3.6)).padStart(3, '0');
}

// Diferença de tempo com sinal e vírgula decimal: "−0,41 s" ou "+0,12 s".
export function formatDelta(delta) {
  const sign = delta < 0 ? '−' : '+';
  return sign + Math.abs(delta).toFixed(2).replace('.', ',') + ' s';
}

// Nota de volta concluída (3.12): diferença para o melhor tempo antes da volta.
export function lapNote(delta) {
  if (!Number.isFinite(delta)) return '';
  return 'Volta · ' + formatDelta(delta) + ' em relação ao melhor';
}

export function splitFields(split, total) {
  return ['Setor ' + split.index + '/' + total, formatLapTime(split.time), Number.isFinite(split.delta) ? formatDelta(split.delta) : ''];
}

export function splitNote(split, total) {
  return splitFields(split, total).filter(Boolean).join(' · ');
}

export function hudStatus({ invalid, discarded, elapsed, record, medal = '', lapNote: lap = '' }) {
  if (invalid) return HUD_MESSAGES.invalid;
  if (discarded === 'off-track') return HUD_MESSAGES.discardedOffTrack;
  if (discarded === 'missing-sector') return HUD_MESSAGES.discardedMissingSector;
  if (elapsed === null) return HUD_MESSAGES.start;
  if (medal) return 'Medalha conquistada · ' + medal;
  if (record && elapsed < 4) return HUD_MESSAGES.record;
  return lap;
}

// Pares [id do elemento, texto], na ordem em que o HUD é escrito.
export function hudFields({ lapTime, last, best, speedMs, status }, format) {
  return [
    ['current', lapTime],
    ['last', format(last)],
    ['best', format(best)],
    ['speed', formatSpeedKmh(speedMs)],
    ['status', status],
  ];
}

// Escreve os campos com a função de texto injetada (setText em main.js).
export function writeHud(setText, fields) {
  for (const [id, value] of fields) setText(id, value);
}
