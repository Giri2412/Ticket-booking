async function loadCheckout(){
 if(window.Razorpay)return;
 await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://checkout.razorpay.com/v1/checkout.js';script.onload=resolve;script.onerror=()=>{script.remove();reject(Error('Payment checkout unavailable'))};document.head.appendChild(script)});
}
export async function payReservation(api,eventId,body){
 await loadCheckout();
 const order=await api('/payments/orders/'+eventId,'POST',body);
 return new Promise((resolve,reject)=>{
 const checkout=new window.Razorpay({key:order.key,order_id:order.order_id,amount:order.amount,currency:order.currency,name:'Eventora — Test mode',handler:async proof=>{try{resolve(await api('/payments/verify','POST',proof))}catch(e){reject(Error('Payment verification pending. Contact support with order '+order.order_id+'. '+e.message))}},modal:{ondismiss:()=>reject(Error('Payment closed. Reservation remains pending; contact support with order '+order.order_id))}});
 checkout.open();
 });
}
