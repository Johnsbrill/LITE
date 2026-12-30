import { html, mount, ico, empty, busy, copyText, initials } from '../components/ui.js';
import { t } from '../i18n/i18n.js';
import { ctHeroHtml, progressHtml, ctVars } from '../components/contribHero.js';
import { getContribution, listMembers, getMember, submitClaim, joinContribution } from '../services/contributions.js';
import { memberStatus, balanceOf, groupStats, percent, PROVIDERS, parseAmount } from '../utils/contrib.js';
import { normalizePhone } from '../utils/invite.js';
import { money } from '../utils/format.js';
import { waShare } from '../utils/whatsapp.js';
import { confetti, ambientParticles } from '../utils/fx.js';
import { openModal } from '../components/modal.js';
import { fail, ok } from '../components/toast.js';

const siteUrl = () => new URL('#/', location.href.split('#')[0].replace(/\/c\/.*$/, '/')).href;
const STATUS_CLASS = { PAID: 'ok', PARTIAL: 'mid', UNPAID: 'no' };

export async function render({ outlet, params }) {
  let c = null, members = [], me = null;
  try {
    c = await getContribution(params.id);
    if (c && c.status !== 'SUSPENDED') {
      if (params.mid) me = await getMember(c.id, params.mid);
      if (c.showMembers) members = await listMembers(c.id).catch(() => []);
    }
  } catch { c = null; }
  if (!c || c.status === 'SUSPENDED') return mount(outlet, html`<div class="ct-page"><div class="ct-card center" style="max-width:440px;margin:3rem auto">${empty(t('con.pubMissing'), t('con.pubMissingText'), 'handshake')}</div></div>`);
  if (params.mid && !me) return mount(outlet, html`<div class="ct-page"><div class="ct-card center" style="max-width:440px;margin:3rem auto">${empty(t('con.memberMissing'), t('con.pubMissingText'), 'search')}</div></div>`);
  const open = c.status === 'ACTIVE', st = c.showMembers ? groupStats(c, members) : null;
  const joinedKey = `lite.cmember.${c.id}`;
  const base = location.href.split('#')[0].replace(/\/c\/.*$/, '/');
  const personal = id => `${base}#/c/${c.id}/${id}`;
  const claimsKey = `lite.cclaims.${c.id}.${me?.id || ''}`;
  const claims = () => { try { return JSON.parse(sessionStorage.getItem(claimsKey) || '[]'); } catch { return []; } };
  let filter = '', stop = () => {};

  const payCard = () => html`<section class="ct-card"><h3>${ico('wallet')} ${t('con.howToPay')}</h3>
    <div class="ct-pay"><div><span>${t('con.provider')}</span><b>${c.payProvider}</b></div><div><span>${t('con.payNumber')}</span><b class="mono" id="pn">${c.payNumber}</b></div><div><span>${t('con.accountName')}</span><b>${c.payName}</b></div></div>
    ${c.payNote ? html`<p class="ct-note">${c.payNote}</p>` : ''}
    <button class="btn secondary sm" type="button" id="cpn">${ico('copy')} ${t('con.copyNumber')}</button></section>`;

  const mineCard = () => {
    const stt = memberStatus(me), bal = balanceOf(me), pend = claims();
    return html`<section class="ct-card ct-mine" style="${ctVars(c)}"><div class="ct-mine-top"><span class="ct-av">${initials(me.name)}</span><div><span class="muted small">${t('con.hello')}</span><h3>${me.name}</h3></div><span class="ct-st ${STATUS_CLASS[stt]}">${t('con.st.' + stt)}</span></div>
      <div class="ct-figs three"><div><span>${t('con.pledge')}</span><b>${money(me.pledge, c.currency)}</b></div><div><span>${t('con.paidSoFar')}</span><b>${money(me.paid, c.currency)}</b></div><div><span>${t('con.balance')}</span><b>${money(bal, c.currency)}</b></div></div>
      ${me.pledge > 0 ? html`<div class="ct-bar"><i style="width:${percent(me.paid, me.pledge)}%"></i></div>` : ''}
      ${pend.length ? html`<div class="ct-pending">${ico('clock')} ${t('con.pendingClaims', { n: pend.length })}</div>` : ''}
      ${stt === 'PAID' && (me.pledge > 0 || me.paid > 0) ? congrats(me, `lite.cdone.${c.id}.${me.id}`) : ''}
      ${open ? html`<button class="btn lg block ${stt === 'PAID' ? 'secondary' : ''}" id="paid">${ico('check')} ${stt === 'PAID' ? t('con.payMore') : t('con.iPaid')}</button>` : ''}</section>`;
  };

  const joinCard = () => {
    const saved = localStorage.getItem(joinedKey);
    if (saved) return html`<section class="ct-card center"><h3>${t('con.alreadyJoined')}</h3><a class="btn" href="#/c/${c.id}/${saved}">${ico('users')} ${t('con.openMyPage')}</a></section>`;
    if (!open || !c.allowSelfJoin) return '';
    return html`<section class="ct-card"><h3>${ico('plus')} ${t('con.joinTitle')}</h3><p class="muted small">${t('con.joinSub')}</p>
      <form id="jf" class="stack" novalidate><div class="field"><label for="jn">${t('con.f.name')}</label><input id="jn" name="name" maxlength="60" autocomplete="name"></div>
      <div class="field"><label for="jp">${t('con.f.phone')}</label><input id="jp" name="phone" type="tel" maxlength="20" placeholder="0712 345 678"></div>
      <div class="field"><label for="jg">${t('con.f.pledgeOpt')}</label><input id="jg" name="pledge" inputmode="numeric" placeholder="0"></div>
      <button class="btn block lg" type="submit">${t('con.join')}</button></form></section>`;
  };

  const rowsHtml = () => {
    const q = filter.trim().toLowerCase(), list = members.filter(m => !q || m.name.toLowerCase().includes(q)).slice(0, 150);
    return list.length ? list.map(m => { const s = memberStatus(m); return html`<li class="click ${me && m.id === me.id ? 'me' : ''}" data-m="${m.id}" role="button" tabindex="0" aria-label="${m.name}"><span class="ct-av sm">${initials(m.name)}</span><span class="nm">${m.name}</span><span class="ct-st ${STATUS_CLASS[s]}">${t('con.st.' + s)}</span><b>${money(m.paid, c.currency)}${m.pledge > 0 ? html`<small> / ${money(m.pledge, c.currency)}</small>` : ''}</b></li>`; }) : html`<li class="muted center">${t('con.noMatch')}</li>`;
  };
  const listCard = () => !c.showMembers ? '' : html`<section class="ct-card"><div class="row between"><h3>${ico('users')} ${t('con.groupStatus')}</h3><span class="muted small">${st.count}</span></div>
    <div class="ct-mix"><span class="ok" style="flex:${st.PAID || 0.001}"></span><span class="mid" style="flex:${st.PARTIAL || 0.001}"></span><span class="no" style="flex:${st.UNPAID || 0.001}"></span></div>
    <div class="ct-legend"><span class="ok">${st.PAID} ${t('con.st.PAID')}</span><span class="mid">${st.PARTIAL} ${t('con.st.PARTIAL')}</span><span class="no">${st.UNPAID} ${t('con.st.UNPAID')}</span></div>
    <div class="field" style="margin:.7rem 0"><input id="fq" type="search" placeholder="${t('con.search')}"></div><ul class="ct-list" id="cl">${rowsHtml()}</ul></section>`;

  const draw = () => {
    stop();
    mount(outlet, html`<div class="ct-page" style="${ctVars(c)}"><div class="ct-wrap">${ctHeroHtml(c)}
      ${!open ? html`<div class="ct-banner">${ico('alert')} ${t('con.closedBanner')}</div>` : ''}
      ${me ? mineCard() : ''}${progressHtml(c, st)}${open || me ? payCard() : ''}${!me ? joinCard() : ''}${listCard()}
      <section class="ct-card ct-actions"><a class="btn secondary" target="_blank" rel="noopener" href="${waShare(t('con.shareText', { title: c.title, link: `${base}#/c/${c.id}` }))}">${ico('whatsapp')} ${t('con.share')}</a><a class="btn secondary" href="${siteUrl()}">${ico('sparkle')} ${t('con.createLike')}</a></section>
      <p class="ct-foot">${t('inv.poweredBy')}</p></div></div>`);
    const copy = outlet.querySelector('#cpn'); if (copy) copy.onclick = async () => { await copyText(c.payNumber); ok(t('common.copied')); };
    outlet.querySelector('#paid')?.addEventListener('click', () => memberModal(me.id));
    const cl = outlet.querySelector('#cl'); if (cl) { const pick = e => { const li = e.target.closest('[data-m]'); if (li && (e.type === 'click' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); memberModal(li.dataset.m); } }; cl.addEventListener('click', pick); cl.addEventListener('keydown', pick); }
    const fq = outlet.querySelector('#fq'); fq?.addEventListener('input', () => { filter = fq.value; outlet.querySelector('#cl').innerHTML = rowsHtml().toString(); });
    outlet.querySelector('#jf')?.addEventListener('submit', async e => {
      e.preventDefault(); const f = e.currentTarget, name = f.name.value.trim(), ph = f.phone.value.trim(), pledge = f.pledge.value ? parseAmount(f.pledge.value) : 0;
      if (name.length < 2) return fail(t('con.err.name'));
      if (ph && !normalizePhone(ph)) return fail(t('con.err.phone'));
      if (!Number.isFinite(pledge) || pledge < 0) return fail(t('con.err.amount'));
      try { const id = await busy(f.querySelector('button'), () => joinContribution(c.id, { name, phone: ph ? normalizePhone(ph) : '', pledge })); localStorage.setItem(joinedKey, id); confetti(); ok(t('con.joined')); location.hash = `#/c/${c.id}/${id}`; } catch (x) { fail(x.message); }
    });
    stop = ambientParticles(outlet.querySelector('.ct-page'), { count: 26 });
    addEventListener('hashchange', stop, { once: true });
  };

  const congrats = (m, key) => {
    const first = !sessionStorage.getItem(key);
    if (first) { sessionStorage.setItem(key, '1'); setTimeout(() => { confetti({ count: 220 }); }, 250); }
    return html`<div class="ct-congrats"><div class="ct-medal"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M15 27l8 8 15-17"/></svg><i></i><i></i><i></i></div><h3>${t('con.congrats')}</h3><p>${t('con.congratsText', { name: m.name.split(' ')[0] })}</p><b>${money(m.paid, c.currency)}</b></div>`;
  };
  const claimsOf = id => { try { return JSON.parse(sessionStorage.getItem(`lite.cclaims.${c.id}.${id}`) || '[]'); } catch { return []; } };

  async function memberModal(id) {
    let m = members.find(x => x.id === id) || me;
    try { m = (await getMember(c.id, id)) || m; } catch { /* use cached */ }
    if (!m) return;
    const render = () => {
      const stt = memberStatus(m), bal = balanceOf(m), pend = claimsOf(m.id), done = stt === 'PAID' && (m.pledge > 0 || m.paid > 0);
      return html`<div class="ct-dash" style="${ctVars(c)}"><div class="ct-mine-top"><span class="ct-av">${initials(m.name)}</span><div><span class="muted small">${t('con.memberDash')}</span><h3>${m.name}</h3></div><span class="ct-st ${STATUS_CLASS[stt]}">${t('con.st.' + stt)}</span></div>
        ${done ? congrats(m, `lite.cdone.${c.id}.${m.id}`) : ''}
        <div class="ct-figs three"><div><span>${t('con.pledge')}</span><b>${money(m.pledge, c.currency)}</b></div><div><span>${t('con.paidSoFar')}</span><b>${money(m.paid, c.currency)}</b></div><div><span>${t('con.balance')}</span><b>${money(bal, c.currency)}</b></div></div>
        ${m.pledge > 0 ? html`<div class="ct-bar"><i style="width:${percent(m.paid, m.pledge)}%"></i></div><p class="small muted center" style="margin:.3rem 0 0">${percent(m.paid, m.pledge)}%</p>` : ''}
        ${pend.length ? html`<div class="ct-pending">${ico('clock')} ${t('con.pendingClaims', { n: pend.length })}</div>` : ''}
        ${open ? html`<div class="ct-paybox"><h4>${ico('wallet')} ${t('con.howToPay')}</h4><div class="ct-pay"><div><span>${t('con.provider')}</span><b>${c.payProvider}</b></div><div><span>${t('con.payNumber')}</span><b class="mono">${c.payNumber}</b></div><div><span>${t('con.accountName')}</span><b>${c.payName}</b></div></div>${c.payNote ? html`<p class="ct-note">${c.payNote}</p>` : ''}<button class="btn secondary sm" type="button" id="cpm">${ico('copy')} ${t('con.copyNumber')}</button></div>
        <form id="cf" class="stack" novalidate><h4>${ico('check')} ${t('con.claimTitle')}</h4><div class="field"><label for="ca">${t('con.f.amount')} (${c.currency})</label><input id="ca" name="amount" inputmode="numeric" value="${bal || ''}"></div>
        <div class="field"><label for="cn">${t('con.f.confirmMsg')}</label><textarea id="cn" name="note" maxlength="300" rows="3" placeholder="${t('con.f.confirmPh')}"></textarea></div>
        <div class="field"><label for="cr">${t('con.f.reference')} <small class="muted">(${t('common.optional')})</small></label><input id="cr" name="reference" maxlength="60"></div>
        <input type="hidden" name="method" value="${c.payProvider}"><button class="btn block lg" type="submit">${ico('send')} ${t('con.sendClaim')}</button></form>` : html`<div class="ct-banner">${t('con.closedBanner')}</div>`}</div>`;
    };
    const { el } = openModal(html`<div id="cdh"></div>`); const holder = el.querySelector('#cdh'); holder.innerHTML = render().toString();
    const wire = () => {
      el.querySelector('#cpm')?.addEventListener('click', async () => { await copyText(c.payNumber); ok(t('common.copied')); });
      el.querySelector('#cf')?.addEventListener('submit', async e => {
        e.preventDefault(); const f = e.currentTarget, amount = parseAmount(f.amount.value);
        if (!Number.isFinite(amount) || amount <= 0) return fail(t('con.err.amount'));
        if (f.note.value.trim().length < 3 && f.reference.value.trim().length < 3) return fail(t('con.err.message'));
        try {
          await busy(f.querySelector('button[type=submit]'), () => submitClaim(c.id, m.id, { amount, method: f.method.value, reference: f.reference.value, note: f.note.value }));
          sessionStorage.setItem(`lite.cclaims.${c.id}.${m.id}`, JSON.stringify([...claimsOf(m.id), { amount, at: Date.now() }]));
          confetti({ count: 90 }); ok(t('con.claimSent'));
          holder.innerHTML = render().toString(); wire(); if (me && me.id === m.id) draw();
        } catch (x) { fail(x.message); }
      });
    };
    wire();
  }
  draw();
}
