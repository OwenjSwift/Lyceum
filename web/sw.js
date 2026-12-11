/* Lyceum service worker: works offline, shows reminder notifications. */
const VERSION = 'schoolify-v34';
const SHELL = ['/', '/app.css?v=33', '/js/core.js?v=33', '/js/ical.js?v=33', '/js/sync.js?v=33', '/js/views.js?v=33', '/js/notes.js?v=33', '/js/main.js?v=33', '/js/notion.js?v=33', '/js/drive.js?v=33', '/js/classes.js?v=33', '/js/compass.js?v=33', '/js/results.js?v=33', '/js/reportparse.js?v=33', '/js/reports.js?v=33', '/js/home.js?v=33', '/js/admin.js?v=33', '/js/look.js?v=33', '/js/desktop.js?v=33', '/js/brief.js?v=33', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png', '/icons/icon-32.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== 'lyceum-drive').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname === '/version.txt' || url.pathname.startsWith('/mcp/')) return; // the server's API always goes to the network
  if (req.mode === 'navigate') {
    // Fresh page when online, cached page when offline
    // (/index.html redirects to / on the host, so the page is stored under / and any redirect flag is stripped)
    e.respondWith(fetch(req).then(r => { if (r.ok && !r.redirected) { const copy = r.clone(); caches.open(VERSION).then(c => c.put('/', copy)); } return r; })
      .catch(async () => { const hit = await caches.match('/'); return hit ? new Response(await hit.blob(), { status: 200, headers: hit.headers }) : Response.error(); }));
    return;
  }
  // Static files: cached copy straight away, refreshed in the background
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(req);
    const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'Lyceum', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Lyceum', {
    body: d.body || '', tag: d.tag || undefined, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { url: d.url || '/' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if ('focus' in c) { c.postMessage({ type: 'open', url }); return c.focus(); } }
    return self.clients.openWindow(url);
  })());
});
