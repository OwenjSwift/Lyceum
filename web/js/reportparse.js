/* Lyceum report reader: turns a Compass report PDF into numbers Lyceum can chart.
   Works on the two kinds of Compass report: Learning Behaviour reports (each term) and Semester reports.
   Text comes from pdf.js; the learning behaviour bars and the Victorian Curriculum dots are drawn shapes
   and images, so their heights and positions are read from the page's drawing commands. Runs once per report;
   the result is saved with the report so it never has to be read again. */
const RP_BEH = ['Agency in learning', 'Completes required work', 'Works productively', 'Seeks assistance when necessary', 'Works in a team', 'Respects the rights of others to learn'];
const RP_VER = 1;

async function rpParse(pdfjsLib, data) {
  const doc = await pdfjsLib.getDocument({ data, verbosity: 0, isEvalSupported: false }).promise;
  const O = pdfjsLib.OPS, out = { v: RP_VER, title: '', kind: 'other', subjects: [], vc: [] };
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  let cur = null, lastTask = null;
  const num = s => /^\d{1,2}(\.\d)?$/.test(s) ? +s : null;
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const items = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5], w: i.width || 0 }));
    // lines, top to bottom
    const lines = [];
    for (const it of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) { const l = lines.find(l => Math.abs(l.y - it.y) < 2.5); if (l) l.items.push(it); else lines.push({ y: it.y, items: [it] }); }
    lines.forEach(l => { l.items.sort((a, b) => a.x - b.x); l.text = l.items.map(i => i.s).join(' '); });
    if (!out.title) { const t = items.find(i => /Reports? \(/i.test(i.s)); if (t) out.title = t.s.replace(/^.*?School\s*-\s*/i, ''); }

    // drawing commands: coloured rectangles (behaviour bars) and images (curriculum dots)
    const ops = await page.getOperatorList();
    const rects = [], imgs = []; let fill = '', ctm = [1, 0, 0, 1, 0, 0]; const st = [];
    for (let i = 0; i < ops.fnArray.length; i++) {
      const f = ops.fnArray[i], a = ops.argsArray[i];
      if (f === O.save) st.push(ctm); else if (f === O.restore) ctm = st.pop() || ctm; else if (f === O.transform) ctm = mul(ctm, a);
      else if (f === O.setFillRGBColor) fill = Array.from(a).map(n => Math.round(n)).join(',');
      else if (f === O.constructPath) {
        const [pops, args] = a;
        if (pops.length === 1 && pops[0] === O.rectangle && !/^(255,255,255|192,192,192|255,255,215|255,225,0|0,0,0)$/.test(fill)) rects.push({ x: args[0] + ctm[4], y: args[1] + ctm[5], w: args[2], h: args[3], c: fill });
      } else if (f === O.paintImageXObject) imgs.push({ id: a[0], x: ctm[4], y: ctm[5], w: ctm[0], h: ctm[3] });
    }

    // Victorian Curriculum page: each row is a strand, the dot sits at the achieved level
    const lvHead = items.filter(i => /^Level \d{1,2}$/.test(i.s)).sort((a, b) => a.x - b.x);
    if (lvHead.length >= 3) {
      const l7 = lvHead[0], l8 = lvHead[1], base = +l7.s.split(' ')[1];
      const step = (l8.x + l8.w / 2) - (l7.x + l7.w / 2), mid7 = l7.x + l7.w / 2;
      const cells = imgs.filter(m => m.h > 8 && m.h < 16 && m.w > 20 && m.w < 60);
      const count = {}; cells.forEach(m => count[m.id] = (count[m.id] || 0) + 1);
      const blank = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0];
      const rows = {}; cells.forEach(m => (rows[m.y.toFixed(0)] ||= []).push(m));
      let area = '';
      for (const l of lines) {
        const first = l.items[0]; if (!first || first.x > 70 || /Victorian Curriculum|Legend|Previous result|achievement|progress|expected level/i.test(l.text)) continue;
        if (first.x < 39) { area = l.text; continue; }
        const row = Object.entries(rows).find(([y]) => Math.abs(+y - l.y) < 8)?.[1]; if (!row) continue;
        const dot = row.filter(m => m.id !== blank).sort((a, b) => a.x - b.x)[0]; if (!dot) continue;
        const lvl = Math.round((base + (dot.x + dot.w - mid7) / step) * 2) / 2;
        out.vc.push({ area, strand: first.s, lvl });
      }
      continue;
    }

    // subject blocks. Results on the right sit a few points lower than the task name on the left,
    // so each right-hand value belongs to the nearest left-hand line.
    const termLines = [];
    const lefts = lines.filter(l => l.items[0].x < 60);
    const rightOf = new Map(lefts.map(l => [l, []]));
    for (const it of items) {
      if (it.x <= 280 || it.y < 45) continue;
      let best = null; for (const l of lefts) { const d = Math.abs(l.y - it.y); if (d <= 9 && (!best || d < best.d)) best = { l, d }; }
      if (best) rightOf.get(best.l).push(it);
    }
    let zone = '';
    for (let li = 0; li < lines.length; li++) {
      const l = lines[li], t = l.text, first = l.items[0];
      const prev = lines[li - 1];
      if (first.x < 34 && lines.slice(li + 1, li + 4).some(n => n.items[0].s === 'Class Attendance')) {
        const name = l.items.filter(i => i.x < 300).map(i => i.s).join(' ');
        const tl = []; for (let k = li - 2; k <= li + 2; k++) { const n = lines[k]; if (!n) continue; if (k > li && n.items[0].s === 'Class Attendance') break; if (n.items[0].s === 'Term') continue; n.items.filter(i => i.x >= 300 && !/^Teachers?:$/.test(i.s) && !/^\d+$/.test(i.s)).forEach(i => tl.push(i.s)); }
        const teacher = tl.join(' ').replace(/,\s*$/, '');
        cur = { name, teacher, att: null, beh: {}, exam: null, tasks: [] }; out.subjects.push(cur); lastTask = null; zone = ''; continue;
      }
      if (!cur) continue;
      if (/School Attendance \(%\)/.test(t)) { const n = l.items.map(i => i.s).filter(s => /^\d+(\.\d+)?$/.test(s)).pop(); if (n) cur.att = +n; continue; }
      if (first.s === 'Learning Behaviours') { zone = 'beh'; continue; }
      if (first.s === 'Term' && l.items.length > 6) { termLines.push({ y: l.y, subj: cur, labels: l.items.slice(1).map(i => ({ t: i.s, x: i.x + i.w / 2 })) }); zone = ''; continue; }
      if (zone === 'beh' || first.x >= 60) continue;
      const left = l.items.filter(i => i.x < 280).map(i => i.s).join(' ');
      const vals = (rightOf.get(l) || []).sort((a, b) => b.y - a.y || a.x - b.x).map(i => i.s);
      if (/^(Learning Tasks|Class Attendance)$/.test(left)) { lastTask = null; continue; }
      if (/Exam Result/i.test(left)) { const pc = vals.find(v => /^\d+%$/.test(v)); if (pc) cur.exam = { n: left, pct: parseInt(pc) }; lastTask = null; continue; }
      if (lastTask && vals.length && vals.every(v => /^(the )?(expected )?level$/i.test(v))) { if (!/level$/i.test(lastTask.perf)) lastTask.perf = (lastTask.perf + ' ' + vals.join(' ')).trim(); continue; }
      const real = vals.filter(v => v !== 'level');
      if (real.length && real.some(v => num(v) != null || /%$/.test(v) || /expected|above|below|^S$|^N$|NYS|Medium|High|Low|Excellent|Satisf/i.test(v))) {
        const lv = real.map(num).filter(n => n != null && n >= 3 && n <= 13);
        const pct = real.find(v => /^\d+%$/.test(v));
        let perf = real.find(v => /expected|above|below|Medium|High|Low|Excellent|Satisf/i.test(v)) || (real.every(v => /^(S|N|NYS)$/.test(v)) ? real[real.length - 1] : '');
        if (vals.includes('level') && /expected$/i.test(perf)) perf += ' level';
        lastTask = { n: left, lvl: lv.length ? Math.round(lv.reduce((a, b) => a + b, 0) / lv.length * 10) / 10 : null, pct: pct ? parseInt(pct) : null, perf };
        cur.tasks.push(lastTask);
      } else if (lastTask && vals.includes('level') && /expected$/i.test(lastTask.perf)) lastTask.perf += ' level';
    }
    // behaviour bars under each "Term" axis: height in 15pt steps above the shared baseline (Needs Attention 2 ... Excellent 10)
    for (const tl of termLines) {
      const bars = rects.filter(r => r.y > tl.y && r.y < tl.y + 200 && r.w > 8 && r.w < 30);
      if (!bars.length) continue;
      const cols = {}; bars.forEach(r => { const k = Math.round(r.x); (cols[k] ||= []).push(r); });
      const base = Math.min(...bars.map(r => r.y)), cell = Math.min(...bars.map(r => r.h)) || 15;
      const per = tl.labels.length / RP_BEH.length;
      for (const [x, rs] of Object.entries(cols)) {
        const top = Math.max(...rs.map(r => r.y + r.h)), v = Math.round((top - base) / cell);
        const bx = +x + rs[0].w / 2;
        const li = tl.labels.reduce((b, lab, i) => Math.abs(lab.x - bx) < Math.abs(tl.labels[b].x - bx) ? i : b, 0);
        const cat = Math.floor(li / per), term = tl.labels[li].t;
        (tl.subj.beh[term] ||= Array(RP_BEH.length).fill(null))[cat] = Math.max(0, Math.min(10, v));
      }
    }
  }
  for (const sb of out.subjects) for (const t of sb.tasks) { if (/(expected|the)$/i.test(t.perf)) t.perf += /the$/i.test(t.perf) ? ' expected level' : ' level'; t.perf = t.perf.replace(/\bExpected Level\b/, 'expected level'); }
  out.kind = out.vc.length || /semester/i.test(out.title) ? 'sem' : /behaviour/i.test(out.title) ? 'lb' : 'other';
  const m = out.title.match(/\b(20\d\d)\b/); out.year = m ? +m[1] : null;
  const tm = out.title.match(/Term\s*(\d)/i), sm = out.title.match(/Semester\s*(\d)/i);
  out.term = tm ? +tm[1] : sm ? (+sm[1] === 1 ? 2 : 4) : null; // a semester report comes out at the end of term 2 or 4
  out.label = sm ? `Semester ${sm[1]}` : tm ? `Term ${tm[1]}` : 'Report';
  return out;
}
if (typeof module !== 'undefined') module.exports = { rpParse, RP_BEH };
