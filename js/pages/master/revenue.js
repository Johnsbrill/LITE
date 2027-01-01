import { html, mount, empty, badge } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { listActivations } from '../../services/data.js';
import { listInvitationPayments } from '../../services/invitations.js';
import { listAllCommissions, listAllPayouts } from '../../services/vendors.js';
import { periodKey } from '../../utils/vendors.js';
import { money, toDate } from '../../utils/format.js';
import { kpi, kpis } from '../../components/dash.js';

const SERVICES = [['ticket', 'ma.svcTicket'], ['invitation', 'ma.svcInvitation'], ['topup', 'ma.svcTopup']];
const UNITS = ['day', 'month', 'year'];

export async function render({ outlet, query }) {
  const unit = UNITS.includes(query.unit) ? query.unit : 'month';
  const [acts, invs, comms, pays] = await Promise.all([listActivations(), listInvitationPayments(), listAllCommissions().catch(() => []), listAllPayouts().catch(() => [])]);
  const sales = [
    ...acts.filter(p => p.status === 'APPROVED').map(p => ({ svc: 'ticket', amount: Number(p.amount) || 0, at: toDate(p.reviewedAt || p.createdAt), ref: p.reference, who: p.organizerName, what: p.eventName })),
    ...invs.filter(p => p.status === 'APPROVED').map(p => ({ svc: p.purpose === 'topup' ? 'topup' : 'invitation', amount: Number(p.amount) || 0, at: toDate(p.reviewedAt || p.createdAt), ref: p.reference, who: p.ownerName, what: p.invTitle })),
  ].filter(x => x.at).sort((a, b) => b.at - a.at);
  const cur = acts[0]?.currency || invs[0]?.currency || 'TZS', m = v => money(v, cur);
  const sum = a => a.reduce((s, x) => s + x.amount, 0);
  const gross = sum(sales), commEarned = comms.reduce((s, c) => s + Number(c.amount || 0), 0), paidOut = pays.reduce((s, p) => s + Number(p.amount || 0), 0);
  const net = gross - commEarned;
  const rec = new Map();
  const bucket = (d, f) => { const k = periodKey(d, unit); const r = rec.get(k) || { k, gross: 0, comm: 0, out: 0, n: 0 }; f(r); rec.set(k, r); };
  sales.forEach(x => bucket(x.at, r => { r.gross += x.amount; r.n += 1; }));
  comms.forEach(c => { const d = toDate(c.createdAt); if (d) bucket(d, r => { r.comm += Number(c.amount || 0); }); });
  pays.forEach(p => { const d = toDate(p.createdAt); if (d) bucket(d, r => { r.out += Number(p.amount || 0); }); });
  const rows = [...rec.values()].sort((a, b) => b.k.localeCompare(a.k));
  const chart = rows.slice(0, 12).reverse(), max = Math.max(1, ...chart.map(r => r.gross));
  const svc = SERVICES.map(([k, label]) => { const g = sum(sales.filter(x => x.svc === k)); const c = comms.filter(x => (k === 'ticket' ? x.product === 'ticket' : k === 'invitation' ? x.product === 'invitation' : false)).reduce((s, x) => s + Number(x.amount || 0), 0); return { k, label, n: sales.filter(x => x.svc === k).length, g, c, net: g - c }; });
  mount(outlet, html`<div class="page-head"><div><h2>${t('nav.master.revenue')}</h2><p>${t('ma.revenueSub')}</p></div><div class="seg">${UNITS.map(u => html`<a href="#/master/revenue?unit=${u}"><button type="button" class="${unit === u ? 'on' : ''}">${t('ma.unit.' + u)}</button></a>`)}</div></div>
    ${kpis([kpi(t('ma.gross'), m(gross), `${sales.length} ${t('ma.approvedPayments')}`, 'money'), kpi(t('ma.commEarned'), m(commEarned), t('ma.commEarnedHint'), 'users', 'warn'), kpi(t('ma.commPaid'), m(paidOut), t('ma.commPaidHint'), 'check'), kpi(t('ma.netProfit'), m(net), t('ma.netHint'), 'chart', 'good'), kpi(t('ma.cashAfterPayouts'), m(gross - paidOut), t('ma.cashHint'), 'wallet')])}
    <div class="card stack" style="margin-bottom:1rem"><h3 style="margin:0">${t('ma.trend')}</h3>${chart.length ? html`<div class="chart">${chart.map(r => html`<div class="col" title="${r.k}: ${m(r.gross)}"><i style="height:${Math.round(r.gross / max * 100)}%"></i><span>${r.k.slice(unit === 'day' ? 5 : 0)}</span></div>`)}</div><div class="legend"><span><b style="background:var(--primary)"></b>${t('ma.gross')}</span></div>` : empty(t('act.none'), '')}</div>
    <div class="card stack" style="margin-bottom:1rem"><h3 style="margin:0">${t('ma.byService')}</h3><div class="table-wrap"><table class="table"><thead><tr><th>${t('ma.service')}</th><th class="num">${t('ma.sales')}</th><th class="num">${t('ma.gross')}</th><th class="num">${t('ma.commission')}</th><th class="num">${t('ma.netProfit')}</th></tr></thead><tbody>${svc.map(x => html`<tr><td><b>${t(x.label)}</b></td><td class="num">${x.n}</td><td class="num">${m(x.g)}</td><td class="num">${m(x.c)}</td><td class="num"><b>${m(x.net)}</b></td></tr>`)}<tr><td><b>${t('bk.total')}</b></td><td class="num">${sales.length}</td><td class="num"><b>${m(gross)}</b></td><td class="num"><b>${m(commEarned)}</b></td><td class="num"><b>${m(net)}</b></td></tr></tbody></table></div></div>
    <div class="card stack"><h3 style="margin:0">${t('ma.records')}</h3>${rows.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>${t('ma.period')}</th><th class="num">${t('ma.sales')}</th><th class="num">${t('ma.gross')}</th><th class="num">${t('ma.commission')}</th><th class="num">${t('ma.netProfit')}</th><th class="num">${t('ma.commPaid')}</th></tr></thead><tbody>${rows.map(r => html`<tr><td><b>${r.k}</b></td><td class="num">${r.n}</td><td class="num">${m(r.gross)}</td><td class="num">${m(r.comm)}</td><td class="num"><b>${m(r.gross - r.comm)}</b></td><td class="num">${m(r.out)}</td></tr>`)}</tbody></table></div>` : empty(t('act.none'), '')}</div>
    ${sales.length ? html`<div class="card stack" style="margin-top:1rem"><h3 style="margin:0">${t('ma.payments')}</h3><div class="table-wrap"><table class="table"><tbody>${sales.slice(0, 100).map(x => html`<tr><td class="mono">${x.ref || ''}</td><td>${x.what || ''}<div class="small muted">${x.who || ''}</div></td><td>${badge('APPROVED')}<div class="small muted">${t(SERVICES.find(s => s[0] === x.svc)[1])}</div></td><td class="num"><b>${m(x.amount)}</b><div class="small muted">${x.at.toLocaleDateString()}</div></td></tr>`)}</tbody></table></div></div>` : ''}`);
}
