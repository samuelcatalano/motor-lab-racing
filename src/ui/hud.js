// Estado e formatação do HUD da corrida como funções puras.
// Não importa three, DOM nem o loop de simulação: o HUD pode ser testado sozinho (FE-01).

export const HUD_MESSAGES = Object.freeze({
  invalid: 'Volta inválida · passe pela linha para tentar de novo',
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

// Nota de setor (6.2): diferença do setor para o melhor setor gravado.
export function splitNote(split) {
  if (!split || !Number.isFinite(split.delta)) return '';
  return 'Setor ' + split.index + ' · ' + formatDelta(split.delta);
}

// Mensagem de estado, por prioridade: volta inválida, dica de largada, aviso de recorde (4 s),
// nota de volta, nota de setor. Notas chegam já dentro da janela de exibição.
export function hudStatus({ invalid, elapsed, record, lapNote: lap = '', splitNote: sector = '' }) {
  if (invalid) return HUD_MESSAGES.invalid;
  if (elapsed === null) return HUD_MESSAGES.start;
  if (record && elapsed < 4) return HUD_MESSAGES.record;
  return lap || sector;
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
