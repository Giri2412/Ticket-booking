import React from 'react';
import {downloadTicket,formatMoney} from './tickets';
export default function BookingCard({booking,onCancel,busy}) {
  const upcoming = new Date(booking.date) > new Date();
  const canCancel = booking.status === 'confirmed' && upcoming;
  return <article className="panel booking-card">
    <div className="booking-topline"><span className="booking-reference">EV-{String(booking.id).padStart(6,'0')}</span><span className={'status-pill '+(booking.status==='confirmed'?'status-confirmed':'status-cancelled')}>{booking.status}</span></div>
    <h2>{booking.name}</h2><p className="booking-date">{new Date(booking.date).toLocaleString()}</p>
    <div className="booking-metrics"><div><small>Tickets</small><strong>{booking.tickets}</strong></div><div><small>Total</small><strong>{formatMoney(booking.total_price)}</strong></div><div><small>Booked</small><strong>{new Date(booking.booked_at).toLocaleDateString()}</strong></div></div>
    <div className="booking-actions"><button onClick={()=>downloadTicket(booking)}>Download receipt</button><button disabled={!canCancel||busy} onClick={()=>{if(window.confirm('Cancel this booking? Your seats will be released.'))onCancel(booking.id)}}>Cancel booking</button></div>
    {booking.status==='confirmed'&&!upcoming&&<p className="muted-note">This event has already started; cancellation is unavailable.</p>}
  </article>;
}
