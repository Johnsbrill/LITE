import { html, mount, ico, empty, busy, raw } from '../components/ui.js';
import { openModal } from '../components/modal.js';
import { t } from '../i18n/i18n.js';
import { inviteHeroHtml } from '../components/inviteHero.js';
import { getInvitation, getGuest, submitRsvp, listTables, sendFeedback, getInvitationSettings } from '../services/invitations.js';
import { qrPayload, googleCalendarUrl, DESIGN_ACCENT } from '../utils/invite.js';
import { renderTicket, ticketFile, downloadFile, canShareFile, shareFile } from '../utils/ticketImage.js';
import { confetti, ambientParticles } from '../utils/fx.js';
import { qrDataUrl } from '../utils/qr.js';
import { waLink } from '../utils/whatsapp.js';
import { store } from '../store.js';
import { fail, ok } from '../components/toast.js';

const siteUrl = () => new URL('#/', location.href.split('#')[0].replace(/\/i\/.*$/, '/')).href;

export async function render({ outlet, params }) {
  let inv = null, guest = null, tables = [], settings = {};
  try {
    inv = await getInvitation(params.id);
    if (inv && inv.status === 'ACTIVE') {
      [tables, settings] = await Promise.all([listTables(inv.id).catch(() => []), getInvitationSettings().catch(() => ({}))]);
      if (params.gid) guest = await getGuest(inv.id, params.gid);
    }
  } catch { inv = null; }
  if (!inv || inv.status !== 'ACTIVE') return mount(outlet, html`<div class="inv-page"><div class="card center" style="max-width:440px;margin:3rem auto">${empty(t('inv.pubMissing'), t('inv.pubMissingText'), 'mailopen')}</div></div>`);
  if (params.gid && !guest) return mount(outlet, html`<div class="inv-page"><div class="card center" style="max-width:440px;margin:3rem auto">${empty(t('inv.pubGuestMissing'), t('inv.pubMissingText'), 'search')}</div></div>`);
  const ac = /^#[0-9a-fA-F]{6}$/.test(inv.accent) ? inv.accent : DESIGN_ACCENT[inv.template] || '#2563EB';
  const qr = guest ? await qrDataUrl(qrPayload(inv.id, guest.id), 360).catch(() => '') : '';
  const groups = [...new Set(tables.map(x => x.group).filter(Boolean))];
  const lang = () => store.lang;

  const status = () => !guest ? '' : guest.checkedIn ? html`<div class="inv-state ok">${t('inv.checkedIn')}</div>` : guest.status === 'ATTENDING' ? html`<div class="inv-state ok">${t('inv.rsvpYes', { n: guest.partySize })}${guest.tableName ? ` · ${t('inv.tableWord')}: ${guest.tableName}` : ''}<small class="iv-lock">${t('inv.locked')}</small></div>` : guest.status === 'DECLINED' ? html`<div class="inv-state no">${t('inv.rsvpNo')}</div>` : '';
  const slot = () => html`${status()}<div class="iv-actions">
    ${guest ? (guest.status === 'ATTENDING'
      ? html`<button class="iv-btn main span2" data-a="ticket">${ico('qr')} ${t('inv.myTicket')}</button>`
      : guest.status === 'DECLINED'
        ? html`<button class="iv-btn main span2" data-a="attend">${ico('check')} ${t('inv.btn.attend')}</button>`
        : html`<button class="iv-btn main" data-a="attend">${ico('check')} ${t('inv.btn.attend')}</button><button class="iv-btn" data-a="decline">${t('inv.btn.decline')}</button>`) : ''}
    <a class="iv-btn ${guest ? '' : 'main'}" href="${siteUrl()}">${ico('sparkle')} ${t('inv.btn.create')}</a>
    <button class="iv-btn" data-a="feedback">${ico('mail')} ${t('inv.btn.feedback')}</button></div>
    <div class="iv-links"><a href="${googleCalendarUrl(inv)}" target="_blank" rel="noopener">${ico('calendar')} ${t('inv.calendar')}</a>${inv.contactPhone ? html`<a href="${waLink(inv.contactPhone, '')}" target="_blank" rel="noopener">${ico('whatsapp')} ${t('inv.contactHost')}</a>` : ''}</div>`;

  let stopFx = () => {};
  const introKey = `lite.intro.${inv.id}.${guest?.id || ''}`;
  const intro = () => {
    if (!guest || sessionStorage.getItem(introKey) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = document.createElement('div'); el.className = 'iv-intro'; el.style.setProperty('--ac', ac);
    el.innerHTML = `<div><div class="iv-env"><i class="fl"></i><span class="iv-seal">✦</span></div><p>${t('inv.hero.kicker')}</p><h2></h2><small>${t('inv.intro.tap')}</small></div>`;
    el.querySelector('h2').textContent = guest.name;
    document.body.appendChild(el);
    let done = false;
    const open = () => { if (done) return; done = true; sessionStorage.setItem(introKey, '1'); el.classList.add('opening'); setTimeout(() => el.classList.add('gone'), 850); setTimeout(() => el.remove(), 1700); };
    el.addEventListener('click', open); const auto = setTimeout(open, 6500);
    addEventListener('hashchange', () => { clearTimeout(auto); el.remove(); }, { once: true });
  };

  const draw = () => {
    stopFx();
    mount(outlet, html`<div class="inv-page pg-${inv.template}" style="--inv-accent:${ac}">${inviteHeroHtml(inv, { guest, slot: slot(), map: true })}
      <div class="inv-wrap">${!guest ? html`<p class="inv-pub-foot">${t('inv.genericNote')}</p>` : ''}<p class="inv-pub-foot">${t('inv.poweredBy')}</p></div></div>`);
    outlet.querySelectorAll('[data-a]').forEach(b => b.onclick = () => ({ attend: attendModal, decline: declineModal, ticket: ticketModal, feedback: feedbackModal })[b.dataset.a]());
    stopFx = ambientParticles(outlet.querySelector('.inv-page'), { count: 38 });
    addEventListener('hashchange', stopFx, { once: true });
  };

  async function ticketModal() {
    const { el } = openModal(html`<div class="iv-form tk-wrap"><img class="tk-img" alt="${t('inv.ticketWord')}" width="900" height="470" style="aspect-ratio:900/470;background:#10261f"><p class="tk-note">${t('inv.tkNote')}</p><div class="row" style="margin-top:1rem"><button class="btn block" id="dl" disabled>${ico('download')} ${t('inv.downloadTicket')}</button><button class="btn secondary hidden" id="sv" disabled>${ico('images')} ${t('inv.saveGallery')}</button><button class="btn secondary" data-close>${t('common.close')}</button></div></div>`);
    try {
      const canvas = await renderTicket(inv, guest, qr, { lang: lang() }), file = await ticketFile(canvas, guest);
      el.querySelector('.tk-img').src = canvas.toDataURL('image/png');
      const dl = el.querySelector('#dl'), sv = el.querySelector('#sv'); dl.disabled = false;
      dl.onclick = () => downloadFile(file);
      if (canShareFile(file)) { sv.classList.remove('hidden'); sv.disabled = false; sv.onclick = () => shareFile(file, inv.title); }
    } catch (x) { fail(x.message); }
  }

  function attendModal() {
    let party = guest.partySize || guest.seats || 1;
    const free = x => x.capacity - (x.taken || 0) + (x.id === guest.tableId ? (guest.partySize || 1) : 0);
    const { el, close } = openModal(html`<form class="iv-form stack" id="rf" novalidate><h3>${t('inv.attendTitle')}</h3><p class="muted small" style="margin:0">${t('inv.attendSub')}</p>
      <div class="field"><label>${t('inv.f.fullName')}</label><input value="${guest.name}" readonly></div>
      <div class="field"><label>${t('inv.g.phone')}</label><input value="${guest.phone}" readonly></div>
      ${groups.length ? html`<div class="field"><label for="as">${t('inv.attendAs')}</label><select id="as"><option value="">${t('inv.choose')}</option>${groups.map(g => html`<option value="${g}" ${g === guest.attendAs ? 'selected' : ''}>${g}</option>`)}</select></div>` : ''}
      <div class="field"><label>${t('inv.partyLabel')}</label><div class="seg" id="party">${Array.from({ length: guest.seats }, (_, i) => html`<button type="button" data-n="${i + 1}" class="${i + 1 === party ? 'on' : ''}">${i + 1 === 1 ? t('inv.one') : i + 1 === 2 ? t('inv.two') : i + 1}</button>`)}</div></div>
      ${groups.length ? html`<div class="field"><label for="tb">${t('inv.yourTable')}</label><select id="tb"></select><span class="hint">${t('inv.tableHint')}</span></div>` : ''}
      <button class="btn block lg" type="submit">${t('inv.confirmAttend')}</button></form>`);
    const tb = el.querySelector('#tb'), as = el.querySelector('#as');
    const fill = () => { if (!tb) return; const g = as.value; tb.innerHTML = `<option value="">${t('inv.autoTable')}</option>` + tables.filter(x => x.group === g).map(x => `<option value="${x.id}" ${free(x) < party ? 'disabled' : ''} ${x.id === guest.tableId ? 'selected' : ''}>${x.name} — ${free(x) >= party ? t('inv.seatsLeft', { n: free(x) }) : t('inv.full')}</option>`).join(''); };
    as?.addEventListener('change', fill); fill();
    el.querySelector('#party').addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (!b) return; party = Number(b.dataset.n); el.querySelectorAll('#party button').forEach(x => x.classList.toggle('on', x === b)); fill(); });
    el.querySelector('#rf').addEventListener('submit', async e => {
      e.preventDefault();
      if (groups.length && !as.value) return fail(t('inv.chooseFirst'));
      try {
        const r = await busy(e.currentTarget.querySelector('button[type=submit]'), () => submitRsvp(inv.id, guest.id, { attending: true, partySize: party, attendAs: as?.value || '', tableId: tb?.value || '', tables }));
        Object.assign(guest, r); tables = await listTables(inv.id).catch(() => tables); close(); draw(); confetti(); ticketModal();
      } catch (x) { fail(x.message); }
    });
  }
  function declineModal() {
    const { el, close } = openModal(html`<form class="iv-form stack" id="df"><h3>${t('inv.declineTitle')}</h3><p class="muted small" style="margin:0">${t('inv.declineSub')}</p><div class="field"><label>${t('inv.f.fullName')}</label><input value="${guest.name}" readonly></div><div class="field"><label for="nt">${t('inv.noteLabel')}</label><textarea id="nt" maxlength="300" placeholder="${t('inv.notePh')}"></textarea></div><button class="btn block lg" type="submit">${t('inv.send2')}</button></form>`);
    el.querySelector('#df').addEventListener('submit', async e => {
      e.preventDefault();
      try { const r = await busy(e.currentTarget.querySelector('button'), () => submitRsvp(inv.id, guest.id, { attending: false, note: el.querySelector('#nt').value, tables })); Object.assign(guest, r); tables = await listTables(inv.id).catch(() => tables); close(); draw(); ok(t('inv.declineThanks')); } catch (x) { fail(x.message); }
    });
  }
  function feedbackModal() {
    const wa = settings.whatsappNumber;
    const { el, close } = openModal(html`<form class="iv-form stack" id="ff"><h3>${t('inv.fbTitle')}</h3><p class="muted small" style="margin:0">${t('inv.fbSub')}</p>
      <div class="field"><label for="fn">${t('inv.f.fullName')}</label><input id="fn" name="name" value="${guest?.name || ''}" maxlength="60"></div>
      <div class="field"><label for="fp">${t('inv.g.phone')}</label><input id="fp" name="phone" type="tel" value="${guest?.phone || ''}" maxlength="20"></div>
      <div class="field"><label for="fm">${t('inv.fbMsg')}</label><textarea id="fm" name="message" maxlength="500" placeholder="${t('inv.fbPh')}"></textarea></div>
      <button class="btn block" type="submit">${t('inv.send2')}</button></form>`);
    const f = el.querySelector('#ff');
    f.addEventListener('submit', async e => {
      e.preventDefault(); const v = { name: f.name.value, phone: f.phone.value, message: f.message.value };
      try { await busy(f.querySelector('button[type=submit]'), () => sendFeedback(inv.id, guest?.id, v)); } catch (x) { return fail(x.message); }
      if (!wa) { ok(t('inv.fbThanks')); return close(); }
      f.innerHTML = `<div class="center stack" style="padding:.5rem 0"><h3>${t('inv.fbThanks')}</h3><p class="muted small" style="margin:0">${t('inv.fbWaSub')}</p></div>`;
      const b = document.createElement('a'); b.className = 'btn block lg'; b.target = '_blank'; b.rel = 'noopener'; b.href = waLink(wa, `${v.name} (${v.phone})\n${v.message}`); b.innerHTML = `${ico('whatsapp')} ${t('inv.fbWaBtn')}`;
      const c = document.createElement('button'); c.type = 'button'; c.className = 'btn secondary block'; c.textContent = t('common.close'); c.onclick = close;
      f.firstChild.append(b, c);
    });
  }
  draw(); intro();
}
