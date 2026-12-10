'use strict';
/* Lyceum 3.1: the Morning brief (and its holiday version), what to bring, Siri and Shortcuts,
   timetable compare with friends, app icons. Loaded after look.js. */

Object.assign(I, {
  users: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3 19.5a6 6 0 0 1 12 0"/><circle cx="16.5" cy="9.5" r="2.6"/><path d="M15.8 14.1a5 5 0 0 1 5.7 5.4"/>',
  door: '<path d="M5 20.5h14M7 20.5V4.5h10v16"/><circle cx="14" cy="12.5" r=".7" fill="currentColor"/>',
  bag: '<path d="M5.5 8.5h13l-1 12h-11z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>',
  mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>',
  wave: '<path d="M3 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 3 2"/><path d="M3 19c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 3 2"/><circle cx="16" cy="7" r="3"/>',
  swap: '<path d="M7 4.5 4 7.5l3 3M4 7.5h12M17 13.5l3 3-3 3M20 16.5H8"/>',
});

/* ---------- settings ---------- */
const BF_DEF = { auto: true, push: true, time: '07:30', holiday: 'auto', every: [] };
const BF = () => Object.assign({}, BF_DEF, S.settings.brief || {});
const setBF = patch => { S.settings.brief = Object.assign(BF(), patch); save(); };

/* ---------- reading the timetable ---------- */
const realClasses = () => EVENTS.list.filter(e => !e.allDay && e.kind !== 'event');
const clsOn = k => classesOn(k).filter(e => e.kind !== 'event').sort((a, b) => a.start - b.start);
// The day the brief is about: today until its last class ends, then the next day with classes (within the next 5 days).
function briefTarget() {
  const now = Date.now(), tk = K(today()), tc = clsOn(tk);
  if (tc.length && tc[tc.length - 1].end > now) return { k: tk, today: true };
  for (let i = 1; i <= 5; i++) { const k = K(addD(today(), i)); if (clsOn(k).length) return { k, today: false }; }
  return { k: tk, today: true, none: true };
}
// Holidays: no classes for a week or more (or switched on by hand). back = the first school day after, if the timetable knows it.
// A Compass event like "Exempt - 2026 Y10 Formal Learning Completed" means classes are over for the year.
const YEAR_DONE = /formal\s+learning\s+(is\s+)?complete|learning\s+completed|classes\s+(have\s+)?(finished|completed)/i;
function yearDone() {
  const now = Date.now();
  return EVENTS.list.filter(e => YEAR_DONE.test(e.title || '') && e.start <= now && e.start > now - 150 * 864e5).sort((a, b) => b.start - a.start)[0] || null;
}
function holidayInfo() {
  const m = BF().holiday; if (m === 'off') return null;
  const yd = yearDone();
  if (yd) { // classes later this year don't count any more; school is back with the first class of next year
    const y = new Date(yd.start).getFullYear(), nx = realClasses().filter(e => e.start >= today().getTime() && new Date(e.start).getFullYear() > y).sort((a, b) => a.start - b.start)[0];
    const yr = (yd.title.match(/\b(?:Y|Yr|Year)\s?(\d{1,2})\b/i) || [])[1];
    return { back: nx ? K(new Date(nx.start)) : null, done: yr ? `Year ${yr} classes are finished. ` : 'Classes are finished for the year. ' };
  }
  const t0 = today().getTime(), nxt = realClasses().filter(e => e.start >= t0).sort((a, b) => a.start - b.start)[0];
  const back = nxt && diffD(new Date(nxt.start), today()) >= 3 ? K(new Date(nxt.start)) : null;
  if (m === 'on') return { back };
  if (!realClasses().length) return null;
  if (!nxt) return { back: null };
  return diffD(new Date(nxt.start), today()) >= 7 ? { back } : null;
}
// The room a subject is usually in (needs a few classes to be sure)
const usualRoom = (() => { let at = -1, map = {}; return sid => {
  if (at !== EVENTS.at + EVENTS.list.length) { at = EVENTS.at + EVENTS.list.length; map = {}; const c = {}; for (const e of realClasses()) if (e.sub && e.loc) { const m = (c[e.sub] ||= {}); m[e.loc] = (m[e.loc] || 0) + 1; }
    for (const [s, m] of Object.entries(c)) { const tot = Object.values(m).reduce((a, b) => a + b, 0), [loc, n] = Object.entries(m).sort((a, b) => b[1] - a[1])[0]; if (tot >= 4 && n / tot >= .6) map[s] = loc; } }
  return S.subjects.find(x => x.id === sid)?.room || map[sid] || '';
}; })();
function changesOn(k) {
  const out = [];
  for (const c of clsOn(k)) {
    const u = c.sub ? usualRoom(c.sub) : '', per = c.period ? `, period ${c.period}` : '';
    if (c.loc && u && c.loc.toLowerCase() !== u.toLowerCase()) out.push({ kind: 'room', c, from: u, to: c.loc, text: `${evName(c)}${per}`, say: `${evName(c)} has moved to ${c.loc}` });
    const t = c.sub && typeof sessionTeacher === 'function' && c.staff ? sessionTeacher(c, c.sub)?.[0] : null;
    if (t?.relief) out.push({ kind: 'relief', c, text: `${evName(c)}${per}`, say: `${evName(c)} has a relief teacher` });
  }
  for (const e of allDayOn(k)) out.push({ kind: 'event', text: e.title, say: e.title });
  return out;
}
const bringFor = k => {
  const out = BF().every.map(n => ({ n, why: 'Every day' })), seen = new Set(out.map(x => x.n.toLowerCase()));
  for (const c of clsOn(k)) { const s = c.sub && S.subjects.find(x => x.id === c.sub); for (const n of (s?.bring || [])) if (!seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); out.push({ n, why: s.name }); } }
  for (const t of S.tasks) if (!t.done && t.due === k && /prac|write-?up|assignment|sheet|form|permission|book/i.test(t.title) && !seen.has(t.title.toLowerCase())) { seen.add(t.title.toLowerCase()); out.push({ n: t.title, why: `${sub(t.sub).name}, due today` }); }
  return out;
};
const packKey = k => `lyceum:packed:${USER?.id || 0}:${k}`;
const fmtTs = ms => fmtT(hm(new Date(ms))).replace(/ ?[ap]m$/, '');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : (w.endsWith('s') ? 'es' : 's')}`;
const nextExams = (days = 14) => S.exams.filter(e => { const n = diffD(P(e.date), today()); return n >= 0 && n <= days; }).sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
const openTasks = () => S.tasks.filter(t => !t.done).sort((a, b) => a.due.localeCompare(b.due));
const dayWord = (k, base = K(today())) => k === base ? 'today' : diffD(P(k), P(base)) === 1 ? 'tomorrow' : `on ${DOW[P(k).getDay()]}`;

/* ---------- the brief as words: the summary line, Siri and the notification ---------- */
function briefWords(k, opts = {}) {
  const cls = clsOn(k), chg = changesOn(k), first = cls[0], tk = K(today());
  const dueToday = S.tasks.filter(t => !t.done && t.due === k), over = S.tasks.filter(t => !t.done && t.due < (k > tk ? k : tk));
  const ex = nextExams(7)[0];
  const parts = [];
  if (cls.length) parts.push(`${opts.short ? '' : 'You have '}${plural(cls.length, 'class')}${first ? `, starting with ${evName(first)} at ${fmtTs(first.start)}${first.loc ? ' in ' + first.loc : ''}` : ''}.`);
  else parts.push('No classes.');
  for (const c of chg.filter(c => c.kind !== 'event').slice(0, 2)) parts.push(c.say + '.');
  if (dueToday.length) parts.push(dueToday.length === 1 ? `${dueToday[0].title} is due ${dayWord(k, opts.base || tk)}.` : `${plural(dueToday.length, 'thing')} due ${dayWord(k, opts.base || tk)}.`);
  if (over.length && !opts.short) parts.push(`${plural(over.length, 'task')} overdue.`);
  if (ex) { const n = diffD(P(ex.date), P(k)); if (n >= 0) parts.push(`${sub(ex.sub).name} ${ex.kind.toLowerCase()} ${n === 0 ? 'is today' : n === 1 ? 'is tomorrow' : `in ${n} days`}.`); }
  const br = bringFor(k).filter(b => b.why !== 'Every day').slice(0, 3).map(b => /^[A-Z]{2,}/.test(b.n) || /^The /.test(b.n) ? b.n : b.n[0].toLowerCase() + b.n.slice(1));
  if (br.length && !opts.short) parts.push(`Bring ${br.length > 1 ? br.slice(0, -1).join(', ') + ' and ' + br[br.length - 1] : br[0]}.`);
  return parts.join(' ');
}
function holidayWords(h) {
  const n = h.back ? diffD(P(h.back), today()) : 0, ts = openTasks();
  return `Happy holidays! ${h.back ? `No school for ${n} days, until ${fmtLong(P(h.back))}.` : 'Relax and enjoy the break.'} ${ts.length ? `You have ${plural(ts.length, 'holiday task')}${ts[0] ? `, next is ${ts[0].title}` : ''}.` : 'No holiday homework.'}`;
}

/* ---------- the Morning brief screen ---------- */
function vBrief() {
  ls.set(`lyceum:briefSeen:${USER?.id || 0}`, K(today()));
  const h = holidayInfo();
  return h ? holidayBrief(h) : schoolBrief();
}
function briefHead(eyebrow, title, lede, acts = '') {
  return `<header class="bf-head"><div class="bf-ht"><p class="bf-eb"><span class="bf-pill">${ic('sun', 'sm')}Morning brief</span>${eyebrow}</p><h1>${title}</h1><p class="bf-lede">${lede}</p></div>
   <div class="bf-acts">${acts}<button class="btn" data-a="briefPrefs" aria-label="Brief settings">${ic('bell', 'sm')}<span class="dsk">Brief settings</span></button><button class="btn acc dsk" data-a="nav" data-v="home">${ic('check', 'sm')}Got it</button>
   <button class="iconbtn phone-only" data-a="search" aria-label="Search">${ic('search', 'sm')}</button><button class="iconbtn phone-only" data-a="nav" data-v="prefs" aria-label="Settings">${ic('prefs', 'sm')}</button></div></header>`;
}
const boldLede = s => esc(s).replace(/(\d+ class(es)?)/, '<b>$1</b>').replace(/starting with ([^.]+?)( at [\d:apm]+)( in [^.]+)?\./, (m, a, b, c) => `starting with <b>${a}${b}${c || ''}</b>.`).replace(/([^.]*has moved to [^.]+\.)/, '<b>$1</b>').replace(/([^.]* is (tomorrow|today)\.)$/, '<b>$1</b>');
function schoolBrief() {
  const tg = briefTarget(), k = tg.k, d = P(k), tk = K(today()), hr = new Date().getHours();
  const nm = S.settings.name?.trim(), g = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const cls = clsOn(k), chg = changesOn(k);
  const title = tg.today ? `${g}${nm ? ', ' + esc(nm) : ''}` : `Ready for ${k === K(addD(today(), 1)) ? 'tomorrow' : DOW[d.getDay()]}${nm ? ', ' + esc(nm) : ''}`;
  const eyebrow = tg.today ? fmtLong(d) : `${fmtLong(d)} · ${tg.today ? '' : 'next school day'}`;
  const lede = !S.settings.ical && !cls.length ? 'Add your Compass timetable in Settings and your classes, room changes and what to bring show up here every morning.' : boldLede(briefWords(k));
  return `<div class="bf">${briefHead(eyebrow, title, lede)}
   <div class="bf-grid"><div class="bf-col">
    ${chg.length ? `<section class="bf-alert bf-in">${ic('door')}<div><h3>${tg.today ? 'Changes today' : 'Changes'}</h3>${chg.map(c => c.kind === 'room' ? `<p>${esc(c.text)}: <s>${esc(c.from)}</s> → <b>${esc(c.to)}</b></p>` : c.kind === 'relief' ? `<p>${esc(c.text)}: <b>Relief teacher</b></p>` : `<p><b>${esc(c.text)}</b></p>`).join('')}</div></section>` : ''}
    <section class="card bf-card bf-in"><div class="card-h"><h2>${tg.today ? 'Today’s classes' : `${DOW[d.getDay()]}’s classes`}</h2>${cls.length ? `<span class="faint num">${fmtTs(cls[0].start)} to ${fmtTs(cls[cls.length - 1].end)}</span>` : ''}</div>
     ${cls.length ? briefStrip(cls) + briefRows(cls, chg) : `<div class="bf-empty">${ic(P(k).getDay() % 6 === 0 ? 'sun' : 'coffee')}<span>${S.settings.ical ? 'No classes on this day.' : 'Your classes show here once your timetable is added.'}</span>${S.settings.ical ? '' : `<button class="btn" data-a="nav" data-v="prefs" data-scroll="compass">Add timetable</button>`}</div>`}</section>
    ${nudgeHTML(k)}
   </div><div class="bf-col">
    ${bringHTML(k)}
    ${dueHTML(k)}
    ${examsHTML()}
   </div></div></div>`;
}
function briefStrip(cls) {
  const segs = []; cls.forEach((c, i) => { const p = cls[i - 1]; if (p && c.start - p.end >= 10 * 6e4) segs.push(`<i class="gap" style="flex:${(c.start - p.end) / 6e4}"></i>`); segs.push(`<i style="${pv(c.sub)};flex:${(c.end - c.start) / 6e4}"></i>`); });
  return `<div class="bf-strip">${segs.join('')}</div>`;
}
function briefRows(cls, chg) {
  const now = Date.now();
  return `<div class="bf-cls">${cls.map((c, i) => {
    const p = cls[i - 1], gap = p && c.start - p.end >= 10 * 6e4 ? `<div class="bf-brk">${(c.start - p.end) / 6e4 >= 35 ? 'Lunch' : 'Recess'}</div>` : '';
    const mv = chg.find(x => x.kind === 'room' && x.c === c), rl = chg.find(x => x.kind === 'relief' && x.c === c);
    const meta = [teacherOf(c) || '', c.period ? `Period ${c.period}` : '', rl ? 'Relief teacher' : ''].filter(Boolean).join(' · ');
    const live = now >= c.start && now < c.end, past = c.end <= now;
    return `${gap}<div class="bf-c ${live ? 'live' : ''} ${past ? 'past' : ''}" style="${pv(c.sub)}"${c.sub ? ` data-a="openSession" data-key="${esc(c.key || '')}" role="button" tabindex="0"` : ''}><div class="t num">${fmtTs(c.start)}<small>${fmtTs(c.end)}</small></div><div class="n"><b><i></i>${esc(evName(c))}${live ? '<span class="bf-now">Now</span>' : ''}</b>${meta ? `<small>${esc(meta)}</small>` : ''}</div>${c.loc ? `<span class="bf-room ${mv ? 'moved' : ''}">${mv ? `<s>${esc(mv.from)}</s>` : ''}${esc(c.loc)}</span>` : ''}</div>`;
  }).join('')}</div>`;
}
function nudgeHTML(k) {
  const ex = nextExams(7)[0]; if (!ex) return '';
  const sid = ex.sub, last = S.sessions.filter(s => s.sub === sid).sort((a, b) => (b.at || 0) - (a.at || 0))[0];
  const n = diffD(P(ex.date), today()), when = n === 0 ? 'is today' : n === 1 ? 'is tomorrow' : `is in ${n} days`;
  const lastTxt = last ? `Your last session was ${rel(last.date).toLowerCase() === 'today' ? 'today' : rel(last.date) === 'Yesterday' ? 'yesterday' : rel(last.date)}.` : 'You haven’t studied it in Lyceum yet.';
  return `<section class="bf-nudge bf-in" style="${pv(sid)}"><span class="bf-ni">${ic('study', 'sm')}</span><div><h3>${new Date().getHours() < 12 ? 'Before school' : 'Tonight'}: 20 min of ${esc(sub(sid).name)}</h3><p>${esc(ex.title)} ${when}. ${lastTxt}</p></div><button class="btn" data-a="briefStudy" data-sub="${sid}">${ic('play', 'sm')}Start</button></section>`;
}
function bringHTML(k) {
  const items = bringFor(k), packed = new Set(ls.get(packKey(k), []));
  const n = items.filter(b => packed.has(b.n)).length;
  return `<section class="card bf-card bf-in"><div class="card-h"><h2>${k === K(today()) ? 'Bring today' : 'Bring'}</h2>${items.length ? `<span class="faint num" id="bfPackN">${n} of ${items.length} packed</span>` : `<button class="link" data-a="bringEdit">Set up</button>`}</div>
   ${items.length ? `<div class="bf-bring">${items.map(b => `<button class="bf-item ${packed.has(b.n) ? 'on' : ''}" data-a="bringTog" data-k="${k}" data-n="${esc(b.n)}" aria-pressed="${packed.has(b.n)}"><span class="bx">${NIC.tick}</span><span><b>${esc(b.n)}</b><small>${esc(b.why)}</small></span></button>`).join('')}</div><button class="link bf-edit" data-a="bringEdit">Change what each subject needs</button>`
    : `<p class="muted bf-p">Tell Lyceum what each subject needs once (a lab coat for Chemistry, a calculator for Maths) and it lists it on the right days.</p>`}</section>`;
}
function dueHTML(k) {
  const tk = K(today()), next = K(addD(P(k), 1));
  const list = S.tasks.filter(t => !t.done && (t.due < tk || t.due === k || t.due === next || (k !== tk && t.due >= tk && t.due <= k))).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 6);
  return `<section class="card bf-card bf-in"><div class="card-h"><h2>Due</h2><button class="link" data-a="nav" data-v="tasks">All tasks</button></div>${list.length ? `<div class="tlist">${list.map(t => taskRow(t)).join('')}</div>` : `<div class="bf-empty sm">${ic('check')}<span>Nothing due ${k === tk ? 'today or tomorrow' : 'soon'}.</span></div>`}</section>`;
}
function examsHTML(days = 14, title = 'Exams coming up') {
  const ex = nextExams(days).slice(0, 4); if (!ex.length) return '';
  return `<section class="card bf-card bf-in"><div class="card-h"><h2>${title}</h2><button class="link" data-a="nav" data-v="study">Study</button></div><div class="tlist">${ex.map(examRow).join('')}</div></section>`;
}
function holidayBrief(h) {
  const nm = S.settings.name?.trim(), ts = openTasks(), n = h.back ? diffD(P(h.back), today()) : null;
  const done = S.tasks.filter(t => t.done && t.doneAt && t.doneAt > Date.now() - 21 * 864e5).length;
  const mo = today().getMonth(), xmas = mo === 11 || mo === 0;
  const lede = `${h.done || ''}${n ? `No school for <b>${n} days</b>, until ${fmtLong(P(h.back))}. ` : 'School’s out. '}${ts.length ? `You’ve got <b>${plural(ts.length, 'thing')}</b> to get done over the break, so do a little now and then and enjoy the rest.` : 'No holiday homework, so properly switch off.'}`;
  return `<div class="bf hol">${briefHead(fmtLong(today()), `Relax${nm ? ', ' + esc(nm) : ''}. ${xmas ? 'Happy holidays' : 'Enjoy the break'}`, lede)}
   <section class="bf-hero bf-in" aria-hidden="true"><div class="sun"></div><div class="sea"><i></i><i></i><i></i></div>
    <div class="bf-hc"><span class="big num">${n ?? '∞'}</span><span>${n ? `day${n === 1 ? '' : 's'} until school` : 'days of holidays'}</span></div></section>
   <div class="bf-grid"><div class="bf-col">
    <section class="card bf-card bf-in"><div class="card-h"><h2>Holiday homework</h2><button class="link" data-a="addTask">Add</button></div>
     ${ts.length ? `<div class="tlist">${ts.slice(0, 8).map(t => taskRow(t)).join('')}</div>${ts.length > 8 ? `<button class="link bf-edit" data-a="nav" data-v="tasks">See all ${ts.length}</button>` : ''}` : `<div class="bf-empty">${ic('sun')}<span>Nothing set. Enjoy it.</span></div>`}</section>
   </div><div class="bf-col">
    ${examsHTML(60, h.done ? 'Coming up' : 'Coming up after the break')}
    <section class="card bf-card bf-in"><div class="card-h"><h2>Over the break</h2></div><div class="bf-stats">
     <div><b class="num">${ts.length}</b><small>to do</small></div><div><b class="num">${done}</b><small>done lately</small></div><div><b class="num">${S.sessions.filter(s => s.at > Date.now() - 14 * 864e5).reduce((a, s) => a + (s.min || 0), 0)}</b><small>min studied</small></div></div>
     <p class="muted bf-p">Holiday mode turns itself off when classes start again. ${BF().holiday === 'on' ? 'You switched it on by hand.' : ''}</p></section>
   </div></div></div>`;
}

/* ---------- brief settings ---------- */
function briefPrefsSheet() {
  const b = BF(), seg = (k, list) => `<div class="seg">${list.map(([v, l]) => `<button class="${b[k] === v ? 'on' : ''}" data-a="bfSet" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
  openSheet(`<div class="sh-h"><h2>Morning brief</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
   <div class="list">
    <div class="li"><div class="lt">Open it first thing<small>The first time you open Lyceum before midday, the brief shows instead of Home.</small></div><button class="toggle ${b.auto ? 'on' : ''}" role="switch" aria-checked="${b.auto}" data-a="bfTog" data-k="auto" aria-label="Open the brief first thing"></button></div>
    <div class="li"><div class="lt">Notification<small>${Push.on ? 'A short summary on school mornings.' : 'Turn on notifications in Settings > Reminders first.'}</small></div><button class="toggle ${b.push ? 'on' : ''}" role="switch" aria-checked="${b.push}" data-a="bfTog" data-k="push" aria-label="Brief notification"></button></div>
    <div class="li"><label class="lt" for="bfTime">Send it at</label><input type="time" class="inp time" id="bfTime" value="${esc(b.time)}"></div>
    <div class="li" style="flex-wrap:wrap"><div class="lt">Holiday mode<small>Auto switches on when there are no classes for a week.</small></div>${seg('holiday', [['auto', 'Auto'], ['on', 'On'], ['off', 'Off']])}</div>
    <div class="li"><div class="lt">What to bring<small>Every day and per subject.</small></div><button class="btn" data-a="bringEdit">Edit</button></div>
    <div class="li"><div class="lt">Ask Siri<small>“Hey Siri, Lyceum brief” reads it out.</small></div><button class="btn" data-a="siriSheet">Set up</button></div>
   </div>`);
  $('#bfTime')?.addEventListener('change', e => { setBF({ time: e.target.value || '07:30' }); toast('Brief time saved'); });
}
function bringSheet() {
  const subs = sortedSubjects();
  openSheet(`<div class="sh-h"><h2>What to bring</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
   <p class="muted">Separate things with commas. They show in the brief on days you have that class.</p>
   <div class="field"><label class="flabel" for="br-every">Every day</label><input class="inp" id="br-every" value="${esc(BF().every.join(', '))}" placeholder="Laptop, charger, water bottle"></div>
   ${subs.map(s => `<div class="field" style="${pv(s.id)}"><label class="flabel" for="br-${s.id}"><span class="dot"></span> ${esc(s.name)}</label><input class="inp" id="br-${s.id}" data-bring="${s.id}" value="${esc((s.bring || []).join(', '))}" placeholder="${esc(bringHint(s.name))}"></div>`).join('')}
   <div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Cancel</button><button class="btn acc" data-a="bringSave">Save</button></div>`);
}
const bringHint = n => /chem|bio|phys|science/i.test(n) ? 'Lab coat, safety glasses' : /math/i.test(n) ? 'Calculator, grid book' : /english|lit/i.test(n) ? 'Novel you’re reading' : /pe\b|physical|sport|health/i.test(n) ? 'PE uniform, runners' : /art|design|tech/i.test(n) ? 'Visual diary' : /music/i.test(n) ? 'Instrument' : 'Anything you need';
const splitList = v => v.split(/[,\n]/).map(x => x.trim()).filter(Boolean).slice(0, 12).map(x => x.slice(0, 40));

/* ---------- Siri and Shortcuts ---------- */
async function siriSheet() {
  let base = '';
  try { const u = await connectorLink('make'); base = u.replace('/mcp/', '/api/siri/'); } catch { toast('Couldn’t make your link. Try again when you’re online.'); return; }
  const step = (n, t, d) => `<li><span class="sn">${n}</span><div><b>${t}</b>${d ? `<p>${d}</p>` : ''}</div></li>`;
  openSheet(`<div class="sh-h"><h2>Siri and Shortcuts</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
   <div class="siri-hero"><span class="orb"><i></i><i></i><i></i></span><div><b>“Hey Siri, Lyceum brief”</b><p class="muted">Siri reads your morning brief out loud. A second shortcut adds homework by voice.</p></div></div>
   <h3 class="siri-h">Read my brief</h3>
   <ol class="siri-steps">${step(1, 'Copy your brief link', `<span class="row" style="gap:8px;margin-top:6px"><input class="inp" id="siriA" value="${esc(base)}" readonly><button class="btn" data-a="siriCopy" data-f="siriA">Copy</button></span>`)}
    ${step(2, 'Open the Shortcuts app and tap +', 'On a Mac it’s in Applications.')}
    ${step(3, 'Add “Get Contents of URL”', 'Paste the link into it.')}
    ${step(4, 'Add “Speak Text”', 'It speaks the contents from the step before. Use “Show Result” instead if you’d rather read it.')}
    ${step(5, 'Name it “Lyceum brief”', 'Now say “Hey Siri, Lyceum brief”. Add <b>?day=tomorrow</b> to the link for a second one about tomorrow.')}</ol>
   <h3 class="siri-h">Add homework by voice</h3>
   <ol class="siri-steps">${step(1, 'Copy the add link', `<span class="row" style="gap:8px;margin-top:6px"><input class="inp" id="siriB" value="${esc(base + '/task')}" readonly><button class="btn" data-a="siriCopy" data-f="siriB">Copy</button></span>`)}
    ${step(2, 'New shortcut: “Ask for Input”', 'Prompt: What’s the homework?')}
    ${step(3, 'Add “Get Contents of URL”', 'Paste the link, tap Show More, set Method to POST and Request Body to Text, then pick Provided Input.')}
    ${step(4, 'Add “Speak Text” and name it “Add homework”', 'It’s due tomorrow. Change it in Lyceum if it’s later.')}</ol>
   <p class="faint" style="font-size:13px">These links work like a password for your Lyceum, so keep them to yourself. Making a new Claude link in Settings also replaces them.</p>`);
}

/* ---------- timetable compare ---------- */
const TT_DEF = () => ({ id: 'ttshare', on: false, name: '', week: [], at: 0 });
const tts = () => (S.ttshare = Object.assign(TT_DEF(), S.ttshare || {}));
function ttWeek() { // one school week: this week if it has classes, else the next one that does, else the last one
  const list = realClasses(); if (!list.length) return [];
  const ws = weekStart(today()).getTime(), wk = ms => weekStart(new Date(ms)).getTime();
  const weeks = [...new Set(list.map(e => wk(e.start)))].sort((a, b) => a - b);
  const pick = weeks.find(w => w >= ws) ?? weeks[weeks.length - 1];
  return list.filter(e => wk(e.start) === pick).map(e => { const d = new Date(e.start); return { d: (d.getDay() + 6) % 7, s: mOf(e.start), e: mOf(e.end), n: evName(e), c: classKey(e), l: e.loc || '' }; }).filter(x => x.d < 5).sort((a, b) => a.d - b.d || a.s - b.s).slice(0, 80);
}
UI.ttWith = UI.ttWith || null; UI.ttDay = UI.ttDay ?? Math.min(4, (today().getDay() + 6) % 7);
let TTF = null, ttLoading = false;
async function loadFriends(force) {
  if (ttLoading || (TTF && !force)) return; ttLoading = true;
  try { await push().catch(() => {}); TTF = await api('friends/timetables'); } catch (e) { TTF = { error: e.message || 'Couldn’t load your friends.' }; }
  ttLoading = false; if (UI.view === 'compare') render();
}
function vCompare() {
  const me = tts(), mine = me.on ? me.week : ttWeek();
  const head = header('Compare timetables', 'Friends', me.on ? `<button class="btn" data-a="ttShare" aria-label="Sharing on">${ic('users', 'sm')}<span class="dsk">Sharing on</span></button>` : '');
  if (!me.on) return head + `<section class="card cmp-intro"><div class="cmp-art" aria-hidden="true">${[0, 1, 2].map(i => `<span style="--i:${i}"></span>`).join('')}</div><div><h2>See when you’re in class together</h2>
    <p class="muted">Share your school week with friends who use Lyceum. You’ll see the classes you have together and when you’re both free. Only your class names, times and rooms are shared, never your tasks, notes or results.</p>
    <p class="faint" style="font-size:13px">You only see friends who share too, and you can stop sharing any time.</p>
    <button class="btn acc" data-a="ttShare" ${mine.length ? '' : 'disabled'}>${ic('users', 'sm')}Share my timetable</button>${mine.length ? '' : `<p class="faint" style="margin-top:8px">Add your Compass timetable first.</p>`}</div></section>${cmpMine(mine)}`;
  if (!TTF) { loadFriends(); return head + `<div class="bf-empty"><span class="spinner"></span><span>Loading your friends…</span></div>`; }
  if (TTF.error) return head + `<div class="bf-empty">${ic('info')}<span>${esc(TTF.error)}</span><button class="btn" data-a="ttReload">Try again</button></div>`;
  const fr = TTF.friends || [];
  if (!fr.length) return head + `<section class="card cmp-intro"><div><h2>No friends sharing yet</h2><p class="muted">When a friend turns on sharing in their Lyceum (Calendar, then Compare), they show up here.</p>${ME?.admin ? `<button class="btn" data-a="inviteSheet">Invite friends</button>` : ''}</div></section>${cmpMine(mine)}`;
  if (!fr.some(f => f.id === UI.ttWith)) UI.ttWith = fr[0].id;
  const f = fr.find(x => x.id === UI.ttWith), M = cmpMatch(mine, f.week);
  return head + `<div class="cmp-fr" role="group" aria-label="Friends">${fr.map(x => `<button class="cmp-chip ${x.id === f.id ? 'on' : ''}" data-a="ttWith" data-id="${x.id}" aria-pressed="${x.id === f.id}"><span class="av">${esc((x.name || '?').trim()[0].toUpperCase())}</span>${esc(x.name)}</button>`).join('')}</div>
   <div class="cmp-sum">${[[M.together.length, 'classes together a week'], [M.subjects.length, 'subjects in common'], [M.free.length, 'free times together']].map(([n, l], i) => `<div class="card" style="--i:${i}"><b class="num">${n}</b><small>${l}</small></div>`).join('')}</div>
   ${M.subjects.length ? `<p class="muted cmp-line">You and ${esc(f.name)} both take ${M.subjects.map(esc).join(', ').replace(/, ([^,]*)$/, ' and $1')}.</p>` : ''}
   <div class="cmp-tabs seg" role="group" aria-label="Day">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d, i) => `<button class="${UI.ttDay === i ? 'on' : ''}" data-a="ttDay" data-d="${i}">${d}</button>`).join('')}</div>
   <section class="card cmp-grid">${cmpGrid(mine, f, M)}</section>
   <div class="cmp-key"><span><i class="me"></i>You</span><span><i class="fr"></i>${esc(f.name)}</span><span><i class="tg"></i>Together</span><span><i class="free"></i>Both free</span></div>`;
}
// Your own week, so the page shows what sharing looks like before anyone else joins
const cmpMine = mine => mine.length ? `<div class="cmp-ph"><h3>Your week</h3><span class="faint">This is what friends see when you share</span></div><div class="cmp-tabs seg" role="group" aria-label="Day">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d, i) => `<button class="${UI.ttDay === i ? 'on' : ''}" data-a="ttDay" data-d="${i}">${d}</button>`).join('')}</div><section class="card cmp-grid cmp-mine">${cmpGrid(mine, { week: [] }, { together: [], free: [] })}</section>` : '';
function cmpMatch(a, b) {
  const together = [], subj = new Set(), free = [];
  for (const x of a) for (const y of b) if (x.d === y.d && Math.abs(x.s - y.s) < 10 && (x.c && x.c === y.c || (x.n === y.n && x.l && x.l === y.l))) together.push([x, y]);
  const an = new Set(a.map(x => x.n)); for (const y of b) if (an.has(y.n)) subj.add(y.n);
  for (let d = 0; d < 5; d++) {
    const A = a.filter(x => x.d === d), B = b.filter(x => x.d === d); if (!A.length || !B.length) continue;
    const all = [...A, ...B].sort((p, q) => p.s - q.s), lo = Math.min(...all.map(x => x.s)), hi = Math.max(...all.map(x => x.e));
    let t = lo; for (const x of all) { if (x.s - t >= 20) free.push({ d, s: t, e: x.s }); t = Math.max(t, x.e); } if (hi - t >= 20) free.push({ d, s: t, e: hi });
  }
  return { together, subjects: [...subj], free };
}
function cmpGrid(mine, f, M) {
  const all = [...mine, ...f.week]; if (!all.length) return '<div class="bf-empty">No classes to compare.</div>';
  const lo = Math.floor(Math.min(...all.map(x => x.s)) / 30) * 30, hi = Math.ceil(Math.max(...all.map(x => x.e)) / 30) * 30, span = hi - lo;
  const pos = x => `top:${((x.s - lo) / span * 100).toFixed(2)}%;height:${((x.e - x.s) / span * 100).toFixed(2)}%`;
  const tg = new Set(M.together.flat());
  const subOf = n => S.subjects.find(s => s.name === n)?.id;
  const blk = (x, cls, who) => `<div class="cb ${cls}" style="${pos(x)};${pv(subOf(x.n))}" title="${esc(x.n)}, ${hmm(x.s)} to ${hmm(x.e)}${x.l ? ', ' + esc(x.l) : ''}"><b>${esc(x.n)}</b><small>${hmm(x.s)}${x.l ? ' · ' + esc(x.l) : ''}</small>${who ? `<span class="who">${who}</span>` : ''}</div>`;
  const hours = []; for (let m = Math.ceil(lo / 60) * 60; m < hi; m += 60) hours.push(`<span style="top:${((m - lo) / span * 100).toFixed(2)}%">${hmm(m)}</span>`);
  return `<div class="cg"><div class="cg-h">${hours.join('')}</div>${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((dn, d) => `<div class="cg-d ${UI.ttDay === d ? 'sel' : ''}"><p class="cg-dn">${dn}</p><div class="cg-col">
     ${M.free.filter(x => x.d === d).map(x => `<div class="cb free" style="${pos(x)}"><small>Both free</small></div>`).join('')}
     ${mine.filter(x => x.d === d).map(x => tg.has(x) ? blk(x, 'tg', `${ic('users', 'sm')}Together`) : blk(x, 'me')).join('')}
     ${f.week.filter(x => x.d === d && !tg.has(x)).map(x => blk(x, 'fr')).join('')}
    </div></div>`).join('')}</div>`;
}

/* ---------- app icons ---------- */
const APP_ICONS = [['classic', 'Classic'], ['daylight', 'Daylight'], ['paper', 'Paper'], ['pastel', 'Pastel'], ['forest', 'Forest'], ['ocean', 'Ocean'], ['ember', 'Ember'], ['rose', 'Rose'], ['mono', 'Mono']];
const curIcon = () => APP_ICONS.some(x => x[0] === S.settings.appIcon) ? S.settings.appIcon : 'classic';
let manifestUrl = null;
function applyIcon() {
  const k = curIcon();
  // In the desktop app, the Dock (Mac) or taskbar (Windows, Linux) icon follows too. Older app versions don't know this, so errors are ignored.
  if (window.__TAURI__?.core && applyIcon.desk !== k) { applyIcon.desk = k; window.__TAURI__.core.invoke('set_app_icon', { name: k }).catch(() => {}); }
  const alt = n => k === 'classic' && n !== 180 ? `/icons/icon-${n}.png` : `/icons/alt/${k}-${n}.png`;
  $('link[rel="icon"]')?.setAttribute('href', k === 'classic' ? '/icons/icon-32.png' : alt(192));
  $('link[rel="apple-touch-icon"]')?.setAttribute('href', k === 'classic' ? '/icons/apple-touch-icon.png' : alt(180));
  const ml = $('link[rel="manifest"]'); if (!ml) return;
  if (k === 'classic') { ml.setAttribute('href', '/manifest.webmanifest'); return; }
  fetch('/manifest.webmanifest').then(r => r.json()).then(m => {
    m.icons = [{ src: location.origin + alt(192), sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: location.origin + alt(512), sizes: '512x512', type: 'image/png', purpose: 'any' }, { src: location.origin + alt(512), sizes: '512x512', type: 'image/png', purpose: 'maskable' }];
    m.start_url = location.origin + '/'; m.scope = location.origin + '/'; m.id = location.origin + '/';
    if (manifestUrl) URL.revokeObjectURL(manifestUrl);
    manifestUrl = URL.createObjectURL(new Blob([JSON.stringify(m)], { type: 'application/manifest+json' })); ml.setAttribute('href', manifestUrl);
  }).catch(() => {});
}
function iconsHTML() {
  const cur = curIcon();
  return `<section id="appicon"><h2>App icon<small>${isIOS() ? 'On iPhone, remove Lyceum from your Home Screen and add it again to see a new icon.' : 'Changes the icon in your browser tab straight away, and when you next add Lyceum to a Home Screen or Dock.'}</small></h2>
   <div class="icons">${APP_ICONS.map(([k, n]) => `<button class="aic ${cur === k ? 'on' : ''}" data-a="setIcon" data-k="${k}" aria-pressed="${cur === k}" aria-label="${n} icon"><img src="/icons/alt/${k}-180.png" alt="" loading="lazy" width="60" height="60"><span>${NIC.tick}${n}</span></button>`).join('')}</div></section>`;
}

/* ---------- keeping the brief, notification and shared timetable up to date ---------- */
function briefItem() {
  const days = {}, h = holidayInfo();
  for (let i = 0; i < 8; i++) { const k = K(addD(today(), i)); const cls = clsOn(k); days[k] = h && (i === 0 || h.done && (!h.back || k < h.back)) ? holidayWords(h) : `Good morning. ${DOW[P(k).getDay()]}: ${briefWords(k, { base: k })}`; if (!cls.length && !h) days[k] = `${DOW[P(k).getDay()]}: no classes. ${briefWords(k, { short: true }).replace(/^No classes\. ?/, '') || 'Nothing due.'}`; }
  return { id: 'brief', days, holiday: h ? holidayWords(h) : '' };
}
function briefReminderRows(add) {
  const b = BF(); if (!b.push || holidayInfo()) return;
  const [hh, mm] = (b.time || '07:30').split(':').map(Number);
  for (let i = 0; i < 10; i++) { const k = K(addD(today(), i)), cls = clsOn(k); if (!cls.length) continue; const d = P(k); d.setHours(hh, mm, 0, 0); add(`brief:${k}`, d, `Morning brief · ${DOW[d.getDay()]}`, briefWords(k, { short: true }), '/#brief'); }
}
const briefSync = debounce(() => {
  if (!Sync.ready || !USER || !S.settings.onboarded) return;
  let ch = false;
  const b = briefItem(); if (canon(b) !== canon(S.brief || {})) { S.brief = b; ch = true; }
  const t = tts(); if (t.on) { const w = ttWeek(), nm = S.settings.name?.trim() || ME?.name || ''; if (w.length && (canon(w) !== canon(t.week) || t.name !== nm)) { Object.assign(t, { week: w, name: nm, at: Date.now() }); ch = true; } }
  if (ch) save();
}, 1500);
const renderBase = render;
render = function () { renderBase(); briefSync(); };
// Open the brief on the first visit of a school morning
function briefFirst() {
  if (!BF().auto || new Date().getHours() >= 12 || !S.settings.onboarded) return false;
  if (ls.get(`lyceum:briefSeen:${USER?.id || 0}`, '') === K(today())) return false;
  return !!(realClasses().length || S.tasks.some(t => !t.done));
}

Object.assign(A, {
  briefPrefs: () => briefPrefsSheet(),
  bfTog: el => { const k = el.dataset.k, v = !BF()[k]; setBF({ [k]: v }); el.classList.toggle('on', v); el.setAttribute('aria-checked', v); scheduleRemindersSoon(); },
  bfSet: el => { setBF({ [el.dataset.k]: el.dataset.v }); $$('button', el.parentElement).forEach(b => b.classList.toggle('on', b === el)); render(); },
  bringEdit: () => bringSheet(),
  bringSave: () => { setBF({ every: splitList($('#br-every').value) }); $$('[data-bring]').forEach(i => { const s = S.subjects.find(x => x.id === i.dataset.bring); if (s) s.bring = splitList(i.value); }); save(); closeSheet(); render(); toast('Saved'); },
  bringTog: el => {
    const k = el.dataset.k, n = el.dataset.n, set = new Set(ls.get(packKey(k), [])); set.has(n) ? set.delete(n) : set.add(n); ls.set(packKey(k), [...set]);
    el.classList.toggle('on', set.has(n)); el.setAttribute('aria-pressed', set.has(n)); const bx = el.querySelector('.bx'); bx?.classList.remove('bpop'); void bx?.offsetWidth; bx?.classList.add('bpop');
    const all = $$('.bf-item'), m = all.filter(x => x.classList.contains('on')).length, c = $('#bfPackN'); if (c) c.textContent = `${m} of ${all.length} packed`;
    if (m === all.length && set.has(n)) toast('All packed. Have a good day!');
  },
  briefStudy: el => { const t = T(); if (!t.running) { t.sub = el.dataset.sub; setCustomLen(20); Object.assign(t, { mode: 'custom', phase: 'focus', elapsed: 0, remaining: 20 * 60 }); saveTimer(); } go('study'); },
  siriSheet: () => siriSheet(),
  siriCopy: el => copyText($('#' + el.dataset.f).value, 'Link copied. Paste it into Shortcuts.'),
  ttShare: () => {
    const t = tts();
    if (t.on) { openSheet(`<div class="sh-h"><h2>Stop sharing your timetable?</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div><p class="muted">Friends won’t see your week any more, and you won’t see theirs.</p><div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Keep sharing</button><button class="btn danger" data-a="ttStop">Stop sharing</button></div>`); return; }
    Object.assign(t, { on: true, week: ttWeek(), name: S.settings.name?.trim() || ME?.name || '', at: Date.now() }); save(); TTF = null; render(); toast('Your timetable is shared with friends');
  },
  ttStop: () => { Object.assign(tts(), { on: false, week: [] }); save(); TTF = null; closeSheet(); render(); },
  ttWith: el => { UI.ttWith = +el.dataset.id; vt('focus', render); },
  ttDay: el => { UI.ttDay = +el.dataset.d; render(); },
  ttReload: () => { TTF = null; render(); },
  setIcon: el => { S.settings.appIcon = el.dataset.k; save(); applyIcon(); $$('.aic').forEach(b => { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', b === el); }); toast(isIOS() ? 'Icon set. Add Lyceum to your Home Screen again to see it.' : 'App icon changed'); },
});
after.compare = () => { if (TTF && !TTF.error && Date.now() - (loadFriends.at || 0) > 60000) { loadFriends.at = Date.now(); loadFriends(true); } };
