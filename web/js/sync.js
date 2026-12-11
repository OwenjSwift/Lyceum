'use strict';
/* Signing in, syncing between devices, Compass feed, reminders and push. Talks to Lyceum's own server at /api. */
let USER = null;           // set once this device is signed in
let SYNCED = {};           // id -> JSON string of the last version the server has
let CURSOR = 0;            // newest revision pulled from the server
let EVENTS = { link: '', at: 0, list: [] }; // Compass cache (this device only)
const Sync = { online: navigator.onLine, busy: false, lastOk: 0, error: '', ready: false };

async function api(path, { method = 'GET', body, raw = false, headers = {} } = {}) {
  const opt = { method, headers: { 'x-lyceum-client': `${window.__TAURI__ ? 'Desktop app' : matchMedia('(display-mode: standalone)').matches ? 'Home Screen app' : 'Browser'} ${APP_VERSION}`, ...headers }, credentials: 'same-origin', cache: 'no-store' };
  if (method !== 'GET') opt.headers['x-schoolify'] = '1';
  if (body !== undefined) { if (raw) opt.body = body; else { opt.body = JSON.stringify(body); opt.headers['content-type'] = 'application/json'; } }
  const r = await fetch('/api/' + path, opt);
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json().catch(() => ({})) : await r.text();
  if (!r.ok) {
    if (r.status === 401 && USER && data?.code === 'signed_out') signedOutHere();
    const e = new Error((data && data.error) || `Something went wrong (${r.status}).`); e.status = r.status; e.code = data?.code; throw e;
  }
  return data;
}
function signedOutHere() { ls.set('schoolify:signedIn', false); caches.delete('lyceum-drive').catch(() => {}); location.reload(); }

const stateKey = k => `u:${USER.id}:${k}`;

/* ----- what gets synced: one row per item ----- */
function currentItems() {
  const m = new Map();
  m.set('settings', { kind: 'settings', data: S.settings });
  m.set('cardstate', { kind: 'cardstate', data: S.cardstate });
  if (S.compass) m.set('compass', { kind: 'compass', data: S.compass });
  if (S.brief) m.set('brief', { kind: 'brief', data: S.brief });
  if (S.ttshare) m.set('ttshare', { kind: 'ttshare', data: S.ttshare });
  for (const [kind, coll] of Object.entries(COLL)) for (const it of S[coll]) m.set(it.id, { kind, data: it });
  return m;
}
function applyRemote(row) {
  const id = row.id, json = canon(row.data);
  const local = currentItems().get(id);
  const dirty = local && SYNCED[id] !== undefined && canon(local.data) !== SYNCED[id];
  if (row.deleted) {
    delete SYNCED[id];
    const coll = COLL[row.kind];
    if (coll) S[coll] = S[coll].filter(x => x.id !== id);
    return true;
  }
  if (dirty) {
    // Both sides changed. Settings and card progress are single shared records, so merge them key by key:
    // keep what this device changed, take everything else from the newer copy. A stale device can then
    // never undo a choice made somewhere else (e.g. the look reverting after the phone syncs).
    const fix = MERGEABLE[row.kind]; if (!fix) return false; // other items: our newer edit wins; it's about to be pushed
    let base; try { base = fix(JSON.parse(SYNCED[id])); } catch { return false; }
    const merged = fix(merge3(base, fix(local.data), fix(row.data)));
    SYNCED[id] = json; setSingleton(row.kind, merged);
    pushSoon(); return true;
  }
  if (local && canon(local.data) === json) { SYNCED[id] = json; return false; }
  SYNCED[id] = json;
  if (row.kind === 'settings' || row.kind === 'cardstate') setSingleton(row.kind, row.data);
  else if (row.kind === 'compass') S.compass = row.data;
  else if (row.kind === 'brief' || row.kind === 'ttshare') S[row.kind] = row.data;
  else { const coll = COLL[row.kind]; if (!coll) return false; const i = S[coll].findIndex(x => x.id === id); if (i >= 0) S[coll][i] = row.data; else S[coll].push(row.data); }
  return true;
}

const MERGEABLE = { settings: d => normaliseSettings(d), cardstate: d => Object.assign({ id: 'cardstate', map: {} }, d) };
function setSingleton(kind, data) { if (kind === 'settings') S.settings = normaliseSettings(data); else S.cardstate = MERGEABLE.cardstate(data); }
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
function merge3(base, mine, theirs) {
  const out = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs), ...Object.keys(base)])) {
    const b = base[k], m = mine[k], t = theirs[k];
    if (canon(m) === canon(b)) { if (k in theirs) out[k] = t; }          // untouched here: take theirs
    else if (canon(t) === canon(b)) { if (k in mine) out[k] = m; }       // untouched there: keep ours
    else if (isObj(m) && isObj(t)) out[k] = merge3(isObj(b) ? b : {}, m, t);
    else if (k in mine) out[k] = m;                                       // both changed: this device's edit wins
  }
  return out;
}

async function persistLocal() {
  if (!USER) return;
  await kv.set(stateKey('state'), S);
  await kv.set(stateKey('synced'), { SYNCED, CURSOR });
}
const persistSoon = debounce(persistLocal, 300);

async function push() {
  if (!USER || !navigator.onLine) { updateSyncDot(); return; }
  // Catch up first, so an edit made on a device that has been asleep is merged into the newest copy
  // instead of replacing it.
  try { const k = await pull(false); if (k) remoteChanged(k); } catch { updateSyncDot(); return; }
  const items = currentItems(), up = [];
  for (const [id, it] of items) { const j = canon(it.data); if (SYNCED[id] !== j) up.push({ id, kind: it.kind, data: it.data, deleted: false, _j: j }); }
  for (const id of Object.keys(SYNCED)) if (!items.has(id)) up.push({ id, kind: 'gone', data: {}, deleted: true, _j: null });
  if (!up.length) { updateSyncDot(); return; }
  Sync.busy = true; updateSyncDot();
  try {
    // send in batches of up to 300 items or about 700 KB
    let batch = [], size = 0;
    const flush = async () => {
      if (!batch.length) return;
      const rows = batch.map(({ id, kind, data, deleted }) => deleted ? { id, kind: guessKind(id), data: {}, deleted: true } : { id, kind, data, deleted: false });
      await api('items', { method: 'POST', body: { items: rows } });
      for (const b of batch) { if (b.deleted) delete SYNCED[b.id]; else SYNCED[b.id] = b._j; }
      batch = []; size = 0;
    };
    for (const u of up) { const n = (u._j || '').length + 100; if (batch.length && (size + n > 700e3 || batch.length >= 300)) await flush(); batch.push(u); size += n; }
    await flush();
    Sync.lastOk = Date.now(); Sync.error = '';
  } catch (e) { Sync.error = e.message || String(e); setTimeout(pushSoon, 15000); }
  Sync.busy = false; persistSoon(); updateSyncDot();
}
const KIND_OF = {};
function guessKind(id) { return KIND_OF[id] || 'item'; }
const pushSoon = debounce(push, 700);

function save() {
  // remember each item's kind, so deletes are labelled correctly
  for (const [id, it] of currentItems()) KIND_OF[id] = it.kind;
  persistSoon(); pushSoon(); scheduleRemindersSoon();
  if (typeof notionSoon === 'function') notionSoon();
}

// Returns the kinds that changed here, or null if nothing did. With wait, the server holds the
// request open (up to ~25 s) until something changes, so other devices' edits show up within seconds.
async function pull(wait = false) {
  if (!USER || !navigator.onLine) return null;
  const changed = new Set(); let more = true, first = true;
  try {
    while (more) {
      const d = await api(`items?since=${CURSOR || 0}${wait && first ? '&wait=1' : ''}`); first = false;
      for (const r of d.items) { KIND_OF[r.id] = r.kind; if (applyRemote(r)) changed.add(r.kind); }
      if (d.rev > CURSOR) CURSOR = d.rev;
      more = d.items.length === 500;
    }
    Sync.lastOk = Date.now(); Sync.error = '';
  } catch (e) { Sync.error = e.message || String(e); if (e.status === 401) throw e; }
  persistSoon(); updateSyncDot();
  return changed.size ? changed : null;
}

let liveRunning = false;
async function liveLoop() {
  if (liveRunning) return; liveRunning = true;
  while (USER && navigator.onLine && document.visibilityState === 'visible') {
    let kinds = null;
    try { kinds = await pull(true); } catch { break; }
    if (kinds) remoteChanged(kinds);
    if (Sync.error) await new Promise(r => setTimeout(r, 8000));
  }
  liveRunning = false;
}
let pendingRender = false;
function remoteChanged(kinds) {
  if (kinds.has('settings')) applyTheme();
  if (kinds.has('subject')) recolourEvents();
  if (isEditing()) { pendingRender = true; return; }
  renderSoon();
  scheduleRemindersSoon();
}
const isEditing = () => { const a = document.activeElement; return !!(a && (a.closest?.('#edBody,#edTitle') || (a.matches?.('input,textarea') && !a.closest('.sheet')))); };
const renderSoon = debounce(() => { if (isEditing()) { pendingRender = true; return; } render(); }, 250);
document.addEventListener('focusout', () => setTimeout(() => { if (pendingRender && !isEditing()) { pendingRender = false; render(); } }, 200));

function updateSyncDot() {
  const d = $('#syncdot'); if (!d) return;
  const state = !navigator.onLine ? 'off' : Sync.error ? 'err' : Sync.busy ? 'busy' : 'ok';
  d.dataset.s = state;
  d.title = { off: 'Offline. Changes will sync when you reconnect.', err: 'Sync problem: ' + Sync.error, busy: 'Syncing', ok: 'Synced' }[state];
}
addEventListener('online', () => { push(); liveLoop(); updateSyncDot(); });
addEventListener('offline', updateSyncDot);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !USER) return;
  liveLoop();
  if (Date.now() - EVENTS.at > 3600e3) syncCompass(false);
  checkForUpdate();
});
// A Home Screen app can sit asleep for days running old code. When it wakes, load the newest version
// (once per version, and never in the middle of typing).
async function checkForUpdate() {
  try {
    const v = (await (await fetch('/version.txt', { cache: 'no-store' })).text()).trim();
    if (!/^\d+\.\d+\.\d+$/.test(v) || v === APP_VERSION || ls.get('lyceum:reloadedFor', '') === v || isEditing()) return;
    ls.set('lyceum:reloadedFor', v); await persistLocal(); location.reload();
  } catch {}
}

/* ----- sign in / out ----- */
async function startSession(user) {
  USER = user;
  const cached = await kv.get(stateKey('state'));
  const meta = await kv.get(stateKey('synced'));
  EVENTS = (await kv.get(stateKey('events'))) || { link: '', at: 0, list: [] };
  if (cached) {
    S = Object.assign(emptyState(), cached); S.settings = normaliseSettings(S.settings);
    SYNCED = meta?.SYNCED || {}; CURSOR = Number(meta?.CURSOR) || 0;
    for (const [id, it] of currentItems()) KIND_OF[id] = it.kind;
    Sync.ready = true; boot();
  } else {
    S = emptyState(); SYNCED = {}; CURSOR = 0;
    showLoading('Getting your things ready');
    try { await pull(); } catch { signedOutHere(); return; }
    S.settings = normaliseSettings(S.settings);
    Sync.ready = true; boot();
  }
  ls.set('schoolify:signedIn', true);
  if (!S.settings.tz) { S.settings.tz = Intl.DateTimeFormat().resolvedOptions().timeZone; save(); }
  push(); liveLoop();
  if (S.settings.ical && Date.now() - EVENTS.at > 3600e3) syncCompass(false);
  scheduleRemindersSoon();
  refreshPushState();
  if (typeof driveNudgeSoon === 'function') driveNudgeSoon();
}
async function signOut() {
  try { await unsubscribePush(); } catch {}
  if (USER) { await kv.del(stateKey('state')); await kv.del(stateKey('synced')); await kv.del(stateKey('events')); }
  try { await api('logout', { method: 'POST' }); } catch {}
  ls.set('schoolify:signedIn', false);
  try { await caches.delete('lyceum-drive'); } catch {}
  location.reload();
}

/* ----- Compass ----- */
function cleanLink(s) {
  s = String(s || '').trim().replace(/^[<"'\s]+|[>"'\s]+$/g, '');
  const m = s.match(/(webcals?|https?):\/\/\S+/i); if (m) s = m[0];
  return s;
}
async function fetchCalendar(link) {
  let text;
  try { text = await api('ical', { method: 'POST', body: { url: link } }); }
  catch (e) { throw new Error(e.status ? e.message : 'Couldn’t load the calendar. Check your internet and try again.'); }
  return ICal.parse(String(text));
}
function recolourEvents() { for (const e of EVENTS.list) e.sub = matchSubject(e); }
let compassBusy = false;
async function syncCompass(loud = true) {
  const link = S.settings.ical;
  if (!link || compassBusy || !navigator.onLine) return null;
  compassBusy = true;
  try {
    const list = await fetchCalendar(link);
    EVENTS = { link, at: Date.now(), list }; recolourEvents();
    await kv.set(stateKey('events'), EVENTS);
    if (loud) toast(`Timetable updated: ${list.filter(e => !e.allDay).length} classes`);
    render();
    return list;
  } catch (e) { if (loud) toast(e.message); return null; }
  finally { compassBusy = false; }
}
const eventsOn = k => { const d = P(k).getTime(), e = d + 864e5; return EVENTS.list.filter(x => x.start < e && x.end > d && (!x.allDay || x.start >= d - 864e5)); };
const classesOn = k => eventsOn(k).filter(x => !x.allDay);
const allDayOn = k => { const d = P(k).getTime(); return EVENTS.list.filter(x => x.allDay && x.start <= d && x.end > d); };
// Classes in the timetable that aren't matched to a subject: [[class code or title, how many], ...]
function unlinkedClassTitles() {
  const none = new Set(S.settings.classNone || []), c = new Map();
  for (const e of EVENTS.list) if (!e.allDay && !e.sub) { const k = classKey(e); if (!none.has(k)) c.set(k, (c.get(k) || 0) + 1); }
  return [...c.entries()].sort((a, b) => b[1] - a[1]);
}
// Every class in the timetable with its subject: [{ key, n, sub, guess }], unmatched ones first
function classList() {
  const m = new Map();
  for (const e of EVENTS.list) {
    if (e.allDay) continue;
    const k = classKey(e); let r = m.get(k);
    if (!r) { r = { key: k, n: 0, sub: '', guess: guessSubjectName(classCode(e.title)), none: (S.settings.classNone || []).includes(k) }; m.set(k, r); }
    r.n++; if (e.sub) r.sub = e.sub;
  }
  return [...m.values()].sort((a, b) => (!!a.sub || a.none) - (!!b.sub || b.none) || a.key.localeCompare(b.key));
}
function evName(e) { return e.sub ? sub(e.sub).name : e.title || 'Class'; }
function evDetail(e) {
  const t = (e.desc || '').split('\n').map(s => s.trim()).filter(Boolean)[0] || '';
  return [e.loc, t && t !== e.title && t.length < 60 ? t : '', e.sub && e.title !== sub(e.sub).name ? e.title : ''].filter(Boolean).join(' · ');
}

/* ----- reminders (scheduled here, sent by the server as push) ----- */
function reminderRows() {
  const R = S.settings.reminders; if (!R.on) return [];
  const [rh, rm] = (R.time || '16:00').split(':').map(Number);
  const at = k => { const d = P(k); d.setHours(rh, rm, 0, 0); return d; };
  const out = [], now = Date.now(), horizon = now + 45 * 864e5;
  const add = (key, d, title, body, url) => { const t = d.getTime(); if (t > now && t < horizon) out.push({ key, fire_at: d.toISOString(), title, body, url }); };
  for (const t of S.tasks) {
    if (t.done || t.remind === 'off') continue;
    const sn = sub(t.sub).name, body = `${sn} · ${t.type || 'Homework'}`;
    if (t.remind === 'custom' && t.remindAt) { add(`t:${t.id}:c`, new Date(t.remindAt), `${rel(t.due) === 'Today' ? 'Due today' : 'Due ' + rel(t.due).toLowerCase()}: ${t.title}`, body, '/#tasks'); continue; }
    if (R.dayBefore) add(`t:${t.id}:b`, at(K(addD(P(t.due), -1))), `Due tomorrow: ${t.title}`, body, '/#tasks');
    if (R.onDay) { const d = P(t.due); d.setHours(7, 30, 0, 0); add(`t:${t.id}:d`, d, `Due today: ${t.title}`, body, '/#tasks'); }
    if (R.planned && t.plan) { const pd = planDate(t); if (pd && pd !== t.due) add(`t:${t.id}:p:${pd}`, at(pd), `Planned for today: ${t.title}`, body, '/#tasks'); }
  }
  if (R.exams) for (const e of S.exams) {
    const d = at(K(addD(P(e.date), -1)));
    add(`e:${e.id}:${e.date}`, d, `${e.kind} tomorrow: ${e.title}`, `${sub(e.sub).name} · ${fmtT(e.time || '9:00')}`, '/#study');
  }
  if (typeof briefReminderRows === 'function') briefReminderRows(add);
  return out.slice(0, 400);
}
function planDate(t) {
  const set = t.planSet ? P(t.planSet) : today();
  switch (t.plan) {
    case 'tonight': return K(set);
    case 'tomorrow': return K(addD(set, 1));
    case 'weekend': return K(weekendOf(set));
    case 'nextweek': return K(nextMon(set));
  }
  return null;
}
let lastRemindersJson = '';
async function scheduleReminders() {
  if (!USER || !navigator.onLine || !Sync.ready) return;
  const rows = reminderRows(), j = JSON.stringify(rows);
  if (j === lastRemindersJson) return;
  try { await api('reminders', { method: 'POST', body: { rows } }); lastRemindersJson = j; } catch {}
}
const scheduleRemindersSoon = debounce(scheduleReminders, 2500);

/* ----- push notifications ----- */
const Push = { supported: 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window, on: false };
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function b64ToBytes(s) { const p = '='.repeat((4 - s.length % 4) % 4); const b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); }
async function refreshPushState() {
  if (!Push.supported) return;
  try { const reg = await navigator.serviceWorker.ready; const subn = await reg.pushManager.getSubscription(); Push.on = !!subn && Notification.permission === 'granted'; if (subn && Push.on) await saveSubscription(subn); } catch {}
}
async function saveSubscription(subn) {
  const j = subn.toJSON();
  await api('push/sub', { method: 'POST', body: { endpoint: j.endpoint, keys: j.keys, device: deviceName() } });
}
function deviceName() { const u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || isIOS() ? 'iPad' : /Mac/.test(u) ? 'Mac' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : 'Browser'; }
async function enablePush() {
  if (!Push.supported) { toast(isIOS() && !isStandalone() ? 'Add Lyceum to your Home Screen first, then turn this on there.' : 'This browser can’t show notifications.'); return false; }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') { toast('Notifications are blocked. Allow them in your device settings.'); return false; }
  const reg = await navigator.serviceWorker.ready;
  let subn = await reg.pushManager.getSubscription();
  if (!subn) subn = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC) });
  await saveSubscription(subn);
  Push.on = true; lastRemindersJson = ''; scheduleReminders();
  return true;
}
async function unsubscribePush() {
  if (!Push.supported) return;
  const reg = await navigator.serviceWorker.ready; const subn = await reg.pushManager.getSubscription();
  if (subn) { try { await api('push/unsub', { method: 'POST', body: { endpoint: subn.endpoint } }); } catch {} await subn.unsubscribe(); }
  Push.on = false;
}
async function testPush() {
  let data;
  try { data = await api('push/test', { method: 'POST' }); } catch { toast('Couldn’t send a test right now.'); return; }
  toast(data.sent ? `Test sent to ${data.sent} device${data.sent > 1 ? 's' : ''}` : 'No devices are set up for notifications yet.');
}

/* ----- Claude connector link ----- */
async function connectorLink(make) {
  const d = await api('connector' + (make === 'new' ? '?new=1' : make ? '?make=1' : ''));
  return d.url || '';
}

/* ----- note attachments. Swifty's account keeps them on the Lyceum server (only that account can open them).
   Everyone else saves them in their own Google Drive, in a "Lyceum" folder; those paths look like gd:<fileId>. ----- */
const isGd = p => String(p || '').startsWith('gd:');
const gdId = p => String(p).slice(3);
const fileUrl = p => isGd(p) ? `https://drive.google.com/file/d/${encodeURIComponent(gdId(p))}/view` : '/api/files/' + String(p).split('/').map(encodeURIComponent).join('/');
async function signedUrls(paths) { return Object.fromEntries(paths.map(p => [p, fileUrl(p)])); }
const Drive = { st: null, tok: null, exp: 0, folder: null, src: new Map(), ready: new Map(), waiting: false };
const driveMine = () => !!(typeof ME !== 'undefined' && ME && ME.uid !== 1);
async function driveStatus(force) {
  if (!driveMine()) return { needed: false };
  if (!Drive.st || force) { try { Drive.st = await api('gdrive/status'); } catch { Drive.st ||= null; return { needed: false, offline: true }; } }
  return Drive.st;
}
async function driveToken(fresh) {
  if (!fresh && Drive.tok && Drive.exp > Date.now() + 60e3) return Drive.tok;
  try { const d = await api('gdrive/token' + (fresh === 'folder' ? '?fresh=1' : ''), { method: 'POST' }); Drive.tok = d.token; Drive.exp = d.exp; Drive.folder = d.folder; return d.token; }
  catch (e) { if (e.code === 'drive_reconnect' || e.code === 'drive_off') { Drive.st = { ...(Drive.st || {}), needed: true, connected: false, broken: e.code === 'drive_reconnect' }; } throw e; }
}
/* Before an upload: friends need Drive connected. Opens the connect sheet and answers false when it isn't. */
async function canUpload() {
  if (!driveMine()) return true;
  const st = await driveStatus();
  if (!st.needed || st.connected) return true;
  driveSheet(); return false;
}
async function driveUpload(pageId, file, retry) {
  const tok = await driveToken(retry === 'folder' ? 'folder' : false);
  const fd = new FormData();
  fd.append('metadata', new Blob([JSON.stringify({ name: file.name || 'file', parents: [Drive.folder], appProperties: { lyceumPage: String(pageId) } })], { type: 'application/json' }));
  fd.append('file', file);
  const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { authorization: 'Bearer ' + tok }, body: fd });
  if (!retry && r.status === 404) return driveUpload(pageId, file, 'folder'); // the Lyceum folder was deleted, so make it again
  if (!retry && r.status === 401) { Drive.tok = null; return driveUpload(pageId, file, 'token'); }
  if (!r.ok) throw new Error(r.status === 403 ? 'Your Google Drive is full, or Google said no.' : 'Couldn’t save to Google Drive.');
  return 'gd:' + (await r.json()).id;
}
async function uploadAttachment(pageId, file) {
  if (driveMine()) {
    const st = await driveStatus();
    if (st.needed) { if (!st.connected) { driveSheet(); const e = new Error('Connect Google Drive first.'); e.code = 'drive_off'; throw e; } return driveUpload(pageId, file); }
  }
  const d = await api(`files?page=${encodeURIComponent(pageId)}&name=${encodeURIComponent(file.name)}`, { method: 'PUT', body: file, raw: true, headers: { 'content-type': file.type || 'application/octet-stream' } });
  return d.path;
}
/* A file's bytes (KV or Drive). Drive files are kept in this device's cache so notes open fast and offline. */
async function fileBlob(p) {
  if (!isGd(p)) { const r = await fetch(fileUrl(p), { credentials: 'same-origin' }); if (!r.ok) throw new Error('fetch'); return r.blob(); }
  const cache = await caches.open('lyceum-drive').catch(() => null), key = '/__drive/' + encodeURIComponent(gdId(p));
  const hit = await cache?.match(key).catch(() => null); if (hit) return hit.blob();
  const get = async () => fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(gdId(p))}?alt=media`, { headers: { authorization: 'Bearer ' + await driveToken() } });
  let r = await get(); if (r.status === 401) { Drive.tok = null; r = await get(); }
  if (!r.ok) throw new Error(r.status === 404 ? 'That file isn’t in Google Drive any more.' : 'Couldn’t open that file from Google Drive.');
  const b = await r.blob();
  cache?.put(key, new Response(b, { headers: { 'content-type': b.type || 'application/octet-stream' } })).catch(() => {});
  return b;
}
/* Something an <img> or a background can show: the server link, or a local copy of a Drive file. */
function fileSrc(p) {
  if (!isGd(p)) return Promise.resolve(fileUrl(p));
  if (!Drive.src.has(p)) { const pr = fileBlob(p).then(b => { const u = URL.createObjectURL(b); Drive.ready.set(p, u); return u; }); pr.catch(() => Drive.src.delete(p)); Drive.src.set(p, pr); }
  return Drive.src.get(p);
}
/* Covers are drawn as CSS backgrounds, so Drive covers fill in once they've loaded. */
function coverBg(p) {
  if (!isGd(p)) return `url('${fileUrl(p)}')`;
  if (Drive.ready.has(p)) return `url('${Drive.ready.get(p)}')`;
  fileSrc(p).then(u => document.querySelectorAll('[data-cover]').forEach(el => { if (el.dataset.cover === p) { el.style.background = ''; el.style.backgroundImage = `url('${u}')`; } })).catch(() => {});
  return '';
}
async function driveTrashPages(pageIds) {
  let tok; try { tok = await driveToken(); } catch { return; }
  for (const id of pageIds) {
    try {
      const q = `appProperties has { key='lyceumPage' and value='${String(id).replace(/[^\w-]/g, '')}' } and trashed=false`;
      const r = await (await fetch('https://www.googleapis.com/drive/v3/files?fields=files(id)&pageSize=200&q=' + encodeURIComponent(q), { headers: { authorization: 'Bearer ' + tok } })).json();
      for (const f of r.files || []) await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}`, { method: 'PATCH', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: '{"trashed":true}' });
    } catch {}
  }
}
/* Shrink a photo or screenshot before it's uploaded, so notes stay light on the shared file store.
   Longest side 2000 px, good-quality JPEG (WebP when the image has see-through parts). GIFs, SVGs,
   small images and anything that isn't an image are left exactly as they are. If the browser can't
   read the image (e.g. some HEIC files) or the result isn't smaller, the original is used. */
async function shrinkImage(file, maxSide = 2000) {
  if (!/^image\/(jpeg|png|webp|heic|heif|avif|bmp)$/i.test(file.type || '')) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    if (k === 1 && file.size < 400 * 1024) { bmp.close?.(); return file; }
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, 0, 0, w, h); bmp.close?.();
    let alpha = false;
    if (/png|webp|avif|heic|heif/i.test(file.type)) { const d = g.getImageData(0, 0, w, h).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { alpha = true; break; } }
    const enc = (type, q) => new Promise(r => c.toBlob(r, type, q));
    let blob = alpha ? await enc('image/webp', 0.88) : await enc('image/jpeg', 0.86);
    if (alpha && (!blob || blob.type !== 'image/webp')) blob = await enc('image/png'); // Safari can't write WebP
    if (!blob || blob.size >= file.size) return file;
    const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type.split('/')[1];
    const base = (file.name || 'image').replace(/\.[^.]+$/, '') || 'image';
    return new File([blob], `${base}.${ext}`, { type: blob.type, lastModified: file.lastModified || Date.now() });
  } catch { return file; }
}
async function removeAttachments(pageIds) {
  if (driveMine() && (await driveStatus()).connected) driveTrashPages(pageIds); // to the Drive bin, so nothing's lost for good
  for (const id of pageIds) await api('files?page=' + encodeURIComponent(id), { method: 'DELETE' });
}
