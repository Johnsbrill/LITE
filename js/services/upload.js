import { appConfig } from '../firebase/init.js';

// LITE V1 stores uploaded event/profile images in Cloudinary. No Firebase Storage dependency.
export async function uploadImage(file) {
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error('Only JPG, PNG, WebP or GIF images are allowed.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Image is larger than 5 MB.');
  const c = appConfig.cloudinary || {};
  if (!c.cloudName || !c.uploadPreset) throw new Error('Image uploads are not configured yet. Add your Cloudinary cloudName and unsigned uploadPreset in config/firebase-config.js.');
  const fd = new FormData(); fd.append('file', file); fd.append('upload_preset', c.uploadPreset);
  const r = await fetch(`https://api.cloudinary.com/v1_1/${c.cloudName}/image/upload`, { method: 'POST', body: fd });
  if (!r.ok) throw new Error('Cloudinary upload failed. Check cloudName and uploadPreset.');
  const data = await r.json();
  if (!data.secure_url || !/^https:\/\//.test(data.secure_url)) throw new Error('Cloudinary returned an invalid image URL.');
  return data.secure_url;
}
