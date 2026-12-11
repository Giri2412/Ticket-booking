export function formatMoney(value) {
  return new Intl.NumberFormat(undefined, {style:'currency',currency:'INR',minimumFractionDigits:2, maximumFractionDigits:2}).format(Number(value || 0));
}
export function buildTicketDocument(booking) {
  const name = String(booking.name || 'Event');
  const date = new Date(booking.date).toLocaleString();
  const bookingId = String(booking.id);
  const status = String(booking.status || '').toUpperCase();
  const safe = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>Eventora booking ${safe(bookingId)}</title><style>body{font-family:Arial,sans-serif;background:#f4f2fa;color:#27184c;padding:32px}.ticket{max-width:620px;margin:auto;background:white;border:1px solid #dad2f1;border-radius:22px;overflow:hidden}.top{background:#392078;color:white;padding:32px}.top h1{margin:0}.body{padding:32px}.ref{font-size:30px;font-weight:bold;letter-spacing:2px}.muted{color:#635c74}.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.status{font-weight:bold;color:#235f53}@media print{body{background:white;padding:0}.ticket{border:none}}</style></head><body><article class="ticket"><div class="top"><h1>eventora.</h1><p>YOUR EVENT BOOKING</p></div><div class="body"><p class="muted">BOOKING REFERENCE</p><div class="ref">EV-${safe(bookingId.padStart(6,'0'))}</div><h2>${safe(name)}</h2><p>${safe(date)}</p><div class="grid"><div><p class="muted">Tickets</p><strong>${safe(booking.tickets)}</strong></div><div><p class="muted">Total</p><strong>${safe(formatMoney(booking.total_price))}</strong></div></div><p class="status">${safe(status)}</p><hr><p class="muted">Keep this document for your records. It is not a QR-based admission pass. Check with the event organizer for entry requirements.</p></div></article></body></html>`;
}
export function downloadTicket(booking) {
  const blob = new Blob([buildTicketDocument(booking)], {type:'text/html;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');a.href=url;a.download=`eventora-booking-${booking.id}.html`;document.body.appendChild(a);a.click();a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
