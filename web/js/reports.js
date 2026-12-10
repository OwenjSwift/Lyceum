/* Lyceum Reports: the PDFs from Compass's "Download All Semester Reports", read once and drawn as charts.
   Learning Behaviour reports (each term) give attendance and six behaviour ratings per class.
   Semester reports add exam results, learning tasks (with curriculum levels) and the Victorian Curriculum page.
   Reading uses pdf.js, loaded only when needed; each report is read once and the numbers are saved with it. */
const RP_SHORT = ['Agency', 'Completes work', 'Productive', 'Seeks help', 'Teamwork', 'Respect'];
const RP_RATE = { 10: 'Excellent', 8: 'Very Good', 6: 'Good', 4: 'Inconsistent', 2: 'Needs Attention' };
const RP_ABBR = { 10: 'E', 8: 'VG', 6: 'G', 4: 'I', 2: 'NA' };
const rpRate = v => RP_RATE[Math.round(v / 2) * 2] || '—';
const rpName = s => String(s || '').replace(/^\s*\d{1,2}\s+/, '').replace(/\s*\bYr\s*\d+\b/i, '').replace(/\s+\d\s*,\s*\d\b/, '').replace(/\s+/g, ' ').trim() || 'Class';
const rpColour = name => { const sid = typeof matchSubject === 'function' ? matchSubject({ title: name, desc: '' }) : ''; return sid ? pc(sid) : PASTELS[RS_COLS[parseInt(hsh(rpName(name)).slice(1), 36) % RS_COLS.length]]; };
const rpOrder = d => (d.year || 0) * 10 + (d.term || 0);
const rpShortLabel = d => `${d.kind === 'sem' ? 'S' + (d.term === 2 ? 1 : 2) : 'T' + d.term} ’${String(d.year).slice(2)}`;
const rpAvg = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const rpLatest = s => { const ks = Object.keys(s.beh || {}).map(Number).sort((a, b) => a - b); return ks.length ? { term: ks[ks.length - 1], vals: s.beh[ks[ks.length - 1]], prev: ks.length > 1 ? s.beh[ks[ks.length - 2]] : null } : null; };
const rpYearLevel = d => { const n = {}; for (const s of d.subjects) { const m = s.name.match(/^\s*(\d{1,2})\s/); if (m) n[m[1]] = (n[m[1]] || 0) + 1; } return +(Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || 0); };

function rpList() {
  const c = cx(), D = c.reportData || {};
  return c.reports.map(r => ({ r, d: D[r.id] })).filter(x => x.d && !x.d.err && x.d.subjects?.length).sort((a, b) => rpOrder(a.d) - rpOrder(b.d));
}

/* ---------- reading the PDFs ---------- */
let rpBusy = false, rpProg = null;
function rpLoadPdfjs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  return new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; ok(window.pdfjsLib); };
    s.onerror = () => no(new Error('Couldn’t load the report reader.')); document.head.appendChild(s);
  });
}
async function rpEnsure() {
  const c = cx(); c.reportData ||= {};
  const todo = c.reports.filter(r => !c.reportData[r.id] || c.reportData[r.id].v !== RP_VER);
  if (!todo.length || rpBusy || !navigator.onLine) return;
  rpBusy = true; rpProg = { n: 0, of: todo.length }; rpDrawProg();
  try {
    const lib = await rpLoadPdfjs();
    for (const r of todo) {
      try {
        const res = await fetch(fileUrl(r.path), { credentials: 'same-origin' });
        if (!res.ok) throw new Error('fetch');
        c.reportData[r.id] = await rpParse(lib, new Uint8Array(await res.arrayBuffer()));
      } catch { c.reportData[r.id] = { v: RP_VER, err: true }; }
      rpProg.n++; rpDrawProg();
    }
    save();
  } catch (e) { toast(e.message || 'Couldn’t read the reports.'); }
  rpBusy = false; rpProg = null;
  if (UI.view === 'results') render();
}
function rpDrawProg() { const el = $('#rpProg'); if (el && rpProg) { el.hidden = false; el.querySelector('b').textContent = `Reading your reports… ${rpProg.n} of ${rpProg.of}`; el.querySelector('i').style.width = `${Math.round(rpProg.n / rpProg.of * 100)}%`; } }

/* ---------- charts across every report ---------- */
function rpTrend(points, { lo, hi, ticks, fmt, label }) {
  if (points.length < 2) return `<p class="muted csm">Needs two or more reports.</p>`;
  const W = 520, H = 170, L = 40, R = 12, T = 12, B = 26;
  const x = i => L + i * (W - L - R) / (points.length - 1), y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const pts = points.map((p, i) => [x(i), y(p.v)]);
  const area = `M${pts[0][0]},${H - B} ` + pts.map(p => `L${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + ` L${pts[pts.length - 1][0]},${H - B} Z`;
  const every = Math.ceil(points.length / 7);
  return `<svg class="rtrend" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
    ${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t.v)}" y2="${y(t.v)}" class="grid"/><text x="${L - 8}" y="${y(t.v) + 4}" class="ax" text-anchor="end">${t.l}</text>`).join('')}
    <path d="${area}" class="rt-area"/><polyline points="${pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')}" class="rt-line"/>
    ${points.map((p, i) => `<circle cx="${pts[i][0].toFixed(1)}" cy="${pts[i][1].toFixed(1)}" r="${p.sel ? 6 : 4}" class="${p.sel ? 'sel' : ''}" data-tip="${esc(`${p.l}: ${fmt(p.v)}`)}" data-a="rpPick" data-id="${p.id}"/>`).join('')}
    ${points.map((p, i) => i % every === 0 || i === points.length - 1 ? `<text x="${pts[i][0].toFixed(1)}" y="${H - 8}" class="ax" text-anchor="middle">${esc(p.short)}</text>` : '').join('')}
  </svg>`;
}
function rpGrowth(list, selId) {
  const sems = list.filter(x => x.d.vc?.length);
  if (sems.length < 1) return '<p class="muted csm">Shows up once you add a semester report.</p>';
  const areas = new Map();
  sems.forEach(({ r, d }, i) => { const by = {}; d.vc.forEach(v => (by[v.area] ||= []).push(v.lvl)); for (const [a, ls] of Object.entries(by)) { if (!areas.has(a)) areas.set(a, []); areas.get(a).push({ i, v: rpAvg(ls), l: `${r.title || d.label}` }); } });
  const main = [...areas.entries()].filter(([, p]) => p.length >= Math.min(2, sems.length)).sort((a, b) => b[1].length - a[1].length).slice(0, 6);
  const vals = main.flatMap(([, p]) => p.map(q => q.v)); if (!vals.length) return '';
  const lo = Math.floor(Math.min(...vals)) - 0.5, hi = Math.ceil(Math.max(...vals)) + 0.5;
  const W = 960, H = 240, L = 34, R = 16, T = 12, B = 26, n = Math.max(sems.length - 1, 1);
  const x = i => sems.length === 1 ? (L + W - R) / 2 : L + i * (W - L - R) / n, y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const ticks = []; for (let v = Math.ceil(lo); v <= hi; v++) ticks.push(v);
  const col = a => PASTELS[RS_COLS[parseInt(hsh(a).slice(1), 36) % RS_COLS.length]];
  return `<div class="rheat-wrap"><svg class="rtrend" style="min-width:620px" viewBox="0 0 ${W} ${H}" role="img" aria-label="Victorian Curriculum level by area">
    ${ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 8}" y="${y(v) + 4}" class="ax" text-anchor="end">${v}</text>`).join('')}
    ${main.map(([a, p]) => `<polyline points="${p.map(q => `${x(q.i).toFixed(1)},${y(q.v).toFixed(1)}`).join(' ')}" class="subline" style="stroke:${rsInk(col(a))}"/>${p.map(q => `<circle cx="${x(q.i).toFixed(1)}" cy="${y(q.v).toFixed(1)}" r="4.5" style="fill:${col(a)};stroke:${rsInk(col(a))}" data-tip="${esc(`${a}: Level ${rsLv(q.v)} · ${q.l}`)}"/>`).join('')}`).join('')}
    ${sems.map(({ d }, i) => `<text x="${x(i).toFixed(1)}" y="${H - 8}" class="ax" text-anchor="middle">${esc(rpShortLabel(d))}</text>`).join('')}
  </svg></div>
  <div class="rlegend">${main.map(([a]) => `<span><i class="lg-sub" style="background:${col(a)};border-color:${rsInk(col(a))}"></i>${esc(a.replace(/^The /, ''))}</span>`).join('')}</div>`;
}

/* ---------- one report ---------- */
function rpHeat(d) {
  const rows = d.subjects.map(s => ({ s, L: rpLatest(s) })).filter(x => x.L);
  if (!rows.length) return '';
  const cell = (v, p) => { const up = p != null && v != null ? v - p : 0; return `<td class="rh-c r${v ?? 0}" data-tip="${esc(`${v != null ? rpRate(v) : 'No rating'}${up ? (up > 0 ? ' · up from ' : ' · down from ') + rpRate(p) : ''}`)}"><span>${v != null ? RP_ABBR[v] || v : '—'}</span>${up > 0 ? '<i class="rh-up"></i>' : up < 0 ? '<i class="rh-dn"></i>' : ''}</td>`; };
  return `<div class="rheat-wrap"><table class="rheat"><thead><tr><th></th>${RP_SHORT.map((h, i) => `<th title="${esc(RP_BEH[i])}">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(({ s, L }) => `<tr><th><span class="dot" style="--p:${rpColour(s.name)}"></span>${esc(rpName(s.name))}</th>${L.vals.map((v, i) => cell(v, L.prev?.[i])).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="rlegend rh-key">${[10, 8, 6, 4, 2].map(v => `<span><i class="rh-sw r${v}"></i>${RP_RATE[v]}</span>`).join('')}<span><i class="rh-up"></i>Up on last term</span></div>`;
}
function rpBarsAtt(d) {
  const rows = d.subjects.filter(s => s.att != null).sort((a, b) => b.att - a.att);
  if (!rows.length) return '<p class="muted csm">No attendance in this report.</p>';
  const lo = Math.max(0, Math.floor(Math.min(...rows.map(s => s.att)) / 10) * 10 - 10);
  return `<div class="rbars">${rows.map(s => `<div class="rbar" data-tip="${esc(`${rpName(s.name)}: ${s.att}% of classes`)}"><span class="rbar-n">${esc(rpName(s.name))}</span><span class="rbar-t"><i style="width:${Math.max(2, (s.att - lo) / (100 - lo) * 100)}%;background:${rpColour(s.name)}"></i></span><b class="num">${s.att}%</b></div>`).join('')}</div><p class="faint csm rp-note">Bars start at ${lo}%.</p>`;
}
function rpExams(d) {
  const rows = d.subjects.filter(s => s.exam).sort((a, b) => b.exam.pct - a.exam.pct);
  if (!rows.length) return '';
  return `<div class="rlolli">${rows.map(s => `<div class="rl-r" data-tip="${esc(`${rpName(s.name)}: ${s.exam.pct}% · ${s.exam.n}`)}"><span class="rbar-n">${esc(rpName(s.name))}</span><span class="rl-t"><i class="rl-stem" style="width:${s.exam.pct}%"></i><i class="rl-dot" style="left:${s.exam.pct}%;--c:${rpColour(s.name)};--ci:${rsInk(rpColour(s.name))}"></i></span><b class="num">${s.exam.pct}%</b></div>`).join('')}
    <div class="rl-r rl-ax"><span></span><span class="rl-t">${[0, 25, 50, 75, 100].map(v => `<small style="left:${v}%">${v}</small>`).join('')}</span><b></b></div></div>`;
}
const rpPerfCls = p => /well above/i.test(p) ? 'wa' : /above|high|excellent/i.test(p) ? 'ab' : /below|low|not|^N/i.test(p) ? 'be' : 'at';
function rpTasks(d) {
  const subs = d.subjects.filter(s => s.tasks.length);
  if (!subs.length) return '';
  const lv = subs.flatMap(s => s.tasks.map(t => t.lvl)).filter(v => v != null);
  const yl = rpYearLevel(d), exp = yl ? yl - (d.term === 2 ? 0.5 : 0) : null;
  const lo = lv.length ? Math.floor(Math.min(...lv, exp || 99) - 0.5) : 0, hi = lv.length ? Math.ceil(Math.max(...lv, exp || 0) + 0.5) : 1, X = v => (v - lo) / (hi - lo) * 100;
  return `<div class="rtasks">${subs.map(s => {
    const withLv = s.tasks.filter(t => t.lvl != null), other = s.tasks.filter(t => t.lvl == null);
    return `<div class="rt-s"><div class="rt-h"><span class="dot" style="--p:${rpColour(s.name)}"></span><b>${esc(rpName(s.name))}</b><small>${s.tasks.length} task${s.tasks.length === 1 ? '' : 's'}</small></div>
      ${withLv.length ? `<div class="rlv-r rt-lv"><span class="rlv-t" style="--std:${exp ? X(exp) : -10}%">${exp ? '<i class="rlv-std"></i>' : ''}${withLv.map(t => `<i class="rlv-d last pf-${rpPerfCls(t.perf)}" style="left:${X(t.lvl)}%;--c:${rpColour(s.name)};--ci:${rsInk(rpColour(s.name))}" data-tip="${esc(`${t.n} · Level ${rsLv(t.lvl)}${t.perf ? ' · ' + t.perf : ''}`)}"></i>`).join('')}</span></div>` : ''}
      <div class="rt-chips">${s.tasks.map(t => `<span class="rt-chip pf-${rpPerfCls(t.perf)}" title="${esc(t.perf || '')}"><span>${esc(t.n.replace(/^Semester \d\s*/i, '').replace(/^(Unit \d )?/, '$1'))}</span><b>${t.lvl != null ? rsLv(t.lvl) : t.pct != null ? t.pct + '%' : esc(t.perf || '')}</b></span>`).join('')}</div></div>`;
  }).join('')}
  ${lv.length ? `<div class="rlv-r rlv-ax rt-ax"><span class="rlv-t">${(() => { const o = []; for (let v = lo; v <= hi; v++) o.push(`<small style="left:${X(v)}%">${v}</small>`); return o.join(''); })()}</span></div>` : ''}
  </div><div class="rlegend"><span><i class="rt-k ab"></i>Above the expected level</span><span><i class="rt-k at"></i>At the expected level</span><span><i class="rt-k be"></i>Below</span>${exp ? `<span><i class="lg-std"></i>Level ${exp}, expected for Year ${yl} now</span>` : ''}</div>`;
}
function rpCurric(d) {
  if (!d.vc?.length) return '';
  const yl = rpYearLevel(d), exp = yl ? yl - (d.term === 2 ? 0.5 : 0) : null;
  const vals = d.vc.map(v => v.lvl).concat(exp ? [exp] : []), lo = Math.floor(Math.min(...vals) - 0.5), hi = Math.ceil(Math.max(...vals) + 0.5), X = v => (v - lo) / (hi - lo) * 100;
  let area = '';
  return `<div class="rlv rcur" style="--std:${exp ? X(exp) : -10}%">${d.vc.map(v => { const head = v.area !== area ? (area = v.area, `<div class="rc-area">${esc(v.area.replace(/^The /, ''))}</div>`) : ''; const diff = exp ? v.lvl - exp : 0;
    return `${head}<div class="rlv-r"><span class="rbar-n">${esc(v.strand)}</span><span class="rlv-t">${exp ? '<i class="rlv-std"></i>' : ''}<i class="rc-bar" style="width:${X(v.lvl)}%"></i><i class="rlv-d last" style="left:${X(v.lvl)}%;--c:var(--accent);--ci:var(--accent-ink)" data-tip="${esc(`${v.strand}: Level ${rsLv(v.lvl)}${exp ? (diff > 0 ? ` · ${rsLv(diff)} above expected` : diff < 0 ? ` · ${rsLv(-diff)} below expected` : ' · right on expected') : ''}`)}"></i></span><b class="num">${rsLv(v.lvl)}</b></div>`; }).join('')}
    <div class="rlv-r rlv-ax"><span></span><span class="rlv-t">${(() => { const o = []; for (let v = lo; v <= hi; v++) o.push(`<small style="left:${X(v)}%">${v}</small>`); return o.join(''); })()}</span><b></b></div></div>
    ${exp ? `<div class="rlegend"><span><i class="lg-std"></i>Level ${exp}, where Year ${yl} is expected to be by now</span></div>` : ''}`;
}

function vReports(c, head, seg) {
  const reps = [...c.reports].sort((a, b) => (b.y - a.y) || (b.s - a.s) || b.added - a.added);
  const input = `<input type="file" id="cxFile" accept=".zip,application/zip,application/pdf" multiple hidden>`;
  if (!reps.length) return head + seg + input + `<div class="empty">${ic('file')}<b>No reports yet</b>In Compass, open Reports and choose “Download All Semester Reports”. Then add the ZIP here, and Lyceum turns them into charts.<div style="margin-top:12px"><button class="btn acc" data-a="cxReportPick">Add the ZIP</button></div></div>`;
  setTimeout(rpEnsure, 50);
  const list = rpList();
  const prog = `<div class="rp-prog" id="rpProg" ${rpProg ? '' : 'hidden'}><b>Reading your reports…</b><span><i style="width:${rpProg ? Math.round(rpProg.n / rpProg.of * 100) : 0}%"></i></span></div>`;
  const files = `<details class="rp-files"><summary>${ic('file', 'sm')}All report files <span class="faint">${reps.length}</span></summary><div class="list rep-list">${reps.map(r => `<a class="li rep" href="${fileUrl(r.path)}" target="_blank" rel="noopener"><span class="rep-ic">${ic('file', 'sm')}</span><div class="lt">${esc(c.reportData?.[r.id]?.title?.replace(/^\d{4}\s*-\s*/, '') || r.title)}<small>${esc(r.name)} · ${fmtBytes(r.size)}</small></div>${ic('chevR', 'sm')}</a>`).join('')}</div></details>
    <button class="btn" style="margin-top:12px" data-a="cxReportPick">${ic('plus', 'sm')}Add reports</button>`;
  if (!list.length) return head + seg + input + prog + `<div class="empty">${ic('chart')}<b>${rpBusy || rpProg ? 'Reading your reports' : 'Couldn’t read these reports'}</b>${rpBusy || rpProg ? 'This takes a few seconds, once.' : 'They’re still saved below.'}</div>` + files;

  const sel = list.find(x => x.r.id === UI.rpSel) || list[list.length - 1], d = sel.d, yl = rpYearLevel(d);
  const years = [...new Set(list.map(x => x.d.year))];
  const timeline = `<div class="rp-time" role="tablist">${years.map(y => `<div class="rp-yr"><small>${y}${(() => { const l = rpYearLevel(list.find(x => x.d.year === y).d); return l ? ` · Year ${l}` : ''; })()}</small><div>${list.filter(x => x.d.year === y).map(x => `<button class="rp-chip ${x === sel ? 'on' : ''} ${x.d.kind}" data-a="rpPick" data-id="${x.r.id}" role="tab" aria-selected="${x === sel}">${esc(x.d.label)}</button>`).join('')}</div></div>`).join('')}</div>`;

  const pts = list.map(x => ({ id: x.r.id, sel: x === sel, short: rpShortLabel(x.d), l: `${x.d.label}, ${x.d.year}`, att: rpAvg(x.d.subjects.map(s => s.att)), beh: rpAvg(x.d.subjects.flatMap(s => rpLatest(s)?.vals || [])) }));
  const attTrend = rpTrend(pts.filter(p => p.att != null).map(p => ({ ...p, v: p.att })), { lo: Math.max(50, Math.floor(Math.min(...pts.map(p => p.att ?? 100)) / 10) * 10 - 5), hi: 100, ticks: [70, 80, 90, 100].map(v => ({ v, l: v + '%' })).filter(t => t.v >= Math.max(50, Math.floor(Math.min(...pts.map(p => p.att ?? 100)) / 10) * 10 - 5)), fmt: v => Math.round(v) + '% attendance', label: 'Attendance over time' });
  const behTrend = rpTrend(pts.filter(p => p.beh != null).map(p => ({ ...p, v: p.beh })), { lo: 4, hi: 10, ticks: [{ v: 6, l: 'G' }, { v: 8, l: 'VG' }, { v: 10, l: 'E' }], fmt: v => `${rpRate(v)} on average (${v.toFixed(1)} of 10)`, label: 'Learning behaviours over time' });

  const att = rpAvg(d.subjects.map(s => s.att)), behAll = d.subjects.flatMap(s => rpLatest(s)?.vals || []).filter(v => v != null), beh = rpAvg(behAll);
  const ex = d.subjects.filter(s => s.exam).map(s => s.exam.pct), tl = d.subjects.flatMap(s => s.tasks.map(t => t.lvl)).filter(v => v != null);
  const prevSame = list.slice(0, list.indexOf(sel)).reverse()[0];
  const dAtt = prevSame ? att - rpAvg(prevSame.d.subjects.map(s => s.att)) : null;
  const bestBeh = (() => { const sums = RP_BEH.map((_, i) => rpAvg(d.subjects.map(s => rpLatest(s)?.vals?.[i]))); const i = sums.indexOf(Math.max(...sums.filter(v => v != null))); return i >= 0 ? RP_SHORT[i] : null; })();
  const stat = (label, val, note) => `<div class="cstat"><small>${label}</small><b>${val}</b>${note ? `<span>${note}</span>` : ''}</div>`;

  return head + seg + input + prog + `<div class="rp-top">${timeline}</div>
    <section class="rp-hero card"><div class="rp-hero-t"><p class="eyebrow">${d.kind === 'sem' ? 'Semester report' : 'Learning behaviour report'}${yl ? ` · Year ${yl}` : ''}</p><h2>${esc(d.label)}, ${d.year}</h2></div><a class="btn" href="${fileUrl(sel.r.path)}" target="_blank" rel="noopener">${ic('file', 'sm')}Open PDF</a></section>
    <div class="cstats rs-stats">
      ${stat('Attendance', att != null ? Math.round(att) + '%' : '—', dAtt != null && Math.round(dAtt) ? `${dAtt > 0 ? 'up' : 'down'} ${Math.abs(Math.round(dAtt))}% on the last report` : 'across your classes')}
      ${stat('Learning behaviours', beh != null ? rpRate(beh) : '—', bestBeh ? `strongest: ${bestBeh.toLowerCase()}` : '')}
      ${ex.length ? stat('Exam average', Math.round(rpAvg(ex)) + '%', `${ex.length} exam${ex.length === 1 ? '' : 's'}`) : stat('Classes', d.subjects.length, d.subjects.slice(0, 2).map(s => rpName(s.name)).join(', ') + (d.subjects.length > 2 ? '…' : ''))}
      ${tl.length ? stat('Learning tasks', 'Level ' + rsLv(rpAvg(tl)), `average of ${tl.length} task${tl.length === 1 ? '' : 's'}`) : stat('Teachers', new Set(d.subjects.map(s => s.teacher).filter(Boolean)).size, 'in this report')}
    </div>
    <section class="card rp-sec"><div class="card-h"><h2>Learning behaviours</h2><span class="faint csm">Term ${rpLatest(d.subjects.find(s => rpLatest(s)) || {})?.term || ''}</span></div>${rpHeat(d)}</section>
    <div class="rs-charts">
      <section class="card"><div class="card-h"><h2>Attendance by class</h2></div>${rpBarsAtt(d)}</section>
      ${ex.length ? `<section class="card"><div class="card-h"><h2>Exam results</h2></div>${rpExams(d)}</section>` : `<section class="card"><div class="card-h"><h2>Behaviour over the year</h2></div>${rpTermBars(d)}</section>`}
    </div>
    ${tl.length || d.subjects.some(s => s.tasks.length) ? `<section class="card rp-sec"><div class="card-h"><h2>Learning tasks</h2><span class="faint csm">Curriculum level</span></div>${rpTasks(d)}</section>` : ''}
    ${d.vc?.length ? `<section class="card rp-sec"><div class="card-h"><h2>Victorian Curriculum</h2><span class="faint csm">Where you are in each area</span></div>${rpCurric(d)}</section>` : ''}
    <p class="eyebrow rp-over">Across all your reports</p>
    <div class="rs-charts rp-trends">
      <section class="card"><div class="card-h"><h2>Attendance</h2></div>${attTrend}</section>
      <section class="card"><div class="card-h"><h2>Learning behaviours</h2></div>${behTrend}</section>
    </div>
    ${list.some(x => x.d.vc?.length) ? `<section class="card rp-sec"><div class="card-h"><h2>Curriculum growth</h2><span class="faint csm">Level by area, each semester</span></div>${rpGrowth(list, sel.r.id)}</section>` : ''}
    ${files}`;
}
// average rating each term inside one report, as small grouped columns
function rpTermBars(d) {
  const terms = [...new Set(d.subjects.flatMap(s => Object.keys(s.beh || {})))].map(Number).sort((a, b) => a - b);
  if (!terms.length) return '<p class="muted csm">No ratings in this report.</p>';
  const avgs = terms.map(t => ({ t, v: rpAvg(d.subjects.flatMap(s => s.beh?.[t] || [])) }));
  return `<div class="rcols">${avgs.map(a => `<div class="rc-col" data-tip="${esc(`Term ${a.t}: ${rpRate(a.v)} on average (${a.v.toFixed(1)} of 10)`)}"><b class="num">${rpRate(a.v)}</b><span class="rc-track"><i style="height:${Math.max(4, (a.v - 2) / 8 * 100)}%"></i></span><small>Term ${a.t}</small></div>`).join('')}</div>`;
}

Object.assign(A, {
  rpPick: el => { UI.rpSel = el.dataset.id; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
});
