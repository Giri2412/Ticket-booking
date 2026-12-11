import React,{useEffect,useRef} from 'react';
import {formatMoney} from './tickets';
export default function Checkout({selection,busy,onClose,onConfirm}){
 const ref=useRef(null);const {event,tickets}=selection;
 useEffect(()=>{const d=ref.current;d.showModal();return()=>{if(d.open)d.close()}},[]);
 return <dialog ref={ref} className="checkout-dialog" onCancel={e=>{e.preventDefault();if(!busy)onClose()}}><div className="checkout-header"><span className="eyebrow">REVIEW YOUR RESERVATION</span><button aria-label="Close checkout" disabled={busy} onClick={onClose}>×</button></div><h2>{event.name}</h2><p>{event.venue} · {new Date(event.date).toLocaleString()}</p><dl><div><dt>Ticket quantity</dt><dd>{tickets}</dd></div><div><dt>Price per ticket</dt><dd>{formatMoney(event.price)}</dd></div><div className="checkout-total"><dt>Total reservation price</dt><dd>{formatMoney(event.price*tickets)}</dd></div></dl><p className="muted-note">Availability is checked when you confirm. No online payment is collected.</p><button className="primary checkout-confirm" disabled={busy} onClick={onConfirm}>{busy?'Confirming…':'Confirm reservation'}</button><button disabled={busy} onClick={onClose}>Back to events</button></dialog>
}
