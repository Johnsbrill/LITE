import { libs } from './loader.js';
// PNG data URL of a QR code drawn on a canvas.
export async function qrDataUrl(text, size = 320) {
  const qrcode = await libs.qr(); const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), margin = 2, cell = Math.max(2, Math.floor(size / (n + margin * 2)));
  const c = document.createElement('canvas'); c.width = c.height = cell * (n + margin * 2); const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect((k + margin) * cell, (r + margin) * cell, cell, cell);
  return c.toDataURL('image/png');
}
// Camera scanner (getUserMedia + jsQR). Returns { stop }.
export async function startScanner(video, onCode, onError) {
  const jsQR = await libs.jsqr();
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera is not available. Use HTTPS or localhost.');
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  video.srcObject = stream; video.setAttribute('playsinline', 'true'); await video.play();
  const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let stopped = false, paused = false;
  const tick = () => {
    if (stopped) return;
    if (!paused && video.readyState >= 2 && video.videoWidth) {
      canvas.width = video.videoWidth; canvas.height = video.videoHeight; ctx.drawImage(video, 0, 0);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height); const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
      if (code?.data) { paused = true; Promise.resolve(onCode(code.data)).catch(e => onError?.(e)).finally(() => setTimeout(() => { paused = false; }, 2500)); }
    }
    setTimeout(tick, 150);
  };
  tick();
  return { stop() { stopped = true; stream.getTracks().forEach(t => t.stop()); video.srcObject = null; } };
}
