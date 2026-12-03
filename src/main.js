import { tracks, makeTrack, makeTrackMap, makeTimer } from './track.js';
import { drive, spawn } from './drive.js';
import { createWorld } from './world.js';
import { WebGPUUnavailableError } from './webgpu-renderer.js';
import { makeSound } from './sound.js';
import { times } from './conditions.js';
import { hudFields, hudStatus, writeHud, lapNote, splitNote } from './ui/hud.js';
import { makePicker, closeOpenPicker } from './ui/picker.js';
import { COPY } from './copy.js';
import { choiceKey, choiceLegacyKeys, readStored, writeStored, controlsOnboardingDone, confirmControlsOnboarding } from './storage.js';
import { loadRecords, persistLap, bestOf, countOf, lapsOf } from './records.js';
import { formatLapTime, formatDelta, pluralVoltas } from './track-list.js';
import { createTrackSelector } from './ui/track-selector.js';

const get = id => document.getElementById(id);
const routeParams = new URLSearchParams(location.search);
const requestedTrackId = routeParams.get('track');
const requestedAutoStart = routeParams.get('start') === '1';
// Só em desenvolvimento: ?falha=carregamento força uma falha na etapa da pista, uma vez, para testar o "Tentar de novo".
const simulateLoadFailure = import.meta.env.DEV && routeParams.get('falha') === 'carregamento';
let simulatedFailureSpent = false;
if (location.search) history.replaceState(history.state, '', location.pathname + location.hash);
let storage;
try { storage = window.localStorage; } catch { storage = null; }
const controlsDialog = get('controls-dialog');
const controlsTrigger = get('controls-trigger');
const controlsDialogClose = get('controls-dialog-close');
const controlsDialogAction = get('controls-dialog-action');
const sessionConfirmation = get('session-confirmation');
const sessionConfirmCancel = get('session-confirm-cancel');
const sessionConfirmAccept = get('session-confirm-accept');
let sessionConfirmationOpener = null;
let controlsOnboardingComplete = controlsOnboardingDone(storage);
let controlsDialogOpener = null;
let controlsDialogIsOnboarding = false;
let controlsDialogConfirmed = false;
let onboardingAutoStartPending = false;
let raceStartInProgress = false;
const readChoice = key => readStored(storage, choiceKey(key), choiceLegacyKeys(key));
const saveChoice = (key, value) => writeStored(storage, choiceKey(key), value);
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
const weatherPicker = makePicker(weatherControl), hourPicker = makePicker(hourControl);
const trackSortControl = get('track-sort'), trackSortPicker = makePicker(trackSortControl);
trackSortPicker.set(trackSortControl.value);
function syncPickers() {
  weatherPicker.set(wet ? 'rain' : 'clear');
  hourPicker.set(hour);
}syncPickers();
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
// Contagem da largada no pórtico 3D: 1, 2 e 3 vermelhas, verde (vai) e apagado. Mesmos tempos de antes.
function startLights() {
  countdownUntil = performance.now() + 2700;
  for (const [delay, stage] of [[0, 1], [900, 2], [1800, 3], [2700, 4], [3500, 0]]) {
    setTimeout(() => {
      world?.setStartStage(stage);
      setText('start-announce', COPY.startStage[stage] ?? '');
    }, delay);
  }
}
let world, garage;
let loopStarted = false;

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
}
function stopGarage() { garageToken = null; }
function closeGarage() {
  const preview = garage;
  garage = null;
  garageToken = null;
  preGridRoot.removeAttribute('data-garage-ready');
  preview?.dispose();
}

const format = formatLapTime;
// Painel de recorde na garagem: diz a que traçado e condição se refere, a última volta, a meta e o número de voltas.
let pendingNewRecord = false;
function renderRecordPanel() {
  const store = recordStore();
  const id = selectedDefinition.id;
  const condition = conditionName();
  const label = wet ? COPY.conditionWet : COPY.conditionDry;
  setText('record-title', 'Recorde · ' + selectedDefinition.name + ' · ' + label);
  const best = bestOf(store, id, condition);
  const lastLap = lapsOf(store, id, condition)[0] ?? null;
  const count = countOf(store, id, condition);
  const lastEl = get('record-last'), goalEl = get('record-goal');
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
  setText('conditions-effect', wet ? COPY.effectWet : COPY.effectDry);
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
  world?.clearTireTrail();
  snap = true;
  accumulator = 0;
}
function applyConditions() {
  // Na garagem a pista não aparece: aplica direto, sem transição; com a pista na tela (pausa) interpola.
  world?.setConditions(hour, wet, preGridRoot.hasAttribute('data-pre-grid'));
  garage?.setConditions(hour, wet);
  syncPreGridConditions();
  setText('conditions-hud', periodNames[hour] + ' · ' + (wet ? 'Chuva' : 'Céu aberto'));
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
  else if (stage === 'webgpu-ready') {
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
  if (busy) closeOpenPicker(false);
  get('conditions').setAttribute('aria-busy', String(busy));
  weatherControl.disabled = hourControl.disabled = busy;
  trackControl.disabled = busy || state !== 'menu';
  get('start').disabled = busy;
  get('restart').disabled = busy;
  get('return-garage').disabled = busy;
}
// Troca de clima ou hora sem tela de carregamento e sem bloquear os seletores: o novo alvo substitui
// o anterior e a pista interpola a partir do que está na tela. Os pipelines já vêm da pré-carga.
function changeConditions(nextHour, nextWet) {
  if (!world || (nextHour === hour && nextWet === wet)) {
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
weatherControl.addEventListener('change', () => changeConditions(hour, weatherControl.value === 'rain'));
hourControl.addEventListener('change', () => changeConditions(hourControl.value, wet));
function mode(next) {
  if (next === 'drive' && conditionsBusy) return;
  if (next !== 'drive' && frontViewHeld) {
    frontViewHeld = false;
    updateCameraStatus();
    snap = true;
  }
  state = next;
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

function openControlsDialog({onboarding = false, opener = controlsTrigger} = {}) {
  if (controlsDialog.open || transitioning) return;
  if (audioSettings.open) audioSettings.open = false;
  controlsDialogOpener = opener?.isConnected ? opener : controlsTrigger;
  controlsDialogIsOnboarding = onboarding;
  controlsDialogConfirmed = false;
  for (const code of down) if (drivingKeys.has(code)) blockedDrivingKeys.add(code);
  down.clear();
  touch.clear();
  controlsDialog.dataset.flow = onboarding ? 'onboarding' : 'help';
  get('controls-dialog-kicker').textContent = onboarding ? 'PRIMEIRA LARGADA' : 'GUIA DE PILOTAGEM';
  get('controls-dialog-copy').textContent = onboarding
    ? 'Confira os comandos antes de assumir o kart. Ao confirmar, sua primeira sessão começa.'
    : 'Consulte estes comandos quando quiser na garagem ou durante a pausa.';
  get('controls-dialog-footnote').textContent = onboarding
    ? 'A corrida só começa depois da sua confirmação.'
    : 'O jogo fica pausado enquanto este guia estiver aberto.';
  controlsDialogAction.textContent = onboarding ? 'PRONTO PARA PILOTAR' : 'FECHAR GUIA';
  controlsTrigger.setAttribute('aria-expanded', 'true');
  get('start').setAttribute('aria-expanded', 'true');
  controlsDialog.showModal();
  (onboarding ? controlsDialogAction : controlsDialogClose).focus({preventScroll: true});
}

controlsTrigger.addEventListener('click', () => openControlsDialog({opener: controlsTrigger}));
controlsDialogClose.addEventListener('click', () => controlsDialog.close('dismiss'));
controlsDialogAction.addEventListener('click', () => {
  if (!controlsDialogIsOnboarding) {
    controlsDialog.close('dismiss');
    return;
  }
  if (state !== 'menu' || raceStartInProgress) return;
  controlsDialogConfirmed = true;
  controlsOnboardingComplete = true;
  confirmControlsOnboarding(storage);
  const autoStart = onboardingAutoStartPending;
  onboardingAutoStartPending = false;
  controlsDialog.close('confirmed');
  if (autoStart) {
    reset();
    mode('drive');
  } else {
    get('start').click();
  }
});
controlsDialog.addEventListener('click', event => {
  if (event.target === controlsDialog) controlsDialog.close('backdrop');
});
controlsDialog.addEventListener('close', () => {
  if (controlsDialogIsOnboarding && !controlsDialogConfirmed) onboardingAutoStartPending = false;
  controlsTrigger.setAttribute('aria-expanded', 'false');
  get('start').setAttribute('aria-expanded', 'false');
  down.clear();
  touch.clear();
  const opener = controlsDialogOpener;
  controlsDialogOpener = null;
  controlsDialogIsOnboarding = false;
  controlsDialogConfirmed = false;
  if (opener?.isConnected && !opener.hidden) opener.focus({preventScroll: true});
});

function syncSound() {
  setText('sound', sound.enabled ? 'Som: ligado' : 'Som: desligado');
  get('sound').setAttribute('aria-pressed', String(sound.enabled));
}
syncSound();
const audioSettings = get('audio-settings');
for (const channel of ['master', 'music', 'song', 'sfx', 'ambient']) {
  const slider = get('volume-' + channel);
  slider.value = sound.settings[channel];
  slider.addEventListener('input', () => sound.configure({[channel]:slider.valueAsNumber}));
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
  if (audioSettings.open) sound.playUiCue('toggle');
});
document.addEventListener('pointerdown', event => {
  if (audioSettings.open && !audioSettings.contains(event.target)) audioSettings.open = false;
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
    sound.startEngine();
    await pause(quick ? 150 : 400);
    main.dataset.trackFade = '';
    await pause(quick ? 200 : 350);
  }
  skipTransitionNow = null;
  garage?.finishCamera();
  await approach;
  transitioning = false;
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
  if (state === 'menu' && !controlsOnboardingComplete) {
    openControlsDialog({onboarding: true, opener: get('start')});
    return;
  }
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
      return;
    }
    if (state === 'menu') {
      reset();
      startLights();
      if (garage && world) {
        await enterTrackSequence();
        return;
      }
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
  get('camera').textContent = 'Câmera: ' + label;
  document.querySelector('.hud').dataset.camera = frontViewHeld ? 'front' : String(camera);
}
function changeCamera() {
  if (frontViewHeld) return;
  camera = (camera + 1) % 3;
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
  setText('session-confirmation-title', restart ? 'Iniciar nova sessão?' : 'Voltar à garagem?');
  setText('session-confirmation-copy', restart
    ? 'Sua posição, tempo e progresso desta corrida serão perdidos.'
    : 'Sua posição e o progresso desta corrida serão perdidos ao voltar à garagem.');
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
  if (controlsDialog.open) {
    if (drivingKeys.has(e.code)) blockedDrivingKeys.add(e.code);
    return;
  }
  if (sessionConfirmation.open) return;
  if (transitioning && ['Enter', 'Space', 'Escape'].includes(e.code)) {
    e.preventDefault();
    skipTransition();
    return;
  }
  if (e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.code === 'F1') {
    e.preventDefault();
    if (e.repeat || isTextEntryTarget(e.target) || transitioning || get('track-dialog').open || audioSettings.open
        || document.querySelector('.picker-trigger[aria-expanded="true"]')) return;
    if (state === 'drive') mode('pause');
    if (state === 'menu' || state === 'pause') openControlsDialog({opener: controlsTrigger});
    return;
  }
  if (e.code === 'Enter' && !e.repeat && state === 'menu' && !conditionsBusy && isBareTarget(e.target)
      && !get('track-dialog').open && !audioSettings.open && !document.querySelector('.picker-trigger[aria-expanded="true"]')) {
    e.preventDefault();
    get('start').click();
    return;
  }
  if (audioSettings.open && e.code === 'Escape') {
    e.preventDefault();
    audioSettings.open = false;
    audioSettings.querySelector('summary').focus();
    return;
  }
  if (e.code !== 'Escape' && e.target instanceof Node && audioSettings.contains(e.target)) return;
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
  const held = (a, b) => performance.now() >= countdownUntil && (down.has(a) || down.has(b) || [...touch.values()].includes(b));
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
let seenLast = 0, bestBeforeLap = 0, lapNoteAt = null, lapNoteDelta = null, lapSpeeds = [], lastLapSpeeds = null;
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
  if (timer.last !== seenLast) {
    seenLast = timer.last;
    if (!timer.invalid && timer.last > 0) {
      lapNoteAt = time;
      lapNoteDelta = bestBeforeLap > 0 ? timer.last - bestBeforeLap : null;
      lastLapSpeeds = lapSpeeds.slice();
      const saved = persistLap(storage, {track: track.id, wet, period: hour, time: timer.last, at: Date.now(), provisional: Boolean(track.approximate)});
      recordsCache = saved.store;
      if (saved.newBest) pendingNewRecord = true;
      renderRecordPanel();
      renderLapChart();
    }
    lapSpeeds = [];
  }
  bestBeforeLap = timer.best;
}
function currentLapNote() {
  return lapNoteAt !== null && time - lapNoteAt < 4 ? lapNote(lapNoteDelta) : '';
}
function currentSplitNote() {
  const split = timer.lastSplit;
  return split && time - split.at < 2.5 ? splitNote(split) : '';
}
function dashboard() {
  trackLapEvents();
  const elapsed = timer.elapsed(time);
  if (elapsed !== null) lapSpeeds.push(kart.speed * 3.6);
  hud.dataset.invalid = String(timer.invalid);
  const lapTime = format(elapsed);
  writeHud(setText, hudFields({
    lapTime,
    last: timer.last,
    best: timer.best,
    speedMs: kart.speed,
    status: hudStatus({ invalid: timer.invalid, elapsed, record: timer.record, lapNote: currentLapNote(), splitNote: currentSplitNote() }),
  }, format));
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
function frame(now) {
  const dt = previous ? Math.min(.075, (now - previous) / 1000) : 0;
  previous = now;
  if (state === 'drive') {
    const input = readInput();
    accumulator += dt;
    while (accumulator >= step) {
      const before = drive(kart, input, track, step, Number(wet));
      time += step;
      timer.update(before, kart, time, step, before.offTrack);
      accumulator -= step;
    }
    sound.update(true, kart.speed, input.throttle, kart.squeal, kart.steer, wet ? 1 : 0);
    const lapTime = dashboard();
    world?.render(kart, dt, frontViewHeld ? 3 : camera, snap, lapTime, format(timer.best));
    snap = false;
  } else {
    sound.update(false, 0, 0);
    // Pausado, a pista continua visível: segue desenhando enquanto a troca de condição interpola.
    if (world && !conditionsBusy && (snap || world.transitioning)) {
      if (!snap) world.settle(dt);
      world.render(kart, 0, camera, snap, format(timer.elapsed(time)));
      snap = false;
    }
  }
  requestAnimationFrame(frame);
}

async function startGame({inPlace = false} = {}) {
  let initializing = true;
  const startupProgress = progress => {
    if (initializing) loadingProgress(progress);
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
      onGarageReady:showGarage,
    });
    get('renderer-status').hidden = false;
    showLoading('Preparando a pista…');
    await afterPaint();
    await world.prepareConditions(hour, wet, startupProgress);
    applyConditions();
    world?.render(kart, 0, camera, true);
    snap = false;
    updateTrackSelection(selectedDefinition, false);
    await afterPaint();
    initializing = false;
    showMenuReady();
    startGarageReveal();
    setConditionsBusy(false);
    const firstLoad = !loopStarted;
    if (firstLoad) {
      loopStarted = true;
      window.addEventListener('resize', () => { snap = true; });
      requestAnimationFrame(frame);
    }
    if (firstLoad && autoStartAfterLoad) {
      if (controlsOnboardingComplete) {
        reset();
        mode('drive');
      } else {
        onboardingAutoStartPending = true;
        openControlsDialog({onboarding: true, opener: get('start')});
      }
    }
    preloadConditions();
    return true;
  } catch (error) {
    initializing = false;
    if (inPlace) {
      console.warn('Troca de traçado sem recarga falhou; recarregando a página.', error);
      reloadOnTrack(definition.id);
      return false;
    }
    closeGarage();
    setText('track-meta', COPY.sceneInterrupted);
    // Diz o que falhou (etapa) e oferece "Tentar de novo". O aviso de WebGPU só aparece se o navegador não tiver WebGPU.
    const webgpuMissing = error instanceof WebGPUUnavailableError;
    const step = COPY.failureStep[activeLoadingStep] ?? COPY.failureStep.webgpu;
    preGridRoot.dataset.error = 'true';
    get('error-help').hidden = !webgpuMissing;
    get('loading-failure').textContent = webgpuMissing
      ? 'Não dá para abrir a garagem neste navegador.'
      : 'Falhou ao preparar ' + step + '. ' + COPY.failureRetry;
    get('loading-failure').hidden = false;
    get('retry').hidden = false;
    get('reload').hidden = false;
    showLoading(webgpuMissing ? 'Navegador sem WebGPU' : COPY.sceneFailed, true);
    get('loading-track').hidden = true;
    setTech(error?.message ?? '');
    setLoadingStep(activeLoadingStep, 'error');
    console.error(error);
    return false;
  }
}

// "Tentar de novo" refaz a inicialização na mesma página, com canvas novos (o contexto WebGPU anterior fica preso ao canvas).
function retryStartup() {
  if (preGridRoot.dataset.error !== 'true') return;
  preGridRoot.dataset.error = 'false';
  get('error-help').hidden = true;
  get('loading-failure').hidden = true;
  get('retry').hidden = true;
  get('reload').hidden = true;
  get('loading-track').hidden = false;
  setTech('');
  for (const name of Object.keys(loadingStepNames)) setLoadingStep(name, 'pending');
  replaceCanvas('scene');
  replaceCanvas('garage');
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
  seenLast = 0;
  bestBeforeLap = 0;
  lapNoteAt = null;
  lapNoteDelta = null;
  lapSpeeds = [];
  lastLapSpeeds = null;
  get('lap-chart').hidden = true;
  downloadStartedAt = null;
  for (const name of Object.keys(loadingStepNames)) setLoadingStep(name, 'pending');
  preGridRoot.dataset.error = 'false';
  get('error-help').hidden = true;
  get('reload').hidden = true;
  return startGame({inPlace: true});
}

void startGame();
