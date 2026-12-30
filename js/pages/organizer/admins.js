import { html, mount, empty, badge, copyLine } from '../../components/ui.js';
import { openModal } from '../../components/modal.js';
import { t } from '../../i18n/i18n.js';
import { store } from '../../store.js';
import { listMyEvents, getPrivate } from '../../services/data.js';
import { call } from '../../services/api.js';
import { waShare } from '../../utils/whatsapp.js';
import { fail } from '../../components/toast.js';

export async function render({ outlet }) {
  const events = await listMyEvents(store.user.uid);
  if (!events.length) return mount(outlet, empty(t('org.noEvents'), ''));
  const admins = await Promise.all(events.map(e => getPrivate(e.id, 'admin').catch(() => null)));
  mount(outlet, html`<h2>${t('nav.organizer.admins')}</h2><p class="muted">${t('adm.help')}</p><div class="table-wrap"><table><thead><tr><th>${t('f.eventName')}</th><th>${t('org.eventAdmin')}</th><th>${t('f.email')}</th><th>${t('f.status')}</th><th></th></tr></thead><tbody>
  ${events.map((e, i) => html`<tr><td><b>${e.name}</b></td><td>${admins[i]?.fullName || '—'}</td><td>${admins[i]?.email || '—'}</td><td>${badge(e.status)}</td><td class="right"><button class="btn secondary sm" data-link="${e.id}">${t('adm.setupLink')}</button></td></tr>`)}</tbody></table></div>`);
  outlet.querySelectorAll('[data-link]').forEach(b => b.onclick = async () => {
    try { const r = await call('getEventAdminSetupLink', { eventId: b.dataset.link }); openModal(html`<h3>${t('adm.setupLink')}</h3><p class="small muted">${t('adm.linkNote')}</p>${copyLine(r.link)}<a class="btn secondary block" style="margin-top:.6rem" target="_blank" rel="noopener" href="${waShare(r.link)}">${t('ce.shareWa')}</a><div class="right" style="margin-top:1rem"><button class="btn" data-close>${t('common.close')}</button></div>`); } catch (x) { fail(x.message); }
  });
}
