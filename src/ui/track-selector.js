// Seletor visual de traçados (Fase 3): um cartão na garagem e um diálogo com grade de traçados.
// Teclado: setas movem o foco, Enter escolhe, Shift+Enter favorita, letras vão para a busca, Esc fecha.
// O diálogo nativo (showModal) prende o foco, deixa o fundo inerte e devolve o foco ao cartão ao fechar.
import { COPY } from '../copy.js';
import { readStored, writeStored, STORAGE_PREFIX } from '../storage.js';
import { bestOf, countOf } from '../records.js';
import { sortTracks, filterTracks, groupOf, formatLapTime, formatMeters, pluralVoltas } from '../track-list.js';

export const FAVORITES_KEY = STORAGE_PREFIX + 'favorites';
export const RECENT_KEY = STORAGE_PREFIX + 'recent';
const RECENT_LIMIT = 5;
const GROUPS = [['original', COPY.groupOriginal], ['venue', COPY.groupVenue]];
// Deixa o som da interface (main.js) responder; só em ação do usuário, nunca em hover, foco ou refresh.
const cue = name => document.dispatchEvent(new CustomEvent('mlr:cue', {detail: name}));

export function createTrackSelector({
  card, dialog, list, search, sort, empty, storage, tracks, mapOf, recordStore, conditionName, onChoose,
}) {
  const byId = new Map(tracks.map(item => [item.id, item]));
  const readIds = key => {
    try {
      const parsed = JSON.parse(readStored(storage, key, []) ?? '[]');
      return Array.isArray(parsed) ? parsed.filter(id => byId.has(id)) : [];
    } catch {
      return [];
    }
  };
  const writeIds = (key, ids) => writeStored(storage, key, JSON.stringify(ids));
  let favorites = readIds(FAVORITES_KEY);
  let recent = readIds(RECENT_KEY);
  const preview = dialog.querySelector('.track-preview');
  const previewPath = preview.querySelector('path');
  const previewFinish = preview.querySelector('circle');
  const previewName = preview.querySelector('strong');
  const previewMeta = preview.querySelector('figcaption span');
  let selected = null;
  let optionSeq = 0;
  let chosen = false;

  // Recorde na condição atual. Traçado provisório não tem recorde; sem volta nesta condição, a marca é "Novo".
  function recordText(item) {
    if (item.approximate) return 'Sem recorde';
    const condition = conditionName();
    const best = bestOf(recordStore(), item.id, condition);
    if (!best) return 'Novo';
    return 'Recorde ' + formatLapTime(best.time) + ' · ' + pluralVoltas(countOf(recordStore(), item.id, condition));
  }
  function metersText(item) {
    if (item.approximate) return formatMeters(null);
    return formatMeters(item.referenceLength ?? mapOf(item).length);
  }

  function showPreview(item) {
    preview.hidden = !item;
    if (!item) return;
    const map = mapOf(item);
    previewPath.setAttribute('d', map.path);
    previewFinish.setAttribute('cx', map.finish.x);
    previewFinish.setAttribute('cy', map.finish.y);
    previewName.textContent = item.name;
    previewMeta.textContent = metersText(item) + ' · ' + recordText(item);
  }

  function renderCard() {
    if (!selected) return;
    card.querySelector('#track-name').textContent = selected.name;
    card.querySelector('#track-meta').textContent = metersText(selected) + ' · ' + (selected.source ? 'Kartódromo Nova Odessa' : 'Traçado original');
    card.querySelector('#track-card-record').textContent = recordText(selected);
    const map = mapOf(selected);
    card.querySelector('#menu-route').setAttribute('d', map.path);
    card.querySelector('#menu-finish').setAttribute('cx', map.finish.x);
    card.querySelector('#menu-finish').setAttribute('cy', map.finish.y);
    card.setAttribute('aria-label', selected.name + '. ' + metersText(selected) + '. ' + recordText(selected) + '. Abrir seletor de traçados');
  }

  function optionFor(item, band) {
    const option = document.createElement('div');
    option.setAttribute('role', 'option');
    option.id = 'track-option-' + (++optionSeq);
    option.dataset.value = item.id;
    option.className = 'track-option';
    option.tabIndex = -1;
    option.setAttribute('aria-selected', String(selected?.id === item.id));
    const favorite = favorites.includes(item.id);
    const label = [item.name, metersText(item), recordText(item), favorite ? 'favorito' : '', item.approximate ? COPY.badgeProvisional : '']
      .filter(Boolean).join(', ');
    option.setAttribute('aria-label', label);
    if (band) option.dataset.band = band;

    const map = mapOf(item);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 256 151');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.classList.add('track-option-map');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', map.path);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '5');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('stroke-linecap', 'round');
    const finish = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    finish.setAttribute('cx', map.finish.x);
    finish.setAttribute('cy', map.finish.y);
    finish.setAttribute('r', '6');
    finish.setAttribute('fill', 'currentColor');
    svg.append(path, finish);

    const copy = document.createElement('span');
    copy.className = 'track-option-copy';
    const name = document.createElement('span');
    name.className = 'track-option-name';
    name.textContent = item.name;
    if (item.approximate) {
      const badge = document.createElement('em');
      badge.className = 'badge';
      badge.textContent = COPY.badgeProvisional;
      name.append(' ', badge);
    }
    const meta = document.createElement('span');
    meta.className = 'track-option-meta';
    meta.textContent = metersText(item);
    const rec = document.createElement('span');
    rec.className = 'track-option-record';
    rec.textContent = recordText(item);
    copy.append(name, meta, rec);

    const star = document.createElement('span');
    star.className = 'track-option-fav';
    star.setAttribute('aria-hidden', 'true');
    star.dataset.on = String(favorite);
    star.textContent = favorite ? '★' : '☆';
    star.addEventListener('click', event => {
      event.stopPropagation();
      toggleFavorite(item);
    });

    option.append(svg, copy, star);
    option.addEventListener('click', () => choose(item));
    return option;
  }

  function groupNode(title, items, band) {
    const id = 'track-group-' + (++optionSeq);
    const group = document.createElement('div');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-labelledby', id);
    group.className = 'track-group' + (band ? ' track-band' : '');
    const heading = document.createElement('p');
    heading.id = id;
    heading.className = 'track-group-title';
    heading.textContent = title;
    const grid = document.createElement('div');
    grid.className = 'track-grid';
    grid.append(...items.map(item => optionFor(item, band)));
    group.append(heading, grid);
    return group;
  }

  // Monta a lista: faixas de favoritos e recentes (só sem busca) e depois os grupos por kartódromo.
  function render() {
    const term = search.value;
    const by = sort.value;
    const timeOf = item => bestOf(recordStore(), item.id, conditionName())?.time ?? null;
    const matches = filterTracks(tracks, term);
    const nodes = [];
    if (!term.trim()) {
      const favs = favorites.map(id => byId.get(id));
      if (favs.length) nodes.push(groupNode('Favoritos', favs, 'favorites'));
      const recents = recent.map(id => byId.get(id)).filter(Boolean);
      if (recents.length) nodes.push(groupNode('Recentes', recents, 'recent'));
    }
    for (const [key, title] of GROUPS) {
      const items = sortTracks(matches.filter(item => groupOf(item) === key), by, timeOf);
      if (items.length) nodes.push(groupNode(title, items, null));
    }
    list.replaceChildren(...nodes);
    const found = matches.length > 0;
    empty.hidden = found;
    empty.textContent = 'Nenhum traçado com “' + term.trim() + '”. Tente outro nome ou limpe a busca.';
    const active = list.querySelector('[aria-selected="true"]') ?? list.querySelector('[role="option"]');
    setRoving(active);
    showPreview(active && byId.get(active.dataset.value));
  }

  function options() {
    return [...list.querySelectorAll('[role="option"]')];
  }

  // Foco com tabindex só no item ativo (roving tabindex).
  function setRoving(target) {
    for (const option of options()) option.tabIndex = -1;
    if (target) target.tabIndex = 0;
  }

  function focusOption(option) {
    if (!option) return;
    setRoving(option);
    option.focus();
    option.scrollIntoView({block: 'nearest'});
  }

  function nearestVertical(current, direction) {
    const rect = current.getBoundingClientRect();
    let best = null;
    let bestScore = Infinity;
    for (const option of options()) {
      if (option === current || option.offsetParent === null) continue;
      const box = option.getBoundingClientRect();
      const rowDelta = direction > 0 ? box.top - rect.top : rect.top - box.top;
      if (rowDelta < 4) continue;
      const score = rowDelta * 10 + Math.abs(box.left - rect.left);
      if (score < bestScore) {
        bestScore = score;
        best = option;
      }
    }
    return best;
  }

  function toggleFavorite(item) {
    const focused = document.activeElement?.dataset?.value;
    favorites = favorites.includes(item.id) ? favorites.filter(id => id !== item.id) : [...favorites, item.id];
    writeIds(FAVORITES_KEY, favorites);
    cue('favorite');
    render();
    const again = options().find(option => option.dataset.value === (focused ?? item.id));
    focusOption(again);
  }

  function choose(item) {
    recent = [item.id, ...recent.filter(id => id !== item.id)].slice(0, RECENT_LIMIT);
    writeIds(RECENT_KEY, recent);
    cue('confirm');
    chosen = true;
    dialog.close();
    onChoose(item);
  }

  function open() {
    if (card.disabled || dialog.open) return;
    search.value = '';
    card.setAttribute('aria-expanded', 'true');
    render();
    dialog.showModal();
    search.focus();
    cue('click');
  }

  dialog.addEventListener('close', () => {
    card.setAttribute('aria-expanded', 'false');
    card.focus();
    // Depois de escolher, o 'confirm' já marcou o fechamento.
    if (!chosen) cue('click');
    chosen = false;
  });
  // Clique no fundo (fora do corpo do diálogo) fecha.
  dialog.addEventListener('click', event => {
    const box = dialog.getBoundingClientRect();
    const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) dialog.close();
  });
  card.addEventListener('click', open);
  dialog.querySelector('#track-dialog-close').addEventListener('click', () => dialog.close());

  function previewOption(event) {
    const option = event.target.closest('[role="option"]');
    if (!option || option.contains(event.relatedTarget)) return;
    showPreview(byId.get(option.dataset.value));
  }
  list.addEventListener('pointerover', previewOption);
  list.addEventListener('focusin', previewOption);
  search.addEventListener('input', render);
  sort.addEventListener('change', render);
  search.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusOption(options()[0]);
    } else if (event.key === 'Enter') {
      // Enter na busca escolhe o primeiro resultado visível.
      const first = options()[0];
      if (first) {
        event.preventDefault();
        choose(byId.get(first.dataset.value));
      }
    }
  });
  list.addEventListener('keydown', event => {
    const current = document.activeElement;
    if (!current || current.getAttribute('role') !== 'option') return;
    const all = options();
    const index = all.indexOf(current);
    const item = byId.get(current.dataset.value);
    const moves = {
      ArrowRight: () => all[index + 1],
      ArrowLeft: () => all[index - 1],
      ArrowDown: () => nearestVertical(current, 1),
      ArrowUp: () => nearestVertical(current, -1),
      Home: () => all[0],
      End: () => all.at(-1),
    };
    if (moves[event.key]) {
      event.preventDefault();
      focusOption(moves[event.key]());
    } else if (event.key === 'Enter' && event.shiftKey) {
      event.preventDefault();
      toggleFavorite(item);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose(item);
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // Letras e números vão para a busca, como pede o seletor aberto.
      event.preventDefault();
      search.value += event.key;
      search.focus();
      render();
    } else if (event.key === 'Backspace') {
      event.preventDefault();
      search.focus();
    }
  });

  function setSelected(item) {
    selected = item;
    renderCard();
    for (const option of options()) option.setAttribute('aria-selected', String(option.dataset.value === item.id));
  }

  return {
    setSelected,
    refresh() {
      renderCard();
      if (dialog.open) render();
    },
    open,
  };
}
