import React,{useMemo,useState} from 'react';
import BookingCard from './BookingCard';
export default function BookingsPage({bookings,onCancel,busy,api}) {
  const [tab,setTab]=useState('all');
  const items=useMemo(()=>bookings.filter(b=>tab==='all'||(tab==='upcoming'?b.status==='confirmed'&&new Date(b.date)>new Date():tab==='past'?b.status==='confirmed'&&new Date(b.date)<=new Date():b.status==='cancelled')),[bookings,tab]);
  return <section className="bookings-section"><div className="bookings-toolbar"><div><h2>My bookings</h2><p>Review your reservations, download receipts, or cancel upcoming tickets.</p></div><div className="booking-tabs" role="group" aria-label="Filter bookings">{[['all','All'],['upcoming','Upcoming'],['past','Past'],['cancelled','Cancelled']].map(([key,label])=><button type="button" key={key} aria-pressed={tab===key} className={tab===key?'active':''} onClick={()=>setTab(key)}>{label}</button>)}</div></div><div className="booking-grid">{items.length?items.map(b=><BookingCard api={api} key={b.id} booking={b} onCancel={onCancel} busy={busy}/>):<div className="empty-state"><h2>No {tab==='all'?'bookings':tab+' bookings'} found</h2><p>Your reservations will appear here after you book an event.</p></div>}</div></section>;
}
