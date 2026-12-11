from test_app import client
from test_security import auth
from main import seed_demo_events,connect,init
def test_demo_catalog(client):
    user=auth(client,'catalog@example.com')
    seed_demo_events()
    seed_demo_events()
    init()
    events=client.get('/api/events',headers=user).json()
    assert len(events)==12
    assert all(e['code'].startswith('DEMO-') and e['description'].startswith('Fictional') for e in events)
    assert client.post('/api/admin/demo-events',headers=user).status_code==403
