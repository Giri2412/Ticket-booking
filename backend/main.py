import urllib.request, urllib.error
import smtplib
from email.message import EmailMessage
import os, sqlite3, hashlib, secrets, hmac, base64, json, time
from datetime import datetime, timezone
from contextlib import contextmanager, asynccontextmanager
from fastapi import FastAPI, HTTPException, Depends
from fastapi.security import HTTPBearer
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, StrictInt, Field
from decimal import Decimal

DB=os.getenv('EVENTORA_DB','eventora.db')
SECRET=os.getenv('JWT_SECRET') or secrets.token_hex(32)
@contextmanager
def connect():
    db=sqlite3.connect(DB, timeout=15); db.row_factory=sqlite3.Row; db.execute('PRAGMA foreign_keys=ON')
    try:
        yield db; db.commit()
    except Exception:
        db.rollback(); raise
    finally: db.close()
def init():
    with connect() as db: db.executescript('''CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,password TEXT,role TEXT DEFAULT 'user'); CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,code TEXT UNIQUE,name TEXT,venue TEXT,category TEXT,date TEXT,price INTEGER,seats INTEGER CHECK(seats>=0)); CREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY,user_id INTEGER REFERENCES users(id),event_id INTEGER REFERENCES events(id),tickets INTEGER,total_price INTEGER,booked_at TEXT,status TEXT);''')
    with connect() as db:
        if 'description' not in {r[1] for r in db.execute('pragma table_info(events)')}: db.execute("alter table events add column description TEXT NOT NULL DEFAULT ''")
@asynccontextmanager
async def lifespan(app):
    init()
    if os.getenv('EVENTORA_DEMO_EVENTS')=='1': seed_demo_events()
    yield
app=FastAPI(title='Eventora',lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=[x.strip() for x in os.getenv('CORS_ORIGINS','https://giri2412.github.io,http://localhost:5173,http://127.0.0.1:5173').split(',') if x.strip()], allow_methods=['GET','POST','PUT','DELETE','OPTIONS'], allow_headers=['Authorization','Content-Type'])
@app.get('/health')
def health(): return {'status':'ok'}
def fail(status,message): raise HTTPException(status,message)
def now(): return datetime.now(timezone.utc).isoformat()
def encode(x): return base64.urlsafe_b64encode(x).rstrip(b'=').decode()
def decode(x): return base64.urlsafe_b64decode(x+'='*(-len(x)%4))
def token(uid):
    data=encode(b'{"alg":"HS256","typ":"JWT"}')+'.'+encode(json.dumps({'sub':str(uid),'exp':int(time.time())+3600}).encode()); return data+'.'+encode(hmac.digest(SECRET.encode(),data.encode(),'sha256'))
def current(credentials=Depends(HTTPBearer(auto_error=False))):
    try:
        a,b,c=credentials.credentials.split('.'); payload=json.loads(decode(b))
        if not hmac.compare_digest(c,encode(hmac.digest(SECRET.encode(),(a+'.'+b).encode(),'sha256'))) or payload['exp']<=time.time(): raise ValueError('Invalid token')
        with connect() as db: user=db.execute('select id,email,role from users where id=?',(int(payload['sub']),)).fetchone()
        if user: return dict(user)
    except Exception: pass
    fail(401,'Invalid or expired token')
def admin(user=Depends(current)):
    if user['role']!='admin': fail(403,'Administrator required')
    return user
class Auth(BaseModel):
    email:str=Field(pattern=r'^[^\s@]+@[^\s@]+\.[^\s@]+$'); password:str=Field(min_length=8,max_length=128)
def password_hash(password,salt): return hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=16384,r=8,p=1).hex()
@app.post('/api/auth/register',status_code=201)
def register(body:Auth):
    salt=secrets.token_hex(16)
    try:
        with connect() as db: db.execute('insert into users(email,password) values(?,?)',(body.email.lower(),salt+':'+password_hash(body.password,salt)))
    except sqlite3.IntegrityError: fail(409,'Email already registered')
    return {'message':'Registered'}
@app.post('/api/auth/login')
def login(body:Auth):
    with connect() as db: u=db.execute('select * from users where email=?',(body.email.lower(),)).fetchone()
    if not u: fail(401,'Invalid credentials')
    salt,digest=u['password'].split(':')
    if not hmac.compare_digest(digest,password_hash(body.password,salt)): fail(401,'Invalid credentials')
    return {'token':token(u['id']),'role':u['role']}
class Event(BaseModel):
    description:str=Field(default='',max_length=2000)
    code:str=Field(min_length=1,max_length=80); name:str=Field(min_length=1); venue:str=Field(min_length=1); category:str=Field(min_length=1); date:datetime; price:Decimal=Field(ge=0,decimal_places=2,max_digits=10); seats:StrictInt=Field(ge=0)
    def values(self):
        if self.date.tzinfo is None: fail(422,'Date must include timezone')
        return (self.code,self.name,self.venue,self.category,self.date.astimezone(timezone.utc).isoformat(),int(self.price*100),self.seats,self.description)
class Tickets(BaseModel):
    tickets:StrictInt=Field(ge=1)
    seat_numbers:list[StrictInt]|None=None
class Seats(BaseModel): seats:StrictInt=Field(ge=1)
def seat_schema(db):
    db.execute('CREATE TABLE IF NOT EXISTS assigned_seats(event_id INTEGER NOT NULL REFERENCES events(id), seat_number INTEGER NOT NULL, booking_id INTEGER NOT NULL REFERENCES bookings(id), PRIMARY KEY(event_id,seat_number))')
def seat_state(db,id):
    e=event(db,id)
    reserved=db.execute("select coalesce(sum(tickets),0) from bookings where event_id=? and status in ('confirmed','payment_pending')",(id,)).fetchone()[0]
    assigned={r[0] for r in db.execute('select seat_number from assigned_seats where event_id=?',(id,))}
    capacity=e['seats']+reserved
    if assigned: capacity=max(capacity,max(assigned))
    if capacity>500: fail(409,'Seat map unavailable for large events')
    legacy=max(0,reserved-len(assigned))
    blocked=set()
    for n in range(1,capacity+1):
        if len(blocked)>=legacy: break
        if n not in assigned: blocked.add(n)
    return e,capacity,assigned|blocked
@app.get('/api/events/{id}/seats')
def seats(id:int,user=Depends(current)):
    with connect() as db:
        seat_schema(db); e,capacity,taken=seat_state(db,id)
        if capacity>500: fail(409,'Seat map unavailable for large events')
        return {'capacity':capacity,'available':e['seats'],'unavailable':sorted(taken)}
def event(db,id):
    row=db.execute('select * from events where id=?',(id,)).fetchone()
    if not row: fail(404,'Event not found')
    return row
def display(row):
    d=dict(row)
    for k in ('price','total_price'):
        if k in d: d[k]/=100
    return d
@app.post('/api/events',status_code=201)
def create(body:Event,user=Depends(admin)):
    try:
        with connect() as db:
            id=db.execute('insert into events(code,name,venue,category,date,price,seats,description) values(?,?,?,?,?,?,?,?)',body.values()).lastrowid; return display(event(db,id))
    except sqlite3.IntegrityError: fail(409,'Event code already exists')
@app.get('/api/events')
@app.get('/api/events/search')
def search(name:str='',venue:str='',category:str='',date_from:datetime|None=None,date_to:datetime|None=None,min_price:Decimal|None=None,max_price:Decimal|None=None,user=Depends(current)):
    sql='select * from events where date>?'; args=[now()]
    for key,value in [('name',name),('venue',venue),('category',category)]:
        if value: sql+=f' and {key} like ?'; args.append('%'+value+'%')
    for key,op,value in [('date','>=',date_from),('date','<=',date_to),('price','>=',min_price),('price','<=',max_price)]:
        if value is not None:
            sql+=f' and {key}{op}?'; args.append(value.astimezone(timezone.utc).isoformat() if key=='date' else int(value*100))
    with connect() as db: return [display(r) for r in db.execute(sql+' order by date',args)]
@app.put('/api/events/{id}')
def update(id:int,body:Event,user=Depends(admin)):
    try:
        with connect() as db:
            db.execute('BEGIN IMMEDIATE'); event(db,id); seat_schema(db)
            if db.execute('select 1 from assigned_seats where event_id=?',(id,)).fetchone():
                if body.seats!=event(db,id)['seats']: fail(409,'Use add seats to change capacity after seat assignment')
            db.execute('update events set code=?,name=?,venue=?,category=?,date=?,price=?,seats=?,description=? where id=?',(*body.values(),id)); return display(event(db,id))
    except sqlite3.IntegrityError: fail(409,'Event code already exists')
@app.delete('/api/events/{id}')
def delete(id:int,user=Depends(admin)):
    with connect() as db:
        db.execute('BEGIN IMMEDIATE'); event(db,id)
        if db.execute('select 1 from bookings where event_id=?',(id,)).fetchone(): fail(409,'Cannot delete event with booking history')
        db.execute('delete from events where id=?',(id,)); return {'message':'Deleted'}
@app.post('/api/events/{id}/add-seats')
def add(id:int,body:Seats,user=Depends(admin)):
    with connect() as db:
        db.execute('BEGIN IMMEDIATE'); event(db,id); db.execute('update events set seats=seats+? where id=?',(body.seats,id)); return display(event(db,id))
@app.post('/api/events/{id}/book',status_code=201)
def book(id:int,body:Tickets,user=Depends(current)):
    if payment_enabled():
        with connect() as db:
            if event(db,id)['price']>0: fail(409,'Use payment checkout for paid events')
    return reserve(id,body,user)
def reserve(id,body,user):
    with connect() as db:
        db.execute('BEGIN IMMEDIATE'); e=event(db,id)
        if e['date']<=now(): fail(409,'Event already started')
        if e['seats']<body.tickets: fail(409,'Insufficient seats')
        seat_schema(db)
        if body.seat_numbers is not None:
            _,capacity,taken=seat_state(db,id)
            if capacity>500: fail(409,'Seat map unavailable for large events')
            if len(body.seat_numbers)!=body.tickets or len(set(body.seat_numbers))!=body.tickets or any(n<1 or n>capacity for n in body.seat_numbers): fail(422,'Invalid seat selection')
            if taken.intersection(body.seat_numbers): fail(409,'Selected seats are no longer available')
        db.execute('update events set seats=seats-? where id=?',(body.tickets,id)); bid=db.execute("insert into bookings(user_id,event_id,tickets,total_price,booked_at,status) values(?,?,?,?,?,'confirmed')",(user['id'],id,body.tickets,e['price']*body.tickets,now())).lastrowid
        if body.seat_numbers is not None:
            db.executemany('insert into assigned_seats(event_id,seat_number,booking_id) values(?,?,?)',[(id,n,bid) for n in body.seat_numbers])
        result=display(db.execute('select * from bookings where id=?',(bid,)).fetchone())
        queue_email(db,user['id'],bid,'confirmed')
        return result
@app.get('/api/bookings/me')
def mine(user=Depends(current)):
    with connect() as db: return [display(r) for r in db.execute('select b.*,e.name,e.date from bookings b join events e on e.id=b.event_id where user_id=? order by booked_at desc',(user['id'],))]
@app.post('/api/bookings/{id}/cancel')
def cancel(id:int,user=Depends(current)):
    with connect() as db:
        db.execute('BEGIN IMMEDIATE'); b=db.execute('select * from bookings where id=?',(id,)).fetchone()
        if not b: fail(404,'Booking not found')
        if b['user_id']!=user['id']: fail(403,'Not your booking')
        payment_schema(db)
        if db.execute('select 1 from payment_orders where booking_id=?',(id,)).fetchone(): fail(409,'Paid or pending reservations require administrator payment review')
        if b['status']!='confirmed' or event(db,b['event_id'])['date']<=now(): fail(409,'Booking cannot be cancelled')
        db.execute('CREATE TABLE IF NOT EXISTS ticket_redemptions(booking_id INTEGER PRIMARY KEY REFERENCES bookings(id), redeemed_at TEXT NOT NULL, admin_id INTEGER NOT NULL REFERENCES users(id))')
        if db.execute('select 1 from ticket_redemptions where booking_id=?',(id,)).fetchone(): fail(409,'Redeemed booking cannot be cancelled')
        seat_schema(db); db.execute('delete from assigned_seats where booking_id=?',(id,)); db.execute("update bookings set status='cancelled' where id=?",(id,)); db.execute('update events set seats=seats+? where id=?',(b['tickets'],b['event_id'])); queue_email(db,user['id'],id,'cancelled'); return {'status':'cancelled'}

@app.get('/api/admin/analytics')
def analytics(user=Depends(admin)):
    with connect() as db:
        totals=dict(db.execute("""select count(*) as bookings,
            coalesce(sum(case when status='confirmed' then tickets else 0 end),0) as tickets,
            coalesce(sum(case when status='confirmed' then total_price else 0 end),0) as reserved_value,
            coalesce(sum(case when status='cancelled' then 1 else 0 end),0) as cancellations from bookings""").fetchone())
        totals['reserved_value']/=100
        totals['events']=db.execute('select count(*) from events').fetchone()[0]
        rows=[dict(r) for r in db.execute("""select e.id,e.name,e.seats as available,
            coalesce(sum(case when b.status='confirmed' then b.tickets else 0 end),0) as reserved,
            coalesce(sum(case when b.status='confirmed' then b.total_price else 0 end),0) as reserved_value
            from events e left join bookings b on e.id=b.event_id group by e.id order by reserved desc,e.id""")]
        for row in rows: row['reserved_value']/=100
        return {'totals':totals,'events':rows}

@app.get('/api/bookings/{id}/ticket')
def digital_ticket(id:int,user=Depends(current)):
    with connect() as db:
        b=db.execute('select * from bookings where id=?',(id,)).fetchone()
        if not b: fail(404,'Booking not found')
        if b['user_id']!=user['id']: fail(403,'Not your booking')
        if b['status']!='confirmed': fail(409,'Booking is not confirmed')
        payload='eventora-ticket-v1:'+str(id)+':'+str(b['event_id'])
        signature=encode(hmac.digest(SECRET.encode(),payload.encode(),'sha256'))
        return {'code':payload+':'+signature}
class TicketCheck(BaseModel):
    code:str=Field(max_length=256)
@app.post('/api/admin/tickets/verify')
def verify_ticket(body:TicketCheck,user=Depends(admin)):
    try:
        prefix,bid,eid,sig=body.code.split(':')
        payload=prefix+':'+bid+':'+eid
        if prefix!='eventora-ticket-v1' or not hmac.compare_digest(sig,encode(hmac.digest(SECRET.encode(),payload.encode(),'sha256'))): raise ValueError()
        bid,eid=int(bid),int(eid)
    except (ValueError,TypeError): fail(400,'Invalid ticket code')
    with connect() as db:
        b=db.execute('select b.*,e.name from bookings b join events e on e.id=b.event_id where b.id=? and b.event_id=?',(bid,eid)).fetchone()
        if not b or b['status']!='confirmed': fail(409,'Ticket is no longer valid')
        db.execute('CREATE TABLE IF NOT EXISTS ticket_redemptions(booking_id INTEGER PRIMARY KEY REFERENCES bookings(id), redeemed_at TEXT NOT NULL, admin_id INTEGER NOT NULL REFERENCES users(id))')
        redeemed=db.execute('select redeemed_at from ticket_redemptions where booking_id=?',(bid,)).fetchone()
        return {'valid':True,'booking_id':bid,'event':b['name'],'tickets':b['tickets'],'status':b['status'],'redeemed':bool(redeemed)}

@app.post('/api/admin/tickets/redeem')
def redeem_ticket(body:TicketCheck,user=Depends(admin)):
    verified=verify_ticket(body,user)
    with connect() as db:
        db.execute('BEGIN IMMEDIATE')
        b=db.execute('select status from bookings where id=?',(verified['booking_id'],)).fetchone()
        if not b or b['status']!='confirmed': fail(409,'Ticket is no longer valid')
        db.execute('CREATE TABLE IF NOT EXISTS ticket_redemptions(booking_id INTEGER PRIMARY KEY REFERENCES bookings(id), redeemed_at TEXT NOT NULL, admin_id INTEGER NOT NULL REFERENCES users(id))')
        try:
            db.execute('insert into ticket_redemptions values(?,?,?)',(verified['booking_id'],now(),user['id']))
        except sqlite3.IntegrityError: fail(409,'Ticket already redeemed')
        return {**verified,'redeemed':True}

def account_schema(db):
    db.execute("CREATE TABLE IF NOT EXISTS profiles(user_id INTEGER PRIMARY KEY REFERENCES users(id), name TEXT NOT NULL DEFAULT '', interests TEXT NOT NULL DEFAULT '')")
    db.execute("CREATE TABLE IF NOT EXISTS favorites(user_id INTEGER REFERENCES users(id), event_id INTEGER REFERENCES events(id) ON DELETE CASCADE, PRIMARY KEY(user_id,event_id))")
class Profile(BaseModel):
    name:str=Field(default='',max_length=100)
    interests:str=Field(default='',max_length=500)
@app.get('/api/profile')
def profile(user=Depends(current)):
    with connect() as db:
        account_schema(db)
        p=db.execute('select name,interests from profiles where user_id=?',(user['id'],)).fetchone()
        return {'email':user['email'],**(dict(p) if p else {'name':'','interests':''})}
@app.put('/api/profile')
def save_profile(body:Profile,user=Depends(current)):
    with connect() as db:
        account_schema(db)
        db.execute('insert into profiles values(?,?,?) on conflict(user_id) do update set name=excluded.name,interests=excluded.interests',(user['id'],body.name.strip(),body.interests.strip()))
    return profile(user)
@app.get('/api/favorites')
def favorites(user=Depends(current)):
    with connect() as db:
        account_schema(db)
        return [display(r) for r in db.execute('select e.* from events e join favorites f on e.id=f.event_id where f.user_id=? order by e.date',(user['id'],))]
@app.put('/api/favorites/{id}')
def favorite(id:int,user=Depends(current)):
    with connect() as db:
        account_schema(db);event(db,id)
        db.execute('insert or ignore into favorites values(?,?)',(user['id'],id))
    return {'saved':True}
@app.delete('/api/favorites/{id}')
def unfavorite(id:int,user=Depends(current)):
    with connect() as db:
        account_schema(db);db.execute('delete from favorites where user_id=? and event_id=?',(user['id'],id))
    return {'saved':False}
@app.get('/api/recommendations')
def recommendations(user=Depends(current)):
    with connect() as db:
        account_schema(db)
        p=db.execute('select interests from profiles where user_id=?',(user['id'],)).fetchone()
        interests={x.strip().casefold() for x in (p[0] if p else '').split(',') if x.strip()}
        scores={}
        for row in db.execute("select e.category,count(*) as n from bookings b join events e on e.id=b.event_id where b.user_id=? and b.status='confirmed' group by e.category",(user['id'],)):
            scores[row['category'].casefold()]=row['n']*3
        for row in db.execute('select e.category from favorites f join events e on e.id=f.event_id where f.user_id=?',(user['id'],)):
            k=row[0].casefold();scores[k]=scores.get(k,0)+2
        events=[display(r) for r in db.execute('select * from events where date>? and seats>0 order by date',(now(),))]
        for e in events:
            k=e['category'].casefold();e['match_score']=scores.get(k,0)+(5 if k in interests else 0)
            e['reason']='Matches your interests or activity' if e['match_score'] else 'Upcoming available event'
        return sorted(events,key=lambda e:-e['match_score'])[:12]

def email_schema(db):
    db.execute("CREATE TABLE IF NOT EXISTS email_outbox(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),booking_id INTEGER NOT NULL REFERENCES bookings(id),kind TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending', UNIQUE(booking_id,kind))")
def queue_email(db,uid,bid,kind):
    email_schema(db)
    db.execute('insert or ignore into email_outbox(user_id,booking_id,kind) values(?,?,?)',(uid,bid,kind))
@app.get('/api/admin/email-outbox')
def outbox(user=Depends(admin)):
    with connect() as db:
        email_schema(db)
        return [dict(r) for r in db.execute('select id,booking_id,kind,status from email_outbox order by id desc limit 100')]
@app.post('/api/admin/email-outbox/{id}/send')
def send_email(id:int,user=Depends(admin)):
    host=os.getenv('SMTP_HOST'); sender=os.getenv('SMTP_FROM')
    if not host or not sender: fail(503,'SMTP is not configured')
    with connect() as db:
        email_schema(db);db.execute('BEGIN IMMEDIATE')
        row=db.execute('select o.*,u.email,e.name from email_outbox o join users u on u.id=o.user_id join bookings b on b.id=o.booking_id join events e on e.id=b.event_id where o.id=?',(id,)).fetchone()
        if not row: fail(404,'Notification not found')
        if row['status']!='pending': fail(409,'Notification already sent or processing')
        db.execute("update email_outbox set status='processing' where id=?",(id,))
    try:
        msg=EmailMessage();msg['From']=sender;msg['To']=row['email'];msg['Subject']='Eventora reservation '+row['kind']
        msg.set_content("Your reservation EV-%06d for %s is %s. Sign in to Eventora to review your booking."%(row['booking_id'],row['name'],row['kind']))
        with smtplib.SMTP_SSL(host,int(os.getenv('SMTP_PORT','465')),timeout=15) as smtp:
            if os.getenv('SMTP_USER'): smtp.login(os.environ['SMTP_USER'],os.environ['SMTP_PASSWORD'])
            smtp.send_message(msg)
    except Exception:
        with connect() as db: db.execute("update email_outbox set status='failed' where id=?",(id,))
        fail(502,'Email delivery failed; administrator review required')
    with connect() as db: db.execute("update email_outbox set status='sent' where id=?",(id,))
    return {'status':'sent'}

@app.get('/api/payment/status')
def payment_status(user=Depends(current)):
    return {'enabled':payment_enabled(),'mode':'test' if payment_enabled() else 'reservation_only'}

def payment_enabled():
    return os.getenv('RAZORPAY_KEY_ID','').startswith('rzp_test_') and bool(os.getenv('RAZORPAY_KEY_SECRET'))
def gateway(path,body=None):
    if not payment_enabled(): fail(503,'Razorpay test mode not configured')
    auth=base64.b64encode((os.environ['RAZORPAY_KEY_ID']+':'+os.environ['RAZORPAY_KEY_SECRET']).encode()).decode()
    req=urllib.request.Request('https://api.razorpay.com/v1/'+path,data=json.dumps(body).encode() if body is not None else None,headers={'Authorization':'Basic '+auth,'Content-Type':'application/json'})
    try:
        with urllib.request.urlopen(req,timeout=15) as response: return json.load(response)
    except (OSError,ValueError): fail(502,'Payment provider unavailable')
def payment_schema(db):
    db.execute("CREATE TABLE IF NOT EXISTS payment_orders(order_id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),booking_id INTEGER UNIQUE REFERENCES bookings(id),amount INTEGER NOT NULL,payment_id TEXT UNIQUE,status TEXT NOT NULL DEFAULT 'pending')")
@app.post('/api/payments/orders/{id}')
def create_payment(id:int,body:Tickets,user=Depends(current)):
    if not payment_enabled(): fail(503,'Razorpay test mode not configured')
    with connect() as db:
        db.execute('BEGIN IMMEDIATE');payment_schema(db);seat_schema(db)
        e=event(db,id)
        if e['date']<=now() or e['seats']<body.tickets: fail(409,'Event or seats unavailable')
        amount=e['price']*body.tickets
        if amount<100: fail(422,'Minimum test payment is INR 1')
        if body.seat_numbers is not None:
            _,capacity,taken=seat_state(db,id)
            if len(body.seat_numbers)!=body.tickets or len(set(body.seat_numbers))!=body.tickets or any(n<1 or n>capacity for n in body.seat_numbers): fail(422,'Invalid seats')
            if taken.intersection(body.seat_numbers): fail(409,'Seats unavailable')
        order=gateway('orders',{'amount':amount,'currency':'INR','receipt':secrets.token_hex(16),'partial_payment':False})
        if order.get('amount')!=amount or order.get('currency')!='INR': fail(502,'Unexpected order response')
        db.execute('update events set seats=seats-? where id=?',(body.tickets,id))
        bid=db.execute("insert into bookings(user_id,event_id,tickets,total_price,booked_at,status) values(?,?,?,?,?,'payment_pending')",(user['id'],id,body.tickets,amount,now())).lastrowid
        if body.seat_numbers: db.executemany('insert into assigned_seats values(?,?,?)',[(id,n,bid) for n in body.seat_numbers])
        db.execute('insert into payment_orders(order_id,user_id,booking_id,amount) values(?,?,?,?)',(order['id'],user['id'],bid,amount))
        return {'order_id':order['id'],'amount':amount,'currency':'INR','key':os.environ['RAZORPAY_KEY_ID'],'booking_id':bid}
class PaymentProof(BaseModel):
    razorpay_order_id:str=Field(pattern=r'^order_[A-Za-z0-9]+$')
    razorpay_payment_id:str=Field(pattern=r'^pay_[A-Za-z0-9]+$')
    razorpay_signature:str=Field(pattern=r'^[a-f0-9]{64}$')
@app.post('/api/payments/verify')
def verify_payment(body:PaymentProof,user=Depends(current)):
    if not payment_enabled(): fail(503,'Razorpay test mode not configured')
    with connect() as db:
        payment_schema(db)
        order=db.execute('select * from payment_orders where order_id=? and user_id=?',(body.razorpay_order_id,user['id'])).fetchone()
        if not order: fail(404,'Order not found')
        expected=hmac.new(os.environ['RAZORPAY_KEY_SECRET'].encode(),(order['order_id']+'|'+body.razorpay_payment_id).encode(),hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected,body.razorpay_signature): fail(400,'Invalid payment signature')
    p=gateway('payments/'+body.razorpay_payment_id)
    if p.get('status')!='captured' or p.get('order_id')!=order['order_id'] or p.get('amount')!=order['amount'] or p.get('currency')!='INR': fail(409,'Payment capture not verified')
    with connect() as db:
        db.execute('BEGIN IMMEDIATE')
        db.execute("update payment_orders set status='paid',payment_id=? where order_id=?",(body.razorpay_payment_id,order['order_id']))
        db.execute("update bookings set status='confirmed' where id=? and status='payment_pending'",(order['booking_id'],))
        queue_email(db,user['id'],order['booking_id'],'confirmed')
        return {'status':'paid','booking_id':order['booking_id']}

def seed_demo_events():
    from datetime import timedelta
    catalog=[
      ('MUSIC','Neon Nights Music Festival','Coimbatore','Music',7,799,240,'An evening of electronic music, indie performances and immersive lighting.'),
      ('TECH','FutureTech AI Summit','Bengaluru','Technology',14,499,180,'Explore AI applications, developer talks and hands-on technology demonstrations.'),
      ('COMEDY','The Weekend Laugh Club','Chennai','Comedy',10,399,100,'A lively evening of stand-up comedy and original performances.'),
      ('SPORT','City Champions Futsal Cup','Coimbatore','Sports',21,299,200,'Watch local teams compete in a fast-paced indoor football tournament.'),
      ('FOOD','Southern Street Food Carnival','Chennai','Food',28,199,350,'Discover regional flavors, cooking demonstrations and food stalls.'),
      ('ART','Canvas & Culture Weekend','Bengaluru','Arts',35,249,120,'Explore contemporary artwork and creative workshops.'),
      ('BIZ','Founders Connect Expo','Hyderabad','Business',42,999,160,'Meet aspiring entrepreneurs and explore startup showcases.'),
      ('FILM','Indie Cinema Showcase','Chennai','Entertainment',49,349,150,'Discover independent short films and filmmaker conversations.'),
      ('WELL','Sunrise Wellness Retreat','Coimbatore','Wellness',56,599,80,'Enjoy guided yoga, mindfulness and wellness activities.'),
      ('CULT','Heritage & Rhythm Festival','Madurai','Culture',63,299,300,'Celebrate regional music, dance and traditional crafts.'),
      ('GAMES','Next Level Gaming Arena','Bengaluru','Gaming',70,449,200,'Experience friendly esports competitions and gaming showcases.'),
      ('FAMILY','Family Adventure Day','Coimbatore','Family',77,399,250,'Enjoy interactive activities, games and family entertainment.')]
    with connect() as db:
        for code,name,venue,category,days,price,seats,description in catalog:
            date=(datetime.now(timezone.utc)+timedelta(days=days)).replace(hour=12,minute=30,second=0,microsecond=0).isoformat()
            db.execute('insert or ignore into events(code,name,venue,category,date,price,seats,description) values(?,?,?,?,?,?,?,?)',('DEMO-'+code,name,venue+' — Demo venue',category,date,price*100,seats,'Fictional demonstration event. '+description))
@app.post('/api/admin/demo-events')
def add_demo_events(user=Depends(admin)):
    if os.getenv('EVENTORA_DEMO_EVENTS')!='1': fail(403,'Demo catalog disabled')
    seed_demo_events()
    return {'message':'Demo catalog loaded'}
