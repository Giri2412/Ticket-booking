from test_security import auth
from test_app import client
from main import connect

def test_analytics(client):
    user=auth(client,'analytics@example.com')
    assert client.get('/api/admin/analytics').status_code==401
    assert client.get('/api/admin/analytics',headers=user).status_code==403
    with connect() as db:
        db.execute("update users set role='admin' where email='analytics@example.com'")
    response=client.get('/api/admin/analytics',headers=user)
    assert response.status_code==200
    assert response.json()['totals']['reserved_value']==0
    assert response.json()['events']==[]
    event={'code':'AN1','name':'Analytics event','venue':'Hall','category':'Music','date':'2099-01-01T10:00:00Z','price':12.5,'seats':5}
    eid=client.post('/api/events',headers=user,json=event).json()['id']
    booking=client.post(f'/api/events/{eid}/book',headers=user,json={'tickets':2}).json()
    data=client.get('/api/admin/analytics',headers=user).json()
    assert data['totals']['tickets']==2
    assert data['totals']['reserved_value']==25
    assert data['events'][0]['available']==3
    assert client.post(f"/api/bookings/{booking['id']}/cancel",headers=user).status_code==200
    assert client.get('/api/admin/analytics',headers=user).json()['totals']['reserved_value']==0
