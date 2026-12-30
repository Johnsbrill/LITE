import { html, mount, stat, empty, barsHtml, badge } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { listActivations } from '../../services/data.js';
import { listInvitationPayments } from '../../services/invitations.js';
import { money, toDate, fmtDateTime } from '../../utils/format.js';

export async function render({ outlet }) {
  const [acts, invs] = await Promise.all([listActivations(), listInvitationPayments()]);
  const ok = [...acts, ...invs.map(p => ({ ...p, eventName: p.invTitle, organizerName: p.ownerName }))].filter(p => p.status === 'APPROVED').sort((a, b) => (b.reviewedAt?.seconds || 0) - (a.reviewedAt?.seconds || 0));
  const total = ok.reduce((a, p) => a + (Number(p.amount) || 0), 0); const byMonth = {};
  for (const p of ok) { const d = toDate(p.reviewedAt || p.createdAt); const k = d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : '?'; byMonth[k] = (byMonth[k] || 0) + (Number(p.amount) || 0); }
  const byCurrency = Object.entries(ok.reduce((a, p) => { const c = p.currency || 'TZS'; a[c] = (a[c] || 0) + (Number(p.amount) || 0); return a; }, {}));
  const totalLabel = byCurrency.length <= 1 ? money(total, byCurrency[0]?.[0] || 'TZS') : byCurrency.map(([c, n]) => money(n, c)).join(' + ');
  const avgLabel = byCurrency.length <= 1 ? money(ok.length ? Math.round(total / ok.length) : 0, byCurrency[0]?.[0] || 'TZS') : (byCurrency.map(([c]) => c).join('/') || 'TZS');
  mount(outlet, html`<h2>${t('nav.master.revenue')}</h2><div class="grid g3">${stat(t('ma.revenue'), totalLabel)}${stat(t('ma.approvedPayments'), ok.length)}${stat(t('ma.avgFee'), avgLabel)}</div>
  <div class="card" style="margin-top:1rem"><h3>${t('ma.byMonth')}</h3>${ok.length ? barsHtml(Object.entries(byMonth).sort().map(([k, v]) => ({ label: k, value: v })), v => money(v, byCurrency[0]?.[0] || 'TZS')) : empty(t('act.none'), '')}</div>
  ${ok.length ? html`<div class="table-wrap" style="margin-top:1rem"><table><thead><tr><th>${t('act.reference')}</th><th>${t('f.eventName')}</th><th>${t('ma.organizer')}</th><th>${t('act.amount')}</th><th>${t('f.date')}</th></tr></thead><tbody>${ok.map(p => html`<tr><td class="mono">${p.reference}</td><td>${p.eventName}</td><td>${p.organizerName}</td><td>${money(p.amount, p.currency || 'TZS')}</td><td>${fmtDateTime(p.reviewedAt)}</td></tr>`)}</tbody></table></div>` : ''}`);
}
