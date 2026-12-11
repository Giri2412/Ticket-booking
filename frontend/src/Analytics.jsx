import React,{useEffect,useState} from 'react';
import {formatMoney} from './tickets';
export default function Analytics({api}){
 const [data,D]=useState(null),[error,E]=useState('');
 useEffect(()=>{let active=true;api('/admin/analytics').then(d=>{if(active)D(d)}).catch(e=>{if(active)E(e.message)});return()=>{active=false}},[]);
 if(error)return <p role="alert" className="notice">{error}</p>;
 if(!data)return <p role="status">Loading analytics…</p>;
 const t=data.totals;
 return <section className="analytics"><h2>Reservation performance</h2><div className="analytics-grid">{[['Events',t.events],['Bookings',t.bookings],['Confirmed tickets',t.tickets],['Cancellations',t.cancellations],['Reservation value',formatMoney(t.reserved_value)]].map(([k,v])=><article className="panel" key={k}><small>{k}</small><strong>{v}</strong></article>)}</div><p className="muted-note">Reservation value is not collected revenue. No online payments are processed.</p><div className="panel analytics-table"><h2>Event performance</h2><table><thead><tr><th>Event</th><th>Reserved</th><th>Available</th><th>Occupancy</th><th>Value</th></tr></thead><tbody>{data.events.map(e=>{const total=e.reserved+e.available;const pct=total?Math.round(e.reserved/total*100):0;return <tr key={e.id}><td>{e.name}</td><td>{e.reserved}</td><td>{e.available}</td><td><progress max="100" value={pct}/>{pct}%</td><td>{formatMoney(e.reserved_value)}</td></tr>})}</tbody></table>{!data.events.length&&<p>No events yet.</p>}</div></section>
}