from test_security import auth
from test_app import client
from main import connect

def test_seats_and_tickets(client):
    admin=auth(client,'admin@example.com')
    user=auth(client,'user@example.com')
    with connect() as db: db.execute("update users set role='admin' where email='admin@example.com'")
    event={'code':'S1','name':'Seats','venue':'Hall','category':'Music','date':'2099-01-01T10:00:00Z','price':10,'seats':4}
    eid=client.post('/api/events',headers=admin,json=event).json()['id']
    url=f'/api/events/{eid}'
    assert client.get(url+'/seats',headers=user).json()['capacity']==4
    assert client.post(url+'/book',headers=user,json={'tickets':2,'seat_numbers':[1,1]}).status_code==422
    b=client.post(url+'/book',headers=user,json={'tickets':2,'seat_numbers':[1,2]})
    assert b.status_code==201
    bid=b.json()['id']
    assert client.post(url+'/book',headers=admin,json={'tickets':1,'seat_numbers':[1]}).status_code==409
    ticket=f'/api/bookings/{bid}/ticket'
    assert client.get(ticket,headers=admin).status_code==403
    code=client.get(ticket,headers=user).json()['code']
    verify='/api/admin/tickets/verify'
    assert client.post(verify,headers=user,json={'code':code}).status_code==403
    assert client.post(verify,headers=admin,json={'code':code+'x'}).status_code==400
    assert client.post(verify,headers=admin,json={'code':code}).json()['valid']
    assert client.post(f'/api/bookings/{bid}/cancel',headers=user).status_code==200
    assert client.get(url+'/seats',headers=user).json()['unavailable']==[]
    assert client.post(verify,headers=admin,json={'code':code}).status_code==409

def test_single_use_redemption(client):
    admin=auth(client,'entry@example.com')
    user=auth(client,'guest@example.com')
    with connect() as db: db.execute("update users set role='admin' where email='entry@example.com'")
    event={'code':'R1','name':'Entry','venue':'Hall','category':'Music','date':'2099-01-01T10:00:00Z','price':10,'seats':4}
    eid=client.post('/api/events',headers=admin,json=event).json()['id']
    bid=client.post(f'/api/events/{eid}/book',headers=user,json={'tickets':1}).json()['id']
    code=client.get(f'/api/bookings/{bid}/ticket',headers=user).json()['code']
    url='/api/admin/tickets/redeem'
    assert client.post(url,headers=user,json={'code':code}).status_code==403
    assert client.post(url,headers=admin,json={'code':code}).json()['redeemed']
    assert client.post(url,headers=admin,json={'code':code}).status_code==409
    assert client.post(f'/api/bookings/{bid}/cancel',headers=user).status_code==409
