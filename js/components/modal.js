import { html, mount } from './ui.js';
import { t } from '../i18n/i18n.js';

// openModal(safeHtml) -> { el, close }
export function openModal(content, { onClose } = {}) {
  const back = document.createElement('div'); back.className = 'modal-back';
  const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  mount(m, content); back.appendChild(m); document.body.appendChild(back);
  const key = e => { if (e.key === 'Escape') close(); };
  const close = () => { back.remove(); document.removeEventListener('keydown', key); onClose?.(); };
  document.addEventListener('keydown', key);
  back.addEventListener('mousedown', e => { if (e.target === back) close(); });
  m.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  return { el: m, close };
}
export function confirmDialog({ title, message, confirmText = t('common.confirm'), danger = false }) {
  return new Promise(resolve => {
    let answered = false;
    const { el, close } = openModal(html`<h3>${title}</h3><p>${message}</p><div class="row" style="justify-content:flex-end"><button class="btn secondary" data-no>${t('common.cancel')}</button><button class="btn ${danger ? 'danger' : ''}" data-yes>${confirmText}</button></div>`, { onClose: () => resolve(answered) });
    el.querySelector('[data-no]').onclick = () => close();
    el.querySelector('[data-yes]').onclick = () => { answered = true; close(); };
    el.querySelector('[data-yes]').focus();
  });
}
// Textarea prompt (approve/reject notes). Resolves to a string, or null if cancelled.
export function promptDialog({ title, label, confirmText = t('common.confirm'), required = false }) {
  return new Promise(resolve => {
    let value = null;
    const { el, close } = openModal(html`<h3>${title}</h3><div class="field"><label>${label}</label><textarea id="pd-text"></textarea></div><div class="row" style="justify-content:flex-end"><button class="btn secondary" data-no>${t('common.cancel')}</button><button class="btn" data-yes>${confirmText}</button></div>`, { onClose: () => resolve(value) });
    el.querySelector('[data-no]').onclick = () => close();
    el.querySelector('[data-yes]').onclick = () => { const v = el.querySelector('#pd-text').value.trim(); if (required && !v) { el.querySelector('#pd-text').focus(); return; } value = v; close(); };
  });
}
