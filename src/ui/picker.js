// Seletor customizado (listbox acessível) usado para traçado, clima e período.
// Um seletor aberto por vez: abrir outro fecha o anterior.

let openPicker = null;
// Deixa o som da interface (main.js) responder; só em ação do usuário, nunca em hover ou foco.
const cue = name => document.dispatchEvent(new CustomEvent('mlr:cue', {detail: name}));

// Fechamento programático (ex.: painel ocupado): sem som.
export function closeOpenPicker(restoreFocus = false) {
  openPicker?.close(restoreFocus, true);
}

export function makePicker(trigger) {
  const box = trigger.closest('.picker');
  const card = box.closest('.circuit-card');
  const list = document.getElementById(trigger.getAttribute('aria-controls'));
  const options = [...list.querySelectorAll('[role="option"]')];
  const close = (restoreFocus, silent = false) => {
    if (list.hidden) return;
    list.hidden = true;
    box.classList.remove('is-open');
    card?.classList.remove('picker-open');
    trigger.setAttribute('aria-expanded', 'false');
    if (openPicker?.trigger === trigger) openPicker = null;
    if (restoreFocus) trigger.focus();
    if (!silent) cue('click');
  };
  const open = () => {
    if (trigger.disabled) return;
    const wasOpen = !list.hidden;
    if (!wasOpen) openPicker?.close(false, true);
    list.hidden = false;
    box.classList.add('is-open');
    card?.classList.add('picker-open');
    trigger.setAttribute('aria-expanded', 'true');
    openPicker = {trigger, close};
    document.dispatchEvent(new Event('mlr:picker-open'));
    options.find(option => option.dataset.value === trigger.value)?.focus();
    if (!wasOpen) cue('click');
  };
  const set = (value, notify = false) => {
    const selected = options.find(option => option.dataset.value === value);
    if (!selected) return;
    trigger.value = value;
    trigger.querySelector('.picker-value').textContent = selected.dataset.label;
    for (const option of options) {
      option.setAttribute('aria-selected', String(option === selected));
    }
    if (notify) trigger.dispatchEvent(new Event('change', {bubbles:true}));
  };
  trigger.addEventListener('click', () => list.hidden ? open() : close(true));
  trigger.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open();
    } else if (event.key === 'Escape' && !list.hidden) {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }
  });
  list.addEventListener('keydown', event => {
    const index = options.indexOf(document.activeElement);
    const next = {ArrowDown:(index + 1) % options.length,
      ArrowUp:(index - 1 + options.length) % options.length,
      Home:0, End:options.length - 1}[event.key];
    if (next !== undefined) {
      event.preventDefault();
      options[next].focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === 'Tab') close(false);
  });
  for (const option of options) option.addEventListener('click', () => {
    if (trigger.disabled) return;
    // Escolher fecha em silêncio: o main.js toca 'confirm' ao aplicar a condição.
    close(true, true);
    set(option.dataset.value, true);
  });
  document.addEventListener('pointerdown', event => {
    // Tocar em outro seletor: só o som de abrir dele, sem um segundo clique de fechar este.
    if (!box.contains(event.target)) close(false, Boolean(event.target.closest?.('.picker-trigger')));
  });
  return {set};
}
