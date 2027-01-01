import { html } from './ui.js';
import { t } from '../i18n/i18n.js';
import { money } from '../utils/format.js';
import { priceBreakdown } from '../utils/vendors.js';

export function breakdownHtml(pkg, settings, vendor) {
  const b = priceBreakdown(pkg, settings, vendor?.currency || 'TZS'), cur = b.currency;
  const mode = vendor?.payMode || 'both';
  const how = mode === 'cash' ? t('bk.howCash') : mode === 'mobile' ? t('bk.howMobile', { num: vendor?.payNumber || '' }) : t('bk.howBoth', { num: vendor?.payNumber ? ` (${vendor.payNumber})` : '' });
  return html`<div class="split" role="group" aria-label="${t('bk.splitTitle')}">
    <div class="sr v"><div><span class="tag v">${t('bk.toVendor')}</span> <b>${pkg?.name || vendor?.name || ''}</b><small>${how}</small></div><b class="amt">${money(b.vendorFee, cur)}</b></div>
    ${b.lite.map(x => html`<div class="sr l"><div><span class="tag l">${t('bk.toLite')}</span> <b>${t('vc.sys.' + x.system)}</b><small>${x.system === 'invitation' ? t('bk.invLine', { unit: money(x.unit, cur), n: x.cards }) : t('bk.ticketLine')}</small></div><b class="amt">${money(x.amount, cur)}</b></div>`)}
    ${b.lite.length ? html`<div class="sr t"><span>${t('bk.total')}</span><span class="amt">${money(b.total, cur)}</span></div><div class="sr"><small>${t('bk.splitNote')}</small></div>` : ''}</div>`;
}
