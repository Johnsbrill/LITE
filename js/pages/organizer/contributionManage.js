import { html, mount, ico, empty, busy, badge, copyLine, copyText, initials, stat } from '../../components/ui.js';
import { openModal, confirmDialog } from '../../components/modal.js';
import { t } from '../../i18n/i18n.js';
import * as svc from '../../services/contributions.js';
import { memberStatus, balanceOf, groupStats, percent, parseMemberLines, parseAmount, buildReminder, DEFAULT_REMINDER, contributionUrl, PROVIDERS } from '../../utils/contrib.js';
import { normalizePhone } from '../../utils/invite.js';
import { money, fmtDateTime, toCsv, downloadText } from '../../utils/format.js';
import { waLink, waShare } from '../../utils/whatsapp.js';
import { store } from '../../store.js';
import { fail, ok } from '../../components/toast.js';
import { confetti } from '../../utils/fx.js';

const CLS = { PAID: 'ok', PARTIAL: 'mid', UNPAID: 'no' };

export async function render({ outlet, params, navigate }) {
  const c = await svc.getContribution(params.id);
  if (!c || c.ownerId !== store.user.uid) return navigate('/organizer/contributions', { replace: true });
  let members = [], phones = {}, payments = [], filter = 'ALL', q = '', lang = store.lang === 'sw' ? 'sw' : 'en';
  const url = (mid = '') => contributionUrl(c.id, mid, { origin: location.origin, pathname: location.pathname, hostname: location.hostname, clean: location.protocol.startsWith('http') && !/^(localhost|127\.)/.test(location.hostname) });
  const load = async () => { [members, phones, payments] = await Promise.all([svc.listMembers(c.id), svc.listPrivate(c.id), svc.listPayments(c.id)]); const fresh = await svc.getContribution(c.id); Object.assign(c, fresh); };
  await load();
  const tpl = () => (lang === 'sw' ? c.msgSw : c.msgEn) || DEFAULT_REMINDER[lang];
  const msgFor = m => buildReminder(tpl(), { name: m.name, title: c.title, pledge: money(m.pledge, c.currency), paid: money(m.paid, c.currency), balance: money(balanceOf(m), c.currency), link: url(m.id), pay: `${c.payProvider} ${c.payNumber} (${c.payName})`, organizer: store.user.profile?.fullName || c.ownerName || '' });

  const filtered = () => members.filter(m => (filter === 'ALL' || memberStatus(m) === filter) && (!q || m.name.toLowerCase().includes(q) || (phones[m.id] || '').includes(q)));
  const pending = () => payments.filter(p => p.status === 'PENDING');

  const view = () => {
    const st = groupStats(c, members), pend = pending(), list = filtered();
    mount(outlet, html`<div class="stack"><a href="#/organizer/contributions" class="small">${ico('chevronL')} ${t('con.myTitle')}</a>
    <div class="page-head" style="margin-top:.5rem"><div><h2>${c.title}</h2><p>${t('con.cat.' + (c.category || 'other'))}${c.deadline ? ` · ${c.deadline}` : ''}</p></div><div class="row">${badge(c.status)}<a class="btn secondary sm" href="#/organizer/contribution/${c.id}/edit">${ico('edit')} ${t('common.edit')}</a></div></div>
    <div class="card accent stack"><h3>${t('con.linkTitle')}</h3><p class="muted small" style="margin:0">${t('con.linkHelp')}</p>${copyLine(url())}
      <div class="row"><a class="btn" href="${waShare(t('con.shareText', { title: c.title, link: url() }))}" target="_blank" rel="noopener">${ico('whatsapp')} ${t('con.share')}</a><a class="btn secondary" href="#/c/${c.id}" target="_blank" rel="noopener">${ico('link')} ${t('con.openPage')}</a>
      <button class="btn ghost" id="toggle">${c.status === 'ACTIVE' ? t('con.close') : t('con.reopen')}</button></div></div>
    <div class="grid kpis">${stat(t('con.raised'), money(c.raised || 0, c.currency), c.goal > 0 ? `${percent(c.raised, c.goal)}% ${t('con.ofGoal')}` : '')}${stat(t('con.pledged'), money(st.pledged, c.currency))}${stat(t('con.outstanding'), money(st.outstanding, c.currency))}${stat(t('con.members'), st.count, `${st.PAID} ${t('con.st.PAID')} · ${st.PARTIAL} ${t('con.st.PARTIAL')} · ${st.UNPAID} ${t('con.st.UNPAID')}`)}</div>
    ${pend.length ? html`<div class="card stack"><h3>${ico('clock')} ${t('con.claims')} <span class="badge warning">${pend.length}</span></h3><ul class="ct-claims">${pend.map(p => html`<li><div><b>${p.memberName}</b> · ${money(p.amount, c.currency)}<div class="small muted">${p.method || ''} ${p.reference ? '· ' + p.reference : ''} · ${fmtDateTime(p.createdAt)}</div>${p.note ? html`<div class="small">${p.note}</div>` : ''}</div><div class="row"><button class="btn sm" data-ok="${p.id}">${ico('check')} ${t('con.approve')}</button><button class="btn secondary sm" data-no="${p.id}">${ico('x')} ${t('con.reject')}</button></div></li>`)}</ul></div>` : ''}
    <div class="grid g2" style="align-items:start">
      <div class="card stack" id="add"><h3>${t('con.addMember')}</h3><form id="mf" class="stack" novalidate><div class="field"><label for="mn">${t('con.f.name')}</label><input id="mn" name="name" maxlength="60"></div>
        <div class="grid g2"><div class="field"><label for="mp">${t('con.f.phone')}</label><input id="mp" name="phone" type="tel" maxlength="20" placeholder="0712 345 678"></div><div class="field"><label for="mg">${t('con.f.pledge')}</label><input id="mg" name="pledge" inputmode="numeric" placeholder="0"></div></div>
        <button class="btn" type="submit">${ico('plus')} ${t('con.add')}</button></form>
        <details><summary>${t('con.bulk')}</summary><div class="field" style="margin-top:.6rem"><textarea id="bulk" rows="5" placeholder="Asha John, 0712345678, 50000&#10;Juma Ali, 0755123456, 30000"></textarea><span class="hint">${t('con.bulkHint')}</span></div><button class="btn secondary" id="bulkgo" type="button">${t('con.bulkGo')}</button></details></div>
      <div class="card stack"><h3>${t('con.remTitle')}</h3><p class="muted small" style="margin:0">${t('con.remHelp')}</p>
        <div class="seg" id="lseg"><button type="button" data-l="sw" class="${lang === 'sw' ? 'on' : ''}">Kiswahili</button><button type="button" data-l="en" class="${lang === 'en' ? 'on' : ''}">English</button></div>
        <textarea id="msgt" rows="9">${tpl()}</textarea><div class="msg-chips">${['name', 'title', 'pledge', 'paid', 'balance', 'link', 'pay', 'organizer'].map(k => html`<button type="button" class="chip" data-ph="${k}">{${k}}</button>`)}</div>
        <div class="row"><button class="btn secondary" id="msgsave">${t('con.saveMsg')}</button><button class="btn" id="remall">${ico('mail')} ${t('con.remindAll', { n: members.filter(m => balanceOf(m) > 0).length })}</button></div></div></div>
    <div class="card stack"><div class="row between" style="flex-wrap:wrap"><h3 style="margin:0">${t('con.memberList')}</h3><div class="row"><button class="btn secondary sm" id="csv">${ico('download')} CSV</button></div></div>
      <div class="row" style="flex-wrap:wrap"><input id="q" type="search" placeholder="${t('con.search')}" value="${q}" style="flex:1;min-width:160px"><div class="seg" id="fseg">${['ALL', 'UNPAID', 'PARTIAL', 'PAID'].map(k => html`<button type="button" data-f="${k}" class="${filter === k ? 'on' : ''}">${k === 'ALL' ? t('common.all') : t('con.st.' + k)}</button>`)}</div></div>
      ${list.length ? html`<ul class="ct-members">${list.map(m => { const s = memberStatus(m); return html`<li><span class="ct-av">${initials(m.name)}</span><div class="mi"><b>${m.name}</b><div class="small muted">${phones[m.id] || t('con.noPhone')}${m.remindCount ? ` · ${t('con.reminded', { n: m.remindCount })}` : ''}</div></div>
        <div class="mn"><span class="ct-st ${CLS[s]}">${t('con.st.' + s)}</span><div class="small"><b>${money(m.paid, c.currency)}</b> / ${money(m.pledge, c.currency)}</div></div>
        <div class="ma"><button class="btn sm" data-pay="${m.id}">${ico('wallet')} ${t('con.record')}</button>${balanceOf(m) > 0 && phones[m.id] ? html`<a class="btn secondary sm" data-rem="${m.id}" target="_blank" rel="noopener" href="${waLink(phones[m.id], msgFor(m))}">${ico('whatsapp')}</a>` : ''}<button class="btn ghost sm" data-copy="${m.id}" title="${t('con.copyLink')}">${ico('link')}</button><button class="btn ghost sm" data-edit="${m.id}">${ico('edit')}</button><button class="btn ghost sm" data-del="${m.id}">${ico('trash')}</button></div></li>`; })}</ul>` : empty(t('con.noMembers'), t('con.noMembersText'), 'users')}</div></div>`);
    wire();
  };

  const refresh = async () => { await load(); view(); };
  const guard = (btn, fn) => async () => { try { await busy(btn, fn); } catch (x) { fail(x.message); } };

  function recordModal(m) {
    const { el, close } = openModal(html`<form class="iv-form stack" id="rf" novalidate><h3>${t('con.recordTitle', { name: m.name })}</h3><p class="muted small" style="margin:0">${t('con.balance')}: <b>${money(balanceOf(m), c.currency)}</b></p>
      <div class="field"><label for="ra">${t('con.f.amount')} (${c.currency})</label><input id="ra" name="amount" inputmode="numeric" value="${balanceOf(m) || ''}"></div>
      <div class="field"><label for="rm">${t('con.f.method')}</label><select id="rm" name="method">${PROVIDERS.map(p => html`<option ${p === c.payProvider ? 'selected' : ''}>${p}</option>`)}</select></div>
      <div class="field"><label for="rr">${t('con.f.reference')}</label><input id="rr" name="reference" maxlength="60"></div>
      <button class="btn block lg" type="submit">${t('con.record')}</button></form>`);
    el.querySelector('#rf').addEventListener('submit', async e => {
      e.preventDefault(); const f = e.currentTarget, amount = parseAmount(f.amount.value); if (!Number.isFinite(amount) || amount <= 0) return fail(t('con.err.amount'));
      try { await busy(f.querySelector('button'), () => svc.recordPayment(c.id, m.id, { amount, method: f.method.value, reference: f.reference.value })); close(); ok(t('con.recorded')); if (c.goal > 0 && (Number(c.raised) + amount) >= c.goal) confetti(); await refresh(); } catch (x) { fail(x.message); }
    });
  }
  function editModal(m) {
    const { el, close } = openModal(html`<form class="iv-form stack" id="ef" novalidate><h3>${t('con.editMember')}</h3><div class="field"><label for="en">${t('con.f.name')}</label><input id="en" name="name" value="${m.name}" maxlength="60"></div>
      <div class="field"><label for="ep">${t('con.f.phone')}</label><input id="ep" name="phone" type="tel" value="${phones[m.id] || ''}" maxlength="20"></div><div class="field"><label for="eg">${t('con.f.pledge')}</label><input id="eg" name="pledge" inputmode="numeric" value="${m.pledge}"></div>
      <button class="btn block lg" type="submit">${t('common.save')}</button></form>`);
    el.querySelector('#ef').addEventListener('submit', async e => {
      e.preventDefault(); const f = e.currentTarget, pledge = parseAmount(f.pledge.value || '0'), ph = f.phone.value.trim();
      if (f.name.value.trim().length < 2) return fail(t('con.err.name')); if (!Number.isFinite(pledge) || pledge < 0) return fail(t('con.err.amount')); if (ph && !normalizePhone(ph)) return fail(t('con.err.phone'));
      try { await busy(f.querySelector('button'), () => svc.updateMember(c.id, m.id, { name: f.name.value.trim(), pledge, phone: ph ? normalizePhone(ph) : '' })); close(); ok(t('common.saved')); await refresh(); } catch (x) { fail(x.message); }
    });
  }
  function queueModal() {
    const todo = members.filter(m => balanceOf(m) > 0 && phones[m.id]);
    const { el } = openModal(html`<div class="iv-form stack"><h3>${t('con.queueTitle')}</h3><p class="muted small" style="margin:0">${t('con.queueHelp')}</p>${todo.length ? html`<ul class="ct-queue">${todo.map(m => html`<li><div><b>${m.name}</b><div class="small muted">${money(balanceOf(m), c.currency)}</div></div><div class="row"><a class="btn sm" data-q="${m.id}" target="_blank" rel="noopener" href="${waLink(phones[m.id], msgFor(m))}">${ico('whatsapp')}</a><a class="btn secondary sm" data-qs="${m.id}" href="sms:${phones[m.id]}?body=${encodeURIComponent(msgFor(m))}">${ico('mail')} SMS</a></div></li>`)}</ul>` : html`<p class="center muted">${t('con.nobodyOwes')}</p>`}<button class="btn secondary block" data-close>${t('common.close')}</button></div>`);
    el.addEventListener('click', async e => { const a = e.target.closest('[data-q],[data-qs]'); if (!a) return; const id = a.dataset.q || a.dataset.qs; const m = members.find(x => x.id === id); try { await svc.markReminded(c.id, id, m.remindCount); m.remindCount = (m.remindCount || 0) + 1; a.closest('li').classList.add('done'); } catch { /* ignore */ } });
  }

  function wire() {
    outlet.querySelector('#toggle').onclick = guard(outlet.querySelector('#toggle'), async () => { await svc.setContributionStatus(c.id, c.status === 'ACTIVE' ? 'CLOSED' : 'ACTIVE'); c.status = c.status === 'ACTIVE' ? 'CLOSED' : 'ACTIVE'; view(); });
    outlet.querySelectorAll('[data-ok],[data-no]').forEach(b => b.onclick = guard(b, async () => { await svc.reviewClaim(c.id, b.dataset.ok || b.dataset.no, !!b.dataset.ok); ok(t('common.saved')); await refresh(); }));
    outlet.querySelector('#mf').addEventListener('submit', async e => {
      e.preventDefault(); const f = e.currentTarget, name = f.name.value.trim(), ph = f.phone.value.trim(), pledge = f.pledge.value ? parseAmount(f.pledge.value) : 0;
      if (name.length < 2) return fail(t('con.err.name')); if (ph && !normalizePhone(ph)) return fail(t('con.err.phone')); if (!Number.isFinite(pledge) || pledge < 0) return fail(t('con.err.amount'));
      try { await busy(f.querySelector('button'), () => svc.addMembers(c.id, [{ name, phone: ph ? normalizePhone(ph) : '', pledge }], members.length)); ok(t('con.added')); await refresh(); } catch (x) { fail(x.message); }
    });
    outlet.querySelector('#bulkgo').onclick = guard(outlet.querySelector('#bulkgo'), async () => {
      const r = parseMemberLines(outlet.querySelector('#bulk').value); if (!r.members.length) return fail(t('con.bulkNone'));
      const known = new Set(Object.values(phones).filter(Boolean)); const fresh = r.members.filter(m => !m.phone || !known.has(m.phone));
      await svc.addMembers(c.id, fresh, members.length); ok(t('con.bulkDone', { n: fresh.length, s: r.bad.length + (r.members.length - fresh.length) })); await refresh();
    });
    outlet.querySelector('#lseg').onclick = e => { const b = e.target.closest('[data-l]'); if (!b) return; lang = b.dataset.l; view(); };
    const msgt = outlet.querySelector('#msgt');
    outlet.querySelectorAll('[data-ph]').forEach(b => b.onclick = () => { const s = msgt.selectionStart; msgt.setRangeText(`{${b.dataset.ph}}`, s, msgt.selectionEnd, 'end'); msgt.focus(); });
    outlet.querySelector('#msgsave').onclick = guard(outlet.querySelector('#msgsave'), async () => { const key = lang === 'sw' ? 'msgSw' : 'msgEn'; await svc.saveContribution(c.id, { ...c, [key]: msgt.value }); c[key] = msgt.value; ok(t('common.saved')); });
    outlet.querySelector('#remall').onclick = queueModal;
    outlet.querySelector('#q').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); const pos = e.target.selectionStart; view(); const n = outlet.querySelector('#q'); n.focus(); n.setSelectionRange(pos, pos); });
    outlet.querySelector('#fseg').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f; view(); };
    outlet.querySelector('#csv').onclick = () => downloadText(`contribution-${c.id}.csv`, toCsv([['Name', 'Phone', 'Pledge', 'Paid', 'Balance', 'Status'], ...members.map(m => [m.name, phones[m.id] || '', m.pledge, m.paid, balanceOf(m), memberStatus(m)])]));
    outlet.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => recordModal(members.find(m => m.id === b.dataset.pay)));
    outlet.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editModal(members.find(m => m.id === b.dataset.edit)));
    outlet.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => { await copyText(url(b.dataset.copy)); ok(t('common.copied')); });
    outlet.querySelectorAll('[data-rem]').forEach(b => b.addEventListener('click', async () => { const m = members.find(x => x.id === b.dataset.rem); try { await svc.markReminded(c.id, m.id, m.remindCount); } catch { /* ignore */ } }));
    outlet.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { const m = members.find(x => x.id === b.dataset.del); if (!await confirmDialog({ title: t('con.delMember'), message: t('con.delMemberText', { name: m.name }), danger: true })) return; try { await svc.deleteMember(c.id, m.id); ok(t('common.saved')); await refresh(); } catch (x) { fail(x.message); } });
  }
  view();
}
