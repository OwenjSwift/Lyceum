/* Compass sync (in the style of Meridian), plus Results and Reports.
   Compass sits behind a bot check, so Lyceum can't sign in to it from its server. Instead the
   "Sync to Lyceum" bookmark runs on a Compass page in Swifty's own signed-in browser, reads the
   timetable and learning tasks there (read only), and hands them to this tab with postMessage.
   The pairing screen then shows what came across, with a switch for each part. */
const CX_DEF = () => ({ id: 'compass', at: 0, school: '', name: '', events: [], tasks: [], cats: [], reports: [], classes: [], teachers: {}, prefs: { timetable: '', tasks: true, results: true } });
const cx = () => (S.compass = Object.assign(CX_DEF(), S.compass || {}), S.compass.prefs = Object.assign(CX_DEF().prefs, S.compass.prefs || {}), S.compass);

/* ---------- reading what Compass sent ---------- */
const cxTime = v => { if (v == null) return null; const t = typeof v === 'number' ? v : Date.parse(v); return isFinite(t) ? t : null; };
function cxEventRows(list) {
  return (list || []).map(e => {
    const start = cxTime(e.s), end = cxTime(e.f) ?? start; if (start == null) return null;
    const parts = String(e.l || '').split(/\s+-\s+/).map(x => x.trim()).filter(Boolean);
    const i = parts.findIndex(p => p === e.t);
    const loc = (e.rooms || [])[0] || (i >= 0 && parts[i + 1] && parts[i + 1].length <= 16 ? parts[i + 1] : '');
    return { key: 'cx|' + (e.id || '') + '|' + start, title: e.t || parts[0] || 'Class', loc, desc: e.l || '', start, end: Math.max(end, start), allDay: !!e.a, kind: e.k === 1 ? 'class' : 'event', cx: true,
      staff: e.staff || null, act: e.act || null, period: e.p || null, att: e.att || null, csub: e.subj || '' };
  }).filter(Boolean).sort((a, b) => a.start - b.start);
}
const CX_STATUS = { 1: 'Not submitted', 2: 'Overdue', 3: 'Submitted', 4: 'Submitted late', 5: 'Not required' };
const cxSubmitted = t => !!t.sub || t.st === 3 || t.st === 4;
function cxMain(t) { // the one result that stands for a task: a "Total" item, else the first non-comment result
  const items = new Map((t.items || []).map(g => [g.id, g])), res = (t.res || []).map(r => ({ ...r, item: items.get(r.id) })).filter(r => r.item && !r.item.cm && r.v.length < 60);
  return res.find(r => r.item.p) || res.find(r => /total/i.test(r.item.n)) || res.find(r => /^\d/.test(r.v)) || res[0] || null;
}
function cxPercent(r) {
  if (!r) return null; const v = String(r.v).trim(); let m;
  if ((m = v.match(/^(\d+(?:\.\d+)?)\s*%$/))) return +m[1];
  if ((m = v.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/)) && +m[2]) return 100 * m[1] / m[2];
  const out = String(r.item?.n || '').match(/out of\s*(\d+(?:\.\d+)?)/i); if (out && /^\d+(\.\d+)?$/.test(v) && +out[1]) return 100 * v / out[1];
  if (/percent|%/i.test((r.item?.n || '') + ' ' + (r.item?.m || '')) && /^\d+(\.\d+)?$/.test(v) && +v <= 100) return +v;
  if (r.item?.max > 0 && /^\d+(\.\d+)?$/.test(v)) return 100 * v / r.item.max;
  return null;
}
// the task's mark as a percentage: the main result if it's a number, else another result that is one (e.g. "Performance %" beside a SAC level)
function cxPctResult(t) {
  const m = cxMain(t); if (cxPercent(m) != null) return m;
  const items = new Map((t.items || []).map(g => [g.id, g]));
  return (t.res || []).map(r => ({ ...r, item: items.get(r.id) })).find(r => r.item && !r.item.cm && cxPercent(r) != null) || null;
}
const cxMarked = () => cx().tasks.filter(t => (t.res || []).length);
const cxSubOf = cls => matchSubject({ title: cls }) || '';

/* ---------- putting it into Lyceum ---------- */
/* Compass's terms don't allow automated access, so signing in to Compass and syncing it is only on for the owner's
   own account (the server says so in /api/me). Everyone else uses the Compass calendar link and report uploads. */
const cxOn = () => !!(typeof ME !== 'undefined' && ME?.compassSync);
function useCompassTimetable() {
  const c = cx(); if (!cxOn() || c.prefs.timetable !== 'compass' || !c.events.length) return false;
  EVENTS = { link: 'compass', at: c.at, list: cxEventRows(c.events) }; recolourEvents();
  if (USER) kv.set(stateKey('events'), EVENTS);
  return true;
}
function cxMergeTasks() {
  const c = cx(); if (!c.prefs.tasks) return 0; let n = 0; const since = Date.now() - 21 * 864e5;
  for (const t of c.tasks) {
    const due = cxTime(t.due); if (due == null || due < since) continue;
    const id = 'cx' + t.id, mine = S.tasks.find(x => x.id === id), sub = cxSubOf(t.cls);
    const data = { title: t.n || 'Learning task', sub, type: 'Assignment', due: K(new Date(due)), notes: t.desc || '', source: 'compass' };
    if (mine) { const ch = Object.keys(data).some(k => mine[k] !== data[k]) || (cxSubmitted(t) && !mine.done); if (ch) { Object.assign(mine, data, { done: mine.done || cxSubmitted(t), updated: Date.now() }); n++; } }
    else { S.tasks.push({ id, done: cxSubmitted(t), created: Date.now(), updated: Date.now(), plan: null, remind: 'default', remindAt: null, ...data }); n++; }
  }
  return n;
}
function cxTakeIn(d) {
  const c = cx();
  c.at = d.at || Date.now(); c.school = d.school || c.school; c.name = d.name || c.name;
  if (Array.isArray(d.events)) c.events = d.events.slice(0, 1500);
  if (Array.isArray(d.tasks)) c.tasks = d.tasks.filter(t => { const due = cxTime(t.due) ?? cxTime(t.made); return due == null || due > Date.now() - 400 * 864e5; })
    .sort((a, b) => (cxTime(b.due) ?? cxTime(b.made) ?? 0) - (cxTime(a.due) ?? cxTime(a.made) ?? 0)).slice(0, 400).map(t => ({ ...t, desc: String(t.desc || '').slice(0, 300) }));
  if (Array.isArray(d.cats)) c.cats = d.cats;
  if (Array.isArray(d.classes)) c.classes = d.classes.slice(0, 40);
  if (Array.isArray(d.groups)) c.groups = d.groups;
  if (d.shape) c.shape = d.shape;
  if (Array.isArray(d.attendance)) c.att = d.attendance.slice(0, 40);
  if ((d.errors || []).some(e => /teacher photos/.test(e))) c.noPhotos = Date.now();
  c.lastErr = (d.errors || []).length ? { at: Date.now(), why: d.errors.join('; ').slice(0, 400) } : null; // which fields Compass sent (names only), to help fix sync problems
  if (d.teachers && typeof d.teachers === 'object') { c.teachers = { ...(c.teachers || {}) }; for (const [id, t] of Object.entries(d.teachers).slice(0, 40)) if (t && typeof t === 'object') c.teachers[id] = { n: String(t.n || '').slice(0, 60), code: String(t.code || '').slice(0, 12), photo: /^data:image\/jpeg;base64,/.test(t.photo || '') && t.photo.length < 30000 ? t.photo : null, at: t.at || Date.now() }; }
  if (!c.prefs.timetable) c.prefs.timetable = (c.events || []).length ? 'compass' : 'ical';
}
function cxApply() {
  const c = cx();
  if (!useCompassTimetable() && c.prefs.timetable === 'ical' && EVENTS.link === 'compass') { EVENTS = { link: '', at: 0, list: [] }; syncCompass(false); }
  cxMergeTasks(); save(); render();
}

/* ---------- pairing screen ---------- */
let cxIncoming = null;
function pairRows(d) {
  const c = cx(), rows = cxEventRows(d.events || c.events), classes = rows.filter(r => r.kind === 'class').length, evs = rows.length - classes;
  const tasks = d.tasks || c.tasks, soon = tasks.filter(t => { const x = cxTime(t.due); return x && x > Date.now() && x < Date.now() + 14 * 864e5 && !cxSubmitted(t); }).length;
  const marked = tasks.filter(t => (t.res || []).length).length;
  const tt = c.prefs.timetable || (S.settings.ical ? 'ical' : 'compass');
  return [
    { k: 'profile', icon: 'user', t: 'Your account', s: `${esc(d.name || c.name || 'Signed in')} · ${esc(d.school || c.school || 'Compass')}`, ok: true },
    { k: 'timetable', icon: 'cal', t: 'Timetable', s: d.events || c.events.length ? `${classes} classes and ${evs} events, next 10 weeks` : 'Nothing came across', ok: !!rows.length,
      ctl: `<div class="seg pair-seg" role="group" aria-label="Timetable source"><button class="${tt === 'compass' ? 'on' : ''}" data-a="cxTT" data-v="compass">Compass</button><button class="${tt === 'ical' ? 'on' : ''}" data-a="cxTT" data-v="ical" ${S.settings.ical ? '' : 'disabled title="Add an iCal link in Settings first"'}>iCal link</button></div>` },
    { k: 'tasks', icon: 'check', t: 'Learning tasks', s: `${tasks.length} tasks · ${soon} due in the next 2 weeks`, ok: !!tasks.length, ctl: `<button class="toggle ${c.prefs.tasks ? 'on' : ''}" data-a="cxPref" data-k="tasks" aria-label="Add learning tasks to my Tasks"></button>`, note: 'Adds them to Tasks, with reminders' },
    { k: 'results', icon: 'chart', t: 'Results', s: `${marked} marked task${marked === 1 ? '' : 's'}`, ok: !!marked, ctl: `<button class="toggle ${c.prefs.results ? 'on' : ''}" data-a="cxPref" data-k="results" aria-label="Show results"></button>` },
    { k: 'reports', icon: 'file', t: 'Reports', s: c.reports.length ? `${c.reports.length} report${c.reports.length === 1 ? '' : 's'} saved` : 'Add the ZIP from Compass’s “Download All Semester Reports”', ok: !!c.reports.length, ctl: `<button class="btn sm" data-a="cxReportPick">${c.reports.length ? 'Add more' : 'Add ZIP'}</button>` },
    { k: 'attendance', icon: 'clock', t: 'Attendance', s: (c.att || []).length ? `${c.att.length} subjects this year` : 'Comes with the next sync in Lyceum 1.3', ok: !!(c.att || []).length },
    { k: 'teachers', icon: 'user', t: 'Classes and teachers', s: (c.classes || []).length ? `${c.classes.length} classes · ${Object.keys(c.teachers || {}).length} teachers` : 'Nothing came across yet', ok: !!(c.classes || []).length },
  ];
}
function openPairing(d) {
  d = d || {};
  const rows = pairRows(d), live = !!d.at;
  openSheet(`<div class="pair">
   <div class="pair-h"><div class="pair-logos"><span class="pl-a">C</span><span class="pair-line"><i></i></span><span class="pl-b">${LOGO}</span></div>
    <h2>${live ? 'Compass is connected' : 'Compass sync'}</h2><p class="muted">${live ? 'Here’s what came across. Choose what Lyceum uses.' : cx().at ? `Last synced ${ago(cx().at)}. Choose what Lyceum uses.` : 'Nothing synced yet. Connect Compass in the Lyceum desktop app.'}</p></div>
   <div class="pair-list">${rows.map((r, i) => `<div class="pair-row ${r.off ? 'off' : ''}" style="--d:${i * 90}ms"><span class="pair-ic">${ic(r.icon, 'sm')}</span><div class="pair-tx"><b>${r.t}</b><small>${r.s}</small>${r.note ? `<small class="faint">${r.note}</small>` : ''}</div><span class="pair-st ${r.ok ? 'ok' : ''}">${r.ok ? ic('check', 'sm') : ''}</span>${r.ctl ? `<div class="pair-ctl">${r.ctl}</div>` : ''}</div>`).join('')}</div>
   <input type="file" id="cxFile" accept=".zip,application/zip,application/pdf" multiple hidden>
   <div class="sh-foot"><span class="grow"></span><button class="btn acc" data-a="cxDone">${live ? 'Save' : 'Done'}</button></div></div>`, true);
  const inp = $('#cxFile'); if (inp) inp.onchange = () => { const f = [...inp.files]; inp.value = ''; cxImportReports(f).then(() => { if ($('.pair')) openPairing(cxIncoming || {}); }); };
}

/* ---------- receiving from the bookmark ---------- */
const fromCompass = origin => /^https:\/\/[\w-]+\.compass\.education$/i.test(origin);
window.addEventListener('message', e => {
  if (!fromCompass(e.origin) || !e.data) return;
  if (e.data.schoolifyHello) { e.source?.postMessage({ schoolify: 'ready' }, e.origin); return; }
  if (e.data.schoolifyCompass) {
    const d = e.data.schoolifyCompass; if (typeof d !== 'object') return;
    const go = () => { cxTakeIn(d); cxIncoming = d; cxApply(); openPairing(d); if (d.errors?.length) toast('Some parts didn’t come across: ' + d.errors.join(', ')); };
    if (Sync.ready) go(); else { const t = setInterval(() => { if (Sync.ready) { clearInterval(t); go(); } }, 300); }
  }
});
if (new URLSearchParams(location.search).get('compass') === '1') history.replaceState(null, '', location.pathname);

/* ---------- reports: a ZIP of PDFs, or single PDFs ---------- */
async function unzip(file) { // a small ZIP reader: stored and deflated entries
  const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer); let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('That isn’t a ZIP file.');
  const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true); const out = [];
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nlen)); p += 46 + nlen + xlen + clen;
    if (name.endsWith('/') || !/\.pdf$/i.test(name) || /__MACOSX/.test(name)) continue;
    const ds = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), raw = buf.subarray(ds, ds + csize);
    let data;
    if (method === 0) data = raw;
    else if (method === 8) data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    else continue;
    out.push(new File([data], name.split('/').pop(), { type: 'application/pdf' }));
  }
  return out;
}
const reportLabel = name => { const n = name.replace(/\.pdf$/i, '').replace(/[_]+/g, ' '); const y = n.match(/\b(20\d\d)\b/)?.[1]; const s = n.match(/\b(?:semester|sem|s)\s*([12])\b/i)?.[1]; return { title: y || s ? [s ? `Semester ${s}` : '', y || ''].filter(Boolean).join(', ') : n.slice(0, 60), sub: n.slice(0, 90), y: +y || 0, s: +s || 0 }; };
async function cxImportReports(files) {
  if (!files.length) return; if (!navigator.onLine) { toast('Connect to the internet to add reports.'); return; }
  if (!(await canUpload())) return;
  const c = cx(); let pdfs = [];
  try { for (const f of files) { if (/\.zip$/i.test(f.name) || f.type === 'application/zip') pdfs.push(...await unzip(f)); else if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') pdfs.push(f); } }
  catch (e) { toast(e.message || 'Couldn’t open that file.'); return; }
  if (!pdfs.length) { toast('No PDF reports in that file.'); return; }
  let added = 0;
  for (const f of pdfs) {
    if (c.reports.some(r => r.name === f.name && r.size === f.size)) continue;
    toast(`Saving ${f.name}…`);
    try { const path = await uploadAttachment('reports', f); const l = reportLabel(f.name); c.reports.push({ id: 'r' + uid(), name: f.name, size: f.size, path, added: Date.now(), title: l.title, y: l.y, s: l.s }); added++; } catch (e) { if (e.code === 'drive_off') return; toast(driveMine() && e.message ? `${f.name}: ${e.message}` : `Couldn’t save ${f.name}`); }
  }
  save(); if (UI.view === 'results') render(); toast(added ? `${added} report${added === 1 ? '' : 's'} added` : 'Those reports are already here');
}

/* ---------- Results view: see results.js ---------- */
function fmtD(d) { return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); }
after.results = () => { const inp = $('#cxFile'); if (inp) inp.onchange = () => { const f = [...inp.files]; inp.value = ''; cxImportReports(f); }; };

/* ---------- Settings section ---------- */
function compassSyncSection() {
  if (!cxOn()) return '';
  const c = cx(), bm = typeof COMPASS_BM === 'string' ? 'javascript:' + encodeURIComponent(COMPASS_BM.replace(/__APP__/g, location.origin)) : '#';
  return `<section id="compasssync"><h2>Compass sync</h2><div class="list">
   <div class="li"><span class="avatar">C</span><div class="lt">${c.at ? `Synced ${ago(c.at)}` : 'Not synced yet'}<small>${c.at ? `${c.tasks.length} learning tasks · ${cxEventRows(c.events).length} timetable items · timetable from ${c.prefs.timetable === 'compass' ? 'Compass' : 'your iCal link'}` : 'Brings in your timetable, learning tasks and results.'}</small></div><button class="btn" data-a="cxPair">Review</button></div>
   <div class="pad bm-pad"><p class="muted sec-note" style="margin:0 0 10px">Compass only lets your own signed-in browser read your things, so syncing runs from a bookmark. Set it up once:</p>
    <ol class="nsteps"><li>Drag this button to your bookmarks bar: <a class="bm-btn" href="${bm}" onclick="event.preventDefault();toast('Drag it to your bookmarks bar instead of clicking it')" draggable="true">${ic('spark', 'sm')}Sync to Lyceum</a></li>
    <li>Open Compass and press that bookmark. A Lyceum tab opens and shows what came across.</li></ol>
    <button class="btn ghost" data-a="cxCopyBm" style="padding-left:0">Copy the bookmark instead (for iPhone)</button></div>
  </div></section>`;
}
Object.assign(A, {
  cxPair: () => openPairing(cxIncoming || {}),
  cxTT: el => { if (el.disabled) return; cx().prefs.timetable = el.dataset.v; cxApply(); openPairing(cxIncoming || {}); },
  cxPref: el => { const c = cx(); c.prefs[el.dataset.k] = !c.prefs[el.dataset.k]; el.classList.toggle('on', c.prefs[el.dataset.k]); if (el.dataset.k === 'tasks' && c.prefs.tasks) cxMergeTasks(); save(); },
  cxDone: () => { closeSheet(); render(); if (cxIncoming && window.opener) { toast('Saved. You can close this tab.'); } cxIncoming = null; },
  cxReportPick: () => $('#cxFile')?.click(),
  resTab: el => { UI.resTab = el.dataset.v; saveUI(); render(); },
  resOpen: el => { const id = +el.dataset.id || el.dataset.id; UI.resOpen = UI.resOpen === id ? null : id; render(); },
  cxCopyBm: async () => { try { await navigator.clipboard.writeText('javascript:' + encodeURIComponent(COMPASS_BM.replace(/__APP__/g, location.origin))); toast('Copied. On iPhone: bookmark any page, edit it, and paste this as its address.'); } catch { toast('Couldn’t copy. Long-press the button instead.'); } },
});
// keep the Compass timetable in place after a reload or a change from another device
setTimeout(function cxBoot() { if (!Sync.ready) { setTimeout(cxBoot, 400); return; } if (useCompassTimetable() && UI.view !== 'notes') render(); }, 200);
