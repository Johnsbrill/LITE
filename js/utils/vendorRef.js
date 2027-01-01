import { getVendorBooking } from '../services/vendors.js';
import { store } from '../store.js';

export async function vendorRef(query) {
  const id = String(query?.booking || ''), vid = String(query?.vendor || '');
  if (!/^[A-Za-z0-9]{6,40}$/.test(id) || !/^[A-Za-z0-9]{6,40}$/.test(vid)) return {};
  const b = await getVendorBooking(id);
  if (!b || b.clientUid !== store.user?.uid || b.vendorId !== vid || b.liteRefId || !['REQUESTED', 'CONFIRMED'].includes(b.status)) return {};
  return { vendorId: vid, vendorBookingId: id, booking: b };
}
