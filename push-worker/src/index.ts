import { buildPushPayload, type PushSubscription, type VapidKeys } from '@block65/webcrypto-web-push';

/**
 * Рядом — сервер Web Push на Cloudflare Workers (бесплатный тариф).
 *
 * Как это работает:
 *  1. Приложение отправителя делает POST сюда с Firebase ID-токеном и текстом уведомления.
 *  2. Worker читает профиль партнёра из Firestore REST API ОТ ИМЕНИ отправителя.
 *     Правила Firestore пускают туда только настоящего партнёра, поэтому отдельная
 *     проверка токена не нужна: чужому/поддельному токену Firestore ответит 401/403.
 *  3. Из профиля берётся push-подписка партнёра (поле pushSub), сообщение шифруется
 *     (RFC 8291) и отправляется в push-сервис браузера/Apple.
 */

export interface Env {
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_KEY: string;
  VAPID_SUBJECT: string; // например mailto:you@example.com
  FIREBASE_PROJECT_ID?: string;
  ALLOWED_ORIGINS?: string; // через запятую
}

const DEFAULT_ORIGINS = 'https://timurrrkkaa.github.io,http://localhost:5173,http://localhost:4173';
const DEFAULT_PROJECT = 'paire-pour-paire';
const PUSH_HOST_SUFFIXES = ['.googleapis.com', '.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'];

function json(data: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
}

function validEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string') return false;
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && PUSH_HOST_SUFFIXES.some((s) => u.hostname.endsWith(s));
  } catch {
    return false;
  }
}

// Значения из панели Cloudflare часто приходят с пробелом/переводом строки/кавычками
const clean = (v?: string) => (v ?? '').trim().replace(/^["']+|["']+$/g, '').trim();

function normalizeSubject(raw?: string): string {
  const s = clean(raw);
  if (/^(mailto:|https:\/\/)/i.test(s)) return s;
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) return 'mailto:' + s; // просто адрес почты
  return s;
}

const toB64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Проверяет, что приватный VAPID-ключ действительно парный к публичному. */
async function keyPairOk(pub: string, priv: string): Promise<boolean> {
  try {
    const raw = fromB64u(pub);
    if (raw.length !== 65 || raw[0] !== 4) return false;
    const x = toB64u(raw.slice(1, 33));
    const y = toB64u(raw.slice(33, 65));
    const alg = { name: 'ECDSA', namedCurve: 'P-256' };
    const signKey = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y, d: priv }, alg, false, ['sign']);
    const verifyKey = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y }, alg, false, ['verify']);
    const data = new TextEncoder().encode('check');
    const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signKey, data);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifyKey, sig, data);
  } catch {
    return false;
  }
}

const str = (v: unknown, max: number) => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null);

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map((s) => s.trim());
    const origin = req.headers.get('Origin') ?? '';
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return json({ error: 'method' }, 405, cors);
    if (!allowed.includes(origin)) return json({ error: 'origin' }, 403, cors);

    const auth = req.headers.get('Authorization') ?? '';
    if (!auth.startsWith('Bearer ') || auth.length < 20) return json({ error: 'auth' }, 401, cors);

    let input: Record<string, unknown>;
    try {
      input = await req.json();
    } catch {
      return json({ error: 'json' }, 400, cors);
    }
    const partnerId = typeof input.partnerId === 'string' && /^[A-Za-z0-9]{10,64}$/.test(input.partnerId) ? input.partnerId : null;
    const body = str(input.body, 200);
    const title = str(input.title, 60) ?? 'Рядом';
    const tag = str(input.tag, 30) ?? 'ryadom';
    if (!partnerId || !body) return json({ error: 'input' }, 400, cors);

    // Профиль партнёра — от имени отправителя (проверка прав делается правилами Firestore)
    const project = env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT;
    const docUrl = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/users/${partnerId}`;
    const lookup = await fetch(docUrl, { headers: { Authorization: auth } });
    if (lookup.status === 401 || lookup.status === 403) return json({ error: 'forbidden' }, 403, cors);
    if (!lookup.ok) return json({ error: 'lookup', status: lookup.status }, 502, cors);

    const doc = (await lookup.json()) as { fields?: { pushSub?: { stringValue?: string } } };
    const raw = doc.fields?.pushSub?.stringValue;
    if (!raw) return json({ sent: false, reason: 'no-subscription' }, 200, cors);

    let sub: PushSubscription;
    try {
      sub = JSON.parse(raw);
    } catch {
      return json({ sent: false, reason: 'bad-subscription' }, 200, cors);
    }
    if (!validEndpoint(sub?.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) {
      return json({ sent: false, reason: 'bad-subscription' }, 200, cors);
    }

    const subject = normalizeSubject(env.VAPID_SUBJECT);
    const publicKey = clean(env.VAPID_PUBLIC_KEY);
    const privateKey = clean(env.VAPID_PRIVATE_KEY);
    const vapid: VapidKeys = { subject, publicKey, privateKey };

    // Самая частая ошибка настройки — перепутанные/обрезанные ключи: скажем об этом прямо
    if (!(await keyPairOk(publicKey, privateKey))) {
      return json(
        { sent: false, reason: 'bad-vapid-keys', diag: { subject, publicKeyLength: publicKey.length, privateKeyLength: privateKey.length } },
        200,
        cors,
      );
    }
    const payload = await buildPushPayload(
      { data: JSON.stringify({ title, body, tag }), options: { ttl: 3600, urgency: 'high' } },
      sub,
      vapid,
    );
    const res = await fetch(sub.endpoint, payload);
    // 404/410 — подписка устарела (человек отключил уведомления / переустановил приложение)
    if (res.ok) return json({ sent: true, status: res.status }, 200, cors);
    // Диагностика при отказе (секретов не раскрывает: только тема и признак «ключи парные»)
    const detail = (await res.text()).slice(0, 200);
    const diag = {
      subject,
      keyPairOk: true,
      publicKeyLength: publicKey.length,
      privateKeyLength: privateKey.length,
    };
    return json({ sent: false, status: res.status, detail, diag }, 200, cors);
  },
};
