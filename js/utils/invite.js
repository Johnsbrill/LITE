export const TEMPLATES = ['royal', 'emerald', 'floral', 'blush', 'wine', 'gold', 'cream', 'minimal'];
export const DESIGN_ACCENT = { royal: '#E2BF6B', emerald: '#E0BB62', floral: '#3B6EA5', blush: '#B5307A', wine: '#E8C9A0', gold: '#E3C277', cream: '#B8913F', minimal: '#2563EB' };
export const ACCENTS = ['#E2BF6B', '#3B6EA5', '#B5307A', '#2563EB', '#7C3AED', '#DB2777', '#DC2626', '#EA580C', '#D97706', '#059669', '#0891B2', '#0F172A', '#B45309'];
export const COUNTRY_CODES = [['+255', 'TZ'], ['+254', 'KE'], ['+256', 'UG'], ['+250', 'RW'], ['+257', 'BI'], ['+243', 'CD'], ['+260', 'ZM'], ['+265', 'MW'], ['+258', 'MZ'], ['+27', 'ZA'], ['+234', 'NG'], ['+233', 'GH'], ['+251', 'ET'], ['+44', 'UK'], ['+1', 'US/CA'], ['+971', 'AE'], ['+49', 'DE'], ['+33', 'FR'], ['+91', 'IN']];
export const QR_PREFIX = 'LITE-INV';
export const GUEST_MAX_SEATS = 10;

const err = msg => Object.assign(new Error(msg), { code: 'invite/invalid' });
const need = (cond, msg) => { if (!cond) throw err(msg); };
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const rnd = n => { const a = crypto.getRandomValues(new Uint8Array(n)); return Array.from(a, b => (b % 36).toString(36)).join(''); };

export const newInvitationId = () => rnd(8);
export const newGuestId = () => rnd(12);

export function normalizePhone(value, cc = '+255') {
  const raw = String(value || '').trim();
  const digits = raw.replace(/\D+/g, '');
  const ccDigits = String(cc || '+255').replace(/\D+/g, '');
  if (raw.startsWith('+')) { if (digits.length >= 9 && digits.length <= 15) return '+' + digits; return ''; }
  if (raw.startsWith('00') && digits.length >= 11 && digits.length <= 17) return '+' + digits.slice(2);
  if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 11) return '+' + ccDigits + digits.slice(1);
  if (digits.startsWith(ccDigits) && digits.length >= ccDigits.length + 7 && digits.length <= 15) return '+' + digits;
  if (digits.length >= 7 && digits.length <= 10) return '+' + ccDigits + digits;
  return '';
}

export function parseGuestLines(text, cc = '+255') {
  const guests = [], bad = [], seen = new Set();
  String(text || '').split(/\r?\n/).forEach((line, i) => {
    const l = line.trim(); if (!l) return;
    const parts = l.split(/[,;\t]/).map(s => s.trim());
    let name = parts[0] || '', phone = parts[1] || '', seatsRaw = parts[2] || '';
    if (!phone) { const m = l.match(/^(.*?)[\s]+(\+?[\d][\d\s-]{6,})$/); if (m) { name = m[1].replace(/[,;]+$/, '').trim(); phone = m[2]; } }
    const p = normalizePhone(phone, cc);
    const seats = seatsRaw ? Number(seatsRaw) : 1;
    if (name.length < 2 || name.length > 60 || !p || !Number.isInteger(seats) || seats < 1 || seats > GUEST_MAX_SEATS) { bad.push({ line: i + 1, text: l }); return; }
    const key = p;
    if (seen.has(key)) { bad.push({ line: i + 1, text: l, duplicate: true }); return; }
    seen.add(key); guests.push({ name, phone: p, seats });
  });
  return { guests, bad };
}

export function sanitizeInvitation(d, { creating = false } = {}) {
  const out = {
    eventType: str(d.eventType, 40), title: str(d.title, 80), hosts: str(d.hosts, 80), message: str(d.message, 600),
    date: str(d.date, 10), time: str(d.time, 5), venueName: str(d.venueName, 80), location: str(d.location, 120),
    mapsUrl: str(d.mapsUrl, 500), dressCode: str(d.dressCode, 60), contactPhone: str(d.contactPhone, 20),
    cards: Math.floor(Number(d.cards)) || 0, template: str(d.template, 12), accent: str(d.accent, 7), coverUrl: str(d.coverUrl, 800), msgTemplateSw: str(d.msgTemplateSw, 700), msgTemplateEn: str(d.msgTemplateEn, 700),
  };
  const e = {};
  if (out.eventType.length < 2) e.eventType = 'required';
  if (out.title.length < 3) e.title = 'short';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out.date) || Number.isNaN(Date.parse(out.date + 'T00:00:00Z'))) e.date = 'required';
  else if (creating) { const today = new Date(); today.setHours(0, 0, 0, 0); if (new Date(out.date + 'T00:00:00') < new Date(today.getTime() - 86400000)) e.date = 'past'; }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(out.time)) e.time = 'required';
  if (out.venueName.length < 2) e.venueName = 'required';
  if (out.location.length < 2) e.location = 'required';
  if (out.mapsUrl && !/^https:\/\/\S+$/.test(out.mapsUrl)) e.mapsUrl = 'https';
  if (out.coverUrl && !/^https:\/\/\S+$/.test(out.coverUrl)) e.coverUrl = 'https';
  if (out.contactPhone && !/^[+\d][\d\s-]{6,19}$/.test(out.contactPhone)) e.contactPhone = 'phone';
  if (!(out.cards >= 1 && out.cards <= 20000)) e.cards = 'required';
  if (!TEMPLATES.includes(out.template)) out.template = 'royal';
  if (!/^#[0-9a-fA-F]{6}$/.test(out.accent)) out.accent = ACCENTS[0];
  return { value: out, errors: e };
}

export const assertInvitation = (d, opts) => { const r = sanitizeInvitation(d, opts); need(!Object.keys(r.errors).length, 'Please complete the invitation details correctly.'); return r.value; };

export function fmtPlainDate(dateStr, lang = 'en', style = 'full') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return '';
  const d = new Date(dateStr + 'T12:00:00Z');
  return new Intl.DateTimeFormat(lang === 'sw' ? 'sw-TZ' : 'en-GB', { dateStyle: style, timeZone: 'UTC' }).format(d);
}

export function fmtTime(timeStr, lang = 'en') {
  const m = String(timeStr || '').match(/^(\d{2}):(\d{2})$/); if (!m) return '';
  const h = Number(m[1]);
  if (lang === 'sw') return `${m[1]}:${m[2]}`;
  const h12 = h % 12 || 12; return `${h12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}

export const qrPayload = (invId, guestId) => `${QR_PREFIX}:${invId}:${guestId}`;
export function parseQrPayload(text) {
  const m = String(text || '').trim().match(/^LITE-INV:([a-z0-9]{8}):([a-z0-9]{12})$/i);
  if (m) return { invId: m[1].toLowerCase(), guestId: m[2].toLowerCase() };
  const u = String(text || '').match(/\/i\/([a-z0-9]{8})\/([a-z0-9]{12})/i);
  return u ? { invId: u[1].toLowerCase(), guestId: u[2].toLowerCase() } : null;
}

export function inviteUrl(invId, guestId, { origin, pathname, hostname, clean }) {
  const local = ['localhost', '127.0.0.1'].includes(hostname) || String(origin).startsWith('file');
  const tail = guestId ? `${invId}/${guestId}` : invId;
  if (clean && !local) return `${origin}/i/${tail}`;
  return `${origin}${pathname}#/i/${tail}`;
}

export const PLACEHOLDERS = ['name', 'event', 'date', 'time', 'venue', 'link', 'contact', 'organizer'];
export const DEFAULT_MESSAGE = {
  sw: 'Mpendwa {name}, 💛\n\nUnaalikwa kuhudhuria {event} tarehe {date} saa {time}, {venue}.\n\nBonyeza hapa chini kuona mwaliko wako binafsi na kuthibitisha ushiriki wako:\n{link}\n\nKwa mawasiliano: {contact}\n\nKwa upendo,\n{organizer}',
  en: 'Dear {name}, 💛\n\nYou are invited to {event} on {date} at {time}, {venue}.\n\nTap the link below to see your personal invitation and confirm your attendance:\n{link}\n\nContact: {contact}\n\nWith love,\n{organizer}',
};

export function buildMessage(template, vars, lang = 'en') {
  const tpl = String(template || '').trim() || DEFAULT_MESSAGE[lang] || DEFAULT_MESSAGE.en;
  const re = new RegExp('\\{(' + PLACEHOLDERS.join('|') + ')\\}', 'g');
  const text = tpl.replace(re, (_, k) => vars[k] ?? '').replace(/\n{3,}/g, '\n\n').trim();
  return text.includes(vars.link) ? text : `${text}\n${vars.link}`;
}

export function smsParts(text) {
  const t = String(text || ''), unicode = /[^\x00-\x7F]/.test(t), len = [...t].length;
  const single = unicode ? 70 : 160, multi = unicode ? 67 : 153;
  return { length: len, parts: len === 0 ? 0 : len <= single ? 1 : Math.ceil(len / multi), unicode };
}

export const whatsappUrl = (phone, text) => `https://wa.me/${String(phone || '').replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
export const smsUrl = (phone, text) => `sms:${String(phone || '').replace(/[^\d+]/g, '')}?body=${encodeURIComponent(text)}`;

export function googleCalendarUrl(inv) {
  const m = String(inv.date || '').replace(/-/g, ''), t = String(inv.time || '00:00').replace(':', '');
  if (!/^\d{8}$/.test(m)) return '';
  const start = `${m}T${t}00`;
  const [h, mi] = String(inv.time || '00:00').split(':').map(Number);
  const endH = (h + 4) % 24, endDate = h + 4 >= 24 ? new Date(Date.parse(inv.date + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10).replace(/-/g, '') : m;
  const end = `${endDate}T${String(endH).padStart(2, '0')}${String(mi).padStart(2, '0')}00`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: inv.title, dates: `${start}/${end}`, location: `${inv.venueName}, ${inv.location}`, details: inv.message || '' });
  return `https://calendar.google.com/calendar/render?${q}`;
}

const mapQuery = inv => [inv.venueName, inv.location].filter(Boolean).join(', ');
export const mapsUrlFor = inv => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery(inv))}`;
export const mapEmbedUrl = (inv, lang = 'en') => `https://maps.google.com/maps?q=${encodeURIComponent(mapQuery(inv))}&hl=${lang}&z=15&output=embed`;

export function guestStats(guests) {
  const s = { total: guests.length, seats: 0, attending: 0, attendingSeats: 0, declined: 0, pending: 0, checkedIn: 0, checkedInSeats: 0, sent: 0 };
  guests.forEach(g => {
    s.seats += g.seats || 1; if (g.sentAt) s.sent += 1;
    if (g.status === 'ATTENDING') { s.attending += 1; s.attendingSeats += g.partySize || 1; } else if (g.status === 'DECLINED') s.declined += 1; else s.pending += 1;
    if (g.checkedIn) { s.checkedIn += 1; s.checkedInSeats += g.checkedInParty || g.partySize || 1; }
  });
  return s;
}

export const DESIGN_BG = { royal: '#12100c', emerald: '#0b2a1f', floral: '#ffffff', blush: '#fff1f7', wine: '#3a1420', gold: '#3f352d', cream: '#fbf6ea', minimal: '#ffffff' };
const rgb = h => { const m = /^#([0-9a-f]{6})$/i.exec(h || ''); const n = m ? parseInt(m[1], 16) : 0; return [n >> 16, (n >> 8) & 255, n & 255]; };
const lum = h => { const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const mixHex = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export function readableOn(color, bg, min = 4.5) {
  let c = color; const toward = lum(bg) < .4 ? '#ffffff' : '#000000';
  for (let i = 0; i < 12 && contrast(c, bg) < min; i++) c = mixHex(c, toward, .14);
  return c;
}
export const onAccent = color => (contrast(color, '#ffffff') >= contrast(color, '#111111') ? '#ffffff' : '#111111');
export function eventTimestamp(date, time) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || ''); if (!m) return 0;
  const [h, mi] = /^(\d{2}):(\d{2})$/.test(time || '') ? time.split(':').map(Number) : [0, 0];
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), h, mi).getTime();
}
export function countdownParts(ts, now = Date.now()) {
  const d = ts - now; if (!ts || d <= 0) return null;
  return { days: Math.floor(d / 864e5), hours: Math.floor(d / 36e5) % 24, mins: Math.floor(d / 6e4) % 60, secs: Math.floor(d / 1e3) % 60 };
}
