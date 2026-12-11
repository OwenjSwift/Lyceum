'use strict';
/* Notes (Notion-style editor with subject hubs, nested pages, colours, files) and Revise. */
/* Layout: subject > boxes (e.g. one per AOS) > topic pages, like Notion.
   A box is a page with box: true and no parent. A topic page's parent is its box. */
const byOrder = (a, b) => (a.order ?? a.created ?? 0) - (b.order ?? b.created ?? 0);
const kids = (sid, parent) => S.pages.filter(p => p.sub === sid && (p.parent || null) === (parent || null)).sort(byOrder);
const kidsOf = id => S.pages.filter(p => p.parent === id).sort(byOrder);
const pageById = id => S.pages.find(p => p.id === id);
const boxesOf = sid => S.pages.filter(p => p.sub === sid && p.box).sort(byOrder);
const topicsOf = boxId => S.pages.filter(p => p.parent === boxId && !p.box).sort(byOrder);
const topicCount = sid => S.pages.filter(p => p.sub === sid && !p.box).length;
const pageIcon = (p, cls = '') => p.icon ? `<span class="emo ${cls}">${esc(p.icon)}</span>` : ic('page', 'pgic');
const pageText = p => (p.text || (p.html || '').replace(/<[^>]+>/g, ' ')).replace(/[#*>\-\[\]]/g, ' ').replace(/\s+/g, ' ').trim();

/* Move older notes into boxes: an empty top-level page becomes a box, a top-level page with writing
   goes into a "General" box, and anything nested deeper moves up into its box. Runs once per change. */
function tidyNotes() {
  let changed = false;
  const top = p => { let c = p, g = 0; while (c && c.parent && g++ < 30) c = pageById(c.parent); return c; };
  for (const p of S.pages) {
    if (p.box || p.parent) continue;
    const hasKids = S.pages.some(k => k.parent === p.id);
    if (!pageText(p) && !/data-path/.test(p.html || '') && (hasKids || !p.title || /aos|unit|area|topic|outcome/i.test(p.title))) { p.box = true; changed = true; }
  }
  for (const p of S.pages) {
    if (p.box) continue;
    if (!p.parent) { // loose page with writing: put it in General
      let g = S.pages.find(x => x.sub === p.sub && x.box && x.title === 'General');
      if (!g) { g = { id: 'p' + uid(), sub: p.sub, parent: null, box: true, title: 'General', html: '', text: '', created: Date.now(), updated: Date.now(), order: 9999 }; S.pages.push(g); }
      p.parent = g.id; p.updated = Date.now(); changed = true; continue;
    }
    const parent = pageById(p.parent);
    if (!parent) { p.parent = null; changed = true; continue; }
    if (!parent.box) { const b = top(p); if (b && b.box && b.id !== p.id) { p.parent = b.id; p.updated = Date.now(); changed = true; } }
  }
  // give every box a place in the order (General stays last)
  for (const sid of new Set(S.pages.filter(p => p.box).map(p => p.sub))) {
    const bs = S.pages.filter(p => p.box && p.sub === sid && p.title !== 'General');
    if (bs.some(b => typeof b.order !== 'number' || b.order >= 9999)) {
      bs.sort((a, b) => (a.order ?? 1e15) - (b.order ?? 1e15) || (a.created ?? 0) - (b.created ?? 0) || String(a.title).localeCompare(String(b.title), undefined, { numeric: true }));
      bs.forEach((b, i) => { if (b.order !== i) { b.order = i; b.updated = Date.now(); changed = true; } });
    }
  }
  if (changed) save();
  return changed;
}

// Fold or unfold a list in the notes sidebar with a short height animation.
function foldKids(box, open) {
  box.getAnimations().forEach(a => a.cancel());
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !box.animate) { box.hidden = !open; return; }
  if (open) box.hidden = false;
  const h = box.scrollHeight;
  const a = box.animate(open ? [{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }] : [{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: Math.min(380, 180 + h / 3), easing: 'cubic-bezier(.32,.72,0,1)' });
  a.onfinish = () => { if (!open) box.hidden = true; };
}
function treeHTML() {
  return sortedSubjects().map(s => {
    const open = !!UI.open[s.id]; const sel = UI.notesSel?.type === 'hub' && UI.notesSel.sub === s.id;
    const boxes = boxesOf(s.id);
    return `<div><div class="trow2 hub ${sel ? 'on' : ''}" data-a="openHub" data-sub="${s.id}" style="${pv(s.id)}"><button class="tw ${open ? 'open' : ''}" data-a="treeTog" data-k="${s.id}" aria-label="Expand">${ic('chevR')}</button><span class="dot"></span><span class="tl">${esc(s.name)}</span></div>
    <div class="tree-kids" ${open ? '' : 'hidden'}>${boxes.map(b => { const bo = !!UI.open[b.id]; const ts = topicsOf(b.id); return `<div><div class="trow2 boxrow ${UI.notesSel?.type === 'box' && UI.notesSel.id === b.id ? 'on' : ''}" data-a="openBox" data-id="${b.id}" style="padding-left:14px"><button class="tw ${bo ? 'open' : ''}" data-a="treeTog" data-k="${b.id}" aria-label="Expand">${ic('chevR')}</button><span class="tl">${esc(b.title || 'Untitled box')}</span><button class="tadd" data-a="newPage" data-sub="${s.id}" data-parent="${b.id}" aria-label="New page in ${esc(b.title || 'box')}">${ic('plus')}</button></div><div class="tree-kids" ${bo ? '' : 'hidden'}>${ts.map(p => { const on = UI.notesSel?.type === 'page' && UI.notesSel.id === p.id; return `<div class="trow2 ${on ? 'on' : ''}" data-a="openPage" data-id="${p.id}" style="padding-left:34px"><span class="tw">${pageIcon(p, 'sm')}</span><span class="tl">${esc(p.title || 'Untitled')}</span></div>`; }).join('') || `<div class="trow2 faint" style="padding-left:40px;font-size:13px" data-a="newPage" data-sub="${s.id}" data-parent="${b.id}">Add a page</div>`}</div></div>`; }).join('') || `<div class="trow2 faint" style="padding-left:36px;font-size:13px" data-a="openHub" data-sub="${s.id}">Add an AOS box</div>`}</div></div>`;
  }).join('');
}
function vNotes() {
  if (!S.subjects.length) return header('Notes') + `<div class="empty">${ic('note')}<b>Add a subject first</b>Notes live inside subjects, in a box for each AOS.<div style="margin-top:12px"><button class="btn acc" data-a="nav" data-v="prefs">Add subjects</button></div></div>`;
  const sel = UI.notesSel; let pane = '';
  if (sel?.type === 'page' && pageById(sel.id) && !pageById(sel.id).box) pane = editorHTML(pageById(sel.id));
  else if (sel?.type === 'box' && pageById(sel.id)?.box) pane = boxHTML(pageById(sel.id));
  else if (sel?.type === 'hub' && S.subjects.find(s => s.id === sel.sub)) pane = hubHTML(sel.sub);
  else pane = hubHTML(sortedSubjects()[0].id, true);
  const has = sel && ((sel.type === 'hub' && S.subjects.find(s => s.id === sel.sub)) || ((sel.type === 'page' || sel.type === 'box') && pageById(sel.id)));
  const n = S.pages.filter(p => !p.box).length;
  return `<div>${has ? '' : header('Notes', `${n} page${n === 1 ? '' : 's'}`)}</div>
  <div class="notes ${has ? 'has-sel' : ''}"><nav class="tree" aria-label="Pages">
   <div class="hubs">${sortedSubjects().map(s => `<button class="hubcard tint" style="${pv(s.id)}" data-a="openHub" data-sub="${s.id}"><span class="dot"></span><div><b>${esc(s.name)}</b><br><small>${topicCount(s.id)} pages</small></div></button>`).join('')}</div>
   ${treeHTML()}</nav><section class="edpane" id="edpane">${pane}</section></div>`;
}
const initials = n => n.split(/\s|&/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase();
function hubHTML(sid, isDefault) {
  const s = sub(sid), boxes = boxesOf(sid);
  const decks = S.decks.filter(d => d.sub === sid).length;
  const boxCard = b => { const n = topicsOf(b.id).length; return `<div class="box-card" role="button" tabindex="0" data-a="openBox" data-id="${b.id}" style="${pv(sid)}">
    <div class="box-cover" ${b.cover ? `data-cover="${esc(b.cover)}"` : ''} style="${coverStyle(b, sid)}"></div>
    <div class="box-cap"><b>${esc(b.title || 'Untitled box')}</b><small>${n} page${n === 1 ? '' : 's'}</small></div>
    <button class="iconbtn sm box-more" data-a="boxMenu" data-id="${b.id}" aria-label="More for ${esc(b.title || 'this box')}">${ic('more', 'sm')}</button></div>`; };
  return `<div class="ed-top">${isDefault ? '' : `<button class="iconbtn phone-back" data-a="notesBack" aria-label="Back">${ic('chevL', 'sm')}</button>`}<div class="crumbs"><span>Notes</span>${ic('chevR')}<span>${esc(s.name)}</span></div><button class="btn" data-a="openClass" data-sub="${sid}">Class page</button><button class="btn revise" data-a="revise" data-sub="${sid}">${ic('spark')}Revise</button></div>
  <div class="cover" style="${pv(sid)}"></div><div class="hub-head ed-doc" style="max-width:none"><div class="ed-badge tint" style="${pv(sid)}">${esc(initials(s.name))}</div>
  <div class="ed-title" style="pointer-events:none">${esc(s.name)}</div><div class="ed-meta">${topicCount(sid)} pages · ${S.tasks.filter(t => t.sub === sid && !t.done).length} tasks to do${decks ? ` · ${decks} study set${decks > 1 ? 's' : ''}` : ''}</div>
  ${boxes.length ? `<div class="box-grid">${boxes.map(boxCard).join('')}<button class="box-card new" data-a="newBox" data-sub="${sid}">${ic('plus')}Add a box</button></div>`
    : `<div class="box-empty"><b>Make a box for each Area of Study</b><p class="muted">Then add a page inside for each topic, like “L1: Stakeholders”.</p><div class="box-empty-btns"><button class="btn acc" data-a="newBox" data-sub="${sid}" data-n="4">${ic('plus')}Add AOS 1 to 4</button><button class="btn" data-a="newBox" data-sub="${sid}">Add one box</button></div></div>`}</div>`;
}
const coverGrad = `background:linear-gradient(135deg,color-mix(in srgb,var(--p) 85%,var(--surface)),color-mix(in srgb,var(--p) 30%,var(--surface)))`;
const coverStyle = (b, sid) => { const bg = b.cover ? coverBg(b.cover) : ''; return bg ? `background-image:${bg}` : coverGrad; };
function boxHTML(b) {
  const s = sub(b.sub), ts = topicsOf(b.id);
  return `<div class="ed-top"><button class="iconbtn phone-back" data-a="notesBack" aria-label="Back">${ic('chevL', 'sm')}</button><div class="crumbs"><button data-a="openHub" data-sub="${s.id}">${esc(s.name)}</button>${ic('chevR')}<span>${esc(b.title || 'Untitled box')}</span></div><button class="iconbtn" data-a="boxMenu" data-id="${b.id}" aria-label="More">${ic('more', 'sm')}</button></div>
  <div class="box-banner" ${b.cover ? `data-cover="${esc(b.cover)}"` : ''} style="${pv(s.id)};${coverStyle(b, s.id)}"><button class="btn glass cover-btn" data-a="coverPick" data-id="${b.id}">${ic('clip', 'sm')}${b.cover ? 'Change cover' : 'Add cover image'}</button></div>
  <input type="file" id="coverFile" accept="image/*" hidden>
  <div class="ed-doc box-doc"><div class="ed-title box-t" contenteditable="true" spellcheck="false" data-boxtitle="${b.id}" aria-label="Box name">${esc(b.title || '')}</div>
  <div class="ed-meta">${esc(s.name)} · ${ts.length} page${ts.length === 1 ? '' : 's'}</div>
  <div class="box-list">${ts.map(p => `<button class="box-pg" data-a="openPage" data-id="${p.id}">${pageIcon(p)}<span>${esc(p.title || 'Untitled')}</span><small>${ago(p.updated || Date.now())}</small></button>`).join('')}
  <button class="box-add" data-a="newPage" data-sub="${s.id}" data-parent="${b.id}">${ic('plus', 'sm')}New page</button></div></div>`;
}
function editorHTML(p) {
  const s = sub(p.sub), box = p.parent ? pageById(p.parent) : null;
  return `<div class="ed-top"><button class="iconbtn phone-back" data-a="notesBack" aria-label="Back">${ic('chevL', 'sm')}</button><div class="crumbs"><button data-a="openHub" data-sub="${s.id}">${esc(s.name)}</button>${box ? `${ic('chevR')}<button data-a="openBox" data-id="${box.id}">${esc(box.title || 'Untitled box')}</button>` : ''}${ic('chevR')}<span>${esc(p.title || 'Untitled')}</span></div>
   <button class="iconbtn" data-a="focusTog" aria-label="${UI.focus ? 'Show sidebars' : 'Focus: hide sidebars'}" title="${UI.focus ? 'Show sidebars' : 'Focus: hide sidebars'}">${ic(UI.focus ? 'shrink' : 'expand', 'sm')}</button>
   <button class="btn revise" data-a="revise" data-id="${p.id}">${ic('spark')}Revise</button><button class="iconbtn" data-a="delPage" data-id="${p.id}" aria-label="Delete page">${ic('trash', 'sm')}</button></div>
  <div class="ed-doc">${p.icon ? `<button class="ed-emoji" data-a="emojiPick" data-id="${p.id}" aria-label="Change icon">${esc(p.icon)}</button>` : `<button class="ed-addicon" data-a="emojiPick" data-id="${p.id}">${ic('smile', 'sm')}Add icon</button>`}
  <div class="ed-title" id="edTitle" contenteditable="true" spellcheck="false">${esc(p.title)}</div>
  <div class="ed-meta" id="edMeta"><span class="chip" style="${pv(s.id)}">${esc(s.name)}</span> &nbsp;<span id="edWhen">Edited ${ago(p.updated || Date.now())}</span>${p.source === 'claude' ? ' · written by Claude' : ''}${p.notion?.id ? ` · <a class="nlink" href="${nUrl(p.notion.id)}" target="_blank" rel="noopener">Synced with Notion</a>` : ''}</div>
  <div class="toolbar glass" id="tb">
   <button class="tb" data-tb="turn" title="Turn into">Text ${ic('chevR')}</button><span class="tbsep"></span>
   <button class="tb" data-tb="bold" title="Bold"><b>B</b></button><button class="tb" data-tb="italic" title="Italic"><i style="font-family:Georgia,serif">I</i></button><button class="tb" data-tb="underline" title="Underline"><u>U</u></button><button class="tb" data-tb="strikeThrough" title="Strikethrough"><s>S</s></button>
   <button class="tb" data-tb="color" title="Colour"><span style="border-bottom:3px solid var(--tc-orange);line-height:1;font-weight:700">A</span></button><span class="tbsep"></span>
   <button class="tb" data-tb="blk" data-k="h2" title="Heading">H</button><button class="tb" data-tb="blk" data-k="ul" title="Bulleted list">•</button><button class="tb" data-tb="blk" data-k="todo" title="To-do list">${ic('check')}</button><button class="tb" data-tb="outdent" title="Move left (Shift+Tab)">⇤</button><button class="tb" data-tb="indent" title="Make a sub-point (Tab)">⇥</button><button class="tb" data-tb="blk" data-k="callout" title="Callout">${ic('info')}</button><button class="tb" data-tb="blk" data-k="hr" title="Divider">—</button><span class="tbsep"></span>
   <button class="tb" data-tb="file" title="Attach a file or photo">${ic('clip')}</button>
  </div>
  <input type="file" id="edFile" hidden multiple>
  <div class="ed-body" id="edBody" contenteditable="true">${p.html || '<p><br></p>'}</div></div>`;
}

async function setCover(id, file) {
  const b = pageById(id); if (!b) return;
  if (!/^image\//.test(file.type)) { toast('Pick an image'); return; }
  if (!navigator.onLine) { toast('Connect to the internet to add a cover.'); return; }
  if (!(await canUpload())) return;
  toast('Adding cover…');
  const up = await shrinkImage(file, 1600);
  try { b.cover = await uploadAttachment(b.id, up); b.updated = Date.now(); save(); render(); toast('Cover added'); }
  catch (e) { if (e.code !== 'drive_off') toast(isGd(b.cover) || driveMine() ? e.message || 'Couldn’t add the cover. Try again.' : 'Couldn’t add the cover. Try again.'); }
}
function newBox(sid, title) {
  const order = Math.max(-1, ...boxesOf(sid).filter(b => b.title !== 'General').map(b => b.order ?? -1)) + 1;
  const b = { id: 'p' + uid(), sub: sid, parent: null, box: true, title, html: '', text: '', created: Date.now(), updated: Date.now(), order };
  S.pages.push(b); UI.open[sid] = true; save(); return b;
}
const EMOJIS = '📘 📗 📕 📙 📓 📔 📒 📚 📝 ✏️ 🖊️ 📌 📍 📎 🗂️ 📁 📊 📈 📉 🧮 💼 💰 💵 🏦 🏢 🏭 🛒 🤝 👥 🧑‍💼 📣 ⚖️ 🧠 🧬 🔬 🧪 ⚗️ 🌱 🦠 🫀 🩺 💊 🏃 ⚽ 🏀 🍎 🥗 🌍 🗺️ 🏛️ ⏳ 📜 🗳️ ✍️ 🎭 🎨 🎵 🎬 📷 💻 🖥️ ⌨️ 🔌 ⚙️ 🔧 📐 📏 ➗ ✖️ ➕ 🔢 ∑ 🧲 ⚡ 🔥 💡 🌟 ⭐ ✅ ❗ ❓ 🎯 🏆 🚀 🧩 🔑 💬 🗣️ 🇫🇷 🥐 🗼 🌈 ☀️ 🌙 ❤️ 💙 💚 💛 💜 🖤'.split(' ');
function emojiSheet(id) {
  const p = pageById(id); if (!p) return;
  openSheet(`<div class="sh-h"><h2>Page icon</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
   <div class="emoji-grid">${EMOJIS.map(e => `<button class="emo-b" data-a="setEmoji" data-id="${id}" data-e="${e}">${e}</button>`).join('')}</div>
   <div class="field" style="margin-top:12px"><label class="flabel" for="emoIn">Or type any emoji</label><div class="copyrow"><input class="inp" id="emoIn" maxlength="16" placeholder="😀" inputmode="text"><button class="btn acc" data-a="setEmoji" data-id="${id}" data-own="1">Use</button></div></div>
   <div class="sh-foot">${p.icon ? `<button class="btn ghost" data-a="setEmoji" data-id="${id}" data-e="">Remove icon</button>` : ''}<span class="grow"></span><button class="btn" data-a="closeSheet">Done</button></div>`);
}

/* Plain Markdown copy of a page, so Claude can read it easily. */
function htmlToMd(root) {
  const out = [];
  const inline = n => [...n.childNodes].map(c => {
    if (c.nodeType === 3) return c.textContent;
    if (c.nodeType !== 1) return '';
    const t = c.tagName, inner = inline(c);
    if (t === 'B' || t === 'STRONG') return inner.trim() ? `**${inner}**` : inner;
    if (t === 'I' || t === 'EM') return inner.trim() ? `*${inner}*` : inner;
    if (t === 'BR') return '\n';
    if (t === 'UL' || t === 'OL') return '';
    if (c.classList.contains('att')) return `[File: ${c.dataset.name || 'attachment'}]`;
    if (t === 'IMG') return '[Image]';
    return inner;
  }).join('');
  const list = (el, depth) => {
    let i = 1;
    for (const li of el.children) {
      if (li.tagName !== 'LI') continue;
      const pre = el.classList.contains('todo') ? (li.classList.contains('done') ? '- [x] ' : '- [ ] ') : el.tagName === 'OL' ? `${i++}. ` : '- ';
      out.push('  '.repeat(depth) + pre + inline(li).trim());
      for (const c of li.children) if (c.tagName === 'UL' || c.tagName === 'OL') list(c, depth + 1);
    }
  };
  for (const el of root.children) {
    const t = el.tagName;
    if (/^H[1-3]$/.test(t)) out.push('', '#'.repeat(+t[1]) + ' ' + inline(el).trim());
    else if (t === 'UL' || t === 'OL') list(el, 0);
    else if (t === 'BLOCKQUOTE') out.push('> ' + inline(el).trim());
    else if (t === 'PRE') out.push('```', el.textContent, '```');
    else if (t === 'HR') out.push('---');
    else if (el.classList.contains('callout')) out.push('> Tip: ' + inline(el).trim());
    else if (el.classList.contains('att')) out.push(`[File: ${el.dataset.name || 'attachment'}]`);
    else { const s = inline(el).trim(); if (s) out.push(s); }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
/* Strip signed (expiring) file links before saving the page. */
function cleanBodyHTML(body) {
  const c = body.cloneNode(true);
  c.querySelectorAll('.att img').forEach(i => i.removeAttribute('src'));
  c.querySelectorAll('a.att').forEach(a => a.removeAttribute('href'));
  c.querySelectorAll('.att.uploading').forEach(a => a.remove());
  return c.innerHTML;
}
async function hydrateAttachments(root) {
  const els = $$('[data-path]', root); if (!els.length) return;
  try {
    for (const e of els) {
      const p = e.dataset.path;
      if (e.tagName === 'A') { e.href = fileUrl(p); e.target = '_blank'; e.rel = 'noopener'; continue; }
      const img = e.querySelector('img'); if (!img) continue;
      fileSrc(p).then(u => { img.src = u; e.classList.remove('missing'); }).catch(() => e.classList.add('missing'));
    }
  } catch {}
}

after.notes = () => {
  $$('[data-boxtitle]').forEach(el => {
    const b = pageById(el.dataset.boxtitle);
    el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
    el.addEventListener('input', () => { if (!b) return; b.title = el.textContent.trim().slice(0, 80); b.updated = Date.now(); save(); const row = $(`.boxrow[data-box="${b.id}"] .tl`); if (row) row.textContent = b.title || 'Untitled box'; });
  });
  if (UI.boxFocus) { const el = $(`.box[data-box="${UI.boxFocus}"]`); UI.boxFocus = null; if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); } }
  const body = $('#edBody'), title = $('#edTitle'); if (!body) return;
  const id = UI.notesSel.id; const cur = () => pageById(id);
  try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) {}
  hydrateAttachments(body);
  let tT; const touch = () => { const p = cur(); if (!p) return; p.updated = Date.now(); save(); clearTimeout(tT); tT = setTimeout(() => { const w = $('#edWhen'); if (w) w.textContent = 'Edited just now'; }, 300); };
  const syncBody = debounce(() => { const p = cur(); if (!p) return; p.html = cleanBodyHTML(body); p.text = htmlToMd(body); touch(); }, 350);
  title.addEventListener('input', () => { const p = cur(); if (!p) return; p.title = title.textContent.trim(); touch(); const row = $(`.trow2[data-id="${p.id}"] .tl`); if (row) row.textContent = p.title || 'Untitled'; const cr = $('.crumbs span:last-child'); if (cr) cr.textContent = p.title || 'Untitled'; });
  title.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); body.focus(); placeCaret(body.firstElementChild || body, false); } });
  body.addEventListener('input', () => { if (!body.firstElementChild) body.innerHTML = '<p><br></p>'; shortcuts(); slashCheck(); syncBody(); });
  body.addEventListener('keydown', e => { if (e.key === 'Tab') { const li = curInner(); if (li && li.tagName === 'LI') { e.preventDefault(); hidePop(); nest(e.shiftKey); } } });
  body.addEventListener('keydown', slashKey);
  body.addEventListener('click', e => { const li = e.target.closest('ul.todo>li'); if (li && e.offsetX < 26) { li.classList.toggle('done'); syncBody(); } });
  body.addEventListener('paste', e => { const files = [...(e.clipboardData?.files || [])]; if (files.length) { e.preventDefault(); attachFiles(files); } });
  body.addEventListener('drop', e => { const files = [...(e.dataTransfer?.files || [])]; if (files.length) { e.preventDefault(); attachFiles(files); } });
  $('#edFile').addEventListener('change', e => { attachFiles([...e.target.files]); e.target.value = ''; });
  document.addEventListener('selectionchange', tbState);
  if (!title.textContent.trim()) setTimeout(() => title.focus(), 60);
};
let savedRange = null;
document.addEventListener('selectionchange', () => { const s = getSelection(); const body = $('#edBody'); if (body && s.rangeCount && body.contains(s.anchorNode)) savedRange = s.getRangeAt(0).cloneRange(); });
async function attachFiles(files) {
  const body = $('#edBody'); const id = UI.notesSel?.id; if (!body || !id) return;
  if (!navigator.onLine) { toast('Connect to the internet to add files.'); return; }
  if (!(await canUpload())) return;
  for (let f of files) {
    const isImg = /^image\//.test(f.type);
    if (isImg) f = await shrinkImage(f);
    if (f.size > 25 * 1024 * 1024) { toast(`${f.name} is over 25 MB`); continue; }
    const el = document.createElement(isImg ? 'figure' : 'a');
    el.className = 'att uploading ' + (isImg ? 'img' : 'file'); el.contentEditable = 'false';
    el.innerHTML = isImg ? `<img alt="${esc(f.name)}"><figcaption>Uploading ${esc(f.name)}…</figcaption>` : `${ic('file', 'sm')}<span>Uploading ${esc(f.name)}…</span>`;
    if (isImg) el.querySelector('img').src = URL.createObjectURL(f);
    const holder = document.createElement('p'); holder.appendChild(el);
    if (savedRange && body.contains(savedRange.startContainer)) { let blk = savedRange.startContainer; while (blk && blk.parentNode !== body) blk = blk.parentNode; (blk || body.lastChild).after(holder); }
    else body.appendChild(holder);
    const after = document.createElement('p'); after.innerHTML = '<br>'; holder.after(after);
    try {
      const path = await uploadAttachment(id, f);
      el.classList.remove('uploading'); el.dataset.path = path; el.dataset.name = f.name; el.dataset.size = f.size;
      if (isImg) el.querySelector('figcaption').textContent = f.name;
      else el.innerHTML = `${ic('file', 'sm')}<span>${esc(f.name)}</span><small>${fmtBytes(f.size)}</small>`;
      body.dispatchEvent(new Event('input'));
      hydrateAttachments(holder);
    } catch (e) { holder.remove(); if (e.code === 'drive_off') return; toast(driveMine() && e.message ? `${f.name}: ${e.message}` : `Couldn’t upload ${f.name}`); if (e.code === 'drive_reconnect') { driveSheet(); return; } }
  }
}

function curBlock() { const s = getSelection(); if (!s.rangeCount) return null; let n = s.anchorNode; const body = $('#edBody'); if (!body || !body.contains(n)) return null; while (n && n.parentNode !== body) n = n.parentNode; return n && n.nodeType === 1 ? n : null; }
function curInner() { const b = curBlock(); if (!b) return null; if (b.tagName === 'UL' || b.tagName === 'OL') { let n = getSelection().anchorNode; while (n && n.tagName !== 'LI') n = n.parentNode; return n || b; } return b; }
function nest(out) {
  const li = curInner(); if (!li || li.tagName !== 'LI') { toast('Put the cursor in a bullet point first'); return; }
  const s = getSelection(), r = s.getRangeAt(0), sc = r.startContainer, so = r.startOffset, list = li.parentNode;
  const subOf = (el, tpl) => { let l = [...el.children].find(c => /^(UL|OL)$/.test(c.tagName)); if (!l) { l = document.createElement(tpl.tagName); if (tpl.className) l.className = tpl.className; el.appendChild(l); } return l; };
  if (!out) { const prev = li.previousElementSibling; if (!prev) { toast('Sub-points go under another point'); return; } subOf(prev, list).appendChild(li); }
  else { const pli = list.parentNode; if (!pli || pli.tagName !== 'LI') return; const aft = []; let n = li.nextElementSibling; while (n) { aft.push(n); n = n.nextElementSibling; } if (aft.length) { const l = subOf(li, list); aft.forEach(a => l.appendChild(a)); } pli.after(li); if (!list.children.length) list.remove(); }
  try { const nr = document.createRange(); nr.setStart(sc, Math.min(so, sc.nodeType === 3 ? sc.length : sc.childNodes.length)); nr.collapse(true); s.removeAllRanges(); s.addRange(nr); } catch (e) { placeCaret(li, false); }
  commit();
}
function placeCaret(el, start) { const r = document.createRange(); r.selectNodeContents(el); r.collapse(!!start); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
const BLOCKS = [['p', 'Text', 'Aa', 'Plain paragraph'], ['h1', 'Heading 1', 'H1', 'Big section heading'], ['h2', 'Heading 2', 'H2', 'Medium heading'], ['h3', 'Heading 3', 'H3', 'Small heading'], ['ul', 'Bulleted list', '•', 'Simple list'], ['ol', 'Numbered list', '1.', 'Ordered list'], ['todo', 'To-do list', '☐', 'Track revision with checkboxes'], ['quote', 'Quote', '"', 'Pull out a quote'], ['callout', 'Callout', '!', 'Make a tip stand out'], ['code', 'Code or formula', '{}', 'Monospace block'], ['hr', 'Divider', '—', 'Separate sections'], ['file', 'File or photo', '📎', 'Attach from your device']];
function setBlock(type) {
  if (type === 'file') { $('#edFile')?.click(); return; }
  const body = $('#edBody'); let b = curBlock();
  if (!b) { body.focus(); b = body.lastElementChild || body.appendChild(Object.assign(document.createElement('p'), { innerHTML: '<br>' })); }
  if (type === 'hr') { const hr = document.createElement('hr'), np = document.createElement('p'); np.innerHTML = '<br>'; const t = (b.textContent.trim() === '' && b.tagName === 'P') ? b : null; if (t) { t.replaceWith(hr); hr.after(np); } else { b.after(hr); hr.after(np); } placeCaret(np, true); return commit(); }
  const isList = b.tagName === 'UL' || b.tagName === 'OL';
  const listTarget = type === 'ul' || type === 'ol' || type === 'todo';
  const mk = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const tagFor = { p: ['p'], h1: ['h1'], h2: ['h2'], h3: ['h3'], quote: ['blockquote'], callout: ['div', 'callout'], code: ['pre'], ul: ['ul'], ol: ['ol'], todo: ['ul', 'todo'] }[type];
  if (isList && listTarget) { const n = mk(...tagFor); n.innerHTML = b.innerHTML; b.replaceWith(n); placeCaret(n.lastElementChild || n, false); return commit(); }
  if (isList) {
    const inner = curInner(); const n = mk(...tagFor); n.innerHTML = inner && inner.tagName === 'LI' ? inner.innerHTML || '<br>' : '<br>';
    if (inner && inner.tagName === 'LI') { const aft = [...b.children].slice([...b.children].indexOf(inner) + 1); inner.remove(); if (aft.length) { const rest = mk(b.tagName, b.className); aft.forEach(a => rest.appendChild(a)); b.after(rest); } if (b.children.length) b.after(n); else b.replaceWith(n); } else b.replaceWith(n);
    placeCaret(n, false); return commit();
  }
  const n = mk(...tagFor);
  if (listTarget) { const li = document.createElement('li'); li.innerHTML = b.innerHTML || '<br>'; n.appendChild(li); b.replaceWith(n); placeCaret(li, false); }
  else { n.innerHTML = b.innerHTML || '<br>'; b.replaceWith(n); placeCaret(n, false); }
  commit();
}
function commit() { const body = $('#edBody'); body?.dispatchEvent(new Event('input')); }
function shortcuts() {
  const b = curInner(); if (!b) return; const t = b.textContent.replace(/ /g, ' ');
  const map = { '# ': 'h1', '## ': 'h2', '### ': 'h3', '- ': 'ul', '* ': 'ul', '1. ': 'ol', '[] ': 'todo', '> ': 'quote', '---': 'hr', '``` ': 'code', '! ': 'callout' };
  if (map[t]) { b.innerHTML = '<br>'; placeCaret(b, true); setBlock(map[t]); }
}
let slash = null;
function slashCheck() {
  const b = curInner(); if (!b) { hidePop(); return; } const t = b.textContent;
  if (t.startsWith('/') && t.length < 14 && !t.includes(' ')) {
    const q = t.slice(1).toLowerCase(); const items = BLOCKS.filter(x => x[1].toLowerCase().includes(q) || x[0].startsWith(q)); if (!items.length) { hidePop(); return; }
    const r = getSelection().getRangeAt(0).getBoundingClientRect(); const br = b.getBoundingClientRect();
    showPop(`<div class="pl">Blocks</div>${items.map((x, i) => `<button class="pi ${i === 0 ? 'hot' : ''}" data-blk="${x[0]}"><i>${x[2]}</i><span>${x[1]}<small>${x[3]}</small></span></button>`).join('')}`, (r.left || br.left), (r.bottom || br.bottom) + 6, 'slash');
    slash = { b, i: 0, n: items.length };
  } else if (slash) hidePop();
}
function slashKey(e) {
  if (!slash) return; const items = $$('#pop .pi');
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); slash.i = (slash.i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((x, i) => x.classList.toggle('hot', i === slash.i)); items[slash.i].scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter') { e.preventDefault(); chooseBlock(items[slash.i].dataset.blk); }
  else if (e.key === 'Escape') { hidePop(); }
}
function chooseBlock(k) { if (slash) { slash.b.innerHTML = '<br>'; placeCaret(slash.b, true); } hidePop(); setBlock(k); }
function showPop(html, x, y, kind) { hidePop(); const p = document.createElement('div'); p.className = 'pop'; p.id = 'pop'; p.dataset.kind = kind; p.innerHTML = html; document.body.appendChild(p); const w = p.offsetWidth, h = p.offsetHeight; p.style.left = Math.max(10, Math.min(x, innerWidth - w - 10)) + 'px'; p.style.top = (y + h > innerHeight - 10 ? Math.max(10, y - h - 40) : y) + 'px'; }
function hidePop() { $('#pop')?.remove(); slash = null; }
function wrapSel(cls) {
  const s = getSelection(); if (!s.rangeCount) return; const r = s.getRangeAt(0); if (r.collapsed) { toast('Select some text first'); return; }
  const kind = cls.split('-')[0]; const frag = r.extractContents();
  frag.querySelectorAll?.(`span[class^="${kind}-"]`).forEach(sp => sp.replaceWith(...sp.childNodes));
  if (cls.endsWith('-default')) { r.insertNode(frag); } else { const sp = document.createElement('span'); sp.className = cls; sp.appendChild(frag); r.insertNode(sp); const nr = document.createRange(); nr.selectNodeContents(sp); s.removeAllRanges(); s.addRange(nr); }
  commit();
}
function tbState() { const tb = $('#tb'); if (!tb || !document.activeElement || document.activeElement.id !== 'edBody') return;['bold', 'italic', 'underline', 'strikeThrough'].forEach(c => { const b = $(`[data-tb="${c}"]`, tb); if (b) b.classList.toggle('on', document.queryCommandState(c)); }); const b = curBlock(); const lbl = { P: 'Text', H1: 'Heading 1', H2: 'Heading 2', H3: 'Heading 3', UL: b?.classList.contains('todo') ? 'To-do' : 'Bullets', OL: 'Numbers', BLOCKQUOTE: 'Quote', DIV: 'Callout', PRE: 'Code' }[b?.tagName] || 'Text'; const t = $('[data-tb="turn"]', tb); if (t && t.firstChild.textContent !== lbl + ' ') t.firstChild.textContent = lbl + ' '; }
document.addEventListener('mousedown', e => { if (e.target.closest('#tb,#pop')) e.preventDefault(); });
document.addEventListener('click', e => {
  const tb = e.target.closest('[data-tb]');
  if (tb) {
    const k = tb.dataset.tb, r = tb.getBoundingClientRect();
    if (['bold', 'italic', 'underline', 'strikeThrough'].includes(k)) { document.execCommand(k); commit(); tbState(); }
    else if (k === 'blk') setBlock(tb.dataset.k);
    else if (k === 'file') $('#edFile')?.click();
    else if (k === 'indent' || k === 'outdent') nest(k === 'outdent');
    else if (k === 'turn') showPop(`<div class="pl">Turn into</div>${BLOCKS.filter(x => x[0] !== 'file').map(x => `<button class="pi" data-blk="${x[0]}"><i>${x[2]}</i><span>${x[1]}</span></button>`).join('')}`, r.left, r.bottom + 6, 'turn');
    else if (k === 'color') showPop(`<div class="pl">Text colour</div><div class="swrow"><button class="sw" data-wrap="tc-default">A</button>${TEXTC.map(c => `<button class="sw tc-${c}" data-wrap="tc-${c}" title="${c}">A</button>`).join('')}</div><div class="pl">Highlight</div><div class="swrow"><button class="sw" data-wrap="hl-default" style="font-size:11px">None</button>${TEXTC.map(c => `<button class="sw hl-${c}" data-wrap="hl-${c}" title="${c}"></button>`).join('')}</div>`, r.left, r.bottom + 6, 'color');
    return;
  }
  const bk = e.target.closest('[data-blk]'); if (bk) { if ($('#pop')?.dataset.kind === 'slash') chooseBlock(bk.dataset.blk); else { hidePop(); setBlock(bk.dataset.blk); } return; }
  const wr = e.target.closest('[data-wrap]'); if (wr) { wrapSel(wr.dataset.wrap); hidePop(); return; }
  if (!e.target.closest('#pop')) hidePop();
}, true);

/* ---------- Revise: flashcards and quizzes ---------- */
function cardsFrom(html) {
  const d = document.createElement('div'); d.innerHTML = html || ''; const out = [], seen = new Set();
  d.querySelectorAll('b,strong').forEach(b => { const term = b.textContent.replace(/[:\s]+$/, '').trim(); if (!term || term.length > 60 || seen.has(term.toLowerCase())) return; seen.add(term.toLowerCase()); let blk = b.closest('li,p,div,blockquote') || b.parentNode; let back = blk.textContent.replace(term, '').replace(/^[\s:,.]+/, '').trim(); if (back.length < 6) return; out.push([term, back.length > 220 ? back.slice(0, 217) + '…' : back]); });
  d.querySelectorAll('h2,h3').forEach(h => { let n = h.nextElementSibling, t = ''; while (n && !/^H[1-3]$/.test(n.tagName) && t.length < 200) { t += ' ' + (/^(UL|OL)$/.test(n.tagName) ? [...n.children].map(li => li.textContent.trim().replace(/[.;]$/, '')).join('; ') + '.' : n.textContent); n = n.nextElementSibling; } t = t.trim(); if (t) out.push([h.textContent, t.length > 220 ? t.slice(0, 217) + '…' : t]); });
  return out;
}
function reviseSheet(pageId, subId) {
  const pages = pageId ? [pageById(pageId)] : S.pages.filter(p => p.sub === subId);
  const sid = pageId ? pages[0].sub : subId;
  const sj = sub(sid);
  const name = pageId ? (pages[0].title || 'Untitled') : sj.name;
  const decks = S.decks.filter(d => pageId ? (d.page === pageId || d.sub === sid) : d.sub === sid).sort((a, b) => (b.created || 0) - (a.created || 0));
  const autoCards = pages.flatMap(p => cardsFrom(p.html).map(([f, b]) => ({ id: hsh(p.id + '|' + f), f, b })));
  const ask = `Use Lyceum to make flashcards and a quiz from my ${name} notes`;
  openSheet(`<div class="sh-h"><h2>Revise ${esc(name)}</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
   <div class="setlist">${autoCards.length ? `<button class="setrow" data-a="openAuto" data-page="${pageId || ''}" data-sub="${sid}" style="${pv(sid)}"><span class="si tint">${ic('note', 'sm')}</span><span class="tmain"><b>From your notes</b><small class="faint">${autoCards.length} cards from the words you made bold</small></span>${ic('chevR', 'sm')}</button>` : ''}
   ${decks.map(d => `<button class="setrow" data-a="openDeck" data-id="${d.id}" style="${pv(sid)}"><span class="si tint">${ic(d.type === 'quiz' ? 'quiz' : 'cards', 'sm')}</span><span class="tmain"><b>${esc(d.title)}</b><small class="faint">${d.type === 'quiz' ? `Quiz · ${(d.questions || []).length} questions` : `Flashcards · ${(d.cards || []).length} cards`}${d.source === 'claude' ? ' · by Claude' : ''}</small></span>${ic('chevR', 'sm')}</button>`).join('')}
   ${!autoCards.length && !decks.length ? `<div class="empty" style="padding:18px 10px"><b>Nothing to revise yet</b>Make key terms bold in your notes, or ask Claude for a set.</div>` : ''}</div>
   <div class="note-box" style="margin-top:14px">${ic('spark')}<span>Ask Claude: <b>“${esc(ask)}”</b><br><button class="btn ghost" data-a="copyAsk" data-t="${esc(ask)}">Copy that</button> <button class="btn ghost" data-a="claudeSheet">Connect Claude</button></span></div>`, true);
  reviseSheet.ctx = { pageId, subId: sid, autoCards, name };
}
function studyBox(title, sid, html) {
  openSheet(`<div class="sh-h"><button class="iconbtn" data-a="reviseBack" aria-label="Back">${ic('chevL', 'sm')}</button><h2 style="flex:1;margin-left:10px">${esc(title)}</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>${html}<div id="rv"></div>`, true);
  return $('#rv');
}
function runCards(all, title, sid, deck) {
  const box = studyBox(title, sid, `<div class="rv-top">${all.length >= 2 ? `<div class="seg" id="rvSeg"><button class="on" data-rv="cards">Flashcards</button><button data-rv="quiz">Quiz me</button></div>` : ''}${deck ? `<button class="btn ghost" data-a="delDeck" data-id="${deck.id}">${ic('trash')}Delete set</button>` : ''}</div>`);
  if (!all.length) { box.innerHTML = `<div class="empty" style="padding:24px 10px"><b>No cards here yet</b>Make key words bold in your notes and they turn into cards.</div>`; return; }
  const st = id => S.cardstate.map[id];
  const R = { mode: 'cards', deck: null, i: 0, q: null, style: sub(sid).quizStyle || 'mixed' };
  const counts = () => ({ learnt: all.filter(x => st(x.id) === 'learnt').length, learning: all.filter(x => st(x.id) === 'learning').length });
  $('#rvSeg')?.addEventListener('click', e => { const b = e.target.closest('[data-rv]'); if (!b) return; R.mode = b.dataset.rv; $$('#rvSeg button').forEach(x => x.classList.toggle('on', x === b)); R.deck = null; R.q = null; draw(); });
  function draw() { R.mode === 'cards' ? drawCards() : drawQuiz(); }
  function drawCards() {
    if (!R.deck) { R.deck = shuffle(all.filter(c => st(c.id) !== 'learnt')); R.i = 0; }
    if (R.i >= R.deck.length) return roundDone();
    const c = R.deck[R.i], n = counts();
    box.innerHTML = `<div class="rv-prog"><span class="num">Card ${R.i + 1} of ${R.deck.length}</span><span><span class="pillc lrn">${n.learning} learning</span><span class="pillc lnt">${n.learnt} of ${all.length} learnt</span></span></div><div class="pbar"><i style="width:${n.learnt / all.length * 100}%"></i></div>
    <div class="fc" id="fc" role="button" aria-label="Flip card" tabindex="0"><div class="fc-in"><div class="fc-f front"><small>Tap to flip</small><b>${esc(c.f)}</b></div><div class="fc-f back"><small>${esc(c.f)}</small><span>${esc(c.b)}</span></div></div></div>
    <div class="rv-btns"><button class="btn lrn" data-mark="learning">Still learning</button><button class="btn lnt" data-mark="learnt">Learnt</button></div>`;
    const fc = $('#fc', box); fc.onclick = () => fc.classList.toggle('flip'); fc.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); fc.classList.toggle('flip'); } };
    $$('[data-mark]', box).forEach(b => b.onclick = () => { S.cardstate.map[c.id] = b.dataset.mark; save(); fc.classList.add(b.dataset.mark === 'learnt' ? 'out-r' : 'out-l'); setTimeout(() => { R.i++; drawCards(); }, 270); });
  }
  function roundDone() {
    const n = counts(), left = all.length - n.learnt;
    box.innerHTML = `<div class="pbar"><i style="width:${n.learnt / all.length * 100}%"></i></div><div class="empty" style="padding:26px 10px">${ic('check')}<b>${left ? 'Round done' : `You’ve learnt all ${all.length} cards`}</b>${left ? `${n.learnt} learnt, ${left} still learning.` : 'Start over any time to check you still know them.'}<div class="rv-btns" style="margin-top:16px">${left ? `<button class="btn acc" data-go="again">Practise the ${left} left</button>` : ''}<button class="btn" data-go="reset">Start over</button></div></div>`;
    $$('[data-go]', box).forEach(b => b.onclick = () => { if (b.dataset.go === 'reset') { all.forEach(c => delete S.cardstate.map[c.id]); save(); } R.deck = null; drawCards(); });
  }
  function drawQuiz() {
    if (!R.q) { const canMC = all.length >= 4; R.q = { list: shuffle(all.slice()).slice(0, 10).map((c, i) => { let t = R.style === 'mixed' ? (i % 2 ? 'written' : 'mc') : R.style; if (t === 'mc' && !canMC) t = 'written'; if (t === 'mc') { const opts = shuffle([c, ...shuffle(all.filter(x => x.f !== c.f)).slice(0, 3)]); return { t: 'mc', q: c.b, prompt: 'Which term matches?', opts: opts.map(o => o.f), ans: opts.indexOf(c), a: '' }; } return { t: 'written', q: c.f, prompt: 'Explain in your own words', a: c.b }; }), i: 0, score: 0 }; }
    const chips = `<div class="chips" style="margin-bottom:12px">${[['mixed', 'Mixed'], ['mc', 'Multiple choice'], ['written', 'Written']].map(([v, l]) => `<button class="opt ${R.style === v ? 'on' : ''}" data-qs="${v}">${l}</button>`).join('')}</div>`;
    quizUI(box, R.q, chips, () => { R.q = null; drawQuiz(); });
    $$('[data-qs]', box).forEach(b => b.onclick = () => { R.style = b.dataset.qs; const s = S.subjects.find(x => x.id === sid); if (s) { s.quizStyle = R.style; save(); } R.q = null; drawQuiz(); });
  }
  draw();
}
function quizUI(box, Q, top, again, onDone) {
  const n = Q.list.length;
  if (Q.i >= n) {
    box.innerHTML = top + `<div class="empty" style="padding:24px 10px">${ic('spark')}<b>${Q.score} out of ${n}</b>${Q.score === n ? 'Perfect score.' : Q.score >= n / 2 ? 'Solid. Have another go to lock it in.' : 'Worth another look at these notes.'}<div class="rv-btns" style="margin-top:16px"><button class="btn acc" id="qAgain">Try again</button></div></div>`;
    $('#qAgain').onclick = again; onDone?.(Q.score, n); return;
  }
  const q = Q.list[Q.i];
  let h = top + `<div class="rv-prog"><span class="num">Question ${Q.i + 1} of ${n}</span><span class="num">${Q.score} correct</span></div><div class="pbar acc"><i style="width:${Q.i / n * 100}%"></i></div>`;
  if (q.t === 'mc') h += `<div class="qcard"><small>Multiple choice${q.prompt ? ' · ' + esc(q.prompt) : ''}</small><p>${esc(q.q)}</p></div><div class="qopts">${q.opts.map((o, i) => `<button class="qopt" data-o="${i}">${esc(o)}</button>`).join('')}</div><div id="qRev"></div><div class="rv-btns" id="qNext"></div>`;
  else h += `<div class="qcard"><small>Written${q.prompt ? ' · ' + esc(q.prompt) : ''}</small><p><b>${esc(q.q)}</b></p></div><textarea class="inp" id="qAns" placeholder="Type your answer"></textarea><div id="qRev"></div><div class="rv-btns" id="qNext" style="margin-top:12px"><button class="btn acc" id="qCheck">Check answer</button></div>`;
  box.innerHTML = h;
  const next = () => { Q.i++; quizUI(box, Q, top, again, onDone); };
  if (q.t === 'mc') $$('.qopt', box).forEach(b => b.onclick = () => {
    if (box.dataset.done) return; box.dataset.done = 1; const ok = +b.dataset.o === q.ans; if (ok) Q.score++;
    $$('.qopt', box).forEach(x => { if (+x.dataset.o === q.ans) x.classList.add('right'); }); if (!ok) b.classList.add('wrong');
    if (q.a || q.why) $('#qRev').innerHTML = `<div class="reveal"><small>${ok ? 'Correct' : 'Answer'}</small>${esc(q.a || '')}${q.why ? `<div class="faint" style="margin-top:4px">${esc(q.why)}</div>` : ''}</div>`;
    $('#qNext').innerHTML = `<button class="btn acc" id="qGo">${Q.i + 1 < n ? 'Next question' : 'See score'}</button>`; $('#qGo').onclick = () => { delete box.dataset.done; next(); };
  });
  else $('#qCheck').onclick = () => { $('#qRev').innerHTML = `<div class="reveal"><small>Model answer</small>${esc(q.a || 'No model answer for this one.')}${q.why ? `<div class="faint" style="margin-top:4px">${esc(q.why)}</div>` : ''}</div><p class="faint" style="font-size:12.5px;margin:0 2px 4px">Compare with your answer and mark yourself honestly.</p>`; $('#qNext').innerHTML = `<button class="btn lrn" id="qNo">Not quite</button><button class="btn lnt" id="qYes">I got it</button>`; $('#qYes').onclick = () => { Q.score++; next(); }; $('#qNo').onclick = next; };
}
function openDeck(id) {
  const d = S.decks.find(x => x.id === id); if (!d) return;
  if (d.type === 'flashcards') return runCards((d.cards || []).map(c => ({ id: c.id, f: c.f, b: c.b })), d.title, d.sub, d);
  const box = studyBox(d.title, d.sub, `<p class="muted" style="margin-top:-6px">${d.source === 'claude' ? 'Written by Claude from your notes. ' : ''}${(d.questions || []).length} questions</p><div class="sh-foot" style="margin:0 0 12px"><span class="grow"></span><button class="btn danger" data-a="delDeck" data-id="${d.id}">${ic('trash')}Delete set</button></div>`);
  const start = () => quizUI(box, { list: shuffle((d.questions || []).map(q => ({ ...q, prompt: '' }))), i: 0, score: 0 }, '', start, (s, n) => { d.lastScore = `${s}/${n}`; d.updated = Date.now(); save(); });
  start();
}
