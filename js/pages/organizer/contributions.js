import { html, mount, empty, ico, badge } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { listMyContributions } from '../../services/contributions.js';
import { percent } from '../../utils/contrib.js';
import { money } from '../../utils/format.js';

export async function render({ outlet }) {
  const list = await listMyContributions();
  mount(outlet, html`<div class="page-head"><div><h2>${t('con.myTitle')}</h2><p>${t('con.mySub')}</p></div><a class="btn" href="#/organizer/contribution/new">${ico('plus')} ${t('con.new')}</a></div>
  ${list.length ? html`<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr))">${list.map(c => html`<a class="card ct-tile" style="--ac:${c.accent || '#2563EB'};text-decoration:none;color:inherit" href="#/organizer/contribution/${c.id}">
    <div class="row between"><b>${c.title}</b>${badge(c.status)}</div><div class="small muted">${t('con.cat.' + (c.category || 'other'))} · ${t('con.nMembers', { n: c.membersCount || 0 })}</div>
    <div class="ct-bar"><i style="width:${c.goal > 0 ? percent(c.raised, c.goal) : 0}%"></i></div>
    <div class="row between small"><b>${money(c.raised || 0, c.currency)}</b><span class="muted">${c.goal > 0 ? t('con.ofAmount', { n: money(c.goal, c.currency) }) : t('con.noGoal')}</span></div></a>`)}</div>`
    : empty(t('con.noneTitle'), t('con.noneText'), 'handshake')}`);
}
