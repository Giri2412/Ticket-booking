from main import init,connect,password_hash
from getpass import getpass
import secrets
init(); email=input('Admin email: ').strip().lower(); password=getpass('Password (8+ characters): ')
if len(password)<8: raise SystemExit('Password too short')
salt=secrets.token_hex(16)
with connect() as db: db.execute('insert into users(email,password,role) values(?,?,?)',(email,salt+':'+password_hash(password,salt),'admin'))
