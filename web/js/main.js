'use strict';
/* Actions and start-up. */
const A = {
  nav: el => { const sc = el.dataset.scroll; if (sc && el.dataset.v === 'prefs') UI.ptab = sc === 'look' ? 'look' : 'general'; go(el.dataset.v); if (sc) setTimeout(() => document.getElementById(sc)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 160); },
  fab: () => { if (UI.view === 'notes') { const sid = UI.notesSel?.sub || (UI.notesSel?.id && pageById(UI.notesSel.id)?.sub) || sortedSubjects()[0]?.id; if (!sid) { go('prefs'); return; } A.newPage({ dataset: { sub: sid, parent: UI.notesSel?.type === 'page' ? pageById(UI.notesSel.id)?.parent || '' : UI.notesSel?.type === 'box' ? UI.notesSel.id : '' } }); } else if (UI.view === 'study') examSheet(); else taskSheet(null, UI.view === 'calendar' ? UI.calSel : null); },
  addTask: el => taskSheet(null, el.dataset.date, el.dataset.sub),
  editTask: el => taskSheet(el.dataset.id),
  toggleTask: (el, e) => {
    e.stopPropagation(); const t = S.tasks.find(x => x.id === el.dataset.id); if (!t) return; t.done = !t.done; t.doneAt = t.done ? Date.now() : null; t.updated = Date.now(); save();
    const row = el.closest('.trow'); row.classList.toggle('done', t.done); el.querySelector('.ck').classList.add('pop'); if (t.done) toast('Nice, task done');
    setTimeout(() => { if (UI.view === 'tasks') { row.classList.add('leaving'); setTimeout(render, 380); } else render(); }, 650);
  },
  delTask: el => { S.tasks = S.tasks.filter(x => x.id !== el.dataset.id); save(); closeSheet(); render(); toast('Task deleted'); },
  addExam: () => examSheet(), editExam: el => examSheet(el.dataset.id),
  delExam: el => { S.exams = S.exams.filter(x => x.id !== el.dataset.id); save(); closeSheet(); render(); toast('Deleted'); },
  calSel: el => { UI.calSel = el.dataset.k; const m = P(el.dataset.k); const mk = K(new Date(m.getFullYear(), m.getMonth(), 1)); if (mk !== UI.calMonth) { calAnim = mk > UI.calMonth ? 'anim-l' : 'anim-r'; UI.calMonth = mk; } render(); if (innerWidth < 1100) $('.agenda')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  calJump: el => { UI.calSel = el.dataset.k; const m = P(el.dataset.k); UI.calMonth = K(new Date(m.getFullYear(), m.getMonth(), 1)); go('calendar'); },
  calMove: el => { const m = P(UI.calMonth); UI.calMonth = K(new Date(m.getFullYear(), m.getMonth() + Number(el.dataset.n), 1)); calAnim = el.dataset.n > 0 ? 'anim-l' : 'anim-r'; render(); },
  calToday: () => { const t = today(); UI.calSel = K(t); UI.calMonth = K(new Date(t.getFullYear(), t.getMonth(), 1)); render(); },
  syncCompass: () => { toast('Updating timetable…'); syncCompass(true); },
  taskF: el => { UI.taskF = el.dataset.f; saveUI(); render(); },
  homeEdit: () => homeSheet(),
  hcTog: el => { const c = S.settings.home[+el.dataset.i]; c.on = !c.on; save(); homeSheet(); render(); },
  hcSize: el => { S.settings.home[+el.dataset.i].size = el.dataset.z; save(); homeSheet(); render(); },
  hcMove: el => { const H = S.settings.home, i = +el.dataset.i, j = i + +el.dataset.d; if (j < 0 || j >= H.length) return; [H[i], H[j]] = [H[j], H[i]]; save(); homeSheet(); render(); },
  openHub: el => vt(UI.view === 'notes' ? 'fwd' : 'sec', () => { UI.notesSel = { type: 'hub', sub: el.dataset.sub }; if (el.dataset.box) UI.boxFocus = el.dataset.box; saveUI(); if (UI.view !== 'notes') UI.view = 'notes'; render(); if (!el.dataset.box) window.scrollTo(0, 0); }),
  openPage: el => { const p = pageById(el.dataset.id); if (!p) return; vt(UI.view === 'notes' ? 'fwd' : 'sec', () => { UI.notesSel = { type: 'page', id: p.id }; saveUI(); if (UI.view !== 'notes') UI.view = 'notes'; render(); window.scrollTo(0, 0); }); },
  treeTog: (el, e) => { e.stopPropagation(); const k = el.dataset.k; UI.open[k] = !UI.open[k]; saveUI(); el.classList.toggle('open', UI.open[k]); const box = el.closest('.trow2').nextElementSibling; if (box) foldKids(box, UI.open[k]); },
  newPage: (el, e) => {
    e?.stopPropagation?.();
    let parent = el.dataset.parent || null; const sid = el.dataset.sub;
    if (parent && pageById(parent) && !pageById(parent).box) parent = pageById(parent).parent; // pages only live inside boxes
    if (!parent) { parent = boxesOf(sid)[0]?.id || newBox(sid, 'General').id; }
    const p = { id: 'p' + uid(), sub: sid, parent, title: '', html: '<p><br></p>', text: '', created: Date.now(), updated: Date.now() };
    S.pages.push(p); UI.open[parent] = true; UI.open[sid] = true; UI.notesSel = { type: 'page', id: p.id }; save(); saveUI(); if (UI.view !== 'notes') UI.view = 'notes'; render();
  },
  newBox: el => {
    const sid = el.dataset.sub, n = Number(el.dataset.n) || 1, have = boxesOf(sid).length; let last;
    for (let i = 1; i <= n; i++) last = newBox(sid, n > 1 ? `AOS ${have + i}` : `AOS ${have + 1}`);
    if (n === 1) { A.openBox({ dataset: { id: last.id } }); setTimeout(() => { const t = $(`[data-boxtitle="${last.id}"]`); if (t) { t.focus(); document.execCommand('selectAll', false, null); } }, 80); }
    else render();
  },
  boxMenu: el => {
    const b = pageById(el.dataset.id); if (!b) return; const n = topicsOf(b.id).length, list = boxesOf(b.sub), i = list.findIndex(x => x.id === b.id);
    openSheet(`<div class="sh-h"><h2>${esc(b.title || 'Untitled box')}</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
     <div class="list">
      <button class="li" data-a="boxRename" data-id="${b.id}"><div class="lt">Rename</div></button>
      ${b.cover ? `<button class="li" data-a="coverRemove" data-id="${b.id}"><div class="lt">Remove cover image</div></button>` : ''}
      ${i > 0 ? `<button class="li" data-a="boxMove" data-id="${b.id}" data-d="-1"><div class="lt">Move earlier</div>${ic('chevU', 'sm')}</button>` : ''}
      ${i < list.length - 1 ? `<button class="li" data-a="boxMove" data-id="${b.id}" data-d="1"><div class="lt">Move later</div>${ic('chevD', 'sm')}</button>` : ''}
      <button class="li" data-a="boxDel" data-id="${b.id}" style="color:var(--danger,#d33)"><div class="lt">Delete box${n ? ` and its ${n} page${n > 1 ? 's' : ''}` : ''}</div>${ic('trash', 'sm')}</button>
     </div>`);
  },
  boxRename: el => { closeSheet(); if (UI.notesSel?.type !== 'box' || UI.notesSel.id !== el.dataset.id) A.openBox(el); setTimeout(() => { const t = $(`[data-boxtitle="${el.dataset.id}"]`); if (t) { t.focus(); document.execCommand('selectAll', false, null); } }, 250); },
  boxMove: el => { const b = pageById(el.dataset.id); const list = boxesOf(b.sub); const i = list.findIndex(x => x.id === b.id), j = i + Number(el.dataset.d); if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; list.forEach((x, k) => { if (x.order !== k) { x.order = k; x.updated = Date.now(); } }); save(); closeSheet(); render(); },
  boxDel: el => { const b = pageById(el.dataset.id); const n = topicsOf(b.id).length; if (!n) { A.delPageGo(el); return; } openSheet(`<div class="sh-h"><h2>Delete “${esc(b.title || 'this box')}”?</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div><p class="muted">Its ${n} page${n > 1 ? 's' : ''} will be deleted on all your devices, along with any files in them.</p><div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Keep</button><button class="btn danger" data-a="delPageGo" data-id="${b.id}">Delete</button></div>`); },
  openBox: el => { const b = pageById(el.dataset.id); if (!b) return; vt(UI.view === 'notes' ? 'fwd' : 'sec', () => { UI.notesSel = { type: 'box', id: b.id }; saveUI(); if (UI.view !== 'notes') UI.view = 'notes'; render(); window.scrollTo(0, 0); }); },
  coverPick: el => { const inp = $('#coverFile'); if (!inp) return; inp.onchange = async () => { const f = inp.files[0]; inp.value = ''; if (f) await setCover(el.dataset.id, f); }; inp.click(); },
  coverRemove: el => { const b = pageById(el.dataset.id); if (!b) return; b.cover = null; b.updated = Date.now(); save(); closeSheet(); render(); },
  emojiPick: el => emojiSheet(el.dataset.id),
  setEmoji: el => { const p = pageById(el.dataset.id); if (!p) return; let e = el.dataset.own ? ($('#emoIn')?.value || '').trim() : el.dataset.e; if (el.dataset.own && !e) { $('#emoIn')?.focus(); return; } p.icon = [...(e || '')].slice(0, 4).join(''); p.updated = Date.now(); save(); closeSheet(); render(); },
  focusTog: () => vt('focus', () => { UI.focus = !UI.focus; saveUI(); render(); }),
  delPage: el => { const id = el.dataset.id; const p = pageById(id); openSheet(`<div class="sh-h"><h2>Delete this page?</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div><p class="muted">“${esc(p.title || 'Untitled')}”${kidsOf(id).length ? ' and its sub-pages' : ''} will be deleted on all your devices, along with any files in it.${p.notion ? ' It also goes to the trash in Notion.' : ''}</p><div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Keep</button><button class="btn danger" data-a="delPageGo" data-id="${id}">Delete</button></div>`); },
  delPageGo: el => { const rm = new Set([el.dataset.id]); let ch = true; while (ch) { ch = false; S.pages.forEach(p => { if (p.parent && rm.has(p.parent) && !rm.has(p.id)) { rm.add(p.id); ch = true; } }); } const p = pageById(el.dataset.id); S.pages = S.pages.filter(x => !rm.has(x.id)); UI.notesSel = !p.box && p.parent && pageById(p.parent) ? { type: 'box', id: p.parent } : { type: 'hub', sub: p.sub }; save(); saveUI(); closeSheet(); render(); toast(p.box ? 'Box deleted' : 'Page deleted'); removeAttachments([...rm]).catch(() => {}); },
  notesBack: () => vt('back', () => { const s = UI.notesSel; if (s?.type === 'page') { const p = pageById(s.id); UI.notesSel = p?.parent && pageById(p.parent) ? { type: 'box', id: p.parent } : { type: 'hub', sub: p?.sub }; } else if (s?.type === 'box') { UI.notesSel = { type: 'hub', sub: pageById(s.id)?.sub }; } else UI.notesSel = null; saveUI(); render(); }),
  revise: el => reviseSheet(el.dataset.id || null, el.dataset.sub),
  reviseBack: () => { const c = reviseSheet.ctx; if (c) reviseSheet(c.pageId, c.subId); else closeSheet(); },
  openAuto: el => { const c = reviseSheet.ctx; const pages = el.dataset.page ? [pageById(el.dataset.page)] : S.pages.filter(p => p.sub === el.dataset.sub); const all = pages.flatMap(p => cardsFrom(p.html).map(([f, b]) => ({ id: hsh(p.id + '|' + f), f, b }))); if (!c) reviseSheet.ctx = { pageId: el.dataset.page || null, subId: el.dataset.sub }; runCards(all, 'From your notes', el.dataset.sub); },
  openDeck: el => { const d = S.decks.find(x => x.id === el.dataset.id); if (!d) return; if (!sheetEl || !reviseSheet.ctx || reviseSheet.ctx.subId !== d.sub) reviseSheet.ctx = { pageId: null, subId: d.sub }; openDeck(d.id); },
  delDeck: el => { S.decks = S.decks.filter(x => x.id !== el.dataset.id); save(); closeSheet(); render(); toast('Set deleted'); },
  copyAsk: el => copyText(el.dataset.t),
  closeSheet: () => closeSheet(),
  claudeSheet: () => claudeSheet(),
  inviteSheet: async (el, ev, fresh = false) => {
    let r; try { r = await api('invite' + (fresh === true ? '?new=1' : '')); } catch (e) { toast(e.message || 'Couldn’t load the invite code.'); return; }
    const link = `${location.origin}/?invite=${r.code}`;
    const html = `<h2>Invite friends</h2><p class="muted">Send them this link. It opens Lyceum with your code filled in, and they make their own account.</p>
     <div class="field"><label class="flabel">Invite code</label><div class="row"><input class="inp" id="invCode" value="${esc(r.code)}" readonly style="font-family:var(--mono,monospace);letter-spacing:.08em"></div></div>
     <div class="field"><label class="flabel">Link</label><input class="inp" id="invLink" value="${esc(link)}" readonly></div>
     <p class="faint" style="font-size:13px">${r.users} of ${r.max} accounts used. Making a new code stops the old one working for new sign-ups. People who already joined aren’t affected.</p>
     <div class="row" style="gap:8px;justify-content:flex-end"><button class="btn" data-a="inviteNew">New code</button><button class="btn acc" data-a="inviteCopy">Copy link</button></div>`;
    if (fresh === true && $('#invCode')) { $('#invCode').value = r.code; $('#invLink').value = link; } else openSheet(html);
  },
  inviteCopy: () => copyText($('#invLink').value, 'Invite link copied'),
  inviteNew: el => A.inviteSheet(el, null, true).then(() => toast('New invite code made')),
  copyLink: () => copyText($('#mcpLink').value, 'Link copied. Paste it into Claude.'),
  newLink: async () => { try { $('#mcpLink').value = await connectorLink('new'); toast('New link made. The old one stops working.'); } catch { toast('Couldn’t make a new link.'); } },
  quickFocus: () => { const t = T(); if (!t.running) A.tGo(); go('study'); },
  tMode: el => { const t = T(); if (t.running && t.mode === 'free') logSession(tNow() / 60); Object.assign(t, { mode: el.dataset.m, phase: 'focus', running: false, elapsed: 0, remaining: MODES[el.dataset.m][1] * 60 }); saveTimer(); render(); },
  tSub: el => { T().sub = el.dataset.sub; saveTimer(); render(); },
  tGo: () => {
    const t = T(); try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch (e) {}
    if (t.mode === 'free') { if (t.running) { t.elapsed += (Date.now() - t.startAt) / 1000; t.running = false; } else { t.startAt = Date.now(); t.running = true; } }
    else { if (t.running) { t.remaining = tNow(); t.running = false; } else { t.endAt = Date.now() + t.remaining * 1000; t.running = true; } }
    saveTimer(); const b = $('#tGo'); if (b) b.innerHTML = ic(t.running ? 'pause' : 'play'); if (UI.view === 'home') render(); tick();
  },
  tReset: () => { const t = T(); Object.assign(t, { phase: 'focus', running: false, elapsed: 0, remaining: MODES[t.mode][1] * 60 }); saveTimer(); render(); },
  tSkip: () => { const t = T(); if (t.mode === 'free') { const m = tNow() / 60; if (m >= 1) { logSession(m); toast(`Logged ${Math.round(m)} minutes`); } else toast('Study for at least a minute to log it'); Object.assign(t, { running: false, elapsed: 0 }); saveTimer(); render(); } else phaseDone(true); },
  chime: el => { S.settings.chime = !S.settings.chime; el.classList.toggle('on', S.settings.chime); save(); },
  setTheme: el => { S.settings.theme = el.dataset.t; applyTheme(); save(); render(); },
  setAccent: el => { S.settings.accent = el.dataset.c; applyTheme(); save(); render(); },
  setPreset: (el, e) => { const k = el.dataset.k; if (curPreset() === k) return; lookSwap(e, () => { S.settings.preset = k; applyTheme(); save(); $$('.preset').forEach(b => { b.classList.toggle('on', b.dataset.k === k); b.setAttribute('aria-pressed', b.dataset.k === k); }); }); },
  setStart: el => { S.settings.startView = el.dataset.v; save(); render(); toast('Saved'); },
  subColor: el => { S.subjects.find(s => s.id === el.dataset.id).color = el.dataset.c; save(); render(); },
  addSub: () => { const used = new Set(S.subjects.map(s => s.color)); const c = Object.keys(PASTELS).find(x => !used.has(x)) || 'sage'; const id = 's' + uid(); S.subjects.push({ id, name: 'New subject', color: c, aliases: '', order: S.subjects.length }); save(); render(); setTimeout(() => { const i = $(`[data-subname="${id}"]`); i?.focus(); i?.select(); }, 60); },
  delSub: el => { const s = S.subjects.find(x => x.id === el.dataset.id); const n = S.pages.filter(p => p.sub === s.id).length + S.tasks.filter(t => t.sub === s.id).length; openSheet(`<div class="sh-h"><h2>Remove ${esc(s.name)}?</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div><p class="muted">${n ? `Its ${n} notes and tasks stay, filed under General.` : 'It has no notes or tasks.'}</p><div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Keep</button><button class="btn danger" data-a="delSubGo" data-id="${s.id}">Remove</button></div>`); },
  delSubGo: el => { S.subjects = S.subjects.filter(x => x.id !== el.dataset.id); recolourEvents(); save(); closeSheet(); render(); },
  subsFromCompass: () => { linkAllClasses(); save(); render(); toast('Classes linked. Change any of them here.'); },
  pasteLink: async el => {
    const box = $(`#${el.dataset.f}-in`);
    try {
      const t = await navigator.clipboard.readText();
      if (!t) throw new Error('empty');
      box.value = cleanLink(t); box.dispatchEvent(new Event('input'));
      $(`#${el.dataset.f}-msg`).textContent = 'Pasted. Now press Check and save.';
    } catch { box.focus(); box.select?.(); $(`#${el.dataset.f}-msg`).textContent = isIOS() ? 'Tap and hold inside the box, then tap Paste.' : 'Click in the box and press ⌘V (or Ctrl+V) to paste.'; }
  },
  clearLink: el => { S.settings.ical = ''; EVENTS = { link: '', at: 0, list: [] }; kv.set(stateKey('events'), EVENTS); save(); if (document.body.classList.contains('welcome-on')) renderWelcome(); else render(); toast('Compass link removed'); },
  checkLink: async el => {
    const f = el.dataset.f, box = $(`#${f}-in`), msg = $(`#${f}-msg`);
    const link = cleanLink(box.value);
    if (!link) { msg.textContent = 'Paste your Compass link in the box first.'; box.focus(); return; }
    if (!/^(https?|webcals?):\/\//i.test(link) && !/\.\w{2,}\//.test(link)) { msg.textContent = 'That doesn’t look like a link. It should start with https:// or webcal://'; return; }
    el.disabled = true; el.textContent = 'Checking…'; msg.textContent = '';
    try {
      const list = await fetchCalendar(link);
      S.settings.ical = link; EVENTS = { link, at: Date.now(), list }; recolourEvents(); await kv.set(stateKey('events'), EVENTS); save();
      const cls = list.filter(e => !e.allDay).length, ev = list.length - cls;
      if (document.body.classList.contains('welcome-on')) { renderWelcome(); }
      else render();
      const m2 = $(`#${f}-msg`); if (m2) m2.innerHTML = `<b>It works.</b> Found ${cls} class${cls === 1 ? '' : 'es'}${ev ? ` and ${ev} school event${ev === 1 ? '' : 's'}` : ''}.${unlinkedClassTitles().length && !document.body.classList.contains('welcome-on') ? ' Check your classes below.' : ''}`;
      if (document.body.classList.contains('welcome-on') && unlinkedClassTitles().length) { linkAllClasses(); save(); }
      toast('Compass connected');
    } catch (e) { msg.textContent = e.message; el.disabled = false; el.textContent = 'Check and save'; }
  },
  remTog: el => { const R = S.settings.reminders; R[el.dataset.k] = !R[el.dataset.k]; el.classList.toggle('on', R[el.dataset.k]); save(); },
  pushOn: async el => { el.disabled = true; try { if (await enablePush()) { toast('Reminders are on for this device'); } } catch (e) { toast('Couldn’t turn on notifications here.'); } render(); },
  pushOff: async () => { await unsubscribePush(); render(); toast('Notifications off on this device'); },
  testPush: () => testPush(),
  signOut: () => signOut(),
  changePw: () => {
    openSheet(`<div class="sh-h"><h2>Change password</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div><form id="pwf"><input type="text" autocomplete="username" value="Lyceum" hidden readonly><div class="field"><label class="flabel" for="pw0">Current password</label><input class="inp" id="pw0" type="password" autocomplete="current-password" required></div><div class="field"><label class="flabel" for="pw1">New password</label><input class="inp" id="pw1" type="password" minlength="8" autocomplete="new-password" required><small class="faint">Other devices will need to sign in again.</small></div><div class="sh-foot"><span class="grow"></span><button class="btn acc" type="submit">Save</button></div></form>`);
    $('#pwf').addEventListener('submit', async e => { e.preventDefault(); try { await api('password', { method: 'POST', body: { current: $('#pw0').value, password: $('#pw1').value } }); closeSheet(); toast('Password changed'); } catch (er) { toast(er.message); } });
  },
  wNext: () => wNext(), wBack: () => { W.step = Math.max(0, W.step - 1); renderWelcome(); },
  wPick: el => { const n = el.dataset.n; if (S.subjects.some(x => x.name === n)) { S.subjects = S.subjects.filter(x => x.name !== n); save(); } else if (W.picks.includes(n)) W.picks = W.picks.filter(x => x !== n); else W.picks.push(n); el.classList.toggle('on'); },
  wAdd: () => { const i = $('#wOther'); const n = i.value.trim(); if (!n) return; if (!W.picks.includes(n)) W.picks.push(n); renderWelcome(); },
};
async function copyText(t, msg = 'Copied') {
  try { await navigator.clipboard.writeText(t); toast(msg); }
  catch { const i = document.createElement('textarea'); i.value = t; document.body.appendChild(i); i.select(); try { document.execCommand('copy'); toast(msg); } catch { toast('Select the text and copy it'); } i.remove(); }
}
document.addEventListener('click', e => {
  const chip = e.target.closest('[data-chip]');
  if (chip) {
    const g = chip.closest('[data-group]'); g.dataset.value = chip.dataset.chip; $$('[data-chip]', g).forEach(c => c.classList.toggle('on', c === chip));
    if (g.dataset.group === 'due') { $('#tDue').value = chip.dataset.chip; $('#dueCustom').classList.remove('on'); }
    if (g.dataset.group === 'remind') $('#tRemAt').hidden = chip.dataset.chip !== 'custom';
    return;
  }
  const el = e.target.closest('[data-a]'); if (!el || el.disabled) return; const f = A[el.dataset.a]; if (f) { if (el.tagName === 'A') e.preventDefault(); f(el, e); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if ($('#pop')) hidePop(); else if (sheetEl) closeSheet(); else if (document.body.classList.contains('focus')) A.focusTog(); }
  if (e.key === 'Enter' && e.target.id === 'wName') { e.preventDefault(); wNext(); }
  if (e.key === 'Enter' && e.target.id === 'wOther') { e.preventDefault(); A.wAdd(); }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'k' && USER && S.settings.onboarded) { e.preventDefault(); taskSheet(); }
});
addEventListener('resize', movePill);
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { applyTheme(); if (Sync.ready && S.settings.onboarded) render(); });

/* ---------- start ---------- */
function boot() {
  applyTheme();
  const h = location.hash.slice(1);
  UI.view = (VIEWS.some(v => v[0] === h) || ['prefs', 'brief', 'compare'].includes(h)) ? h : (S.settings.startView || 'home');
  if (!h && typeof briefFirst === 'function' && briefFirst()) UI.view = 'brief';
  if (typeof applyIcon === 'function') applyIcon();
  if (h) history.replaceState(null, '', location.pathname);
  render();
  if (S.settings.onboarded) setTimeout(() => { if (!$('.sheet')) whatsNew(false); }, 900);
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', e => { if (e.data?.type === 'open' && e.data.url) { const v = e.data.url.split('#')[1]; if (v) go(v); } });
}
let ME = null; // who is signed in: { uid, username, name, admin }
(async () => {
  showLoading('Opening Lyceum');
  if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true })); // every script is in before the first render
  let me = null;
  try { me = await api('me'); } catch {}
  if (me?.signedIn) { ls.set('schoolify:uid', me.uid); ME = me; await startSession({ id: userKey(me.uid) }); }
  else if (!me && ls.get('schoolify:signedIn', false)) await startSession({ id: userKey(ls.get('schoolify:uid', 1)) }); // offline: open from this device's copy
  else if (me) renderAuth(!me.setup ? 'setup' : new URLSearchParams(location.search).has('invite') ? 'join' : 'in');
  else renderAuth('in', 'Couldn’t reach Lyceum. Check your internet and try again.');
})();
