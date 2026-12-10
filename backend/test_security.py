from test_app import client
from main import connect

def auth(client,email):
    body={'email':email,'password':'password123'}
    assert client.post('/api/auth/register',json=body).status_code==201
    return {'Authorization':'Bearer '+client.post('/api/auth/login',json=body).json()['token']}

def test_authentication(client):
    body={'email':'person@example.com','password':'password123'}
    assert client.get('/api/events').status_code==401
    assert client.post('/api/auth/register',json=body).status_code==201
    assert client.post('/api/auth/register',json=body).status_code==409
    assert client.post('/api/auth/register',json={'email':'invalid','password':'short'}).status_code==422
    assert client.post('/api/auth/login',json={**body,'password':'wrongpassword'}).status_code==401
    assert client.get('/api/events',headers={'Authorization':'Bearer invalid'}).status_code==401
    assert client.get('/health').json()=={'status':'ok'}

def test_cors(client):
    r=client.options('/api/auth/register',headers={'Origin':'https://giri2412.github.io','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'})
    assert r.status_code==200
    assert r.headers['access-control-allow-origin']=='https://giri2412.github.io'

def test_admin_search_and_past_events(client):
    admin=auth(client,'admin@example.com')
    user=auth(client,'user@example.com')
    with connect() as db: db.execute("update users set role='admin' where email='admin@example.com'")
    event={'code':'A','name':'Jazz','venue':'Hall','category':'Music','date':'2099-01-01T10:00:00Z','price':12.5,'seats':2}
    eid=client.post('/api/events',json=event,headers=admin).json()['id']
    url=f'/api/events/{eid}'
    assert client.get('/api/events/search?name=Jazz&min_price=12&max_price=13',headers=user).json()[0]['id']==eid
    assert client.get('/api/events/search?venue=Elsewhere',headers=user).json()==[]
    assert client.put(url,json=event,headers=user).status_code==403
    assert client.post(url+'/add-seats',json={'seats':3},headers=admin).json()['seats']==5
    assert client.post(url+'/add-seats',json={'seats':0},headers=admin).status_code==422
    assert client.put(url,json={**event,'date':'2000-01-01T00:00:00Z'},headers=admin).status_code==200
    assert client.post(url+'/book',json={'tickets':1},headers=user).status_code==409
    assert client.get('/api/events',headers=user).json()==[]
    assert client.delete(url,headers=admin).status_code==200
