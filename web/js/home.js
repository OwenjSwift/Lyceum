/* Lyceum Home: widget cards packed tightly (no gaps under short cards), which you rearrange in place.
   Press Edit, then drag a card by its handle, change its size (S, M, L), hide it, or add hidden ones back. */
Object.assign(CARD, {
  next(size) {
    const now = Date.now(), list = EVENTS.list.filter(e => !e.allDay && e.end > now && e.kind !== 'event').sort((a, b) => a.start - b.start);
    const e = list[0];
    if (!e) return `<div class="card-h"><h2>Next class</h2></div><p class="muted csm">Nothing on the timetable.</p>`;
    const live = e.start <= now, mins = Math.round((e.start - now) / 6e4);
    const when = live ? `Now · until ${fmtT(hm(new Date(e.end)))}` : mins < 60 ? `In ${mins} min` : `${rel(K(new Date(e.start)))}, ${fmtT(hm(new Date(e.start)))}`;
    const who = e.sub && typeof sessionTeacher === 'function' ? sessionTeacher(e, e.sub)?.[0] : null;
    const C = e.sub ? classInfo(e.sub) : null, teacher = who?.relief ? `${who.code || 'Relief'} (relief)` : who?.n || C?.teacher || '';
    const after = list.find(x => x.start >= e.end);
    return `<div class="card-h"><h2>${live ? 'In class' : 'Next class'}</h2></div>
      <button class="nextc tint" style="${pv(e.sub)}" ${e.sub ? `data-a="openSession" data-key="${esc(e.key)}"` : ''}><b>${esc(evName(e))}</b><span>${when}</span><span class="nextc-m">${e.loc ? `${ic('flag', 'sm')}${esc(e.loc)}` : ''}${teacher ? `${ic('user', 'sm')}${esc(teacher)}` : ''}</span></button>
      ${after && size !== 'small' ? `<div class="mini" style="${pv(after.sub)};margin-top:10px"><span class="dot"></span><span>Then ${esc(evName(after))} at ${fmtT(hm(new Date(after.start)))}</span></div>` : ''}`;
  },
  results(size) {
    const rows = typeof rsData === 'function' && S.compass?.at ? rsData() : [];
    if (!rows.length) return `<div class="card-h"><h2>Latest results</h2></div><p class="muted csm">Marks from Compass show here once it syncs in the desktop app.</p>`;
    const y = Math.max(...rows.map(r => r.year)), yr = rows.filter(r => r.year === y && r.pct != null), avg = rsAvg(yr.length ? yr : rows);
    const latest = [...rows].sort((a, b) => b.date - a.date).slice(0, size === 'large' ? 8 : size === 'medium' ? 4 : 2);
    const headR = `<button class="link" data-a="nav" data-v="results">All</button>`;
    if (size === 'small') return `<div class="card-h"><h2>Results</h2>${headR}</div><div class="bignum num">${avg != null ? Math.round(avg) + '<small>%</small>' : '—'}</div><div class="faint mini-sub">Average${yr.length ? ` in ${y}` : ''}</div>`;
    return `<div class="card-h"><h2>Latest results</h2>${headR}</div>${latest.map(r => `<button class="hres" style="--p:${r.colour}" data-a="nav" data-v="results"><span class="dot"></span><span class="hres-t"><b>${esc(r.t.n)}</b><small>${esc(r.name)}${r.date ? ' · ' + esc(fmtD(new Date(r.date))) : ''}</small></span>${r.pct != null ? `<span class="rs-meter"><i style="width:${r.pct}%"></i></span>` : ''}<span class="res-val num">${esc(r.label)}</span></button>`).join('')}`;
  },
  notes(size) {
    const ps = S.pages.filter(p => !p.box).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, size === 'small' ? 3 : size === 'medium' ? 5 : 8);
    return `<div class="card-h"><h2>Recent notes</h2><button class="link" data-a="nav" data-v="notes">Notes</button></div>${ps.length ? ps.map(p => `<button class="hnote" data-a="openPage" data-id="${p.id}" style="${pv(p.sub)}"><span class="dot"></span><span>${esc(p.title || 'Untitled')}</span><small>${ago(p.updated || Date.now())}</small></button>`).join('') : '<p class="muted csm">No notes yet.</p>'}`;
  },
});

function vHome() {
  const t = today(), h = new Date().getHours(), g = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const nm = S.settings.name?.trim(), edit = !!UI.homeEdit, H = S.settings.home;
  const ok = c => CARD[c.k] && (c.k !== 'results' || cxOn()), cards = H.filter(c => c.on && ok(c)), hidden = H.filter(c => !c.on && ok(c));
  const chrome = c => edit ? `<div class="hc-edit"><button class="hc-drag" aria-label="Drag to move ${HOME_CARDS[c.k][0]}" title="Drag to move">${ic('grip', 'sm')}</button><div class="seg sm">${['small', 'medium', 'large'].map(z => `<button class="${c.size === z ? 'on' : ''}" data-a="hcSz" data-k="${c.k}" data-z="${z}" aria-label="${z}">${z[0].toUpperCase()}</button>`).join('')}</div><button class="iconbtn sm" data-a="hcHide" data-k="${c.k}" aria-label="Hide ${HOME_CARDS[c.k][0]}">${ic('x', 'sm')}</button></div>` : '';
  return header(`${g}${nm ? ', ' + esc(nm) : ''}`, fmtLong(t), `<button class="btn ${edit ? 'acc' : ''}" data-a="homeEdit">${edit ? 'Done' : `${ic('grid', 'sm')}Edit`}</button>`) +
    (edit ? `<p class="hedit-tip muted">Drag cards by ${ic('grip', 'sm')} to move them. S, M and L set the width.</p>` : '') +
    (cards.length ? `<div class="hgrid ${edit ? 'editing' : ''}">${cards.map(c => `<section class="card hc ${c.size}" data-card="${c.k}">${chrome(c)}<div class="hc-body">${CARD[c.k](c.size)}</div></section>`).join('')}</div>`
      : `<div class="empty">${ic('grid')}<b>Your Home is empty</b>Add some cards below.</div>`) +
    (edit && hidden.length ? `<div class="hadd"><p class="eyebrow">Add a card</p><div class="hadd-l">${hidden.map(c => `<button class="hadd-b" data-a="hcShow" data-k="${c.k}">${ic(HOME_CARDS[c.k][1], 'sm')}${HOME_CARDS[c.k][0]}${ic('plus', 'sm')}</button>`).join('')}</div></div>` : '');
}
function homeSheet() { UI.homeEdit = true; render(); }

/* tight packing: each card spans as many 6px rows as its height needs, so short cards don't leave holes */
const HROW = 6, HGAP = 12;
let hro = null;
function hPack() {
  const grid = $('.hgrid'); if (!grid) return;
  if (getComputedStyle(grid).gridAutoRows === 'auto') return;
  for (const c of grid.children) c.style.gridRowEnd = `span ${Math.ceil((c.offsetHeight + HGAP) / HROW)}`; // cards keep their own height (align-items:start)
}
after.home = () => {
  hPack(); requestAnimationFrame(hPack);
  hro?.disconnect(); hro = new ResizeObserver(() => hPack());
  $$('.hgrid .hc-body').forEach(b => hro.observe(b)); const g = $('.hgrid'); if (g) hro.observe(g);
};

/* dragging cards: works with a mouse, a trackpad or a finger */
let hDrag = null;
document.addEventListener('pointerdown', e => {
  const h = e.target.closest?.('.hc-drag'); if (!h) return;
  const card = h.closest('.hc'), grid = card.parentElement, r = card.getBoundingClientRect();
  e.preventDefault(); h.setPointerCapture?.(e.pointerId);
  hDrag = { card, grid, dx: e.clientX - r.left, dy: e.clientY - r.top, id: e.pointerId, h };
  card.classList.add('dragging'); grid.classList.add('dragging-on');
});
document.addEventListener('pointermove', e => {
  if (!hDrag || e.pointerId !== hDrag.id) return;
  const { card, grid } = hDrag;
  card.style.visibility = 'hidden'; const under = document.elementFromPoint(e.clientX, e.clientY)?.closest('.hc'); card.style.visibility = '';
  if (under && under !== card && under.parentElement === grid) {
    const ur = under.getBoundingClientRect(), before = e.clientY < ur.top + ur.height / 2 || (e.clientX < ur.left + ur.width / 2 && e.clientY < ur.bottom);
    const ref = before ? under : under.nextSibling;
    if (ref !== card && card.nextSibling !== ref) { grid.insertBefore(card, ref); hPack(); }
  }
  card.style.transform = 'none'; const r = card.getBoundingClientRect();
  card.style.transform = `translate(${e.clientX - hDrag.dx - r.left}px, ${e.clientY - hDrag.dy - r.top}px) scale(1.02)`;
  if (e.clientY < 60) window.scrollBy(0, -12); else if (e.clientY > innerHeight - 60) window.scrollBy(0, 12);
});
function hDrop(e) {
  if (!hDrag || (e && e.pointerId !== hDrag.id)) return;
  const { card, grid } = hDrag; hDrag = null;
  card.classList.remove('dragging'); grid.classList.remove('dragging-on'); card.style.transform = '';
  const order = [...grid.children].map(c => c.dataset.card), H = S.settings.home;
  S.settings.home = [...order.map(k => H.find(c => c.k === k)), ...H.filter(c => !order.includes(c.k))].filter(Boolean);
  save(); hPack();
}
document.addEventListener('pointerup', hDrop); document.addEventListener('pointercancel', hDrop);

const hcFind = k => S.settings.home.find(c => c.k === k);
Object.assign(A, {
  homeEdit: () => { UI.homeEdit = !UI.homeEdit; render(); },
  hcSz: el => { const c = hcFind(el.dataset.k); if (c) { c.size = el.dataset.z; save(); render(); } },
  hcHide: el => { const c = hcFind(el.dataset.k); if (c) { c.on = false; save(); render(); } },
  hcShow: el => { const c = hcFind(el.dataset.k); if (c) { c.on = true; save(); render(); } },
});
