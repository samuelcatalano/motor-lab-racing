import { tracks, makeTrack, makeTrackMap, makeTimer } from './track.js';
import { drive, spawn } from './drive.js';
import { createWorld } from './world.js';
import { WebGPUUnavailableError } from './webgpu-renderer.js';
import { makeSound } from './sound.js';
import { times } from './conditions.js';
import { hudFields, hudStatus, writeHud, lapNote, splitNote } from './ui/hud.js';
import { makePicker, closeOpenPicker } from './ui/picker.js';
import { COPY } from './copy.js';
import { choiceKey, choiceLegacyKeys, readStored, writeStored, readHistory, appendHistory } from './storage.js';

const get = id => document.getElementById(id);
const routeParams = new URLSearchParams(location.search);
const requestedTrackId = routeParams.get('track');
const requestedAutoStart = routeParams.get('start') === '1';
if (location.search) history.replaceState(history.state, '', location.pathname + location.hash);
let storage;
try { storage = window.localStorage; } catch { storage = null; }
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
const loadingStepNames = {webgpu:'WebGPU', models:'kart e piloto', track:'pista'};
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
  sound.setWeather(nextWet);
}
syncPreGridConditions();
let conditionsBusy = true;
const trackControl = get('track-select');
const trackOptions = get('track-options');
const trackSearch = get('track-search');
const normalizeText = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function trackOption(item) {
  const option = document.createElement('button');
  option.type = 'button';
  option.setAttribute('role', 'option');
  option.dataset.value = item.id;
  option.dataset.label = item.name;
  option.dataset.search = normalizeText(item.name);
  option.setAttribute('aria-selected', String(item.id === definition.id));
  option.tabIndex = -1;
  const name = document.createElement('span');
  name.textContent = item.name;
  if (item.approximate) {
    const badge = document.createElement('em');
    badge.className = 'badge';
    badge.textContent = COPY.badgeProvisional;
    name.append(' ', badge);
  }
  const detail = document.createElement('small');
  detail.textContent = item.source
    ? item.referenceLength ? 'Nova Odessa - ' + item.referenceLength + ' m' : 'Nova Odessa - metragem não publicada'
    : item.referenceLength ? item.referenceLength + ' m' : COPY.groupOriginal;
  option.append(name, detail);
  return option;
}
{
  const groupOf = item => item.source ? 'venue' : 'original';
  const labels = {original: COPY.groupOriginal, venue: COPY.groupVenue};
  const groups = ['original', 'venue'].filter(group => tracks.some(item => groupOf(item) === group));
  const nodes = [];
  for (const group of groups) {
    if (groups.length > 1) {
      const header = document.createElement('p');
      header.className = 'option-group';
      header.setAttribute('role', 'presentation');
      header.textContent = labels[group];
      nodes.push(header);
    }
    for (const item of tracks.filter(entry => groupOf(entry) === group)) nodes.push(trackOption(item));
  }
  trackOptions.replaceChildren(...nodes);
}
trackSearch.placeholder = COPY.searchTrack;
trackSearch.hidden = tracks.length <= 12;
trackSearch.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeOpenPicker(true);
  }
});
trackSearch.addEventListener('input', () => {
  const term = normalizeText(trackSearch.value.trim());
  for (const option of trackOptions.querySelectorAll('[role="option"]')) {
    option.hidden = Boolean(term) && !option.dataset.search.includes(term);
  }
  for (const header of trackOptions.querySelectorAll('.option-group')) {
    let next = header.nextElementSibling;
    let visible = false;
    while (next && next.getAttribute('role') === 'option') {
      if (!next.hidden) visible = true;
      next = next.nextElementSibling;
    }
    header.hidden = !visible;
  }
});
const trackPicker = makePicker(trackControl);
const weatherPicker = makePicker(weatherControl), hourPicker = makePicker(hourControl);
function syncPickers() {
  weatherPicker.set(wet ? 'rain' : 'clear');
  hourPicker.set(hour);
  trackPicker.set(selectedDefinition.id);
}
syncPickers();
let kart = spawn(track), camera = 0, time = 0, accumulator = 0;
let state = 'menu', previous = 0, snap = true;
const down = new Set();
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

function showGarage(preview) {
  garage = preview;
  preGridRoot.dataset.garageReady = 'true';
  function animate(now) {
    if (garage !== preview) return;
    try {
      preview.render(now);
    } catch (error) {
      closeGarage();
      console.warn('A prévia da garagem foi interrompida', error);
      return;
    }
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
}

function closeGarage() {
  const preview = garage;
  garage = null;
  preGridRoot.removeAttribute('data-garage-ready');
  preview?.dispose();
}

const format = value => {
  if (value === null || value === 0) return '—';
  const ms = Math.max(0, Math.floor(value * 1000));
  return String(Math.floor(ms / 60000)).padStart(2, '0') + ':'
    + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.'
    + String(ms % 1000).padStart(3, '0');
};
function setRecord(value) {
  get('menu-best').dataset.kind = /^\d/.test(value) ? 'time' : 'note';
  setText('menu-best', value);
  setText('record-label', wet ? COPY.recordLabelWet : COPY.recordLabel);
  setText('conditions-effect', wet ? COPY.effectWet : COPY.effectDry);
  const laps = readHistory(storage).length;
  setText('history-count', laps ? laps + ' ' + COPY.historyCount : '');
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
  world?.setConditions(hour, wet);
  garage?.setConditions(hour, wet);
  syncPreGridConditions();
  setText('conditions-hud', periodNames[hour] + ' · ' + (wet ? 'Chuva' : 'Céu aberto'));
  const selectedBest = makeTimer(selectedTrack, storage, wet).best;
  setRecord(selectedTrack.approximate ? COPY.provisionalRecord : selectedBest ? format(selectedBest) : COPY.noRecord);
  snap = true;
}
function rememberConditions() {
  saveChoice('weather', wet ? 'rain' : 'clear');
  saveChoice('period', hour);
}
const afterPaint = () => new Promise(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(resolve)));
function updateLoading(message, {error = false, progress = null, detail = ''} = {}) {
  const status = get('loading-status');
  const track = get('loading-track');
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
function loadingProgress({stage, loaded, total, progress}, preparing = 'Preparando cena') {
  if (stage === 'assets') updateLoading(COPY.loadingAssets + ': ' + loaded + ' de ' + total);
  else if (stage === 'kart-download') {
    setLoadingStep('models', 'active');
    if (downloadStartedAt === null) downloadStartedAt = performance.now();
    const seconds = (performance.now() - downloadStartedAt) / 1000;
    const rate = seconds > 0.2 ? loaded / seconds : 0;
    const eta = total > 0 && rate > 0 ? Math.ceil((total - loaded) / rate) : 0;
    const detail = (total > 0 ? Math.round(loaded / total * 100) + '%' : megabytes(loaded) + ' MB') + (eta > 0 ? ' · cerca de ' + eta + ' s' : '');
    updateLoading(total > 0
      ? COPY.downloadingKart + ' · ' + megabytes(loaded) + ' / ' + megabytes(total) + ' MB'
      : COPY.downloadingKart + ' · ' + megabytes(loaded) + ' MB',
    {progress:total > 0 ? loaded / total * 100 : null, detail});
  }
  else if (stage === 'kart-parse') {
    setLoadingStep('models', 'active');
    updateLoading('Montando modelo 3D…');
  }
  else if (stage === 'renderer') {
    setLoadingStep('webgpu', 'active');
    updateLoading('Inicializando WebGPU…');
  }
  else if (stage === 'webgpu-ready') {
    setLoadingStep('webgpu', 'complete');
    updateLoading('WebGPU pronto. Carregando o kart…');
  }
  else if (stage === 'models-ready') {
    setLoadingStep('models', 'complete');
    updateLoading('Kart e piloto carregados. Preparando pista…');
  }
  else if (stage === 'scene') {
    setLoadingStep('webgpu', 'complete');
    setLoadingStep('models', 'complete');
    setLoadingStep('track', 'active');
    updateLoading('Montando circuito…');
  }
  else if (stage === 'pipelines') {
    setLoadingStep('track', 'active');
    updateLoading(Number.isFinite(progress) && Number.isFinite(total)
    ? preparing + ' · ' + progress + ' de ' + total + ' pipelines' : preparing + '…',
    {progress:Number.isFinite(progress) && Number.isFinite(total) && total > 0
      ? progress / total * 100 : null,
    detail:Number.isFinite(progress) && Number.isFinite(total) && total > 0
      ? Math.round(progress / total * 100) + '%' : ''});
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
async function changeConditions(nextHour, nextWet, preparing) {
  syncPickers();
  if (!world || conditionsBusy || (nextHour === hour && nextWet === wet)) return;
  sound.playUiCue('select');
  const previous = {hour, wet, kart, timer};
  const weatherChanged = nextWet !== wet;
  const candidateKart = weatherChanged ? spawn(track) : kart;
  const focusedControl = document.activeElement;
  setConditionsBusy(true);
  preGridRoot.toggleAttribute('data-refreshing', true);
  showLoading(preparing + '…');
  weatherPicker.set(nextWet ? 'rain' : 'clear');
  hourPicker.set(nextHour);
  syncPreGridConditions(nextWet, nextHour);
  garage?.setConditions(nextHour, nextWet);
  try {
    await afterPaint();
    await world.prepareConditions(nextHour, nextWet, progress => loadingProgress(progress, preparing), {
      kart:candidateKart, mode:camera, lapTime:weatherChanged ? '—' : format(timer.elapsed(time)),
      bestLap:format(timer.best),
    });
    hour = nextHour;
    wet = nextWet;
    if (weatherChanged) {
      timer = makeTimer(track, storage, wet);
      reset(candidateKart);
    }
    applyConditions();
    world?.render(kart, 0, camera, true, format(timer.elapsed(time)));
    snap = false;
    syncPickers();
    rememberConditions();
    sound.playUiCue('confirm');
    await afterPaint();
    showMenuReady();
  } catch (error) {
    ({hour, wet, kart, timer} = previous);
    applyConditions();
    syncPickers();
    try {
      world?.render(kart, 0, camera, true, format(timer.elapsed(time)), format(timer.best));
      snap = false;
    } catch (restoreError) {
      console.error('Não foi possível redesenhar a condição anterior', restoreError);
    }
    showLoading('Não foi possível preparar a condição. A seleção anterior foi mantida. Tente novamente.', true);
    document.querySelector('main').dataset.ready = 'true';
    setLoadingStep('track', 'complete');
    get('loading-track').hidden = true;
    console.error(error);
  } finally {
    preGridRoot.removeAttribute('data-refreshing');
    setConditionsBusy(false);
    if ((focusedControl === weatherControl || focusedControl === hourControl) &&
        document.activeElement === document.body) focusedControl.focus({preventScroll:true});
  }
}
weatherControl.addEventListener('change', () => {
  const rain = weatherControl.value === 'rain';
  void changeConditions(hour, rain, rain ? 'Preparando chuva' : 'Preparando pista seca');
});
hourControl.addEventListener('change', () => {
  void changeConditions(hourControl.value, wet, 'Preparando iluminação');
});
function mode(next) {
  if (next === 'drive' && conditionsBusy) return;
  state = next;
  document.querySelector('main').dataset.mode = next;
  trackControl.disabled = next !== 'menu' || conditionsBusy;
  sound.setMode(next);
  const playing = next === 'drive';
  if (playing) {
    const main = document.querySelector('main');
    if (main.hasAttribute('data-pre-grid')) {
      world?.render(kart, 0, camera, true);
      closeGarage();
      main.removeAttribute('data-pre-grid');
    }
    main.removeAttribute('data-loading');
    main.removeAttribute('data-ready');
    get('loading-status').hidden = true;
  }
  down.clear();
  touch.clear();
  accumulator = 0;
  get('menu').hidden = playing;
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
    setRecord(timer.best ? format(timer.best) : COPY.noRecord);
    get('start').focus();
  } else if (playing) {
    get('scene').focus({preventScroll:true});
  }
}
function syncSound() {
  setText('sound', sound.enabled ? 'Som: ligado' : 'Som: desligado');
  get('sound').setAttribute('aria-pressed', String(sound.enabled));
}
syncSound();
const audioSettings = get('audio-settings');
for (const channel of ['master', 'music', 'sfx', 'ambient']) {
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
get('start').addEventListener('click', async () => {
  if (conditionsBusy) return;
  requestLandscapeOnMobile();
  void sound.activate();
  sound.playUiCue('start');
  if (state === 'menu' && selectedDefinition.id !== definition.id) {
    if (!await switchTrack(selectedDefinition)) return;
    reset();
    mode('drive');
    return;
  }
  if (state === 'menu') {
    reset();
    startLights();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setConditionsBusy(true);
      // Garage pushes in first (~500 ms); the shutter starts at 330 ms so it is fully closed as the track swaps in.
      const pushed = garage?.enterTrack();
      await new Promise(resolve => setTimeout(resolve, pushed ? 330 : 0));
      preGridRoot.setAttribute('data-entering', '');
      await Promise.all([pushed, new Promise(resolve => setTimeout(resolve, 175))]);
      setConditionsBusy(false);
      setTimeout(() => preGridRoot.removeAttribute('data-entering'), 225);
      if (document.hidden || !document.hasFocus()) return;
    }
  }
  mode('drive');
});
get('pause').addEventListener('click', () => mode('pause'));
function changeCamera() {
  camera = (camera + 1) % 3;
  const names = ['Traseira próxima', 'Traseira ampla', 'Visão do piloto'];
  get('camera').setAttribute('aria-label', 'Câmera atual: ' + names[camera] + '. Alternar câmera');
  get('camera').textContent = 'Câmera: ' + names[camera];
  document.querySelector('.hud').dataset.camera = String(camera);
  snap = true;
}
get('camera').addEventListener('click', () => {
  changeCamera();
  get('scene').focus({preventScroll:true});
});
get('restart').addEventListener('click', () => {
  if (conditionsBusy) return;
  reset();
  startLights();
  mode('drive');
});
get('return-garage').addEventListener('click', () => {
  if (conditionsBusy) return;
  saveChoice('track', definition.id);
  rememberConditions();
  location.replace(location.pathname + location.hash);
});
const drivingKeys = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
window.addEventListener('keydown', e => {
  if (e.altKey || e.metaKey || e.ctrlKey) return;
  if (audioSettings.open && e.code === 'Escape') {
    e.preventDefault();
    audioSettings.open = false;
    audioSettings.querySelector('summary').focus();
    return;
  }
  if (e.code !== 'Escape' && audioSettings.contains(e.target)) return;
  if (state === 'drive' && drivingKeys.has(e.code)) {
    e.preventDefault();
    down.add(e.code);
  }
  if (e.repeat) return;
  if (e.code === 'Escape' && state !== 'menu') {
    e.preventDefault();
    mode(state === 'pause' ? 'drive' : 'pause');
  }
  if (state === 'drive' && e.code === 'KeyC') changeCamera();
  if (state === 'drive' && e.code === 'KeyR') reset();
});
window.addEventListener('keyup', e => down.delete(e.code));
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
const menuRoute = get('menu-route');
const menuFinish = get('menu-finish');
function updateTrackSelection(nextDefinition, persist = true) {
  selectedDefinition = nextDefinition;
  selectedTrack = makeTrack(nextDefinition);
  trackPicker.set(nextDefinition.id);
  setText('summary', nextDefinition.approximate
    ? 'Traçado provisório de Nova Odessa · metragem não publicada'
    : nextDefinition.referenceLength
      ? 'Contra o relógio · Nova Odessa - ' + Math.round(selectedTrack.length) + ' m · sentido horário'
      : 'Contra o relógio · ' + Math.round(selectedTrack.length) + ' m de circuito · sessão solo');
  const best = makeTimer(selectedTrack, storage, wet).best;
  setRecord(selectedTrack.approximate ? COPY.provisionalRecord : best ? format(best) : COPY.noRecord);
  const selectedMap = makeTrackMap(selectedTrack);
  const selectedFinish = selectedMap.project(selectedTrack.checkpoints[0].point);
  menuRoute.setAttribute('d', selectedMap.path);
  menuFinish.setAttribute('cx', selectedFinish.x);
  menuFinish.setAttribute('cy', selectedFinish.y);
  get('menu-map').setAttribute('aria-label', 'Traçado do circuito ' + nextDefinition.name);
  if (persist) saveChoice('track', nextDefinition.id);
}
trackControl.addEventListener('change', () => {
  const next = tracks.find(item => item.id === trackControl.value);
  if (next) updateTrackSelection(next);
});
updateTrackSelection(selectedDefinition, false);
// O mapa fica centralizado na altura do seletor de traçado. O CSS não alcança o seletor (ele está dentro do bloco
// de texto), então mede e ajusta a margem; roda de novo quando o bloco muda de tamanho.
const menuMap = get('menu-map');
function alignMenuMap() {
  menuMap.style.marginTop = '0px';
  const select = trackControl.getBoundingClientRect(), map = menuMap.getBoundingClientRect();
  menuMap.style.marginTop = Math.max(0, select.top + select.height / 2 - (map.top + map.height / 2)) + 'px';
}
const observer = new ResizeObserver(alignMenuMap);
observer.observe(trackControl);
observer.observe(menuMap);
window.addEventListener('resize', alignMenuMap);
alignMenuMap();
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
      appendHistory(storage, {track: track.id, wet, time: Number(timer.last.toFixed(3)), at: Date.now()});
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
    world?.render(kart, dt, camera, snap, lapTime, format(timer.best));
    snap = false;
  } else {
    sound.update(false, 0, 0);
    if (snap && !conditionsBusy) {
      world?.render(kart, 0, camera, true, format(timer.elapsed(time)));
      snap = false;
    }
  }
  requestAnimationFrame(frame);
}

async function startGame({inPlace = false} = {}) {
  let initializing = true;
  const startupProgress = progress => {
    if (initializing) loadingProgress(progress);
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
    showLoading('Preparando cena…');
    await afterPaint();
    await world.prepareConditions(hour, wet, startupProgress);
    applyConditions();
    world?.render(kart, 0, camera, true);
    snap = false;
    updateTrackSelection(selectedDefinition, false);
    await afterPaint();
    initializing = false;
    showMenuReady();
    setConditionsBusy(false);
    const firstLoad = !loopStarted;
    if (firstLoad) {
      loopStarted = true;
      window.addEventListener('resize', () => { snap = true; });
      requestAnimationFrame(frame);
    }
    if (firstLoad && autoStartAfterLoad) {
      reset();
      mode('drive');
    }
    return true;
  } catch (error) {
    initializing = false;
    if (inPlace) {
      console.warn('Troca de traçado sem recarga falhou; recarregando a página.', error);
      reloadOnTrack(definition.id);
      return false;
    }
    closeGarage();
    setText('summary', COPY.sceneInterrupted);
    get('reload').hidden = false;
    preGridRoot.dataset.error = 'true';
    get('error-help').hidden = false;
    showLoading(error instanceof WebGPUUnavailableError
      ? error.message
      : COPY.sceneFailed, true);
    get('loading-track').hidden = true;
    setLoadingStep(activeLoadingStep, 'error');
    console.error(error);
    return false;
  }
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
