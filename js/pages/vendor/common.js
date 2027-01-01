import { html, empty, ico } from '../../components/ui.js';
import { t } from '../../i18n/i18n.js';
import { getMyVendor, getSettings, listMyCommissions, listMyPayouts, listVendorRequests, getMyPayoutInfo, heartbeat } from '../../services/vendors.js';
import { vendorStats, thresholdOf } from '../../utils/vendors.js';

let timer = null;
export function startHeartbeat() {
  if (timer) return;
  heartbeat();
  timer = setInterval(() => {
    if (!location.hash.startsWith('#/vendor') || document.hidden) { if (!location.hash.startsWith('#/vendor')) { clearInterval(timer); timer = null; } return; }
    heartbeat();
  }, 120000);
}

export async function vendorCtx() {
  const vendor = await getMyVendor();
  if (!vendor) return { vendor: null };
  const [settings, commissions, payouts, bookings, payoutInfo] = await Promise.all([getSettings(), listMyCommissions(), listMyPayouts(), listVendorRequests(), getMyPayoutInfo()]);
  const stats = vendorStats(commissions, thresholdOf(settings));
  if (vendor.status === 'VERIFIED') startHeartbeat();
  return { vendor, settings, commissions, payouts, bookings, payoutInfo, stats };
}

export const noVendor = () => html`<div class="card">${empty(t('vd.noVendorTitle'), t('vd.noVendorText'), 'sparkle')}<div class="row" style="justify-content:center;margin-top:.5rem"><a class="btn lg" href="#/vendor/setup">${ico('sparkle')} ${t('vd.register')}</a></div></div>`;
