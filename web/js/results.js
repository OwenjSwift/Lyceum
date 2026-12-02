/* Lyceum Results: marks from Compass, split by school year, with a bar chart (average per subject),
   a line chart (every result over the year, with the running average), and a card per subject. */
const RS_COLS = Object.keys(PASTELS).filter(k => k !== 'stone');
const rsYear = t => +(String(t.yr || '').match(/\b(20\d\d)\b/)?.[1]) || new Date(cxTime(t.due) || cxTime(t.made) || Date.now()).getFullYear();
// "11VCEPED 11 Physical Education 1,2 Yr11" -> "Physical Education"
const rsClean = s => String(s || '').replace(/^\s*\d*[A-Z]{2,}[A-Z0-9]*\s+/, '').replace(/^\d{1,2}\s+/, '').replace(/\s*\bYr\s*\d+\b/i, '').replace(/\s+\d\s*,\s*\d\b/, '').replace(/\s+/g, ' ').trim() || 'Other';
const rsLevel = s => +(String(s || '').match(/\bYr\s*(\d{1,2})\b/i)?.[1] || String(s || '').match(/^\s*\d*[A-Z]*\s*(\d{1,2})\s/)?.[1] || 0);
const rsInk = c => `color-mix(in srgb, ${c} 62%, var(--fg))`; // a darker, readable version of a pastel for lines and dots

function rsData() {
  const c = cx(), out = [];
  for (const t of c.tasks || []) {
    if (!(t.res || []).length) continue;
    const sid = cxSubOf(t.cls) || (t.clsName && cxSubOf(t.clsName)) || '';
    const name = sid ? sub(sid).name : rsClean(t.cls || t.clsName);
    const m = cxMain(t), pm = cxPctResult(t), pct = cxPercent(pm);
    const colour = sid ? pc(sid) : PASTELS[RS_COLS[parseInt(hsh(name).slice(1), 36) % RS_COLS.length]];
    const items = new Map((t.items || []).map(g => [g.id, g]));
    const lv = (t.res || []).filter(r => /VictorianCurriculum|Curriculum/i.test(items.get(r.id)?.m || '') && /^\d+(\.\d+)?$/.test(String(r.v).trim())).map(r => +r.v);
    const kind = /\bexam\b/i.test(t.n) ? 'exam' : /snapshot/i.test(t.n) || (t.items || []).every(g => /checkpoint/i.test(g.m || '')) ? 'snap' : 'task';
    out.push({ kind, lvl: lv.length ? lv.reduce((a, b) => a + b, 0) / lv.length : null, t, id: t.id, sid, key: sid || 'n:' + name, name, colour, year: rsYear(t), level: rsLevel(t.cls || t.clsName), date: cxTime(t.due) || cxTime(t.made) || 0, main: m, pct: pct == null ? null : Math.max(0, Math.min(100, pct)), label: pm && pm !== m && m && !/^\d/.test(m.v) ? `${m.v} · ${Math.round(pct)}%` : m ? (pct != null && /^\d+(\.\d+)?$/.test(m.v) && /%|percent/i.test(m.item?.n || '') ? m.v + '%' : m.v) : (t.res || []).map(r => r.v).find(v => v.length < 40) || 'Marked' });
  }
  return out.sort((a, b) => a.date - b.date);
}
function rsYears(rows) {
  const ys = new Map();
  for (const r of rows) { const y = ys.get(r.year) || { year: r.year, n: 0, num: 0, lv: {} }; y.n++; if (r.pct != null) y.num++; if (r.level) y.lv[r.level] = (y.lv[r.level] || 0) + 1; ys.set(r.year, y); }
  return [...ys.values()].map(y => ({ ...y, level: +(Object.entries(y.lv).sort((a, b) => b[1] - a[1])[0]?.[0] || 0) })).sort((a, b) => b.year - a.year);
}
const rsAvg = list => { const p = list.filter(r => r.pct != null); return p.length ? p.reduce((a, r) => a + r.pct, 0) / p.length : null; };
const rsTip = (r) => esc(`${r.name}: ${r.t.n} · ${r.label}${r.pct != null && !/%/.test(r.label) ? ` (${Math.round(r.pct)}%)` : ''}${r.date ? ' · ' + fmtD(new Date(r.date)) : ''}`);

// Bar chart: average per subject, best first
function rsBars(groups) {
  const g = groups.filter(x => x.avg != null).sort((a, b) => b.avg - a.avg);
  if (!g.length) return '<p class="muted csm">No exam results yet.</p>';
  return `<div class="rbars" role="list">${g.map(x => `<div class="rbar" role="listitem" data-tip="${esc(x.nNum === 1 ? `${x.name}: ${Math.round(x.avg)}% in ${x.last}` : `${x.name}: ${Math.round(x.avg)}% average over ${x.nNum} exams`)}"><span class="rbar-n">${esc(x.name)}</span><span class="rbar-t"><i style="width:${Math.max(2, x.avg)}%;background:${x.colour}"></i></span><b class="num">${Math.round(x.avg)}%</b></div>`).join('')}</div>`;
}

// Line chart: each result as a dot in its subject's colour, plus the running average
function rsLine(rows, year) {
  const pts = rows.filter(r => r.pct != null && r.date);
  if (pts.length < 2) return '<p class="muted csm">Needs at least two marks with a number.</p>';
  const W = 640, H = 230, L = 34, R = 12, T = 12, B = 28;
  const t0 = Math.min(...pts.map(r => r.date)), t1 = Math.max(...pts.map(r => r.date)), span = Math.max(t1 - t0, 864e5 * 7);
  const lo = Math.max(0, Math.min(50, Math.floor(Math.min(...pts.map(r => r.pct)) / 10) * 10 - 10));
  const x = d => L + (d - t0) / span * (W - L - R), y = v => T + (100 - v) / (100 - lo) * (H - T - B);
  let sum = 0; const run = pts.map((r, i) => (sum += r.pct, [x(r.date), y(sum / (i + 1))]));
  const ticks = []; for (let v = lo; v <= 100; v += (100 - lo) / 4) ticks.push(Math.round(v));
  const months = []; { const d = new Date(t0); d.setDate(1); d.setHours(0, 0, 0, 0); for (; d.getTime() <= t1; d.setMonth(d.getMonth() + 1)) if (d.getTime() >= t0 - 864e5 * 31) months.push(d.getTime()); }
  const every = Math.ceil(months.length / 6);
  return `<svg class="rline" viewBox="0 0 ${W} ${H}" role="img" aria-label="Results over ${year}">
    ${ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 8}" y="${y(v) + 4}" class="ax" text-anchor="end">${v}</text>`).join('')}
    ${months.filter((_, i) => i % every === 0).map(m => `<text x="${Math.max(L, x(m))}" y="${H - 8}" class="ax">${MON[new Date(m).getMonth()].slice(0, 3)}</text>`).join('')}
    <polyline points="${run.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')}" class="avgline"/>
    ${pts.map(r => `<circle cx="${x(r.date).toFixed(1)}" cy="${y(r.pct).toFixed(1)}" r="5" style="fill:${r.colour};stroke:${rsInk(r.colour)}" data-tip="${rsTip(r)}"/>`).join('')}
  </svg>
  <div class="rlegend"><span><i class="lg-avg"></i>Average so far</span><span><i class="lg-dot"></i>Each mark, coloured by subject</span></div>`;
}

// Learning tasks: the curriculum level each task was marked at (e.g. 10, 10.5, 11). One row per subject,
// a dot per task on a level scale (latest one solid), with the year's standard marked.
function rsLevelRows(rows) {
  const subs = new Map();
  for (const r of rows) if (r.kind === 'task' && r.lvl != null) { if (!subs.has(r.key)) subs.set(r.key, { key: r.key, name: r.name, colour: r.colour, list: [] }); subs.get(r.key).list.push(r); }
  return [...subs.values()].map(g => { g.list.sort((a, b) => a.date - b.date); g.last = g.list[g.list.length - 1]; g.avg = g.list.reduce((a, r) => a + r.lvl, 0) / g.list.length; return g; });
}
const rsLv = v => (Math.round(v * 10) / 10).toString();
function rsLevels(rows, std) {
  const G = rsLevelRows(rows).sort((a, b) => b.last.lvl - a.last.lvl || b.avg - a.avg);
  if (!G.length) return '<p class="muted csm">No learning task levels yet.</p>';
  const vals = G.flatMap(g => g.list.map(r => r.lvl)).concat(std ? [std] : []);
  const lo = Math.floor(Math.min(...vals) - 0.5), hi = Math.ceil(Math.max(...vals) + 0.5), X = v => (v - lo) / (hi - lo) * 100;
  const ticks = []; for (let v = lo; v <= hi; v += 1) ticks.push(v);
  return `<div class="rlv" style="--std:${std ? X(std) : -10}%">
    ${G.map(g => `<div class="rlv-r"><span class="rbar-n">${esc(g.name)}</span><span class="rlv-t">${std ? '<i class="rlv-std"></i>' : ''}${g.list.map(r => `<i class="rlv-d ${r === g.last ? 'last' : ''}" style="left:${X(r.lvl)}%;--c:${g.colour};--ci:${rsInk(g.colour)}" data-tip="${esc(`${g.name}: ${r.t.n} · Level ${rsLv(r.lvl)}${r.main && !/^\d/.test(r.main.v) ? ' · ' + r.main.v : ''}${r.date ? ' · ' + fmtD(new Date(r.date)) : ''}`)}"></i>`).join('')}</span><b class="num">${rsLv(g.last.lvl)}</b></div>`).join('')}
    <div class="rlv-r rlv-ax"><span></span><span class="rlv-t">${ticks.map(v => `<small style="left:${X(v)}%">${v}</small>`).join('')}</span><b></b></div>
  </div>
  <div class="rlegend"><span><i class="lg-last"></i>Latest task</span><span><i class="lg-old"></i>Earlier tasks</span>${std ? `<span><i class="lg-std"></i>Level ${std}, the Year ${std} standard</span>` : ''}</div>`;
}

// A small line for one subject's marks
function rsSpark(list, colour) {
  const p = list.filter(r => r.pct != null && r.date); if (p.length < 2) return '';
  const W = 160, H = 40, t0 = p[0].date, t1 = p[p.length - 1].date, sp = Math.max(t1 - t0, 1);
  const lo = Math.min(...p.map(r => r.pct)), hi = Math.max(...p.map(r => r.pct)), rg = Math.max(hi - lo, 10);
  const pt = r => [(4 + (r.date - t0) / sp * (W - 8)).toFixed(1), (4 + (hi - r.pct) / rg * (H - 8)).toFixed(1)];
  const last = pt(p[p.length - 1]);
  return `<svg class="rspark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline points="${p.map(r => pt(r).join(',')).join(' ')}" style="stroke:${rsInk(colour)}"/><circle cx="${last[0]}" cy="${last[1]}" r="3.5" style="fill:${rsInk(colour)}"/></svg>`;
}

function vResults() {
  const c = cx(), on = cxOn(), tab = on ? UI.resTab || 'results' : 'reports';
  const head = on ? header('Results', c.at ? `Compass · synced ${ago(c.at)}` : 'Compass', `${DESK ? `<button class="btn acc" data-a="cxSyncNow">${ic('sync', 'sm')}Sync now</button>` : ''}<button class="btn" data-a="cxPair">${ic('spark', 'sm')}Sync settings</button>`) : header('Reports', 'Your school reports, saved in Lyceum');
  const seg = !on ? '' : `<div class="seg res-seg"><button class="${tab === 'results' ? 'on' : ''}" data-a="resTab" data-v="results">Results</button><button class="${tab === 'reports' ? 'on' : ''}" data-a="resTab" data-v="reports">Reports</button></div>`;
  if (tab === 'reports') {
    const reps = [...c.reports].sort((a, b) => (b.y - a.y) || (b.s - a.s) || b.added - a.added);
    return head + seg + `<input type="file" id="cxFile" accept=".zip,application/zip,application/pdf" multiple hidden>
     ${reps.length ? `<div class="list rep-list">${reps.map(r => `<a class="li rep" href="${fileUrl(r.path)}" target="_blank" rel="noopener"><span class="rep-ic">${ic('file', 'sm')}</span><div class="lt">${esc(r.title)}<small>${esc(r.name)} · ${fmtBytes(r.size)}</small></div>${ic('chevR', 'sm')}</a>`).join('')}</div>
       <button class="btn" style="margin-top:12px" data-a="cxReportPick">${ic('plus', 'sm')}Add reports</button>`
      : `<div class="empty">${ic('file')}<b>No reports yet</b>In Compass, open Reports and choose “Download All Semester Reports”. Then add the ZIP here.<div style="margin-top:12px"><button class="btn acc" data-a="cxReportPick">Add the ZIP</button></div></div>`}`;
  }
  const all = c.prefs.results === false ? [] : rsData();
  if (!all.length) return head + seg + `<div class="empty">${ic('chart')}<b>${c.at ? 'No marked tasks yet' : 'Connect Compass'}</b>${c.at ? 'Marked learning tasks show here after your next sync.' : 'Your marks, comments and reports, all in one place.'}<div style="margin-top:12px"><button class="btn acc" data-a="cxPair">${c.at ? 'Sync settings' : 'Set up Compass sync'}</button></div></div>`;

  const years = rsYears(all);
  const pick = years.find(y => y.year === UI.resYear) || years.find(y => y.num) || years[0];
  const yr = UI.resYear === 'all' ? null : pick;
  const rows = yr ? all.filter(r => r.year === yr.year) : all;
  const ylabel = y => `${y.year}${y.level ? ` · Year ${y.level}` : ''}`;
  const chips = `<div class="seg ychips" role="group" aria-label="School year">${years.map(y => `<button class="${yr && yr.year === y.year ? 'on' : ''}" data-a="resYear" data-v="${y.year}">${ylabel(y)}</button>`).join('')}${years.length > 1 ? `<button class="${!yr ? 'on' : ''}" data-a="resYear" data-v="all">All years</button>` : ''}</div>`;

  const groups = new Map();
  for (const r of rows) { if (!groups.has(r.key)) groups.set(r.key, { key: r.key, sid: r.sid, name: r.name, colour: r.colour, list: [] }); groups.get(r.key).list.push(r); }
  const G = [...groups.values()].map(g => ({ ...g, avg: rsAvg(g.list), nNum: g.list.filter(r => r.pct != null).length }));
  const EG = [...G.map(g => { const ex = g.list.filter(r => r.kind === 'exam' && r.pct != null); return { ...g, avg: rsAvg(ex), nNum: ex.length, last: ex.length ? ex[ex.length - 1].t.n : '' }; })];
  const exRows = rows.filter(r => r.kind === 'exam' && r.pct != null), exAvg = rsAvg(exRows), exN = exRows.length;
  const bestE = EG.filter(g => g.avg != null).sort((a, b) => b.avg - a.avg)[0];
  const LV = rsLevelRows(rows), lvAvg = LV.length ? LV.reduce((a, g) => a + g.last.lvl, 0) / LV.length : null;
  const avg = rsAvg(rows), numbered = rows.filter(r => r.pct != null);
  const best = G.filter(g => g.avg != null).sort((a, b) => b.avg - a.avg)[0];
  const latest = [...rows].sort((a, b) => b.date - a.date)[0];
  // trend: last third of the year's numbered marks vs the first two thirds
  const cut = Math.floor(numbered.length * 2 / 3), early = rsAvg(numbered.slice(0, cut)), late = rsAvg(numbered.slice(cut));
  const trend = numbered.length >= 6 && early != null && late != null ? Math.round(late - early) : null;
  const stat = (label, val, note) => `<div class="cstat"><small>${label}</small><b>${val}</b>${note ? `<span>${note}</span>` : ''}</div>`;

  const cards = G.sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1) || a.name.localeCompare(b.name)).map(g => {
    const full = [...g.list].sort((a, b) => b.date - a.date), more = UI.resAll === g.key, list = more ? full : full.slice(0, 5);
    const sopen = !!(UI.resSubs || {})[g.key], last = full[0];
    return `<section class="card rs-card ${sopen ? 'open' : ''}" style="--p:${g.colour}"><button class="rs-h" data-a="resSub" data-k="${esc(g.key)}" aria-expanded="${sopen}"><span class="rs-name"><span class="dot"></span><span><h3>${esc(g.name)}</h3><small>${g.list.length} mark${g.list.length === 1 ? '' : 's'}${last ? ` · latest ${esc(last.label)}` : ''}</small></span></span>
      ${rsSpark(g.list, g.colour)}${g.avg != null ? `<span class="res-avg num">${Math.round(g.avg)}%<small>average</small></span>` : ''}<span class="rs-chev">${ic('chevD', 'sm')}</span></button>
      ${!sopen ? '' : `<div class="rs-body">${list.map(r => { const t = r.t, open = UI.resOpen === t.id, items = new Map((t.items || []).map(x => [x.id, x]));
        return `<div class="res-row ${open ? 'open' : ''}"><button class="res-top" data-a="resOpen" data-id="${t.id}"><div class="lt"><b>${esc(t.n)}</b><small>${r.date ? esc(fmtD(new Date(r.date))) : 'No date'}${t.cat && c.cats.find(x => x.id === t.cat) ? ' · ' + esc(c.cats.find(x => x.id === t.cat).n) : ''}</small></div>
          ${r.pct != null ? `<span class="rs-meter" aria-hidden="true"><i style="width:${r.pct}%"></i></span>` : ''}<span class="res-val num">${esc(r.label)}</span>${ic('chevR', 'sm')}</button>
        ${open ? `<div class="res-more">${(t.res || []).map(x => { const it = items.get(x.id); return it?.cm ? `<p class="res-cm">${esc(x.v)}</p>` : `<div class="res-item"><span>${esc(it?.n || 'Result')}</span><b class="num">${esc(x.v)}</b></div>`; }).join('')}</div>` : ''}</div>`; }).join('')}
      ${full.length > 5 ? `<button class="rs-more" data-a="resAll" data-k="${esc(g.key)}">${more ? 'Show less' : `Show all ${full.length}`}</button>` : ''}</div>`}</section>`;
  }).join('');

  return head + `<div class="rs-top">${seg}${chips}</div>
   <div class="cstats rs-stats">
    ${stat('Exam average', exAvg != null ? Math.round(exAvg) + '%' : '—', exN ? `from ${exN} exam${exN === 1 ? '' : 's'}` : 'No exams yet')}
    ${stat('Marked tasks', rows.length, `${G.length} subject${G.length === 1 ? '' : 's'}`)}
    ${stat('Strongest subject', bestE ? esc(bestE.name) : best ? esc(best.name) : '—', bestE ? `${Math.round(bestE.avg)}% in exams` : best ? `${Math.round(best.avg)}% average` : '')}
    ${LV.length ? stat('Learning tasks', 'Level ' + rsLv(lvAvg), `latest average${yr?.level ? `, standard ${yr.level}` : ''}`) : stat(trend != null ? 'Lately' : 'Latest mark', trend != null ? (trend > 0 ? '+' : '') + trend + '%' : latest ? esc(latest.label) : '—', trend != null ? `${trend >= 0 ? 'up' : 'down'} on earlier in the year` : latest ? esc(latest.t.n) : '')}
   </div>
   <div class="rs-charts"><section class="card"><div class="card-h"><h2>Exam results</h2></div>${rsBars(EG)}</section>
    <section class="card"><div class="card-h"><h2>Learning tasks</h2><span class="faint csm">Curriculum level</span></div>${rsLevels(rows, yr?.level || null)}</section></div>
   <div class="res-grid">${cards}</div>`;
}

// hover tooltips for the charts
let rsTipEl = null;
function rsTipMove(e) {
  const el = e.target.closest?.('[data-tip]');
  if (!el || !document.querySelector('.view')?.contains(el)) { if (rsTipEl) rsTipEl.hidden = true; return; }
  if (!rsTipEl) { rsTipEl = document.createElement('div'); rsTipEl.className = 'rtip'; document.body.appendChild(rsTipEl); }
  rsTipEl.textContent = el.dataset.tip; rsTipEl.hidden = false;
  const w = rsTipEl.offsetWidth, x = Math.min(window.innerWidth - w - 8, Math.max(8, e.clientX - w / 2));
  rsTipEl.style.transform = `translate(${x}px, ${Math.max(8, e.clientY - rsTipEl.offsetHeight - 12)}px)`;
}
document.addEventListener('pointermove', rsTipMove, { passive: true });
document.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') rsTipMove(e); }, { passive: true });

Object.assign(A, {
  resSub: el => { const k = el.dataset.k; UI.resSubs = { ...(UI.resSubs || {}), [k]: !(UI.resSubs || {})[k] }; render(); },
  resAll: el => { UI.resAll = UI.resAll === el.dataset.k ? null : el.dataset.k; render(); },
  resYear: el => { UI.resYear = el.dataset.v === 'all' ? 'all' : +el.dataset.v; UI.resOpen = null; render(); },
});
