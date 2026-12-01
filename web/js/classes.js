/* Lyceum class pages: one page per subject with the teacher, room, next class, attendance, tasks, results and resources.
   Teacher and room come from the timetable (Compass iCal or Compass sync) and can be typed in by hand. */

// Pull "teacher" out of a timetable event. Compass puts staff names or codes in the description or the title, e.g. "11BUS1 - B12 - SMI".
function evTeacher(e) {
  const d = (e.desc || '') + '\n' + (e.title || '');
  const m = d.match(/(?:teacher|staff|with)\s*[:\-]?\s*([A-Z][\w'.-]+(?:\s+[A-Z][\w'.-]+){0,3})/i);
  if (m) return m[1].trim();
  if (e.teacher) return e.teacher;
  return '';
}
function classInfo(sid) {
  const s = sub(sid), now = Date.now();
  const evs = EVENTS.list.filter(e => e.sub === sid && !e.allDay);
  const next = evs.filter(e => e.end > now).sort((a, b) => a.start - b.start)[0] || null;
  const count = k => { const m = {}; for (const e of evs) { const v = k(e); if (v) m[v] = (m[v] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0] || ''; };
  const week = evs.filter(e => e.start > now - 7 * 864e5 && e.start < now + 7 * 864e5);
  const cx = typeof compassFor === 'function' ? compassFor(sid) : null; // filled in by Compass sync when it's on
  return {
    s, next, evs,
    teacher: s.teacher || cx?.teacher || count(evTeacher),
    room: s.room || count(e => e.loc),
    perWeek: Math.round(week.length / 2),
    cx,
  };
}
// A teacher's photo from Compass, or a grey placeholder (relief teachers never have a photo, so Lyceum doesn't ask for one)
const tAvatar = (t, big) => t?.photo ? `<img class="tav ${big ? 'big' : ''}" src="${t.photo}" alt="">` : `<span class="tav ph ${big ? 'big' : ''}" aria-hidden="true">${ic('user', 'sm')}</span>`;
const whenLabel = ms => { const d = new Date(ms), k = K(d); const r = rel(k); return `${r === 'Today' ? 'Today' : r === 'Tomorrow' ? 'Tomorrow' : fmtShort(d)}, ${fmtT(hm(d))}`; };

function sessionCard(sid, C) {
  const ev = UI.sess && EVENTS.list.find(e => e.key === UI.sess);
  if (!ev || ev.sub !== sid) return '';
  const now = Date.now(), live = now >= ev.start && now < ev.end, past = ev.end <= now;
  const who = typeof sessionTeacher === 'function' ? sessionTeacher(ev, sid) : null;
  const t = who?.[0], relief = !!t?.relief;
  const att = ev.att ? Object.entries(ev.att).find(([k, v]) => /status|attend/i.test(k) && v != null && v !== '' && typeof v !== 'boolean') : null;
  const s = new Date(ev.start), e = new Date(ev.end);
  return `<section class="card sess ${live ? 'live' : ''}" style="${pv(sid)}">
    <div class="sess-top"><div><p class="eyebrow">${live ? 'Happening now' : past ? 'This lesson' : 'Coming up'}</p><h2>${esc(fmtLong(s))}${ev.period ? ` · Period ${esc(String(ev.period))}` : ''}</h2><p class="muted">${fmtT(hm(s))} to ${fmtT(hm(e))}</p></div><button class="iconbtn" data-a="sessClose" aria-label="Show the whole class">${ic('x', 'sm')}</button></div>
    <div class="sess-grid">
     <div class="sess-cell"><small>Room</small><b>${esc(ev.loc || C.room || '—')}</b></div>
     <div class="sess-cell sess-t">${tAvatar(relief ? null : t || (C.cx?.teachers || [])[0])}<div><small>${relief ? 'Relief teacher' : 'Teacher'}</small><b>${esc(relief ? (t.code || 'Relief teacher') : (t?.n || C.teacher || '—'))}</b>${relief && C.teacher ? `<span class="faint">Usually ${esc(C.teacher)}</span>` : ''}</div></div>
     <div class="sess-cell"><small>Your attendance</small><b>${att ? esc(String(att[1])) : past ? (ev.att?.rollMarked ? 'Roll marked' : 'Not marked yet') : '—'}</b></div>
    </div></section>`;
}
function vClass() {
  const sid = UI.cls, s = S.subjects.find(x => x.id === sid);
  if (!s) { UI.view = 'home'; return vHome(); }
  const C = classInfo(sid);
  const open = S.tasks.filter(t => t.sub === sid && !t.done).sort((a, b) => a.due.localeCompare(b.due));
  const done = S.tasks.filter(t => t.sub === sid && t.done).sort((a, b) => b.due.localeCompare(a.due)).slice(0, 5);
  const exams = S.exams.filter(e => e.sub === sid && e.date >= K(today())).sort((a, b) => a.date.localeCompare(b.date));
  const boxes = boxesOf(sid), links = s.links || [];
  const res = C.cx?.results || [], att = C.cx?.attendance;
  const avg = res.filter(r => r.pct != null).length ? Math.round(res.filter(r => r.pct != null).reduce((a, r) => a + r.pct, 0) / res.filter(r => r.pct != null).length) : null;
  const stat = (label, val, note, act = '') => `<div class="cstat"${act}><small>${label}</small><b>${val}</b>${note ? `<span>${note}</span>` : ''}</div>`;
  return `<div class="class-hero tint" style="${pv(sid)}"><div class="ch-badge">${esc(initials(s.name))}</div>
    <div class="ch-main"><p class="eyebrow">Class</p><h1>${esc(s.name)}</h1>
    <div class="ch-meta"><button class="ch-chip ch-teach" data-a="classEdit" data-id="${sid}">${(C.cx?.teachers || []).length && !s.teacher ? tAvatar(C.cx.teachers[0]) : ic('user', 'sm')}${C.teacher ? esc(C.teacher) : '<span class="faint">Add teacher</span>'}</button><button class="ch-chip" data-a="classEdit" data-id="${sid}">${ic('flag', 'sm')}${C.room ? esc(C.room) : '<span class="faint">Add room</span>'}</button>${C.perWeek ? `<span class="ch-chip plain">${ic('clock', 'sm')}${C.perWeek} classes a week</span>` : ''}</div></div>
    <button class="iconbtn" data-a="classEdit" data-id="${sid}" aria-label="Edit class">${ic('edit', 'sm')}</button></div>
   ${sessionCard(sid, C)}
   <div class="cstats">
    ${stat('Next class', C.next ? whenLabel(C.next.start) : '—', C.next ? esc(C.next.loc || '') : 'Nothing on the timetable')}
    ${stat('Attendance', att?.pct != null ? att.pct + '%' : '—', att?.pct != null ? (att.total ? `${att.present} of ${att.total} classes` : 'This year') : 'Comes from Compass sync')}
    ${stat('To do', open.length, open.length ? `Next due ${rel(open[0].due).toLowerCase()}` : 'All caught up')}
    ${stat('Average', avg != null ? avg + '%' : '—', res.length ? `${res.length} marked task${res.length > 1 ? 's' : ''}` : 'Results from Compass')}
   </div>
   <div class="cgrid">
    <section class="card"><div class="card-h"><h2>Tasks</h2><button class="link" data-a="classTask" data-sub="${sid}">Add</button></div>
     ${exams.map(examRow).join('')}${open.map(t => taskRow(t)).join('') || (exams.length ? '' : '<p class="muted csm">No tasks for this class. Nice.</p>')}
     ${done.length ? `<details class="cdone"><summary>Done recently</summary>${done.map(t => taskRow(t)).join('')}</details>` : ''}</section>
    <section class="card"><div class="card-h"><h2>Results</h2></div>
     ${res.length ? res.slice(0, 12).map(r => `<div class="cres"><div><b>${esc(r.name)}</b><small>${r.date ? fmtShort(new Date(r.date)) : ''}</small></div><span class="cres-v">${esc(r.label || '')}</span></div>`).join('')
       : '<p class="muted csm">Marks from Compass show here once Compass sync is on in the desktop app.</p>'}</section>
    <section class="card cwide"><div class="card-h"><h2>Resources</h2><button class="link" data-a="classLink" data-id="${sid}">Add a link</button></div>
     <div class="cres-grid">${boxes.map(b => `<button class="cres-card" data-a="openBox" data-id="${b.id}">${ic('note', 'sm')}<span><b>${esc(b.title || 'Untitled box')}</b><small>${topicsOf(b.id).length} page${topicsOf(b.id).length === 1 ? "" : "s"} of notes</small></span></button>`).join('')}
      ${links.map((l, i) => `<div class="cres-card"><a href="${esc(l.url)}" target="_blank" rel="noopener">${ic('link', 'sm')}<span><b>${esc(l.title || l.url)}</b><small>${esc(hostOf(l.url))}</small></span></a><button class="iconbtn sm" data-a="classUnlink" data-id="${sid}" data-i="${i}" aria-label="Remove link">${ic('x', 'sm')}</button></div>`).join('')}
      <button class="cres-card add" data-a="openHub" data-sub="${sid}">${ic('plus', 'sm')}<span><b>Open notes</b><small>All ${esc(s.name)} notes</small></span></button></div></section>
   </div>`;
}
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

function classSheet(sid) {
  const s = S.subjects.find(x => x.id === sid), C = classInfo(sid);
  openSheet(`<div class="sh-h"><h2>${esc(s.name)}</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
   <div class="field"><label class="flabel" for="clT">Teacher</label><input class="inp" id="clT" value="${esc(s.teacher || '')}" placeholder="${esc(C.teacher || 'e.g. Ms Nguyen')}"></div>
   <div class="field"><label class="flabel" for="clR">Room</label><input class="inp" id="clR" value="${esc(s.room || '')}" placeholder="${esc(C.room || 'e.g. B12')}"></div>
   <p class="faint" style="font-size:13px;margin:0 4px">Leave these empty to use what the timetable says.</p>
   <div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Cancel</button><button class="btn acc" data-a="classSave" data-id="${sid}">Save</button></div>`);
}
function classLinkSheet(sid) {
  openSheet(`<div class="sh-h"><h2>Add a link</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
   <div class="field"><label class="flabel" for="clU">Link</label><input class="inp" id="clU" type="url" placeholder="https://"></div>
   <div class="field"><label class="flabel" for="clN">Name</label><input class="inp" id="clN" placeholder="e.g. Textbook, Edrolo, Past exams"></div>
   <div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Cancel</button><button class="btn acc" data-a="classLinkGo" data-id="${sid}">Add</button></div>`);
  setTimeout(() => $('#clU')?.focus(), 50);
}
Object.assign(A, {
  openClass: el => vt(UI.view === 'class' ? 'fwd' : 'sec', () => { UI.cls = el.dataset.sub; UI.sess = null; UI.view = 'class'; navStag = true; saveUI(); render(); window.scrollTo(0, 0); }),
  // tapping a class on the timetable opens its class page, starting with that one lesson
  openSession: el => { const ev = EVENTS.list.find(e => e.key === el.dataset.key); if (!ev?.sub) return; vt('sec', () => { UI.cls = ev.sub; UI.sess = ev.key; UI.view = 'class'; navStag = true; saveUI(); render(); window.scrollTo(0, 0); }); },
  sessClose: () => { UI.sess = null; render(); },
  classTask: el => taskSheet(null, null, el.dataset.sub),
  classEdit: el => classSheet(el.dataset.id),
  classSave: el => { const s = S.subjects.find(x => x.id === el.dataset.id); s.teacher = $('#clT').value.trim().slice(0, 60); s.room = $('#clR').value.trim().slice(0, 30); save(); closeSheet(); render(); },
  classLink: el => classLinkSheet(el.dataset.id),
  classLinkGo: el => {
    let u = $('#clU').value.trim(); if (!u) return; if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    try { new URL(u); } catch { toast('That link doesn’t look right.'); return; }
    const s = S.subjects.find(x => x.id === el.dataset.id); s.links = [...(s.links || []), { url: u, title: $('#clN').value.trim().slice(0, 60) }].slice(0, 30); save(); closeSheet(); render();
  },
  classUnlink: el => { const s = S.subjects.find(x => x.id === el.dataset.id); s.links = (s.links || []).filter((_, i) => i !== Number(el.dataset.i)); save(); render(); },
});
