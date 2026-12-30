import { html, mount, badge, empty, ico } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { listMyInvitations } from '../../services/invitations.js';
import { typeLabel } from '../../utils/types.js';
import { fmtPlainDate } from '../../utils/invite.js';
import { store } from '../../store.js';

export async function render({ outlet, user }) {
  const list = await listMyInvitations(user.uid);
  mount(outlet, html`<div class="page-head"><div><h2>${t('inv.myTitle')}</h2><p>${t('inv.mySub')}</p></div><a class="btn" href="#/organizer/invitation/new">${ico('plus')} ${t('inv.new')}</a></div>
  ${list.length ? html`<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))">${list.map(i => html`<a class="inv-tile card" style="--acc:${i.accent || '#2563EB'};text-decoration:none;color:inherit" href="#/organizer/invitation/${i.id}">
    <div class="top"></div><div class="row between"><b>${i.title}</b>${badge(i.status)}</div>
    <div class="small muted">${typeLabel(i.eventType)} · ${fmtPlainDate(i.date, store.lang, 'medium')}</div><div class="small muted">${i.venueName}</div></a>`)}</div>`
    : empty(t('inv.noneTitle'), t('inv.noneText'), 'mailopen')}`);
}
