// Música da garagem: loop instrumental procedural, original, gerado só com Web Audio.
// Lá menor, i–VI–III–VII (Am–F–C–G), 96 BPM, 4 compassos de 16 semicolcheias = 64 passos.
// O padrão é função só do índice do passo, então o loop repete exatamente a cada ciclo.
const BPM = 96;
const STEP = 60 / BPM / 4;
const STEPS = 64;
const LOOKAHEAD = .12; // segundos agendados à frente
const TICK = 25; // ms entre verificações do agendador
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
// Tríades por compasso (MIDI): raiz do baixo e notas do arpejo.
const BARS = [
  {bass:45, arp:[57, 60, 64, 69]}, // Am
  {bass:41, arp:[57, 60, 65, 69]}, // F
  {bass:48, arp:[55, 60, 64, 67]}, // C
  {bass:43, arp:[55, 59, 62, 67]}, // G
];
const BASS_STEPS = new Set([0, 3, 6, 8, 11, 14]);
const ARP_ORDER = [0, 1, 2, 3, 2, 1, 2, 3];
// Picos somados: baixo .055 + arpejo .022 + chimbal .01 < .12 antes do ganho do barramento.

export function startMusic(ctx, destination) {
  const out = ctx.createGain();
  out.gain.value = 1;
  out.connect(destination);
  const hatNoise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .05), ctx.sampleRate);
  const samples = hatNoise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const live = new Set();
  let step = 0;
  let next = ctx.currentTime + .05;
  let timer = null;

  function voice(source, time, peak, length, filter) {
    const level = ctx.createGain();
    level.gain.setValueAtTime(0, time);
    level.gain.linearRampToValueAtTime(peak, time + .01);
    level.gain.exponentialRampToValueAtTime(.0001, time + length);
    (filter ? source.connect(filter) : source).connect(level).connect(out);
    source.start(time);
    source.stop(time + length + .02);
    live.add(source);
    source.onended = () => { live.delete(source); level.disconnect(); };
  }
  function note(index, time) {
    const bar = BARS[Math.floor(index / 16)];
    const beat = index % 16;
    if (BASS_STEPS.has(beat)) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz(bar.bass), time);
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.setValueAtTime(420, time);
      voice(osc, time, beat === 0 ? .055 : .04, STEP * 1.8, low);
    }
    if (beat % 2 === 0) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz(bar.arp[ARP_ORDER[beat / 2]] + 12), time);
      voice(osc, time, .022, STEP * 1.6);
    }
    if (beat % 4 === 2) {
      const hat = ctx.createBufferSource();
      hat.buffer = hatNoise;
      const high = ctx.createBiquadFilter();
      high.type = 'highpass';
      high.frequency.setValueAtTime(7000, time);
      voice(hat, time, .01, .04, high);
    }
  }
  function schedule() {
    const now = ctx.currentTime;
    // Atraso grande (aba em segundo plano): pula os passos perdidos sem perder a fase do loop.
    if (next < now) {
      const missed = Math.ceil((now - next) / STEP);
      next += missed * STEP;
      step = (step + missed) % STEPS;
    }
    while (next < now + LOOKAHEAD) {
      note(step, next);
      next += STEP;
      step = (step + 1) % STEPS;
    }
    timer = setTimeout(schedule, TICK);
  }
  schedule();

  return function stop() {
    clearTimeout(timer);
    timer = null;
    for (const source of live) {
      source.onended = null;
      try { source.stop(); } catch { /* Já terminou. */ }
    }
    live.clear();
    out.disconnect();
  };
}
