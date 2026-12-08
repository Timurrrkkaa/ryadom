// Локальная проверка Worker: подделываем Firestore и push-сервис, расшифровываем
// сообщение независимой библиотекой (http_ece) и проверяем подпись VAPID.
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createRequire as cr } from 'node:module';
const webpush = cr(import.meta.url)('web-push');
import worker from '../worker.js';

const require = createRequire(import.meta.url);
const ece = require('http_ece');
const b64u = (b) => Buffer.from(b).toString('base64url');

const vapid = webpush.generateVAPIDKeys();
const env = { VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey, VAPID_SUBJECT: 'mailto:test@example.com' };

// «Браузер» получателя
const ecdh = crypto.createECDH('prime256v1');
ecdh.generateKeys();
const authSecret = crypto.randomBytes(16);
const sub = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/test-endpoint',
  expirationTime: null,
  keys: { p256dh: b64u(ecdh.getPublicKey()), auth: b64u(authSecret) },
};

let firestoreStatus = 200;
let pushCall = null;
let firestoreCall = null;
let storedSub = JSON.stringify(sub);
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.startsWith('https://firestore.googleapis.com/')) {
    firestoreCall = { url, headers: init.headers };
    if (firestoreStatus !== 200) return new Response('{}', { status: firestoreStatus });
    const fields = storedSub ? { pushSub: { stringValue: storedSub } } : {};
    return new Response(JSON.stringify({ fields }), { status: 200 });
  }
  pushCall = { url, headers: init.headers, body: init.body, method: init.method };
  return new Response(null, { status: 201 });
};

const ORIGIN = 'https://timurrrkkaa.github.io';
const call = (over = {}) =>
  worker.fetch(
    new Request('https://worker.example/', {
      method: 'POST',
      headers: { Origin: ORIGIN, Authorization: 'Bearer ' + 'x'.repeat(40), 'Content-Type': 'application/json', ...(over.headers ?? {}) },
      body: JSON.stringify({ partnerId: 'abc1234567XYZ', title: 'Рядом', body: '💗 Аня касается тебя', tag: 'pulse', ...(over.body ?? {}) }),
    }),
    env,
  );

// 1. Успешная отправка
let res = await call();
let j = await res.json();
assert.equal(res.status, 200);
assert.equal(j.sent, true, JSON.stringify(j));
assert.match(firestoreCall.url, /projects\/paire-pour-paire\/.*users\/abc1234567XYZ$/);
assert.equal(firestoreCall.headers.Authorization, 'Bearer ' + 'x'.repeat(40), 'токен отправителя передан в Firestore');
assert.equal(pushCall.url, sub.endpoint);
assert.equal(res.headers.get('Access-Control-Allow-Origin'), ORIGIN);

// 2. Расшифровка независимой библиотекой
const h = Object.fromEntries(Object.entries(pushCall.headers).map(([k, v]) => [k.toLowerCase(), v]));
assert.equal(h['content-encoding'], 'aes128gcm');
const plain = ece.decrypt(Buffer.from(pushCall.body), { version: 'aes128gcm', privateKey: ecdh, authSecret: b64u(authSecret) });
const msg = JSON.parse(plain.toString('utf8'));
assert.deepEqual(msg, { title: 'Рядом', body: '💗 Аня касается тебя', tag: 'pulse' });
console.log('✓ шифрование: получатель расшифровал', msg);

// 3. Подпись VAPID
const m = /^vapid t=([^,]+), k=(.+)$/.exec(h.authorization);
assert.ok(m, 'заголовок Authorization: vapid …');
assert.equal(m[2], vapid.publicKey);
const [hd, pl, sig] = m[1].split('.');
const claims = JSON.parse(Buffer.from(pl, 'base64url'));
assert.equal(claims.aud, 'https://fcm.googleapis.com');
assert.equal(claims.sub, 'mailto:test@example.com');
assert.ok(claims.exp > Date.now() / 1000 && claims.exp - Date.now() / 1000 <= 86400);
const pub = Buffer.from(vapid.publicKey, 'base64url');
const key = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: 'jwk' });
assert.ok(crypto.verify('sha256', Buffer.from(`${hd}.${pl}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')));
console.log('✓ подпись VAPID верна, aud =', claims.aud);

// 4. Отказы
pushCall = null;
res = await call({ headers: { Authorization: '' } });
assert.equal(res.status, 401);
res = await call({ headers: { Origin: 'https://evil.example' } });
assert.equal(res.status, 403);
firestoreStatus = 403;
res = await call();
assert.equal(res.status, 403, 'не партнёр → Firestore отказал → 403');
firestoreStatus = 200;
res = await call({ body: { body: '' } });
assert.equal(res.status, 400);
res = await call({ body: { partnerId: '../x' } });
assert.equal(res.status, 400);
storedSub = JSON.stringify({ ...sub, endpoint: 'https://evil.example/steal' });
res = await call();
assert.equal((await res.json()).reason, 'bad-subscription');
storedSub = '';
res = await call();
assert.equal((await res.json()).reason, 'no-subscription');
assert.equal(pushCall, null, 'в этих случаях push не отправлялся');
res = await worker.fetch(new Request('https://worker.example/', { method: 'OPTIONS', headers: { Origin: ORIGIN } }), env);
assert.equal(res.status, 204);
// 5. Грязные значения из панели Cloudflare + просто e-mail вместо mailto:
const dirty = { VAPID_PUBLIC_KEY: ' ' + vapid.publicKey + '\n', VAPID_PRIVATE_KEY: '"' + vapid.privateKey + '"\n', VAPID_SUBJECT: ' test@example.com ' };
storedSub = JSON.stringify(sub);
pushCall = null;
res = await worker.fetch(new Request('https://worker.example/', { method: 'POST', headers: { Origin: ORIGIN, Authorization: 'Bearer ' + 'x'.repeat(40), 'Content-Type': 'application/json' }, body: JSON.stringify({ partnerId: 'abc1234567XYZ', body: 'hi' }) }), dirty);
assert.equal((await res.json()).sent, true);
const claims2 = JSON.parse(Buffer.from(/t=([^.]+\.([^.]+))/.exec(Object.fromEntries(Object.entries(pushCall.headers).map(([k, v]) => [k.toLowerCase(), v])).authorization)[2], 'base64url'));
assert.equal(claims2.sub, 'mailto:test@example.com');
console.log('✓ грязные значения и «голый» e-mail исправляются автоматически');

// 6. Непарные ключи → понятный отказ без отправки; отказ push-сервиса → диагностика
const other = webpush.generateVAPIDKeys();
const post = (e) => worker.fetch(new Request('https://worker.example/', { method: 'POST', headers: { Origin: ORIGIN, Authorization: 'Bearer ' + 'x'.repeat(40), 'Content-Type': 'application/json' }, body: JSON.stringify({ partnerId: 'abc1234567XYZ', body: 'hi' }) }), e);
pushCall = null;
j = await (await post({ ...env, VAPID_PRIVATE_KEY: other.privateKey })).json();
assert.equal(j.reason, 'bad-vapid-keys');
assert.equal(pushCall, null);
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => (String(url).startsWith('https://fcm.') ? new Response('{"reason":"BadJwtToken"}', { status: 403 }) : realFetch(url, init));
j = await (await post(env)).json();
assert.equal(j.sent, false);
assert.equal(j.status, 403);
assert.match(j.detail, /BadJwtToken/);
assert.equal(j.diag.keyPairOk, true);
globalThis.fetch = realFetch;
console.log('✓ непарные ключи и отказ push-сервиса объясняются в ответе');

console.log('✓ отказы: нет токена, чужой origin, не партнёр, плохой ввод, чужой endpoint, нет подписки');
