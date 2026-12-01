/* Two-way Notion sync.
   Lyceum's server keeps the Notion key and forwards calls (api('notion/call')); everything else runs here.
   A link joins a Notion page to a Lyceum AOS box (its Notion sub-pages are the box's pages) or to a subject
   (each Notion page inside becomes a box). Each synced page remembers the Notion block id of every top-level
   block (data-nb in its HTML), so a change on either side only rewrites the blocks that changed. */
const Notion = { busy: false, msg: '', progress: '', status: null, fp: '' };
const nSleep = ms => new Promise(r => setTimeout(r, ms));
const nid = id => String(id || '').replace(/-/g, '');
const nUrl = id => 'https://www.notion.so/' + nid(id);
function h53(str) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }
const nSet = () => { if (!S.settings.notion) S.settings.notion = { links: [], last: 0 }; if (!Array.isArray(S.settings.notion.links)) S.settings.notion.links = []; return S.settings.notion; };
const nLinks = () => S.settings.notion?.links || [];

/* ---------- calls (through Lyceum's server, about 3 a second as Notion asks) ---------- */
let nLast = 0;
async function nc(method, path, body) {
  for (let attempt = 0; ; attempt++) {
    const wait = nLast + 340 - Date.now(); if (wait > 0) await nSleep(wait); nLast = Date.now();
    try { return await api('notion/call', { method: 'POST', body: { method, path, body } }); }
    catch (e) { if ((e.status === 429 || e.status >= 500 || !e.status) && attempt < 4) { await nSleep(1200 * (attempt + 1)); continue; } throw e; }
  }
}
const plain = rt => (rt || []).map(t => t.plain_text ?? t.text?.content ?? '').join('');
const nTitle = pg => { const pr = Object.values(pg?.properties || {}).find(x => x.type === 'title'); return plain(pr?.title).trim() || 'Untitled'; };
const nIcon = pg => pg?.icon?.type === 'emoji' ? pg.icon.emoji : '';
const nGone = pg => !pg || pg.in_trash || pg.archived;
async function nSearchAll() {
  const out = []; let cur = null;
  do {
    const r = await nc('POST', 'search', { filter: { property: 'object', value: 'page' }, page_size: 100, ...(cur ? { start_cursor: cur } : {}) });
    out.push(...(r.results || []).filter(p => p.object === 'page' && !nGone(p)));
    cur = r.has_more ? r.next_cursor : null;
  } while (cur && out.length < 5000);
  return out;
}
async function nKids(id) {
  const out = []; let cur = null;
  do { const r = await nc('GET', `blocks/${id}/children?page_size=100${cur ? '&start_cursor=' + cur : ''}`); out.push(...(r.results || [])); cur = r.has_more ? r.next_cursor : null; } while (cur);
  return out;
}
async function nTree(id, depth = 0) {
  const ks = await nKids(id);
  for (const b of ks) if (b.has_children && depth < 3 && b.type !== 'child_page' && b.type !== 'child_database') b._kids = await nTree(b.id, depth + 1);
  return ks;
}

/* ---------- Notion blocks -> Lyceum HTML ---------- */
function rtHTML(rt) {
  return (rt || []).map(t => {
    let h = esc(t.type === 'equation' ? t.equation?.expression || '' : t.plain_text ?? t.text?.content ?? '').replace(/\n/g, '<br>');
    const a = t.annotations || {};
    if (a.code) h = `<code>${h}</code>`; if (a.bold) h = `<b>${h}</b>`; if (a.italic) h = `<i>${h}</i>`; if (a.underline) h = `<u>${h}</u>`; if (a.strikethrough) h = `<s>${h}</s>`;
    const c = a.color && a.color !== 'default' ? a.color : '', name = c.replace('_background', '');
    if (c && TEXTC.includes(name)) h = `<span class="${c.endsWith('_background') ? 'hl' : 'tc'}-${name}">${h}</span>`;
    const href = t.href || t.text?.link?.url; if (href && /^https?:/i.test(href)) h = `<a href="${esc(href)}">${h}</a>`;
    return h;
  }).join('');
}
const LIST_T = { bulleted_list_item: 'ul', numbered_list_item: 'ol', to_do: 'todo' };
const N_LABEL = { table: 'Table', toggle: 'Toggle list', column_list: 'Columns', child_page: 'Page', child_database: 'Database', embed: 'Embed', bookmark: 'Bookmark', video: 'Video', file: 'File', pdf: 'PDF', audio: 'Audio', equation: 'Equation', synced_block: 'Synced block', link_to_page: 'Link to page', table_of_contents: 'Table of contents', breadcrumb: 'Breadcrumb', link_preview: 'Link', image: 'Image' };
function blockText(b) {
  const d = b[b.type] || {};
  let t = b.type === 'child_page' ? d.title || '' : b.type === 'table_row' ? (d.cells || []).map(plain).join(' | ') : b.type === 'equation' ? d.expression || '' : plain(d.rich_text || d.caption);
  const kids = (b._kids || []).map(blockText).filter(Boolean).join('\n');
  return [t, kids].filter(Boolean).join('\n');
}
function lockedHTML(b, tag = 'div') {
  const text = blockText(b).slice(0, 1200), label = N_LABEL[b.type] || 'Notion block';
  return `<${tag} class="nblk" contenteditable="false" data-nb="${nid(b.id)}" data-lock="1"><small>${label} · edit this one in Notion</small>${text ? `<span class="nblk-t">${esc(text).replace(/\n/g, '<br>')}</span>` : ''}</${tag}>`;
}
function liHTML(b, top) {
  const d = b[b.type] || {}, kids = b._kids || [];
  if (kids.some(k => !LIST_T[k.type])) return top ? lockedHTML(b, 'li') : `<li>${rtHTML(d.rich_text)}</li>`;
  return `<li${top ? ` data-nb="${nid(b.id)}"` : ''}${b.type === 'to_do' && d.checked ? ' class="done"' : ''}>${rtHTML(d.rich_text) || '<br>'}${kids.length ? blocksHTML(kids, null, true) : ''}</li>`;
}
function imageHTML(b, files) {
  const d = b.image || {}, cap = plain(d.caption), id = nid(b.id);
  if (d.type === 'file' && files?.[id]) return `<figure class="att img" contenteditable="false" data-nb="${id}" data-lock="1" data-path="${esc(files[id])}" data-name="${esc(cap || 'Image')}"><img alt=""><figcaption>${esc(cap || 'From Notion')}</figcaption></figure>`;
  if (d.type === 'external' && /^https:/i.test(d.external?.url || '')) return `<figure class="nimg" contenteditable="false" data-nb="${id}" data-lock="1"><img alt="" src="${esc(d.external.url)}">${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>`;
  return lockedHTML(b);
}
function blockHTML(b, files) {
  const d = b[b.type] || {}, id = nid(b.id), kids = b._kids || [], rt = rtHTML(d.rich_text);
  switch (b.type) {
    case 'paragraph': return kids.length ? lockedHTML(b) : `<p data-nb="${id}">${rt || '<br>'}</p>`;
    case 'heading_1': case 'heading_2': case 'heading_3': { const n = b.type.slice(-1); return kids.length ? lockedHTML(b) : `<h${n} data-nb="${id}">${rt || '<br>'}</h${n}>`; }
    case 'quote': return kids.length ? lockedHTML(b) : `<blockquote data-nb="${id}">${rt || '<br>'}</blockquote>`;
    case 'callout': return kids.length ? lockedHTML(b) : `<div class="callout" data-nb="${id}">${rt || '<br>'}</div>`;
    case 'code': return `<pre data-nb="${id}">${esc(plain(d.rich_text))}</pre>`;
    case 'divider': return `<hr data-nb="${id}">`;
    case 'image': return imageHTML(b, files);
    default: return lockedHTML(b);
  }
}
function blocksHTML(list, files, nested) {
  let out = '', i = 0;
  while (i < list.length) {
    const b = list[i], lt = LIST_T[b.type];
    if (lt) {
      const items = []; while (i < list.length && LIST_T[list[i].type] === lt) items.push(list[i++]);
      const tag = lt === 'ol' ? 'ol' : 'ul';
      out += `<${tag}${lt === 'todo' ? ' class="todo"' : ''}>${items.map(x => liHTML(x, !nested)).join('')}</${tag}>`;
      continue;
    }
    if (!nested) out += blockHTML(b, files);
    i++;
  }
  return out || '<p><br></p>';
}

/* ---------- Lyceum HTML -> Notion blocks ---------- */
const ANN = ['bold', 'italic', 'strikethrough', 'underline', 'code'];
function inlineRT(el) {
  const runs = [];
  const push = (text, a) => { if (!text) return; const l = runs[runs.length - 1]; if (l && JSON.stringify(l.a) === JSON.stringify(a)) l.text += text; else runs.push({ text, a }); };
  const walk = (n, a) => {
    if (n.nodeType === 3) { push(n.textContent.replace(/​/g, ''), a); return; }
    if (n.nodeType !== 1) return;
    const t = n.tagName;
    if (t === 'UL' || t === 'OL' || n.classList.contains('att') || n.classList.contains('nblk')) return;
    if (t === 'BR') { push('\n', a); return; }
    const b = { ...a };
    if (t === 'B' || t === 'STRONG') b.bold = true;
    if (t === 'I' || t === 'EM') b.italic = true;
    if (t === 'U') b.underline = true;
    if (t === 'S' || t === 'STRIKE' || t === 'DEL') b.strikethrough = true;
    if (t === 'CODE') b.code = true;
    if (t === 'A' && /^https?:/i.test(n.getAttribute('href') || '')) b.link = n.getAttribute('href');
    for (const c of n.classList) { const m = c.match(/^(tc|hl)-(\w+)$/); if (m && TEXTC.includes(m[2])) b.color = m[1] === 'hl' ? m[2] + '_background' : m[2]; }
    n.childNodes.forEach(c => walk(c, b));
  };
  el.childNodes.forEach(c => walk(c, {}));
  const last = runs[runs.length - 1]; if (last) { last.text = last.text.replace(/\n$/, ''); if (!last.text) runs.pop(); }
  const out = [];
  for (const r of runs) for (let i = 0; i < r.text.length; i += 2000) {
    const ann = { bold: false, italic: false, strikethrough: false, underline: false, code: false, color: r.a.color || 'default' };
    for (const k of ANN) ann[k] = !!r.a[k];
    out.push({ type: 'text', text: { content: r.text.slice(i, i + 2000), link: r.a.link ? { url: r.a.link } : null }, annotations: ann });
  }
  return out.slice(0, 100);
}
function liBlocks(li, list, depth) {
  const type = list.tagName === 'OL' ? 'numbered_list_item' : list.classList.contains('todo') ? 'to_do' : 'bulleted_list_item';
  const body = { rich_text: inlineRT(li) }; if (type === 'to_do') body.checked = li.classList.contains('done');
  const kids = [];
  for (const c of li.children) if (c.tagName === 'UL' || c.tagName === 'OL') for (const k of c.children) if (k.tagName === 'LI') kids.push(...liBlocks(k, c, depth + 1));
  const blk = { type, [type]: body };
  if (depth >= 2) return [blk, ...kids]; // Notion takes two levels in one go; deeper points sit beside their parent
  if (kids.length) body.children = kids.slice(0, 100);
  return [blk];
}
function elBlock(el) {
  const t = el.tagName;
  if (/^H[1-3]$/.test(t)) return { type: 'heading_' + t[1], ['heading_' + t[1]]: { rich_text: inlineRT(el) } };
  if (t === 'BLOCKQUOTE') return { type: 'quote', quote: { rich_text: inlineRT(el) } };
  if (t === 'PRE') { const s = el.textContent; const rt = []; for (let i = 0; i < s.length && rt.length < 100; i += 2000) rt.push({ type: 'text', text: { content: s.slice(i, i + 2000) } }); return { type: 'code', code: { rich_text: rt, language: 'plain text' } }; }
  if (t === 'HR') return { type: 'divider', divider: {} };
  if (el.classList.contains('callout')) return { type: 'callout', callout: { rich_text: inlineRT(el), icon: { type: 'emoji', emoji: '💡' } } };
  if (t === 'FIGURE' || t === 'IMG') return null;
  return { type: 'paragraph', paragraph: { rich_text: inlineRT(el) } };
}
// The page as a list of top-level Notion blocks. Locked blocks (things Lyceum can't edit) only keep their id.
function htmlUnits(html, root) {
  root = root || Object.assign(document.createElement('div'), { innerHTML: html || '' });
  const units = [];
  const add = (el, block, lock) => units.push({ el, nb: el.dataset.nb || '', lock: !!lock, block, sig: lock ? 'L' + (el.dataset.nb || '') : h53(JSON.stringify(block)) });
  for (const el of root.children) {
    if (el.dataset.lock) { if (el.dataset.nb) add(el, null, true); continue; }
    if (el.classList.contains('att') || el.classList.contains('nblk') || el.classList.contains('nimg')) continue; // files added in Lyceum stay in Lyceum
    if (el.tagName === 'UL' || el.tagName === 'OL') {
      for (const li of el.children) { if (li.tagName !== 'LI') continue; if (li.dataset.lock) { if (li.dataset.nb) add(li, null, true); continue; } add(li, liBlocks(li, el, 0)[0]); }
      continue;
    }
    const b = elBlock(el); if (b) add(el, b);
  }
  return { root, units };
}
const pageSig = (title, icon, units) => h53(JSON.stringify([title || '', icon || '', units.map(u => u.sig)]));
const localSig = p => pageSig(p.title, p.icon, htmlUnits(p.html).units);
const typeOf = b => b?.type || '';
const hasKids = b => !!(b && b[b.type]?.children?.length);

/* ---------- one page ---------- */
async function nRemote(pid) {
  const [pg, tree] = [await nc('GET', `pages/${pid}`), await nTree(pid)];
  const html = blocksHTML(tree, null);
  const { units } = htmlUnits(html);
  return { pg, tree, title: nTitle(pg), icon: nIcon(pg), units, sig: pageSig(nTitle(pg), nIcon(pg), units) };
}
async function nApplyRemote(p, r) {
  const st = p.notion, files = st.files || (st.files = {});
  for (const b of r.tree) if (b.type === 'image' && b.image?.type === 'file' && !files[nid(b.id)]) {
    try { files[nid(b.id)] = (await api('notion/file', { method: 'POST', body: { url: b.image.file.url, page: p.id, name: plain(b.image.caption) || 'image' } })).path; } catch {}
  }
  const html = blocksHTML(r.tree, files);
  const { root, units } = htmlUnits(html);
  p.html = html; p.text = htmlToMd(root); p.title = r.title; p.icon = r.icon || ''; p.updated = Date.now();
  st.blocks = units.map(u => [u.nb, u.sig, typeOf(u.block), hasKids(u.block) ? 1 : 0]);
  st.sig = localSig(p); st.title = r.title; st.icon = nIcon(r.pg); st.edited = r.pg.last_edited_time;
}
function stripKids(block) { const b = JSON.parse(JSON.stringify(block)); delete b[b.type].children; return b; }
async function nAppend(parent, blocks, anchor) { // returns the new top-level block ids, in order
  const ids = [];
  for (let i = 0; i < blocks.length; i += 100) {
    const r = await nc('PATCH', `blocks/${parent}/children`, { children: blocks.slice(i, i + 100), position: anchor ? { type: 'after_block', after_block: { id: anchor } } : anchor === null ? { type: 'start' } : { type: 'end' } });
    const got = (r.results || []).map(b => nid(b.id)); ids.push(...got); if (got.length) anchor = got[got.length - 1];
  }
  return ids;
}
async function nPush(p) {
  const st = p.notion, pid = st.id;
  const { root, units } = htmlUnits(p.html);
  const old = new Map((st.blocks || []).map(([id, sig, type, kids], i) => [id, { sig, type, kids, i }]));
  const seen = new Set(); let lastI = -1;
  for (const u of units) {
    if (!u.nb || !old.has(u.nb) || seen.has(u.nb)) { if (u.lock) { u.skip = true; continue; } u.nb = ''; delete u.el.dataset.nb; continue; }
    seen.add(u.nb); const o = old.get(u.nb);
    if (o.i < lastI) { if (u.lock) { u.skip = true; continue; } u.reinsert = true; continue; } // moved: write it again in its new place
    lastI = o.i;
    if (!u.lock && u.sig !== o.sig) { if (o.type === typeOf(u.block) && !o.kids && !hasKids(u.block)) u.patch = true; else u.reinsert = true; }
  }
  const keep = new Set(units.filter(u => u.nb && !u.reinsert).map(u => u.nb));
  for (const [id] of old) if (!keep.has(id)) { try { await nc('DELETE', `blocks/${id}`); } catch (e) { if (e.status !== 404) throw e; } }
  let anchor = null, pend = [];
  const flush = async () => { if (!pend.length) return; const ids = await nAppend(pid, pend.map(u => u.block), anchor); pend.forEach((u, k) => { u.nb = ids[k] || ''; if (u.nb) u.el.dataset.nb = u.nb; }); anchor = ids[ids.length - 1] || anchor; pend = []; };
  for (const u of units) {
    if (u.skip) continue;
    if (u.nb && !u.reinsert) {
      await flush();
      if (u.patch) await nc('PATCH', `blocks/${u.nb}`, stripKids(u.block));
      anchor = u.nb; continue;
    }
    if (u.reinsert) { u.nb = ''; delete u.el.dataset.nb; }
    pend.push(u);
  }
  if (pend.length && anchor === null && !units.some(u => u.nb && !u.skip)) anchor = undefined; // empty page: just add to the end
  await flush();
  if ((p.title || '') !== (st.title || '') || (p.icon || '') !== (st.icon || '')) {
    const props = { properties: { title: { title: [{ type: 'text', text: { content: (p.title || 'Untitled').slice(0, 2000) } }] } } };
    try { await nc('PATCH', `pages/${pid}`, { ...props, icon: p.icon ? { type: 'emoji', emoji: p.icon } : null }); }
    catch { await nc('PATCH', `pages/${pid}`, props); }
    st.title = p.title || ''; st.icon = p.icon || '';
  }
  p.html = root.innerHTML;
  const after = htmlUnits(p.html).units;
  st.blocks = after.filter(u => u.nb).map(u => [u.nb, u.sig, typeOf(u.block), hasKids(u.block) ? 1 : 0]);
  st.sig = localSig(p);
  st.edited = (await nc('GET', `pages/${pid}`)).last_edited_time;
}
async function nCreate(p, parentNid) {
  const props = { parent: { type: 'page_id', page_id: parentNid }, properties: { title: { title: [{ type: 'text', text: { content: (p.title || 'Untitled').slice(0, 2000) } }] } } };
  let pg; try { pg = await nc('POST', 'pages', { ...props, ...(p.icon ? { icon: { type: 'emoji', emoji: p.icon } } : {}) }); } catch (e) { if (!p.icon) throw e; pg = await nc('POST', 'pages', props); }
  p.notion = { id: nid(pg.id), blocks: [], sig: '', title: p.title || '', icon: nIcon(pg) || '', edited: pg.last_edited_time };
  await nPush(p);
  return p.notion.id;
}
const editingPage = id => UI.view === 'notes' && UI.notesSel?.type === 'page' && UI.notesSel.id === id && isEditing();
async function nSyncPage(p, pg) {
  const st = p.notion; if (!st?.id || editingPage(p.id)) return false;
  const localCh = localSig(p) !== st.sig, remoteMaybe = !pg || pg.last_edited_time !== st.edited;
  if (!localCh && !remoteMaybe) return false;
  let r = null; if (remoteMaybe) { r = await nRemote(st.id); if (nGone(r.pg)) return false; }
  const remoteCh = r && r.sig !== st.sig;
  if (remoteCh && localCh) { // changed on both sides: Notion's version wins here, and Lyceum's is kept as a copy beside it
    S.pages.push({ ...JSON.parse(JSON.stringify(p)), id: 'p' + uid(), title: (p.title || 'Untitled') + ' (Lyceum copy)', notion: undefined, notionLocal: true, created: Date.now(), updated: Date.now() });
    await nApplyRemote(p, r); toast(`“${p.title}” changed in both places. Lyceum kept a copy of its version.`);
  } else if (remoteCh) await nApplyRemote(p, r);
  else if (localCh) await nPush(p);
  else if (r) st.edited = r.pg.last_edited_time;
  return true;
}

/* ---------- links ---------- */
const normName = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const aosNum = s => (normName(s).match(/\baos ?(\d)\b/) || [])[1];
function matchBox(sid, title, taken) {
  const bs = boxesOf(sid).filter(b => !taken.has(b.id)), n = normName(title), a = aosNum(title);
  return bs.find(b => normName(b.title) === n) || (a && bs.find(b => aosNum(b.title) === a)) || null;
}
const kidsOfN = (all, id) => all.filter(pg => pg.parent?.type === 'page_id' && nid(pg.parent.page_id) === id);
async function nConfirmGone(id, parent) { try { const pg = await nc('GET', `pages/${id}`); return nGone(pg) || (pg.parent?.page_id && nid(pg.parent.page_id) !== parent); } catch (e) { return e.status === 404 || e.code === 'object_not_found'; } }
async function nSyncBox(L, all, byId) {
  const box = pageById(L.to);
  if (!box?.box) { nSet().links = nLinks().filter(x => x !== L); return; } // the box was deleted in Lyceum: stop syncing, leave Notion alone
  const me = byId.get(L.nid);
  if (me) { // box name, both ways: whichever side was renamed since the last sync wins
    const t = nTitle(me); let nt = t; if (L.bt === undefined) { L.bt = box.title; L.nt = t; }
    if (t !== L.nt && box.title === L.bt) { box.title = t; box.updated = Date.now(); }
    else if (box.title !== L.bt && t === L.nt) { await nc('PATCH', `pages/${L.nid}`, { properties: { title: { title: [{ type: 'text', text: { content: box.title || 'Untitled' } }] } } }); nt = box.title; }
    L.bt = box.title; L.nt = nt;
  }
  L.known = L.known || [];
  const kids = kidsOfN(all, L.nid), kidIds = new Set(kids.map(pg => nid(pg.id)));
  const local = S.pages.filter(p => p.parent === box.id && !p.box);
  const byN = new Map(local.filter(p => p.notion?.id).map(p => [p.notion.id, p]));
  for (const pg of kids) {
    const id = nid(pg.id); if (byN.has(id)) continue;
    if (L.known.includes(id)) { await nc('PATCH', `pages/${id}`, { in_trash: true }); L.known = L.known.filter(x => x !== id); continue; } // deleted in Lyceum
    Notion.progress = `Bringing in “${nTitle(pg)}”`; nTick();
    const p = { id: 'p' + uid(), sub: box.sub, parent: box.id, title: nTitle(pg), icon: nIcon(pg), html: '', text: '', created: Date.now(), updated: Date.now(), notion: { id, blocks: [], sig: '' } };
    await nApplyRemote(p, await nRemote(id)); S.pages.push(p); L.known.push(id); save();
  }
  for (const p of local) {
    if (p.notion?.id) {
      if (!kidIds.has(p.notion.id) && await nConfirmGone(p.notion.id, L.nid)) { // deleted or moved in Notion
        L.known = L.known.filter(x => x !== p.notion.id);
        if (localSig(p) === p.notion.sig) { S.pages = S.pages.filter(x => x.id !== p.id); removeAttachments?.([p.id]); }
        else { delete p.notion; p.notionLocal = true; }
        continue;
      }
      Notion.progress = `Syncing “${p.title || 'Untitled'}”`; nTick();
      if (await nSyncPage(p, byId.get(p.notion.id))) save();
    } else if (!p.notionLocal && !editingPage(p.id)) {
      Notion.progress = `Adding “${p.title || 'Untitled'}” to Notion`; nTick();
      L.known.push(await nCreate(p, L.nid)); save();
    }
  }
}
async function nSyncSubject(L, all, byId) {
  const s = S.subjects.find(x => x.id === L.to);
  if (!s) { nSet().links = nLinks().filter(x => x !== L && x.from !== L.nid); return; }
  const boxLinks = nLinks().filter(x => x.kind === 'box'), linkedN = new Set(boxLinks.map(x => x.nid)), linkedB = new Set(boxLinks.map(x => x.to));
  for (const pg of kidsOfN(all, L.nid)) {
    const id = nid(pg.id); if (linkedN.has(id)) continue;
    let box = matchBox(s.id, nTitle(pg), linkedB);
    if (!box) box = newBox(s.id, nTitle(pg));
    else if (!L.copy) S.pages.forEach(p => { if (p.parent === box.id && !p.notion) p.notionLocal = true; });
    nLinks().push({ nid: id, title: nTitle(pg), kind: 'box', to: box.id, known: [], from: L.nid, copy: L.copy }); linkedB.add(box.id); save();
  }
  for (const b of boxesOf(s.id)) if (!linkedB.has(b.id) && !b.notionLocal) { // a box made in Lyceum: make its page in Notion
    const p = { title: b.title || 'Untitled', icon: '', html: '' };
    const pg = await nc('POST', 'pages', { parent: { type: 'page_id', page_id: L.nid }, properties: { title: { title: [{ type: 'text', text: { content: p.title } }] } } });
    nLinks().push({ nid: nid(pg.id), title: b.title, kind: 'box', to: b.id, known: [], from: L.nid, copy: true }); save();
  }
}
function nFingerprint() {
  const boxes = new Set(nLinks().filter(l => l.kind === 'box').map(l => l.to)), subs = new Set(nLinks().filter(l => l.kind === 'sub').map(l => l.to));
  return h53(S.pages.filter(p => boxes.has(p.parent) || boxes.has(p.id) || (p.box && subs.has(p.sub))).map(p => p.id + ':' + p.updated).join('|'));
}
async function notionSync(loud) {
  if (Notion.busy || !nLinks().length || !navigator.onLine || !USER) return;
  Notion.busy = true; Notion.msg = ''; Notion.progress = 'Checking Notion'; nTick();
  let changed = false;
  try {
    const all = await nSearchAll(), byId = new Map(all.map(pg => [nid(pg.id), pg]));
    const before = JSON.stringify(S.pages.map(p => [p.id, p.updated]));
    for (const L of nLinks().filter(l => l.kind === 'sub')) await nSyncSubject(L, all, byId);
    for (const L of nLinks().filter(l => l.kind === 'box')) await nSyncBox(L, all, byId);
    changed = before !== JSON.stringify(S.pages.map(p => [p.id, p.updated]));
    nSet().last = Date.now(); save();
    if (loud) toast('Notion is up to date');
  } catch (e) {
    Notion.msg = e.code === 'notion_off' ? 'Notion isn’t connected.' : e.code === 'unauthorized' || e.code === 'restricted_resource' ? 'Notion stopped letting Lyceum in. Connect it again.' : e.message || 'Couldn’t reach Notion.';
    if (loud) toast(Notion.msg);
  } finally {
    Notion.busy = false; Notion.progress = ''; Notion.fp = nFingerprint(); nTick();
    if (changed && !isEditing() && UI.view === 'notes') render();
  }
}
const notionSoon = debounce(() => { if (nLinks().length && !Notion.busy && nFingerprint() !== Notion.fp) notionSync(false); }, 15000);
function nTick() { const el = $('#nStatus'); if (el) el.innerHTML = nStatusText(); }
function nStatusText() {
  if (Notion.progress) return `<span class="spin-dot"></span>${esc(Notion.progress)}…`;
  if (Notion.msg) return `<span style="color:var(--danger,#d33)">${esc(Notion.msg)}</span>`;
  const l = S.settings.notion?.last; return l ? `Synced ${ago(l)}` : nLinks().length ? 'Not synced yet' : 'Link a page to start';
}
// every 3 minutes while Lyceum is open, and soon after you edit a synced page
setInterval(() => { if (document.visibilityState === 'visible' && Sync.ready) notionSync(false); }, 180e3);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Sync.ready && Date.now() - (S.settings.notion?.last || 0) > 60e3) setTimeout(() => notionSync(false), 1500); });
setTimeout(function first() { if (Sync.ready) notionSync(false); else setTimeout(first, 3000); }, 4000);

/* ---------- Settings ---------- */
function notionSection() {
  const st = Notion.status, links = nLinks();
  if (!st) { setTimeout(nRefreshStatus, 0); return `<section id="notion"><h2>Notion</h2><div class="list"><div class="li"><div class="lt">Checking…</div></div></div></section>`; }
  if (!st.connected) return `<section id="notion"><h2>Notion</h2><div class="list"><div class="pad">
   <p class="muted sec-note" style="margin:0 0 10px">Sync your Notion pages both ways. They show up in Lyceum’s style, and edits in either place reach the other.${st.broken ? ' <b>Notion stopped accepting the old key, so connect it again.</b>' : ''}</p>
   <ol class="nsteps"><li>Open <a href="https://www.notion.so/profile/integrations" target="_blank" rel="noopener">notion.so/profile/integrations</a> and press <b>New integration</b>. Call it Lyceum, pick your workspace, keep it <b>Internal</b>, and save.</li>
   <li>On its <b>Access</b> tab, pick your school pages (for example your Business page). Pages inside them come too.</li>
   <li>On its <b>Configuration</b> tab, copy the <b>Internal Integration Secret</b> and paste it here.</li></ol>
   <div class="nkey"><input id="nKey" class="inp" type="password" autocomplete="off" placeholder="ntn_…" aria-label="Notion key"><button class="btn acc" data-a="nConnect">Connect</button></div>
   <p class="faint" style="font-size:12.5px;margin:8px 2px 0">The key is kept on Lyceum’s server, not in this browser.</p></div></div></section>`;
  const where = l => { if (l.kind === 'sub') return `${esc(S.subjects.find(s => s.id === l.to)?.name || 'Subject')} <span class="faint">(whole subject)</span>`; const b = pageById(l.to); return b ? `${esc(sub(b.sub).name)} › ${esc(b.title || 'Untitled box')}` : 'Removed box'; };
  return `<section id="notion"><h2>Notion</h2><div class="list">
   <div class="li"><span class="avatar">N</span><div class="lt">Connected to ${esc(st.name)}<small id="nStatus">${nStatusText()}</small></div><button class="btn" data-a="nSyncNow" ${links.length ? '' : 'disabled'}>Sync now</button></div>
   ${links.filter(l => !l.from).map(l => `<div class="li"><div class="lt"><a href="${nUrl(l.nid)}" target="_blank" rel="noopener">${esc(l.ntitle || l.title || 'Notion page')}</a><small>Syncs with ${where(l)}${l.kind === 'sub' ? ` · ${nLinks().filter(x => x.from === l.nid).length} boxes` : ''}</small></div><button class="btn ghost" data-a="nUnlink" data-n="${l.nid}">Stop</button></div>`).join('')}
   <button class="li" style="width:100%;color:var(--accent-ink);font-weight:600" data-a="nLinkSheet">${ic('plus', 'sm')}Link a Notion page</button>
   <div class="li"><div class="lt">Disconnect Notion<small>Your notes stay in both places. They just stop syncing.</small></div><button class="btn danger" data-a="nDisconnect">Disconnect</button></div>
  </div></section>`;
}
async function nRefreshStatus() {
  try { Notion.status = await api('notion/status'); } catch { Notion.status = { connected: false, error: true }; }
  if (UI.view === 'prefs' && !isEditing()) { const sec = $('#notion'); if (sec) sec.outerHTML = notionSection(); }
}
let nPagesCache = null;
async function nLinkSheet() {
  openSheet(`<div class="sh-h"><h2>Link a Notion page</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div><div id="nPick"><p class="muted">Getting your Notion pages…</p></div>`, true);
  try { nPagesCache = await nSearchAll(); } catch (e) { const el = $('#nPick'); if (el) el.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  const linked = new Set(nLinks().map(l => l.nid));
  const byId = new Map(nPagesCache.map(pg => [nid(pg.id), pg]));
  const path = pg => { const out = []; let c = pg, g = 0; while (c && c.parent?.type === 'page_id' && g++ < 4) { c = byId.get(nid(c.parent.page_id)); if (c) out.unshift(nTitle(c)); } return out.join(' › '); };
  const rows = nPagesCache.filter(pg => !linked.has(nid(pg.id))).map(pg => ({ id: nid(pg.id), t: nTitle(pg), icon: nIcon(pg), path: path(pg), kids: kidsOfN(nPagesCache, nid(pg.id)).length }))
    .sort((a, b) => (b.kids > 0) - (a.kids > 0) || a.path.localeCompare(b.path) || a.t.localeCompare(b.t));
  const el = $('#nPick'); if (!el) return;
  if (!rows.length) { el.innerHTML = `<p class="muted">Lyceum can’t see any Notion pages yet. In your Notion integration, open the <b>Access</b> tab and pick your school pages, then try again.</p>`; return; }
  el.innerHTML = `<p class="muted" style="margin-top:0">Pick the Notion page that holds a subject (its pages become AOS boxes) or one AOS (its pages become pages in that box).</p>
   <input class="inp" id="nFind" placeholder="Search your Notion pages" style="width:100%;margin-bottom:8px">
   <div class="list npick">${rows.map(r => `<button class="li" data-a="nPickPage" data-n="${r.id}" data-q="${esc((r.path + ' ' + r.t).toLowerCase())}"><span class="nemo">${esc(r.icon || '📄')}</span><div class="lt">${esc(r.t)}<small>${r.path ? esc(r.path) + ' · ' : ''}${r.kids} page${r.kids === 1 ? '' : 's'} inside</small></div>${ic('chevR', 'sm')}</button>`).join('')}</div>`;
  $('#nFind').addEventListener('input', e => { const q = e.target.value.toLowerCase().trim(); $$('.npick [data-q]').forEach(b => { b.hidden = q && !b.dataset.q.includes(q); }); });
}
function nPickPage(el) {
  const id = el.dataset.n, pg = nPagesCache.find(x => nid(x.id) === id); if (!pg) return;
  const t = nTitle(pg), n = normName(t), a = aosNum(t);
  const subGuess = S.subjects.find(s => normName(s.name) === n || n.includes(normName(s.name)) || normName(s.name).includes(n));
  let boxGuess = null; if (!subGuess) for (const s of sortedSubjects()) { boxGuess = boxesOf(s.id).find(b => normName(b.title) === n || (a && aosNum(b.title) === a && n.includes(normName(s.name).split(' ')[0]))); if (boxGuess) break; }
  const linkedB = new Set(nLinks().map(l => l.to));
  const opts = sortedSubjects().map(s => `<optgroup label="${esc(s.name)}"><option value="sub:${s.id}" ${subGuess?.id === s.id ? 'selected' : ''}>All of ${esc(s.name)} (each Notion page inside becomes a box)</option>${boxesOf(s.id).filter(b => !linkedB.has(b.id)).map(b => `<option value="box:${b.id}" ${boxGuess?.id === b.id ? 'selected' : ''}>${esc(s.name)} › ${esc(b.title || 'Untitled box')}</option>`).join('')}<option value="new:${s.id}">${esc(s.name)} › New box called “${esc(t)}”</option></optgroup>`).join('');
  $('#nPick').innerHTML = `<div class="li" style="margin-bottom:12px"><span class="nemo">${esc(nIcon(pg) || '📄')}</span><div class="lt"><b>${esc(t)}</b><small>${kidsOfN(nPagesCache, id).length} pages inside</small></div></div>
   <label class="lab" for="nTo">Sync it with</label><select class="inp sel" id="nTo" style="width:100%;max-width:none">${opts}</select>
   <label class="ncheck"><input type="checkbox" id="nCopy"> Also copy the notes already in Lyceum there into Notion</label>
   <p class="faint" style="font-size:12.5px;margin:6px 2px 0">Notion pages come in as new pages beside what’s already there. Nothing gets merged or overwritten.</p>
   <div class="sh-foot"><span class="grow"></span><button class="btn" data-a="nLinkSheet">Back</button><button class="btn acc" data-a="nLinkGo" data-n="${id}">Link and sync</button></div>`;
}
function nLinkGo(el) {
  const id = el.dataset.n, pg = nPagesCache.find(x => nid(x.id) === id); const [kind, to] = ($('#nTo').value || '').split(':'); const copy = $('#nCopy').checked;
  if (!pg || !to) return;
  const set = nSet(), t = nTitle(pg);
  if (kind === 'sub') {
    const s = S.subjects.find(x => x.id === to);
    const taken = new Set(set.links.map(l => l.to)), kids = kidsOfN(nPagesCache, id);
    if (!copy) { // boxes and pages already in Lyceum stay there only
      const matched = new Set(); for (const k of kids) { const b = matchBox(s.id, nTitle(k), new Set([...taken, ...matched])); if (b) matched.add(b.id); }
      boxesOf(s.id).forEach(b => { if (!matched.has(b.id) && !taken.has(b.id)) b.notionLocal = true; });
      S.pages.forEach(p => { if (p.sub === s.id && !p.box && !p.notion) p.notionLocal = true; });
    }
    set.links.push({ nid: id, ntitle: t, title: t, kind: 'sub', to, copy });
  } else {
    let box = kind === 'box' ? pageById(to) : newBox(to, t);
    if (!copy) S.pages.forEach(p => { if (p.parent === box.id && !p.notion) p.notionLocal = true; });
    set.links.push({ nid: id, ntitle: t, title: box.title, kind: 'box', to: box.id, known: [], copy });
  }
  save(); closeSheet(); render(); toast('Linked. Bringing your Notion pages in…');
  setTimeout(() => notionSync(true), 300);
}
Object.assign(A, {
  nConnect: async () => {
    const k = ($('#nKey')?.value || '').trim(); if (!k) { $('#nKey')?.focus(); return; }
    try { Notion.status = await api('notion/token', { method: 'POST', body: { token: k } }); toast('Notion connected'); render(); setTimeout(() => { if (!nLinks().length) nLinkSheet(); }, 400); }
    catch (e) { toast(e.message); }
  },
  nDisconnect: () => openSheet(`<div class="sh-h"><h2>Disconnect Notion?</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div><p class="muted">Your notes stay in Lyceum and in Notion, but they stop syncing. You can connect again any time.</p><div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Keep syncing</button><button class="btn danger" data-a="nDisconnectGo">Disconnect</button></div>`),
  nDisconnectGo: async () => { try { await api('notion/token', { method: 'DELETE' }); } catch {} Notion.status = { connected: false }; nSet().links = []; save(); closeSheet(); render(); },
  nSyncNow: () => notionSync(true),
  nLinkSheet: () => nLinkSheet(),
  nPickPage: el => nPickPage(el),
  nLinkGo: el => nLinkGo(el),
  nUnlink: el => { const n = el.dataset.n; const gone = nLinks().filter(l => l.nid === n || l.from === n); const boxes = new Set(gone.filter(l => l.kind === 'box').map(l => l.to)); S.pages.forEach(p => { if (boxes.has(p.parent) && p.notion) { delete p.notion; } }); nSet().links = nLinks().filter(l => !gone.includes(l)); save(); render(); toast('Stopped syncing that page. Your notes stay in both places.'); },
});
