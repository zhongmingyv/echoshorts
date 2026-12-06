import test from 'node:test';
import assert from 'node:assert/strict';
import { handleBookClaudeInquiry, validateInquiry } from '../../echoshortsplayer/cloudflare-worker/src/bookclaude-inquiry.mjs';

const base = { contactType: 'wechat', contact: 'example_wechat', interest: 'personal', message: '想了解账号', website: '', requestId: 'a1234567-1234-4123-8123-123456789abc' };
const origin = 'https://echoshorts.win';
function request(body = base, options = {}) {
  const method = options.method || 'POST';
  return new Request('https://license.echoshorts.win/bookclaude/inquiry', {
    method, headers: {Origin: origin, 'Content-Type':'application/json', 'CF-Connecting-IP':'192.0.2.1', ...options.headers},
    ...(method === 'POST' ? {body: JSON.stringify(body)} : {}),
  });
}
function environment() {
  const values = new Map();
  return { RESEND_API_KEY:'test-key', ADMIN_KV: {get:async key=>values.get(key) || null, put:async (key,value)=>values.set(key,value)}, values };
}
const accepted = async () => Response.json({id:'test-mail-id'});

test('validates all three contact types and rejects malformed or oversized input', () => {
  for (const [contactType, contact] of [['wechat','example_wechat'],['qq','12345678'],['email','person@example.com']]) {
    assert.ok(validateInquiry({...base, contactType, contact}));
  }
  for (const patch of [{contact:''},{contact:'two words'},{contactType:'qq',contact:'abc123'}, {contactType:'email',contact:'invalid'}, {contactType:'email',contact:'x@example.com\r\nBcc:y@example.com'}, {contactType:'toString'}, {interest:'__proto__'}, {website:'spam'}, {message:'a'.repeat(1001)}, {requestId:'not-an-id'}]) {
    assert.equal(validateInquiry({...base,...patch}),null);
  }
});

test('CORS preflight is restricted to the site; GET and foreign origins cannot send mail', async () => {
  const fail = () => assert.fail('Unexpected email request');
  const env = environment();
  const preflight = await handleBookClaudeInquiry(request(base,{method:'OPTIONS'}),env,fail);
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),origin);
  assert.equal((await handleBookClaudeInquiry(request(base,{headers:{Origin:'https://other.example'}}),env,fail)).status,403);
  assert.equal((await handleBookClaudeInquiry(request(base,{method:'GET'}),env,fail)).status,405);
  assert.equal((await handleBookClaudeInquiry(request(base,{headers:{'Content-Type':'text/plain'}}),env,fail)).status,415);
});

test('emails the fixed owner, sets email reply-to, and sends visitor text without HTML', async () => {
  const env = environment();
  const body = {...base, contactType:'email',contact:'person@example.com',to:'other@example.com', message:'<script>alert(1)</script>'};
  const response = await handleBookClaudeInquiry(request(body),env,async (url, options) => {
    assert.equal(url,'https://api.resend.com/emails');
    const mail = JSON.parse(options.body);
    assert.deepEqual(mail.to,['supports@echoshorts.win']);
    assert.equal(mail.reply_to,'person@example.com');
    assert.equal(mail.from,'BookClaude <noreply@echoshorts.win>');
    assert.equal(mail.html,undefined);
    assert.ok(mail.text.includes(body.message));
    assert.ok(mail.text.includes(body.contact));
    assert.match(options.headers['Idempotency-Key'],/^bookclaude\/[0-9a-f]{64}$/);
    return accepted();
  });
  assert.deepEqual(await response.json(),{success:true,requestId:base.requestId});
  assert.ok([...env.values.keys()].every(key=>!key.includes('person@') && !key.includes('192.0.2.1')));
});

test('same inquiry retries do not send duplicate emails', async () => {
  const env=environment(); let sends=0;
  const sender=async()=>{sends++;return accepted();};
  for(let i=0;i<2;i++) assert.equal((await handleBookClaudeInquiry(request(),env,sender)).status,200);
  assert.equal(sends,1);
});

test('timeout retries use the same provider idempotency key and body', async () => {
  const env=environment(); const calls=[];
  const sender=async(url,options)=>{calls.push(options);if(calls.length===1) throw new Error('timeout');return accepted();};
  assert.equal((await handleBookClaudeInquiry(request(),env,sender)).status,503);
  assert.equal((await handleBookClaudeInquiry(request(),env,sender)).status,200);
  assert.equal(calls[0].headers['Idempotency-Key'],calls[1].headers['Idempotency-Key']);
  assert.equal(calls[0].body,calls[1].body);
});

test('email failures and missing configuration never return success', async () => {
  for(const sender of [async()=>new Response('failed',{status:500}),async()=>Response.json({}),async()=>{throw new Error('offline');}]) {
    const response=await handleBookClaudeInquiry(request(),environment(),sender);
    assert.ok(response.status>=500); assert.equal((await response.json()).error,'email_unavailable');
  }
  const env=environment(); delete env.RESEND_API_KEY;
  assert.equal((await handleBookClaudeInquiry(request(),env,()=>assert.fail('Unexpected send'))).status,503);
});

test('six distinct requests in a ten-minute bucket are throttled', async () => {
  const env=environment();let sends=0;
  for(let i=0;i<6;i++) {
    const response=await handleBookClaudeInquiry(request({...base,message:String(i)}),env,async()=>{sends++;return accepted();});
    assert.equal(response.status,i<5?200:429);
  }
  assert.equal(sends,5);
});

test('invalid and oversized requests do not send email', async () => {
  for(const body of [{...base,contact:'bad contact'}, {...base,message:'a'.repeat(9000)}]) {
    const response=await handleBookClaudeInquiry(request(body),environment(),()=>assert.fail('Unexpected send'));
    assert.equal(response.status,400);
  }
});
