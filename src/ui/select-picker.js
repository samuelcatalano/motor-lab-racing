// Native select adapter that keeps existing form/state listeners while presenting
// the same keyboard-friendly custom listbox used by the track and condition pickers.
import { closeOpenPicker } from './picker.js';

let openPicker = null;

export function closeSelectPickers() {
  openPicker?.close();
}

export function makeSelectPicker(select) {
  const id = select.id + '-custom';
  const label = [...document.querySelectorAll('label[for]')].find(item => item.htmlFor === select.id);
  const wrapper = document.createElement('div');
  wrapper.className = 'picker select-picker';

  const trigger = document.createElement('button');
  trigger.id = id + '-trigger';
  trigger.className = 'picker-trigger';
  trigger.type = 'button';
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', id + '-options');
  if (label) {
    if (!label.id) label.id = id + '-label';
    trigger.setAttribute('aria-labelledby', label.id);
    label.htmlFor = trigger.id;
  }

  const value = document.createElement('span');
  value.className = 'picker-value';
  const arrow = document.createElement('span');
  arrow.className = 'picker-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  trigger.append(value, arrow);

  const list = document.createElement('div');
  list.id = id + '-options';
  list.className = 'picker-options';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-labelledby', label?.id ?? trigger.id);
  list.hidden = true;

  const options = [...select.options].map((source, index) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.setAttribute('role', 'option');
    option.dataset.value = source.value;
    option.disabled = source.disabled;
    const [title, description] = source.textContent.split(/\s+·\s+/, 2);
    const strong = document.createElement('strong');
    strong.textContent = title;
    option.append(strong);
    if (description) {
      const small = document.createElement('small');
      small.textContent = description;
      option.append(small);
    }
    option.setAttribute('aria-selected', 'false');
    option.id = id + '-option-' + index;
    list.append(option);
    return option;
  });

  select.before(wrapper);
  wrapper.append(trigger, list, select);
  select.classList.add('select-picker-native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');

  const selectedOption = () => options.find(option => option.dataset.value === select.value);
  const sync = () => {
    const selected = selectedOption();
    if (selected) {
      value.textContent = selected.querySelector('strong').textContent;
      for (const option of options) option.setAttribute('aria-selected', String(option === selected));
    }
    trigger.disabled = select.disabled;
  };
  let place = null;
  const close = (restoreFocus = false) => {
    if (list.hidden) return;
    list.hidden = true;
    wrapper.classList.remove('is-open');
    list.classList.remove('select-picker-menu');
    wrapper.append(list);
    trigger.setAttribute('aria-expanded', 'false');
    if (openPicker?.trigger === trigger) openPicker = null;
    if (place) {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      place = null;
    }
    if (restoreFocus) trigger.focus();
  };
  const open = () => {
    if (trigger.disabled) return;
    closeOpenPicker(false);
    openPicker?.close();
    list.hidden = false;
    wrapper.classList.add('is-open');
    list.classList.add('select-picker-menu');
    document.body.append(list);
    place = () => {
      const rect = trigger.getBoundingClientRect();
      const inset = 8;
      const gap = 4;
      const width = Math.min(rect.width, innerWidth - 2 * inset);
      const maxHeight = 275;
      const height = Math.min(maxHeight, options.length * 55 + 12);
      const below = innerHeight - rect.bottom - gap - inset;
      const above = rect.top - gap - inset;
      const opensAbove = below < height && above > below;
      list.style.position = 'fixed';
      list.style.left = Math.max(inset, Math.min(rect.left, innerWidth - width - inset)) + 'px';
      list.style.width = width + 'px';
      list.style.maxHeight = Math.max(0, Math.min(maxHeight, opensAbove ? above : below)) + 'px';
      list.style.top = opensAbove ? 'auto' : Math.max(inset, rect.bottom + gap) + 'px';
      list.style.bottom = opensAbove ? Math.max(inset, innerHeight - rect.top + gap) + 'px' : 'auto';
    };
    place();
    trigger.setAttribute('aria-expanded', 'true');
    openPicker = {trigger, close};
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    document.dispatchEvent(new CustomEvent('mlr:picker-open', {detail:trigger}));
    (selectedOption() ?? options.find(option => !option.disabled))?.focus();
  };

  trigger.addEventListener('click', () => list.hidden ? open() : close(true));
  trigger.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open();
    } else if (event.key === 'Escape' && !list.hidden) {
      event.preventDefault();
      close(true);
    }
  });
  list.addEventListener('keydown', event => {
    const index = options.indexOf(document.activeElement);
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const direction = step || (event.key === 'End' ? -1 : 1);
      let next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : index + step;
      while (next >= 0 && next < options.length && options[next].disabled) next += direction;
      if (next >= 0 && next < options.length) options[next].focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === 'Tab') close();
  });
  for (const option of options) option.addEventListener('click', () => {
    if (trigger.disabled || option.disabled) return;
    select.value = option.dataset.value;
    sync();
    close(true);
    select.dispatchEvent(new Event('change', {bubbles:true}));
  });
  select.addEventListener('change', sync);
  document.addEventListener('pointerdown', event => {
    if (!wrapper.contains(event.target) && !list.contains(event.target)) close();
  });
  document.addEventListener('mlr:picker-open', event => {
    if (event.detail !== trigger) close();
  });
  new MutationObserver(sync).observe(select, {attributes:true, attributeFilter:['disabled']});
  sync();

  return {sync};
}
