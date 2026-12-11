import React,{useState,useEffect} from 'react';import QRCode from 'qrcode';
import {downloadTicket,formatMoney} from './tickets';
export default function BookingCard({booking,onCancel,busy,api}) {
  const [code,C]=useState(''),[error,E]=useState(''),[qr,Q]=useState('');
  useEffect(()=>{let active=true;Q('');if(code&&booking.status==='confirmed')QRCode.toDataURL(code,{width:256,margin:4,errorCorrectionLevel:'M'}).then(x=>{if(active)Q(x)}).catch(()=>{if(active)E('Unable to generate QR code')});return()=>{active=false}},[code,booking.status]);
  const upcoming = new Date(booking.date) > new Date();
  const canCancel = booking.status === 'confirmed' && upcoming;
  return <article className="panel booking-card">
    <div className="booking-topline"><span className="booking-reference">EV-{String(booking.id).padStart(6,'0')}</span><span className={'status-pill '+(booking.status==='confirmed'?'status-confirmed':booking.status==='payment_pending'?'status-pending':'status-cancelled')}>{booking.status}</span></div>
    <h2>{booking.name}</h2><p className="booking-date">{new Date(booking.date).toLocaleString()}</p>
    <div className="booking-metrics"><div><small>Tickets</small><strong>{booking.tickets}</strong></div><div><small>Total</small><strong>{formatMoney(booking.total_price)}</strong></div><div><small>Booked</small><strong>{new Date(booking.booked_at).toLocaleDateString()}</strong></div></div>
    {booking.status==='confirmed'&&<div className="digital-ticket"><button onClick={async()=>{try{C((await api('/bookings/'+booking.id+'/ticket')).code);E('')}catch(e){E(e.message)}}}>Show digital ticket code</button>{qr&&<img width="256" height="256" alt="Scannable reservation QR code" src={qr}/>}{code&&<textarea readOnly aria-label="Signed ticket code" value={code} onFocus={e=>e.target.select()}/>}{error&&<p role="alert">{error}</p>}</div>}{booking.status==='payment_pending'&&<p role="status">Payment is not verified. No admission ticket has been issued.</p>}<div className="booking-actions"><button disabled={booking.status!=='confirmed'} onClick={()=>downloadTicket(booking)}>Download receipt</button><button disabled={!canCancel||busy} onClick={()=>{if(window.confirm('Cancel this booking? Your seats will be released.'))onCancel(booking.id)}}>Cancel booking</button></div>
    {booking.status==='confirmed'&&!upcoming&&<p className="muted-note">This event has already started; cancellation is unavailable.</p>}
  </article>;
}
