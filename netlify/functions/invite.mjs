import project from './project.json' with { type: 'json' };

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const val = f => (f && (f.stringValue ?? (f.integerValue !== undefined ? Number(f.integerValue) : f.doubleValue))) ?? '';
const MONTHS = { en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], sw: ['Januari', 'Februari', 'Machi', 'Aprili', 'Mei', 'Juni', 'Julai', 'Agosti', 'Septemba', 'Oktoba', 'Novemba', 'Desemba'] };

async function fetchDoc(pid, path) {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents/${path}`);
  if (!r.ok) return null;
  const j = await r.json();
  return Object.fromEntries(Object.entries(j.fields || {}).map(([k, v]) => [k, val(v)]));
}

const ogImage = url => {
  if (!/^https:\/\//.test(url || '')) return '';
  return url.includes('/upload/') && !url.includes('/upload/c_') ? url.replace('/upload/', '/upload/c_fill,g_auto,w_1200,h_630,q_auto,f_jpg/') : url;
};

export default async (req) => {
  const u = new URL(req.url), parts = u.pathname.split('/').filter(Boolean);
  const kind = parts[0] === 'c' ? 'c' : 'i', [, invId, gid] = parts;
  const lang = /^sw/i.test(req.headers.get('accept-language') || '') ? 'sw' : 'en';
  const pid = process.env.FIREBASE_PROJECT_ID || project.projectId;
  let inv = null, guest = null, con = null;
  if (kind === 'c' && pid && /^[a-z0-9]{4,20}$/.test(invId || '')) {
    try { con = await fetchDoc(pid, `contributions/${invId}`); if (con && con.status === 'SUSPENDED') con = null; } catch { con = null; }
  } else if (pid && /^[a-z0-9]{4,20}$/.test(invId || '')) {
    try {
      inv = await fetchDoc(pid, `invitations/${invId}`);
      if (inv && inv.status !== 'ACTIVE') inv = null;
      if (inv && /^[a-z0-9]{6,30}$/.test(gid || '')) guest = await fetchDoc(pid, `invitations/${invId}/guests/${gid}`);
    } catch { inv = null; }
  }
  const target = `${u.origin}/#/${kind}/${esc(invId || '')}${gid ? '/' + esc(gid) : ''}`;
  let title = 'LITE — Digital invitations', desc = 'Create and share beautiful digital invitations with LITE.', image = '';
  if (kind === 'c') {
    title = con ? (lang === 'sw' ? `Mchango: ${con.title}` : `Contribution: ${con.title}`) : 'LITE — Contributions';
    desc = con ? [con.description, con.goal ? (lang === 'sw' ? `Lengo: ${con.currency} ${Number(con.goal).toLocaleString('en')}` : `Goal: ${con.currency} ${Number(con.goal).toLocaleString('en')}`) : ''].filter(Boolean).join(' — ').slice(0, 200) : 'Collect and track group contributions with LITE.';
    image = con ? ogImage(con.coverUrl) : '';
  } else if (inv) {
    const [y, m, d] = String(inv.date).split('-').map(Number);
    const date = y ? `${d} ${MONTHS[lang][m - 1]} ${y}` : '';
    title = lang === 'sw' ? `Mwaliko: ${inv.title}` : `Invitation: ${inv.title}`;
    const who = guest?.name ? (lang === 'sw' ? `${guest.name}, umealikwa` : `${guest.name}, you are invited`) : (lang === 'sw' ? 'Umealikwa' : 'You are invited');
    desc = `${who} — ${date}${inv.time ? ' · ' + inv.time : ''} · ${inv.venueName}${inv.location ? ', ' + inv.location : ''}.`;
    image = ogImage(inv.coverUrl);
  }
  const body = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="LITE"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(u.href)}">
${image ? `<meta property="og:image" content="${esc(image)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${esc(image)}">` : '<meta name="twitter:card" content="summary">'}
<meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}">
<noscript><meta http-equiv="refresh" content="0;url=${target}"></noscript><script>location.replace(${JSON.stringify(target.replace(/&amp;/g, '&'))});</script></head>
<body style="font-family:system-ui;text-align:center;padding:3rem"><p>${esc(title)}</p><p><a href="${target}">Open</a></p></body></html>`;
  return new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=120' } });
};

export const config = { path: ['/i/*', '/c/*'] };
