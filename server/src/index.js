/* Lyceum server (Cloudflare Worker): one private account, sync, files, Compass, reminders, Claude connector.
   Storage: D1 (env.DB) for data, KV (env.FILES) for note attachments.
   Secrets: env.VAPID_PRIVATE, env.SETUP_CODE, env.CRON_SECRET. Plain vars: env.VAPID_PUBLIC. */

const te = new TextEncoder();
const COOKIE = 'sch';
const YEAR = 400 * 864e2; // seconds (browsers cap cookies at 400 days)
const MAX_FILE = 25 * 1024 * 1024;

/* ---------- small helpers ---------- */
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const err = (message, status = 400, extra = {}) => json({ error: message, ...extra }, status);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b64u = {
  enc(buf) { const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  dec(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); s += '='.repeat((4 - s.length % 4) % 4); const b = atob(s); const o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; },
};
const hex = buf => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', te.encode(s)));
const randomToken = (n = 32) => b64u.enc(crypto.getRandomValues(new Uint8Array(n)));
function sameText(a, b) { // constant-time compare
  a = te.encode(String(a)); b = te.encode(String(b));
  let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a[i] || 0) ^ (b[i] || 0);
  return d === 0;
}
function cookieOf(req, name) { const m = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)')); return m ? m[1] : ''; }
const sessionCookie = (token, maxAge = YEAR) => `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

async function getConfig(env, k) { const r = await env.DB.prepare('SELECT v FROM config WHERE k=?').bind(k).first(); return r ? r.v : null; }
const setConfig = (env, k, v) => env.DB.prepare('INSERT INTO config(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, v).run();

/* ---------- passwords ---------- */
const PBKDF2_ITER = 60000;
async function hashPassword(pw, saltB64, iter = PBKDF2_ITER) {
  const salt = saltB64 ? b64u.dec(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', te.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
  return { salt: b64u.enc(salt), hash: b64u.enc(bits), iter };
}
async function checkPassword(raw, pw) {
  if (!raw) { await hashPassword(pw); return false; } // same work either way, so timing doesn't reveal usernames
  const rec = JSON.parse(raw);
  const h = await hashPassword(pw, rec.salt, rec.iter);
  return sameText(h.hash, rec.hash);
}

/* ---------- accounts ---------- */
const MAX_USERS = 60; // keeps everyone inside Cloudflare's free plan
const USERNAME = /^[a-z0-9][a-z0-9._-]{2,23}$/;
const userByName = (env, u) => env.DB.prepare('SELECT * FROM users WHERE username=?').bind(String(u || '').trim().toLowerCase()).first();
const userById = (env, id) => env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first();
async function inviteCode(env, fresh) {
  let c = fresh ? null : await getConfig(env, 'invite');
  if (!c) { c = [...crypto.getRandomValues(new Uint8Array(8))].map(x => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join(''); await setConfig(env, 'invite', c); }
  return c;
}
// Files belong to one person: new keys start with u<id>/. Keys from before accounts (no prefix) belong to the first account.
const fileKey = (uid, page, name) => `u${uid}/${page}/${Date.now().toString(36)}-${name.replace(/[^\w.\-]+/g, '_').slice(-80) || 'file'}`;
const ownsFile = (uid, key) => key.startsWith(`u${uid}/`) || (uid === 1 && !/^u\d+\//.test(key));

/* ---------- sessions ---------- */
function deviceOf(req) {
  const ua = req.headers.get('user-agent') || '';
  return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Macintosh/.test(ua) ? 'Mac' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Linux|CrOS/.test(ua) ? 'Linux' : 'Browser';
}
async function newSession(env, req, uid) {
  const token = randomToken();
  await env.DB.prepare('INSERT INTO sessions(id,created,seen,device,uid,client) VALUES(?,?,?,?,?,?)').bind(await sha256(token), Date.now(), Date.now(), deviceOf(req), uid, clientOf(req)).run();
  return token;
}
async function currentSession(env, req) {
  const token = cookieOf(req, COOKIE); if (!token || token.length < 20) return null;
  const id = await sha256(token);
  const s = await env.DB.prepare('SELECT id,seen,uid FROM sessions WHERE id=?').bind(id).first();
  if (!s) return null;
  if (Date.now() - s.seen > 10 * 60e3) await env.DB.prepare('UPDATE sessions SET seen=? WHERE id=?').bind(Date.now(), id).run();
  return { id, token, uid: s.uid, refresh: Date.now() - s.seen > 864e5 };
}

/* ---------- activity (for the owner's Admin page: counts and timestamps only, never what people wrote) ---------- */
const TZ = 'Australia/Melbourne';
const dayKey = (ms = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const bump = (env, uid, col, n = 1) => env.DB.prepare(`INSERT INTO activity(day,uid,${col}) VALUES(?,?,?) ON CONFLICT(day,uid) DO UPDATE SET ${col}=${col}+excluded.${col}`).bind(dayKey(), uid, n).run().catch(() => {});
const logEvent = (env, uid, kind, detail = '') => env.DB.prepare('INSERT INTO events(at,uid,kind,detail) VALUES(?,?,?,?)').bind(Date.now(), uid ?? null, kind, String(detail).slice(0, 300)).run().catch(() => {});
function clientOf(req) {
  const c = String(req.headers.get('x-lyceum-client') || '').replace(/[^\w .()-]/g, '').slice(0, 40);
  return c || null;
}

/* ---------- login rate limit (per network address) ---------- */
const LIMIT_TRIES = 8, LIMIT_WINDOW = 15 * 60e3;
async function tooManyTries(env, ip) {
  const r = await env.DB.prepare('SELECT n,first FROM attempts WHERE ip=?').bind(ip).first();
  return !!(r && r.n >= LIMIT_TRIES && Date.now() - r.first < LIMIT_WINDOW);
}
async function noteFailure(env, ip) {
  await env.DB.prepare(`INSERT INTO attempts(ip,n,first) VALUES(?1,1,?2) ON CONFLICT(ip) DO UPDATE SET
    n = CASE WHEN ?2 - first > ${LIMIT_WINDOW} THEN 1 ELSE n + 1 END,
    first = CASE WHEN ?2 - first > ${LIMIT_WINDOW} THEN ?2 ELSE first END`).bind(ip, Date.now()).run();
}

/* ---------- items (everything the app syncs) ---------- */
// One statement for many rows (the free plan allows 50 queries per request). Each row gets a new revision number.
const UPSERT_SQL = `INSERT INTO items(uid,id,kind,data,deleted,rev,updated)
  SELECT ?3, json_extract(value,'$.id'), json_extract(value,'$.kind'), json_extract(value,'$.data'), json_extract(value,'$.deleted'),
         (SELECT COALESCE(MAX(rev),0) FROM items) + key + 1, ?2
  FROM json_each(?1) WHERE true
  ON CONFLICT(uid,id) DO UPDATE SET kind=excluded.kind, data=excluded.data, deleted=excluded.deleted, rev=excluded.rev, updated=excluded.updated`;
async function upsertItems(env, uid, rows) {
  const clean = [];
  for (const r of rows) {
    if (!r || typeof r.id !== 'string' || !r.id || r.id.length > 100) continue;
    const kind = String(r.kind || 'item').slice(0, 40);
    clean.push({ id: r.id, kind, data: r.deleted ? '{}' : JSON.stringify(r.data ?? {}), deleted: r.deleted ? 1 : 0 });
  }
  if (!clean.length) return;
  await env.DB.prepare(UPSERT_SQL).bind(JSON.stringify(clean), Date.now(), uid).run();
}
async function itemsSince(env, uid, since, limit = 500) {
  const { results } = await env.DB.prepare('SELECT id,kind,data,deleted,rev FROM items WHERE uid=? AND rev>? ORDER BY rev LIMIT ?').bind(uid, since, limit).all();
  return results;
}
function itemsResponse(rows, since) {
  // data is already JSON text, so build the response without parsing it
  const rev = rows.length ? rows[rows.length - 1].rev : since;
  const body = '{"rev":' + rev + ',"items":[' + rows.map(r => `{"id":${JSON.stringify(r.id)},"kind":${JSON.stringify(r.kind)},"deleted":${r.deleted ? 'true' : 'false'},"rev":${r.rev},"data":${r.data || '{}'}}`).join(',') + ']}';
  return new Response(body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

/* ---------- web push (RFC 8291 encryption + VAPID), using only WebCrypto ---------- */
const cat = (...a) => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hmac(key, data) { const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, data)); }
async function encryptPush(p256dh, auth, payload) {
  const ua = b64u.dec(p256dh), authSecret = b64u.dec(auth);
  const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, kp.privateKey, 256));
  const prkKey = await hmac(authSecret, secret);
  const ikm = await hmac(prkKey, cat(te.encode('WebPush: info\0'), ua, asPub, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(te.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(te.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(te.encode(payload), new Uint8Array([2]))));
  const head = new Uint8Array(21 + asPub.length);
  head.set(salt, 0); new DataView(head.buffer).setUint32(16, 4096); head[20] = asPub.length; head.set(asPub, 21);
  return cat(head, ct);
}
const jwtCache = new Map();
async function vapidJwt(env, endpoint) {
  const aud = new URL(endpoint).origin;
  const hit = jwtCache.get(aud); if (hit && hit.exp > Date.now() + 600e3) return hit.jwt;
  const pub = b64u.dec(env.VAPID_PUBLIC);
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: b64u.enc(pub.slice(1, 33)), y: b64u.enc(pub.slice(33, 65)), d: env.VAPID_PRIVATE, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const unsigned = b64u.enc(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))) + '.' + b64u.enc(te.encode(JSON.stringify({ aud, exp, sub: 'https://schoolify.pages.dev' })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(unsigned));
  const jwt = unsigned + '.' + b64u.enc(sig);
  jwtCache.set(aud, { jwt, exp: exp * 1000 });
  return jwt;
}
async function sendPush(env, sub, message, ttl = 86400) {
  const body = await encryptPush(sub.p256dh, sub.auth, JSON.stringify(message));
  const res = await fetch(sub.endpoint, {
    method: 'POST', body,
    headers: { TTL: String(ttl), Urgency: 'normal', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Authorization: `vapid t=${await vapidJwt(env, sub.endpoint)}, k=${env.VAPID_PUBLIC}` },
  });
  if (res.status === 404 || res.status === 410) await env.DB.prepare('DELETE FROM push_subs WHERE endpoint=?').bind(sub.endpoint).run();
  return res.ok;
}
async function sendDueReminders(env) {
  const now = Date.now();
  const { results: due } = await env.DB.prepare('SELECT key,at,title,body,url,uid FROM reminders WHERE sent IS NULL AND at<=? ORDER BY at LIMIT 20').bind(now).all();
  if (!due.length) return { sent: 0 };
  const { results: all } = await env.DB.prepare('SELECT endpoint,p256dh,auth,uid FROM push_subs WHERE uid IN (SELECT value FROM json_each(?))').bind(JSON.stringify([...new Set(due.map(r => r.uid))])).all();
  let sent = 0, budget = 40;
  const done = [];
  for (const r of due) {
    done.push(r.key);
    if (now - r.at > 6 * 3600e3) continue; // too late to be useful
    for (const s of all.filter(x => x.uid === r.uid)) { if (budget-- <= 0) break; try { if (await sendPush(env, s, { title: r.title, body: r.body, url: r.url || '/', tag: r.key.replace(/^\d+:/, '') }, 6 * 3600)) sent++; } catch {} }
  }
  await env.DB.prepare('UPDATE reminders SET sent=? WHERE key IN (SELECT value FROM json_each(?))').bind(now, JSON.stringify(done)).run();
  await env.DB.prepare('DELETE FROM reminders WHERE sent IS NOT NULL AND at<?').bind(now - 14 * 864e5).run();
  return { sent };
}

/* ---------- Compass calendar ---------- */
function calendarUrl(link) {
  let s = String(link || '').trim().replace(/^["'<\s]+|["'>\s]+$/g, '');
  if (/^webcals?:\/\//i.test(s)) s = s.replace(/^webcals?:\/\//i, 'https://');
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    if (!u.hostname.includes('.')) return null;
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[)/.test(u.hostname) || /\.(internal|local)$/.test(u.hostname)) return null;
    return u;
  } catch { return null; }
}
async function fetchCalendar(link) {
  const url = calendarUrl(link);
  if (!url) return err("That doesn't look like a calendar link.", 400, { code: 'bad_link' });
  let res;
  try { res = await fetch(url, { headers: { 'User-Agent': 'Lyceum calendar sync', Accept: 'text/calendar, text/plain, */*' }, redirect: 'follow', signal: AbortSignal.timeout(20000) }); }
  catch { return err("Couldn't reach that link. Check it and try again.", 502, { code: 'unreachable' }); }
  if (!res.ok) return err(`Compass answered with error ${res.status}. The link may have expired, so copy a fresh one.`, 502, { code: 'http' });
  const buf = await res.arrayBuffer();
  if (buf.byteLength > 8 * 1024 * 1024) return err('That calendar is too big.', 413, { code: 'too_big' });
  const text = new TextDecoder().decode(buf);
  if (!text.includes('BEGIN:VCALENDAR')) return err("The link worked, but it isn't a calendar. Make sure you copied the iCal link from Compass.", 422, { code: 'not_calendar' });
  return new Response(text, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'no-store' } });
}

/* ---------- note attachments (KV) ---------- */
const INLINE_TYPES = /^(image\/(png|jpe?g|gif|webp|heic|heif|avif)|application\/pdf|text\/plain|audio\/|video\/)/;
async function putFile(env, req, url, uid) {
  const page = (url.searchParams.get('page') || '').replace(/[^\w-]/g, '').slice(0, 40);
  if (!page) return err('Missing page');
  const name = (url.searchParams.get('name') || 'file').slice(0, 120);
  const len = Number(req.headers.get('content-length') || 0);
  if (len > MAX_FILE) return err('Files can be up to 25 MB.', 413);
  const buf = await req.arrayBuffer();
  if (buf.byteLength > MAX_FILE) return err('Files can be up to 25 MB.', 413);
  const key = fileKey(uid, page, name);
  const ct = (req.headers.get('content-type') || 'application/octet-stream').split(';')[0].slice(0, 100);
  await env.FILES.put(key, buf, { metadata: { ct, name, size: buf.byteLength } });
  return json({ path: key });
}
async function getFile(env, key, uid) {
  if (!ownsFile(uid, key)) return new Response('Not found', { status: 404 });
  const { value, metadata } = await env.FILES.getWithMetadata(key, { type: 'stream' });
  if (!value) return new Response('Not found', { status: 404 });
  const ct = metadata?.ct || 'application/octet-stream', name = metadata?.name || key.split('/').pop();
  return new Response(value, { headers: {
    'content-type': ct, 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff', 'content-security-policy': "sandbox; default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'",
    'content-disposition': `${INLINE_TYPES.test(ct) ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(name)}`,
  } });
}
async function deleteFiles(env, page, uid) {
  page = String(page || '').replace(/[^\w-]/g, ''); if (!page) return 0;
  const keys = (await env.FILES.list({ prefix: `u${uid}/${page}/`, limit: 200 })).keys;
  if (uid === 1) keys.push(...(await env.FILES.list({ prefix: page + '/', limit: 200 })).keys);
  await Promise.all(keys.map(k => env.FILES.delete(k.name)));
  return keys.length;
}


/* ---------- Google Drive: friends' note files go to their own Drive (drive.file scope: Lyceum only sees files it made).
   The owner's account (uid 1) keeps using the site's file store. The OAuth client (id + secret) is set on the Admin page
   and kept in config 'gdrive_app'; each person's refresh token is in config 'gdrive:<uid>'. Paths look like gd:<fileId>. ---------- */
const GD_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const gdUses = uid => uid !== 1;
const gdOrigin = env => env.GD_ORIGIN || 'https://mylyceum.pages.dev';
async function gdApp(env) { try { const c = JSON.parse(await getConfig(env, 'gdrive_app') || 'null'); return c?.id && c?.secret ? c : null; } catch { return null; } }
async function gdGet(env, uid) { try { return JSON.parse(await getConfig(env, 'gdrive:' + uid) || 'null'); } catch { return null; } }
const gdSet = (env, uid, v) => v ? setConfig(env, 'gdrive:' + uid, JSON.stringify(v)) : env.DB.prepare('DELETE FROM config WHERE k=?').bind('gdrive:' + uid).run();
const gdErr = (msg, code) => Object.assign(new Error(msg), { code });
async function gdAccess(env, uid) { // a fresh access token for this person's Drive
  const app = await gdApp(env), g = await gdGet(env, uid);
  if (!app) throw gdErr('Google Drive isn’t set up on Lyceum yet.', 'drive_unset');
  if (!g?.rt) throw gdErr('Connect Google Drive first.', 'drive_off');
  if (g.broken) throw gdErr('Google Drive needs to be connected again.', 'drive_reconnect');
  if (g.at && g.exp > Date.now() + 5 * 60e3) return { token: g.at, exp: g.exp, g };
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: app.id, client_secret: app.secret, refresh_token: g.rt, grant_type: 'refresh_token' }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) {
    if (d.error === 'invalid_grant') { g.broken = true; g.at = null; await gdSet(env, uid, g); throw gdErr('Google Drive needs to be connected again.', 'drive_reconnect'); }
    throw gdErr('Couldn’t reach Google Drive. Try again.', 'drive_down');
  }
  g.at = d.access_token; g.exp = Date.now() + (d.expires_in || 3600) * 1000; await gdSet(env, uid, g);
  return { token: g.at, exp: g.exp, g };
}
async function gdFolder(env, uid, token, g, fresh) { // the "Lyceum" folder in their Drive, made on first use
  if (g.folder && !fresh) return g.folder;
  const r = await fetch('https://www.googleapis.com/drive/v3/files?fields=id', { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Lyceum', mimeType: 'application/vnd.google-apps.folder', description: 'Images and files from your Lyceum notes.' }) });
  const d = await r.json().catch(() => ({}));
  if (!d.id) throw gdErr('Couldn’t make the Lyceum folder in Google Drive.', 'drive_down');
  g.folder = d.id; await gdSet(env, uid, g);
  return d.id;
}
async function gdUpload(env, uid, buf, name, ct, page) { // used when the server copies a file in (Notion images)
  const { token, g } = await gdAccess(env, uid);
  const folder = await gdFolder(env, uid, token, g);
  const meta = { name, parents: [folder], appProperties: { lyceumPage: page } };
  const fd = new FormData();
  fd.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  fd.append('file', new Blob([buf], { type: ct }));
  const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { authorization: 'Bearer ' + token }, body: fd });
  const d = await r.json().catch(() => ({}));
  if (!d.id) throw gdErr('Couldn’t save to Google Drive.', 'drive_down');
  return 'gd:' + d.id;
}
async function gdFetch(env, uid, path) { // a file's bytes, for Claude
  const id = String(path).slice(3); if (!/^[\w-]{10,200}$/.test(id)) return null;
  const { token } = await gdAccess(env, uid);
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers: { authorization: 'Bearer ' + token } });
  return r.ok ? r : null;
}
function gdPage(title, text, ok) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Lyceum</title><meta name="color-scheme" content="light dark">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;background:#f2f1f6;color:#1c1b22}@media(prefers-color-scheme:dark){body{background:#0e0e12;color:#ececf1}.c{background:#1a1a20!important}}.c{max-width:380px;margin:24px;padding:32px 28px;border-radius:20px;background:#fff;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.08)}.i{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;margin:0 auto 14px;background:${ok ? '#e5f4ea' : '#fbe9e7'};color:${ok ? '#2e7d4f' : '#b3261e'};font-size:24px}h1{font-size:20px;margin:0 0 8px}p{margin:0 0 18px;opacity:.75}a{display:inline-block;padding:10px 18px;border-radius:12px;background:#6b5bd6;color:#fff;text-decoration:none;font-weight:600}</style></head>
<body><div class="c"><div class="i">${ok ? '✓' : '!'}</div><h1>${title}</h1><p>${text}</p><a href="/#prefs">Back to Lyceum</a></div>
<script>try{new BroadcastChannel('lyceum-gdrive').postMessage(${ok ? '"connected"' : '"failed"'})}catch(e){}${ok ? 'setTimeout(function(){try{window.close()}catch(e){}},1200)' : ''}</script></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
async function gdrivePublic(req, env, url, sub) { // the sign-in steps run in a normal browser tab (in the desktop app, the system browser), so they use a one-time ticket instead of the session cookie
  const app = await gdApp(env);
  if (sub === 'start') {
    const t = String(url.searchParams.get('t') || '');
    let tk = null; try { tk = JSON.parse(await getConfig(env, 'gdt:' + t) || 'null'); } catch {}
    if (!app || !tk || tk.exp < Date.now()) return gdPage('That link has expired', 'Go back to Lyceum and press Connect Google Drive again.', false);
    const q = new URLSearchParams({ client_id: app.id, redirect_uri: gdOrigin(env) + '/api/gdrive/callback', response_type: 'code', scope: GD_SCOPE, access_type: 'offline', prompt: 'consent', state: t });
    return new Response(null, { status: 302, headers: { location: 'https://accounts.google.com/o/oauth2/v2/auth?' + q, 'cache-control': 'no-store' } });
  }
  if (sub === 'callback') {
    const t = String(url.searchParams.get('state') || '');
    let tk = null; try { tk = JSON.parse(await getConfig(env, 'gdt:' + t) || 'null'); } catch {}
    if (t) await env.DB.prepare('DELETE FROM config WHERE k=?').bind('gdt:' + t).run();
    await env.DB.prepare("DELETE FROM config WHERE k LIKE 'gdt:%' AND json_extract(v,'$.exp')<?").bind(Date.now()).run().catch(() => {});
    if (!app || !tk || tk.exp < Date.now()) return gdPage('That link has expired', 'Go back to Lyceum and press Connect Google Drive again.', false);
    const e = url.searchParams.get('error');
    if (e || !url.searchParams.get('code')) return gdPage('Google Drive wasn’t connected', e === 'access_denied' ? 'You cancelled on Google’s page. Go back to Lyceum and try again whenever you’re ready.' : 'Google didn’t finish signing in. Go back to Lyceum and try again.', false);
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: url.searchParams.get('code'), client_id: app.id, client_secret: app.secret, redirect_uri: gdOrigin(env) + '/api/gdrive/callback', grant_type: 'authorization_code' }) });
    const d = await r.json().catch(() => ({}));
    if (!d.access_token) return gdPage('Google Drive wasn’t connected', 'Google said no. Go back to Lyceum and try again.', false);
    if (!String(d.scope || '').includes(GD_SCOPE)) return gdPage('One more tick needed', 'On Google’s page, tick the box that lets Lyceum see and save the files it makes. Go back to Lyceum and connect again.', false);
    const old = await gdGet(env, tk.uid);
    if (!d.refresh_token && !old?.rt) return gdPage('Google Drive wasn’t connected', 'Google didn’t give Lyceum lasting access. Go back to Lyceum and try again.', false);
    const g = { rt: d.refresh_token || old.rt, at: d.access_token, exp: Date.now() + (d.expires_in || 3600) * 1000, email: '', folder: old?.folder || null, since: Date.now() };
    try { const a = await (await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)', { headers: { authorization: 'Bearer ' + d.access_token } })).json(); g.email = a?.user?.emailAddress || ''; } catch {}
    if (g.folder) { const f = await fetch(`https://www.googleapis.com/drive/v3/files/${g.folder}?fields=id,trashed`, { headers: { authorization: 'Bearer ' + d.access_token } }).then(x => x.ok ? x.json() : null).catch(() => null); if (!f || f.trashed) g.folder = null; }
    await gdSet(env, tk.uid, g);
    try { await gdFolder(env, tk.uid, d.access_token, g); } catch {}
    await logEvent(env, tk.uid, 'gdrive', 'connected');
    return gdPage('Google Drive is connected', 'Images and files you add to your notes now go to a Lyceum folder in your Google Drive. You can close this tab and go back to Lyceum.', true);
  }
  return err('Not found', 404);
}
async function gdrive(req, env, url, sub, uid) {
  const m = req.method;
  if (sub === 'status' && m === 'GET') {
    const app = await gdApp(env), g = await gdGet(env, uid);
    return json({ ready: !!app, needed: !!app && gdUses(uid), connected: !!g?.rt && !g.broken, broken: !!g?.broken, email: g?.email || '' });
  }
  if (sub === 'ticket' && m === 'POST') {
    if (!(await gdApp(env))) return err('Google Drive isn’t set up on Lyceum yet. Ask Swifty.', 409, { code: 'drive_unset' });
    const t = randomToken(18);
    await setConfig(env, 'gdt:' + t, JSON.stringify({ uid, exp: Date.now() + 15 * 60e3 }));
    return json({ url: gdOrigin(env) + '/api/gdrive/start?t=' + t });
  }
  if (sub === 'token' && m === 'POST') {
    try {
      const a = await gdAccess(env, uid);
      const folder = await gdFolder(env, uid, a.token, a.g, url.searchParams.get('fresh') === '1');
      return json({ token: a.token, exp: a.exp, folder });
    } catch (e) { return err(e.message, 409, { code: e.code || 'drive_down' }); }
  }
  if (sub === 'disconnect' && m === 'POST') {
    const g = await gdGet(env, uid);
    if (g?.rt) await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: g.rt }) }).catch(() => {});
    await gdSet(env, uid, null); await logEvent(env, uid, 'gdrive', 'disconnected');
    return json({ connected: false });
  }
  return err('Not found', 404);
}

/* ---------- Notion (two-way sync runs in the app; the server only holds the key and forwards calls) ---------- */
const NOTION_VERSION = '2026-03-11';
const NOTION_PATH = /^(search|users\/me|pages|pages\/[0-9a-f-]{32,36}|blocks\/[0-9a-f-]{32,36}(\/children)?)(\?[\w=&%.-]*)?$/;
async function notionCall(env, uid, method, path, body) {
  const token = (await env.DB.prepare('SELECT notion_token FROM users WHERE id=?').bind(uid).first())?.notion_token;
  if (!token) return { status: 409, data: { error: 'Notion isn’t connected.', code: 'notion_off' } };
  const r = await fetch((env.NOTION_BASE || 'https://api.notion.com/v1/') + path, {
    method, headers: { authorization: 'Bearer ' + token, 'notion-version': NOTION_VERSION, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  return { status: r.status, data, retry: r.headers.get('retry-after') };
}
const NOTION_FILE_HOSTS = /(^|\.)(amazonaws\.com|notion\.so|notion\.site|notion-static\.com|notionusercontent\.com)$/;
async function notion(req, env, url, sub, uid) {
  const setTok = t => env.DB.prepare('UPDATE users SET notion_token=? WHERE id=?').bind(t, uid).run();
  const m = req.method;
  if (sub === 'status' && m === 'GET') {
    if (!(await userById(env, uid))?.notion_token) return json({ connected: false });
    const r = await notionCall(env, uid, 'GET', 'users/me');
    if (r.status === 401) return json({ connected: false, broken: true });
    return json({ connected: true, name: r.data?.bot?.workspace_name || r.data?.name || 'Notion' });
  }
  if (sub === 'token' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    const token = String(b.token || '').trim();
    if (!/^(secret_|ntn_)[\w-]{20,200}$/.test(token)) return err('That doesn’t look like a Notion key. It starts with ntn_ or secret_.');
    const old = (await userById(env, uid))?.notion_token || null;
    await setTok(token);
    const r = await notionCall(env, uid, 'GET', 'users/me');
    if (r.status !== 200) {
      await setTok(old);
      return err(r.status === 401 ? 'Notion didn’t accept that key. Copy it again from Notion.' : 'Couldn’t reach Notion. Try again.', 400);
    }
    return json({ connected: true, name: r.data?.bot?.workspace_name || r.data?.name || 'Notion' });
  }
  if (sub === 'token' && m === 'DELETE') { await setTok(null); return json({ connected: false }); }
  if (sub === 'call' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    const method = String(b.method || 'GET').toUpperCase(), path = String(b.path || '');
    if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(method) || !NOTION_PATH.test(path)) return err('Not allowed', 400);
    const r = await notionCall(env, uid, method, path, b.body);
    return json(r.status >= 400 ? { error: r.data?.message || r.data?.error || `Notion said no (${r.status}).`, code: r.data?.code || 'notion' } : r.data, r.status === 401 ? 409 : r.status, r.retry ? { 'retry-after': r.retry } : {});
  }
  if (sub === 'file' && m === 'POST') { // copy an image from Notion into Lyceum's file store (Notion's own links expire after an hour)
    const b = await req.json().catch(() => ({}));
    let u; try { u = new URL(String(b.url || '')); } catch { return err('Bad link'); }
    if (u.protocol !== 'https:' || !NOTION_FILE_HOSTS.test(u.hostname)) return err('Not allowed', 400);
    const page = String(b.page || '').replace(/[^\w-]/g, '').slice(0, 40); if (!page) return err('Missing page');
    const r = await fetch(u.toString()); if (!r.ok) return err('Couldn’t copy that file from Notion.', 502);
    const buf = await r.arrayBuffer(); if (buf.byteLength > MAX_FILE) return err('Files can be up to 25 MB.', 413);
    const name = String(b.name || u.pathname.split('/').pop() || 'image').slice(0, 120);
    const ct = (r.headers.get('content-type') || 'application/octet-stream').split(';')[0].slice(0, 100);
    if (gdUses(uid) && await gdApp(env)) { try { return json({ path: await gdUpload(env, uid, buf, name, ct, page) }); } catch (e) { return err(e.message, 409, { code: e.code || 'drive_down' }); } }
    const key = fileKey(uid, page, name);
    await env.FILES.put(key, buf, { metadata: { ct, name, size: buf.byteLength } });
    return json({ path: key });
  }
  return err('Not found', 404);
}

/* ---------- Claude connector (remote MCP server, Streamable HTTP with JSON responses) ---------- */
const SUPPORTED = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
class Store {
  constructor(env, uid) { this.env = env; this.uid = uid; }
  async all(kind) { const { results } = await this.env.DB.prepare('SELECT data FROM items WHERE uid=? AND kind=? AND deleted=0 LIMIT 5000').bind(this.uid, kind).all(); return results.map(r => JSON.parse(r.data)).filter(x => kind !== 'task' || (x.source !== 'compass' && !String(x.id || '').startsWith('cx'))); }
  async one(id) { const r = await this.env.DB.prepare('SELECT data FROM items WHERE uid=? AND id=? AND deleted=0').bind(this.uid, id).first(); return r ? JSON.parse(r.data) : null; }
  async put(kind, obj) { await upsertItems(this.env, this.uid, [{ id: obj.id, kind, data: obj, deleted: false }]); }
  async settings() { return (await this.one('settings')) ?? {}; }
  async image(key) { // a note image as base64 for Claude; formats Claude reads, up to 4 MB
    let value, ct;
    if (String(key).startsWith('gd:')) { // in their Google Drive
      const r = await gdFetch(this.env, this.uid, key).catch(() => null); if (!r) return null;
      ct = (r.headers.get('content-type') || '').split(';')[0];
      if (Number(r.headers.get('content-length') || 0) > 4 * 1024 * 1024) return null;
      value = await r.arrayBuffer();
    } else {
      if (!ownsFile(this.uid, key)) return null;
      const got = await this.env.FILES.getWithMetadata(key, { type: 'arrayBuffer' });
      value = got.value; ct = got.metadata?.ct || '';
    }
    if (!value || !/^image\/(png|jpeg|gif|webp)$/.test(ct) || value.byteLength > 4 * 1024 * 1024) return null;
    const u = new Uint8Array(value);
    if (typeof u.toBase64 === 'function') return { data: u.toBase64(), mimeType: ct, bytes: u.length }; // native, fast
    let bin = ''; for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return { data: btoa(bin), mimeType: ct, bytes: u.length };
  }
}
async function toolContent(st, r) { // a tool answers with text, or { text, images: [{ path, name, page }] }
  if (typeof r === 'string') return [{ type: 'text', text: r }];
  const content = [{ type: 'text', text: r.text }]; let budget = 6 * 1024 * 1024, shown = 0, skipped = 0;
  for (const im of r.images) {
    if (shown >= 8 || budget <= 0) { skipped++; continue; }
    const got = await st.image(im.path).catch(() => null);
    if (!got || got.bytes > budget) { skipped++; continue; }
    budget -= got.bytes; shown++;
    content.push({ type: 'text', text: `Image ${shown}: "${im.name}" from the page "${im.page}" (shown in the note as [File: ${im.name}])` }, { type: 'image', data: got.data, mimeType: got.mimeType });
  }
  if (skipped) content.push({ type: 'text', text: `${skipped} more image${skipped === 1 ? '' : 's'} not shown (too many, too large, or a format Claude can't read).` });
  return content;
}
const rpc = (id, result) => ({ jsonrpc: '2.0', id, result });
const rpcErr = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
async function mcpHandle(msg, st) {
  const { id, method, params } = msg || {};
  if (id === undefined || id === null) return null; // notification
  switch (method) {
    case 'initialize': {
      const v = SUPPORTED.includes(params?.protocolVersion) ? params.protocolVersion : SUPPORTED[1];
      return rpc(id, {
        protocolVersion: v, capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'schoolify', title: 'Lyceum', version: '2.0.0' },
        instructions: "Lyceum is a student's school organiser. Read their notes to write flashcards and quizzes (create_flashcards, create_quiz), which appear under Revise in the app. Use the subject names from list_subjects. Dates are YYYY-MM-DD in the student's time zone; list_tasks and list_exams include today's date.",
      });
    }
    case 'ping': return rpc(id, {});
    case 'tools/list': return rpc(id, { tools: TOOLS });
    case 'resources/list': return rpc(id, { resources: [] });
    case 'prompts/list': return rpc(id, { prompts: [] });
    case 'tools/call': {
      try { return rpc(id, { content: await toolContent(st, await callTool(st, params?.name, params?.arguments || {})) }); }
      catch (e) { return rpc(id, { content: [{ type: 'text', text: String(e?.message || e) }], isError: true }); }
    }
  }
  return rpcErr(id, -32601, `Method not found: ${method}`);
}
const MCP_CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, mcp-session-id, mcp-protocol-version, accept', 'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS', 'access-control-expose-headers': 'mcp-session-id' };
async function mcp(req, env, token) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: MCP_CORS });
  const owner = token && token.length > 20 ? await env.DB.prepare('SELECT id,mcp_token FROM users WHERE mcp_token=?').bind(token).first() : null;
  if (!owner || !sameText(token, owner.mcp_token)) return new Response(JSON.stringify({ error: 'This Lyceum link has been replaced. Copy the new one from Settings > Claude.' }), { status: 404, headers: { ...MCP_CORS, 'content-type': 'application/json' } });
  if (req.method === 'GET') return new Response('This connector answers POST requests.', { status: 405, headers: { ...MCP_CORS, allow: 'POST' } });
  if (req.method === 'DELETE') return new Response(null, { status: 204, headers: MCP_CORS });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: MCP_CORS });
  let body; try { body = await req.json(); } catch { return new Response(JSON.stringify(rpcErr(null, -32700, 'Parse error')), { status: 400, headers: { ...MCP_CORS, 'content-type': 'application/json' } }); }
  const st = new Store(env, owner.id), headers = { ...MCP_CORS, 'content-type': 'application/json' };
  const calls = (Array.isArray(body) ? body : [body]).filter(x => x?.method === 'tools/call').length;
  if (calls) await bump(env, owner.id, 'claude', calls);
  if (Array.isArray(body)) {
    const out = []; for (const m of body) { const r = await mcpHandle(m, st); if (r) out.push(r); }
    return out.length ? new Response(JSON.stringify(out), { headers }) : new Response(null, { status: 202, headers: MCP_CORS });
  }
  const out = await mcpHandle(body, st);
  return out ? new Response(JSON.stringify(out), { headers }) : new Response(null, { status: 202, headers: MCP_CORS });
}

/* ---------- Admin (the owner's dashboard). Every call checks that the signed-in account is an admin.
   It shows accounts, devices, counts and activity, never the contents of anyone's notes, tasks or links. ---------- */
async function admin(req, env, url, sub, s) {
  const me = await userById(env, s.uid);
  if (!me?.admin) return err('Not allowed', 403);
  const m = req.method;
  if (sub === '' && m === 'GET') {
    const since = dayKey(Date.now() - 59 * 864e5), DB = env.DB;
    const [users, sess, kinds, sets, act, ev, push, rem, cxr, tot, gdr] = await DB.batch([
      DB.prepare('SELECT id,username,name,created,admin,notion_token IS NOT NULL AS notion,mcp_token IS NOT NULL AS claude FROM users ORDER BY id'),
      DB.prepare('SELECT uid,device,client,created,seen FROM sessions ORDER BY seen DESC LIMIT 400'),
      DB.prepare('SELECT uid,kind,COUNT(*) n,SUM(length(data)) bytes,MAX(updated) last FROM items WHERE deleted=0 GROUP BY uid,kind'),
      DB.prepare("SELECT uid,COALESCE(json_extract(data,'$.ical'),'')<>'' ical,json_extract(data,'$.theme') theme,json_extract(data,'$.look.nav') nav,json_extract(data,'$.onboarded') onboarded,json_extract(data,'$.tz') tz FROM items WHERE id='settings' AND deleted=0"),
      DB.prepare('SELECT day,uid,opens,edits,claude FROM activity WHERE day>=? ORDER BY day').bind(since),
      DB.prepare('SELECT at,uid,kind,detail FROM events ORDER BY at DESC LIMIT 200'),
      DB.prepare('SELECT uid,COUNT(*) n FROM push_subs GROUP BY uid'),
      DB.prepare('SELECT uid,COUNT(*) n FROM reminders WHERE sent IS NULL GROUP BY uid'),
      DB.prepare("SELECT uid,COALESCE(json_array_length(data,'$.tasks'),0)>0 synced,json_extract(data,'$.at') at FROM items WHERE kind='compass' AND deleted=0"),
      DB.prepare('SELECT (SELECT COUNT(*) FROM items) items,(SELECT COUNT(*) FROM sessions) sessions,(SELECT COUNT(*) FROM push_subs) push,(SELECT COUNT(*) FROM reminders WHERE sent IS NULL) reminders,(SELECT COUNT(*) FROM reminders WHERE sent IS NOT NULL) sent'),
      DB.prepare("SELECT CAST(substr(k,8) AS INTEGER) uid, json_extract(v,'$.broken') broken FROM config WHERE k LIKE 'gdrive:%'"),
    ]);
    const by = (rows, key = 'uid') => rows.results.reduce((o, r) => ((o[r[key]] ||= []).push(r), o), {});
    const gB = by(gdr), sB = by(sess), kB = by(kinds), setB = by(sets), pB = by(push), rB = by(rem), cB = by(cxr), aB = by(act);
    const now = Date.now(), d7 = dayKey(now - 6 * 864e5), d30 = dayKey(now - 29 * 864e5);
    const list = users.results.map(u => {
      const dev = sB[u.id] || [], k = kB[u.id] || [], st = setB[u.id]?.[0] || {}, a = aB[u.id] || [];
      const sum = (rows, col, from) => rows.filter(r => r.day >= from).reduce((t, r) => t + (r[col] || 0), 0);
      return {
        id: u.id, username: u.username, name: u.name || '', created: u.created, admin: !!u.admin,
        lastSeen: dev[0]?.seen || 0, devices: dev.slice(0, 12).map(d => ({ device: d.device, client: d.client, created: d.created, seen: d.seen })), deviceCount: dev.length,
        items: Object.fromEntries(k.map(r => [r.kind, r.n])), bytes: k.reduce((t, r) => t + (r.bytes || 0), 0), lastEdit: Math.max(0, ...k.map(r => r.last || 0)),
        links: { compassCal: !!st.ical, compassSync: !!cB[u.id]?.[0]?.synced, notion: !!u.notion, claude: !!u.claude, push: pB[u.id]?.[0]?.n || 0, drive: gB[u.id] ? (gB[u.id][0].broken ? 'broken' : 'on') : '' },
        reminders: rB[u.id]?.[0]?.n || 0, theme: st.theme || 'system', nav: st.nav || 'side', onboarded: !!st.onboarded, tz: st.tz || '',
        week: { opens: sum(a, 'opens', d7), edits: sum(a, 'edits', d7), claude: sum(a, 'claude', d7), days: a.filter(r => r.day >= d7).length },
        month: { opens: sum(a, 'opens', d30), edits: sum(a, 'edits', d30), claude: sum(a, 'claude', d30), days: a.filter(r => r.day >= d30).length },
      };
    });
    const names = Object.fromEntries(users.results.map(u => [u.id, u.username]));
    return json({
      today: dayKey(), tz: TZ, max: MAX_USERS, invite: await inviteCode(env),
      totals: { ...tot.results[0], users: users.results.length, dbBytes: tot.meta?.size_after || 0 },
      users: list,
      activity: act.results,
      events: ev.results.map(e => ({ ...e, username: e.uid ? names[e.uid] || `#${e.uid}` : '' })),
    });
  }
  if (sub === 'gdrive' && m === 'GET') { const app = await gdApp(env); return json({ id: app?.id || '', set: !!app, redirect: gdOrigin(env) + '/api/gdrive/callback', origin: gdOrigin(env) }); }
  if (sub === 'gdrive' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    if (b.clear) { await env.DB.prepare("DELETE FROM config WHERE k='gdrive_app'").run(); await logEvent(env, me.id, 'admin', 'removed the Google Drive setup'); return json({ set: false }); }
    const id = String(b.id || '').trim(), secret = String(b.secret || '').trim();
    if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) return err('The Client ID ends in .apps.googleusercontent.com. Copy it again from Google Cloud.');
    if (!/^[\w-]{15,100}$/.test(secret)) return err('That doesn’t look like a client secret (it usually starts with GOCSPX-).');
    // check the pair with Google: a made-up refresh token gets "invalid_grant" when the id and secret are right, "invalid_client" when they're not
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: 'lyceum-check', grant_type: 'refresh_token' }) });
    const d = await r.json().catch(() => ({}));
    if (d.error === 'invalid_client' || d.error === 'unauthorized_client') return err('Google didn’t accept that Client ID and secret. Copy both again from the same OAuth client.');
    await setConfig(env, 'gdrive_app', JSON.stringify({ id, secret, at: Date.now() }));
    await logEvent(env, me.id, 'admin', 'set up Google Drive');
    return json({ set: true, id });
  }
  if (sub === 'files' && m === 'GET') { // attachments in KV, added up per account (a few list calls, so it's loaded on its own)
    const per = {}; let cursor, n = 0, pages = 0;
    do {
      const r = await env.FILES.list({ cursor, limit: 1000 }); pages++;
      for (const k of r.keys) { const mm = k.name.match(/^u(\d+)\//); const id = mm ? +mm[1] : 1; const o = (per[id] ||= { files: 0, bytes: 0 }); o.files++; o.bytes += k.metadata?.size || 0; n++; }
      cursor = r.list_complete ? null : r.cursor;
    } while (cursor && pages < 5);
    return json({ per, files: n, partial: !!cursor });
  }
  if (sub === 'user' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    const u = await userById(env, Number(b.id));
    if (!u) return err('No such account', 404);
    if (b.action === 'signout') {
      const r = await env.DB.prepare('DELETE FROM sessions WHERE uid=? AND id<>?').bind(u.id, s.id).run();
      await logEvent(env, me.id, 'admin', `signed out ${u.username}`);
      return json({ ok: true, removed: r.meta?.changes || 0 });
    }
    if (b.action === 'reset') {
      if (u.id === me.id) return err('Change your own password in Settings.');
      const temp = [...crypto.getRandomValues(new Uint8Array(10))].map(x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
      await env.DB.batch([
        env.DB.prepare('UPDATE users SET pw=? WHERE id=?').bind(JSON.stringify(await hashPassword(temp)), u.id),
        env.DB.prepare('DELETE FROM sessions WHERE uid=?').bind(u.id),
      ]);
      await logEvent(env, me.id, 'admin', `reset password for ${u.username}`);
      return json({ ok: true, password: temp });
    }
    if (b.action === 'delete') {
      if (u.id === me.id || u.admin) return err('Admin accounts can’t be deleted here.');
      if (String(b.confirm || '') !== u.username) return err('Type the username to confirm.');
      await env.DB.batch(['items', 'sessions', 'reminders', 'push_subs', 'activity'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE uid=?`).bind(u.id))
        .concat(env.DB.prepare('DELETE FROM users WHERE id=?').bind(u.id), env.DB.prepare('DELETE FROM config WHERE k=?').bind('gdrive:' + u.id)));
      let gone = 0, cursor;
      do { const r = await env.FILES.list({ prefix: `u${u.id}/`, cursor, limit: 200 }); await Promise.all(r.keys.map(k => env.FILES.delete(k.name))); gone += r.keys.length; cursor = r.list_complete ? null : r.cursor; } while (cursor && gone < 600);
      await logEvent(env, me.id, 'admin', `deleted account ${u.username}`);
      return json({ ok: true, files: gone });
    }
    return err('Unknown action');
  }
  return err('Not found', 404);
}

/* ---------- router ---------- */
// Compass terms: only the owner's account may store data from signing in to Compass; friends keep the calendar link only.
const CX_OWNER_ONLY = ['tasks', 'events', 'att', 'attendance', 'teachers', 'classes', 'groups', 'shape', 'cats', 'school', 'name', 'lastErr', 'noPhotos'];
/* ---------- Siri and Apple Shortcuts: the personal link (same secret as the Claude link) reads the morning brief or adds a task.
   No cookies are involved, so the usual x-schoolify header check doesn't apply here. ---------- */
const text = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
async function siri(req, env, url, rest) {
  const [token, what = ''] = rest.split('/');
  const owner = token && token.length > 20 ? await env.DB.prepare('SELECT id,mcp_token FROM users WHERE mcp_token=?').bind(token).first() : null;
  if (!owner || !sameText(token, owner.mcp_token)) return text('This Lyceum link has been replaced. Make a new shortcut from Settings in Lyceum.', 404);
  const st = new Store(env, owner.id);
  if (what === 'task') {
    let b = {}; if (req.method === 'POST') { const raw = await req.text().catch(() => ''); try { b = JSON.parse(raw); } catch { b = { title: raw }; } }
    const title = String(b.title || b.text || url.searchParams.get('title') || '').trim().slice(0, 200);
    if (!title) return text('Say what the task is, then try again.', 400);
    const due = /^\d{4}-\d{2}-\d{2}$/.test(String(b.due || '')) ? b.due : dayKey(Date.now() + 864e5);
    const subs = await st.all('subject'), want = String(b.subject || url.searchParams.get('subject') || '').toLowerCase(), low = ' ' + title.toLowerCase() + ' ';
    const words = x => [x.name, ...String(x.aliases || '').split(',')].map(w => w.trim().toLowerCase()).filter(w => w.length > 2);
    const sb = subs.find(x => want && words(x).some(w => w === want || w.startsWith(want))) || subs.find(x => words(x).some(w => low.includes(' ' + w.split(' ')[0] + ' ') || low.includes(' ' + w + ' ')));
    await st.put('task', { id: 't' + crypto.randomUUID().replace(/-/g, '').slice(0, 14), title, sub: sb?.id || '', type: 'Homework', due, plan: null, notes: '', done: false, created: Date.now(), updated: Date.now(), source: 'siri' });
    await bump(env, owner.id, 'edits');
    return text(`Added ${title}${sb ? ` for ${sb.name}` : ''}, due ${due === dayKey(Date.now() + 864e5) ? 'tomorrow' : due}.`);
  }
  const b = await st.one('brief'), when = url.searchParams.get('day') === 'tomorrow' ? dayKey(Date.now() + 864e5) : dayKey();
  const line = b?.days?.[when];
  if (line) return text(line);
  return text(b?.holiday ? b.holiday : 'Open Lyceum once on your phone or laptop, then ask again. Your brief gets ready whenever Lyceum syncs.');
}

/* ---------- Timetable compare: friends who switched sharing on see each other's school week. You only see others if you share yours. ---------- */
async function friendTimetables(env, uid) {
  const mine = await env.DB.prepare("SELECT data FROM items WHERE uid=? AND id='ttshare' AND deleted=0").bind(uid).first();
  let on = false; try { on = !!JSON.parse(mine?.data || '{}').on; } catch {}
  if (!on) return json({ sharing: false, friends: [] });
  const { results } = await env.DB.prepare("SELECT u.id, u.username, u.name, i.data FROM items i JOIN users u ON u.id=i.uid WHERE i.id='ttshare' AND i.deleted=0 AND i.uid<>? AND json_extract(i.data,'$.on')=1 LIMIT 80").bind(uid).all();
  return json({ sharing: true, friends: results.map(r => { let d = {}; try { d = JSON.parse(r.data); } catch {} return { id: r.id, username: r.username, name: d.name || r.name || r.username, week: Array.isArray(d.week) ? d.week.slice(0, 80) : [], at: d.at || 0 }; }) });
}

async function api(req, env, url) {
  const path = url.pathname.replace(/^\/api\/?/, '');
  const m = req.method;
  if (path.startsWith('siri/')) { if (m === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type' } }); return siri(req, env, url, path.slice(5)); }
  if (m !== 'GET' && m !== 'HEAD' && req.headers.get('x-schoolify') !== '1') return err('Bad request', 400);
  const ip = req.headers.get('cf-connecting-ip') || 'local';

  if (path === 'me' && m === 'GET') {
    const any = await env.DB.prepare('SELECT 1 FROM users LIMIT 1').first();
    const s = any ? await currentSession(env, req) : null;
    const u = s ? await userById(env, s.uid) : null;
    if (u) {
      const client = clientOf(req);
      await env.DB.batch([
        env.DB.prepare('UPDATE sessions SET seen=?, client=COALESCE(?,client) WHERE id=?').bind(Date.now(), client, s.id),
        env.DB.prepare('INSERT INTO activity(day,uid,opens) VALUES(?,?,1) ON CONFLICT(day,uid) DO UPDATE SET opens=opens+1').bind(dayKey(), u.id),
      ]).catch(() => {});
    }
    return json({ setup: !!any, signedIn: !!u, ...(u ? { uid: u.id, username: u.username, name: u.name || '', admin: !!u.admin, compassSync: !!u.admin } : {}) }, 200, s?.refresh ? { 'set-cookie': sessionCookie(s.token) } : {});
  }
  if ((path === 'setup' || path === 'signup') && m === 'POST') {
    if (await tooManyTries(env, ip)) return err('Too many tries. Wait 15 minutes and try again.', 429);
    const b = await req.json().catch(() => ({}));
    const first = !(await env.DB.prepare('SELECT 1 FROM users LIMIT 1').first());
    const code = String(b.code || '').trim().toUpperCase();
    const ok = first ? (env.SETUP_CODE && sameText(code, String(env.SETUP_CODE).toUpperCase())) : sameText(code, await inviteCode(env));
    if (!ok) { await noteFailure(env, ip); return err(first ? 'That setup code isn’t right.' : 'That invite code isn’t right. Ask the friend who shared Lyceum for the latest one.', 403, { code: 'bad_invite' }); }
    const username = String(b.username || '').trim().toLowerCase();
    if (!USERNAME.test(username)) return err('Usernames are 3 to 24 letters or numbers (dots, dashes and underscores are fine).', 400);
    const pw = String(b.password || '');
    if (pw.length < 8 || pw.length > 200) return err('Use at least 8 characters.', 400);
    if (await userByName(env, username)) return err('That username is taken. Try another.', 409, { code: 'taken' });
    if ((await env.DB.prepare('SELECT COUNT(*) n FROM users').first()).n >= MAX_USERS) return err('Lyceum is full right now. Ask whoever shared it with you.', 403);
    const name = String(b.name || '').trim().slice(0, 60);
    const r = await env.DB.prepare('INSERT INTO users(username,name,pw,created,admin) VALUES(?,?,?,?,?) RETURNING id').bind(username, name, JSON.stringify(await hashPassword(pw)), Date.now(), first ? 1 : 0).first();
    if (name) await upsertItems(env, r.id, [{ id: 'settings', kind: 'settings', data: { name } }]);
    await logEvent(env, r.id, first ? 'setup' : 'signup', username);
    await noteFailure(env, ip); // counts towards the same limit, so one network can't make lots of accounts
    return json({ ok: true, uid: r.id }, 200, { 'set-cookie': sessionCookie(await newSession(env, req, r.id)) });
  }
  if (path === 'login' && m === 'POST') {
    if (await tooManyTries(env, ip)) return err('Too many tries. Wait 15 minutes and try again.', 429);
    const b = await req.json().catch(() => ({}));
    const u = await userByName(env, b.username);
    if (!(await checkPassword(u?.pw, String(b.password || '')))) { await noteFailure(env, ip); await logEvent(env, u?.id, 'login_failed', u ? '' : 'unknown username'); return err('That username or password isn’t right.', 401, { code: 'bad_password' }); }
    await env.DB.prepare('DELETE FROM attempts WHERE ip=?').bind(ip).run();
    await logEvent(env, u.id, 'login', deviceOf(req));
    return json({ ok: true, uid: u.id }, 200, { 'set-cookie': sessionCookie(await newSession(env, req, u.id)) });
  }
  if ((path === 'gdrive/start' || path === 'gdrive/callback') && m === 'GET') return gdrivePublic(req, env, url, path.slice(7));
  if (path === 'cron' && m === 'POST') { // manual trigger for testing; the real one runs on a schedule
    if (!env.CRON_SECRET || !sameText(req.headers.get('x-cron') || '', env.CRON_SECRET)) return err('Not allowed', 403);
    return json(await sendDueReminders(env));
  }

  // Everything below needs a signed-in device.
  const s = await currentSession(env, req);
  if (!s) return err('Sign in first.', 401, { code: 'signed_out' });
  const uid = s.uid;

  if (path === 'logout' && m === 'POST') { await logEvent(env, uid, 'logout'); await env.DB.prepare('DELETE FROM sessions WHERE id=?').bind(s.id).run(); return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0) }); }
  if (path === 'password' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    if (!(await checkPassword((await userById(env, uid))?.pw, String(b.current || '')))) return err('Your current password isn’t right.', 403);
    const pw = String(b.password || ''); if (pw.length < 8 || pw.length > 200) return err('Use at least 8 characters.');
    await env.DB.prepare('UPDATE users SET pw=? WHERE id=?').bind(JSON.stringify(await hashPassword(pw)), uid).run();
    await env.DB.prepare('DELETE FROM sessions WHERE uid=? AND id<>?').bind(uid, s.id).run();
    await logEvent(env, uid, 'password');
    return json({ ok: true });
  }
  if (path === 'invite' && m === 'GET') { // only the first account can see and change the invite code
    if (!(await userById(env, uid))?.admin) return err('Not allowed', 403);
    const n = (await env.DB.prepare('SELECT COUNT(*) n FROM users').first()).n;
    if (url.searchParams.get('new') === '1') await logEvent(env, uid, 'invite_new');
    return json({ code: await inviteCode(env, url.searchParams.get('new') === '1'), users: n, max: MAX_USERS });
  }
  if (path === 'items' && m === 'GET') {
    const since = Math.max(0, Number(url.searchParams.get('since')) || 0);
    const wait = url.searchParams.get('wait') === '1';
    const t0 = Date.now();
    let rows = await itemsSince(env, uid, since);
    while (wait && !rows.length && Date.now() - t0 < 24000) { await sleep(2000); rows = await itemsSince(env, uid, since); }
    return itemsResponse(rows, since);
  }
  if (path === 'items' && m === 'POST') {
    const b = await req.json().catch(() => null);
    if (!b || !Array.isArray(b.items)) return err('Bad request');
    if (b.items.length > 500) return err('Too many at once');
    if (!(await userById(env, uid))?.admin) { for (const r of b.items) if (r?.kind === 'compass' && r.data && typeof r.data === 'object') for (const k of CX_OWNER_ONLY) delete r.data[k]; }
    await upsertItems(env, uid, b.items);
    if (b.items.length) await bump(env, uid, 'edits', b.items.length);
    return json({ ok: true });
  }
  if (path === 'reminders' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 400).map(r => ({ key: uid + ':' + String(r.key).slice(0, 120), uid, at: Date.parse(r.fire_at), title: String(r.title || '').slice(0, 200), body: String(r.body || '').slice(0, 300), url: String(r.url || '/').slice(0, 200) })).filter(r => r.key && r.at);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM reminders WHERE sent IS NULL AND uid=?').bind(uid),
      env.DB.prepare(`INSERT INTO reminders(key,at,title,body,url,uid) SELECT json_extract(value,'$.key'), json_extract(value,'$.at'), json_extract(value,'$.title'), json_extract(value,'$.body'), json_extract(value,'$.url'), json_extract(value,'$.uid') FROM json_each(?) WHERE true ON CONFLICT(key) DO NOTHING`).bind(JSON.stringify(rows)),
    ]);
    return json({ ok: true, count: rows.length });
  }
  if (path === 'push/sub' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    if (!/^https:\/\//.test(b.endpoint || '') || !b.keys?.p256dh || !b.keys?.auth) return err('Bad subscription');
    await env.DB.prepare('INSERT INTO push_subs(endpoint,p256dh,auth,device,created,uid) VALUES(?,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh, auth=excluded.auth, device=excluded.device, uid=excluded.uid').bind(b.endpoint, b.keys.p256dh, b.keys.auth, String(b.device || '').slice(0, 40), Date.now(), uid).run();
    return json({ ok: true });
  }
  if (path === 'push/unsub' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    await env.DB.prepare('DELETE FROM push_subs WHERE endpoint=? AND uid=?').bind(String(b.endpoint || ''), uid).run();
    return json({ ok: true });
  }
  if (path === 'push/test' && m === 'POST') {
    const { results: subs } = await env.DB.prepare('SELECT endpoint,p256dh,auth FROM push_subs WHERE uid=?').bind(uid).all();
    let sent = 0;
    for (const sub of subs.slice(0, 20)) { try { if (await sendPush(env, sub, { title: 'Lyceum', body: 'Notifications are working on this device.', url: '/', tag: 'test' }, 600)) sent++; } catch {} }
    return json({ sent });
  }
  if (path === 'ical' && m === 'POST') { const b = await req.json().catch(() => ({})); return fetchCalendar(b.url); }
  if (path === 'admin' || path.startsWith('admin/')) return admin(req, env, url, path.slice(6), s);
  if (path === 'friends/timetables' && m === 'GET') return friendTimetables(env, uid);
  if (path === 'connector' && m === 'GET') {
    let token = (await userById(env, uid))?.mcp_token;
    const fresh = url.searchParams.get('new') === '1';
    if ((!token && url.searchParams.get('make') === '1') || fresh) { token = 'sch_' + randomToken(24); await env.DB.prepare('UPDATE users SET mcp_token=? WHERE id=?').bind(token, uid).run(); await logEvent(env, uid, 'claude_link'); }
    return json({ url: token ? `${url.origin}/mcp/${token}` : '' });
  }
  if (path.startsWith('notion/')) return notion(req, env, url, path.slice(7), uid);
  if (path === 'files' && m === 'PUT') { if (gdUses(uid) && await gdApp(env)) return err('Connect Google Drive to add files.', 409, { code: 'drive_off' }); return putFile(env, req, url, uid); }
  if (path.startsWith('gdrive/')) return gdrive(req, env, url, path.slice(7), uid);
  if (path === 'files' && m === 'DELETE') return json({ removed: await deleteFiles(env, url.searchParams.get('page'), uid) });
  if (path.startsWith('files/') && m === 'GET') return getFile(env, decodeURIComponent(path.slice(6)), uid);
  return err('Not found', 404);
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith('/api/')) return await api(req, env, url);
      const mm = url.pathname.match(/^\/mcp\/([^/]+)\/?$/);
      if (mm) return await mcp(req, env, mm[1]);
      if (url.pathname.startsWith('/mcp')) return new Response(JSON.stringify({ error: 'Use your personal Lyceum link from Settings > Claude.' }), { status: 404, headers: { ...MCP_CORS, 'content-type': 'application/json' } });
      if (env.ASSETS) return env.ASSETS.fetch(req); // local development only
      return new Response('Not found', { status: 404 });
    } catch (e) {
      console.error(e?.stack || e);
      await logEvent(env, null, 'error', `${req.method} ${url.pathname.replace(/\/mcp\/[^/]+/, '/mcp/…').slice(0, 80)}: ${String(e?.message || e).slice(0, 200)}`);
      return err('Something went wrong on the server. Try again.', 500);
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(sendDueReminders(env));
    const d = new Date(event.scheduledTime || Date.now());
    if (d.getUTCHours() === 16 && d.getUTCMinutes() < 2) ctx.waitUntil(env.DB.batch([ // tidy up once a day: keep 90 days of history
      env.DB.prepare('DELETE FROM events WHERE at<?').bind(Date.now() - 90 * 864e5),
      env.DB.prepare('DELETE FROM activity WHERE day<?').bind(dayKey(Date.now() - 400 * 864e5)),
      env.DB.prepare('DELETE FROM sessions WHERE seen<?').bind(Date.now() - 400 * 864e5),
    ]).catch(() => {}));
  },
};
export { encryptPush, vapidJwt, b64u, hashPassword };
