'use strict';
/* Screens: shell, Home, Calendar, Tasks, Study, Settings, onboarding and sign-in. */
const UI = Object.assign({ view: 'home', calSel: K(today()), calMonth: K(new Date(today().getFullYear(), today().getMonth(), 1)), taskF: 'todo', notesSel: null, open: {} }, ls.get('schoolify:ui', {}));
UI.calSel = K(today()); UI.calMonth = K(new Date(today().getFullYear(), today().getMonth(), 1));
function saveUI() { ls.set('schoolify:ui', { view: UI.view, taskF: UI.taskF, notesSel: UI.notesSel, open: UI.open, cls: UI.cls }); }

// Preset looks instead of a colour wheel: each one sets light or dark and an accent, and dark ones tint the greys towards the accent.
const PRESETS = [
  ['classic', 'Classic', 'system', '#3d7bfd', 'Follows your device'],
  ['paper', 'Paper', 'light', '#1c1b19', 'Warm white, black ink'],
  ['lavender', 'Lavender', 'light', '#7a5fd6', 'Soft lilac, purple ink'],
  ['midnight', 'Midnight', 'dark', '#7ea4ff', 'Deep navy, soft blue'],
  ['indigo', 'Indigo', 'dark', '#8b7cf6', 'Black with purple'],
  ['forest', 'Forest', 'dark', '#3fb57a', 'Black with green'],
  ['ocean', 'Ocean', 'dark', '#3ea2e0', 'Black with blue'],
  ['ember', 'Ember', 'dark', '#f08a4b', 'Black with orange'],
  ['rose', 'Rose', 'dark', '#ec6a9c', 'Black with pink'],
  ['mono', 'Mono', 'dark', '#e6e6e8', 'Black and white'],
  ['sky', 'Sky', 'light', '#2f7fd8', 'Pale blue, bright ink'],
  ['mint', 'Mint', 'light', '#13916b', 'Fresh green on white'],
  ['peach', 'Peach', 'light', '#d9622f', 'Warm cream, orange ink'],
  ['sakura', 'Sakura', 'light', '#cf4f86', 'Blossom pink'],
  ['slate', 'Slate', 'dark', '#9fb3cc', 'Cool blue-grey'],
  ['aurora', 'Aurora', 'dark', '#2fd4c0', 'Black with teal'],
  ['cherry', 'Cherry', 'dark', '#f2555a', 'Black with red'],
  ['gold', 'Gold', 'dark', '#e2b64a', 'Black with gold'],
];
const LIGHT_TINT = { sky: '#f7f9fc', mint: '#f6faf8', peach: '#fbf7f2', sakura: '#fcf7f9' };
const curPreset = () => S.settings.preset || 'classic';
const presetBg = (k, mode, acc) => LIGHT_TINT[k] ? `color-mix(in srgb,${acc} 12%,${LIGHT_TINT[k]})` : k === 'midnight' ? '#0c1222' : k === 'lavender' ? '#f1edfa' : mode === 'dark' ? `color-mix(in srgb,${acc} 6%,#0a0a0b)` : mode === 'light' ? '#f5f3ee' : 'linear-gradient(135deg,#f2f1f6 50%,#08080b 50%)';
function applyTheme() {
  const r = document.documentElement, [k, , mode, acc] = PRESETS.find(p => p[0] === curPreset()) || PRESETS[0];
  if (mode === 'system') r.removeAttribute('data-app-theme'); else r.setAttribute('data-app-theme', mode);
  r.dataset.preset = k;
  r.style.setProperty('--accent', acc);
  const tint = mode === 'dark' && k !== 'mono';
  for (const v of ['--bg', '--surface', '--surface-2', '--side-bg', '--line-2']) r.style.removeProperty(v);
  if (tint && k !== 'midnight') for (const [v, base, pct] of [['--bg', '#08080b', 5], ['--surface', '#131317', 6], ['--surface-2', '#1d1d22', 8], ['--side-bg', '#0e0e11', 6]]) r.style.setProperty(v, `color-mix(in srgb,${acc} ${pct}%,${base})`);
  if (k === 'midnight') { r.style.setProperty('--bg', '#0a1020'); r.style.setProperty('--surface', '#111a2e'); r.style.setProperty('--surface-2', '#19233b'); r.style.setProperty('--side-bg', '#0d1427'); r.style.setProperty('--line-2', '#223050'); }
  if (k === 'paper') { r.style.setProperty('--bg', '#f5f3ee'); r.style.setProperty('--side-bg', '#efece5'); r.style.setProperty('--surface-2', '#ebe8e1'); r.style.setProperty('--line-2', '#e2ded4'); }
  if (k === 'lavender') { r.style.setProperty('--bg', '#f3f0fa'); r.style.setProperty('--side-bg', '#ede8f8'); r.style.setProperty('--surface-2', '#ece7f7'); r.style.setProperty('--line-2', '#e2dbf3'); }
  if (LIGHT_TINT[k]) { const b = LIGHT_TINT[k]; r.style.setProperty('--bg', `color-mix(in srgb,${acc} 7%,${b})`); r.style.setProperty('--side-bg', `color-mix(in srgb,${acc} 10%,${b})`); r.style.setProperty('--surface-2', `color-mix(in srgb,${acc} 9%,#eeeef2)`); r.style.setProperty('--line-2', `color-mix(in srgb,${acc} 16%,#e4e4ea)`); }
  if (k === 'slate') { r.style.setProperty('--bg', '#0e1217'); r.style.setProperty('--surface', '#161b22'); r.style.setProperty('--surface-2', '#1f2630'); r.style.setProperty('--side-bg', '#11161c'); r.style.setProperty('--line-2', '#27303b'); }
  r.style.setProperty('--on-accent', k === 'mono' ? '#111' : '#fff');
  r.style.setProperty('--accent-ink', mode === 'dark' ? `color-mix(in srgb,${acc} 80%,#fff)` : acc);
  const dark = mode === 'dark' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  $('meta[name="theme-color"]')?.setAttribute('content', k === 'midnight' ? '#0a1020' : dark ? '#08080b' : k === 'paper' ? '#f5f3ee' : k === 'lavender' ? '#f3f0fa' : k === 'slate' ? '#0e1217' : LIGHT_TINT[k] || '#f2f1f6');
  if (typeof applyLook === 'function') applyLook();
}

/* ---------- shell ---------- */
const VIEWS = [['home', 'Home', 'home'], ['calendar', 'Calendar', 'cal'], ['tasks', 'Tasks', 'check'], ['notes', 'Notes', 'note'], ['study', 'Study', 'study']];
// renderShell, the sidebar and top bar live in look.js
function movePill() { const pill = $('#pill'), b = $('.tab.on'); if (!pill) return; if (!b) { pill.style.opacity = 0; return; } pill.style.opacity = 1; pill.style.width = b.offsetWidth + 'px'; pill.style.transform = `translateX(${b.offsetLeft}px)`; movePill.last = `width:${b.offsetWidth}px;transform:translateX(${b.offsetLeft}px)`; }
function header(title, eyebrow = '', acts = '') { return `<header class="vh"><div>${eyebrow ? `<p class="eyebrow">${eyebrow}</p>` : ''}<h1>${title}</h1></div><div class="vh-act">${acts}${UI.view !== 'brief' && UI.view !== 'prefs' ? `<button class="iconbtn phone-only" data-a="nav" data-v="brief" aria-label="Morning brief">${ic('sun', 'sm')}</button>` : ''}<button class="iconbtn phone-only" data-a="search" aria-label="Search">${ic('search', 'sm')}</button><button class="iconbtn phone-only" data-a="nav" data-v="prefs" aria-label="Settings">${ic('prefs', 'sm')}</button></div></header>`; }

const after = {};
function render() {
  if (!Sync.ready) return;
  if (!S.settings.onboarded) { renderWelcome(); return; }
  document.body.classList.remove('welcome-on');
  if (UI.view === 'notes' && tidyNotes.lastLen !== S.pages.length) { tidyNotes.lastLen = S.pages.length; tidyNotes(); }
  document.body.classList.toggle('focus', UI.view === 'notes' && !!UI.focus && UI.notesSel?.type === 'page' && !!pageById(UI.notesSel.id));
  renderShell();
  const m = $('#main');
  const fn = { brief: vBrief, compare: vCompare, home: vHome, calendar: vCal, tasks: vTasks, notes: vNotes, study: vStudy, prefs: vPrefs, class: vClass, results: vResults, admin: vAdmin }[UI.view] || vHome;
  m.innerHTML = `<div class="view${navAnim ? ' enter ' + navAnim : ''}${navStag ? ' stag' : ''}">${fn()}</div>`; navAnim = null; navStag = false;
  after[UI.view]?.();
  updIsland();
}
function go(v) { if (UI.view === v && v !== 'notes') { window.scrollTo({ top: 0, behavior: 'smooth' }); return; } vt('sec', () => { UI.view = v; navStag = true; saveUI(); render(); window.scrollTo(0, 0); }); }
// Smooth page changes: the browser cross-fades old and new screens (View Transitions), or the new screen fades in where that isn't supported.
let navAnim = null, navStag = false;
function vt(kind, fn) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || S.settings?.look?.motion === 'calm';
  if (calm || !document.startViewTransition || document.hidden) { navAnim = calm ? null : kind; fn(); return; }
  const r = document.documentElement; r.dataset.vt = kind;
  try { const t = document.startViewTransition(fn); t.finished.finally(() => { if (r.dataset.vt === kind) delete r.dataset.vt; }); }
  catch { delete r.dataset.vt; fn(); }
}

/* ---------- shared rows ---------- */
const PLAN_L = { tonight: 'Do tonight', tomorrow: 'Do tomorrow', weekend: 'Do on the weekend', nextweek: 'Do next week' };
function taskRow(t, opts = {}) {
  const n = diffD(P(t.due), today()), over = !t.done && n < 0;
  const planL = PLAN_L[t.plan];
  return `<div class="trow ${t.done ? 'done' : ''}" data-a="editTask" data-id="${t.id}" style="${pv(t.sub)}">
   <button data-a="toggleTask" data-id="${t.id}" aria-label="${t.done ? 'Mark not done' : 'Mark done'}">${CK}</button>
   <div class="tmain"><b>${esc(t.title)}</b><div class="tmeta"><span class="chip">${esc(sub(t.sub).name)}</span>${opts.noDue ? '' : `<span class="${over ? 'due-over' : ''}">${over ? 'Overdue · ' : ''}Due ${rel(t.due) === 'Today' ? 'today' : rel(t.due) === 'Tomorrow' ? 'tomorrow' : rel(t.due)}</span>`}${planL && !t.done ? `<span class="faint">· ${planL}</span>` : ''}${t.source === 'claude' ? `<span class="faint">· from Claude</span>` : ''}</div></div></div>`;
}
function examRow(e) {
  const n = diffD(P(e.date), today());
  return `<div class="exrow trow" data-a="editExam" data-id="${e.id}" style="${pv(e.sub)}"><div class="cd tint"><b class="num">${n <= 0 ? (n === 0 ? '0' : '·') : n}</b><small>${n === 0 ? 'today' : n === 1 ? 'day' : 'days'}</small></div><div class="tmain"><b>${esc(e.title)}</b><div class="tmeta"><span class="chip">${esc(e.kind)}</span><span>${esc(sub(e.sub).name)} · ${fmtShort(P(e.date))}, ${fmtT(e.time || '9:00')}</span></div></div></div>`;
}
const tasksOn = k => S.tasks.filter(t => t.due === k);
const examsOn = k => S.exams.filter(e => e.date === k);
function classRow(c, isToday, nowMs) {
  const now = isToday && nowMs >= c.start && nowMs < c.end;
  const s = new Date(c.start), e = new Date(c.end);
  return `<div class="cls ${now ? 'now' : ''} ${c.sub ? 'tap' : ''}" style="${pv(c.sub)}"${c.sub ? ` data-a="openSession" data-key="${esc(c.key || '')}" role="button" tabindex="0"` : ''}><div class="t num">${fmtT(hm(s)).replace(/ [ap]m/, '')}<small>${fmtT(hm(e))}</small></div><div class="b tint">${now ? '<span class="nowtag">Now</span>' : ''}<strong>${esc(evName(c))}</strong>${evDetail(c) ? `<span>${esc(evDetail(c))}</span>` : ''}</div></div>`;
}
function agendaHTML(k, limit = 99) {
  const d = P(k), cls = classesOn(k), ad = allDayOn(k), ts = tasksOn(k), ex = examsOn(k);
  const isToday = k === K(today()), nowMs = Date.now();
  let h = '', n = 0;
  if (ad.length) h += `<div class="ag-sec">Events</div>` + ad.slice(0, limit).map(e => `<div class="allday">${ic('flag', 'sm')}<span>${esc(e.title)}</span></div>`).join('');
  if (ex.length || ts.length) { const items = [...ex.map(examRow), ...ts.map(t => taskRow(t, { noDue: true }))]; h += `<div class="ag-sec">Due</div>` + items.slice(0, limit).join(''); n += items.length; }
  if (cls.length) {
    const shown = isToday && limit < 99 ? cls.filter(c => c.end > nowMs).slice(0, limit) : cls.slice(0, limit);
    if (shown.length) {
      h += `<div class="ag-sec">${isToday && shown.length < cls.length ? 'Next classes' : 'Classes'}</div><div class="ag">`;
      shown.forEach((c, i) => {
        const prev = shown[i - 1];
        if (prev) { const gap = (c.start - prev.end) / 6e4; if (gap >= 10) h += `<div class="brk"><span>${fmtT(hm(new Date(prev.end)))}</span>${gap >= 35 ? 'Lunch' : 'Break'} · ${Math.round(gap)} min</div>`; }
        h += classRow(c, isToday, nowMs);
      });
      h += '</div>';
    } else if (isToday) h += `<div class="ag-sec">Classes</div><p class="muted" style="margin:4px 2px">Classes are done for today.</p>`;
    if (cls.some(c => !c.sub) && unlinkedClassTitles().length) h += `<button class="hint-link" data-a="nav" data-v="prefs" data-scroll="classes">${ic('spark', 'sm')}Some classes aren’t linked to a subject yet. Fix them</button>`;
  }
  if (!S.settings.ical && !cls.length && d.getDay() % 6 !== 0) h += `<button class="hint" data-a="nav" data-v="prefs" data-scroll="compass">${ic('link', 'sm')}<span>Add your Compass timetable to see classes here</span>${ic('chevR', 'sm')}</button>`;
  if (!ex.length && !ts.length && !cls.length && !ad.length) {
    const up = upcoming(k, 14);
    h = `<div class="free">${ic(d.getDay() % 6 === 0 ? 'sun' : 'coffee')}<div><b>Nothing on ${isToday ? 'today' : 'this day'}</b><span class="muted">${d.getDay() % 6 === 0 ? 'It’s the weekend.' : 'No classes or due dates.'} Here’s what’s coming up.</span></div></div>` + h;
    h += up.length ? up.slice(0, Math.max(2, Math.ceil(limit / 2))).map(([dk, items]) => `<div class="ag-sec">${rel(dk)}${diffD(P(dk), today()) >= 2 && diffD(P(dk), today()) < 7 ? ' · ' + fmtShort(P(dk)) : ''}</div>` + items.join('')).join('') : `<p class="muted">Nothing in the next two weeks.</p>`;
  }
  return h;
}
function upcoming(fromK, days) {
  const out = [];
  for (let i = 1; i <= days && out.length < 5; i++) { const dk = K(addD(P(fromK), i)); const items = [...examsOn(dk).map(examRow), ...tasksOn(dk).filter(t => !t.done).map(t => taskRow(t, { noDue: true }))]; if (items.length) out.push([dk, items]); }
  return out;
}

/* ---------- HOME ---------- */
const LIMIT = { small: 2, medium: 5, large: 10 };
function weekStrip() {
  const t = today(), ws = weekStart(t);
  return `<div class="week">${[...Array(7)].map((_, i) => { const d = addD(ws, i), k = K(d); const dots = [...examsOn(k).map(e => e.sub), ...tasksOn(k).filter(x => !x.done).map(x => x.sub)].slice(0, 3); return `<button class="wd ${k === K(t) ? 'today' : ''}" data-a="calJump" data-k="${k}"><small>${DOWS[d.getDay()].slice(0, 1)}</small><b class="num">${d.getDate()}</b><span class="dots">${dots.map(s => `<i style="${pv(s)}"></i>`).join('')}</span></button>`; }).join('')}</div>`;
}
const CARD = {
  today(size) {
    const t = today(), k = K(t);
    if (size === 'small') {
      const next = classesOn(k).find(c => c.end > Date.now()) || EVENTS.list.find(e => !e.allDay && e.start > Date.now());
      const due = S.tasks.filter(x => !x.done && x.due === k).length;
      return `<div class="card-h"><h2>${DOWS[t.getDay()]}</h2><button class="link" data-a="nav" data-v="calendar">Open</button></div><div class="bignum num">${t.getDate()}</div>
        ${next ? `<div class="mini" style="${pv(next.sub)}"><span class="dot"></span><span>${esc(evName(next))}</span></div><div class="faint mini-sub">${diffD(new Date(next.start), t) ? rel(K(new Date(next.start))) + ', ' : ''}${fmtT(hm(new Date(next.start)))}${next.loc ? ' · ' + esc(next.loc) : ''}</div>` : `<div class="faint mini-sub">${due ? `${due} due today` : 'Nothing else today'}</div>`}`;
    }
    return `<div class="card-h"><h2>Today</h2><button class="link" data-a="nav" data-v="calendar">Calendar</button></div>${weekStrip()}${agendaHTML(k, LIMIT[size])}`;
  },
  tasks(size) {
    const open = S.tasks.filter(x => !x.done).sort((a, b) => a.due.localeCompare(b.due));
    if (size === 'small') return `<div class="card-h"><h2>Due soon</h2><button class="link" data-a="nav" data-v="tasks">All</button></div><div class="bignum num">${open.length}</div>${open.slice(0, 2).map(x => `<div class="mini" style="${pv(x.sub)}"><span class="dot"></span><span>${esc(x.title)}</span></div>`).join('') || '<div class="faint mini-sub">All caught up</div>'}`;
    return `<div class="card-h"><h2>Due soon</h2><button class="link" data-a="nav" data-v="tasks">All tasks</button></div>${open.length ? open.slice(0, LIMIT[size]).map(x => taskRow(x)).join('') : '<p class="muted">All caught up.</p>'}`;
  },
  exams(size) {
    const ex = S.exams.filter(e => diffD(P(e.date), today()) >= 0).sort((a, b) => a.date.localeCompare(b.date));
    if (size === 'small') { const e = ex[0]; return `<div class="card-h"><h2>Next exam</h2><button class="link" data-a="nav" data-v="study">Study</button></div>${e ? `<div class="bignum num" style="color:var(--accent-ink)">${diffD(P(e.date), today())}<small> days</small></div><div class="mini" style="${pv(e.sub)}"><span class="dot"></span><span>${esc(e.kind)}: ${esc(sub(e.sub).name)}</span></div>` : '<p class="muted">No exams coming up.</p>'}`; }
    return `<div class="card-h"><h2>Exams and SACs</h2><button class="link" data-a="nav" data-v="study">Study</button></div>${ex.length ? ex.slice(0, size === 'large' ? 8 : 4).map(examRow).join('') : '<p class="muted">No exams coming up.</p>'}`;
  },
  study(size) {
    const wk = weekStats();
    if (size === 'small') return `<div class="card-h"><h2>This week</h2></div><div class="bignum num">${fmtDur(wk.total)}</div><div class="faint mini-sub">${wk.streak} day streak · ${wk.count} sessions</div>`;
    return `<div class="card-h"><h2>Study this week</h2><button class="btn acc" data-a="quickFocus">${ic('play')}Focus</button></div><div class="stats"><div><b class="num">${fmtDur(wk.total)}</b><small>studied</small></div><div><b class="num">${wk.count}</b><small>sessions</small></div><div><b class="num">${wk.streak}</b><small>day streak</small></div></div>${barsHTML(wk)}`;
  },
  timer(size) {
    const t = T(), m = MODES[t.mode];
    return `<div class="card-h"><h2>Timer</h2><button class="link" data-a="nav" data-v="study">Study</button></div><div class="qt"><b class="num" data-timer>${mmss(tNow())}</b><small class="faint">${t.mode === 'free' ? 'Stopwatch' : t.phase === 'focus' ? m[0] : 'Break'} · ${esc(sub(t.sub).name)}</small></div><div class="rv-btns" style="margin-top:10px"><button class="btn acc" data-a="tGo">${ic(t.running ? 'pause' : 'play')}${t.running ? 'Pause' : 'Start'}</button>${size !== 'small' ? `<button class="btn" data-a="tReset">${ic('reset')}Reset</button>` : ''}</div>`;
  },
};
// vHome and homeSheet live in home.js

/* ---------- CALENDAR ---------- */
let calAnim = '';
function vCal() {
  const m = P(UI.calMonth), t = K(today());
  const first = weekStart(m); const lastOfMonth = new Date(m.getFullYear(), m.getMonth() + 1, 0);
  const weeks = Math.ceil((diffD(lastOfMonth, first) + 1) / 7);
  const heads = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => `<span class="mh${i > 4 ? ' wk' : ''}">${d}</span>`).join('');
  let cells = '';
  for (let i = 0; i < weeks * 7; i++) {
    const d = addD(first, i), k = K(d), out = d.getMonth() !== m.getMonth(), wk = d.getDay() % 6 === 0;
    const ex = examsOn(k), ts = tasksOn(k), ad = allDayOn(k), nc = classesOn(k).length;
    const evs = [...ex.map(e => `<span class="ev ex" style="${pv(e.sub)}">${esc(e.kind)} · ${esc(sub(e.sub).name)}</span>`), ...ad.map(e => `<span class="ev sch">${esc(e.title)}</span>`), ...ts.map(x => `<span class="ev ${x.done ? 'dn' : ''}" style="${pv(x.sub)}">${esc(x.title)}</span>`)];
    const shown = evs.slice(0, 3).join('') + (evs.length > 3 ? `<span class="ev more">${evs.length - 3} more</span>` : '');
    const dots = [...ex.map(e => `<i class="ex" style="${pv(e.sub)}"></i>`), ...ts.filter(x => !x.done).map(x => `<i style="${pv(x.sub)}"></i>`), ...ad.map(() => `<i class="sch"></i>`)].slice(0, 4).join('');
    cells += `<button class="mc ${out ? 'out' : ''} ${wk ? 'wk' : ''} ${k === t ? 'today' : ''} ${k === UI.calSel ? 'sel' : ''}" data-a="calSel" data-k="${k}"><span class="n num">${d.getDate()}</span><span class="dots">${dots}</span><span class="evs">${shown}${nc && !evs.length ? `<span class="ev cl">${nc} class${nc > 1 ? 'es' : ''}</span>` : ''}</span></button>`;
  }
  const sd = P(UI.calSel); const a = calAnim; calAnim = '';
  const eyebrow = S.settings.ical ? (EVENTS.at ? `Compass · updated ${ago(EVENTS.at)}` : 'Compass') : 'Add Compass in Settings';
  return header('Calendar', eyebrow, `<button class="btn" data-a="nav" data-v="compare">${ic('users', 'sm')}Compare</button>${S.settings.ical ? `<button class="iconbtn" data-a="syncCompass" aria-label="Update timetable">${ic('sync', 'sm')}</button>` : ''}<button class="iconbtn acc" data-a="addTask" data-date="${UI.calSel}" aria-label="Add task">${ic('plus', 'sm')}</button>`) +
    `<div class="calwrap cal-${(S.settings.look || {}).cal || 'grid'}"><section class="card calcard"><div class="calhead"><h2>${MON[m.getMonth()]} <span>${m.getFullYear()}</span></h2><div class="calnav"><button class="btn" data-a="calToday">Today</button><button class="iconbtn" data-a="calMove" data-n="-1" aria-label="Previous month">${ic('chevL', 'sm')}</button><button class="iconbtn" data-a="calMove" data-n="1" aria-label="Next month">${ic('chevR', 'sm')}</button></div></div><div class="mhs" aria-hidden="true">${heads}</div><div class="mgrid ${a}" id="mgrid">${cells}</div></section>
  <section class="card agenda"><div class="card-h"><div><p class="eyebrow">${rel(UI.calSel) === 'Today' ? 'Today' : rel(UI.calSel) === DOW[sd.getDay()] ? 'This week' : rel(UI.calSel)}</p><h3>${fmtLong(sd)}</h3></div><button class="btn" data-a="addTask" data-date="${UI.calSel}">${ic('plus')}Add</button></div>${agendaHTML(UI.calSel)}</section></div>`;
}
after.calendar = () => {
  // swipe between months on touch screens
  const g = $('#mgrid'); if (!g) return; let x0 = null, y0 = null;
  g.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  g.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) A.calMove({ dataset: { n: dx < 0 ? 1 : -1 } }); });
};

/* ---------- TASKS ---------- */
function vTasks() {
  const t = today(), tk = K(t);
  const list = S.tasks.filter(x => UI.taskF === 'done' ? x.done : !x.done);
  let body = '';
  if (UI.taskF === 'done') {
    list.sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
    body = list.length ? `<div class="card tlist">${list.slice(0, 100).map(x => taskRow(x)).join('')}</div>` : `<div class="empty">${ic('check')}<b>Nothing finished yet</b>Ticked-off tasks show up here.</div>`;
  } else {
    const we = weekendOf(t), wkEnd = addD(weekStart(t), 6);
    const G = [['Overdue', 'over', x => x.due < tk], ['Today', '', x => x.due === tk], ['Tomorrow', '', x => x.due === K(addD(t, 1))], ['This weekend', '', x => x.due > K(addD(t, 1)) && (x.due === K(we) || x.due === K(addD(we, 1)))], ['Later this week', '', x => x.due > K(addD(t, 1)) && x.due <= K(wkEnd)], ['Later', '', () => true]];
    const used = new Set();
    list.sort((a, b) => a.due.localeCompare(b.due));
    G.forEach(([name, cls, f]) => { const g = list.filter(x => !used.has(x.id) && f(x)); g.forEach(x => used.add(x.id)); if (g.length) body += `<div class="tgroup ${cls}"><h3>${name}<em>${g.length}</em></h3><div class="card tlist" style="padding:6px 14px">${g.map(x => taskRow(x)).join('')}</div></div>`; });
    if (!body) body = `<div class="empty">${ic('check')}<b>All caught up</b>Add homework or a task with the plus button.</div>`;
  }
  return header('Tasks', `${S.tasks.filter(x => !x.done).length} to do`, `<button class="iconbtn acc" data-a="addTask" aria-label="Add task">${ic('plus', 'sm')}</button>`) +
    `<div style="margin-bottom:14px"><div class="seg"><button class="${UI.taskF === 'todo' ? 'on' : ''}" data-a="taskF" data-f="todo">To do</button><button class="${UI.taskF === 'done' ? 'on' : ''}" data-a="taskF" data-f="done">Done</button></div></div><div class="tk-wrap"><div class="tk-main">${body}</div>${taskSide()}</div>`;
}
// Wide screens: an overview beside the list, so the page isn't half empty
function taskSide() {
  const t = today(), tk = K(t), open = S.tasks.filter(x => !x.done), wk = K(addD(t, -6));
  const days = [...Array(7)].map((_, i) => { const d = addD(t, i), k = K(d); return { d, k, ts: open.filter(x => x.due === k) }; });
  const max = Math.max(1, ...days.map(x => x.ts.length));
  const subs = sortedSubjects().map(x => ({ x, n: open.filter(t => t.sub === x.id).length })).filter(x => x.n).sort((a, b) => b.n - a.n);
  const smax = Math.max(1, ...subs.map(x => x.n));
  const doneWk = S.tasks.filter(x => x.done && x.doneAt && K(new Date(x.doneAt)) >= wk).length, over = open.filter(x => x.due < tk).length;
  const pct = doneWk + open.length ? Math.round(doneWk / (doneWk + open.length) * 100) : 100;
  return `<aside class="tk-side">
   <section class="card tk-week"><div class="card-h"><h2>Next 7 days</h2><span class="faint num">${plural(days.reduce((a, b) => a + b.ts.length, 0), 'task')}</span></div>
    <div class="tkw">${days.map((x, i) => `<button class="tkd ${i ? '' : 'on'}" data-a="nav" data-v="calendar" title="${fmtLong(x.d)}: ${plural(x.ts.length, 'task')}"><small>${i ? DOW[x.d.getDay()].slice(0, 3) : 'Today'}</small><span class="tkb"><i style="height:${x.ts.length / max * 100}%">${x.ts.map(t => `<em style="${pv(t.sub)}"></em>`).join('')}</i></span><b class="num">${x.d.getDate()}</b></button>`).join('')}</div></section>
   <section class="card tk-prog"><div class="tkr" style="--v:${pct}"><b class="num">${pct}%</b></div><div><h2>${doneWk ? `${plural(doneWk, 'task')} done this week` : 'Nothing ticked off this week yet'}</h2><p class="faint">${over ? `${plural(over, 'task')} overdue. ` : ''}${open.length ? `${open.length} still to do.` : 'All caught up.'}</p></div></section>
   ${subs.length ? `<section class="card tk-subs"><div class="card-h"><h2>By subject</h2></div>${subs.map(({ x, n }) => `<button class="tks" data-a="openClass" data-sub="${x.id}" style="${pv(x.id)}"><span class="dot"></span><span class="nm">${esc(x.name)}</span><span class="tkbar"><i style="width:${n / smax * 100}%"></i></span><b class="num">${n}</b></button>`).join('')}</section>` : ''}
  </aside>`;
}
function subjectChips(sel) {
  const list = sortedSubjects();
  return `<div class="chips" data-group="sub" data-value="${sel}">${list.map(x => `<button type="button" class="opt sub ${x.id === sel ? 'on' : ''}" data-chip="${x.id}" style="${pv(x.id)}"><span class="dot"></span>${esc(x.name)}</button>`).join('')}<button type="button" class="opt ${sel === '' ? 'on' : ''}" data-chip="">General</button></div>`;
}
function taskSheet(id, presetDate, presetSub) {
  const t = id ? S.tasks.find(x => x.id === id) : null;
  const td = today();
  const dueOpts = [['Today', K(td)], ['Tomorrow', K(addD(td, 1))], ['This weekend', K(weekendOf(td))], ['Next Monday', K(nextMon(td))], ['In a week', K(addD(td, 7))]];
  const due = t ? t.due : (presetDate || K(addD(td, 1)));
  const s = t ? t.sub : (presetSub ?? sortedSubjects()[0]?.id ?? '');
  const plan = t ? t.plan || '' : '';
  const rem = t?.remind || 'default';
  const remAt = t?.remindAt || `${K(addD(P(due), -1))}T${S.settings.reminders.time}`;
  openSheet(`<div class="sh-h"><h2>${t ? 'Edit task' : 'New task'}</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
  <form id="tf">
  <div class="field"><input class="inp big" id="tTitle" placeholder="What do you need to do?" value="${esc(t?.title || '')}" autocomplete="off" enterkeyhint="done"></div>
  <div class="field"><span class="flabel">Subject</span>${subjectChips(s)}</div>
  <div class="field"><span class="flabel">Type</span><div class="chips" data-group="type" data-value="${t?.type || 'Homework'}">${['Homework', 'Assignment', 'Revision', 'Other'].map(x => `<button type="button" class="opt ${(t?.type || 'Homework') === x ? 'on' : ''}" data-chip="${x}">${x}</button>`).join('')}</div></div>
  <div class="field"><span class="flabel">Due</span><div class="chips" data-group="due" data-value="${due}">${dueOpts.map(([l, k]) => `<button type="button" class="opt ${k === due ? 'on' : ''}" data-chip="${k}">${l}</button>`).join('')}<label class="opt ${dueOpts.some(o => o[1] === due) ? '' : 'on'}" id="dueCustom">${ic('cal', 'sm')}<input type="date" id="tDue" value="${due}" aria-label="Pick a due date"></label></div></div>
  <div class="field"><span class="flabel">When will you do it?</span><div class="chips" data-group="plan" data-value="${plan}">${[['', 'Not sure yet'], ['tonight', 'Tonight'], ['tomorrow', 'Tomorrow'], ['weekend', 'On the weekend'], ['nextweek', 'Next week']].map(([v, l]) => `<button type="button" class="opt ${v === plan ? 'on' : ''}" data-chip="${v}">${l}</button>`).join('')}</div></div>
  <div class="field"><span class="flabel">Reminder</span><div class="chips" data-group="remind" data-value="${rem}">${[['default', 'Usual reminders'], ['custom', 'Pick a time'], ['off', 'None']].map(([v, l]) => `<button type="button" class="opt ${v === rem ? 'on' : ''}" data-chip="${v}">${v === 'default' ? ic('bell', 'sm') : ''}${l}</button>`).join('')}</div>
   <input class="inp" type="datetime-local" id="tRemAt" value="${remAt}" style="margin-top:8px" ${rem === 'custom' ? '' : 'hidden'} aria-label="Reminder time"></div>
  <div class="field"><textarea class="inp" id="tNotes" placeholder="Notes (optional)">${esc(t?.notes || '')}</textarea></div>
  <div class="sh-foot">${t ? `<button type="button" class="btn danger" data-a="delTask" data-id="${t.id}">${ic('trash')}Delete</button>` : ''}<span class="grow"></span><button type="submit" class="btn acc">${t ? 'Save' : 'Add task'}</button></div></form>`);
  $('#tDue').addEventListener('change', e => { const g = $('[data-group="due"]'); g.dataset.value = e.target.value; $$('[data-chip]', g).forEach(c => c.classList.toggle('on', c.dataset.chip === e.target.value)); $('#dueCustom').classList.toggle('on', !$$('[data-chip]', g).some(c => c.dataset.chip === e.target.value)); });
  $('#tf').addEventListener('submit', e => {
    e.preventDefault(); const title = $('#tTitle').value.trim(); if (!title) { $('#tTitle').focus(); $('#tTitle').style.borderColor = 'var(--danger)'; return; }
    const v = g => $(`[data-group="${g}"]`).dataset.value;
    const newPlan = v('plan') || null;
    const data = { title, sub: v('sub'), type: v('type'), due: v('due') || K(td), plan: newPlan, notes: $('#tNotes').value.trim(), remind: v('remind'), remindAt: v('remind') === 'custom' ? $('#tRemAt').value : null, updated: Date.now() };
    if (!t || t.plan !== newPlan) data.planSet = K(td);
    if (t) Object.assign(t, data); else S.tasks.push({ id: 't' + uid(), done: false, created: Date.now(), ...data });
    save(); closeSheet(); render(); toast(t ? 'Task saved' : `Added to ${rel(data.due) === 'Today' ? 'today' : rel(data.due) === 'Tomorrow' ? 'tomorrow' : rel(data.due)}`);
  });
  if (!t) setTimeout(() => $('#tTitle')?.focus(), 350);
}
function examSheet(id) {
  const e = id ? S.exams.find(x => x.id === id) : null;
  const s = e ? e.sub : (sortedSubjects()[0]?.id ?? '');
  openSheet(`<div class="sh-h"><h2>${e ? 'Edit exam' : 'New exam or SAC'}</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
  <form id="ef"><div class="field"><input class="inp big" id="eTitle" placeholder="e.g. Unit 3 SAC: Operations" value="${esc(e?.title || '')}" autocomplete="off"></div>
  <div class="field"><span class="flabel">Subject</span>${subjectChips(s)}</div>
  <div class="field"><span class="flabel">Kind</span><div class="chips" data-group="kind" data-value="${e?.kind || 'SAC'}">${['SAC', 'Test', 'Exam', 'Oral'].map(x => `<button type="button" class="opt ${(e?.kind || 'SAC') === x ? 'on' : ''}" data-chip="${x}">${x}</button>`).join('')}</div></div>
  <div class="field two"><div><label for="eDate">Date</label><input class="inp" type="date" id="eDate" value="${e?.date || K(addD(today(), 7))}"></div><div><label for="eTime">Start time</label><input class="inp" type="time" id="eTime" value="${(e?.time || '9:00').padStart(5, '0')}"></div></div>
  <div class="sh-foot">${e ? `<button type="button" class="btn danger" data-a="delExam" data-id="${e.id}">${ic('trash')}Delete</button>` : ''}<span class="grow"></span><button type="submit" class="btn acc">${e ? 'Save' : 'Add'}</button></div></form>`);
  $('#ef').addEventListener('submit', ev => {
    ev.preventDefault(); const title = $('#eTitle').value.trim(); if (!title) { $('#eTitle').focus(); return; }
    const v = g => $(`[data-group="${g}"]`).dataset.value;
    const d = { title, sub: v('sub'), kind: v('kind'), date: $('#eDate').value || K(today()), time: ($('#eTime').value || '09:00').replace(/^0(\d)/, '$1'), updated: Date.now() };
    if (e) Object.assign(e, d); else S.exams.push({ id: 'e' + uid(), ...d }); save(); closeSheet(); render(); toast(e ? 'Saved' : `${d.kind} added, ${diffD(P(d.date), today())} days to go`);
  });
}

/* ---------- sheet + toast ---------- */
let sheetEl, scrimEl;
function openSheet(html, wide) {
  closeSheet(true);
  scrimEl = document.createElement('div'); scrimEl.className = 'scrim'; scrimEl.dataset.a = 'closeSheet';
  sheetEl = document.createElement('div'); sheetEl.className = 'sheet' + (wide ? ' wide' : ''); sheetEl.setAttribute('role', 'dialog'); sheetEl.setAttribute('aria-modal', 'true');
  sheetEl.innerHTML = '<div class="grab"></div>' + html;
  document.body.append(scrimEl, sheetEl);
  requestAnimationFrame(() => requestAnimationFrame(() => { scrimEl.classList.add('in'); sheetEl.classList.add('in'); }));
  // drag down to close on phones
  let y0 = null; const grab = $('.grab', sheetEl);
  grab.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; sheetEl.style.transition = 'none'; }, { passive: true });
  grab.addEventListener('touchmove', e => { if (y0 == null) return; const dy = Math.max(0, e.touches[0].clientY - y0); sheetEl.style.transform = `translateY(${dy}px)`; }, { passive: true });
  grab.addEventListener('touchend', e => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; sheetEl.style.transition = ''; sheetEl.style.transform = ''; if (dy > 90) closeSheet(); });
}
function closeSheet(instant) {
  const s = sheetEl, c = scrimEl; sheetEl = scrimEl = null;
  if (!s) return; if (instant) { s.remove(); c.remove(); return; }
  s.classList.remove('in'); c.classList.remove('in'); setTimeout(() => { s.remove(); c.remove(); }, 450);
}
let toastT; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('in'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('in'), 2600); }

/* ---------- STUDY ---------- */
const MODES = { pomo: ['Pomodoro', 25, 5], deep: ['Deep work', 50, 10], sprint: ['Sprint', 15, 3], free: ['Stopwatch', 0, 0] };
let TIMER = ls.get('schoolify:timer', null);
function T() { if (!TIMER) TIMER = { mode: 'pomo', phase: 'focus', running: false, endAt: 0, remaining: 25 * 60, sub: sortedSubjects()[0]?.id || '', startAt: 0, elapsed: 0 }; return TIMER; }
const saveTimer = () => ls.set('schoolify:timer', TIMER);
function tTotal() { const t = T(), m = MODES[t.mode]; return (t.phase === 'focus' ? m[1] : m[2]) * 60; }
function tNow() { const t = T(); if (t.mode === 'free') return t.elapsed + (t.running ? (Date.now() - t.startAt) / 1000 : 0); return t.running ? Math.max(0, (t.endAt - Date.now()) / 1000) : t.remaining; }
const mmss = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const fmtDur = m => m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? m % 60 + 'm' : ''}`.trim() : `${m}m`;
function weekStats() {
  const ws = weekStart(today());
  const days = [...Array(7)].map((_, i) => { const k = K(addD(ws, i)); return { k, min: S.sessions.filter(s => s.date === k).reduce((a, b) => a + b.min, 0) }; });
  const inW = S.sessions.filter(s => s.date >= K(ws) && s.date <= K(addD(ws, 6))); let streak = 0;
  const dates = new Set(S.sessions.map(s => s.date));
  for (let d = today(); ; d = addD(d, -1)) { if (dates.has(K(d))) streak++; else if (K(d) !== K(today())) break; if (streak > 365) break; }
  return { days, total: inW.reduce((a, b) => a + b.min, 0), count: inW.length, streak };
}
function barsHTML(w) { const mx = Math.max(60, ...w.days.map(d => d.min)); return `<div class="bars" role="img" aria-label="Minutes studied each day this week">${w.days.map(d => `<div class="bar ${d.k === K(today()) ? 'today' : ''}"><em>${d.min ? d.min : ''}</em><i style="height:${Math.round(d.min / mx * 78)}%"></i><small>${DOWS[P(d.k).getDay()].slice(0, 1)}</small></div>`).join('')}</div>`; }
function setsHTML() {
  const subs = sortedSubjects();
  const rows = subs.map(s => {
    const decks = S.decks.filter(d => d.sub === s.id).sort((a, b) => (b.created || 0) - (a.created || 0));
    const auto = S.pages.some(p => p.sub === s.id && /<(b|strong)>/.test(p.html || ''));
    if (!decks.length && !auto) return '';
    return `<div class="ag-sec">${esc(s.name)}</div>` + (auto ? `<button class="setrow" data-a="revise" data-sub="${s.id}" style="${pv(s.id)}"><span class="si tint">${ic('note', 'sm')}</span><span class="tmain"><b>From your notes</b><small class="faint">Bold words become cards</small></span>${ic('chevR', 'sm')}</button>` : '') +
      decks.map(d => { const n = d.type === 'quiz' ? (d.questions || []).length : (d.cards || []).length; const lt = d.type === 'flashcards' ? (d.cards || []).filter(c => S.cardstate.map[c.id] === 'learnt').length : 0; return `<button class="setrow" data-a="openDeck" data-id="${d.id}" style="${pv(s.id)}"><span class="si tint">${ic(d.type === 'quiz' ? 'quiz' : 'cards', 'sm')}</span><span class="tmain"><b>${esc(d.title)}</b><small class="faint">${d.type === 'quiz' ? `${n} questions${d.lastScore ? ` · last ${d.lastScore}` : ''}` : `${lt} of ${n} learnt`}${d.source === 'claude' ? ' · by Claude' : ''}</small></span>${ic('chevR', 'sm')}</button>`; }).join('');
  }).join('');
  return rows || `<p class="muted">Make key words bold in your notes to get flashcards, or ask Claude to make a set for you.</p>`;
}
function vStudy() {
  const t = T(), wk = weekStats();
  const ex = S.exams.filter(e => diffD(P(e.date), today()) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  const recent = S.sessions.slice().sort((a, b) => (b.at || 0) - (a.at || 0) || b.date.localeCompare(a.date)).slice(0, 4);
  return header('Study', ex[0] ? `${diffD(P(ex[0].date), today())} days until ${esc(ex[0].kind)}: ${esc(sub(ex[0].sub).name)}` : 'Focus timer, exams and revision') +
    `<div class="study"><section class="card timer span" style="${pv(t.sub)}">
   <div class="chips modes">${['pomo', 'deep', 'sprint', 'custom', 'free'].map(k => [k, MODES[k]]).map(([k, v]) => `<button class="opt ${t.mode === k ? 'on' : ''}" data-a="tMode" data-m="${k}">${v[0]}${k === 'custom' ? ` <span style="opacity:.6;font-weight:500">${v[1]} min</span>` : v[1] ? ` <span style="opacity:.6;font-weight:500">${v[1]}/${v[2]}</span>` : ''}</button>`).join('')}</div>
   <div class="ring ${t.phase === 'break' ? 'brk' : ''} ${timerSetting() ? 'setting' : ''}" id="ring"${timerSetting() ? ` role="slider" tabindex="0" aria-label="Timer length" aria-valuemin="5" aria-valuemax="120" aria-valuenow="${customLen()}" aria-valuetext="${customLen()} minutes"` : ''}><svg viewBox="0 0 120 120"><circle class="trk" cx="60" cy="60" r="52"/><circle class="prg" id="prg" cx="60" cy="60" r="52" stroke-dasharray="326.73" stroke-dashoffset="0"/><circle class="knob" id="knob" r="6" cx="60" cy="8"/></svg>
   <div class="ring-c"><b id="tTime">${mmss(tNow())}</b><small id="tPhase">${timerSetting() ? 'Drag the ring to set the length' : `${t.mode === 'free' ? 'Stopwatch' : t.phase === 'focus' ? 'Focus' : 'Break'} · ${esc(sub(t.sub).name)}`}</small></div></div>
   <div class="cust ${timerSetting() ? 'on' : ''}" id="cust"><div><div class="ci"><button class="iconbtn" data-a="cstep" data-n="-5" aria-label="Five minutes shorter">${ic('minus', 'sm')}</button><input type="range" id="crange" min="5" max="120" step="5" value="${customLen()}" style="--f:${((customLen() - 5) / 115 * 100).toFixed(1)}%" aria-label="Timer length in minutes"><button class="iconbtn" data-a="cstep" data-n="5" aria-label="Five minutes longer">${ic('plus', 'sm')}</button><span class="cval num" id="cval">${customLen()} min</span></div></div></div>
   <div class="tctl"><button class="iconbtn" data-a="tReset" aria-label="Reset">${ic('reset', 'sm')}</button><button class="main" data-a="tGo" id="tGo" aria-label="Start or pause">${ic(t.running ? 'pause' : 'play')}</button><button class="iconbtn" data-a="tSkip" aria-label="${t.mode === 'free' ? 'Finish and log' : 'Skip'}">${ic('skip', 'sm')}</button></div>
   <div class="chips tsubs">${sortedSubjects().map(s => `<button class="opt sub ${t.sub === s.id ? 'on' : ''}" data-a="tSub" data-sub="${s.id}" style="${pv(s.id)}"><span class="dot"></span>${esc(s.name.split(' ')[0])}</button>`).join('')}</div>
   <div class="li" style="padding:14px 4px 0;min-height:0"><div class="lt" style="text-align:left"><b>Chime when a session ends</b><small>Breaks start on their own after each focus block.</small></div><button class="toggle ${S.settings.chime ? 'on' : ''}" data-a="chime" aria-label="Chime"></button></div>
  </section>
  <section class="card"><div class="card-h"><h2>Exams and SACs</h2><button class="btn" data-a="addExam">${ic('plus')}Add</button></div>${ex.length ? ex.map(examRow).join('') : '<p class="muted">Add your exam dates to see countdowns.</p>'}</section>
  <section class="card"><div class="card-h"><h2>Revise</h2><button class="btn" data-a="claudeSheet">${ic('spark')}Claude</button></div>${setsHTML()}</section>
  <section class="card"><div class="card-h"><h2>This week</h2><span class="muted num">${fmtDur(wk.total)}</span></div>${barsHTML(wk)}
   ${recent.length ? `<div class="ag-sec" style="margin-top:16px">Recent sessions</div>${recent.map(s => `<div class="exrow" style="${pv(s.sub)}"><span class="dot"></span><div class="tmain"><b style="font-size:14px">${esc(sub(s.sub).name)}</b></div><span class="muted num">${s.min} min · ${rel(s.date)}</span></div>`).join('')}` : ''}</section></div>`;
}
after.study = () => { tick(); placeKnob(); };
let audioCtx; function chime() { if (!S.settings.chime) return; try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); const now = audioCtx.currentTime;[659.25, 880, 1318.5].forEach((f, i) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, now + i * .14); g.gain.linearRampToValueAtTime(.18, now + i * .14 + .02); g.gain.exponentialRampToValueAtTime(.001, now + i * .14 + 1.2); o.connect(g).connect(audioCtx.destination); o.start(now + i * .14); o.stop(now + i * .14 + 1.3); }); } catch (e) {} }
function logSession(min) { if (min < 1) return; S.sessions.push({ id: 's' + uid(), sub: T().sub, min: Math.round(min), date: K(today()), at: Date.now(), mode: T().mode }); save(); }
function phaseDone(skipped) {
  const t = T(), m = MODES[t.mode];
  if (t.phase === 'focus') { logSession(skipped ? (tTotal() - tNow()) / 60 : m[1]); t.phase = 'break'; t.remaining = m[2] * 60; t.endAt = Date.now() + t.remaining * 1000; t.running = true; if (!skipped) { chime(); toast(`Nice work. ${m[2]} minute break.`); } }
  else { t.phase = 'focus'; t.remaining = m[1] * 60; t.running = false; if (!skipped) { chime(); toast('Break over. Ready when you are.'); } }
  saveTimer(); if (UI.view === 'study' || UI.view === 'home') render(); else updIsland();
}
function tick() {
  if (!Sync.ready || !S.settings.onboarded) return;
  const t = T();
  if (t.running && t.mode !== 'free' && tNow() <= 0) return phaseDone(false);
  const tt = $('#tTime'); if (tt) { tt.textContent = mmss(tNow()); const prg = $('#prg'); const frac = timerSetting() ? customLen() / 120 : t.mode === 'free' ? ((tNow() % 3600) / 3600) : (1 - tNow() / tTotal()); prg.style.strokeDashoffset = (326.73 * (1 - frac)).toFixed(2); const rg = $('#ring'); if (rg && timerSetting()) { rg.setAttribute('aria-valuenow', customLen()); rg.setAttribute('aria-valuetext', customLen() + ' minutes'); } }
  $$('[data-timer]').forEach(x => x.textContent = mmss(tNow()));
  updIsland();
}
setInterval(tick, 500);
function updIsland() {
  const isl = $('#island'), t = TIMER; const show = t && t.running && UI.view !== 'study' && S.settings.onboarded;
  if (!show) { isl.hidden = true; return; }
  const frac = t.mode === 'free' ? ((tNow() % 3600) / 3600) : (1 - tNow() / tTotal());
  const html = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="#333" stroke-width="3"/><circle cx="12" cy="12" r="9" fill="none" stroke="${t.phase === 'break' ? 'var(--tc-green)' : pc(t.sub)}" stroke-width="3" stroke-linecap="round" stroke-dasharray="56.55" stroke-dashoffset="${(56.55 * (1 - frac)).toFixed(1)}" transform="rotate(-90 12 12)"/></svg><span class="isl-l">${t.phase === 'break' ? 'Break' : esc(sub(t.sub).name)}</span><span class="isl-t">${mmss(tNow())}</span>`;
  if (isl.hidden) { isl.hidden = false; isl.dataset.a = 'nav'; isl.dataset.v = 'study'; isl.setAttribute('role', 'button'); isl.setAttribute('aria-label', 'Open study timer'); }
  isl.innerHTML = html;
}

/* ---------- Compass link field (shared by Settings and Welcome) ---------- */
function compassField(idp) {
  const link = S.settings.ical;
  return `<div class="compass" id="${idp}">
   <label class="flabel" for="${idp}-in">Compass calendar link</label>
   <textarea class="inp linkbox" id="${idp}-in" rows="3" inputmode="url" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" placeholder="Paste your link here. It starts with https:// or webcal://">${esc(link)}</textarea>
   <div class="rowbtns"><button type="button" class="btn" data-a="pasteLink" data-f="${idp}">${ic('paste')}Paste</button>${link ? `<button type="button" class="btn ghost" data-a="clearLink" data-f="${idp}">Remove</button>` : ''}<span class="grow"></span><button type="button" class="btn acc" data-a="checkLink" data-f="${idp}">Check and save</button></div>
   <div class="linkmsg" id="${idp}-msg" role="status">${link && EVENTS.at ? `Connected. ${EVENTS.list.filter(e => !e.allDay).length} classes, updated ${ago(EVENTS.at)}.` : ''}</div>
   <details class="how"><summary>Where do I find this link?</summary><ol><li>Open Compass in a web browser (the website, not the app) and go to your <b>Calendar</b>.</li><li>Look for the <b>Sharing</b>, <b>Subscribe</b> or <b>iCal</b> option and copy the link it gives you.</li><li>Come back here, tap <b>Paste</b>, then <b>Check and save</b>.</li></ol><p class="faint">The link is private to you. It only lets Lyceum read your timetable and school events.</p></details>
  </div>`;
}

/* ---------- SETTINGS ---------- */
function vPrefs() {
  const tab = UI.ptab === 'general' ? 'general' : 'look';
  return header('Settings', tab === 'look' ? 'Make it yours' : `Lyceum ${APP_VERSION}`) + `<div class="ptabs"><div class="seg ptab" role="group" aria-label="Settings sections"><span class="th"></span><button data-a="ptab" data-v="look" aria-pressed="${tab === 'look'}">${ic('spark', 'sm')}App customisation</button><button data-a="ptab" data-v="general" aria-pressed="${tab === 'general'}">${ic('prefs', 'sm')}Other settings</button></div></div><div class="set" id="pbody">${tab === 'look' ? customiseHTML() : generalHTML()}</div>`;
}
function generalHTML() {
  const st = S.settings;
  const R = st.reminders;
  return `
  <section><h2>Account</h2><div class="list"><div class="li"><span class="avatar">${ic('user', 'sm')}</span><div class="lt">${esc(st.name || 'Your account')}<small id="syncline">${!navigator.onLine ? 'Offline. Changes sync when you’re back online.' : Sync.error ? 'Sync problem. Retrying soon.' : `Synced across your devices${Sync.lastOk ? ', ' + ago(Sync.lastOk) : ''}.`}</small></div></div>
   <div class="li"><div class="lt">Username<small>${esc(ME?.username ? '@' + ME.username : ls.get('schoolify:username', '') ? '@' + ls.get('schoolify:username', '') : 'Used to sign in')}</small></div></div>
   <div class="li"><div class="lt">Password</div><button class="btn" data-a="changePw">Change</button></div>
   <div class="li"><div class="lt">Sign out of this device</div><button class="btn danger" data-a="signOut">${ic('out')}Sign out</button></div></div></section>
  ${ME?.admin ? `<section><h2>Friends</h2><div class="list"><div class="li"><span class="avatar">${ic('user', 'sm')}</span><div class="lt">Invite friends<small>Friends make their own free account with your invite code. They can’t see your things and you can’t see theirs.</small></div><button class="btn" data-a="inviteSheet">Invite</button></div><div class="li"><span class="avatar">${ic('chart', 'sm')}</span><div class="lt">Admin<small>Everyone’s accounts, devices and how much Lyceum is being used. Only you can see it.</small></div><button class="btn" data-a="nav" data-v="admin">Open</button></div></div></section>` : ''}
  ${isStandalone() ? '' : `<section><h2>Install</h2><div class="list"><div class="li"><span class="avatar acc">${ic('phone', 'sm')}</span><div class="lt">Add Lyceum to your ${isIOS() ? 'Home Screen' : /Mac/.test(navigator.userAgent) ? 'Dock' : 'device'}<small>${isIOS() ? 'In Safari, tap the Share button, then Add to Home Screen.' : /Mac/.test(navigator.userAgent) ? 'In Safari, choose File, then Add to Dock. In Chrome, use the install icon in the address bar.' : 'Use your browser’s Install option.'} It then opens like an app and can send reminders.</small></div></div></div></section>`}
  <section><h2>Home</h2><div class="list"><div class="li"><label class="lt" for="nm">Your name</label><input id="nm" class="subname" style="text-align:right;max-width:180px" value="${esc(st.name)}" placeholder="Optional"></div>
   <div class="li" style="flex-wrap:wrap"><div class="lt">Open the app on</div><div class="seg">${[['home', 'Home'], ['brief', 'Brief'], ['calendar', 'Calendar'], ['tasks', 'Tasks']].map(([v, l]) => `<button class="${st.startView === v ? 'on' : ''}" data-a="setStart" data-v="${v}">${l}</button>`).join('')}</div></div></div></section>
  <section id="compass"><h2>Compass timetable</h2><div class="list"><div class="pad">${compassField('cf')}</div></div></section>
  <section><h2>Subjects</h2><div class="list">${sortedSubjects().map(s => `<div class="li sub-li" style="${pv(s.id)}"><span class="dot" style="width:12px;height:12px"></span><div class="subcol"><input class="subname" data-subname="${s.id}" value="${esc(s.name)}" aria-label="Subject name"><input class="subalias" data-subalias="${s.id}" value="${esc(s.aliases || '')}" placeholder="Compass names, e.g. 12BUS" aria-label="Other names for ${esc(s.name)} in Compass"></div><div class="pastels">${Object.entries(PASTELS).map(([n, c]) => `<button class="pst ${s.color === n ? 'on' : ''}" style="--p:${c}" data-a="subColor" data-id="${s.id}" data-c="${n}" aria-label="${n}"></button>`).join('')}</div><button class="iconbtn sm" data-a="delSub" data-id="${s.id}" aria-label="Remove ${esc(s.name)}">${ic('trash', 'sm')}</button></div>`).join('')}
   <button class="li" style="width:100%;color:var(--accent-ink);font-weight:600" data-a="addSub">${ic('plus', 'sm')}Add subject</button></div>
   </section>
  ${classesSection()}
  <section><h2>Reminders</h2><div class="list">
   <div class="li"><span class="avatar">${ic('bell', 'sm')}</span><div class="lt">Notifications on this device<small>${Push.on ? 'On. Reminders arrive even when Lyceum is closed.' : isIOS() && !isStandalone() ? 'Add Lyceum to your Home Screen first, then turn this on from there.' : Push.supported ? 'Off' : 'Not available in this browser.'}</small></div>${Push.on ? `<button class="btn" data-a="testPush">Test</button><button class="btn ghost" data-a="pushOff">Turn off</button>` : `<button class="btn acc" data-a="pushOn" ${Push.supported ? '' : 'disabled'}>Turn on</button>`}</div>
   <div class="li"><div class="lt">Homework reminders</div><button class="toggle ${R.on ? 'on' : ''}" data-a="remTog" data-k="on" aria-label="Homework reminders"></button></div>
   <div class="li"><label class="lt" for="remTime">Remind me at</label><input type="time" class="inp time" id="remTime" value="${R.time.padStart(5, '0')}"></div>
   ${[['dayBefore', 'The day before it’s due'], ['onDay', 'On the morning it’s due'], ['planned', 'On the day I planned to do it'], ['exams', 'The day before an exam or SAC']].map(([k, l]) => `<div class="li"><div class="lt">${l}</div><button class="toggle ${R[k] ? 'on' : ''}" data-a="remTog" data-k="${k}" aria-label="${l}"></button></div>`).join('')}</div></section>
  ${compassDesktopSection()}
  ${driveSection()}
  ${notionSection()}
  <section><h2>Claude</h2><div class="list"><div class="li"><span style="color:var(--accent-ink)">${ic('spark')}</span><div class="lt">Connect Claude<small>Claude reads your notes and adds flashcards and quizzes, using your own Claude plan. No API key.</small></div><button class="btn acc" data-a="claudeSheet">Set up</button></div></div></section>
  <p class="app-foot">Lyceum ${APP_VERSION} · <button class="link" data-a="whatsNew">What’s new</button> · © ${new Date().getFullYear()} Swifty</p>`;
}
after.prefs = () => {
  document.querySelectorAll('.seg .th').forEach(t => placeThumb(t.parentElement, false));
  $('#nm')?.addEventListener('input', debounce(e => { S.settings.name = e.target.value; save(); }, 400));
  $$('[data-subname]').forEach(i => i.addEventListener('change', e => { const s = S.subjects.find(x => x.id === i.dataset.subname); s.name = e.target.value.trim() || s.name; recolourEvents(); save(); renderShell(); }));
  $$('[data-subalias]').forEach(i => i.addEventListener('change', e => { const s = S.subjects.find(x => x.id === i.dataset.subalias); s.aliases = e.target.value.trim(); recolourEvents(); save(); render(); }));
  $('#remTime')?.addEventListener('change', e => { S.settings.reminders.time = e.target.value || '16:00'; save(); toast('Reminder time saved'); });
  $('#accCustom')?.addEventListener('input', debounce(e => { S.settings.accent = e.target.value; applyTheme(); save(); }, 150));
  $('#accCustom')?.addEventListener('change', () => render());
  $$('[data-a2="linkClass"]').forEach(sel => sel.addEventListener('change', () => linkClass(sel.dataset.title, sel.value, sel.dataset.guess)));
  if (UI.scrollTo) { document.getElementById(UI.scrollTo)?.scrollIntoView({ block: 'start' }); UI.scrollTo = null; }
};
function prettyClassName(t) { return t.replace(/^\s*(class|period\s*\d+)\s*[:\-]\s*/i, '').replace(/\s+/g, ' ').trim().slice(0, 40) || t; }
function classesSection() {
  const list = classList(); if (!list.length) return '';
  const unl = list.filter(c => !c.sub && !c.none);
  const opts = c => `<option value="">${c.sub ? '' : c.none ? 'No subject' : 'Choose…'}</option>${sortedSubjects().map(s => `<option value="${s.id}" ${c.sub === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}${c.guess && !subjectByName(c.guess) ? `<option value="__guess">New: ${esc(c.guess)}</option>` : ''}<option value="__new">New subject…</option><option value="__none">Not a subject</option>`;
  return `<section id="classes"><h2>Your Compass classes</h2><p class="muted sec-note">Compass uses codes like 11VCEMM1B. Lyceum guesses the subject for each one. Pick a different subject here if it got one wrong.</p><div class="list">${list.map(c => `<div class="li cls-li" style="${pv(c.sub)}"><span class="dot${c.sub ? "" : " nodot"}"></span><div class="lt"><b class="code">${esc(c.key)}</b><small>${c.sub ? esc(sub(c.sub).name) : c.none ? 'Not a subject' : c.guess ? `Looks like ${esc(c.guess)}` : isNotSubject(classCode(c.key)) ? 'Probably homegroup or study' : 'Not linked yet'} · ${c.n} class${c.n > 1 ? 'es' : ''}</small></div><select class="inp sel" data-a2="linkClass" data-title="${esc(c.key)}" data-guess="${esc(c.guess)}" aria-label="Subject for ${esc(c.key)}">${opts(c)}</select></div>`).join('')}
   ${unl.length ? `<button class="li" style="width:100%;color:var(--accent-ink);font-weight:600" data-a="subsFromCompass">${ic('spark', 'sm')}Sort out the ${unl.length > 1 ? unl.length + ' unlinked classes' : 'unlinked class'} for me</button>` : ''}</div></section>`;
}
function newSubject(name, alias) {
  const used = new Set(S.subjects.map(s => s.color));
  const c = Object.keys(PASTELS).find(x => !used.has(x)) || Object.keys(PASTELS)[S.subjects.length % 12];
  const s = { id: 's' + uid(), name, color: c, aliases: alias || '', order: S.subjects.length };
  S.subjects.push(s); return s;
}
// Make (or reuse) a subject for a class code, using the guessed name when there is one.
function addSubjectFromTitle(key) {
  const guess = guessSubjectName(classCode(key));
  const existing = guess && subjectByName(guess);
  if (existing) { addAlias(existing, key); return existing; }
  return newSubject(guess || prettyClassName(key), key);
}
function addAlias(s, key) { const a = String(s.aliases || '').split(',').map(x => x.trim()).filter(Boolean); if (!a.some(x => x.toLowerCase() === key.toLowerCase())) a.push(key); s.aliases = a.join(', '); }
function unlinkEverywhere(key) {
  const k = key.toLowerCase();
  for (const s of S.subjects) s.aliases = String(s.aliases || '').split(',').map(x => x.trim()).filter(x => x && x.toLowerCase() !== k).join(', ');
  S.settings.classNone = (S.settings.classNone || []).filter(x => x !== key);
}
function linkClass(key, to, guess) {
  if (!to) return;
  unlinkEverywhere(key);
  if (to === '__none') S.settings.classNone = [...(S.settings.classNone || []), key];
  else if (to === '__guess') addSubjectFromTitle(key);
  else if (to === '__new') {
    const name = (prompt(`Subject name for ${key}`, guess || prettyClassName(key)) || '').trim();
    if (!name) { render(); return; }
    const ex = S.subjects.find(x => x.name.toLowerCase() === name.toLowerCase());
    if (ex) addAlias(ex, key); else newSubject(name.slice(0, 40), key);
  }
  else { const s = S.subjects.find(x => x.id === to); if (s) addAlias(s, key); }
  recolourEvents(); save(); render(); toast(to === '__none' ? 'Marked as not a subject' : 'Linked');
}
function linkAllClasses() { for (const [k] of unlinkedClassTitles()) { if (isNotSubject(classCode(k))) S.settings.classNone = [...(S.settings.classNone || []), k]; else addSubjectFromTitle(k); } recolourEvents(); }

/* ---------- Claude ---------- */
async function claudeSheet() {
  openSheet(`<div class="sh-h"><h2>Connect Claude</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
  <p class="muted" style="margin-top:0">Claude connects to Lyceum like a plugin. It uses your own Claude plan, so there’s no API key and nothing extra to pay.</p>
  <div class="field"><span class="flabel">Your private connector link</span><div class="copyrow"><input class="inp" id="mcpLink" readonly value="Loading…"><button class="btn acc" data-a="copyLink">${ic('copy')}Copy</button></div></div>
  <div class="steps"><b>Set it up once</b><ol><li>Copy the link above.</li><li>In Claude (claude.ai or the app), open <b>Settings</b>, then <b>Connectors</b>, then <b>Add custom connector</b>.</li><li>Name it <b>Lyceum</b>, paste the link and press <b>Add</b>.</li><li>In a chat, turn Lyceum on from the tools menu and ask something like <b>“Make flashcards from my Business AOS 1 notes”</b>.</li></ol></div>
  <div class="note-box">${ic('info')}<span>Claude can read your notes, tasks and exam dates, and add flashcards, quizzes, tasks and note pages. Sets show up under Study, then Revise. Keep this link private. If it gets shared, make a new one.</span></div>
  <div class="sh-foot"><button class="btn ghost" data-a="newLink">Make a new link</button><span class="grow"></span><button class="btn" data-a="closeSheet">Done</button></div>`);
  try { $('#mcpLink').value = await connectorLink(true); } catch { $('#mcpLink').value = 'Couldn’t load your link. Check your connection.'; }
}

/* ---------- WELCOME (first run) ---------- */
const COMMON_SUBJECTS = ['English', 'Maths Methods', 'General Maths', 'Specialist Maths', 'Biology', 'Chemistry', 'Physics', 'Psychology', 'Business Management', 'Economics', 'Accounting', 'Legal Studies', 'History', 'Geography', 'Health & PE', 'Visual Arts', 'Media', 'Music', 'Drama', 'Computing', 'French', 'Japanese', 'Chinese', 'Indonesian'];
let W = { step: 0, picks: [] };
function renderWelcome() {
  document.body.classList.add('welcome-on');
  $('#side').innerHTML = ''; $('#tabbar').innerHTML = '';
  const steps = ['name', 'subjects', 'compass', 'done'];
  const s = steps[W.step];
  let body = '';
  if (s === 'name') body = `<div class="wl-ic">${LOGO}</div><h1>Welcome to Lyceum</h1><p class="muted">Your timetable, homework, notes and study in one place. It syncs between your phone and laptop.</p>
    <div class="field" style="text-align:left;margin-top:22px"><label class="flabel" for="wName">What should we call you?</label><input class="inp big" id="wName" value="${esc(S.settings.name)}" placeholder="Your first name" autocomplete="given-name"></div>`;
  if (s === 'subjects') {
    const have = new Set(S.subjects.map(x => x.name));
    body = `<h1>Your subjects</h1><p class="muted">Tap the ones you take. You can rename them and pick colours later.</p>
    <div class="chips wl-chips">${[...new Set([...COMMON_SUBJECTS, ...W.picks])].map(n => `<button type="button" class="opt ${W.picks.includes(n) || have.has(n) ? 'on' : ''}" data-a="wPick" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div>
    <div class="copyrow" style="margin-top:14px"><input class="inp" id="wOther" placeholder="Another subject"><button class="btn" data-a="wAdd">${ic('plus')}Add</button></div>`;
  }
  if (s === 'compass') body = `<h1>Connect Compass</h1><p class="muted">Paste your Compass calendar link and your classes show up on the calendar. You can do this later in Settings.</p><div style="text-align:left;margin-top:18px">${compassField('wf')}</div>`;
  if (s === 'done') body = `<div class="wl-ic">${ic('check')}</div><h1>You’re all set${S.settings.name ? ', ' + esc(S.settings.name) : ''}</h1><p class="muted">Add Lyceum to your Home Screen or Dock so it opens like an app, then turn on reminders in Settings.</p>`;
  $('#main').innerHTML = `<div class="welcome view"><div class="wl-card card"><div class="wl-dots">${steps.map((_, i) => `<i class="${i === W.step ? 'on' : i < W.step ? 'past' : ''}"></i>`).join('')}</div>${body}
   <div class="sh-foot" style="margin-top:22px">${W.step > 0 && s !== 'done' ? `<button class="btn ghost" data-a="wBack">Back</button>` : '<span></span>'}<span class="grow"></span>${s === 'compass' ? `<button class="btn ghost" data-a="wNext">${S.settings.ical ? 'Next' : 'Skip for now'}</button>` : ''}${s !== 'compass' ? `<button class="btn acc" data-a="wNext">${s === 'done' ? 'Open Lyceum' : 'Next'}</button>` : ''}</div></div></div>`;
  if (s === 'name') setTimeout(() => $('#wName')?.focus(), 200);
}
function wNext() {
  const steps = ['name', 'subjects', 'compass', 'done'];
  const s = steps[W.step];
  if (s === 'name') { S.settings.name = $('#wName').value.trim(); save(); }
  if (s === 'subjects') {
    const used = new Set(S.subjects.map(x => x.color)); const keys = Object.keys(PASTELS);
    for (const n of W.picks) if (!S.subjects.some(x => x.name === n)) { const c = keys.find(x => !used.has(x)) || keys[S.subjects.length % keys.length]; used.add(c); S.subjects.push({ id: 's' + uid(), name: n, color: c, aliases: '', order: S.subjects.length }); }
    W.picks = []; recolourEvents(); save();
  }
  if (s === 'done') { S.settings.onboarded = true; ls.set('lyceum:seenVersion', APP_VERSION); save(); UI.view = 'home'; render(); return; }
  W.step++; renderWelcome();
}

/* ---------- SIGN IN ---------- */
// mode 'in' = sign in; 'join' = make an account with a friend's invite code; 'setup' = the very first account (needs the server's setup code)
function showLoading(msg) { document.body.classList.add('welcome-on'); $('#main').innerHTML = `<div class="welcome"><div class="loading"><span class="spinner"></span><p class="muted">${esc(msg)}</p></div></div>`; }
function renderAuth(mode = 'in', err = '', keep = {}) {
  document.body.classList.add('welcome-on');
  $('#side').innerHTML = ''; $('#tabbar').innerHTML = '';
  const make = mode !== 'in', setup = mode === 'setup';
  const invite = keep.code ?? new URLSearchParams(location.search).get('invite') ?? '';
  $('#main').innerHTML = `<div class="welcome view"><div class="wl-card card auth">
   <div class="wl-ic">${LOGO}</div><h1>Lyceum</h1><p class="muted">${setup ? 'Welcome! Make the first account.' : make ? 'Make your own free account. Your notes and tasks are private to you and sync between your phone and laptop.' : 'Sign in to open Lyceum on this device.'}</p>
   <form id="authf" style="margin-top:16px">
   ${make ? `<div class="field"><label class="flabel" for="aCode">${setup ? 'Setup code' : 'Invite code'}</label><input class="inp" id="aCode" value="${esc(invite)}" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" required><small class="faint">${setup ? 'The one-time code Claude gave you.' : 'The friend who shared Lyceum can find it in Settings.'}</small></div>
   <div class="field"><label class="flabel" for="aName">First name</label><input class="inp" id="aName" autocomplete="given-name" value="${esc(keep.name || '')}"></div>` : ''}
   <div class="field"><label class="flabel" for="aUser">Username</label><input class="inp" id="aUser" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required value="${esc(keep.user || ls.get('schoolify:username', ''))}" ${make ? 'pattern="[A-Za-z0-9][A-Za-z0-9._\\-]{2,23}"' : ''}>${make ? '<small class="faint">3 to 24 letters or numbers. You’ll use it to sign in.</small>' : ''}</div>
   <div class="field"><label class="flabel" for="aPw">${make ? 'Choose a password' : 'Password'}</label><input class="inp" id="aPw" type="password" autocomplete="${make ? 'new-password' : 'current-password'}" minlength="8" required>${make ? '<small class="faint">At least 8 characters.</small>' : ''}</div>
   ${make ? `<div class="field"><label class="flabel" for="aPw2">Type it again</label><input class="inp" id="aPw2" type="password" autocomplete="new-password" minlength="8" required></div>` : ''}
   <div class="autherr" role="alert">${esc(err)}</div>
   <button class="btn acc big" type="submit" id="authGo">${make ? 'Make my account' : 'Sign in'}</button>
   ${setup ? '' : `<button class="btn ghost authswap" type="button" id="authSwap">${make ? 'I already have an account' : 'New here? Make an account'}</button>`}</form></div></div>`;
  (make || !$('#aUser').value ? (make ? $('#aCode').value ? $('#aName') : $('#aCode') : $('#aUser')) : $('#aPw')).focus();
  $('#authSwap')?.addEventListener('click', () => renderAuth(make ? 'in' : 'join', '', { user: $('#aUser').value }));
  $('#authf').addEventListener('submit', async e => {
    e.preventDefault();
    const password = $('#aPw').value, username = $('#aUser').value.trim().toLowerCase();
    if (make && password !== $('#aPw2').value) { $('.autherr').textContent = 'The two passwords don’t match.'; return; }
    const keep = { code: make ? $('#aCode').value : undefined, name: make ? $('#aName').value : '', user: username };
    const b = $('#authGo'); b.disabled = true; b.textContent = make ? 'Making your account…' : 'Signing in…';
    try {
      const r = await api(make ? 'signup' : 'login', { method: 'POST', body: make ? { code: keep.code, password, username, name: keep.name.trim() } : { username, password } });
      ls.set('schoolify:username', username); ls.set('schoolify:uid', r.uid); ME = null; api('me').then(m => { ME = m; if (UI.view === 'prefs') render(); }).catch(() => {});
      if (new URLSearchParams(location.search).has('invite')) history.replaceState(null, '', location.pathname);
      await startSession({ id: userKey(r.uid) });
    } catch (er) {
      renderAuth(mode, er.status ? er.message : 'Couldn’t reach Lyceum. Check your internet and try again.', keep);
    }
  });
}
// This device keeps a copy per account. The first account keeps its old name so nothing re-downloads.
const userKey = uid => (uid === 1 || uid == null) ? 'me' : 'u' + uid;
