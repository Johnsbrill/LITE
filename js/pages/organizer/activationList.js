import { html, mount, badge, empty } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { store } from '../../store.js';
import { listMyActivations, listMyEvents } from '../../services/data.js';
import { money, fmtDateTime } from '../../utils/format.js';

export async function render({ outlet }) {
  const [pays, events] = await Promise.all([listMyActivations(store.user.uid), listMyEvents(store.user.uid)]);
  const name = id => events.find(e => e.id === id)?.name || id;
  const unpaid = events.filter(e => ['PENDING_ACTIVATION', 'ACTIVATION_REJECTED'].includes(e.status));
  mount(outlet, html`<h2>${t('nav.organizer.activations')}</h2>
  ${unpaid.length ? html`<div class="alert warning">${t('act.unpaid')}: ${unpaid.map(e => html`<a href="#/organizer/activation/${e.id}">${e.name}</a> `)}</div>` : ''}
  ${pays.length ? html`<div class="table-wrap"><table><thead><tr><th>${t('act.reference')}</th><th>${t('f.eventName')}</th><th>${t('act.amount')}</th><th>${t('f.status')}</th><th>${t('f.date')}</th></tr></thead><tbody>${pays.map(p => html`<tr><td class="mono">${p.reference}</td><td>${name(p.eventId)}</td><td>${money(p.amount)}</td><td>${badge(p.status)}${p.reviewNote ? html`<div class="small muted">${p.reviewNote}</div>` : ''}</td><td>${fmtDateTime(p.createdAt)}</td></tr>`)}</tbody></table></div>` : empty(t('act.none'), '')}`);
}
