import { html, mount, badge, empty, ico, busy, copyLine, copyText } from '../../components/ui.js';
import { openModal, confirmDialog } from '../../components/modal.js';
import { t } from '../../i18n/i18n.js';
import { getInvitation, getInvitationSettings, listGuests, addGuests, deleteGuest, markSent, deleteInvitation, saveMessages, listTables, addTables, deleteTable } from '../../services/invitations.js';
import { inviteUrl, normalizePhone, parseGuestLines, buildMessage, DEFAULT_MESSAGE, PLACEHOLDERS, smsParts, whatsappUrl, smsUrl, guestStats, COUNTRY_CODES, fmtPlainDate, fmtTime } from '../../utils/invite.js';
import { toCsv, downloadText } from '../../utils/format.js';
import { qrDataUrl } from '../../utils/qr.js';
import { appConfig } from '../../firebase/init.js';
import { store } from '../../store.js';
import { confetti } from '../../utils/fx.js';
import { fail, ok } from '../../components/toast.js';

const linkOf = (invId, gid) => inviteUrl(invId, gid, { origin: location.origin, pathname: location.pathname, hostname: location.hostname, clean: appConfig.cleanShareUrls !== false });

export async function render({ outlet, params, rerender, navigate }) {
  const inv = await getInvitation(params.id);
  if (!inv || inv.ownerId !== store.user.uid) return mount(outlet, empty(t('inv.notFound'), '', 'search'));
  const back = html`<a href="#/organizer/invitations" class="small">${ico('chevronL')} ${t('inv.myTitle')}</a>`;
  const head = html`${back}<div class="page-head" style="margin-top:.5rem"><div><h2>${inv.title}</h2><p>${fmtPlainDate(inv.date, store.lang, 'full')} · ${fmtTime(inv.time, store.lang)} · ${inv.venueName}</p></div>${badge(inv.status)}</div>`;
  if (inv.status !== 'ACTIVE') {
    const pend = inv.status === 'PENDING_VERIFICATION', susp = inv.status === 'SUSPENDED';
    mount(outlet, html`${head}<div class="card stack" style="max-width:640px"><h3>${t(susp ? 'inv.suspendedTitle' : pend ? 'inv.pendingTitle' : 'inv.lockedTitle')}</h3><p class="muted">${t(susp ? 'inv.suspended' : pend ? 'inv.pendingText' : 'inv.lockedText')}</p>
      <div class="row">${susp ? '' : html`<a class="btn" href="#/organizer/invitation/${inv.id}/pay">${ico('arrowR')} ${t(pend ? 'inv.viewPayment' : 'inv.getLink')}</a>`}${!pend && !susp ? html`<a class="btn secondary" href="#/organizer/invitation/${inv.id}/edit">${ico('edit')} ${t('common.edit')}</a><button class="btn ghost danger" id="del">${ico('trash')} ${t('common.delete')}</button>` : ''}</div></div>`);
    outlet.querySelector('#del')?.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: t('inv.deleteTitle'), message: t('inv.deleteText'), danger: true, confirmText: t('common.delete') }))) return;
      try { await deleteInvitation(inv.id); navigate('/organizer/invitations'); } catch (x) { fail(x.message); }
    });
    return;
  }

  const [guests, s, tables] = await Promise.all([listGuests(inv.id), getInvitationSettings(), listTables(inv.id)]);
  let seatsSel = 1;
  let cc = '+255', q = '', filter = 'all', lang = 'sw';
  const tpl = { sw: inv.msgTemplateSw || '', en: inv.msgTemplateEn || '' };
  const st = guestStats(guests);
  const generic = linkOf(inv.id);
  const msgFor = (g, l = lang) => buildMessage(tpl[l], { name: g.name, event: inv.title, date: fmtPlainDate(inv.date, l, 'full'), time: fmtTime(inv.time, l), venue: [inv.venueName, inv.location].filter(Boolean).join(', '), link: g.id ? linkOf(inv.id, g.id) : generic, contact: inv.contactPhone || '', organizer: inv.hosts || inv.ownerName || '' }, l);
  const stateBadge = g => g.checkedIn ? html`<span class="badge success">${t('inv.g.in')}</span>` : g.status === 'ATTENDING' ? html`<span class="badge success">${t('inv.g.attending')}${g.partySize ? ` · ${g.partySize}` : ''}</span>` : g.status === 'DECLINED' ? html`<span class="badge danger">${t('inv.g.declined')}</span>` : html`<span class="badge warning">${t('inv.g.pending')}</span>`;
  const visible = () => guests.filter(g => (!q || (g.name + g.phone).toLowerCase().includes(q)) && (filter === 'all' || (filter === 'unsent' && !g.sentAt) || (filter === 'attending' && g.status === 'ATTENDING') || (filter === 'declined' && g.status === 'DECLINED') || (filter === 'pending' && g.status === 'INVITED') || (filter === 'in' && g.checkedIn)));
  const list = () => { const rows = visible(); return rows.length ? html`<div class="stack">${rows.map(g => html`<div class="guest-row"><div><b>${g.name}</b> <span class="meta">· ${g.phone} · ${g.seats > 1 ? t('inv.double') : t('inv.single')}${g.attendAs ? ` · ${g.attendAs}` : ''}${g.tableName ? ` · ${t('inv.tableWord')}: ${g.tableName}` : ''}</span><div class="meta">${g.sentAt ? t('inv.sentVia', { via: g.sentVia === 'sms' ? 'SMS' : 'WhatsApp' }) : t('inv.notSent')}</div></div><div>${stateBadge(g)}</div>
    <div class="acts"><button class="btn sm" data-wa="${g.id}">${ico('whatsapp')} ${g.sentAt ? t('inv.resend') : t('inv.send')}</button><button class="btn secondary sm" data-sms="${g.id}">${ico('phone')} SMS</button><button class="btn ghost sm" data-copy-link="${g.id}">${ico('copy')} ${t('inv.copyLink')}</button><button class="btn ghost sm" data-qr="${g.id}">${ico('qr')} QR</button><button class="btn ghost sm" style="color:var(--danger)" data-del="${g.id}">${ico('trash')} ${t('inv.revoke')}</button></div></div>`)}</div>` : empty(t('inv.noGuests'), t('inv.noGuestsText'), 'users'); };
  const seg = () => html`<div class="seg" id="seg"><button type="button" data-l="sw" class="${lang === 'sw' ? 'on' : ''}">Kiswahili</button><button type="button" data-l="en" class="${lang === 'en' ? 'on' : ''}">English</button></div>`;

  const used = tid => guests.filter(g => g.tableId === tid && g.status === 'ATTENDING').reduce((n, g) => n + (g.partySize || 1), 0);
  const tablesList = () => tables.length ? html`<div class="stack">${tables.map(x => html`<div class="guest-row"><div><b>${x.name}</b> <span class="meta">· ${x.group}</span><div class="meta">${t('inv.t.occupied', { used: used(x.id), cap: x.capacity })}</div></div><div><button class="btn ghost sm" style="color:var(--danger)" data-dt="${x.id}">${ico('trash')}</button></div></div>`)}</div>` : html`<p class="small muted" style="margin:0">${t('inv.t.none')}</p>`;
  const draw = () => {
    mount(outlet, html`${head}
    <div class="card accent stack"><div class="row between" style="flex-wrap:wrap"><div><b>${t('inv.yourLink')}</b><div class="small muted">${t('inv.yourLinkHelp')}</div></div><div class="row"><a class="btn" href="#/organizer/invitation/${inv.id}/scan">${ico('scan')} ${t('inv.scan')}</a><a class="btn secondary" target="_blank" rel="noopener" href="${generic}">${ico('external')} ${t('inv.openCard')}</a></div></div>${copyLine(generic)}</div>
    <div class="kpis" style="margin-top:1rem">${[['inv.k.cardsUsed', `${st.total}/${inv.cards}`], ['inv.k.responded', st.attending + st.declined], ['inv.k.pending', st.pending], ['inv.k.attending', st.attendingSeats], ['inv.k.in', st.checkedInSeats]].map(([k, v]) => html`<div class="card stat"><span class="l">${t(k)}</span><span class="v">${v}</span></div>`)}</div>
    <div class="grid g2" style="align-items:start"><form class="card stack" id="add" novalidate><h3>${t('inv.addGuest')}</h3><p class="small muted" style="margin:0">${t('inv.addHelp')}</p>
      <div class="field"><label for="gn">${t('inv.g.name')}</label><input id="gn" name="name" maxlength="60" autocomplete="off" placeholder="${t('inv.g.namePh')}"></div>
      <div class="field"><label for="gp">${t('inv.g.phone')}</label><div class="row" style="flex-wrap:nowrap"><select id="gcc" style="width:132px;flex:none">${COUNTRY_CODES.map(([c, n]) => html`<option value="${c}" ${c === cc ? 'selected' : ''}>${n} ${c}</option>`)}</select><input id="gp" name="phone" type="tel" inputmode="tel" placeholder="0712 345 678" style="min-width:0"></div></div>
      <div class="field"><label>${t('inv.g.type')}</label><div class="seg" id="sseg"><button type="button" data-s="1" class="on">${t('inv.single')}</button><button type="button" data-s="2">${t('inv.double')}</button></div></div>
      <div class="field"><label>${t('inv.msgLang')}</label>${seg()}</div>
      <div class="field"><label>${t('inv.msgPreview')}</label><div class="msg-preview" id="pvmsg"></div><span class="hint" id="pvinfo"></span></div>
      <div class="row"><button class="btn" type="button" data-add="whatsapp">${ico('whatsapp')} ${t('inv.sendWa')}</button><button class="btn secondary" type="button" data-add="sms">${ico('phone')} ${t('inv.sendSms')}</button></div>
      <div class="row"><button class="btn ghost sm" type="button" data-add="copy">${ico('copy')} ${t('inv.copyMsg')}</button><button class="btn ghost sm" type="button" data-add="save">${ico('tick')} ${t('inv.saveOnly')}</button><button class="btn ghost sm" type="button" id="cpgen">${ico('link')} ${t('inv.copyGeneric')}</button></div>
      <p class="small muted" style="margin:0">${t('inv.personalNote')}</p>
      <details><summary class="small" style="cursor:pointer">${t('inv.bulk')}</summary><div class="field" style="margin-top:.6rem"><textarea id="bulk" rows="5" placeholder="Asha John, 0712345678, 2&#10;Juma Ali, 0755123456"></textarea><span class="hint">${t('inv.bulkHint')}</span></div><button class="btn secondary" type="button" id="bulkgo">${ico('upload')} ${t('inv.bulkAdd')}</button></details></form>
    <div class="stack"><div class="card stack"><h3 style="margin:0">${t('inv.msgTitle')}</h3><p class="small muted" style="margin:0">${t('inv.msgHelp')}</p>
      <div class="row between">${seg()}<span class="small muted" id="msgcnt"></span></div>
      <div class="msg-chips" id="chips">${PLACEHOLDERS.map(k => html`<button type="button" data-ph="${k}">{${k}}</button>`)}</div>
      <textarea id="msgt" rows="10"></textarea>
      <div class="row"><button class="btn" type="button" id="msgsave">${t('inv.msgSave')}</button><button class="btn ghost" type="button" id="msgreset">${t('inv.msgReset')}</button></div></div>
    <div class="card stack"><div class="row between"><h3 style="margin:0">${t('inv.tablesTitle')}</h3><a class="btn secondary sm" href="#/organizer/invitation/${inv.id}/pay?topup=1">${ico('plus')} ${t('inv.buyCards')}</a></div><p class="small muted" style="margin:0">${t('inv.tablesHelp')}</p>
      <form id="tf" class="grid g2" novalidate><div class="field"><label>${t('inv.t.group')}</label><input name="group" maxlength="40" placeholder="${t('inv.t.groupPh')}"></div><div class="field"><label>${t('inv.t.name')}</label><input name="name" maxlength="50" placeholder="${t('inv.t.namePh')}"></div><div class="field"><label>${t('inv.t.count')}</label><input name="count" type="number" min="1" max="40" value="1"></div><div class="field"><label>${t('inv.t.capacity')}</label><input name="capacity" type="number" min="1" max="50" value="10"></div><button class="btn secondary" style="grid-column:1/-1" type="submit">${ico('plus')} ${t('inv.t.add')}</button></form>
      <div id="tlist">${tablesList()}</div></div>
    <div class="card stack"><div class="row between"><h3 style="margin:0">${t('inv.guestList')}</h3><div class="row"><button class="btn secondary sm" id="queue">${ico('mail')} ${t('inv.sendAll')}</button><button class="btn secondary sm" id="csv">${ico('download')} CSV</button></div></div>
      <div class="row"><input id="q" type="search" placeholder="${t('common.search')}" value="${q}" style="flex:1;min-width:140px"><select id="flt">${['all', 'unsent', 'pending', 'attending', 'declined', 'in'].map(k => html`<option value="${k}" ${k === filter ? 'selected' : ''}>${t('inv.flt.' + k)}</option>`)}</select></div>
      <div id="glist">${list()}</div></div></div></div>`);
    wire();
  };

  const refresh = async () => { guests.splice(0, guests.length, ...(await listGuests(inv.id))); tables.splice(0, tables.length, ...(await listTables(inv.id))); Object.assign(st, guestStats(guests)); draw(); };
  const byId = id => guests.find(g => g.id === id);
  const reList = () => { outlet.querySelector('#glist').innerHTML = list().toString(); };
  const sent = async (g, via) => { try { await markSent(inv.id, g.id, via); const x = byId(g.id) || g; x.sentVia = via; x.sentAt = { seconds: Date.now() / 1000 }; reList(); } catch (x) { fail(x.message); } };

  function wire() {
    const $ = sel => outlet.querySelector(sel), msgt = $('#msgt');
    const current = () => ({ name: $('#gn').value.trim() || (lang === 'sw' ? 'Mgeni' : 'Guest') });
    const showPreview = () => { const m = msgFor(current()); $('#pvmsg').textContent = m; const p = smsParts(m); $('#pvinfo').textContent = t('inv.smsInfo', { n: p.length, p: p.parts }); };
    const loadEditor = () => { msgt.value = tpl[lang] || DEFAULT_MESSAGE[lang]; const p = smsParts(msgt.value); $('#msgcnt').textContent = t('inv.chars', { n: p.length }); };
    const setLang = l => { lang = l; outlet.querySelectorAll('.seg:not(#sseg) button').forEach(b => b.classList.toggle('on', b.dataset.l === l)); loadEditor(); showPreview(); };
    outlet.querySelectorAll('.seg:not(#sseg)').forEach(sg => sg.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) setLang(b.dataset.l); }));
    loadEditor(); showPreview();
    $('#gn').addEventListener('input', showPreview);
    $('#gcc').onchange = e => { cc = e.target.value; };
    $('#sseg').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; seatsSel = Number(b.dataset.s); outlet.querySelectorAll('#sseg button').forEach(x => x.classList.toggle('on', x === b)); });
    msgt.addEventListener('input', () => { tpl[lang] = msgt.value.slice(0, 700); const p = smsParts(msgt.value); $('#msgcnt').textContent = t('inv.chars', { n: p.length }); showPreview(); });
    $('#chips').addEventListener('click', e => { const b = e.target.closest('[data-ph]'); if (!b) return; const a = msgt.selectionStart ?? msgt.value.length, z = msgt.selectionEnd ?? a, ins = `{${b.dataset.ph}}`; msgt.value = msgt.value.slice(0, a) + ins + msgt.value.slice(z); msgt.focus(); msgt.selectionStart = msgt.selectionEnd = a + ins.length; msgt.dispatchEvent(new Event('input')); });
    $('#msgreset').onclick = () => { tpl[lang] = ''; loadEditor(); showPreview(); };
    $('#msgsave').onclick = async e => { try { await busy(e.currentTarget, () => saveMessages(inv.id, { sw: tpl.sw, en: tpl.en })); inv.msgTemplateSw = tpl.sw; inv.msgTemplateEn = tpl.en; ok(t('inv.msgSaved')); } catch (x) { fail(x.message); } };
    $('#tf').addEventListener('submit', async e => {
      e.preventDefault(); const f = e.currentTarget, count = Math.min(40, Math.max(1, Number(f.count.value) || 1)), base = f.name.value.trim() || f.group.value.trim();
      if (!f.group.value.trim()) return fail(t('inv.t.groupReq'));
      const list = Array.from({ length: count }, (_, i) => ({ name: count === 1 ? base : `${base} ${i + 1}`, group: f.group.value.trim(), capacity: Number(f.capacity.value) }));
      try { await busy(f.querySelector('button'), () => addTables(inv.id, list)); ok(t('common.saved')); await refresh(); } catch (x) { fail(x.message); }
    });
    $('#tlist').addEventListener('click', async e => { const b = e.target.closest('[data-dt]'); if (!b) return; try { await deleteTable(inv.id, b.dataset.dt); await refresh(); } catch (x) { fail(x.message); } });
    $('#cpgen').onclick = async () => { (await copyText(generic)) ? ok(t('common.copied')) : fail(t('common.error')); };

    outlet.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', async () => {
      const name = $('#gn').value.trim(), phone = normalizePhone($('#gp').value, cc), seats = seatsSel, mode = b.dataset.add;
      if (name.length < 2) return fail(t('inv.err.guestName')); if (!phone) return fail(t('inv.err.guestPhone'));
      const dup = guests.find(g => g.phone === phone);
      try {
        const r = dup ? { guests: [dup] } : await busy(b, () => addGuests(inv.id, [{ name, phone, seats }], { maxGuests: inv.cards, existing: guests }));
        const g = r.guests[0];
        if (mode === 'copy') { (await copyText(msgFor(g))) ? ok(t('common.copied')) : fail(t('common.error')); }
        else if (mode === 'whatsapp') window.open(whatsappUrl(g.phone, msgFor(g)), '_blank', 'noopener');
        else if (mode === 'sms') window.open(smsUrl(g.phone, msgFor(g)), '_self');
        else ok(dup ? t('inv.dup') : t('inv.added'));
        if (mode === 'whatsapp' || mode === 'sms') { try { await markSent(inv.id, g.id, mode); } catch (x) { console.warn(x); } }
        await refresh();
      } catch (x) { fail(x.message); }
    }));
    $('#bulkgo').onclick = async e => {
      const { guests: list0, bad } = parseGuestLines($('#bulk').value, cc);
      if (!list0.length) return fail(t('inv.bulkNone'));
      try { const r = await busy(e.currentTarget, () => addGuests(inv.id, list0, { maxGuests: inv.cards, existing: guests })); ok(t('inv.bulkDone', { n: r.added, bad: bad.length + r.skipped })); await refresh(); } catch (x) { fail(x.message); }
    };
    $('#q').oninput = e => { q = e.target.value.trim().toLowerCase(); reList(); };
    $('#flt').onchange = e => { filter = e.target.value; reList(); };
    $('#csv').onclick = () => downloadText(`${inv.title}-guests.csv`, toCsv([[t('inv.g.name'), t('inv.g.phone'), t('inv.g.seats'), t('f.status'), t('inv.g.party'), t('inv.k.in'), 'Link'], ...guests.map(g => [g.name, g.phone, g.seats, g.status, g.partySize || 0, g.checkedIn ? g.checkedInParty || 1 : 0, linkOf(inv.id, g.id)])]));
    $('#queue').onclick = () => queue();
    $('#glist').addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      const g = byId(b.dataset.wa || b.dataset.sms || b.dataset.copyLink || b.dataset.qr || b.dataset.del); if (!g) return;
      if (b.dataset.wa) { window.open(whatsappUrl(g.phone, msgFor(g)), '_blank', 'noopener'); sent(g, 'whatsapp'); }
      else if (b.dataset.sms) { window.open(smsUrl(g.phone, msgFor(g)), '_self'); sent(g, 'sms'); }
      else if (b.dataset.copyLink) { (await copyText(linkOf(inv.id, g.id))) ? ok(t('common.copied')) : fail(t('common.error')); }
      else if (b.dataset.qr) showQr(g);
      else if (b.dataset.del) { if (await confirmDialog({ title: t('inv.delGuest'), message: g.name, danger: true, confirmText: t('inv.revoke') })) { try { await deleteGuest(inv.id, g.id); await refresh(); } catch (x) { fail(x.message); } } }
    });
  }
  async function showQr(g) {
    const url = linkOf(inv.id, g.id), img = await qrDataUrl(`LITE-INV:${inv.id}:${g.id}`, 360);
    openModal(html`<h3>${g.name}</h3><div class="center"><img src="${img}" alt="QR" style="width:240px;height:240px"></div>${copyLine(url)}<div class="row" style="justify-content:flex-end"><button class="btn secondary" data-close>${t('common.close')}</button></div>`);
  }
  function queue() {
    const todo = guests.filter(g => !g.sentAt); if (!todo.length) return ok(t('inv.allSent'));
    let i = 0;
    const { el, close } = openModal(html`<div id="qb"></div>`);
    const step = () => {
      const g = todo[i];
      if (!g) { close(); return refresh(); }
      el.querySelector('#qb').innerHTML = html`<h3>${t('inv.queueTitle')} ${i + 1}/${todo.length}</h3><p><b>${g.name}</b><br><span class="muted">${g.phone}</span></p><p class="small muted" style="white-space:pre-line">${msgFor(g)}</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-skip>${t('inv.skip')}</button><button class="btn secondary" data-sms>SMS</button><button class="btn" data-wa>${ico('whatsapp')} WhatsApp</button></div>`.toString();
    };
    el.addEventListener('click', async e => {
      const g = todo[i]; if (!g) return;
      if (e.target.closest('[data-wa]')) { window.open(whatsappUrl(g.phone, msgFor(g)), '_blank', 'noopener'); await sent(g, 'whatsapp'); i++; step(); }
      else if (e.target.closest('[data-sms]')) { window.open(smsUrl(g.phone, msgFor(g)), '_self'); await sent(g, 'sms'); i++; step(); }
      else if (e.target.closest('[data-skip]')) { i++; step(); }
    });
    step();
  }
  draw();
  if (inv.activatedAt?.seconds && Date.now() / 1000 - inv.activatedAt.seconds < 259200 && !sessionStorage.getItem('cel:' + inv.id)) { sessionStorage.setItem('cel:' + inv.id, '1'); setTimeout(confetti, 350); ok(t('inv.linkReady')); }
}
