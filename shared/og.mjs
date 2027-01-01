const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const val = f => (f && (f.stringValue ?? (f.integerValue !== undefined ? Number(f.integerValue) : f.doubleValue ?? (f.timestampValue ?? '')))) ?? '';
const MONTHS = { en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], sw: ['Januari', 'Februari', 'Machi', 'Aprili', 'Mei', 'Juni', 'Julai', 'Agosti', 'Septemba', 'Oktoba', 'Novemba', 'Desemba'] };

async function fetchDoc(pid, path) {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents/${path}`);
  if (!r.ok) return null;
  const j = await r.json();
  return Object.fromEntries(Object.entries(j.fields || {}).map(([k, v]) => [k, val(v)]));
}

export const ogImage = url => {
  if (!/^https:\/\//.test(url || '')) return '';
  return url.includes('/upload/') && !url.includes('/upload/c_') ? url.replace('/upload/', '/upload/c_fill,g_auto,w_1200,h_630,q_auto,f_jpg/') : url;
};

const fmtDate = (iso, lang) => { const d = new Date(iso); return isNaN(d) ? '' : `${d.getUTCDate()} ${MONTHS[lang][d.getUTCMonth()]} ${d.getUTCFullYear()}`; };

const VENDOR_CATS = {
  en: { mc: 'MC / Host', dj: 'DJ', photographer: 'Photographer', videographer: 'Videographer', content: 'Content creator', decor: 'Decor', makeup: 'Makeup & beauty', sound: 'Sound & lighting', cake: 'Cakes & desserts', catering: 'Catering' },
  sw: { mc: 'MC / Mshereheshaji', dj: 'DJ', photographer: 'Mpiga picha', videographer: 'Mpiga video', content: 'Content creator', decor: 'Mapambo', makeup: 'Make-up na urembo', sound: 'Sauti na taa', cake: 'Keki na vitafunwa', catering: 'Upishi' },
};
const ROUTE = { i: 'i', c: 'c', e: 'e', v: 'vendors' };

export async function buildOg({ kind, id, gid, pkg, origin, href, lang, projectId }) {
  const k = ['i', 'c', 'e', 'v'].includes(kind) ? kind : 'i';
  const pid = projectId;
  const okId = k === 'v' ? /^[A-Za-z0-9]{6,40}$/.test(id || '') : /^[a-z0-9-]{3,60}$/.test(id || '');
  const sub = /^[A-Za-z0-9_-]{4,40}$/.test(gid || '') ? gid : '';
  let inv = null, guest = null, con = null, ev = null, ven = null;
  if (pid && okId) {
    try {
      if (k === 'c') { con = await fetchDoc(pid, `contributions/${id}`); if (con && con.status === 'SUSPENDED') con = null; }
      else if (k === 'v') { ven = await fetchDoc(pid, `vendors/${id}`); if (ven && ven.status !== 'VERIFIED') ven = null; }
      else if (k === 'e') {
        const slug = await fetchDoc(pid, `eventSlugs/${id}`);
        ev = slug?.eventId ? await fetchDoc(pid, `events/${slug.eventId}`) : null;
        if (ev && ev.status !== 'ACTIVE') ev = null;
      } else {
        inv = await fetchDoc(pid, `invitations/${id}`);
        if (inv && inv.status !== 'ACTIVE') inv = null;
        if (inv && sub) guest = await fetchDoc(pid, `invitations/${id}/guests/${sub}`);
      }
    } catch { inv = con = ev = ven = null; }
  }
  const pkgN = k === 'v' && /^[0-7]$/.test(String(pkg ?? '')) ? Number(pkg) : -1;
  const target = `${origin}/#/${ROUTE[k]}/${esc(id || '')}${sub ? '/' + esc(sub) : ''}${pkgN >= 0 ? '?pkg=' + pkgN : ''}`;
  let title = 'LITE — Digital invitations', desc = 'Create and share beautiful digital invitations with LITE.', image = '';
  if (k === 'c') {
    title = con ? (lang === 'sw' ? `Mchango: ${con.title}` : `Contribution: ${con.title}`) : 'LITE — Contributions';
    desc = con ? [con.description, con.goal ? (lang === 'sw' ? `Lengo: ${con.currency} ${Number(con.goal).toLocaleString('en')}` : `Goal: ${con.currency} ${Number(con.goal).toLocaleString('en')}`) : ''].filter(Boolean).join(' — ').slice(0, 200) : 'Collect and track group contributions with LITE.';
    image = con ? ogImage(con.coverUrl) : '';
  } else if (k === 'v') {
    const cat = ven ? (VENDOR_CATS[lang][ven.category] || '') : '';
    const pk = pkgN >= 0 ? (ven?.packages || [])[pkgN] : null;
    title = ven ? `${ven.name} — ${pk ? pk.name : [cat, ven.city].filter(Boolean).join(' · ')}` : 'LITE — Vendor Connect';
    desc = ven ? [ven.bio ? String(ven.bio).replace(/\s+/g, ' ').slice(0, 140) : '', ven.rateFrom ? (lang === 'sw' ? `Kuanzia ${ven.currency || 'TZS'} ${Number(ven.rateFrom).toLocaleString('en')}` : `From ${ven.currency || 'TZS'} ${Number(ven.rateFrom).toLocaleString('en')}`) : '', lang === 'sw' ? 'Mthibitishwa na LITE. Weka booking mtandaoni.' : 'Verified on LITE. Book online.'].filter(Boolean).join(' — ').slice(0, 220) : 'Find verified MCs, DJs, photographers and content creators on LITE.';
    image = ven ? ogImage(ven.coverUrl || ven.photoUrl) : '';
  } else if (k === 'e') {
    title = ev ? (lang === 'sw' ? `Tiketi: ${ev.name}` : `Tickets: ${ev.name}`) : 'LITE — Event tickets';
    desc = ev ? [fmtDate(ev.startAt, lang), ev.startTime, [ev.venueName, ev.location].filter(Boolean).join(', ')].filter(Boolean).join(' · ') + (lang === 'sw' ? ' — Nunua tiketi mtandaoni.' : ' — Buy your tickets online.') : 'Buy event tickets online with LITE.';
    image = ev ? ogImage(ev.posterUrl) : '';
  } else if (inv) {
    const [y, m, d] = String(inv.date).split('-').map(Number);
    const date = y ? `${d} ${MONTHS[lang][m - 1]} ${y}` : '';
    title = lang === 'sw' ? `Mwaliko: ${inv.title}` : `Invitation: ${inv.title}`;
    const who = guest?.name ? (lang === 'sw' ? `${guest.name}, umealikwa` : `${guest.name}, you are invited`) : (lang === 'sw' ? 'Umealikwa' : 'You are invited');
    desc = `${who} — ${date}${inv.time ? ' · ' + inv.time : ''} · ${inv.venueName}${inv.location ? ', ' + inv.location : ''}.`;
    image = ogImage(inv.coverUrl);
  }
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="LITE"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(href)}">
${image ? `<meta property="og:image" content="${esc(image)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${esc(image)}">` : '<meta name="twitter:card" content="summary">'}
<meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}">
<noscript><meta http-equiv="refresh" content="0;url=${target}"></noscript><script>location.replace(${JSON.stringify(target.replace(/&amp;/g, '&'))});</script></head>
<body style="font-family:system-ui;text-align:center;padding:3rem"><p>${esc(title)}</p><p><a href="${target}">Open</a></p></body></html>`;
  return { html, image, title, desc };
}

export const langOf = header => (/^sw/i.test(header || '') ? 'sw' : 'en');
