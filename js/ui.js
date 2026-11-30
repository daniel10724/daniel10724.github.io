import { h, clear } from './util.js';
import { icon } from './icons.js';

export function openModal({ title, size = '', body, footer, onClose, dismissible = true }) {
  const previouslyFocused = document.activeElement;
  const bodyEl = h('div', { class: 'modal__body' }, body);
  const footEl = footer ? h('div', { class: 'modal__foot' }, footer) : null;
  const closeBtn = h('button', { type: 'button', class: 'iconbtn iconbtn--sm', 'aria-label': 'Close', onclick: () => close() }, icon('x'));
  const dialog = h(
    'div',
    { class: `modal ${size}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'modal__head' }, h('h2', null, title), dismissible ? closeBtn : null),
    bodyEl,
    footEl,
  );
  const overlay = h('div', { class: 'modal-overlay' }, dialog);
  let closed = false;

  function close(result) {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    document.body.style.overflow = '';
    previouslyFocused?.focus?.();
    onClose?.(result);
  }
  function onKey(e) {
    if (e.key === 'Escape' && dismissible && !document.querySelector('.lightbox')) close();
  }

  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay && dismissible) close(); });
  document.addEventListener('keydown', onKey);
  document.body.style.overflow = 'hidden';
  document.body.append(overlay);
  const firstInput = dialog.querySelector('input:not([type=file]):not([type=range]), textarea, select');
  (firstInput || closeBtn).focus();

  return { el: dialog, bodyEl, footEl, close };
}

export function confirmDialog(message, { confirmLabel = 'Delete', danger = true } = {}) {
  return new Promise((resolve) => {
    const modal = openModal({
      title: 'Are you sure?',
      size: 'modal--sm',
      body: h('p', { style: { color: 'var(--ink-soft)' } }, message),
      footer: [
        h('span'),
        h('div', { class: 'grp' },
          h('button', { type: 'button', class: 'pill', onclick: () => modal.close(false) }, 'Cancel'),
          h('button', { type: 'button', class: `pill ${danger ? 'pill--danger' : 'pill--dark'}`, onclick: () => modal.close(true) }, confirmLabel)),
      ],
      onClose: (r) => resolve(!!r),
    });
  });
}

export function openLightbox(items, start = 0) {
  let index = start;
  const stage = h('div', { class: 'lightbox__stage' });
  const cap = h('div', { class: 'lightbox__cap' });
  const prev = h('button', { type: 'button', class: 'iconbtn prev', 'aria-label': 'Previous', onclick: () => go(-1) }, icon('left'));
  const next = h('button', { type: 'button', class: 'iconbtn next', 'aria-label': 'Next', onclick: () => go(1) }, icon('right'));
  const closeBtn = h('button', { type: 'button', class: 'iconbtn close', 'aria-label': 'Close', onclick: () => close() }, icon('x'));
  const root = h('div', { class: 'lightbox', role: 'dialog', 'aria-modal': 'true' }, stage, cap, prev, next, closeBtn);

  function show() {
    const item = items[index];
    clear(stage);
    if (item.type === 'video') stage.append(h('video', { src: item.src, controls: true, autoplay: true, playsinline: true }));
    else if (item.type === 'embed') stage.append(h('iframe', { src: item.src, allow: 'autoplay; fullscreen; picture-in-picture', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' }));
    else stage.append(h('img', { src: item.src, alt: item.caption || '' }));
    cap.textContent = item.caption ? `${item.caption}  (${index + 1} / ${items.length})` : `${index + 1} / ${items.length}`;
    prev.hidden = next.hidden = items.length < 2;
  }
  function go(d) {
    index = (index + d + items.length) % items.length;
    show();
  }
  function close() {
    document.removeEventListener('keydown', onKey);
    root.remove();
    document.body.style.overflow = '';
  }
  function onKey(e) {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'ArrowRight') go(1);
  }
  root.addEventListener('mousedown', (e) => { if (e.target === root || e.target === stage) close(); });
  document.addEventListener('keydown', onKey);
  document.body.style.overflow = 'hidden';
  document.body.append(root);
  show();
  closeBtn.focus();
}
