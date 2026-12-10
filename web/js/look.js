'use strict';
/* Lyceum 3: the new shell (a folding sidebar or a top bar), Home's Today panel, Customise, search and What's new.
   Everything here reads S.settings.look, so Settings > Customise changes the whole app at once. */

const NIC = {
  home: '<svg class="ic" data-i="home" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path class="door" d="M10 20v-4.5h4V20"/></svg>',
  cal: '<svg class="ic" data-i="cal" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16"/><path class="rings" d="M8.5 3.5v4M15.5 3.5v4"/><circle class="dt" cx="12" cy="15" r="1.3" fill="currentColor" stroke="none"/></svg>',
  check: '<svg class="ic" data-i="tasks" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path class="ck" pathLength="1" d="m8.6 12.2 2.4 2.4 4.6-4.9"/></svg>',
  note: '<svg class="ic" data-i="notes" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M14 3.5V8h4"/><path class="ln" pathLength="1" d="M8.5 12h7"/><path class="ln ln2" pathLength="1" d="M8.5 15.5h5"/></svg>',
  study: '<svg class="ic" data-i="study" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7"/><path d="M10 3.5h4M12 3.5v3"/><path class="hand" d="M12 13.5V9.5"/></svg>',
  chart: '<svg class="ic" data-i="results" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="bar" d="M6 20v-6"/><path class="bar b2" d="M12 20V8"/><path class="bar b3" d="M18 20v-9"/></svg>',
  file: '<svg class="ic" data-i="notes" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M14 3.5V8h4"/><path class="ln" pathLength="1" d="M8.5 12h7"/><path class="ln ln2" pathLength="1" d="M8.5 15.5h5"/></svg>',
  prefs: '<svg class="ic" data-i="prefs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h16M4 16h16"/><circle class="k1" cx="9" cy="8" r="2.3" fill="var(--knob-bg,var(--bg))"/><circle class="k2" cx="15" cy="16" r="2.3" fill="var(--knob-bg,var(--bg))"/></svg>',
  search: '<svg class="ic" data-i="search" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M15.5 15.5 20 20"/></svg>',
  panel: '<svg class="ic pnl" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="3"/><path d="M9.5 5v14"/></svg>',
  book: '<svg class="ic" data-i="book" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6.5C10.3 5.2 7.9 4.5 4.5 4.5v13c3.4 0 5.8.7 7.5 2 1.7-1.3 4.1-2 7.5-2v-13c-3.4 0-5.8.7-7.5 2z"/><path d="M12 6.5v13"/></svg>',
  gauge: '<svg class="ic" data-i="admin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 17a8 8 0 1 1 15 0"/><path class="ndl" d="M12 15.5 15.5 10"/><circle cx="12" cy="15.5" r="1.4" fill="currentColor" stroke="none"/></svg>',
  chev: '<svg class="ic cv" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9.5 6 6 6-6 6"/></svg>',
  tick: '<svg class="ic tk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5.5 12.5 4 4 9-9.5"/></svg>',
  due: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="m8.6 12.2 2.4 2.4 4.6-4.9"/></svg>',
  flag: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 21V4M6 4.5h11l-2.2 3.8L17 12H6"/></svg>',
};
const MODK = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl ';
const LK = () => (S.settings && S.settings.look) || DEF_SET.look;
const SHELL = Object.assign({ rail: false, subs: true }, ls.get('lyceum:shell', {})); // folded sidebar and open subjects: this device only
const saveShell = () => ls.set('lyceum:shell', SHELL);
const calmMotion = () => LK().motion === 'calm' || matchMedia('(prefers-reduced-motion: reduce)').matches;
function applyLook() {
  const r = document.documentElement, L = LK();
  r.dataset.nav = L.nav; r.dataset.font = L.font; r.dataset.surface = L.surface; r.dataset.calstyle = L.cal;
  r.classList.toggle('rail', !!SHELL.rail); r.classList.toggle('rm', L.motion === 'calm');
}

/* ---------- shell ---------- */
const navList = () => [['brief', 'Morning brief', 'sun'], ...VIEWS, ['compare', 'Compare', 'users'], ['results', cxOn() ? 'Results' : 'Reports', cxOn() ? 'chart' : 'file'], ...(ME?.admin ? [['admin', 'Admin', 'gauge']] : [])];
function renderShell() {
  applyLook();
  const subs = sortedSubjects(), open = S.tasks.filter(t => !t.done).length, here = v => UI.view === v || (v === 'notes' && UI.view === 'notes');
  const navBtn = ([v, l, i], cls) => `<button class="${cls} ${here(v) ? 'on' : ''}" data-a="nav" data-v="${v}" data-tip="${l}"${here(v) ? ' aria-current="page"' : ''}>${NIC[i] || ic(i)}<span class="lb">${l}</span>${cls === 'snav' && v === 'tasks' && open ? `<span class="cnt lb num">${open}</span>` : ''}</button>`;
  $('#side').innerHTML = `<span class="sglide" id="sglide" style="${moveGlide.last || 'opacity:0'}"></span><span class="shover" id="shover"></span>
   <div class="brand"><button class="slogo" data-a="railTog" data-tip="Open the sidebar" aria-label="Open the sidebar"><span class="lg">${LOGO}</span>${NIC.panel}</button><span class="lb bname">Lyceum</span><span class="syncdot lb" id="syncdot" aria-hidden="true"></span><button class="ib cl lb" data-a="railTog" aria-label="Fold the sidebar" title="Fold the sidebar">${NIC.panel}</button></div>
   <button class="sbox" data-a="search" data-tip="Search" aria-label="Search">${NIC.search}<span class="lb">Search</span><kbd class="lb">${MODK}K</kbd></button>
   <button class="snav newb" data-a="addTask" data-tip="New task"><span class="plc">${ic('plus')}</span><span class="lb">New task</span></button>
   ${navList().map(n => navBtn(n, 'snav')).join('')}
   ${subs.length ? `<div class="sgrp ${SHELL.subs ? 'open' : ''}"><button class="snav sh" data-a="subsTog" aria-expanded="${!!SHELL.subs}" data-tip="Subjects">${NIC.book}<span class="lb">Subjects</span><span class="cnt lb num">${subs.length}</span>${NIC.chev}</button><div class="kids"><div>${subs.map(s => `<button class="side-sub ${UI.view === 'class' && UI.cls === s.id ? 'on' : ''}" data-a="openClass" data-sub="${s.id}" style="${pv(s.id)}"${SHELL.subs ? '' : ' tabindex="-1"'}><i></i><span>${esc(s.name)}</span></button>`).join('')}</div></div></div>` : `<button class="side-sub faint lb" data-a="nav" data-v="prefs">Add subjects in Settings</button>`}
   <div class="grow"></div>
   <button class="upn" id="upn" hidden></button>
   ${navBtn(['prefs', 'Settings', 'prefs'], 'snav')}
   <div class="side-foot lb"><span>© ${new Date().getFullYear()} Swifty</span><span>Lyceum ${APP_VERSION}</span></div>`;
  const tb = $('#topbar');
  if (tb) tb.innerHTML = `<button class="tb-brand" data-a="nav" data-v="home" aria-label="Lyceum, go to Home">${LOGO}<span>Lyceum</span></button>
   <nav class="tnav" aria-label="Sections"><span class="tglide" id="tglide" style="${moveTGlide.last || 'opacity:0'}"></span>${navList().filter(n => n[0] !== 'admin').map(n => navBtn(n, 'tnb')).join('')}</nav>
   <div class="tb-r"><button class="tb-s" data-a="search" aria-label="Search (${MODK.trim()} K)">${NIC.search}<span class="tsl">Search</span><kbd>${MODK}K</kbd></button>${subs.length ? `<button class="ib tb-subs" data-a="subsMenu" aria-label="Subjects" title="Subjects">${NIC.book}</button>` : ''}<button class="btn acc" data-a="addTask">${ic('plus')}New task</button>${ME?.admin ? `<button class="ib ${UI.view === 'admin' ? 'on' : ''}" data-a="nav" data-v="admin" aria-label="Admin" title="Admin">${NIC.gauge}</button>` : ''}<button class="ib ${UI.view === 'prefs' ? 'on' : ''}" data-a="nav" data-v="prefs" aria-label="Settings" title="Settings">${NIC.prefs}</button></div>`;
  $('#tabbar').innerHTML = `<div class="tabs glass"><span class="pill" id="pill" style="${movePill.last || ''}"></span>${VIEWS.map(([v, l, i]) => `<button class="tab ${UI.view === v ? 'on' : ''}" data-a="nav" data-v="${v}" aria-label="${l}">${NIC[i] || ic(i)}<span>${l}</span></button>`).join('')}</div><button class="fab glass" data-a="fab" aria-label="Add">${ic('plus')}</button>`;
  requestAnimationFrame(() => { movePill(); moveGlide(); moveTGlide(); }); updateSyncDot(); tickUpNext();
}
// The highlight slides from the old section to the new one; a fainter one follows the mouse.
function moveGlide() {
  const g = $('#sglide'); if (!g) return;
  const b = $$('.side .snav.on, .side .side-sub.on').find(x => x.offsetHeight && (!x.classList.contains('side-sub') || SHELL.subs));
  if (!b) { g.style.opacity = 0; moveGlide.last = ''; return; }
  const st = `opacity:1;height:${b.offsetHeight}px;transform:translateY(${b.offsetTop}px)`; g.setAttribute('style', st); moveGlide.last = st;
}
function moveTGlide() {
  const g = $('#tglide'), b = $('.tnb.on'); if (!g) return;
  if (!b) { g.style.opacity = 0; moveTGlide.last = ''; return; }
  const st = `opacity:1;width:${b.offsetWidth}px;transform:translateX(${b.offsetLeft}px)`; g.setAttribute('style', st); moveTGlide.last = st;
}
(() => {
  const side = document.getElementById('side'); if (!side) return;
  side.addEventListener('mouseover', e => { const h = $('#shover'), t = e.target.closest('.snav:not(.on),.side-sub:not(.on)'); if (!h) return; if (!t || t.classList.contains('newb')) { h.classList.remove('on'); return; } h.style.height = t.offsetHeight + 'px'; h.style.transform = `translateY(${t.offsetTop}px)`; h.classList.add('on'); });
  side.addEventListener('mouseleave', () => $('#shover')?.classList.remove('on'));
  addEventListener('scroll', () => $('#topbar')?.classList.toggle('scr', scrollY > 8), { passive: true });
  addEventListener('resize', () => { moveGlide(); moveTGlide(); });
})();

/* the "Up next" card at the bottom of the sidebar */
function nowAndNext() {
  const now = Date.now(), list = EVENTS.list.filter(e => !e.allDay && e.end > now && e.kind !== 'event' && diffD(new Date(e.start), today()) < 7).sort((a, b) => a.start - b.start);
  return { cur: list.find(e => e.start <= now), next: list.find(e => e.start > now) };
}
function tickUpNext() {
  const u = $('#upn'); if (!u) return;
  const { cur, next } = nowAndNext(), e = cur || next;
  if (!e || (typeof yearDone === 'function' && BF().holiday !== 'off' && yearDone())) { u.hidden = true; return; }
  const now = Date.now(), live = e === cur, mins = Math.ceil(((live ? e.end : e.start) - now) / 6e4);
  const when = live ? `Now, until ${fmtT(hm(new Date(e.end))).replace(' ', '')}` : diffD(new Date(e.start), today()) ? `${rel(K(new Date(e.start)))}, ${fmtT(hm(new Date(e.start)))}` : mins < 60 ? `In ${mins} min` : `Next at ${fmtT(hm(new Date(e.start)))}`;
  const p = live ? (now - e.start) / (e.end - e.start) : 0;
  u.hidden = false; u.setAttribute('style', pv(e.sub));
  if (e.sub) { u.dataset.a = 'openSession'; u.dataset.key = e.key || ''; } else delete u.dataset.a;
  u.setAttribute('aria-label', `${evName(e)}. ${when}`);
  u.innerHTML = `<small>${esc(when)}</small><b>${esc(evName(e))}</b>${live ? `<small>${e.loc ? esc(e.loc) + ', ' : ''}${mins} min left</small><span class="ub"><i style="width:${(p * 100).toFixed(1)}%"></i></span>` : e.loc ? `<small>${esc(e.loc)}</small>` : ''}`;
}

/* ---------- Home: the Today panel (day tabs, a bar through the day, classes that open up) or the classic rail ---------- */
const mOf = ms => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes(); };
function railItems(k) {
  const cls = classesOn(k).slice().sort((a, b) => a.start - b.start); if (!cls.length) return [];
  const out = [];
  cls.forEach((c, i) => {
    const prev = cls[i - 1];
    if (prev && c.start - prev.end >= 10 * 6e4) out.push({ k: 'b', s: mOf(prev.end), e: mOf(c.start), n: (c.start - prev.end) / 6e4 >= 35 ? 'Lunch' : 'Recess' });
    out.push({ k: 'c', s: mOf(c.start), e: Math.max(mOf(c.start) + 1, mOf(c.end)), c });
  });
  return out;
}
const hmm = m => `${Math.floor(m / 60) % 12 || 12}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
function teacherOf(c) { const t = (c.desc || '').split('\n').map(s => s.trim()).filter(Boolean)[0] || ''; const m = t.match(/teacher[s]?:?\s*(.+)/i); return m ? m[1].slice(0, 30) : ''; }
function perDetail(c) {
  const sid = c.sub, ts = sid ? S.tasks.filter(t => t.sub === sid && !t.done).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 2) : [];
  const ex = sid ? S.exams.filter(e => e.sub === sid && diffD(P(e.date), today()) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0] : null;
  return (ts.length ? ts.map(t => `<span class="row">${NIC.due}<span>${esc(t.title)}, due ${/^(Today|Tomorrow|Yesterday)$/.test(rel(t.due)) ? rel(t.due).toLowerCase() : rel(t.due)}</span></span>`).join('') : `<span class="row">${NIC.due}<span>Nothing due for this class</span></span>`) +
    (ex ? `<span class="row">${NIC.flag}<span>${esc(ex.kind)} on ${rel(ex.date)}</span></span>` : '') +
    `<span class="row acts">${sid ? `<button class="link" data-a="openSession" data-key="${esc(c.key || '')}">Open class</button><button class="link" data-a="addTask" data-sub="${sid}">Add a task</button>` : `<button class="link" data-a="nav" data-v="prefs" data-scroll="classes">Link this class to a subject</button>`}</span>`;
}
function railHTML(k) {
  const items = railItems(k);
  if (!items.length) return '';
  return `<ol class="rail" id="rail" data-k="${k}"><span class="fill"></span><span class="nowdot" aria-hidden="true"></span>${items.map((x, i) => {
    if (x.k === 'b') return `<li class="brk" data-s="${x.s}" data-e="${x.e}" data-n="${x.n}" style="--i:${i}"><span class="tm num">${hmm(x.s)}</span><span class="node"></span><span>${x.n}</span></li>`;
    const c = x.c, tch = teacherOf(c), meta = [c.loc, tch].filter(Boolean), id = 'px' + i;
    return `<li class="per" data-s="${x.s}" data-e="${x.e}" style="${pv(c.sub)};--i:${i}"><span class="tm num"><b>${hmm(x.s)}</b><small>${hmm(x.e)}</small></span><span class="node"></span><div class="pc"><button class="pb" data-a="perTog" aria-expanded="false" aria-controls="${id}"><span class="pn"><i></i>${esc(evName(c))}</span>${meta.length ? `<span class="pm">${meta.map(m => `<span>${esc(m)}</span>`).join('')}</span>` : ''}<span class="prog"><span><i></i></span><b class="left"></b></span></button><div class="px" id="${id}"><div><div class="pxi">${perDetail(c)}</div></div></div></div></li>`;
  }).join('')}</ol>`;
}
function stripHTML(k) {
  const items = railItems(k); if (!items.length) return '';
  return `<div class="dsw"><div class="dstrip" id="dstrip" data-k="${k}">${items.map(x => x.k === 'b' ? `<span class="sg bk" style="flex:${x.e - x.s}" data-s="${x.s}" data-e="${x.e}" title="${x.n}"><i></i></span>` : `<button class="sg" style="${pv(x.c.sub)};flex:${x.e - x.s}" data-s="${x.s}" data-e="${x.e}" data-a="perJump" aria-label="${esc(evName(x.c))}, ${hmm(x.s)} to ${hmm(x.e)}"><i></i></button>`).join('')}<span class="dmark" id="dmark"></span></div><div class="dlab num"><span>${hmm(items[0].s)}</span><span id="dleft"></span><span>${hmm(items[items.length - 1].e)}</span></div></div>`;
}
function homeDays() {
  const t = today(), dw = t.getDay(), mon = dw === 0 || dw === 6 ? nextMon(t) : weekStart(t);
  const days = [0, 1, 2, 3, 4].map(i => addD(mon, i)), tk = K(t);
  if (!UI.hday || !days.some(d => K(d) === UI.hday)) UI.hday = days.some(d => K(d) === tk) ? tk : K(days[0]);
  return days;
}
function dayExtras(k) {
  const ex = examsOn(k), ad = allDayOn(k);
  return (ad.length ? ad.map(e => `<div class="allday">${ic('flag', 'sm')}<span>${esc(e.title)}</span></div>`).join('') : '') + (ex.length ? `<div class="tday-ex">${ex.map(examRow).join('')}</div>` : '');
}
function emptyDay(k) {
  const d = P(k), we = d.getDay() % 6 === 0;
  if (!S.settings.ical) return `<button class="hint" data-a="nav" data-v="prefs" data-scroll="compass">${ic('link', 'sm')}<span>Add your Compass timetable to see your classes here</span>${ic('chevR', 'sm')}</button>`;
  return `<div class="nosch">${ic(we ? 'sun' : 'coffee')}<span>${we ? 'It’s the weekend.' : 'No classes on this day.'}</span></div>`;
}
function tdayBody(k) {
  const tk = K(today()), d = P(k), nc = classesOn(k).length, nd = S.tasks.filter(t => !t.done && t.due === k).length + examsOn(k).length;
  const r = k === tk ? 'Today' : rel(k);
  return { head: `<h2>${r}${k !== tk ? `<span class="faint">, ${d.getDate()} ${MONS[d.getMonth()]}</span>` : ''}</h2><p>${nc ? `${nc} class${nc > 1 ? 'es' : ''}` : 'No classes'}${nd ? `, ${nd} due` : ''}</p>`, body: dayExtras(k) + stripHTML(k) + `<div class="rwrap">${railHTML(k) || emptyDay(k)}</div>` };
}
CARD.today = function (size) {
  const t = today(), k = K(t), L = LK();
  if (size === 'small') {
    const { cur, next } = nowAndNext(), e = cur || next, due = S.tasks.filter(x => !x.done && x.due === k).length;
    return `<div class="card-h"><h2>${DOWS[t.getDay()]}</h2><button class="link" data-a="nav" data-v="calendar">Open</button></div><div class="bignum num">${t.getDate()}</div>
      ${e ? `<div class="mini" style="${pv(e.sub)}"><span class="dot"></span><span>${esc(evName(e))}</span></div><div class="faint mini-sub">${e === cur ? 'Now' : (diffD(new Date(e.start), t) ? rel(K(new Date(e.start))) + ', ' : '') + fmtT(hm(new Date(e.start)))}${e.loc ? ', ' + esc(e.loc) : ''}</div>` : `<div class="faint mini-sub">${due ? `${due} due today` : 'Nothing else today'}</div>`}`;
  }
  if (L.home === 'rail') {
    const has = classesOn(k).length;
    return `<div class="card-h"><h2>Today</h2><button class="link" data-a="nav" data-v="calendar">Calendar</button></div>${dayExtras(k)}${has ? `<div class="rwrap flat">${railHTML(k)}</div>` : agendaHTML(k, LIMIT[size])}`;
  }
  const days = homeDays(), b = tdayBody(UI.hday), tk = K(t);
  return `<div class="tdh"><div id="tdh">${b.head}</div><div class="seg dtabs" id="dtabs" role="group" aria-label="Day"><span class="th"></span>${days.map(x => `<button data-a="hday" data-k="${K(x)}" aria-pressed="${K(x) === UI.hday}" class="${K(x) === tk ? 'istoday' : ''}"><span>${DOWS[x.getDay()]}</span><small class="num">${x.getDate()}</small></button>`).join('')}</div></div><div id="tdb">${b.body}</div>`;
};
// the Today card fills its card edge to edge when it's the panel
const todayPanel = () => LK().home !== 'rail';

const dayMins = (k, mins) => { const tk = K(today()); return k < tk ? 1e4 : k > tk ? -1 : mins; };
function tickRail(m0) {
  const rail = $('#rail'); if (!rail) return;
  const mins = dayMins(rail.dataset.k, m0); rail.classList.toggle('notoday', rail.dataset.k !== K(today()));
  let ny = null;
  $$('#rail>li').forEach(li => {
    const s = +li.dataset.s, e = +li.dataset.e, st = mins >= e ? 'past' : mins >= s ? 'now' : 'soon';
    li.classList.remove('past', 'now', 'soon'); li.classList.add(st);
    if (st === 'now') {
      const pc = (mins - s) / (e - s), isP = li.classList.contains('per'), off = isP ? 22 : li.offsetHeight / 2;
      ny = li.offsetTop + (isP ? off + pc * Math.max(0, li.querySelector('.pb').offsetHeight - off - 14) : off);
      const l = li.querySelector('.left'); if (l) l.textContent = `${Math.ceil(e - mins)} min left`;
      const p = li.querySelector('.prog i'); if (p) p.style.width = (pc * 100).toFixed(1) + '%';
    }
    if (li.classList.contains('brk')) li.lastElementChild.textContent = st === 'now' ? `${li.dataset.n}, ${Math.ceil(e - mins)} min left` : li.dataset.n;
  });
  const lis = $$('#rail>li');
  if (ny === null && lis.length) { const f = lis[0], l = lis[lis.length - 1]; ny = mins < +f.dataset.s ? f.offsetTop + 22 : l.offsetTop + l.offsetHeight - 22; }
  rail.style.setProperty('--ny', ny + 'px');
}
function tickStrip(m0) {
  const st = $('#dstrip'); if (!st) return;
  const mins = dayMins(st.dataset.k, m0), sg = $$('.sg', st), a = +sg[0].dataset.s, b = +sg[sg.length - 1].dataset.e;
  sg.forEach(x => { const s = +x.dataset.s, e = +x.dataset.e; x.querySelector('i').style.width = (Math.max(0, Math.min(1, (mins - s) / (e - s))) * 100).toFixed(1) + '%'; });
  const mk = $('#dmark'), lf = $('#dleft');
  if (mins > a && mins < b) {
    let x = 0; for (const g of sg) { const s = +g.dataset.s, e = +g.dataset.e; if (mins < e) { x = g.offsetLeft + (mins - s) / (e - s) * g.offsetWidth; break; } }
    mk.style.opacity = 1; mk.style.left = x + 'px';
    const left = b - mins, pc = Math.round((mins - a) / (b - a) * 100);
    lf.innerHTML = `<b>${pc}% through the day</b>, ${Math.floor(left / 60) ? Math.floor(left / 60) + 'h ' : ''}${Math.round(left % 60)}m to go`;
  } else { mk.style.opacity = 0; lf.textContent = mins >= b ? 'School day finished' : st.dataset.k === K(today()) ? 'School starts soon' : ''; }
}
function tickHome() { const d = new Date(), mins = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; tickRail(mins); tickStrip(mins); }
setInterval(() => { if (!Sync.ready || !S.settings?.onboarded) return; tickUpNext(); if (UI.view === 'home') tickHome(); }, 15000);

// sliding thumb for segmented controls that use aria-pressed
function placeThumb(seg, animate) {
  const t = seg.querySelector(':scope>.th'), b = seg.querySelector('[aria-pressed=true]'); if (!t || !b) return;
  if (!animate) seg.classList.remove('ready');
  t.style.width = b.offsetWidth + 'px'; t.style.transform = `translateX(${b.offsetLeft}px)`;
  if (!animate) requestAnimationFrame(() => requestAnimationFrame(() => seg.classList.add('ready')));
}
const afterHomeBase = after.home;
after.home = () => {
  afterHomeBase?.();
  $$('.seg .th').forEach(t => placeThumb(t.parentElement, false));
  tickHome(); requestAnimationFrame(tickHome);
  const tc = $('.hc[data-card="today"]'); if (tc) tc.classList.toggle('tpanel', todayPanel() && !tc.classList.contains('small'));
  if (!tickHome.booted) { tickHome.booted = true; $('.hgrid')?.classList.add('boot'); setTimeout(() => $('.hgrid')?.classList.remove('boot'), 1800); }
};

Object.assign(A, {
  railTog: () => {
    const go2 = () => { SHELL.rail = !SHELL.rail; saveShell(); applyLook(); setTimeout(moveGlide, 30); };
    if (!calmMotion() && document.startViewTransition) { document.documentElement.dataset.vt = 'rail'; const t = document.startViewTransition(go2); t.finished.finally(() => delete document.documentElement.dataset.vt); } else go2();
    setTimeout(() => { moveGlide(); window.dispatchEvent(new Event('resize')); }, 600);
  },
  subsTog: el => {
    SHELL.subs = !SHELL.subs; saveShell();
    const g = el.closest('.sgrp'); g.classList.toggle('open', SHELL.subs); el.setAttribute('aria-expanded', SHELL.subs);
    $$('.side-sub', g).forEach(b => b.tabIndex = SHELL.subs ? 0 : -1);
    setTimeout(moveGlide, 460); moveGlide();
  },
  subsMenu: el => {
    let m = $('#subsmenu'); if (m) { m.remove(); return; }
    m = document.createElement('div'); m.id = 'subsmenu'; m.className = 'menu pop'; m.setAttribute('role', 'menu');
    m.innerHTML = sortedSubjects().map(s => `<button role="menuitem" class="side-sub" data-a="openClass" data-sub="${s.id}" style="${pv(s.id)}"><i></i><span>${esc(s.name)}</span></button>`).join('');
    document.body.appendChild(m); const r = el.getBoundingClientRect();
    m.style.top = r.bottom + 8 + 'px'; m.style.right = Math.max(12, innerWidth - r.right) + 'px';
    setTimeout(() => document.addEventListener('click', function off(e) { if (!m.contains(e.target) || e.target.closest('[data-a]')) { m.remove(); document.removeEventListener('click', off, true); } }, true), 0);
  },
  hday: el => {
    const k = el.dataset.k; if (k === UI.hday) return;
    const dir = k > UI.hday ? 1 : -1; UI.hday = k;
    const seg = el.closest('.seg'); $$('button', seg).forEach(b => b.setAttribute('aria-pressed', b === el)); placeThumb(seg, true);
    const b = tdayBody(k); $('#tdh').innerHTML = b.head; const body = $('#tdb'); body.innerHTML = b.body;
    if (!calmMotion()) { body.style.setProperty('--d', dir); body.classList.remove('rw-in'); void body.offsetWidth; body.classList.add('rw-in'); }
    tickHome(); requestAnimationFrame(tickHome); hPack();
  },
  perTog: el => {
    const li = el.closest('.per'), open = !li.classList.contains('open');
    $$('#rail .per.open').forEach(x => { if (x !== li) { x.classList.remove('open'); x.querySelector('.pb').setAttribute('aria-expanded', 'false'); } });
    li.classList.toggle('open', open); el.setAttribute('aria-expanded', open);
    const t0 = performance.now(); (function f() { tickHome(); hPack(); if (performance.now() - t0 < 520) requestAnimationFrame(f); })();
  },
  perJump: el => {
    const st = $('#dstrip'), i = $$('.sg', st).indexOf(el), li = $$('#rail>li')[i];
    if (li?.classList.contains('per')) { li.scrollIntoView({ block: 'nearest', behavior: calmMotion() ? 'auto' : 'smooth' }); if (!li.classList.contains('open')) li.querySelector('.pb').click(); }
  },
});

/* ---------- search (Cmd/Ctrl K) ---------- */
let palItems = [], palIdx = 0;
function palList(q) {
  q = q.trim().toLowerCase(); const hit = s => !q || String(s).toLowerCase().includes(q), out = [];
  const acts = [['New task', 'plus', () => taskSheet()], ['New exam or SAC', 'flag', () => examSheet()], ...navList().map(([v, l, i]) => [`Go to ${l}`, NIC[i] ? i : i, () => go(v)]), ['Go to Settings', 'prefs', () => go('prefs')], ['Customise the look', 'prefs', () => { UI.ptab = 'look'; go('prefs'); }], ['What’s new in Lyceum', 'spark', () => whatsNew(true)]];
  const a = acts.filter(x => hit(x[0])); if (a.length) out.push(['Actions', a.slice(0, q ? 6 : 4).map(([l, i, f]) => ({ l, i, f }))]);
  if (q) {
    const ts = S.tasks.filter(t => hit(t.title)).sort((x, y) => x.done - y.done || x.due.localeCompare(y.due)).slice(0, 6);
    if (ts.length) out.push(['Tasks', ts.map(t => ({ l: t.title, sub: t.sub, small: t.done ? 'Done' : `Due ${/^(Today|Tomorrow|Yesterday)$/.test(rel(t.due)) ? rel(t.due).toLowerCase() : rel(t.due)}`, f: () => taskSheet(t.id) }))]);
    const ps = S.pages.filter(p => !p.box && hit(p.title || 'Untitled')).slice(0, 6);
    if (ps.length) out.push(['Notes', ps.map(p => ({ l: p.title || 'Untitled', sub: p.sub, small: p.sub ? sub(p.sub).name : '', f: () => A.openPage ? A.openPage({ dataset: { id: p.id } }) : go('notes') }))]);
    const ex = S.exams.filter(e => hit(e.title) || hit(e.kind) || hit(sub(e.sub).name)).slice(0, 4);
    if (ex.length) out.push(['Exams and SACs', ex.map(e => ({ l: `${e.kind}: ${e.title}`, sub: e.sub, small: rel(e.date), f: () => examSheet(e.id) }))]);
  }
  const ss = sortedSubjects().filter(s => hit(s.name)).slice(0, q ? 6 : 3);
  if (ss.length) out.push(['Subjects', ss.map(s => ({ l: s.name, sub: s.id, f: () => A.openClass({ dataset: { sub: s.id } }) }))]);
  return out;
}
function palDraw() {
  const q = $('#pq').value, groups = palList(q); palItems = groups.flatMap(g => g[1]); palIdx = Math.min(palIdx, Math.max(0, palItems.length - 1));
  let n = 0;
  $('#pl').innerHTML = `<span class="plg" id="plg"></span>` + (palItems.length ? groups.map(([h, its]) => `<div class="pl-h">${h}</div>` + its.map(it => { const i = n++; return `<button class="pli" data-pi="${i}" role="option" aria-selected="${i === palIdx}"${it.sub !== undefined ? ` style="${pv(it.sub)}"` : ''}>${it.sub !== undefined ? '<i></i>' : (NIC[it.i] || ic(it.i, 'sm'))}<span>${esc(it.l)}</span>${it.small ? `<small>${esc(it.small)}</small>` : ''}</button>`; }).join('')).join('') : `<p class="pl-none">Nothing matches “${esc(q)}”. Try a subject, task or note.</p>`);
  palMove(false);
}
function palMove(scroll = true) {
  const b = $(`.pli[data-pi="${palIdx}"]`), g = $('#plg'); $$('.pli').forEach(x => x.setAttribute('aria-selected', x === b));
  if (!b) { if (g) g.style.opacity = 0; return; }
  g.style.opacity = 1; g.style.transform = `translateY(${b.offsetTop}px)`; g.style.height = b.offsetHeight + 'px';
  if (scroll) b.scrollIntoView({ block: 'nearest' });
}
function openSearch() {
  if (!Sync.ready || !S.settings.onboarded) return;
  if ($('#pal')) { $('#pq').focus(); return; }
  const w = document.createElement('div'); w.id = 'palw';
  w.innerHTML = `<div class="scrim on" data-pclose></div><div class="pal" id="pal" role="dialog" aria-label="Search"><div class="pal-in">${NIC.search}<input id="pq" placeholder="Search tasks, notes and subjects" autocomplete="off" spellcheck="false" aria-controls="pl"><kbd>esc</kbd></div><div class="pl-list" id="pl" role="listbox"></div></div>`;
  document.body.appendChild(w); palIdx = 0; palDraw(); $('#pq').focus();
  if (!calmMotion()) $('#pal').animate([{ opacity: 0, transform: 'translateX(-50%) scale(.96) translateY(-8px)' }, { opacity: 1, transform: 'translateX(-50%)' }], { duration: 320, easing: 'cubic-bezier(.2,.9,.25,1.06)' });
  $('#pq').addEventListener('input', () => { palIdx = 0; palDraw(); });
  $('#pq').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); palIdx = (palIdx + (e.key === 'ArrowDown' ? 1 : -1) + palItems.length) % Math.max(1, palItems.length); palMove(); }
    else if (e.key === 'Enter') { e.preventDefault(); palPick(palIdx); }
    else if (e.key === 'Escape') closeSearch();
  });
  w.addEventListener('click', e => { if (e.target.closest('[data-pclose]')) closeSearch(); const b = e.target.closest('.pli'); if (b) palPick(+b.dataset.pi); });
  w.addEventListener('pointermove', e => { const b = e.target.closest('.pli'); if (b && +b.dataset.pi !== palIdx) { palIdx = +b.dataset.pi; palMove(false); } });
}
function closeSearch() { const w = $('#palw'); if (!w) return; const p = $('#pal'); if (calmMotion() || !p.animate) { w.remove(); return; } p.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateX(-50%) scale(.97)' }], { duration: 160, fill: 'forwards' }).finished.then(() => w.remove()); $('.scrim', w).classList.remove('on'); }
function palPick(i) { const it = palItems[i]; if (!it) return; $('#palw')?.remove(); it.f(); }
A.search = () => openSearch();
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k' && USER && S.settings?.onboarded) { e.preventDefault(); e.stopImmediatePropagation(); $('#palw') ? closeSearch() : openSearch(); }
}, true);

/* ---------- Settings > Customise ---------- */
const THUMB={"side": "<svg viewBox=\"0 0 100 60\"><rect class=\"c\" x=\"4\" y=\"4\" width=\"24\" height=\"52\" rx=\"5\"/><rect class=\"b\" x=\"8\" y=\"10\" width=\"16\" height=\"4\" rx=\"2\"/><rect class=\"a\" x=\"8\" y=\"18\" width=\"13\" height=\"3\" rx=\"1.5\"/><rect class=\"a\" x=\"8\" y=\"24\" width=\"15\" height=\"3\" rx=\"1.5\"/><rect class=\"a\" x=\"8\" y=\"30\" width=\"12\" height=\"3\" rx=\"1.5\"/><rect class=\"c\" x=\"33\" y=\"8\" width=\"40\" height=\"44\" rx=\"4\"/><rect class=\"c\" x=\"77\" y=\"8\" width=\"19\" height=\"20\" rx=\"4\"/><rect class=\"c\" x=\"77\" y=\"32\" width=\"19\" height=\"20\" rx=\"4\"/></svg>", "top": "<svg viewBox=\"0 0 100 60\"><rect class=\"c\" x=\"28\" y=\"4\" width=\"44\" height=\"9\" rx=\"4.5\"/><rect class=\"b\" x=\"30\" y=\"6\" width=\"11\" height=\"5\" rx=\"2.5\"/><rect class=\"a\" x=\"45\" y=\"7\" width=\"8\" height=\"3\" rx=\"1.5\"/><rect class=\"a\" x=\"57\" y=\"7\" width=\"8\" height=\"3\" rx=\"1.5\"/><rect class=\"c\" x=\"6\" y=\"18\" width=\"58\" height=\"36\" rx=\"4\"/><rect class=\"c\" x=\"68\" y=\"18\" width=\"26\" height=\"36\" rx=\"4\"/></svg>", "mix": "<svg viewBox=\"0 0 100 60\"><rect class=\"c\" x=\"6\" y=\"5\" width=\"88\" height=\"50\" rx=\"5\"/><rect class=\"a\" x=\"58\" y=\"10\" width=\"30\" height=\"6\" rx=\"3\"/><rect class=\"b\" x=\"12\" y=\"21\" width=\"30\" height=\"3\" rx=\"1.5\"/><rect class=\"a\" x=\"44\" y=\"21\" width=\"44\" height=\"3\" rx=\"1.5\"/><path class=\"d\" d=\"M24 30v20\"/><circle class=\"b\" cx=\"24\" cy=\"32\" r=\"2\"/><rect class=\"a\" x=\"30\" y=\"30\" width=\"34\" height=\"5\" rx=\"2\"/><rect class=\"c\" x=\"29\" y=\"38\" width=\"52\" height=\"8\" rx=\"2.5\"/></svg>", "classic": "<svg viewBox=\"0 0 100 60\"><path class=\"d\" d=\"M26 8v46\" stroke-width=\"1.5\"/><circle class=\"b\" cx=\"26\" cy=\"12\" r=\"2.5\"/><text class=\"e\" x=\"8\" y=\"14\" font-size=\"7\">8:50</text><rect class=\"a\" x=\"34\" y=\"9\" width=\"36\" height=\"5\" rx=\"2\"/><rect class=\"c\" x=\"32\" y=\"20\" width=\"56\" height=\"14\" rx=\"3\"/><circle class=\"b\" cx=\"26\" cy=\"30\" r=\"2.5\"/><rect class=\"a\" x=\"34\" y=\"40\" width=\"30\" height=\"5\" rx=\"2\"/><circle class=\"c\" cx=\"26\" cy=\"43\" r=\"2.5\"/></svg>", "grid": "<svg viewBox=\"0 0 100 60\"><rect class=\"c\" x=\"6\" y=\"5\" width=\"88\" height=\"50\" rx=\"4\"/><path class=\"d\" d=\"M18.6 12v43\"/><path class=\"d\" d=\"M31.1 12v43\"/><path class=\"d\" d=\"M43.7 12v43\"/><path class=\"d\" d=\"M56.3 12v43\"/><path class=\"d\" d=\"M68.9 12v43\"/><path class=\"d\" d=\"M81.4 12v43\"/><path class=\"d\" d=\"M6 12.0h88\"/><path class=\"d\" d=\"M6 22.8h88\"/><path class=\"d\" d=\"M6 33.5h88\"/><path class=\"d\" d=\"M6 44.2h88\"/><rect class=\"b\" x=\"19\" y=\"24\" width=\"10\" height=\"3\" rx=\"1.5\"/><rect class=\"a\" x=\"44\" y=\"24\" width=\"10\" height=\"3\" rx=\"1.5\"/><rect class=\"a\" x=\"69\" y=\"35\" width=\"10\" height=\"3\" rx=\"1.5\"/></svg>", "cclassic": "<svg viewBox=\"0 0 100 60\"><circle class=\"a\" cx=\"14\" cy=\"12\" r=\"2\"/><circle class=\"a\" cx=\"26\" cy=\"12\" r=\"2\"/><circle class=\"a\" cx=\"38\" cy=\"12\" r=\"2\"/><circle class=\"a\" cx=\"50\" cy=\"12\" r=\"2\"/><circle class=\"a\" cx=\"62\" cy=\"12\" r=\"2\"/><circle class=\"a\" cx=\"74\" cy=\"12\" r=\"2\"/><circle class=\"a\" cx=\"86\" cy=\"12\" r=\"2\"/><circle class=\"a\" cx=\"14\" cy=\"24\" r=\"2\"/><circle class=\"a\" cx=\"26\" cy=\"24\" r=\"2\"/><circle class=\"a\" cx=\"38\" cy=\"24\" r=\"2\"/><circle class=\"a\" cx=\"50\" cy=\"24\" r=\"2\"/><circle class=\"a\" cx=\"62\" cy=\"24\" r=\"2\"/><circle class=\"a\" cx=\"74\" cy=\"24\" r=\"2\"/><circle class=\"a\" cx=\"86\" cy=\"24\" r=\"2\"/><circle class=\"a\" cx=\"14\" cy=\"36\" r=\"2\"/><circle class=\"a\" cx=\"26\" cy=\"36\" r=\"2\"/><circle class=\"a\" cx=\"38\" cy=\"36\" r=\"2\"/><circle class=\"a\" cx=\"50\" cy=\"36\" r=\"2\"/><circle class=\"a\" cx=\"62\" cy=\"36\" r=\"2\"/><circle class=\"a\" cx=\"74\" cy=\"36\" r=\"2\"/><circle class=\"a\" cx=\"86\" cy=\"36\" r=\"2\"/><circle class=\"a\" cx=\"14\" cy=\"48\" r=\"2\"/><circle class=\"a\" cx=\"26\" cy=\"48\" r=\"2\"/><circle class=\"a\" cx=\"38\" cy=\"48\" r=\"2\"/><circle class=\"a\" cx=\"50\" cy=\"48\" r=\"2\"/><circle class=\"a\" cx=\"62\" cy=\"48\" r=\"2\"/><circle class=\"a\" cx=\"74\" cy=\"48\" r=\"2\"/><circle class=\"a\" cx=\"86\" cy=\"48\" r=\"2\"/><rect class=\"b\" x=\"31\" y=\"17\" width=\"14\" height=\"14\" rx=\"4\"/></svg>", "panels": "<svg viewBox=\"0 0 100 60\"><rect class=\"a\" x=\"0\" y=\"0\" width=\"100\" height=\"60\" opacity=\".55\"/><rect class=\"c\" x=\"8\" y=\"8\" width=\"52\" height=\"44\" rx=\"5\"/><rect class=\"c\" x=\"64\" y=\"8\" width=\"28\" height=\"20\" rx=\"5\"/><rect class=\"c\" x=\"64\" y=\"32\" width=\"28\" height=\"20\" rx=\"5\"/></svg>", "plain": "<svg viewBox=\"0 0 100 60\"><rect fill=\"var(--surface)\" x=\"0\" y=\"0\" width=\"100\" height=\"60\"/><rect class=\"c\" x=\"8\" y=\"8\" width=\"52\" height=\"44\" rx=\"5\"/><rect class=\"c\" x=\"64\" y=\"8\" width=\"28\" height=\"20\" rx=\"5\"/><rect class=\"c\" x=\"64\" y=\"32\" width=\"28\" height=\"20\" rx=\"5\"/></svg>"};;
THUMB.panel = THUMB.mix; THUMB.rail = THUMB.classic;
function optRow(key, list) {
  const cur = LK()[key];
  return `<div class="lopts" role="group" aria-label="${key}">${list.map(([v, l, note, th]) => `<button class="lopt" data-a="look" data-k="${key}" data-v="${v}" aria-pressed="${cur === v}"><span class="th2">${th}</span><b>${NIC.tick}${l}</b><small>${note}</small></button>`).join('')}</div>`;
}
function customiseHTML() {
  const L = LK(), st = S.settings;
  const presets = `<div class="presets">${PRESETS.map(([k, n, mode, acc, note]) => `<button class="preset ${curPreset() === k ? 'on' : ''}" data-a="setPreset" data-k="${k}" style="--pa:${acc};--pb:${presetBg(k, mode, acc)}" aria-pressed="${curPreset() === k}" aria-label="${n} theme"><span class="pv"><i class="pv-side"></i><i class="pv-bar"></i><i class="pv-line"></i><i class="pv-line s"></i></span><b>${NIC.tick}${n}</b><small>${note}</small></button>`).join('')}</div>`;
  const cards = st.home.filter(c => HOME_CARDS[c.k] && (c.k !== 'results' || cxOn()));
  return `<section id="look"><h2>Colour theme<small>Sets light or dark and the accent colour. Your subjects keep their own pastels.</small></h2>${presets}</section>${typeof iconsHTML === 'function' ? iconsHTML() : ''}
  <section><h2>Layout<small>Pick how each part looks. Everything else adjusts around it.</small></h2>
   <div class="cz"><b>Menu</b><p class="faint">On phones the tab bar at the bottom always stays.</p>${optRow('nav', [['side', 'Sidebar', 'Icons, folding subjects and your next class', THUMB.side], ['top', 'Top bar', 'A floating bar across the top', THUMB.top]])}</div>
   <div class="cz"><b>Home timetable</b>${optRow('home', [['panel', 'Today panel', 'Day tabs, a bar through the day, classes that open up', THUMB.panel], ['rail', 'Classic rail', 'One open timeline for today', THUMB.rail]])}</div>
   <div class="cz"><b>Calendar</b>${optRow('cal', [['grid', 'Grid', 'Bordered month with tasks written in each day', THUMB.grid], ['classic', 'Classic', 'Open month with coloured dots', THUMB.cclassic]])}</div>
   <div class="cz"><b>Headings</b>${optRow('font', [['grotesk', 'Grotesk', 'Bold and modern', `<span class="fa" style="font:750 34px/1 'Schibsted Grotesk',sans-serif;letter-spacing:-.03em">Aa</span>`], ['serif', 'Serif', 'Bookish and calm', `<span class="fa" style="font:500 36px/1 Newsreader,Georgia,serif">Aa</span>`]])}</div>
   <div class="cz"><b>Background</b>${optRow('surface', [['panels', 'Soft panels', 'White panels on a tinted page', THUMB.panels], ['plain', 'Plain', 'One flat page, outlined panels', THUMB.plain]])}</div></section>
  <section><h2>Home cards<small>Choose what shows on Home. Drag and resize them on Home with Edit.</small></h2><div class="list">
   ${cards.map(c => `<div class="li"><span class="avatar">${ic(HOME_CARDS[c.k][1], 'sm')}</span><div class="lt">${HOME_CARDS[c.k][0]}</div><button class="toggle ${c.on ? 'on' : ''}" role="switch" aria-checked="${c.on}" data-a="cardTog" data-k="${c.k}" aria-label="Show ${HOME_CARDS[c.k][0]} on Home"></button></div>`).join('')}
   <div class="li"><div class="lt">Arrange and resize</div><button class="btn" data-a="homeArrange">Open Home to arrange</button></div></div></section>
  <section><h2>Motion</h2><div class="list"><div class="li"><div class="lt">Reduce motion<small>Turns off sliding and springy effects. Your device setting is also respected.</small></div><button class="toggle ${L.motion === 'calm' ? 'on' : ''}" role="switch" aria-checked="${L.motion === 'calm'}" data-a="lookMotion" aria-label="Reduce motion"></button></div></div></section>
  <section><div class="list"><div class="li"><span class="avatar acc">${ic('spark', 'sm')}</span><div class="lt">What’s new in Lyceum ${APP_VERSION}<small>See everything that changed in this update.</small></div><button class="btn" data-a="whatsNew">Show</button></div>
   <div class="li"><div class="lt">Reset the look<small>Back to Classic, the sidebar and the Today panel.</small></div><button class="btn ghost" data-a="lookReset">Reset</button></div></div></section>`;
}
// A new look sweeps in as a circle from where you clicked.
function lookSwap(e, fn) {
  if (calmMotion() || !document.startViewTransition) { fn(); return; }
  const x = e?.clientX ?? innerWidth / 2, y = e?.clientY ?? innerHeight / 2, r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const root = document.documentElement; root.dataset.vt = 'look';
  const t = document.startViewTransition(fn);
  t.ready.then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] }, { duration: 620, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
  t.finished.finally(() => { if (root.dataset.vt === 'look') delete root.dataset.vt; });
}
const LOOK_NAMES = { nav: { side: 'Sidebar', top: 'Top bar' }, home: { panel: 'Today panel', rail: 'Classic rail' }, cal: { grid: 'Grid calendar', classic: 'Classic calendar' }, font: { grotesk: 'Grotesk headings', serif: 'Serif headings' }, surface: { panels: 'Soft panels', plain: 'Plain background' } };
Object.assign(A, {
  look: (el, e) => {
    const k = el.dataset.k, v = el.dataset.v; if (LK()[k] === v) return;
    lookSwap(e, () => { S.settings.look = Object.assign({}, LK(), { [k]: v }); save(); applyLook(); render(); });
    toast(`${LOOK_NAMES[k]?.[v] || 'Look'} is on`);
  },
  lookMotion: () => { S.settings.look = Object.assign({}, LK(), { motion: LK().motion === 'calm' ? 'full' : 'calm' }); save(); applyLook(); render(); },
  lookReset: (el, e) => { lookSwap(e, () => { S.settings.look = clone(DEF_SET.look); S.settings.preset = 'classic'; SHELL.rail = false; saveShell(); save(); applyTheme(); render(); }); toast('The look is back to the default'); },
  cardTog: el => { const c = S.settings.home.find(x => x.k === el.dataset.k); if (!c) return; c.on = !c.on; save(); el.classList.toggle('on', c.on); el.setAttribute('aria-checked', c.on); },
  homeArrange: () => { UI.homeEdit = true; go('home'); },
  ptab: el => {
    const v = el.dataset.v; if (UI.ptab === v) return; UI.ptab = v;
    const seg = el.closest('.seg'); $$('button', seg).forEach(b => b.setAttribute('aria-pressed', b === el)); placeThumb(seg, true);
    const body = $('#pbody'); body.innerHTML = v === 'look' ? customiseHTML() : generalHTML(); after.prefs?.();
    if (!calmMotion()) { body.style.setProperty('--d', v === 'look' ? -1 : 1); body.classList.remove('rw-in'); void body.offsetWidth; body.classList.add('rw-in'); }
  },
  whatsNew: () => whatsNew(true),
  wnLook: () => { closeSheet(); UI.ptab = 'look'; setTimeout(() => go('prefs'), 120); },
});

/* ---------- What's new: a short tour, shown once on each device after an update ---------- */
const WN_KEY = 'lyceum:seenVersion';
const WN_SLIDES = [
  { k: 'brief', icon: 'sun', tag: 'Morning brief', title: 'Your day, before you’ve left the house', body: 'Open Lyceum in the morning and it starts with a brief: your classes and rooms, any room changes or relief teachers, what’s due, tests coming up and what to pack. After school it gets tomorrow ready instead.' },
  { k: 'holiday', icon: 'wave', tag: 'Holiday mode', title: 'Relax. Happy holidays', body: 'When school’s out the brief switches to holiday mode: a countdown to the first day back, your holiday homework and anything coming up after the break. It turns itself off when classes start again.' },
  { k: 'icons', icon: 'grid', tag: 'App icons', title: 'Pick your own app icon', body: 'Nine icons, from Classic to Pastel and Mono. Find them in Settings, App customisation.' },
  { k: 'themes', icon: 'spark', tag: 'Themes', title: 'Eight new colour themes', body: 'Sky, Mint, Peach and Sakura for light, Slate, Aurora, Cherry and Gold for dark. That makes 18 to choose from.' },
  { k: 'siri', icon: 'mic', tag: 'Siri', title: '“Hey Siri, Lyceum brief”', body: 'Make a shortcut once and Siri reads your brief out loud. A second one adds homework by voice. The steps are in the brief’s settings.' },
  { k: 'compare', icon: 'users', tag: 'Compare', title: 'Compare timetables with friends', body: 'Share your week with friends who use Lyceum and see the classes you have together and when you’re both free. Only class names, times and rooms are shared.' },
];
// Every release that has a tour. If someone skips a release (their device was asleep through 3.2, say),
// they get the tours of everything they missed, one after the other, oldest first.
const WN_RELEASES = [{ v: '3.1', slides: WN_SLIDES }];
const wnV = x => (String(x).match(/\d+/g) || []).slice(0, 2).map(Number);
const wnNewer = (a, b) => { const [x, y] = [wnV(a), wnV(b)]; return (x[0] || 0) - (y[0] || 0) || (x[1] || 0) - (y[1] || 0); };
function wnPending() {
  const seen = ls.get(WN_KEY, ''), last = WN_RELEASES[WN_RELEASES.length - 1];
  if (!seen) return wnNewer(last.v, WN_VERSION) >= 0 ? [last] : [];
  return WN_RELEASES.filter(r => wnNewer(r.v, seen) > 0);
}
function wnPreview(k) {
  const cl = [['#F2A7BB', 'English', '8:50', 'B12'], ['#B9AAF2', 'Chemistry', '9:50', 'Lab 3'], ['#9AD9BC', 'Maths Methods', '11:15', 'C12', 1], ['#9CC6F2', 'Business', '12:15', 'A21']];
  switch (k) {
    case 'brief': return `<div class="pv-brief"><span class="pv-pill">${ic('sun', 'sm')}Morning brief</span><b class="pv-h">Good morning</b><span class="pv-l"></span><span class="pv-l s"></span>
      <div class="pv-alert">${ic('door', 'sm')}<span>Maths: <s>C04</s> → <b>C12</b></span></div>
      ${cl.map(([c, n, t, r, mv], i) => `<div class="pv-row" style="--c:${c};--i:${i}"><span class="t">${t}</span><i></i><span class="n">${n}</span><span class="r ${mv ? 'mv' : ''}">${r}</span></div>`).join('')}</div>`;
    case 'holiday': return `<div class="pv-hol"><div class="sun"></div><div class="sea"><i></i><i></i><i></i></div><div class="tx"><b>Relax. Happy holidays</b><span><em class="num">48</em> days until school</span></div></div>`;
    case 'icons': return `<div class="pv-icons">${['classic', 'daylight', 'paper', 'pastel', 'forest', 'ocean', 'ember', 'rose', 'mono'].map((x, i) => `<img src="/icons/alt/${x}-180.png" alt="" style="--i:${i}">`).join('')}</div>`;
    case 'themes': return `<div class="pv-themes"><div class="win"><i class="sd"></i><i class="bar"></i><i class="ln"></i><i class="ln s"></i><i class="ln"></i></div><div class="sw">${['#2f7fd8', '#13916b', '#d9622f', '#cf4f86', '#9fb3cc', '#2fd4c0', '#f2555a', '#e2b64a'].map((c, i) => `<i style="--c:${c};--i:${i}"></i>`).join('')}</div></div>`;
    case 'siri': return `<div class="pv-siri"><span class="orb"><i></i><i></i><i></i></span><p class="q">“Hey Siri, Lyceum brief”</p><p class="a"><span>Good morning. You have 5 classes, starting with English at 8:50 in B12. Your Chemistry test is tomorrow.</span></p></div>`;
    case 'compare': return `<div class="pv-cmp"><div class="hd"><span>You</span><span>Mia</span></div>${[[0, 1, '#F2A7BB', 'English', 1], [1, 0, '#B9AAF2', 'Chemistry'], [1, 1, '#C9C3BA', 'Physics'], [2, 1, '', 'Both free', 2], [3, 0, '#9AD9BC', 'Maths'], [3, 1, '#F5BF96', 'Biology'], [4, 1, '#9CC6F2', 'Business', 1]].map(([r, l, c, n, t], i) => `<div class="b ${t === 1 ? 'tg' : t === 2 ? 'fr' : l ? 'r' : 'l'}" style="--r:${r};--c:${c};--i:${i}">${n}${t === 1 ? `<small>${ic('users', 'sm')}Together</small>` : ''}</div>`).join('')}</div>`;
  }
  return '';
}
let WN = null;
function whatsNew(force) {
  const rel = force ? WN_RELEASES.slice(-1) : wnPending();
  if (!rel.length) return;
  if (!force) ls.set(WN_KEY, APP_VERSION);
  const multi = rel.length > 1, L = rel.flatMap(r => r.slides.map(x => Object.assign({ v: r.v }, x)));
  wnClose(true);
  const el = document.createElement('div'); el.className = 'wn2'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', multi ? `What’s new since Lyceum ${rel[0].v}` : `What’s new in Lyceum ${APP_VERSION}`);
  el.innerHTML = `<div class="wn2-scrim" data-a="wnClose"></div><div class="wn2-card">
    <div class="wn2-stage">${L.map((s, i) => `<div class="wn2-pv" data-i="${i}">${wnPreview(s.k)}</div>`).join('')}</div>
    <div class="wn2-side">
     <div class="wn2-top"><span class="wn2-ver"><span class="lg">${LOGO}</span>${multi ? `What’s new in ${rel.map(r => r.v).join(' and ').replace(/ and (?=.* and )/g, ', ')}` : `Lyceum ${APP_VERSION}`}</span><button class="iconbtn" data-a="wnClose" aria-label="Close">${ic('x', 'sm')}</button></div>
     <div class="wn2-prog ${L.length > 8 ? 'many' : ''}">${L.map((s, i) => `<button data-a="wnGo" data-i="${i}" aria-label="${s.tag}"><i></i></button>`).join('')}</div>
     <div class="wn2-txt" aria-live="polite"></div>
     <ol class="wn2-list ${multi ? 'multi' : ''}">${L.map((s, i) => `${multi && (!i || L[i - 1].v !== s.v) ? `<li class="wn2-rel">Lyceum ${s.v}</li>` : ''}<li><button data-a="wnGo" data-i="${i}">${ic(s.icon, 'sm')}<span>${s.tag}</span></button></li>`).join('')}</ol>
     <div class="wn2-foot"><button class="btn ghost" data-a="wnStep" data-d="-1">Back</button><span class="grow"></span><button class="btn acc" data-a="wnStep" data-d="1" id="wnNext">Next</button></div>
    </div></div>`;
  document.body.append(el);
  WN = { el, L, multi, i: -1, t: 0, paused: false, raf: 0, last: performance.now() };
  el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') WN && (WN.paused = true); }, true);
  el.querySelector('.wn2-card').addEventListener('mouseleave', () => WN && (WN.paused = false));
  let x0 = null; const st = el.querySelector('.wn2-card');
  st.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  st.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) wnGo(WN.i + (dx < 0 ? 1 : -1)); }, { passive: true });
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
  wnGo(0);
  const DUR = 7000;
  const loop = now => { if (!WN) return; const dt = now - WN.last; WN.last = now; if (!WN.paused && !document.hidden && !calmMotion()) { WN.t += dt; if (WN.t >= DUR) { if (WN.i < WN.L.length - 1) wnGo(WN.i + 1); else WN.t = DUR; } }
    const f = el.querySelectorAll('.wn2-prog i')[WN.i]; if (f) f.style.transform = `scaleX(${calmMotion() ? 1 : Math.min(1, WN.t / DUR)})`; WN.raf = requestAnimationFrame(loop); };
  WN.raf = requestAnimationFrame(loop);
}
function wnGo(i) {
  if (!WN) return; i = Math.max(0, Math.min(WN.L.length - 1, i)); const prev = WN.i; if (i === prev) return; WN.i = i; WN.t = 0;
  const s = WN.L[i], el = WN.el;
  el.querySelectorAll('.wn2-pv').forEach((p, j) => { p.classList.toggle('on', j === i); p.classList.toggle('was', j === prev); if (j === i) { p.innerHTML = wnPreview(s.k); } });
  el.querySelectorAll('.wn2-prog button').forEach((b, j) => { b.classList.toggle('done', j < i); b.classList.toggle('on', j === i); b.querySelector('i').style.transform = j < i ? 'scaleX(1)' : 'scaleX(0)'; });
  el.querySelectorAll('.wn2-list button').forEach((b, j) => b.classList.toggle('on', j === i));
  const tx = el.querySelector('.wn2-txt'); tx.style.setProperty('--d', prev > i ? -1 : 1); tx.classList.remove('in'); void tx.offsetWidth;
  tx.innerHTML = `<p class="wn2-tag">${ic(s.icon, 'sm')}${s.tag}${WN.multi ? `<span class="wn2-vv">${s.v}</span>` : ''}</p><h2>${s.title}</h2><p class="wn2-body">${s.body}</p>`; tx.classList.add('in');
  el.querySelector('[data-d="-1"]').style.visibility = i ? 'visible' : 'hidden';
  const nx = el.querySelector('#wnNext'); nx.textContent = i === WN.L.length - 1 ? 'Start using it' : 'Next';
}
function wnClose(instant) {
  if (!WN) return; const { el, raf } = WN; WN = null; cancelAnimationFrame(raf);
  if (instant) { el.remove(); return; } el.classList.remove('in'); setTimeout(() => el.remove(), 420);
}
Object.assign(A, {
  wnGo: el => wnGo(+el.dataset.i),
  wnStep: el => { if (!WN) return; const d = +el.dataset.d; if (d > 0 && WN.i === WN.L.length - 1) { wnClose(); if (UI.view !== 'brief') go('brief'); return; } wnGo(WN.i + d); },
  wnClose: () => wnClose(),
});
document.addEventListener('keydown', e => { if (!WN) return; if (e.key === 'Escape') wnClose(); else if (e.key === 'ArrowRight') wnGo(WN.i + 1); else if (e.key === 'ArrowLeft') wnGo(WN.i - 1); });

/* ---------- Study: a timer length you choose ---------- */
const customLen = () => Math.max(5, Math.min(120, +ls.get('lyceum:customLen', 30) || 30));
MODES.custom = ['Custom', customLen(), Math.max(3, Math.round(customLen() / 5))];
function setCustomLen(m) {
  m = Math.max(5, Math.min(120, Math.round(m / 5) * 5)); if (m === customLen() && MODES.custom[1] === m) return;
  ls.set('lyceum:customLen', m); MODES.custom = ['Custom', m, Math.max(3, Math.round(m / 5))];
  const t = T(); if (t.mode === 'custom' && !t.running && t.phase === 'focus') { t.remaining = m * 60; saveTimer(); }
  const r = $('#crange'); if (r) { r.value = m; r.style.setProperty('--f', ((m - 5) / 115 * 100) + '%'); }
  const v = $('#cval'); if (v) v.textContent = `${m} min`;
  tick(); placeKnob();
}
function placeKnob() { const k = $('#knob'); if (!k) return; const a = ((customLen() % 120) / 120) * 2 * Math.PI; /* the ring's svg is already turned a quarter */ k.setAttribute('cx', (60 + 52 * Math.cos(a)).toFixed(2)); k.setAttribute('cy', (60 + 52 * Math.sin(a)).toFixed(2)); }
const timerSetting = () => { const t = T(); return t.mode === 'custom' && !t.running && t.phase === 'focus'; };
(() => {
  let drag = false;
  const angle = e => { const r = $('#ring').getBoundingClientRect(); let a = Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) / (2 * Math.PI); if (a < 0) a += 1; return a; };
  document.addEventListener('pointerdown', e => { const ring = e.target.closest?.('#ring'); if (!ring || !timerSetting()) return; drag = true; ring.setPointerCapture?.(e.pointerId); setCustomLen(Math.max(5, angle(e) * 120)); e.preventDefault(); });
  document.addEventListener('pointermove', e => { if (drag) setCustomLen(Math.max(5, angle(e) * 120)); });
  const end = () => { if (drag) { drag = false; } }; document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('keydown', e => { if (e.target.id !== 'ring' || !timerSetting()) return; if (['ArrowRight', 'ArrowUp'].includes(e.key)) { e.preventDefault(); setCustomLen(customLen() + 5); } if (['ArrowLeft', 'ArrowDown'].includes(e.key)) { e.preventDefault(); setCustomLen(customLen() - 5); } });
  document.addEventListener('input', e => { if (e.target.id === 'crange') setCustomLen(+e.target.value); });
})();
A.cstep = el => setCustomLen(customLen() + (+el.dataset.n));
