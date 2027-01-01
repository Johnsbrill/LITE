import { db } from '../firebase/init.js';
import { doc, serverTimestamp } from '../firebase/sdk.js';
import { commissionPctFor, commissionOf } from '../utils/vendors.js';

export async function readCommission(tx, { system, paymentId, vendorId, bookingId, clientUid, clientName, refId, refTitle, baseAmount, currency }) {
  if (!vendorId || !bookingId) return null;
  const [bk, vn, st] = await Promise.all([tx.get(doc(db, 'vendorBookings', bookingId)), tx.get(doc(db, 'vendors', vendorId)), tx.get(doc(db, 'platformSettings', 'main'))]);
  if (!bk.exists() || !vn.exists()) return null;
  const b = bk.data();
  if (b.vendorId !== vendorId || b.clientUid !== clientUid) return null;
  const pct = commissionPctFor(st.exists() ? st.data() : {}, system);
  const amount = commissionOf(baseAmount, pct);
  if (!(amount > 0)) return null;
  return {
    ref: doc(db, 'vendorCommissions', paymentId),
    data: { vendorId, vendorName: vn.data().name || '', clientUid, clientName: clientName || b.clientName || '', bookingId, product: system, refId, refTitle: refTitle || '', baseAmount: Number(baseAmount), pct, amount, currency: currency || 'TZS', status: 'EARNED', createdAt: serverTimestamp() },
  };
}
