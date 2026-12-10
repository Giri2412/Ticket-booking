from fastapi.testclient import TestClient
from main import app, init, connect
import main
import pytest

@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(main, 'DB', str(tmp_path/'test.db'))
    init()
    return TestClient(app)

def test_booking_lifecycle(client):
    def auth(email):
        assert client.post('/api/auth/register',json={'email':email,'password':'password123'}).status_code==201
        return {'Authorization':'Bearer '+client.post('/api/auth/login',json={'email':email,'password':'password123'}).json()['token']}
    admin=auth('admin@example.com'); user=auth('user@example.com')
    with connect() as db: db.execute("update users set role='admin' where email='admin@example.com'")
    event={'code':'E1','name':'Music','venue':'Hall','category':'concert','date':'2099-01-01T10:00:00Z','price':100,'seats':3}
    assert client.post('/api/events',json=event,headers=user).status_code==403
    r=client.post('/api/events',json=event,headers=admin); assert r.status_code==201
    eid=r.json()['id']; url=f'/api/events/{eid}'
    assert client.post('/api/events',json=event,headers=admin).status_code==409
    for n in [0,4,1.5,True]: assert client.post(url+'/book',json={'tickets':n},headers=user).status_code>=400
    b=client.post(url+'/book',json={'tickets':2},headers=user); assert b.status_code==201
    assert b.json()['total_price']==200
    assert client.get('/api/events',headers=user).json()[0]['seats']==1
    cancel=f"/api/bookings/{b.json()['id']}/cancel"
    assert client.post(cancel,headers=admin).status_code==403
    assert client.post(cancel,headers=user).status_code==200
    assert client.post(cancel,headers=user).status_code==409
    assert client.get('/api/events',headers=user).json()[0]['seats']==3
