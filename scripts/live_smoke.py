import json
import time
from urllib.request import Request, urlopen
from urllib.error import HTTPError

API = 'https://eventora-backend-352f.onrender.com'
ORIGIN = 'https://giri2412.github.io'
SITE = ORIGIN + '/Ticket-booking/'

def request(url, method='GET', headers=None, data=None):
    req = Request(url, method=method, headers=headers or {}, data=data)
    try:
        with urlopen(req, timeout=90) as response:
            return response.status, response.headers, response.read()
    except HTTPError as error:
        return error.code, error.headers, error.read()

for attempt in range(3):
    try:
        status, _, body = request(API + '/health')
        assert status == 200 and json.loads(body)['status'] == 'ok'
        break
    except Exception:
        if attempt == 2:
            raise
        time.sleep(15)

status, headers, _ = request(API + '/api/auth/register', 'OPTIONS', {
    'Origin': ORIGIN, 'Access-Control-Request-Method': 'POST',
    'Access-Control-Request-Headers': 'content-type'})
assert status == 200 and headers.get('Access-Control-Allow-Origin') == ORIGIN
status, _, _ = request(API + '/api/auth/register', 'POST',
    {'Content-Type': 'application/json'}, b'{"email":"invalid","password":"short"}')
assert status == 422
status, _, _ = request(API + '/api/events')
assert status == 401
status, _, body = request(SITE)
assert status == 200 and b'id="root"' in body
print('Live health, CORS, invalid registration, protected API and frontend checks passed.')
