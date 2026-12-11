'use strict';
/* Google Drive for note files. Friends' images, files, covers and reports are saved in their own Google Drive
   (a "Lyceum" folder; Lyceum can only see files it made). Swifty's account keeps using Lyceum's own storage.
   Signing in to Google happens in a browser tab (the system browser in the desktop app); this page notices when it's done. */
const DRIVE_SVG = `<svg width="18" height="18" viewBox="0 0 87.3 78" aria-hidden="true"><path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da"/><path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z" fill="#00ac47"/><path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335"/><path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d"/><path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc"/><path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00"/></svg>`;

async function driveLink() { // a one-time sign-in link, made ahead so the button is a real link (no pop-up blockers)
  const d = await api('gdrive/ticket', { method: 'POST' }); return d.url;
}
function driveSheet(why) {
  const st = Drive.st || {};
  openSheet(`<div class="sh-h"><h2>${st.broken ? 'Reconnect Google Drive' : 'Connect Google Drive'}</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
   <div class="gd-hero"><span class="gd-logo">${DRIVE_SVG}</span><p class="muted" style="margin:0">${st.broken ? 'Google asked Lyceum to sign in again. Your files are still in your Drive.' : why || 'Images, files and reports you add to Lyceum are saved in your own Google Drive, so everyone gets plenty of space for free.'}</p></div>
   <ul class="gd-points">
    <li>They go in a folder called <b>Lyceum</b> in your Drive.</li>
    <li>Lyceum can only see the files it puts there, nothing else in your Drive.</li>
    <li>Your notes, tasks and everything else work without it.</li>
   </ul>
   <p class="faint" style="font-size:12.5px;margin:0 2px 4px">If your school Google account says no, use a personal Gmail account instead.</p>
   <div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Not now</button><a class="btn acc" id="gdGo" target="_blank" rel="noopener" aria-disabled="true">${ic('link', 'sm')}Connect Google Drive</a></div>`);
  ls.set('lyceum:gdNudged', Date.now());
  driveLink().then(u => { const a = $('#gdGo'); if (a) { a.href = u; a.removeAttribute('aria-disabled'); a.onclick = () => { Drive.waiting = true; setTimeout(() => { const s = $('#gdGo'); if (s) s.innerHTML = 'Waiting for Google…'; }, 300); }; } })
    .catch(e => { const a = $('#gdGo'); if (a) a.outerHTML = `<span class="faint">${esc(e.message)}</span>`; });
}
async function driveCheckBack(quiet) { // after the Google tab: did it work?
  const was = Drive.st?.connected;
  const st = await driveStatus(true);
  if (st.connected && !was) { Drive.waiting = false; Drive.tok = null; if ($('.sheet') && $('#gdGo')) closeSheet(); toast('Google Drive connected'); }
  else if (!quiet && !st.connected) toast('Google Drive isn’t connected yet.');
  if (UI.view === 'prefs' && !isEditing()) { const sec = $('#gdrive'); if (sec) sec.outerHTML = driveSection(); }
}
try { new BroadcastChannel('lyceum-gdrive').onmessage = () => driveCheckBack(true); } catch {}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Drive.waiting) driveCheckBack(true); });
window.addEventListener('focus', () => { if (Drive.waiting) driveCheckBack(true); });

function driveSection() {
  if (!driveMine()) return '';
  const st = Drive.st;
  if (!st) { setTimeout(async () => { await driveStatus(true); const sec = $('#gdrive'); if (sec && UI.view === 'prefs' && !isEditing()) sec.outerHTML = driveSection(); }, 0); return `<section id="gdrive"></section>`; }
  if (!st.ready) return `<section id="gdrive"></section>`;
  return `<section id="gdrive"><h2>Files</h2><div class="list">${st.connected
    ? `<div class="li"><span class="avatar gd-logo">${DRIVE_SVG}</span><div class="lt">Google Drive${st.email ? ` · ${esc(st.email)}` : ''}<small>Images, files and reports you add go to the Lyceum folder in your Drive.</small></div><a class="btn" href="https://drive.google.com/drive/search?q=Lyceum" target="_blank" rel="noopener">Open</a></div>
       <div class="li"><div class="lt">Disconnect Google Drive<small>Files already in your Drive stay there, but notes can’t show them until you connect again.</small></div><button class="btn danger" data-a="gdOff">Disconnect</button></div>`
    : `<div class="li"><span class="avatar gd-logo">${DRIVE_SVG}</span><div class="lt">${st.broken ? 'Reconnect Google Drive' : 'Connect Google Drive'}<small>${st.broken ? 'Google asked Lyceum to sign in again.' : 'Needed to add images, files and reports. They’re saved in your own Drive.'}</small></div><button class="btn acc" data-a="gdOn">${st.broken ? 'Reconnect' : 'Connect'}</button></div>`}
  </div></section>`;
}
/* Friends who haven't connected yet get asked once on each device (and again whenever they try to add a file). */
async function driveNudgeSoon() {
  if (!driveMine() || !navigator.onLine) return;
  const st = await driveStatus(true);
  if (!st.needed || (st.connected && !st.broken)) return;
  if (!st.broken && ls.get('lyceum:gdNudged', 0)) return;
  let n = 0; const t = setInterval(() => { if (++n > 90) return clearInterval(t); if ($('.sheet') || $('.wn2') || !S.settings.onboarded || isEditing()) return; clearInterval(t); driveSheet(); }, 2000); // waits for What's new and other sheets to close
}
Object.assign(A, {
  gdOn: () => driveSheet(),
  gdOff: () => openSheet(`<div class="sh-h"><h2>Disconnect Google Drive?</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div><p class="muted">Your files stay in your Drive. Images in your notes won’t show, and you can’t add new ones, until you connect again.</p><div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Keep</button><button class="btn danger" data-a="gdOffGo">Disconnect</button></div>`),
  gdOffGo: async () => {
    closeSheet();
    try { await api('gdrive/disconnect', { method: 'POST' }); } catch (e) { toast(e.message); return; }
    Drive.tok = null; Drive.src.clear(); Drive.ready.clear(); try { await caches.delete('lyceum-drive'); } catch {}
    await driveStatus(true); render(); toast('Google Drive disconnected');
  },
});
