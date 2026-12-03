import { tracks, makeTrack, makeTrackMap, makeTimer } from './track.js';
import { drive, spawn } from './drive.js';
import { createWorld } from './boot-world.js';
import { GraphicsUnavailableError } from './adaptive-renderer.js';
import { makeSound } from './sound.js';
import { times } from './conditions.js';
import { hudFields, hudStatus, writeHud, splitFields } from './ui/hud.js';
import { makePicker, closeOpenPicker } from './ui/picker.js';
import { makeSelectPicker, closeSelectPickers } from './ui/select-picker.js';
import { COPY } from './copy.js';
import { choiceKey, choiceLegacyKeys, readStored, writeStored, controlsOnboardingDone, confirmControlsOnboarding } from './storage.js';
import { loadRecords, persistLap, bestOf, countOf, lapsOf } from './records.js';
import { formatLapTime, formatMilliseconds, formatDelta, pluralVoltas } from './track-list.js';
import { createTrackSelector } from './ui/track-selector.js';
import { medalTargets, medalFor } from './medals.js';
import { summarizeLap } from './lap-results.js';
import { createRenderQuality } from './render-quality.js';
import { createFxDiagnostics } from './fx-diagnostics.js';

const get = id => document.getElementById(id);
const routeParams = new URLSearchParams(location.search);
const requestedTrackId = routeParams.get('track');
const requestedAutoStart = routeParams.get('start') === '1';
// Só em desenvolvimento: ?falha=carregamento força uma falha na etapa da pista, uma vez, para testar o "Tentar de novo".
const simulateLoadFailure = import.meta.env.DEV && routeParams.get('falha') === 'carregamento';
const devFx = import.meta.env.DEV ? routeParams.get('fx') : null;
const forcedBackend = import.meta.env.DEV && routeParams.get('backend') === 'webgl' ? 'webgl' : undefined;
const diagnostics = import.meta.env.DEV && routeParams.get('fx-debug') === '1' ? createFxDiagnostics() : null;
let nextBackend = forcedBackend;
let graphicsRecoveryReason;
let simulatedFailureSpent = false;
if (location.search) {
  const kept = new URLSearchParams();
  if (devFx) kept.set('fx', devFx);
  if (diagnostics) kept.set('fx-debug', '1');
  if (forcedBackend) kept.set('backend', forcedBackend);
  history.replaceState(history.state, '', location.pathname + (kept.size ? '?' + kept : '') + location.hash);
}
let storage;
try { storage = window.localStorage; } catch { storage = null; }
const controlsDialog = get('controls-dialog');
const controlsTrigger = get('controls-trigger');
const controlsDialogClose = get('controls-dialog-close');
const controlsDialogAction = get('controls-dialog-action');
const firstVisitTip = get('first-visit-tip');
const sessionConfirmation = get('session-confirmation');
const sessionConfirmCancel = get('session-confirm-cancel');
const sessionConfirmAccept = get('session-confirm-accept');
const resultsDialog = get('lap-results');
const resultsTrigger = get('results-trigger');
const photoPanel = get('photo-mode');
const photoTrigger = get('photo-trigger');
const photoSave = get('photo-save');
const photoControls = Object.fromEntries(['orbit', 'height', 'distance'].map(key => [key, get('photo-' + key)]));
let photoFraming = null;
let latestLap = null;
let sessionConfirmationOpener = null;
let controlsOnboardingComplete = controlsOnboardingDone(storage);
let controlsDialogOpener = null;
let raceStartInProgress = false;
const readChoice = key => readStored(storage, choiceKey(key), choiceLegacyKeys(key));
const saveChoice = (key, value) => writeStored(storage, choiceKey(key), value);
const graphicsStorage = 'motor-lab-fx-v1';
function savedGraphics() {
  const saved = readChoice(graphicsStorage);
  if (saved === null) return readChoice('render-quality');
  try { return JSON.parse(saved); } catch { return null; }
}
const renderQuality = createRenderQuality(devFx === 'off' || devFx === 'on' || devFx === 'compare'
  ? {profile:devFx === 'off' ? 'off' : 'ultra', resolution:'native'}
  : savedGraphics());
const qualityControl = get('render-quality');
const resolutionControl = get('render-resolution');
const targetControl = get('render-target');
const qualityPicker = makeSelectPicker(qualityControl);
const resolutionPicker = makeSelectPicker(resolutionControl);
const targetPicker = makeSelectPicker(targetControl);
function syncGraphicsControls() {
  const {profile, resolution, target} = renderQuality.settings;
  qualityControl.value = profile;
  resolutionControl.value = resolution;
  targetControl.value = target;
  targetControl.disabled = qualityControl.disabled || !renderQuality.adapting;
  qualityPicker.sync();
  resolutionPicker.sync();
  targetPicker.sync();
  showRenderScale();
}
function showRenderScale(capabilities) {
  const compatibility = capabilities?.hdr === false ? ' · modo compatível, sem HDR' : '';
  setText('render-scale', 'Pista · ' + Math.round(renderQuality.scale * 100) + '%' + compatibility);
}
syncGraphicsControls();
let definition = tracks.find(item => item.id === requestedTrackId)
  ?? tracks.find(item => item.id === readChoice('track'))
  ?? tracks[0];
const autoStartAfterLoad = requestedAutoStart && definition.id === requestedTrackId;
let track = makeTrack(definition);
const sound = makeSound({storage});
const weatherControl = get('weather'), hourControl = get('hour');
let wet = readChoice('weather') === 'rain';
const savedTime = readChoice('period');
let hour = Object.hasOwn(times, savedTime) ? savedTime : 'day';
let timer = makeTimer(track, storage, wet);
let selectedDefinition = definition;
let selectedTrack = track;
const periodNames = {day:'Dia', dusk:'Final da tarde', night:'Noite'};
const preGridRoot = document.querySelector('main');
const loadingStepNames = {webgpu:'Garagem', models:'Motor', track:'Pista'};
let activeLoadingStep = 'webgpu';
function setLoadingStep(name, state) {
  const step = document.querySelector('[data-load-step="' + name + '"]');
  if (!step) return;
  step.dataset.state = state;
  if (state === 'active') activeLoadingStep = name;
  const states = [...document.querySelectorAll('[data-load-step]')]
    .map(item => loadingStepNames[item.dataset.loadStep] + ' ' + ({pending:'aguardando',active:'em andamento',complete:'pronto',error:'com erro'}[item.dataset.state] || 'aguardando'));
  get('start-light-tower').setAttribute('aria-label', states.join('; '));
}
function completeLoadingSteps() {
  for (const name of Object.keys(loadingStepNames)) setLoadingStep(name, 'complete');
}
function syncPreGridConditions(nextWet = wet, nextHour = hour) {
  preGridRoot.dataset.weather = nextWet ? 'rain' : 'clear';
  preGridRoot.dataset.period = nextHour;
  sound.setConditions(nextHour, nextWet);
}
syncPreGridConditions();
let conditionsBusy = true;
// Cartão do traçado (botão que abre o seletor visual). Os minimapas são gerados uma vez por traçado e reutilizados.
const trackControl = get('track-card');
let recordsCache = null;
const recordStore = () => (recordsCache ??= loadRecords(storage));
const conditionName = () => (wet ? 'wet' : 'dry');
const mapCache = new Map();
function mapOf(definition) {
  let entry = mapCache.get(definition.id);
  if (!entry) {
    const built = makeTrack(definition);
    const map = makeTrackMap(built);
    entry = {path: map.path, finish: map.project(built.checkpoints[0].point), length: built.length};
    mapCache.set(definition.id, entry);
  }
  return entry;
}
const trackSelector = createTrackSelector({
  card: trackControl,
  dialog: get('track-dialog'),
  list: get('track-list'),
  search: get('track-search'),
  sort: get('track-sort'),
  empty: get('track-empty'),
  storage,
  tracks,
  mapOf,
  recordStore,
  conditionName,
  onChoose: definition => { updateTrackSelection(definition); preloadSelectedTrack(); },
});
// Aquece o cache dos minimapas em tarefas ociosas, um traçado por vez, para que abrir o seletor não custe um quadro só.
{
  const later = window.requestIdleCallback ?? (callback => setTimeout(callback, 16));
  const pending = [...tracks];
  const warm = () => {
    const next = pending.shift();
    if (next) mapOf(next);
    if (pending.length) later(warm);
  };
  later(warm);
}
const trackSortControl = get('track-sort'), trackSortPicker = makePicker(trackSortControl);
trackSortPicker.set(trackSortControl.value);
function syncPickers() {
  const sky = weatherControl.querySelector('input[value="' + (wet ? 'rain' : 'clear') + '"]');
  const period = hourControl.querySelector('input[value="' + hour + '"]');
  sky.checked = period.checked = true;
  get('session-conditions-copy').textContent = sky.labels[0].textContent.trim();
  get('session-period-copy').textContent = period.labels[0].textContent.trim();
}
syncPickers();
let kart = spawn(track), camera = 0, time = 0, accumulator = 0;
const cameraNames = ['Traseira próxima', 'Traseira ampla', 'Visão do piloto'];
let state = 'menu', previous = 0, snap = true;
const down = new Set();
let frontViewHeld = false;
const blockedDrivingKeys = new Set();
let countdownUntil = 0;
let downloadStartedAt = null;
const touch = new Map();
const step = 1 / 120;
const hud = document.querySelector('.hud');
const throttleMeter = get('hud-throttle'), brakeMeter = get('hud-brake');
let shownThrottle = 0, shownBrake = 0;
// Contagem da largada no pórtico 3D: 1, 2 e 3 vermelhas, verde (vai) e apagado. Mesmos tempos de antes.
function startLights() {
  const startWorld = world;
  const release = performance.now() + 2700;
  countdownUntil = release;
  for (const [delay, stage] of [[0, 1], [900, 2], [1800, 3], [2700, 4], [3500, 0]]) {
    setTimeout(() => {
      if (world !== startWorld || countdownUntil !== release) return;
      world?.setStartStage(stage);
      setText('start-announce', COPY.startStage[stage] ?? '');
    }, delay);
  }
}
let world, garage;
let racePrepared = false;
let loopStarted = false;
let startupPending = false;
let recoverPausedSession = false;

// Laço da garagem: roda só enquanto a garagem está na tela. Na pista o objeto fica vivo (voltar é instantâneo);
// o token garante um único laço por vez, mesmo que ele seja reiniciado antes do próximo quadro.
let garageToken = null;
function runGarage(preview) {
  const token = garageToken = {};
  const animate = now => {
    if (garageToken !== token || garage !== preview) return;
    try {
      preview.render(now);
    } catch (error) {
      closeGarage();
      console.warn('A prévia da garagem foi interrompida', error);
      return;
    }
    requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);
}
function showGarage(preview) {
  garage = preview;
  preGridRoot.dataset.garageReady = 'true';
  runGarage(preview);
  if (state === 'menu') {
    setConditionsBusy(false);
    updateStartAvailability();
  }
}
function stopGarage() { garageToken = null; }
function closeGarage() {
  garage = null;
  garageToken = null;
  preGridRoot.removeAttribute('data-garage-ready');
}

const format = formatLapTime;
// Painel de recorde na garagem: diz a que traçado e condição se refere, a última volta, a meta e o número de voltas.
let pendingNewRecord = false;
function renderMedals(condition, label, best) {
  const targets = medalTargets(selectedTrack, condition);
  const earned = medalFor(targets, best?.time);
  get('medal-earned').dataset.tier = earned?.id ?? '';
  setText('medal-earned', earned?.name ?? (targets.length ? 'Sem medalha' : 'Indisponíveis'));
  setText('medal-rule', targets.length
    ? label + ' · Complete uma volta válida no tempo indicado ou abaixo.'
    : 'Disponíveis em traçados com distância definida. Este traçado é aproximado.');
  const rows = targets.map(({id, name, pace, ms}) => {
    const row = document.createElement('div');
    const title = document.createElement('dt');
    const value = document.createElement('dd');
    const speed = document.createElement('small');
    title.textContent = name;
    title.dataset.tier = id;
    value.textContent = formatMilliseconds(ms);
    speed.textContent = ' · ' + pace + ' km/h médios';
    value.append(speed);
    row.append(title, value);
    return row;
  });
  get('medal-targets').replaceChildren(...rows);
}
function renderRecordPanel() {
  const store = recordStore();
  const id = selectedDefinition.id;
  const condition = conditionName();
  const label = wet ? COPY.conditionWet : COPY.conditionDry;
  setText('record-title', 'Recorde · ' + selectedDefinition.name + ' · ' + label);
  const best = bestOf(store, id, condition);
  renderMedals(condition, label, best);
  const lastLap = lapsOf(store, id, condition)[0] ?? null;
  const count = countOf(store, id, condition);
  const lastEl = get('record-last'), goalEl = get('record-goal');
  setText('conditions-effect', wet ? COPY.effectWet : COPY.effectDry);
  get('record-panel').classList.toggle('is-empty', true);
  if (selectedTrack.approximate) {
    setText('menu-best', COPY.provisionalRecord);
    setText('history-count', '');
    setHidden(lastEl, true);
    setHidden(goalEl, true);
    setHidden(get('record-evolution'), true);
    return;
  }
  get('record-panel').classList.toggle('is-empty', !best);
  if (!best) {
    setText('menu-best', wet ? COPY.emptyWet : COPY.emptyDry);
    setHidden(lastEl, true);
    setHidden(goalEl, true);
  } else {
    setText('menu-best', format(best.time));
    if (lastLap) {
      setText('record-last', COPY.lastLap + ' ' + format(lastLap.time) + ' · ' + formatDelta(lastLap.time - best.time));
      setHidden(lastEl, false);
      const gap = lastLap.time - best.time;
      setText('record-goal', gap > 0
        ? COPY.goalGap(formatDelta(gap).replace(/^\+/, ''), format(best.time))
        : COPY.goalReached);
    } else {
      setHidden(lastEl, true);
      setText('record-goal', COPY.goalGap('', format(best.time)));
    }
    setHidden(goalEl, false);
  }
  setText('history-count', pluralVoltas(count) + ' ' + COPY.lapsRecordedHere);
  renderEvolution(lapsOf(store, id, condition));
}
function renderPauseSummary() {
  const best = bestOf(recordStore(), definition.id, conditionName());
  setText('record-title', 'Tempos da sessão');
  setText('pause-condition', periodNames[hour] + ' · ' + (wet ? 'Chuva' : 'Céu aberto') + ' · ' + (wet ? COPY.conditionWet : COPY.conditionDry));
  setText('pause-last', timer.last > 0 ? format(timer.last) : '—');
  setText('pause-best', best ? format(best.time) : '—');
}
function setHidden(element, hidden) {
  if (element.hidden !== hidden) element.hidden = hidden;
}
resultsTrigger.addEventListener('click', () => {
  if (!latestLap || conditionsBusy || transitioning || document.querySelector('dialog[open]')) return;
  if (audioSettings.open) audioSettings.open = false;
  if (state === 'drive') mode('pause');
  const {trackName, condition, hour, ms, reference, delta, medal, newMedal, provisional, sectors} = latestLap;
  const weather = condition === 'wet' ? COPY.conditionWet : COPY.conditionDry;
  setText('lap-results-context', [trackName, weather, periodNames[hour]].join(' · '));
  setText('lap-results-total', formatMilliseconds(ms));
  setText('lap-results-reference', reference === null ? '—' : formatMilliseconds(reference));
  setText('lap-results-delta', delta === null ? '—' : formatDelta(delta / 1000));
  get('lap-results-delta').dataset.direction = delta < 0 ? 'faster' : delta > 0 ? 'slower' : 'even';
  setText('lap-results-medal', medal?.name ?? (provisional ? 'Indisponível' : 'Sem medalha'));
  get('lap-results-medal').dataset.tier = medal?.id ?? '';
  const notes = [];
  if (provisional) notes.push('Traçado aproximado, sem recorde oficial.');
  else if (reference === null) notes.push('Primeira volta registrada nesta condição.');
  else if (delta < 0) notes.push('Novo recorde pessoal.');
  if (newMedal) notes.push('Medalha conquistada nesta volta.');
  setText('lap-results-note', notes.join(' '));
  setHidden(get('lap-results-note'), notes.length === 0);
  const rows = sectors.map((sector, index) => {
    const row = document.createElement('tr');
    const label = document.createElement('th');
    label.scope = 'row';
    label.textContent = String(index + 1);
    row.append(label);
    row.insertCell().textContent = formatMilliseconds(sector.ms);
    row.insertCell().textContent = formatMilliseconds(sector.total);
    return row;
  });
  get('lap-results-rows').replaceChildren(...rows);
  resultsTrigger.setAttribute('aria-expanded', 'true');
  resultsDialog.showModal();
});
resultsDialog.addEventListener('close', () => {
  resultsTrigger.setAttribute('aria-expanded', 'false');
  if (!resultsTrigger.disabled) resultsTrigger.focus({preventScroll:true});
});
// Evolução das últimas voltas da condição, desenhada a partir dos tempos gravados (mais antiga à esquerda).
function renderEvolution(laps) {
  const box = get('record-evolution');
  const times = laps.slice(0, 10).map(lap => lap.time).reverse();
  if (times.length < 2) {
    box.replaceChildren();
    setHidden(box, true);
    return;
  }
  const min = Math.min(...times), max = Math.max(...times);
  const span = max - min || 1;
  const points = times.map((time, i) => (i / (times.length - 1) * 240).toFixed(1) + ',' + (6 + (time - min) / span * 36).toFixed(1));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 240 48');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', COPY.evolutionLabel + ': ' + times.map(format).join(', '));
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  line.setAttribute('points', points.join(' '));
  line.setAttribute('fill', 'none');
  line.setAttribute('stroke', 'currentColor');
  line.setAttribute('stroke-width', '2');
  line.setAttribute('stroke-linejoin', 'round');
  svg.append(line);
  const caption = document.createElement('p');
  caption.className = 'record-evolution-caption';
  caption.textContent = COPY.evolutionLabel;
  box.replaceChildren(caption, svg);
  setHidden(box, false);
}
// Ao voltar à garagem depois de um recorde, destaca o tempo novo por um momento (respeita reduced-motion no CSS).
function celebrateNewRecord() {
  if (!pendingNewRecord) return;
  pendingNewRecord = false;
  sound.playUiCue('record');
  const panel = get('record-panel');
  panel.classList.remove('is-new-record');
  void panel.offsetWidth;
  panel.classList.add('is-new-record');
}
function setText(id, value) {
  const element = get(id);
  if (element.textContent !== value) element.textContent = value;
}
function reset(nextKart = spawn(track)) {
  kart = nextKart;
  timer.reset();
  lapSpeeds = [];
  lapNoteAt = null;
  world?.clearTireTrail();
  snap = true;
  accumulator = 0;
}
function applyConditions() {
  // Na garagem a pista não aparece: aplica direto, sem transição; com a pista na tela (pausa) interpola.
  world?.setConditions(hour, wet, preGridRoot.hasAttribute('data-pre-grid'));
  garage?.setConditions(hour, wet);
  syncPreGridConditions();
  setText('hud-period', periodNames[hour]);
  setText('hud-weather', wet ? 'Chuva' : 'Céu aberto');
  renderRecordPanel();
  trackSelector.refresh();
  snap = true;
}
function rememberConditions() {
  saveChoice('weather', wet ? 'rain' : 'clear');
  saveChoice('period', hour);
}
const afterPaint = () => new Promise(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(resolve)));
// Último sinal de progresso: usado para avisar quando a barra fica parada por muito tempo.
let lastLoadingUpdate = performance.now();
function updateLoading(message, {error = false, progress = null, detail = ''} = {}) {
  const status = get('loading-status');
  const track = get('loading-track');
  lastLoadingUpdate = performance.now();
  status.hidden = false;
  status.dataset.error = String(error);
  setText('loading-copy', message);
  setText('loading-value', detail);
  const determinate = Number.isFinite(progress);
  track.dataset.indeterminate = String(!determinate);
  if (determinate) {
    const value = Math.max(0, Math.min(100, progress));
    track.setAttribute('aria-valuenow', String(Math.round(value)));
    track.setAttribute('aria-valuetext', detail || Math.round(value) + '%');
    get('loading-progress').style.width = value + '%';
  } else {
    track.removeAttribute('aria-valuenow');
    track.removeAttribute('aria-valuetext');
  }
}
function showLoading(message, error = false) {
  preGridRoot.dataset.loading = 'true';
  if (preGridRoot.dataset.ready === 'true' && !error) setLoadingStep('track', 'active');
  preGridRoot.dataset.ready = 'false';
  get('loading-track').hidden = false;
  updateLoading(message, {error});
}
function showMenuReady() {
  if (state !== 'menu') {
    preGridRoot.removeAttribute('data-loading');
    preGridRoot.removeAttribute('data-ready');
    get('loading-status').hidden = true;
    return;
  }
  completeLoadingSteps();
  preGridRoot.dataset.loading = 'true';
  preGridRoot.dataset.ready = 'true';
  updateLoading('', {progress:100});
  get('loading-track').hidden = true;
}
function megabytes(bytes) { return (bytes / 1_000_000).toFixed(1); }
// Detalhes técnicos (contagens, MB) ficam atrás de "Detalhes técnicos"; a mensagem principal é só para o jogador.
function setTech(text) { setText('loading-tech-steps', text); }
function loadingProgress({stage, loaded, total, progress}, preparing = 'Preparando a pista') {
  if (stage === 'assets') {
    updateLoading(COPY.loadingAssets + '…', {progress: total > 0 ? loaded / total * 100 : null, detail: Math.round(loaded / Math.max(1, total) * 100) + '%'});
    setTech('arquivos ' + loaded + ' de ' + total);
  }
  else if (stage === 'kart-download') {
    setLoadingStep('models', 'active');
    if (downloadStartedAt === null) downloadStartedAt = performance.now();
    const seconds = (performance.now() - downloadStartedAt) / 1000;
    const rate = seconds > 0.2 ? loaded / seconds : 0;
    const eta = total > 0 && rate > 0 ? Math.ceil((total - loaded) / rate) : 0;
    const detail = (total > 0 ? Math.round(loaded / total * 100) + '%' : megabytes(loaded) + ' MB') + (eta > 0 ? ' · cerca de ' + eta + ' s' : '');
    updateLoading(COPY.downloadingKart + '…',
    {progress:total > 0 ? loaded / total * 100 : null, detail});
    setTech(total > 0 ? megabytes(loaded) + ' de ' + megabytes(total) + ' MB' : megabytes(loaded) + ' MB');
  }
  else if (stage === 'kart-parse') {
    setLoadingStep('models', 'active');
    updateLoading(COPY.downloadingKart + '…');
  }
  else if (stage === 'renderer') {
    setLoadingStep('webgpu', 'active');
    updateLoading(COPY.webgpuInitializing);
  }
  else if (stage === 'renderer-ready') {
    setLoadingStep('webgpu', 'complete');
    updateLoading('Preparando a garagem…');
  }
  else if (stage === 'models-ready') {
    setLoadingStep('models', 'complete');
    updateLoading('Motor pronto. Preparando a pista…');
  }
  else if (stage === 'scene') {
    setLoadingStep('webgpu', 'complete');
    setLoadingStep('models', 'complete');
    setLoadingStep('track', 'active');
    updateLoading('Preparando a pista…');
  }
  else if (stage === 'pipelines') {
    setLoadingStep('track', 'active');
    const known = Number.isFinite(progress) && Number.isFinite(total) && total > 0;
    updateLoading(preparing + '…', {progress: known ? progress / total * 100 : null, detail: known ? Math.round(progress / total * 100) + '%' : ''});
    setTech(known ? 'pipelines ' + progress + ' de ' + total : '');
  }
}
function setConditionsBusy(busy) {
  conditionsBusy = busy;
  if (busy) {
    closeOpenPicker(false);
    closeSelectPickers();
  }
  get('conditions').setAttribute('aria-busy', String(busy));
  get('period').setAttribute('aria-busy', String(busy));
  const menuUnavailable = state !== 'menu' || preGridRoot.dataset.error === 'true';
  weatherControl.disabled = hourControl.disabled = busy || menuUnavailable;
  trackControl.disabled = busy || menuUnavailable;
  updateStartAvailability();
  resultsTrigger.disabled = busy;
  get('restart').disabled = busy;
  get('return-garage').disabled = busy;
  photoTrigger.disabled = busy;
  qualityControl.disabled = resolutionControl.disabled = get('render-reset').disabled = busy;
  targetControl.disabled = busy || !renderQuality.adapting;
  updateFirstVisitTip();
}
function updateStartAvailability() {
  get('start').disabled = conditionsBusy || !racePrepared ||
    selectedDefinition.id !== definition.id || state !== 'menu';
}
// Troca de clima ou hora sem tela de carregamento e sem bloquear os seletores: o novo alvo substitui
// o anterior e a pista interpola a partir do que está na tela. Os pipelines já vêm da pré-carga.
function changeConditions(nextHour, nextWet) {
  if (nextHour === hour && nextWet === wet) {
    syncPickers();
    return;
  }
  const previous = {hour, wet, kart, timer};
  try {
    const weatherChanged = nextWet !== wet;
    hour = nextHour;
    wet = nextWet;
    if (weatherChanged) {
      timer = makeTimer(track, storage, wet);
      reset(spawn(track));
    }
    applyConditions();
    syncPickers();
    rememberConditions();
    sound.playUiCue('confirm');
  } catch (error) {
    // Só falha real de código: volta à seleção anterior, sem overlay.
    console.error('Não foi possível aplicar a condição; a seleção anterior foi mantida.', error);
    ({hour, wet, kart, timer} = previous);
    try {
      applyConditions();
    } catch (restoreError) {
      console.error('Não foi possível restaurar a condição anterior', restoreError);
    }
    syncPickers();
  }
}
weatherControl.addEventListener('change', event => changeConditions(hour, event.target.value === 'rain'));
hourControl.addEventListener('change', event => changeConditions(event.target.value, wet));
function applyGraphics() {
  world?.setGraphics(renderQuality.graphics);
  garage?.setGraphics?.(renderQuality.graphics);
  showRenderScale(world?.capabilities);
  snap = true;
}
function setGraphicsPreferences(preferences, persist = true) {
  renderQuality.select(preferences);
  if (persist) saveChoice(graphicsStorage, JSON.stringify(renderQuality.settings));
  syncGraphicsControls();
  applyGraphics();
  diagnostics?.reset();
  showGraphicsDiagnostics();
}
for (const control of [qualityControl, resolutionControl, targetControl]) {
  control.addEventListener('change', () => setGraphicsPreferences({
    profile:qualityControl.value, resolution:resolutionControl.value, target:Number(targetControl.value),
  }));
}
get('render-reset').addEventListener('click', () => setGraphicsPreferences(null));
if (import.meta.env.DEV && (diagnostics || devFx === 'compare')) {
  window.motorLabFx = {
    set: preferences => setGraphicsPreferences(preferences, false),
    resetMetrics: () => diagnostics?.reset(),
    async measureGpu() {
      const ms = state === 'drive' ? await world?.measureGpu() : null;
      diagnostics?.recordGpu(ms);
      return ms;
    },
    metrics: () => ({
      ...diagnostics?.snapshot(), ...world?.capabilities,
      ...renderQuality.settings, scale:renderQuality.scale, tier:renderQuality.graphics.tier,
    }),
  };
}
function showGraphicsDiagnostics() {
  if (!diagnostics) return;
  const details = get('render-diagnostics');
  const {fps, p50, p95, gpuMs, internal, canvas, drawCalls, triangles, backend, fallback} = window.motorLabFx.metrics();
  details.hidden = !fps;
  if (!fps) return;
  const api = backend === 'webgpu' ? 'WebGPU' : 'WebGL 2';
  details.textContent = [
    api + (fallback ? ' (alternativo)' : ''), internal.join('×') + ' → ' + canvas.join('×'),
    fps.toFixed(1) + ' FPS', 'P50 / P95 ' + p50.toFixed(1) + ' / ' + p95.toFixed(1) + ' ms',
    ...(gpuMs ? ['GPU ' + gpuMs.toFixed(1) + ' ms'] : []),
    drawCalls + ' chamadas', triangles.toLocaleString('pt-BR') + ' triângulos',
  ].join(' · ');
}
function mode(next) {
  if (next === 'drive' && conditionsBusy) return;
  if (next === 'drive') {
    audioSettings.open = false;
    graphicsSettings.open = false;
    closeOpenPicker(false);
    closeSelectPickers();
  }
  renderQuality.resetSamples();
  if (next === 'drive') diagnostics?.reset();
  else showGraphicsDiagnostics();
  if (next !== 'pause' && photoFraming) closePhotoMode(false);
  if (next !== 'drive' && frontViewHeld) {
    frontViewHeld = false;
    updateCameraStatus();
    snap = true;
  }
  state = next;
  if (next === 'menu') setConditionsBusy(conditionsBusy);
  trackControl.querySelector('.label').textContent = next === 'pause' ? 'Traçado' : 'Trocar traçado';
  get('session-records').open = next === 'pause';
  get('session-conditions').open = false;
  get('session-period').open = false;
  if (next === 'drive') completeFirstVisit();
  updateFirstVisitTip();
  document.querySelector('main').dataset.mode = next;
  setHidden(get('pause-times'), next !== 'pause');
  setHidden(get('pause-condition'), next !== 'pause');
  trackControl.disabled = next !== 'menu' || conditionsBusy;
  sound.setMode(next);
  const playing = next === 'drive';
  if (playing) {
    const main = document.querySelector('main');
    if (main.hasAttribute('data-pre-grid')) {
      world?.render(kart, 0, camera, true);
      stopGarage();
      main.removeAttribute('data-pre-grid');
    }
    main.removeAttribute('data-loading');
    main.removeAttribute('data-ready');
    main.removeAttribute('data-leaving');
    main.removeAttribute('data-track-fade');
    main.removeAttribute('data-returning');
    get('start').removeAttribute('data-state');
    get('loading-status').hidden = true;
  }
  if (next !== 'drive') {
    for (const code of down) if (drivingKeys.has(code)) blockedDrivingKeys.add(code);
  }
  down.clear();
  touch.clear();
  accumulator = 0;
  get('menu').hidden = playing;
  if (!playing) celebrateNewRecord();
  hud.hidden = !playing;
  get('pause').hidden = !playing;
  get('camera').hidden = !playing;
  get('touch').hidden = !playing;
  get('restart').hidden = next !== 'pause';
  get('return-garage').hidden = next !== 'pause';
  photoTrigger.hidden = next !== 'pause';
  if (next === 'pause') {
    sound.playUiCue('pause');
    setText('mode', 'Pausado');
    get('start').querySelector('.primary-label').textContent = 'Voltar à pista';
    renderRecordPanel();
    renderPauseSummary();
    get('start').focus();
  } else if (playing) {
    get('scene').focus({preventScroll:true});
  }
}

function updatePhotoFraming() {
  photoFraming.orbit = photoControls.orbit.valueAsNumber * Math.PI / 180;
  photoFraming.height = photoControls.height.valueAsNumber * Math.PI / 180;
  photoFraming.distance = photoControls.distance.valueAsNumber;
  for (const [name, control] of Object.entries(photoControls)) {
    const value = name === 'distance' ? control.value.replace('.', ',') + ' m' : control.value + '°';
    setText('photo-' + name + '-value', value);
    control.setAttribute('aria-valuetext', value);
  }
  snap = true;
}
function closePhotoMode(restoreFocus = true) {
  photoFraming = null;
  preGridRoot.removeAttribute('data-photo-mode');
  photoPanel.hidden = true;
  snap = true;
  if (restoreFocus) photoTrigger.focus({preventScroll:true});
}
photoTrigger.addEventListener('click', () => {
  if (!world || state !== 'pause' || conditionsBusy) return;
  audioSettings.open = false;
  photoFraming = {};
  updatePhotoFraming();
  photoPanel.hidden = false;
  preGridRoot.setAttribute('data-photo-mode', '');
  setText('photo-status', '');
  photoControls.orbit.focus({preventScroll:true});
});
get('photo-close').addEventListener('click', () => closePhotoMode());
for (const control of Object.values(photoControls)) {
  control.addEventListener('input', () => { if (photoFraming) updatePhotoFraming(); });
}
photoSave.addEventListener('click', async () => {
  if (!photoFraming || !world) return;
  const framing = photoFraming;
  const trackId = track.id;
  photoSave.disabled = true;
  setText('photo-status', 'Preparando o PNG…');
  try {
    world.render(kart, 0, camera, true, format(timer.elapsed(time)), format(timer.best), framing);
    const image = await new Promise(resolve => get('scene').toBlob(resolve, 'image/png'));
    if (!image) throw new Error('Captura indisponível');
    const url = URL.createObjectURL(image);
    const link = document.createElement('a');
    link.download = 'motor-lab-racing-' + trackId + '.png';
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (photoFraming === framing) setText('photo-status', 'PNG pronto.');
  } catch {
    if (photoFraming === framing) setText('photo-status', 'Não foi possível salvar a foto. Tente novamente.');
  } finally {
    photoSave.disabled = false;
  }
});

function updateFirstVisitTip() {
  setHidden(firstVisitTip, controlsOnboardingComplete || state !== 'menu' || conditionsBusy
    || preGridRoot.dataset.ready !== 'true');
}
function completeFirstVisit() {
  if (controlsOnboardingComplete) return;
  controlsOnboardingComplete = true;
  confirmControlsOnboarding(storage);
}
get('first-visit-dismiss').addEventListener('click', () => {
  completeFirstVisit();
  updateFirstVisitTip();
  controlsTrigger.focus({preventScroll:true});
});

function openControlsDialog({opener = controlsTrigger} = {}) {
  if (document.querySelector('dialog[open]') || transitioning) return;
  if (audioSettings.open) audioSettings.open = false;
  graphicsSettings.open = false;
  closeOpenPicker(false);
  controlsDialogOpener = opener?.isConnected ? opener : controlsTrigger;
  for (const code of down) if (drivingKeys.has(code)) blockedDrivingKeys.add(code);
  down.clear();
  touch.clear();
  controlsTrigger.setAttribute('aria-expanded', 'true');
  controlsDialog.showModal();
  controlsDialogClose.focus({preventScroll: true});
}

controlsTrigger.addEventListener('click', () => openControlsDialog({opener: controlsTrigger}));
controlsDialogClose.addEventListener('click', () => controlsDialog.close('dismiss'));
controlsDialogAction.addEventListener('click', () => controlsDialog.close('dismiss'));
controlsDialog.addEventListener('click', event => {
  if (event.target === controlsDialog) controlsDialog.close('backdrop');
});
controlsDialog.addEventListener('close', () => {
  controlsTrigger.setAttribute('aria-expanded', 'false');
  down.clear();
  touch.clear();
  const opener = controlsDialogOpener;
  controlsDialogOpener = null;
  if (opener?.isConnected && !opener.hidden) opener.focus({preventScroll: true});
});

function syncSound() {
  setText('sound', sound.enabled ? 'Som: ligado' : 'Som: desligado');
  get('sound').setAttribute('aria-pressed', String(sound.enabled));
}
syncSound();
const audioSettings = get('audio-settings');
const graphicsSettings = document.querySelector('.graphics-settings');
const garagePanels = [get('session-conditions'), get('session-period'), get('session-records')];
const transientPanels = [audioSettings, graphicsSettings, ...garagePanels];
for (const panel of garagePanels) panel.addEventListener('toggle', () => {
  if (state !== 'menu' || !panel.open) return;
  for (const other of transientPanels) if (other !== panel) other.open = false;
});
for (const channel of ['master', 'music', 'song', 'sfx', 'ambient']) {
  const slider = get('volume-' + channel);
  slider.value = sound.settings[channel];
  const level = slider.nextElementSibling;
  const showLevel = () => {
    const percent = Math.round(slider.valueAsNumber * 100) + '%';
    level.textContent = percent;
    slider.setAttribute('aria-valuetext', percent);
  };
  showLevel();
  slider.addEventListener('input', () => {
    sound.configure({[channel]:slider.valueAsNumber});
    showLevel();
  });
}
get('sound').addEventListener('click', () => {
  sound.toggle();
  if (sound.enabled) {
    void sound.activate();
    sound.playUiCue('toggle');
  }
  syncSound();
});
audioSettings.addEventListener('toggle', () => {
  if (audioSettings.open) {
    graphicsSettings.open = false;
    for (const panel of garagePanels) if (state === 'menu') panel.open = false;
    closeOpenPicker(false);
    sound.playUiCue('toggle');
  }
});
graphicsSettings.addEventListener('toggle', () => {
  if (graphicsSettings.open) {
    audioSettings.open = false;
    for (const panel of garagePanels) if (state === 'menu') panel.open = false;
    closeOpenPicker(false);
  } else {
    closeSelectPickers();
  }
});
document.addEventListener('mlr:picker-open', event => {
  audioSettings.open = false;
  if (!graphicsSettings.contains(event.detail ?? null)) graphicsSettings.open = false;
});
document.addEventListener('pointerdown', event => {
  if (audioSettings.open && !audioSettings.contains(event.target)) audioSettings.open = false;
  if (graphicsSettings.open && !graphicsSettings.contains(event.target)
      && !event.target.closest?.('.select-picker-menu')) graphicsSettings.open = false;
  if (state === 'menu') for (const panel of garagePanels) {
    if (panel.open && !panel.contains(event.target)) panel.open = false;
  }
});
get('scene').tabIndex = -1;
function requestLandscapeOnMobile() {
  if (!matchMedia('(pointer: coarse)').matches) return;
  const orientation = screen.orientation;
  if (typeof orientation?.lock !== 'function') return;
  try { void orientation.lock('landscape').catch(() => {}); } catch { /* Portrait gate remains if locking is unavailable. */ }
}
// Transição garagem → pista (Fase 4). Ordem: o painel sai, a câmera aproxima do cockpit, o motor dá partida,
// a imagem passa para a pista com crossfade. Clique, Enter, Esc ou toque pulam direto para a pista. Depois da
// primeira largada da sessão a versão é curta (≤ 0,8 s). Com movimento reduzido, só um fade de 0,3 s.
const FIRST_RACE_KEY = 'mlr.v1.primeira-largada';
let transitioning = false;
let skipTransitionNow = null;
function firstRaceDone() { try { return sessionStorage.getItem(FIRST_RACE_KEY) === '1'; } catch { return false; } }
function markFirstRace() { try { sessionStorage.setItem(FIRST_RACE_KEY, '1'); } catch { /* sem armazenamento: a versão curta só vale nesta aba */ } }
function reducedMotion() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
async function enterTrackSequence() {
  const main = preGridRoot;
  const enteringWorld = world;
  const quick = firstRaceDone();
  const skipped = new Promise(resolve => { skipTransitionNow = resolve; });
  const pause = ms => Promise.race([new Promise(resolve => setTimeout(resolve, ms)), skipped]);
  transitioning = true;
  setConditionsBusy(true);
  main.dataset.leaving = '';
  let approach = null;
  if (reducedMotion()) {
    main.dataset.trackFade = '';
    sound.startEngine();
    await pause(300);
  } else {
    approach = garage?.enterTrack({duration: quick ? .4 : 1.4, depth: .55}) ?? null;
    await pause(quick ? 150 : 900);
    if (world === enteringWorld) sound.startEngine();
    await pause(quick ? 150 : 400);
    if (world === enteringWorld) main.dataset.trackFade = '';
    await pause(quick ? 200 : 350);
  }
  skipTransitionNow = null;
  garage?.finishCamera();
  await approach;
  transitioning = false;
  if (world !== enteringWorld) return;
  if (document.hidden) {
    // Aba escondida no meio da transição: volta ao menu, sem largar o carro sozinho.
    main.removeAttribute('data-leaving');
    main.removeAttribute('data-track-fade');
    garage?.returnTrack({duration: .01});
    get('start').removeAttribute('data-state');
    setConditionsBusy(false);
    return;
  }
  setConditionsBusy(false);
  mode('drive');
  startLights();
  markFirstRace();
}
function skipTransition() { skipTransitionNow?.(); }
window.addEventListener('pointerdown', () => { if (transitioning) skipTransition(); }, true);
// Revelação da garagem na abertura, que começa quando a cena fica pronta. Primeira visita: 2,4 s; depois: 0,9 s.
// Com movimento reduzido, não há movimento de câmera (só o fade do canvas). Clique ou tecla pula para o fim.
const REVEAL_SEEN_KEY = 'mlr.v1.garagem-vista';
function startGarageReveal() {
  if (!garage) return;
  let firstVisit = true;
  try {
    firstVisit = storage?.getItem(REVEAL_SEEN_KEY) !== '1';
    storage?.setItem(REVEAL_SEEN_KEY, '1');
  } catch { /* sem armazenamento: trata como primeira visita */ }
  const reduced = reducedMotion();
  const done = garage.startReveal({duration: reduced ? 0 : firstVisit ? 2.4 : .9});
  preGridRoot.dataset.reveal = reduced ? 'fade' : 'camera';
  const finish = () => {
    window.removeEventListener('pointerdown', finish, true);
    window.removeEventListener('keydown', finish, true);
    garage?.finishCamera();
    delete preGridRoot.dataset.reveal;
  };
  window.addEventListener('pointerdown', finish, true);
  window.addEventListener('keydown', finish, true);
  void done.then(finish);
}
get('start').addEventListener('click', async () => {
  if (conditionsBusy || transitioning || raceStartInProgress) return;
  raceStartInProgress = true;
  try {
    requestLandscapeOnMobile();
    void sound.activate();
    sound.playUiCue('start');
    get('start').dataset.state = 'starting';
    if (state === 'menu' && selectedDefinition.id !== definition.id) {
      if (!await switchTrack(selectedDefinition)) return;
      reset();
      mode('drive');
      startLights();
      return;
    }
    if (state === 'menu') {
      reset();
      if (garage && world) {
        await enterTrackSequence();
        return;
      }
      startLights();
    }
    mode('drive');
  } finally {
    raceStartInProgress = false;
  }
});
get('pause').addEventListener('click', () => mode('pause'));
function updateCameraStatus() {
  const label = frontViewHeld ? 'Frontal (V)' : cameraNames[camera];
  const description = frontViewHeld
    ? 'Visão frontal temporária. Solte V para voltar à câmera ' + cameraNames[camera] + '.'
    : 'Câmera atual: ' + cameraNames[camera] + '. Alternar câmera';
  get('camera').setAttribute('aria-label', description);
  setText('camera-view-name', label);
  document.querySelector('.hud').dataset.camera = frontViewHeld ? 'front' : String(camera);
}
function changeCamera() {
  if (frontViewHeld) return;
  camera = (camera + 1) % cameraNames.length;
  updateCameraStatus();
  snap = true;
}
get('camera').addEventListener('click', () => {
  changeCamera();
  get('scene').focus({preventScroll:true});
});
function hasSessionProgress() {
  return time > 0 || timer.last > 0 || lapSpeeds.length > 0;
}
function performPauseAction(action) {
  if (state !== 'pause' || conditionsBusy) return;
  if (action === 'restart') {
    reset();
    startLights();
    mode('drive');
  } else if (action === 'garage') {
    void returnToGarage();
  }
}
function requestPauseAction(action, opener) {
  if (state !== 'pause' || conditionsBusy) return;
  if (!hasSessionProgress()) {
    performPauseAction(action);
    return;
  }
  if (audioSettings.open) audioSettings.open = false;
  sessionConfirmationOpener = opener;
  sessionConfirmation.dataset.action = action;
  sessionConfirmation.returnValue = '';
  const restart = action === 'restart';
  setText('session-confirmation-kicker', restart ? 'PROGRESSO NÃO SALVO' : definition.name + ' · ' + (wet ? COPY.conditionWet : COPY.conditionDry));
  setText('session-confirm-cancel', restart ? 'Continuar corrida' : 'Ficar na pista');
  setText('session-confirmation-title', restart ? 'Iniciar nova sessão?' : 'Voltar à garagem?');
  setText('session-confirmation-copy', restart
    ? 'Sua posição, tempo e progresso desta corrida serão perdidos.'
    : 'Ao sair da pista, você perde a posição do kart e o tempo da volta em andamento.');
  setText('session-confirm-accept', restart ? 'Nova sessão' : 'Voltar à garagem');
  sessionConfirmation.showModal();
  sessionConfirmCancel.focus({preventScroll: true});
}
get('restart').addEventListener('click', () => requestPauseAction('restart', get('restart')));
get('return-garage').addEventListener('click', () => requestPauseAction('garage', get('return-garage')));
sessionConfirmCancel.addEventListener('click', () => sessionConfirmation.close('cancel'));
sessionConfirmAccept.addEventListener('click', () => {
  const action = sessionConfirmation.dataset.action;
  if (!action) return;
  sessionConfirmation.close('confirm');
  performPauseAction(action);
});
sessionConfirmation.addEventListener('close', () => {
  const opener = sessionConfirmationOpener;
  sessionConfirmationOpener = null;
  delete sessionConfirmation.dataset.action;
  if (sessionConfirmation.returnValue === 'confirm') return;
  if (opener?.isConnected && !opener.hidden) opener.focus({preventScroll: true});
});
// Voltar à garagem sem recarregar: a pista sai com crossfade, a garagem volta por cima e a câmera recua em ~1 s.
// O traçado continua carregado; o recorde do painel é recalculado antes de o menu reaparecer.
async function returnToGarage() {
  const main = preGridRoot;
  const returningWorld = world;
  if (!garage) {
    // Sem garagem na memória (não deveria acontecer depois da inicialização): recarrega como antes.
    saveChoice('track', definition.id);
    rememberConditions();
    location.replace(location.pathname + location.hash);
    return;
  }
  setConditionsBusy(true);
  saveChoice('track', definition.id);
  rememberConditions();
  main.setAttribute('data-pre-grid', '');
  main.dataset.loading = 'true';
  main.dataset.ready = 'true';
  main.dataset.returning = '';
  runGarage(garage);
  const back = garage.returnTrack({duration: reducedMotion() ? .01 : 1});
  await new Promise(resolve => setTimeout(resolve, reducedMotion() ? 0 : 300));
  if (world !== returningWorld) return;
  main.removeAttribute('data-returning');
  main.removeAttribute('data-leaving');
  main.removeAttribute('data-track-fade');
  reset();
  get('start').querySelector('.primary-label').textContent = 'Entrar na pista';
  get('start').removeAttribute('data-state');
  renderRecordPanel();
  setConditionsBusy(false);
  mode('menu');
  await back;
}
const drivingKeys = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
// Enter e a barra de espaço não disparam nada interativo; só o Enter da garagem inicia a pista, e só quando o foco
// não está num controle (o botão mostra o atalho). Durante a transição, Enter, Espaço ou Esc pulam direto para a pista.
function isBareTarget(target) {
  return target === window || target === document.body || target === document.documentElement || target === get('scene') || target === get('garage');
}
function isTextEntryTarget(target) {
  return target instanceof Element && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
}
window.addEventListener('keydown', e => {
  if (photoFraming) {
    if (e.code === 'Escape' && !e.repeat) {
      e.preventDefault();
      closePhotoMode();
    }
    return;
  }
  if (controlsDialog.open) {
    if (drivingKeys.has(e.code)) blockedDrivingKeys.add(e.code);
    return;
  }
  if (sessionConfirmation.open || resultsDialog.open || get('track-dialog').open) return;
  if (transitioning && ['Enter', 'Space', 'Escape'].includes(e.code)) {
    e.preventDefault();
    skipTransition();
    return;
  }
  if (e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.code === 'F1') {
    e.preventDefault();
    if (e.repeat || isTextEntryTarget(e.target) || transitioning || audioSettings.open || graphicsSettings.open
        || document.querySelector('.picker-trigger[aria-expanded="true"]')) return;
    if (state === 'drive') mode('pause');
    if (state === 'menu' || state === 'pause') openControlsDialog({opener: controlsTrigger});
    return;
  }
  if (e.code === 'Enter' && !e.repeat && state === 'menu' && !conditionsBusy && isBareTarget(e.target)
      && !audioSettings.open && !graphicsSettings.open && !document.querySelector('.picker-trigger[aria-expanded="true"]')) {
    e.preventDefault();
    get('start').click();
    return;
  }
  const openSettings = transientPanels.find(panel => panel.open && (state === 'menu' || !garagePanels.includes(panel)));
  if (openSettings && e.code === 'Escape') {
    e.preventDefault();
    openSettings.open = false;
    openSettings.querySelector('summary').focus();
    return;
  }
  if (openSettings && e.target instanceof Node && openSettings.contains(e.target)) return;
  if (e.code === 'Escape' && e.target instanceof Element) {
    const details = e.target.closest('#record-details[open], #medal-details[open]');
    if (details) {
      e.preventDefault();
      details.open = false;
      details.querySelector('summary').focus();
      return;
    }
  }
  if (state === 'drive' && e.code === 'KeyV' && !isTextEntryTarget(e.target)) {
    e.preventDefault();
    if (!frontViewHeld) {
      frontViewHeld = true;
      updateCameraStatus();
      snap = true;
    }
    return;
  }
  if (state === 'drive' && drivingKeys.has(e.code)) {
    e.preventDefault();
    if (!blockedDrivingKeys.has(e.code)) down.add(e.code);
  }
  if (e.repeat) return;
  if (e.code === 'Escape' && state !== 'menu') {
    e.preventDefault();
    mode(state === 'pause' ? 'drive' : 'pause');
  }
  if (state === 'drive' && e.code === 'KeyC') changeCamera();
  if (state === 'drive' && e.code === 'KeyR') reset();
});
window.addEventListener('keyup', e => {
  if (e.code === 'KeyV' && frontViewHeld) {
    frontViewHeld = false;
    updateCameraStatus();
    snap = true;
  }
  down.delete(e.code);
  blockedDrivingKeys.delete(e.code);
});
function autoPause() { if (state === 'drive') mode('pause'); }
window.addEventListener('blur', autoPause);
document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });
for (const button of document.querySelectorAll('[data-key]')) {
  button.addEventListener('pointerdown', e => {
    button.setPointerCapture(e.pointerId);
    touch.set(e.pointerId, button.dataset.key);
  });
  for (const event of ['pointerup','pointercancel','lostpointercapture']) {
    button.addEventListener(event, e => touch.delete(e.pointerId));
  }
}
function readInput() {
  if (performance.now() < countdownUntil) return { throttle:0, brake:0, steer:0 };
  const held = (a, b) => down.has(a) || down.has(b) || [...touch.values()].includes(b);
  const pads = navigator.getGamepads?.() ?? [];
  const pad = Array.from(pads).find(p => p?.mapping === 'standard');
  const stick = pad?.axes[0] ?? 0;
  return {
    throttle: Math.max(Number(held('KeyW','ArrowUp')), pad?.buttons[7]?.value ?? 0),
    brake: Math.max(Number(held('KeyS','ArrowDown')), pad?.buttons[6]?.value ?? 0),
    steer: Number(held('KeyD','ArrowRight')) - Number(held('KeyA','ArrowLeft'))
      || (Math.abs(stick) > .13 ? stick : 0),
  };
}

const map = get('map');
const ctx = map.getContext('2d');
let trackMap = makeTrackMap(track);
let route = new Path2D(trackMap.path);
let finish = trackMap.project(track.checkpoints[0].point);
// Troca de traçado: o cartão e o painel de recorde seguem o traçado escolhido. A escolha é gravada ao sair do seletor.
function updateTrackSelection(nextDefinition, persist = true) {
  selectedDefinition = nextDefinition;
  selectedTrack = makeTrack(nextDefinition);
  trackSelector.setSelected(nextDefinition);
  renderRecordPanel();
  if (persist) saveChoice('track', nextDefinition.id);
}
updateTrackSelection(selectedDefinition, false);
// Pré-carga: ao escolher outro traçado, a pista já começa a carregar na garagem; "Entrar na pista" só fica
// habilitado quando ela está pronta, então a transição nunca espera o carregamento.
function preloadSelectedTrack() {
  if (state !== 'menu' || conditionsBusy || selectedDefinition.id === definition.id) return;
  void switchTrack(selectedDefinition);
}
document.addEventListener('mlr:cue', event => sound.playUiCue(event.detail));
// Painel invisível até o boot preencher o recorde e o traçado (CSS em loading.css): o primeiro quadro visível já tem a altura final.
preGridRoot.dataset.boot = 'ready';
let seenResult = null, seenDiscarded = null, shownSector = null;
let lapNoteAt = null, lapSpeeds = [], lastLapSpeeds = null;
const sectorStatus = get('sector-status');
function renderLapChart() {
  const chart = get('lap-chart');
  if (!lastLapSpeeds || lastLapSpeeds.length < 2) {
    chart.hidden = true;
    return;
  }
  const samples = 120;
  const max = Math.max(...lastLapSpeeds, 1);
  const points = [];
  for (let i = 0; i < samples; i++) {
    const value = lastLapSpeeds[Math.min(lastLapSpeeds.length - 1, Math.floor(i * lastLapSpeeds.length / samples))];
    points.push((i / (samples - 1) * 240).toFixed(1) + ',' + (44 - value / max * 40).toFixed(1));
  }
  get('lap-chart-line').setAttribute('points', points.join(' '));
  setText('lap-chart-caption', COPY.lapChartCaption + ' · máx ' + Math.round(max) + ' km/h');
  chart.hidden = false;
}
function trackLapEvents() {
  const result = timer.lastResult;
  if (result !== seenResult) {
    seenResult = result;
    if (result) {
      lapNoteAt = time;
      lastLapSpeeds = lapSpeeds;
      const saved = persistLap(storage, {track: track.id, wet, period: hour, time: result.time, at: Date.now(), provisional: Boolean(track.approximate)});
      recordsCache = saved.store;
      latestLap = summarizeLap(track, saved.condition, hour, result, saved.previousBest);
      setHidden(resultsTrigger, false);
      if (saved.newBest) pendingNewRecord = true;
      renderRecordPanel();
      renderLapChart();
    }
    lapSpeeds = [];
  }
  if (timer.discarded !== seenDiscarded) {
    seenDiscarded = timer.discarded;
    if (seenDiscarded) lapSpeeds = [];
  }
}
function updateSectorStatus() {
  const split = timer.lastSplit;
  const current = !timer.invalid && split && time - split.at < 3 ? split : null;
  if (current === shownSector) return;
  shownSector = current;
  if (current) {
    sectorStatus.dataset.delta = current.delta < -.005 ? 'faster' : current.delta >= .005 ? 'slower' : 'neutral';
    const [label, sectorTime, delta] = splitFields(current, track.checkpoints.length);
    setText('split-label', label);
    setText('split-time', sectorTime);
    setText('split-delta', delta);
  }
  sectorStatus.hidden = !current;
}
const lapAlert = get('lap-alert');
const finishMarks = lapAlert.querySelector('.finish-marks');
function updateLapAlert(elapsed, discarded) {
  const recent = latestLap && lapNoteAt !== null && time - lapNoteAt < 4;
  const showFinish = recent && (latestLap.newMedal || latestLap.delta !== null);
  const isRecord = timer.record && elapsed !== null && elapsed < 4 && !discarded;
  const kind = discarded || (timer.invalid ? 'invalid' : isRecord ? 'record' : showFinish ? 'finish' : '');
  if (lapAlert.dataset.kind !== kind) {
    lapAlert.dataset.kind = kind;
    const finish = kind === 'finish' || kind === 'record';
    finishMarks.hidden = !(finish && showFinish);
    if (!finishMarks.hidden) {
      get('finish-medal').hidden = !latestLap.newMedal;
      get('finish-delta').hidden = latestLap.delta === null;
      if (latestLap.newMedal) {
        get('finish-tier').dataset.tier = latestLap.medal.id;
        setText('finish-tier', latestLap.medal.name);
      }
      if (latestLap.delta !== null) {
        setText('finish-reference', isRecord ? 'Diferença para o recorde anterior' : 'Diferença para o recorde pessoal');
        setText('finish-gap', formatDelta(latestLap.delta / 1000));
        get('finish-gap').dataset.direction = latestLap.delta < 0 ? 'faster' : latestLap.delta > 0 ? 'slower' : 'equal';
      }
    }
    if (discarded) {
      setText('lap-alert-title', 'Volta descartada');
      setText('lap-alert-detail', discarded === 'off-track' ? 'Saída de pista' : 'Setor não concluído');
    } else if (kind) {
      const invalid = kind === 'invalid';
      setText('lap-alert-title', invalid ? 'Volta inválida' : isRecord ? 'Novo recorde pessoal' : 'Volta concluída');
      setText('lap-alert-detail', invalid ? 'Saída de pista · Cruze a linha para tentar de novo.'
        : format(timer.last));
    }
    lapAlert.hidden = !kind;
  }
  return Boolean(kind);
}
function dashboard(input) {
  trackLapEvents();
  const elapsed = timer.elapsed(time);
  if (hud.hasAttribute('data-awaiting-line') !== (elapsed === null)) {
    hud.toggleAttribute('data-awaiting-line', elapsed === null);
  }
  if (elapsed !== null && !timer.invalid) lapSpeeds.push(kart.speed * 3.6);
  const discarded = timer.discarded && time - timer.discarded.at < 3 ? timer.discarded.reason : null;
  const invalidState = String(timer.invalid);
  if (hud.dataset.invalid !== invalidState) hud.dataset.invalid = invalidState;
  if (hud.dataset.discarded !== String(Boolean(discarded))) hud.dataset.discarded = String(Boolean(discarded));
  updateSectorStatus();
  const lapTime = format(elapsed);
  const alertVisible = updateLapAlert(elapsed, discarded);
  writeHud(setText, hudFields({
    lapTime,
    last: timer.last,
    best: timer.best,
    speedMs: kart.speed,
    status: alertVisible ? '' : hudStatus({
      invalid: timer.invalid, discarded, elapsed, record: timer.record,
    }),
  }, format));
  if (shownThrottle !== input.throttle) {
    shownThrottle = input.throttle;
    throttleMeter.style.scale = shownThrottle + ' 1';
  }
  if (shownBrake !== input.brake) {
    shownBrake = input.brake;
    brakeMeter.style.scale = shownBrake + ' 1';
  }
  ctx.clearRect(0, 0, 256, 151);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#101817da';
  ctx.stroke(route);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#f4f0d6';
  ctx.stroke(route);
  ctx.fillStyle = '#fff';
  ctx.fillRect(finish.x - 4, finish.y - 4, 8, 8);
  ctx.fillStyle = '#ffd433';
  ctx.beginPath();
  const position = trackMap.project(kart);
  ctx.arc(position.x, position.y, 6, 0, Math.PI * 2);
  ctx.fill();
  return lapTime;
}
let previousFrameCpu = 0;
function renderFrame(kart, dt, cameraMode, snap, lapTime, bestLap, photo) {
  const activeWorld = world;
  try {
    activeWorld.render(kart, dt, cameraMode, snap, lapTime, bestLap, photo);
    return world === activeWorld;
  } catch (error) {
    if (activeWorld.capabilities.backend === 'webgpu') {
      nextBackend = 'webgl';
      graphicsRecoveryReason = error.message;
    }
    console.error('Não foi possível desenhar a pista.', error);
    showStartupError(error, true);
    return false;
  }
}
function frame(now) {
  const frameMs = previous ? now - previous : 0;
  const dt = Math.min(.075, frameMs / 1000);
  previous = now;
  if (state === 'drive') {
    const cpuStart = renderQuality.adapting || diagnostics ? performance.now() : 0;
    const input = readInput();
    accumulator += dt;
    while (accumulator >= step) {
      const before = drive(kart, input, track, step, Number(wet));
      time += step;
      timer.update(before, kart, time, step, before.offTrack);
      accumulator -= step;
    }
    sound.update(true, kart.speed, input.throttle, kart.squeal, kart.steer, wet ? 1 : 0);
    const lapTime = dashboard(input);
    if (world && renderFrame(kart, dt, frontViewHeld ? 5 : camera, snap, lapTime, format(timer.best)) && cpuStart) {
      const cpuMs = performance.now() - cpuStart;
      if (diagnostics) diagnostics.record(now, cpuMs, world.graphicsMetrics());
      if (!document.hidden && !conditionsBusy && renderQuality.sample(frameMs, previousFrameCpu)) {
        world.setGraphics(renderQuality.graphics);
        showRenderScale(world.capabilities);
      }
      previousFrameCpu = cpuMs;
    }
    snap = false;
  } else {
    sound.update(false, 0, 0);
    // Pausado, a pista continua visível: segue desenhando enquanto a troca de condição interpola.
    if (world && !conditionsBusy && (snap || world.transitioning)) {
      if (!snap) world.settle(dt);
      renderFrame(kart, 0, camera, snap, format(timer.elapsed(time)), format(timer.best), photoFraming);
      snap = false;
    }
  }
  requestAnimationFrame(frame);
}

function showStartupError(error, deviceLost = false) {
  setConditionsBusy(true);
  closeGarage();
  const previousWorld = world;
  world = null;
  previousWorld?.dispose();
  if (deviceLost) {
    recoverPausedSession ||= state !== 'menu';
    skipTransition();
    controlsDialog.close();
    sessionConfirmation.close();
    resultsDialog.close();
    get('track-dialog').close();
    preGridRoot.setAttribute('data-pre-grid', '');
    for (const attribute of ['data-leaving', 'data-track-fade', 'data-returning']) {
      preGridRoot.removeAttribute(attribute);
    }
    get('start').removeAttribute('data-state');
    setText('start-announce', '');
    mode('menu');
    setText('mode', 'Garagem');
    if (!recoverPausedSession) get('start').querySelector('.primary-label').textContent = 'Entrar na pista';
  }
  setText('track-meta', COPY.sceneInterrupted);
  const graphicsMissing = error instanceof GraphicsUnavailableError;
  const step = COPY.failureStep[activeLoadingStep] ?? COPY.failureStep.webgpu;
  preGridRoot.dataset.error = 'true';
  get('renderer-status').hidden = true;
  get('error-help').hidden = !graphicsMissing;
  get('loading-failure').textContent = deviceLost
    ? (recoverPausedSession ? 'A corrida foi pausada. Tente restaurar a imagem para continuar.'
      : 'Tente restaurar a imagem para continuar.')
    : graphicsMissing ? 'Não dá para abrir a garagem neste navegador.'
      : 'Falhou ao preparar ' + step + '. ' + COPY.failureRetry;
  get('loading-failure').hidden = false;
  get('retry').hidden = false;
  get('reload').hidden = false;
  showLoading(deviceLost ? 'Conexão com a GPU interrompida' : graphicsMissing ? 'Renderização 3D indisponível' : COPY.sceneFailed, true);
  get('loading-track').hidden = true;
  setTech(error?.message ?? '');
  setLoadingStep(deviceLost ? 'webgpu' : activeLoadingStep, 'error');
  get('retry').focus({preventScroll: true});
}

async function startGame({inPlace = false} = {}) {
  if (startupPending) return false;
  startupPending = true;
  racePrepared = false;
  let initializing = true, deviceLoss, backendUsed, fallback;
  let signalLoss;
  const lost = new Promise(resolve => { signalLoss = resolve; });
  const startupProgress = progress => {
    if (!initializing) return;
    if (progress.stage === 'renderer-ready') backendUsed = progress.backend;
    loadingProgress(progress);
    if (simulateLoadFailure && !simulatedFailureSpent && progress.stage === 'scene') {
      simulatedFailureSpent = true;
      throw new Error('Falha simulada na etapa da pista (só em desenvolvimento).');
    }
  };
  try {
    setConditionsBusy(true);
    world = await createWorld(get('scene'), track, {
      onProgress:startupProgress,
      garageCanvas:get('garage'),
      initialHour:hour,
      initialWet:wet,
      initialGraphics:renderQuality.graphics,
      backend:nextBackend,
      onGarageReady:showGarage,
      onDeviceLost(info) {
        deviceLoss = new Error(info.message);
        if (backendUsed === 'webgpu') {
          nextBackend = 'webgl';
          graphicsRecoveryReason = info.message;
        }
        signalLoss();
        if (!initializing) showStartupError(deviceLoss, true);
      },
    });
    if (deviceLoss) throw deviceLoss;
    showLoading('Preparando a pista…');
    await afterPaint();
    if (deviceLoss) throw deviceLoss;
    let preparedHour, preparedWet;
    do {
      preparedHour = hour;
      preparedWet = wet;
      await Promise.race([world.prepareConditions(preparedHour, preparedWet, startupProgress), lost]);
      if (deviceLoss) throw deviceLoss;
    } while (preparedHour !== hour || preparedWet !== wet);
    applyConditions();
    racePrepared = true;
    applyGraphics();
    world.render(kart, 0, camera, true, format(timer.elapsed(time)), format(timer.best));
    snap = false;
    updateTrackSelection(selectedDefinition, false);
    await afterPaint();
    if (deviceLoss) throw deviceLoss;
    initializing = false;
    if (graphicsRecoveryReason && world.capabilities.backend === 'webgl') {
      world.capabilities.fallback = true;
      world.capabilities.fallbackReason = graphicsRecoveryReason;
    }
    const backendName = world.capabilities.backend === 'webgpu' ? 'WebGPU' : 'WebGL 2';
    setText('renderer-name', backendName + ' ativo');
    get('renderer-status').hidden = false;
    if (recoverPausedSession) {
      recoverPausedSession = false;
      stopGarage();
      preGridRoot.removeAttribute('data-pre-grid');
      setConditionsBusy(false);
      mode('pause');
      showMenuReady();
    } else {
      showMenuReady();
      startGarageReveal();
      setConditionsBusy(false);
    }
    const firstLoad = !loopStarted;
    if (firstLoad) {
      loopStarted = true;
      window.addEventListener('resize', () => { snap = true; });
      requestAnimationFrame(frame);
    }
    if (firstLoad && autoStartAfterLoad && state === 'menu' && selectedDefinition.id === definition.id) {
      reset();
      mode('drive');
    }
    preloadConditions();
  } catch (error) {
    initializing = false;
    if (backendUsed === 'webgpu' && !simulateLoadFailure) {
      fallback = true;
      nextBackend = 'webgl';
      graphicsRecoveryReason = error.message;
      closeGarage();
      world?.dispose();
      world = null;
      console.warn('WebGPU interrompido durante a inicialização. Tentando WebGL 2.', error);
    } else if (inPlace && !deviceLoss && !nextBackend) {
      world?.dispose();
      console.warn('Troca de traçado sem recarga falhou; recarregando a página.', error);
      reloadOnTrack(definition.id);
      return false;
    } else {
      showStartupError(error, Boolean(deviceLoss));
      console.error(error);
      return false;
    }
  } finally {
    startupPending = false;
  }
  if (fallback) {
    resetStartupView();
    return startGame({inPlace});
  }
  if (state === 'menu' && selectedDefinition.id !== definition.id) {
    const prepared = await switchTrack(selectedDefinition);
    if (prepared && autoStartAfterLoad && state === 'menu') {
      reset();
      mode('drive');
      startLights();
    }
    return prepared;
  }
  return true;
}

// Uma API diferente precisa de canvas novos, pois o tipo de contexto não pode ser trocado.
function resetStartupView() {
  preGridRoot.dataset.error = 'false';
  get('error-help').hidden = true;
  get('loading-failure').hidden = true;
  get('retry').hidden = true;
  get('reload').hidden = true;
  get('loading-track').hidden = false;
  downloadStartedAt = null;
  showLoading(COPY.webgpuInitializing);
  setTech('');
  for (const name of Object.keys(loadingStepNames)) setLoadingStep(name, 'pending');
  replaceCanvas('scene');
  replaceCanvas('garage');
}
function retryStartup() {
  if (startupPending || preGridRoot.dataset.error !== 'true') return;
  resetStartupView();
  void startGame();
}
get('retry').addEventListener('click', retryStartup);
// Barra parada: sem progresso por 4 s, avisa que ainda está carregando, para nunca ficar sem explicação.
setInterval(() => {
  const loading = preGridRoot.dataset.loading === 'true' && preGridRoot.dataset.ready !== 'true' && preGridRoot.dataset.error !== 'true';
  if (loading && performance.now() - lastLoadingUpdate > 4000) setText('loading-value', COPY.stalled);
}, 1000);

// Pré-carga única, depois do primeiro quadro, só na garagem (a pista não está na tela): compila as seis
// condições para a primeira troca real não travar. Falha só vai para o console.
function preloadConditions() {
  const preloading = world;
  const keepGoing = () => world === preloading && state === 'menu';
  if (!keepGoing()) return;
  afterPaint()
    .then(() => keepGoing() && preloading.preloadConditions(keepGoing))
    .catch(error => console.warn('A pré-carga das condições falhou; segue sem ela.', error));
}

function replaceCanvas(id) {
  const current = get(id);
  const fresh = current.cloneNode(false);
  delete fresh.dataset.engine;
  current.replaceWith(fresh);
}
function reloadOnTrack(id) {
  const url = new URL(location.href);
  url.searchParams.set('track', id);
  url.searchParams.set('start', '1');
  location.replace(url);
}
// Troca de traçado na própria página: descarta a cena anterior e recria os canvas antes de carregar a nova.
async function switchTrack(nextDefinition) {
  if (startupPending) return false;
  setConditionsBusy(true);
  closeGarage();
  saveChoice('track', nextDefinition.id);
  showLoading('Carregando ' + nextDefinition.name + '…');
  world?.dispose();
  world = null;
  replaceCanvas('scene');
  replaceCanvas('garage');
  definition = nextDefinition;
  track = makeTrack(definition);
  timer = makeTimer(track, storage, wet);
  trackMap = makeTrackMap(track);
  route = new Path2D(trackMap.path);
  finish = trackMap.project(track.checkpoints[0].point);
  kart = spawn(track);
  time = 0;
  accumulator = 0;
  seenResult = null;
  seenDiscarded = null;
  lapNoteAt = null;
  lapSpeeds = [];
  lastLapSpeeds = null;
  get('lap-chart').hidden = true;
  downloadStartedAt = null;
  for (const name of Object.keys(loadingStepNames)) setLoadingStep(name, 'pending');
  preGridRoot.dataset.error = 'false';
  get('renderer-status').hidden = true;
  get('error-help').hidden = true;
  get('reload').hidden = true;
  return startGame({inPlace: true});
}

void startGame();
