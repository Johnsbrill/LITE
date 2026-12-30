import { normalizePhone } from './invite.js';

export const CATEGORIES = ['wedding', 'sendoff', 'funeral', 'church', 'school', 'group', 'medical', 'other'];
export const PROVIDERS = ['M-Pesa', 'Tigo Pesa', 'Airtel Money', 'HaloPesa', 'Bank', 'Cash', 'Other'];
export const MEMBER_MAX = 2000;

const rnd = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => (b % 36).toString(36)).join('');
export const newContributionId = () => rnd(8);
export const newMemberId = () => rnd(10);
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const num = v => { const n = Number(String(v ?? '').replace(/[,\s]/g, '')); return Number.isFinite(n) ? n : NaN; };
export const parseAmount = num;

export const ACCENTS = ['#2563EB', '#059669', '#7C3AED', '#DB2777', '#D97706', '#0891B2', '#DC2626', '#0F172A'];

export function sanitizeContribution(raw) {
  const errors = {};
  const v = {
    title: str(raw.title, 80), description: str(raw.description, 600), category: CATEGORIES.includes(raw.category) ? raw.category : 'other',
    goal: raw.goal === '' || raw.goal == null ? 0 : num(raw.goal), currency: /^[A-Z]{3}$/.test(str(raw.currency, 3).toUpperCase()) ? str(raw.currency, 3).toUpperCase() : 'TZS',
    deadline: /^\d{4}-\d{2}-\d{2}$/.test(raw.deadline || '') ? raw.deadline : '', coverUrl: str(raw.coverUrl, 500), accent: /^#[0-9a-fA-F]{6}$/.test(raw.accent || '') ? raw.accent : ACCENTS[0],
    payProvider: PROVIDERS.includes(raw.payProvider) ? raw.payProvider : PROVIDERS[0], payNumber: str(raw.payNumber, 40), payName: str(raw.payName, 80), payNote: str(raw.payNote, 400),
    showMembers: raw.showMembers !== false, allowSelfJoin: !!raw.allowSelfJoin, msgSw: str(raw.msgSw, 700), msgEn: str(raw.msgEn, 700),
  };
  if (v.title.length < 3) errors.title = 'short';
  if (!Number.isFinite(v.goal) || v.goal < 0 || v.goal > 1e11) errors.goal = 'invalid';
  if (raw.coverUrl && !/^https:\/\//.test(v.coverUrl)) errors.coverUrl = 'https';
  if (!v.payNumber) errors.payNumber = 'required';
  if (!v.payName) errors.payName = 'required';
  return { value: v, errors };
}

export function memberStatus(m) {
  const pledge = Number(m.pledge || 0), paid = Number(m.paid || 0);
  if (pledge > 0) return paid >= pledge ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID';
  return paid > 0 ? 'PAID' : 'UNPAID';
}
export const balanceOf = m => Math.max(0, Number(m.pledge || 0) - Number(m.paid || 0));
export const percent = (a, b) => (b > 0 ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 0);

export function groupStats(c, members) {
  const pledged = members.reduce((s, m) => s + Number(m.pledge || 0), 0);
  const paid = members.reduce((s, m) => s + Number(m.paid || 0), 0);
  const st = { PAID: 0, PARTIAL: 0, UNPAID: 0 };
  members.forEach(m => { st[memberStatus(m)]++; });
  return { pledged, paid, outstanding: members.reduce((s, m) => s + balanceOf(m), 0), ...st, count: members.length, goal: Number(c.goal || 0) };
}

export function parseMemberLines(text, cc = '+255') {
  const members = [], bad = [], seen = new Set();
  String(text || '').split(/\r?\n/).forEach((line, i) => {
    const l = line.trim(); if (!l) return;
    const parts = l.split(/[,;\t]/).map(s => s.trim());
    let name = parts[0] || '', phone = parts[1] || '', pledgeRaw = parts[2] || '';
    if (!phone) { const m = l.match(/^(.*?)\s+(\+?\d[\d\s-]{6,})$/); if (m) { name = m[1].trim(); phone = m[2]; } }
    const p = phone ? normalizePhone(phone, cc) : '', pledge = pledgeRaw ? num(pledgeRaw) : 0;
    if (name.length < 2 || name.length > 60 || (phone && !p) || !Number.isFinite(pledge) || pledge < 0) { bad.push({ line: i + 1, text: l }); return; }
    const key = p || name.toLowerCase();
    if (seen.has(key)) { bad.push({ line: i + 1, text: l, duplicate: true }); return; }
    seen.add(key); members.push({ name, phone: p, pledge });
  });
  return { members, bad };
}

export const DEFAULT_REMINDER = {
  sw: 'Habari {name}, 🙏\n\nTunakukumbusha kuhusu mchango wa "{title}". Ahadi yako: {pledge}, uliyolipa: {paid}, salio: {balance}.\n\nNamna ya kulipa: {pay}\n\nFuatilia maendeleo na utume uthibitisho hapa:\n{link}\n\nAsante sana! — {organizer}',
  en: 'Hello {name}, 🙏\n\nA gentle reminder about the contribution "{title}". Your pledge: {pledge}, paid: {paid}, balance: {balance}.\n\nHow to pay: {pay}\n\nTrack progress and send your confirmation here:\n{link}\n\nThank you! — {organizer}',
};
export const buildReminder = (tpl, vars) => String(tpl || '').replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : `{${k}}`)).trim();

export function contributionUrl(id, mid = '', { origin, pathname, hostname, clean }) {
  const local = /^(localhost|127\.|0\.0\.0\.0)/.test(hostname) || origin === 'null' || origin.startsWith('file:');
  const tail = `${id}${mid ? '/' + mid : ''}`;
  if (clean && !local) return `${origin}/c/${tail}`;
  return `${origin}${pathname}#/c/${tail}`;
}

export function daysLeft(deadline, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline || '')) return null;
  const [y, m, d] = deadline.split('-').map(Number);
  return Math.ceil((new Date(y, m - 1, d, 23, 59, 59).getTime() - now) / 864e5);
}
