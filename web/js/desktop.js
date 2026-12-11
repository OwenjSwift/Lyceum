/* Lyceum desktop app bridge. In the downloaded app (Mac, Windows, Linux) the app opens Compass in its own
   window, you sign in there once, and the app reads your timetable, learning tasks and results (read only).
   Lyceum never types or stores your Compass password and never signs in for you, so it can't trigger
   Compass's lock for wrong or repeated sign-ins. Syncing only happens when you press Sync now:
   one Compass window, about 8 to 12 read-only requests (never more than 40), at most 4 times a day. */
const DESK = !!window.__TAURI__?.core;
const CX_GAP = 4 * 3600e3, CX_TICK = 6 * 3600e3, CX_DAY_MAX = 4, CX_MANUAL_GAP = 15 * 60e3;
const cxPaused = () => ls.get('lyceum:cxpause', 0) > Date.now();
const cxLog = () => ls.get('lyceum:cxlog', []).filter(t => t > Date.now() - 864e5);
const cxCanSync = manual => { const log = cxLog(), last = log[log.length - 1] || 0; return log.length < CX_DAY_MAX && Date.now() - last > (manual ? CX_MANUAL_GAP : CX_GAP); };
let cxWaiting = false;
async function cxSyncNow(manual = false, show = false) {
  if (!DESK || !cxOn()) return;
  const c = cx(); if (!c.school) { if (manual) openCompassConnect(); return; }
  if (!manual && cxPaused()) return;
  if (!cxCanSync(manual)) { if (manual) toast(cxLog().length >= CX_DAY_MAX ? 'Compass has synced enough today. It’ll sync again tomorrow.' : 'Synced a few minutes ago. Try again soon.'); return; }
  if (cxWaiting) return;
  cxWaiting = true; ls.set('lyceum:cxlog', [...cxLog(), Date.now()]);
  if (manual) openSyncProgress();
  try { await window.__TAURI__.core.invoke('compass_sync', { school: c.school, show, known: cxKnownTeachers() }); }
  catch (e) { cxWaiting = false; cxProg.fail = String(e || 'Couldn’t open Compass.'); drawSyncProgress(); if (manual && !$('.syncp')) toast(cxProg.fail); }
  setTimeout(() => { cxWaiting = false; }, 90e3);
}
// Teachers Lyceum already has (or can't get: some schools don't let students look staff up, so after one refusal it stops asking for 30 days)
const cxKnownTeachers = () => { const c = cx(); if (c.noPhotos > Date.now() - 30 * 864e5) return [...new Set((c.classes || []).flatMap(x => x.ids || []))]; return Object.entries(c.teachers || {}).filter(([, t]) => t && t.at > Date.now() - 120 * 864e5).map(([id]) => +id).filter(Number.isFinite); };

/* ---------- the sync screen: each part with a spinner, then a tick ---------- */
const CX_STEPS = [
  ['account', 'Signing in to Compass', 'user'],
  ['timetable', 'Syncing your timetable', 'cal'],
  ['tasks', 'Syncing learning tasks', 'check'],
  ['results', 'Syncing results', 'chart'],
  ['attendance', 'Syncing attendance', 'clock'],
  ['teachers', 'Syncing classes and teachers', 'note'],
  ['photos', 'Getting teacher photos', 'user'],
];
let cxProg = { steps: {}, fail: '', at: 0, done: false };
function openSyncProgress() {
  cxProg = { steps: {}, fail: '', at: Date.now(), done: false };
  openSheet(`<div class="syncp"><div class="pair-h"><div class="pair-logos"><span class="pl-a">C</span><span class="pair-line busy"><i></i></span><span class="pl-b">${LOGO}</span></div>
    <h2>Syncing with Compass</h2><p class="muted" id="syncpSub">This can take a minute. Lyceum is only reading, one thing at a time.</p></div>
    <div class="pair-list" id="syncpList"></div>
    <div class="sh-foot"><button class="btn ghost" data-a="cxShowWin">Show Compass</button><span class="grow"></span><button class="btn acc" data-a="closeSheet">Continue to Lyceum</button></div></div>`, true);
  drawSyncProgress();
}
function drawSyncProgress() {
  const el = $('#syncpList'); if (!el) return;
  const P = cxProg.steps, any = Object.keys(P).length;
  el.innerHTML = CX_STEPS.map(([k, label, icon], i) => {
    let st = P[k]?.state || (cxProg.done ? 'done' : !any && i === 0 && !cxProg.fail ? 'run' : 'wait');
    if (cxProg.fail && st !== 'done') st = 'fail';
    const n = P[k]?.n, note = n == null ? '' : k === 'timetable' ? `${n} classes and events` : k === 'tasks' ? `${n} found` : k === 'results' ? `${n} marked` : k === 'attendance' ? `${n} subjects` : k === 'teachers' ? `${n} teachers` : k === 'photos' ? (st === 'done' && !n ? 'Already saved' : `${n} done`) : '';
    return `<div class="pair-row syncp-row ${st}" style="--d:${i * 60}ms"><span class="pair-ic">${ic(icon, 'sm')}</span><div class="pair-tx"><b>${label}</b><small>${st === 'fail' ? 'Didn’t come across' : st === 'wait' ? 'Waiting' : note || (st === 'run' ? 'Working…' : 'Done')}</small></div><span class="syncp-st">${st === 'run' ? '<span class="spin"></span>' : st === 'done' ? ic('check', 'sm') : st === 'fail' ? ic('x', 'sm') : ''}</span></div>`;
  }).join('');
  const sub = $('#syncpSub');
  if (sub && cxProg.fail) sub.textContent = cxProg.fail;
  else if (sub && cxProg.done) sub.textContent = 'All done. Everything is up to date.';
  const foot = $('.syncp .btn.acc'); if (foot && cxProg.done) foot.textContent = 'Done';
  $('.syncp .pair-line')?.classList.toggle('busy', !cxProg.done && !cxProg.fail);
}

function openCompassConnect() {
  const c = cx();
  openSheet(`<div class="sh-h"><h2>Connect Compass</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
   <p class="muted" style="margin-top:0">Lyceum opens Compass in a window. Sign in like normal, and Lyceum reads your timetable, learning tasks and results. It only reads, and your Compass password never leaves Compass.</p>
   <div class="field"><label class="flabel" for="cxSchool">Your school’s Compass address</label><div class="cx-addr"><span>https://</span><input class="inp" id="cxSchool" value="${esc(c.school)}" placeholder="yourschool-vic" autocapitalize="none" spellcheck="false"><span>.compass.education</span></div><small class="faint">Copy it from the address bar when you’re on Compass.</small></div>
   <div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Cancel</button><button class="btn acc" data-a="cxConnectGo">Open Compass</button></div>`);
  setTimeout(() => $('#cxSchool')?.focus(), 60);
}
function compassDesktopSection() {
  if (!cxOn()) return '';
  const c = cx();
  if (!DESK) return `<section id="compasssync"><h2>Compass sync</h2><div class="list"><div class="li"><span class="avatar">C</span><div class="lt">${c.at ? `Synced ${ago(c.at)} from the desktop app` : 'Sync Compass with the desktop app'}<small>${c.at ? 'Your timetable, learning tasks and results come across from the Lyceum app on your laptop.' : 'Download Lyceum for Mac, Windows or Linux, sign in to Compass there once, and your timetable, tasks and results show up here too.'}</small></div>${c.at ? '<button class="btn" data-a="cxPair">Review</button>' : ''}</div></div></section>`;
  return `<section id="compasssync"><h2>Compass sync</h2><div class="list">
   <div class="li"><span class="avatar">C</span><div class="lt">${c.school ? `${esc(c.school)}.compass.education` : 'Not connected'}<small>${c.at ? `Synced ${ago(c.at)} · ${c.tasks.length} learning tasks` : c.school ? 'Waiting for the first sync' : 'Brings in your timetable, learning tasks and results.'}</small></div>${c.school ? `<button class="btn" data-a="cxSyncNow">Sync now</button>` : `<button class="btn acc" data-a="cxConnect">Connect</button>`}</div>
   ${c.school ? `<div class="li"><div class="lt">What Lyceum uses<small>Timetable, learning tasks and results</small></div><button class="btn" data-a="cxPair">Review</button></div>
   <div class="li"><div class="lt">Sign in again or change school</div><button class="btn" data-a="cxConnect">Open Compass</button></div>` : ''}
  </div><p class="faint sec-note" style="margin-top:8px">Lyceum never signs in for you or keeps your Compass password. It only reads Compass when you press Sync now, and never on its own.</p></section>`;
}
// What the class pages show from Compass for one subject
const cxTeacherIdsFor = sid => { const ids = new Set(); for (const c of (S.compass?.classes || [])) if (cxSubOf(c.n) === sid) c.ids.forEach(i => ids.add(i)); return ids; };
function compassFor(sid) {
  const c = S.compass; if (!c?.at || !cxOn()) return null;
  const mine = (c.tasks || []).filter(t => cxSubOf(t.cls) === sid || (t.clsName && cxSubOf(t.clsName) === sid));
  const results = c.prefs?.results === false ? [] : mine.filter(t => (t.res || []).length).map(t => { const m = cxMain(t), pct = cxPercent(cxPctResult(t)); return { id: t.id, name: t.n, date: cxTime(t.due) || cxTime(t.made), label: m ? m.v + (pct != null && !/%/.test(m.v) ? (/^\d+(\.\d+)?$/.test(m.v) && +m.v === pct ? '%' : ' · ' + Math.round(pct) + '%') : '') : 'Marked', pct }; }).sort((a, b) => (b.date || 0) - (a.date || 0));
  const ids = cxTeacherIdsFor(sid), T = c.teachers || {};
  const teachers = [...ids].map(id => ({ id, n: T[id]?.n || T[id]?.code || '', code: T[id]?.code || '', photo: T[id]?.photo || null })).filter(t => t.n);
  let teacher = teachers.map(t => t.n).join(', ');
  if (!teacher) { // fall back to the staff code at the end of the timetable title, e.g. "11BUS1 - B12 - SMI"
    const tally = {}; for (const e of c.events || []) if (cxSubOf(e.t) === sid) { const x = (e.staff || [])[0]?.code || String(e.l || '').split(/\s+-\s+/).pop() || ''; if (x && x.length <= 30 && !/\d/.test(x)) tally[x] = (tally[x] || 0) + 1; }
    teacher = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  }
  return { results, tasks: mine, teacher, teachers, ids, attendance: cxAttFor(sid) };
}
// Attendance for one subject from Compass's attendance summary. Per class row: p = classes present,
// c = absences that count, nc = absences that don't; Compass's own pa is p / (p + c + nc).
// A subject can match classes from more than one year (e.g. Year 10 Maths and Year 11 Methods): use the latest year only.
function cxAttFor(sid) {
  let rows = (S.compass?.att || []).filter(a => a.sn && cxSubOf(a.sn) === sid);
  if (!rows.length) return null;
  const yr = a => +(String(a.sn).match(/^(\d{1,2})\s/) || [])[1] || 0, top = Math.max(...rows.map(yr));
  rows = rows.filter(a => yr(a) === top);
  const p = rows.reduce((n, a) => n + (+a.p || 0), 0), total = rows.reduce((n, a) => n + (+a.p || 0) + (+a.c || 0) + (+a.nc || 0), 0);
  const pa = rows.length === 1 ? parseFloat(String(rows[0].pa).replace('%', '')) : NaN;
  let pct = isFinite(pa) && pa >= 0 && pa <= 100 ? Math.round(pa) : total ? Math.round(100 * p / total) : null;
  if (pct != null) pct = Math.min(100, Math.max(0, pct));
  return pct == null ? null : { pct, present: Math.round(p), total: Math.round(total) };
}
// Who takes one class: the usual teacher, or a relief teacher (CRT), who never has a photo in Compass.
function sessionTeacher(ev, sid) {
  const c = S.compass || {}, ids = cxTeacherIdsFor(sid), T = c.teachers || {}, st = ev.staff || [];
  const out = st.map(m => {
    const id = m.cov || m.id, code = m.covCode || m.code || '';
    const regular = ids.size ? ids.has(id) && !m.cov : true;
    return { id, code, n: (regular && T[id]?.n) || (regular ? code : ''), photo: regular ? T[id]?.photo || null : null, relief: !regular };
  });
  return out.length ? out : null;
}
Object.assign(A, {
  cxConnect: () => openCompassConnect(),
  cxConnectGo: async () => {
    const v = $('#cxSchool').value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\.compass\.education.*$/, '').replace(/[^a-z0-9-]/g, '');
    if (!v) { toast('Type your school’s Compass address first.'); return; }
    cx().school = v; save(); closeSheet(); ls.set('lyceum:cxlog', [...cxLog(), Date.now()]); openSyncProgress();
    try { await window.__TAURI__.core.invoke('compass_sync', { school: v, show: true, known: cxKnownTeachers() }); } catch (e) { toast(String(e || 'Couldn’t open Compass.')); }
  },
  cxSyncNow: () => cxSyncNow(true),
  cxShowWin: async () => { try { await window.__TAURI__.core.invoke('compass_sync', { school: cx().school, show: true, known: cxKnownTeachers() }); } catch (e) { toast(String(e || 'Couldn’t open Compass.')); } },
});
if (DESK) {
  document.documentElement.classList.add('desk');
  window.__TAURI__.event.listen('compass-data', ev => {
    cxWaiting = false;
    const d = ev.payload; if (!d || typeof d !== 'object') return;
    if (d.failed) { cx().lastErr = { at: Date.now(), why: String(d.why || 'failed').slice(0, 200) }; save(); cxProg.fail = 'Compass didn’t finish loading. Try Sync now again later.'; drawSyncProgress(); return; }
    if (d.locked || d.denied) { cx().lastErr = { at: Date.now(), why: d.locked ? 'locked' : String(d.why || 'refused').slice(0, 200) }; save(); cxProg.fail = d.locked ? 'Compass says this account is locked.' : 'Compass said no, so Lyceum stopped.'; drawSyncProgress(); ls.set('lyceum:cxpause', Date.now() + 864e5); toast(d.locked ? 'Compass says this account is locked. Lyceum won’t sync with Compass for 24 hours.' : 'Compass said no, so Lyceum will pause Compass syncing for 24 hours.'); return; }
    if ((d.errors || []).length && !(d.events || d.tasks)) ls.set('lyceum:cxpause', Date.now() + 864e5);
    const first = !cx().at;
    const go = () => { cxTakeIn(d); cxIncoming = d; cxApply(); cxProg.done = true; const showing = !!$('.syncp'); drawSyncProgress(); if (first) setTimeout(() => openPairing(d), showing ? 900 : 0); else if (!showing) toast('Compass synced'); if (d.errors?.length) toast('Some parts didn’t come across: ' + d.errors.join(', ')); };
    if (Sync.ready) go(); else { const t = setInterval(() => { if (Sync.ready) { clearInterval(t); go(); } }, 300); }
  });
  window.__TAURI__.event.listen('compass-signin', () => { cxWaiting = false; const sub = $('#syncpSub'); if (sub) sub.textContent = 'Sign in to Compass in the window that opened. Lyceum carries on once you’re in.'; else toast('Sign in to Compass in the window that opened.'); });
  // a new version of the app has installed itself in the background
  window.__TAURI__.event.listen('lyceum-update', ev => {
    const v = esc(String(ev.payload?.version || '').slice(0, 20));
    if ($('.sheet .syncp')) { toast(`Lyceum ${v} is ready. Restart the app to use it.`); return; }
    openSheet(`<div class="sh-h"><h2>Lyceum ${v} is ready</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
     <p class="muted" style="margin-top:0">A new version has downloaded and installed. Restart to start using it. Nothing you’ve done will be lost.</p>
     <div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Later</button><button class="btn acc" data-a="appRestart">Restart now</button></div>`);
  });
  A.appRestart = () => { save(); setTimeout(() => window.__TAURI__.core.invoke('restart_app').catch(() => toast('Close and reopen Lyceum to finish updating.')), 600); };
  window.__TAURI__.event.listen('compass-progress', ev => { const p = ev.payload || {}; if (!p.step) return; cxProg.steps[p.step] = { state: p.state, n: p.n }; drawSyncProgress(); });
  // No automatic syncing: Compass is only read when you press Sync now (one Compass window, one sign-in at most).
}
