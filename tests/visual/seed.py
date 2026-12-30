"""Shared test fixtures: fake SDK source, fake config and seeded Firestore-like data (TEST ONLY)."""
import os, time, json
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FAKE_SDK = open(os.path.join(ROOT, 'tests/visual/fake-sdk.js')).read()
CONFIG = "export const firebaseConfig={apiKey:'fake',authDomain:'x',projectId:'fake',storageBucket:'x',messagingSenderId:'1',appId:'1'};export const appConfig={functionsRegion:'europe-west1',useEmulators:false,cleanShareUrls:false,cloudinary:{cloudName:'',uploadPreset:''}};"
now = int(time.time()); day = 86400
def ts(d): return {'seconds': now + d * day}
def ev(i, name, status, cat, d, **k):
    return {f'events/{i}': dict(name=name, slug=name.lower().replace(' ', '-') + '-2027', status=status, category=cat, organizerId='o1', organizerName='Neema Mushi', description='An unforgettable evening with family and friends.', venueName='Mlimani City Hall', location='Dar es Salaam', mapsUrl='https://maps.google.com', date='2027-05-01', startTime='18:00', endTime='23:00', startAt=ts(d), endAt=ts(d + .2), salesPaused=False, createdAt=ts(-d), gallery=[], posterUrl='', **k)}
docs = {}
for i, n, s, c, d in [('e1', 'Neema Send-off', 'ACTIVE', 'Send-off', 40), ('e2', 'Baraka Wedding', 'PENDING_ACTIVATION', 'Wedding', 90), ('e3', 'Tumaini Graduation', 'PENDING_VERIFICATION', 'Graduation', 60), ('e4', 'Joy Kipaimara', 'SUSPENDED', 'Kipaimara', 30), ('e5', 'Naming Day', 'ACTIVE', 'Naming ceremony', 20)]: docs.update(ev(i, n, s, c, d))
for k, v in list(docs.items()):
    if k.startswith('events/') and k.count('/') == 1: docs['eventSlugs/' + v['slug']] = dict(eventId=k.split('/')[1], active=v['status'] == 'ACTIVE')
docs.update({'users/o1': dict(uid='o1', role='organizer', fullName='Neema Mushi', email='neema@example.com', phone='255712345678', status='APPROVED', createdAt=ts(-30)),
  'platformSettings/main': dict(activationFee=50000, paymentMethod='M-Pesa', paymentNumber='0755 000 111', accountHolder='LIGHTON EVENTS LTD', paymentInstructions='Pay then paste the SMS.', whatsappNumber='255755000111', bookingHoldMinutes=30),
  'eventTypes/naming-ceremony': dict(name='Naming ceremony', key='naming-ceremony')})
for e in ('e1', 'e5'):
    docs[f'events/{e}/ticketCategories/vip'] = dict(name='VIP', price=30000, quantity=100, sold=42, reserved=3, maxPerCustomer=5, order=0, salesStart=ts(-5), salesEnd=ts(39), description='Front seats and a drink.')
    docs[f'events/{e}/ticketCategories/std'] = dict(name='Ordinary', price=10000, quantity=500, sold=210, reserved=10, maxPerCustomer=10, order=1, salesStart=ts(-5), salesEnd=ts(39), description='General entry.')
    docs[f'events/{e}/private/payment'] = dict(method='M-Pesa', number='0755 123 456', holderName='Neema Mushi', instructions='Use your name as reference.')
    docs[f'events/{e}/private/admin'] = dict(fullName='Ed Admin', email='ed@example.com', uid='ea1')
sts = ['PENDING_VERIFICATION', 'APPROVED', 'APPROVED', 'REJECTED', 'PENDING_PAYMENT', 'EXPIRED', 'APPROVED']
for i, s in enumerate(sts):
    docs[f'events/e1/bookings/LTE-AB{i}CD2{i}X'] = dict(reference=f'LTE-AB{i}CD2{i}X', customerName=['Asha Juma', 'John Mwakyusa', 'Fatuma Said', 'Peter Kimaro', 'Grace Mollel', 'Omar Ali', 'Rehema Mushi'][i], phone='255712000' + str(100 + i), email='c@example.com' if i % 2 else '', categoryName='VIP' if i % 2 else 'Ordinary', unitPrice=30000 if i % 2 else 10000, quantity=1 + i % 3, total=(30000 if i % 2 else 10000) * (1 + i % 3), status=s, createdAt=ts(-i / 3), smsText='Confirmed. TZS 30,000.00 sent to NEEMA MUSHI. Ref ABC123' if s != 'PENDING_PAYMENT' else '', amountMentioned=True, smsSubmittedAt=ts(-i / 3))
for i in range(6): docs[f'events/e1/tickets/t{i}'] = dict(ticketCode=f'T-QX{i}K9ZAB', customerName='Fatuma Said', categoryName='VIP', status='CHECKED_IN' if i < 3 else 'ISSUED', checkedInAt=ts(-0.01 * i) if i < 3 else None, bookingId='x', createdAt=ts(-1))
for i, (n, e, s) in enumerate([('Asha Kileo', 'neo@example.com', 'PENDING'), ('Juma Bakari', 'juma@example.com', 'APPROVED'), ('Rose Temba', 'rose@example.com', 'SUSPENDED'), ('Neema Mushi', 'neema@example.com', 'APPROVED')]): docs[f'users/org{i}'] = dict(uid=f'org{i}', role='organizer', fullName=n, email=e, phone='25571200000' + str(i), status=s, createdAt=ts(-i))
for i, s in enumerate(['PENDING_VERIFICATION', 'APPROVED', 'REJECTED']): docs[f'activationPayments/p{i}'] = dict(reference=f'ACT-ZX{i}Q9LMN', eventId='e3', eventName='Tumaini Graduation', organizerId='o1', organizerName='Neema Mushi', amount=50000, status=s, smsText='Paid TZS 50,000 to LIGHTON', amountMentioned=True, createdAt=ts(-i), reviewedAt=ts(-i))
for i, a in enumerate(['EVENT_CREATED', 'ORGANIZER_APPROVED', 'ACTIVATION_APPROVED', 'BOOKING_APPROVED']): docs[f'activityLogs/l{i}'] = dict(action=a, summary='Neema Send-off (neema-send-off-2027)', actorRole='master', actorId='m1', createdAt=ts(-i / 4))
CALLS = {}
USERS = {'organizer': dict(uid='o1', email='neema@example.com', claims={'role': 'organizer'}), 'master': dict(uid='m1', email='owner@lite.co.tz', claims={'role': 'master'}), 'eventAdmin': dict(uid='ea1', email='ed@example.com', claims={'role': 'eventAdmin', 'eventId': 'e1'}), None: None}
docs['users/ea1'] = dict(uid='ea1', role='eventAdmin', fullName='Ed Admin', email='ed@example.com', status='ACTIVE', eventId='e1')
docs['users/m1'] = dict(uid='m1', role='master', fullName='LITE Master', email='owner@lite.co.tz', status='APPROVED')

INIT_JS = """if(!sessionStorage.getItem('__seeded')){localStorage.setItem('lite.theme','%(theme)s');localStorage.setItem('lite.lang','%(lang)s');sessionStorage.setItem('__seeded','1');}window.__FAKE=%(fake)s;window.__FAKE.callable={};%(extra)s"""
def new_context(browser, w, h, theme='light', lang='en', role=None, extra_js='', **kw):
    import re
    ctx = browser.new_context(viewport={'width': w, 'height': h}, **kw)
    ctx.route(re.compile(r'gstatic\.com/firebasejs/'), lambda r: r.fulfill(body=FAKE_SDK, content_type='text/javascript'))
    ctx.route(re.compile(r'/config/firebase-config\.js'), lambda r: r.fulfill(body=CONFIG, content_type='text/javascript'))
    ctx.route(re.compile(r'fonts\.(googleapis|gstatic)\.com'), lambda r: r.abort())
    ctx.add_init_script(INIT_JS % dict(theme=theme, lang=lang, fake=json.dumps({'docs': docs, 'user': USERS[role]}), extra=extra_js))
    return ctx

# Simulated backend/action responses used by interaction tests (legacy key name kept for visual harness)
CALLS = """
window.__calls=[]; const C=window.__FAKE.callable; const rec=(n,d)=>{window.__calls.push([n,d])};
C.createEventType=d=>{rec('createEventType',d);return {id:'naming-day',name:d.name}};
C.createTicketEvent=d=>{rec('createTicketEvent',d);return {eventId:'e9',slug:'x-2027',setupLink:'https://example.test/reset?e=1'}};
C.createBooking=d=>{rec('createBooking',d);window.__bk={status:'PENDING_PAYMENT',qty:d.quantity};return {reference:'LTE-ABCD2345',total:60000,expiresAt:new Date(Date.now()+1800000).toISOString()}};
C.submitPaymentConfirmation=d=>{rec('submitPaymentConfirmation',d);window.__bk.status='PENDING_VERIFICATION';return {ok:true}};
C.lookupBooking=d=>{const ev={name:'Neema Send-off',slug:'neema-send-off-2027',posterUrl:'',startAt:new Date(Date.now()+864e5*40).toISOString(),startTime:'18:00',endTime:'23:00',venueName:'Mlimani City Hall',location:'Dar es Salaam'};
 const b=window.__bk||{status:'PENDING_PAYMENT',qty:2}; const booking={reference:'LTE-ABCD2345',status:b.status,quantity:b.qty,total:30000*b.qty,categoryName:'VIP',customerName:'Asha Juma',expiresAt:new Date(Date.now()+1800000).toISOString()};
 const out={booking,event:ev}; if(b.status==='PENDING_PAYMENT') out.payment={method:'M-Pesa',number:'0755 123 456',holderName:'Neema Mushi',instructions:''};
 if(b.status==='APPROVED') out.tickets=[...Array(b.qty)].map((_,i)=>({ticketCode:'T-AAAA000'+i,qr:'LITE1.EVENT0000000000000A.'+('abcdef0123456789'.repeat(2)).replace(/./g,(c,j)=>'abcdef0123456789'[(j*7+i*3)%16]),categoryName:'VIP',price:30000,status:'ISSUED'})); return out};
C.checkInTicket=d=>{rec('checkInTicket',d); return d.qr==='used'?{result:'ALREADY_USED',ticket:{ticketCode:'T-1',customerName:'A B',categoryName:'VIP'},checkedInAt:new Date().toISOString()}:{result:d.qr==='good'?'VALID':'INVALID',ticket:{ticketCode:'T-1',customerName:'A B',categoryName:'VIP'}}};
C.reviewActivationPayment=d=>{rec('reviewActivationPayment',d);return {ok:true}};
"""
