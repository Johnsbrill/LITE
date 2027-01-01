// Safe HTML templating: interpolated values are escaped unless wrapped in raw() / produced by html``.
import { icon } from './icons.js';
import { t } from '../i18n/i18n.js';

export class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Safe(String(s ?? ''));
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function val(v) { if (v instanceof Safe) return v.s; if (Array.isArray(v)) return v.map(val).join(''); if (v === false || v == null) return ''; return esc(v); }
export function html(strings, ...vals) { let o = ''; strings.forEach((s, i) => { o += s; if (i < vals.length) o += val(vals[i]); }); return new Safe(o); }
export function mount(el, safe) { el.innerHTML = safe instanceof Safe ? safe.s : esc(safe); return el; }
export const ico = name => raw(icon(name));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function on(root, evt, sel, fn) { root.addEventListener(evt, e => { const m = e.target.closest(sel); if (m && root.contains(m)) fn(e, m); }); }
export const safeUrl = u => { try { const x = new URL(u); return (x.protocol === 'https:' || x.protocol === 'http:') ? x.href : ''; } catch { return ''; } };

const BADGE = {
  APPROVED: 'success', ACTIVE: 'success', VERIFIED: 'success', CONFIRMED: 'success', COMPLETED: 'success', REQUESTED: 'warning', EARNED: 'warning', PAID: 'success', DECLINED: 'danger', ISSUED: 'info', CHECKED_IN: 'success',
  PENDING: 'warning', PENDING_ACTIVATION: 'warning', PENDING_VERIFICATION: 'warning', PENDING_PAYMENT: 'warning',
  REJECTED: 'danger', SUSPENDED: 'danger', EXPIRED: 'danger', ACTIVATION_REJECTED: 'danger', CANCELLED: 'danger',
};
export const badge = s => html`<span class="badge ${BADGE[s] || ''}">${t('status.' + s)}</span>`;
export const spinner = () => html`<div class="spinner" role="status" aria-label="Loading"></div>`;
export const empty = (title, text = '', iconName = 'inbox') => html`<div class="empty"><div class="ico">${ico(iconName)}</div><h3>${title}</h3>${text ? html`<p>${text}</p>` : ''}</div>`;
export const alertBox = (msg, kind = '') => html`<div class="alert ${kind}" role="${kind === 'danger' ? 'alert' : 'status'}">${ico(kind === 'danger' ? 'alert' : kind === 'warning' ? 'alert' : kind === 'success' ? 'check' : 'info')}<div>${msg}</div></div>`;
export const stat = (label, value, hint = '') => html`<div class="card stat"><span class="l">${label}</span><span class="v">${value}</span>${hint ? html`<span class="small muted">${hint}</span>` : ''}</div>`;

// Runs fn while the button is disabled.
export async function busy(btn, fn) {
  const old = btn.innerHTML; btn.disabled = true; btn.textContent = '…';
  try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = old; }
}
export function paginate(items, page, size = 10) { const pages = Math.max(1, Math.ceil(items.length / size)); const p = Math.min(Math.max(1, page), pages); return { rows: items.slice((p - 1) * size, p * size), page: p, pages, total: items.length }; }
export const pagerHtml = pg => html`<div class="pager"><span class="muted small">${pg.total} ${t('common.items')}</span><button class="btn secondary sm" data-pg="${pg.page - 1}" ${pg.page <= 1 ? 'disabled' : ''}>‹</button><span>${pg.page}/${pg.pages}</span><button class="btn secondary sm" data-pg="${pg.page + 1}" ${pg.page >= pg.pages ? 'disabled' : ''}>›</button></div>`;
export function barsHtml(rows, fmt = v => v) { const max = Math.max(1, ...rows.map(r => r.value)); return html`<div class="bars">${rows.map(r => html`<div class="bar"><span>${r.label}</span><div class="track"><div class="fill" style="width:${Math.round(r.value / max * 100)}%"></div></div><b>${fmt(r.value, r)}</b></div>`)}</div>`; }
export async function copyText(text) { try { await navigator.clipboard.writeText(text); return true; } catch { const a = document.createElement('textarea'); a.value = text; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } }
export const copyLine = text => html`<div class="copyline"><span class="mono">${text}</span><button type="button" class="btn secondary sm" data-copy="${text}">${ico('copy')} ${t('common.copy')}</button></div>`;

// ---- Brand, avatar, form and step helpers ----
export const brandMarkSvg = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M16 11v21h15" fill="none" stroke="#F8FAFC" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="33.5" cy="14.5" r="3.2" fill="#2563EB"/></svg>';
export const brandHtml = (href = '#/') => html`<a class="brand" href="${href}" aria-label="LITE"><span class="mark">${raw(brandMarkSvg)}</span><span class="name">LITE<small>Lighton Events</small></span></a>`;
export const initials = name => String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
export const avatarHtml = (name, photoUrl, size = '') => html`<span class="avatar ${size}">${safeUrl(photoUrl) ? html`<img src="${safeUrl(photoUrl)}" alt="">` : initials(name)}</span>`;
// Password input with show/hide button (wired globally in app.js via [data-toggle-pw]).
export const pwField = ({ id, name, label, autocomplete = 'current-password', hint = '' }) => html`<div class="field"><label for="${id}">${label}</label><div class="input-wrap"><input id="${id}" name="${name}" type="password" autocomplete="${autocomplete}"><button type="button" class="toggle" data-toggle-pw="${id}" aria-label="${t('common.showPassword')}">${ico('eye')}</button></div>${hint ? html`<span class="hint">${hint}</span>` : ''}</div>`;
// steps: array of labels; current: 0-based index
export const stepper = (steps, current) => html`<div class="stepper" role="list">${steps.map((l, i) => html`${i ? html`<span class="bar-s ${i <= current ? 'done' : ''}"></span>` : ''}<div class="s ${i < current ? 'done' : i === current ? 'cur' : ''}" role="listitem" ${i === current ? raw('aria-current="step"') : ''}><span class="n">${i < current ? ico('tick') : i + 1}</span><span class="t">${l}</span></div>`)}</div>`;
export const iconChip = name => html`<span class="ci">${ico(name)}</span>`;
