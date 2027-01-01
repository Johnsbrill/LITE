import { html, mount, ico, empty, copyLine, alertBox } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { money } from '../../utils/format.js';
import { waShare } from '../../utils/whatsapp.js';
import { vendorUrl, vendorPackageUrl } from '../../utils/share.js';
import { breakdownHtml } from '../../components/breakdown.js';
import { vendorCtx, noVendor } from './common.js';

export async function render({ outlet }) {
  const c = await vendorCtx();
  if (!c.vendor) return mount(outlet, html`<div class="page-head"><div><h2>${t('vd.packages')}</h2></div></div>${noVendor()}`);
  const { vendor: v, settings } = c, pk = v.packages || [];
  const live = v.status === 'VERIFIED';
  mount(outlet, html`<div class="page-head"><div><h2>${t('vd.packages')}</h2><p>${t('vd.packagesSub')}</p></div><a class="btn secondary" href="#/vendor/settings?tab=packages">${ico('edit')} ${t('vd.editPackages')}</a></div>
    ${live ? '' : alertBox(t('vd.linksAfterVerify'), 'warning')}
    ${live ? html`<div class="card stack" style="margin-bottom:1rem"><h3 style="margin:0">${t('vd.profileLink')}</h3>${copyLine(vendorUrl(v.id))}</div>` : ''}
    ${pk.length ? html`<div class="stack">${pk.map((p, i) => html`<div class="card stack"><div class="row between"><div><h3 style="margin:0">${p.name}</h3><div class="small muted">${p.duration || ''} ${p.system && p.system !== 'none' ? '· ' + t('vc.sys.' + p.system) : ''}</div></div><b>${money(p.price, v.currency)}</b></div>
      ${p.description ? html`<p class="small" style="margin:0">${p.description}</p>` : ''}
      <div><div class="mini" style="margin-bottom:.3rem">${t('vd.clientSees')}</div>${breakdownHtml(p, settings, v)}</div>
      ${live ? html`<div><div class="mini" style="margin-bottom:.3rem">${t('vd.pkgLink')}</div>${copyLine(vendorPackageUrl(v.id, i))}<div class="row" style="margin-top:.5rem"><a class="btn secondary sm" target="_blank" rel="noopener" href="${waShare(t('vd.pkgShareText', { pkg: p.name, name: v.name, url: vendorPackageUrl(v.id, i) }))}">${ico('whatsapp')} ${t('vc.shareWa')}</a><a class="btn ghost sm" target="_blank" href="${vendorPackageUrl(v.id, i)}">${ico('eye')} ${t('vd.preview')}</a></div></div>` : ''}</div>`)}</div>`
      : empty(t('vd.noPackages'), t('vd.noPackagesText'), 'sparkle')}`);
}
