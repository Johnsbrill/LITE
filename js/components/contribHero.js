import { html, ico, safeUrl } from './ui.js';
import { t } from '../i18n/i18n.js';
import { DESIGN_BG, readableOn, onAccent } from '../utils/invite.js';
import { daysLeft, percent } from '../utils/contrib.js';
import { money } from '../utils/format.js';

const hex = (c, d) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : d);
export const ctVars = c => { const ac = hex(c.accent, '#2563EB'); return `--ac:${ac};--act:${readableOn(ac, '#ffffff')};--on:${onAccent(ac)}`; };

export function ctHeroHtml(c) {
  const cover = safeUrl(c.coverUrl), dl = daysLeft(c.deadline);
  const chip = dl === null ? '' : dl > 1 ? t('con.daysLeft', { n: dl }) : dl === 1 ? t('con.dayLeft') : dl === 0 ? t('con.lastDay') : t('con.deadlinePassed');
  return html`<header class="ct-hero" style="${ctVars(c)}"><div class="ct-cover ${cover ? '' : 'noimg'}" ${cover ? html`style="background-image:url('${cover}')"` : ''}></div>
    <div class="ct-hero-in"><span class="ct-pill">${ico('handshake')} ${t('con.cat.' + (c.category || 'other'))}</span>
      <h1>${c.title || t('con.pv.title')}</h1>
      ${c.ownerName ? html`<p class="ct-by">${t('con.by', { name: c.ownerName })}</p>` : ''}
      ${c.description ? html`<p class="ct-desc">${c.description}</p>` : ''}
      ${chip ? html`<div class="ct-chips"><span class="ct-chip ${dl !== null && dl < 0 ? 'late' : ''}">${ico('clock')} ${chip}</span></div>` : ''}</div></header>`;
}

export function ringHtml(pct, center, sub) {
  const C = 2 * Math.PI * 52;
  return html`<div class="ct-ring" style="--C:${C.toFixed(1)};--off:${(C * (1 - pct / 100)).toFixed(1)}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="bg" cx="60" cy="60" r="52"/><circle class="fg" cx="60" cy="60" r="52"/></svg><div class="mid"><b>${center}</b><span>${sub}</span></div></div>`;
}

export function progressHtml(c, st) {
  const goal = Number(c.goal || 0), raised = Number(c.raised ?? st.paid ?? 0), pct = goal > 0 ? percent(raised, goal) : 0;
  return html`<section class="ct-card ct-progress" style="${ctVars(c)}">
    ${goal > 0 ? ringHtml(pct, pct + '%', t('con.ofGoal')) : ''}
    <div class="ct-figs"><div><span>${t('con.raised')}</span><b>${money(raised, c.currency)}</b></div>${goal > 0 ? html`<div><span>${t('con.goal')}</span><b>${money(goal, c.currency)}</b></div>` : ''}
    ${st ? html`<div><span>${t('con.members')}</span><b>${st.count}</b></div><div><span>${t('con.fullyPaid')}</span><b>${st.PAID}</b></div>` : html`<div><span>${t('con.members')}</span><b>${c.membersCount || 0}</b></div>`}</div>
    ${goal > 0 ? html`<div class="ct-bar"><i style="width:${pct}%"></i></div>` : ''}</section>`;
}
