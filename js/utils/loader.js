const cache = {};
export function loadScript(src) {
  return cache[src] ||= new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Failed to load ' + src)); document.head.appendChild(s); });
}
export const libs = {
  qr: async () => { await loadScript('assets/vendor/qrcode-generator.js'); return window.qrcode; },
  jsqr: async () => { await loadScript('assets/vendor/jsQR.js'); return window.jsQR; },
  pdf: async () => { await loadScript('assets/vendor/jspdf.umd.min.js'); return window.jspdf.jsPDF; },
};
