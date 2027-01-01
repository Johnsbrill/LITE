import { normalizePhone } from './invite.js';

export const VENDOR_CATEGORIES = ['mc', 'dj', 'photographer', 'videographer', 'content', 'decor', 'makeup', 'sound', 'cake', 'catering'];
export const PACKAGE_SYSTEMS = ['none', 'invitation', 'ticket', 'contribution', 'full'];
export const MAX_PACKAGES = 8;
export const MAX_PORTFOLIO = 8;

const fail = msg => { throw Object.assign(new Error(msg), { code: 'app/error' }); };
const text = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const https = (v, label) => { const s = String(v || '').trim(); if (!s) return ''; try { if (new URL(s).protocol === 'https:') return s.slice(0, 500); } catch { /* fallthrough */ } return fail(`${label} must be a valid https link.`); };

export function haversineKm(a, b) {
  if (![a?.lat, a?.lng, b?.lat, b?.lng].every(Number.isFinite)) return null;
  const R = 6371, rad = x => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const fmtKm = km => (km == null ? '' : km < 1 ? '<1 km' : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`);
export const commissionOf = (price, pct) => Math.round(Number(price || 0) * Number(pct || 0)) / 100;

export function sanitizePackages(list) {
  const out = [];
  for (const p of Array.isArray(list) ? list : []) {
    const name = text(p?.name, 60); if (!name) continue;
    const price = Number(p?.price);
    if (!Number.isFinite(price) || price < 0) fail(`Package "${name}" needs a valid price.`);
    out.push({ name, description: text(p?.description, 300), price: Math.round(price), duration: text(p?.duration, 40), system: PACKAGE_SYSTEMS.includes(p?.system) ? p.system : 'none' });
  }
  if (out.length > MAX_PACKAGES) fail(`You can list up to ${MAX_PACKAGES} packages.`);
  return out;
}

export function sanitizeVendor(input) {
  const name = text(input.name, 60); if (name.length < 2) fail('Business or stage name is required.');
  if (!VENDOR_CATEGORIES.includes(input.category)) fail('Choose a category.');
  const city = text(input.city, 60); if (city.length < 2) fail('City is required.');
  const phone = normalizePhone(input.phone); if (!phone) fail('Enter a valid phone number.');
  const wa = String(input.whatsapp || '').replace(/\D/g, '');
  if (wa && (wa.length < 9 || wa.length > 15)) fail('WhatsApp number is not valid.');
  const rate = Number(input.rateFrom || 0); if (!Number.isFinite(rate) || rate < 0) fail('Starting price is not valid.');
  const round = v => (v === '' || v == null ? null : Math.round(Number(v) * 100) / 100);
  const payMode = PAY_MODES.includes(input.payMode) ? input.payMode : 'both';
  const payNumber = String(input.payNumber || '').replace(/\D/g, '');
  if (payNumber && (payNumber.length < 9 || payNumber.length > 15)) fail('Payment number is not valid.');
  if (payMode !== 'cash' && !payNumber) fail('Enter the number clients should send mobile money to.');
  const lat = round(input.lat), lng = round(input.lng);
  if ((lat == null) !== (lng == null) || (lat != null && (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180))) fail('Location is not valid.');
  const portfolio = (Array.isArray(input.portfolio) ? input.portfolio : []).map(u => https(u, 'Portfolio image')).filter(Boolean);
  if (portfolio.length > MAX_PORTFOLIO) fail(`Portfolio is limited to ${MAX_PORTFOLIO} images.`);
  return {
    name, category: input.category, bio: text(input.bio, 800), city, phone, whatsapp: wa,
    photoUrl: https(input.photoUrl, 'Photo'), coverUrl: https(input.coverUrl, 'Cover'),
    instagram: text(input.instagram, 80), tiktok: text(input.tiktok, 80), website: https(input.website, 'Website'),
    rateFrom: Math.round(rate), currency: 'TZS', lat, lng, payMode, payNumber, available: input.available !== false, packages: sanitizePackages(input.packages), portfolio,
  };
}

export const LITE_SYSTEMS = ['invitation', 'ticket'];
export const PAY_MODES = ['cash', 'mobile', 'both'];
export const ONLINE_WINDOW_MS = 6 * 60000;
export const DEFAULT_THRESHOLD = 10;

export const systemsOf = sys => (sys === 'full' ? ['invitation', 'ticket'] : LITE_SYSTEMS.includes(sys) ? [sys] : []);

export function commissionPctFor(settings, system) {
  const m = settings?.vendorCommissions;
  const v = Number(m && typeof m === 'object' ? m[system] : NaN);
  return Number.isFinite(v) && v >= 0 ? v : 0;
}

export const thresholdOf = settings => {
  const v = Number(settings?.vendorPayoutThreshold);
  return Number.isInteger(v) && v >= 0 ? v : DEFAULT_THRESHOLD;
};

export function vendorStats(commissions, threshold = DEFAULT_THRESHOLD) {
  const list = commissions || [], paid = list.filter(c => c.status === 'PAID'), open = list.filter(c => c.status !== 'PAID');
  const sum = a => a.reduce((s, c) => s + Number(c.amount || 0), 0);
  const customers = new Set(list.map(c => c.clientUid)).size;
  const eligible = customers >= threshold;
  return { customers, earned: sum(list), paid: sum(paid), unpaid: sum(open), unpaidCount: open.length, eligible, remaining: Math.max(0, threshold - customers), pct: threshold > 0 ? Math.min(100, Math.round(customers / threshold * 100)) : 100, threshold };
}

export function presenceOf(v, now = Date.now()) {
  const ms = v?.lastSeen?.toMillis ? v.lastSeen.toMillis() : (v?.lastSeen?.seconds ? v.lastSeen.seconds * 1000 : 0);
  const online = v?.available !== false && ms > 0 && now - ms < ONLINE_WINDOW_MS;
  return { online, lastSeenMs: ms };
}

export function priceBreakdown(pkg, settings, currency = 'TZS') {
  const vendorFee = Number(pkg?.price || 0), lite = [];
  for (const sys of systemsOf(pkg?.system)) {
    if (sys === 'invitation') lite.push({ system: sys, amount: Number(settings?.invitationUnitPrice || 0) * Number(settings?.invitationMinCards || 1), unit: Number(settings?.invitationUnitPrice || 0), cards: Number(settings?.invitationMinCards || 1) });
    if (sys === 'ticket') lite.push({ system: sys, amount: Number(settings?.activationFee || 0) });
  }
  return { vendorFee, lite, liteTotal: lite.reduce((s, x) => s + x.amount, 0), currency, total: vendorFee + lite.reduce((s, x) => s + x.amount, 0) };
}

export function periodKey(date, unit) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
  return unit === 'year' ? `${y}` : unit === 'month' ? `${y}-${m}` : `${y}-${m}-${dd}`;
}

export const vendorWa = v => String(v?.whatsapp || v?.phone || '').replace(/\D/g, '');
