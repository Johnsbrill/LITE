export const waLink = (number, text) => `https://wa.me/${String(number || '').replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
export const waShare = text => `https://wa.me/?text=${encodeURIComponent(text)}`;
