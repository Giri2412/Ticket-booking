from test_app import client
from test_security import auth
from main import connect,init
def test_account_isolation_and_migration(client):
    a=auth(client,'a@example.com');b=auth(client,'b@example.com')
    with connect() as db: db.execute("update users set role='admin' where email='a@example.com'")
    event={'code':'P1','name':'Jazz','venue':'Hall','category':'Music','date':'2099-01-01T10:00:00Z','price':12,'seats':3}
    eid=client.post('/api/events',headers=a,json=event).json()['id']
    assert client.put('/api/profile',headers=b,json={'name':'Guest','interests':'Music'}).status_code==200
    assert client.get('/api/profile',headers=a).json()['name']==''
    assert client.put(f'/api/favorites/{eid}',headers=b).status_code==200
    assert client.get('/api/favorites',headers=a).json()==[]
    assert client.get('/api/recommendations',headers=b).json()[0]['match_score']==7
    booking=client.post(f'/api/events/{eid}/book',headers=b,json={'tickets':1}).json()
    init()
    assert client.get('/api/bookings/me',headers=b).json()[0]['id']==booking['id']
    assert client.get('/api/favorites',headers=b).json()[0]['id']==eid
    assert client.get('/api/admin/email-outbox',headers=b).status_code==403
    assert client.get('/api/admin/email-outbox',headers=a).json()[0]['kind']=='confirmed'
    assert client.get('/api/payment/status',headers=b).json()['enabled'] is False
