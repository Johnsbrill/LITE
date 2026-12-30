import { html, mount, badge, busy, safeUrl } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { getPrivate } from '../../services/data.js';
import { call } from '../../services/api.js';
import { fmtLongDate } from '../../utils/format.js';
import { fail, ok } from '../../components/toast.js';
import { eventUrl } from '../../utils/share.js';
import { loadEvent } from './common.js';

export async function render({ outlet, rerender }) {
  const ev = await loadEvent(); const pay = await getPrivate(ev.id, 'payment').catch(() => null) || {};
  mount(outlet, html`<h2>${t('nav.eventAdmin.settings')}</h2><div class="grid g2" style="align-items:start">
  <div class="card stack"><h3>${ev.name}</h3>${badge(ev.status)}<div class="small muted">${ev.category} · ${fmtLongDate(ev.startAt)} · ${ev.startTime}–${ev.endTime}<br>${ev.venueName}, ${ev.location}</div>${ev.status === 'ACTIVE' ? html`<a href="${eventUrl(ev.slug)}" target="_blank" rel="noopener">${eventUrl(ev.slug)}</a>` : ''}<p class="small muted">${t('ea.settingsNote')}</p></div>
  <div class="card stack"><h3>${t('ce.secPayment')}</h3><div><div class="small muted">${t('pay.method')}</div><b>${pay.method || '—'}</b></div><div><div class="small muted">${t('pay.number')}</div><b>${pay.number || '—'}</b></div><div><div class="small muted">${t('pay.holder')}</div><b>${pay.holderName || '—'}</b></div>
  ${ev.status === 'ACTIVE' ? html`<hr><div class="row between"><span>${ev.salesPaused ? t('org.salesPaused') : t('org.salesOpen')}</span><button class="btn secondary sm" id="pause">${ev.salesPaused ? t('org.resumeSales') : t('org.pauseSales')}</button></div>` : ''}</div></div>`);
  outlet.querySelector('#pause')?.addEventListener('click', async e => { try { await busy(e.currentTarget, () => call('setSalesPaused', { eventId: ev.id, paused: !ev.salesPaused })); ok(t('common.saved')); rerender(); } catch (x) { fail(x.message); } });
}
