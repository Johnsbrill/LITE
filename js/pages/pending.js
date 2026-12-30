import { html, mount, alertBox, busy, ico, avatarHtml, copyText } from '../components/ui.js';
import { t } from '../i18n/i18n.js';
import { store } from '../store.js';
import { getSettings } from '../services/data.js';
import { refreshUser, homeFor } from '../services/auth.js';
import { waLink } from '../utils/whatsapp.js';
import { ok } from '../components/toast.js';

export async function render({ outlet, navigate }) {
  const p = store.user.profile || {}; const st = p.status || 'PENDING'; const bad = st !== 'PENDING';
  let s = {}; try { s = await getSettings(); } catch { /* settings may be unavailable before the platform is set up */ }
  const msg = t('pending.waMessage', { name: p.fullName || '', email: store.user.email, phone: p.phone || '' });
  mount(outlet, html`<div class="auth-wrap card center"><div class="status-icon ${bad ? 'bad' : ''}">${ico(bad ? 'alert' : 'clock')}</div>
    <h2>${t('pending.title.' + st)}</h2><p class="muted">${t('pending.text.' + st)}</p>
    <div class="card soft row" style="text-align:left;margin:1.25rem 0">${avatarHtml(p.fullName, p.photoUrl, 'lg')}<div style="min-width:0"><b>${p.fullName}</b><div class="small muted" style="overflow-wrap:anywhere">${store.user.email} · ${p.phone}</div></div></div>
    <div class="stack">
      ${s.whatsappNumber ? html`<a class="btn block" target="_blank" rel="noopener" href="${waLink(s.whatsappNumber, msg)}">${ico('whatsapp')} ${t('pending.whatsapp')}</a>` : alertBox(t('pending.noWhatsapp'), 'warning')}
      <button class="btn secondary block" id="copy">${ico('copy')} ${t('pending.copyMsg')}</button>
      <button class="btn ghost block" id="refresh">${ico('refresh')} ${t('pending.refresh')}</button></div></div>`);
  outlet.querySelector('#copy').onclick = async () => { await copyText(msg); ok(t('common.copied')); };
  outlet.querySelector('#refresh').onclick = e => busy(e.currentTarget, async () => { const u = await refreshUser(); navigate(homeFor(u)); });
}
