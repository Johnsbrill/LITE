export const waLink = (number, text) => `https://wa.me/${String(number || '').replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
export const waShare = text => `https://wa.me/?text=${encodeURIComponent(text)}`;
export function waNumber(raw, cc = '255') {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = cc + d.slice(1);
  return d.length >= 9 && d.length <= 15 ? d : '';
}

export async function sendWithWhatsApp(number, action, makeText) {
  const n = waNumber(number);
  let w = null;
  if (n) { try { w = window.open('about:blank', '_blank'); } catch { w = null; } }
  try {
    const result = await action();
    if (w) w.location.href = waLink(n, makeText(result));
    return result;
  } catch (e) { try { w?.close(); } catch { /* ignore */ } throw e; }
}
