'use strict';
/* iCalendar reader for the Compass calendar feed (port of the native app's ICalParser). */
const ICal = (() => {
  const WIN_TZ = {
    'AUS Eastern Standard Time': 'Australia/Sydney', 'E. Australia Standard Time': 'Australia/Brisbane',
    'Cen. Australia Standard Time': 'Australia/Adelaide', 'AUS Central Standard Time': 'Australia/Darwin',
    'W. Australia Standard Time': 'Australia/Perth', 'Tasmania Standard Time': 'Australia/Hobart',
    'New Zealand Standard Time': 'Pacific/Auckland', 'GMT Standard Time': 'Europe/London', 'UTC': 'UTC',
  };
  const validTz = tz => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };
  function tzOffset(ms, tz) {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    const p = Object.fromEntries(f.formatToParts(new Date(ms)).map(x => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - ms;
  }
  function zoned(y, mo, d, h, mi, s, tz) {
    if (!tz) return new Date(y, mo - 1, d, h, mi, s).getTime();
    const guess = Date.UTC(y, mo - 1, d, h, mi, s);
    let t = guess - tzOffset(guess, tz);
    t = guess - tzOffset(t, tz);
    return t;
  }
  function unfold(text) {
    const out = [];
    for (const line of text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n')) {
      if ((line[0] === ' ' || line[0] === '\t') && out.length) out[out.length - 1] += line.slice(1);
      else out.push(line);
    }
    return out.map(l => l.trim()).filter(Boolean);
  }
  function prop(line) {
    let q = false, at = -1;
    for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"') q = !q; if (c === ':' && !q) { at = i; break; } }
    if (at < 0) return null;
    const head = line.slice(0, at).split(';'), value = line.slice(at + 1);
    const name = head.shift().toUpperCase(), params = {};
    for (const p of head) { const i = p.indexOf('='); if (i > 0) params[p.slice(0, i).toUpperCase()] = p.slice(i + 1).replace(/^"|"$/g, ''); }
    return { name, params, value };
  }
  const unesc = s => s.replace(/\\[nN]/g, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\').trim();
  function date(value, params, calTz) {
    const v = value.trim();
    const dateOnly = params.VALUE === 'DATE' || (v.length === 8 && !v.includes('T'));
    const y = +v.slice(0, 4), mo = +v.slice(4, 6), d = +v.slice(6, 8);
    if (!y || !mo || !d) return null;
    if (dateOnly) return { t: new Date(y, mo - 1, d).getTime(), allDay: true };
    const m = v.match(/T(\d{2})(\d{2})(\d{2})?(Z)?/);
    if (!m) return null;
    const h = +m[1], mi = +m[2], s = +(m[3] || 0);
    if (m[4]) return { t: Date.UTC(y, mo - 1, d, h, mi, s), allDay: false };
    let tz = params.TZID ? (WIN_TZ[params.TZID] || params.TZID) : calTz;
    if (tz && !validTz(tz)) tz = '';
    return { t: zoned(y, mo, d, h, mi, s, tz), allDay: false };
  }
  function duration(v) {
    let total = 0, num = '', inT = false;
    for (const c of v.toUpperCase()) {
      if (c === 'P' || c === '+') continue; if (c === '-') return null; if (c === 'T') { inT = true; continue; }
      if (c >= '0' && c <= '9') { num += c; continue; }
      const n = +num || 0; num = '';
      total += ({ W: 604800, D: 86400, H: 3600, M: inT ? 60 : 2592000, S: 1 }[c] || 0) * n;
    }
    return total ? total * 1000 : null;
  }
  function expand(base, rule, ex, from, to) {
    const parts = Object.fromEntries(rule.split(';').map(kv => kv.split('=')).filter(p => p.length === 2).map(([a, b]) => [a.toUpperCase(), b]));
    const freq = (parts.FREQ || '').toUpperCase();
    if (freq !== 'DAILY' && freq !== 'WEEKLY') return [base];
    const interval = Math.max(1, +(parts.INTERVAL || 1));
    const count = parts.COUNT ? +parts.COUNT : null;
    const until = parts.UNTIL ? date(parts.UNTIL, {}, '')?.t : null;
    const len = base.end - base.start;
    const codes = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
    const byDays = (parts.BYDAY || '').split(',').map(x => codes[x.slice(-2)]).filter(x => x !== undefined).sort();
    const out = []; let produced = 0, cursor = new Date(base.start), guard = 0;
    while (cursor.getTime() <= to && guard++ < 2000) {
      if (until && cursor.getTime() > until) break;
      if (count && produced >= count) break;
      let cands = [new Date(cursor)];
      if (freq === 'WEEKLY' && byDays.length) {
        const ws = new Date(cursor); ws.setDate(ws.getDate() - ws.getDay());
        cands = byDays.map(d => { const x = new Date(ws); x.setDate(x.getDate() + d); return x; }).filter(x => x.getTime() >= base.start);
      }
      for (const c of cands) {
        const t = c.getTime();
        if (until && t > until) continue;
        if (count && produced >= count) break;
        produced++;
        if (ex.has(t)) continue;
        if (t + len >= from && t <= to) out.push({ ...base, start: t, end: t + len, key: base.uid + '|' + t });
      }
      cursor.setDate(cursor.getDate() + (freq === 'DAILY' ? interval : 7 * interval));
    }
    return out;
  }
  function parse(text, from = Date.now() - 60 * 864e5, to = Date.now() + 300 * 864e5) {
    const lines = unfold(text);
    let calTz = '';
    for (const l of lines) { if (l.startsWith('X-WR-TIMEZONE:')) { const z = l.slice(14).trim(); calTz = WIN_TZ[z] || z; if (!validTz(calTz)) calTz = ''; break; } if (l === 'BEGIN:VEVENT') break; }
    const events = []; const overrides = new Map(); let cur = null;
    for (const line of lines) {
      if (line === 'BEGIN:VEVENT') { cur = []; continue; }
      if (line === 'END:VEVENT') {
        if (cur) {
          let e = { uid: uid(), title: '', loc: '', desc: '', start: null, end: null, allDay: false, cancelled: false }, dur = null, rrule = null, recId = null; const ex = new Set();
          for (const p of cur) {
            switch (p.name) {
              case 'UID': e.uid = p.value; break;
              case 'SUMMARY': e.title = unesc(p.value); break;
              case 'LOCATION': e.loc = unesc(p.value); break;
              case 'DESCRIPTION': e.desc = unesc(p.value); break;
              case 'STATUS': e.cancelled = p.value.toUpperCase() === 'CANCELLED'; break;
              case 'DTSTART': { const d = date(p.value, p.params, calTz); if (d) { e.start = d.t; e.allDay = d.allDay; } break; }
              case 'DTEND': { const d = date(p.value, p.params, calTz); if (d) e.end = d.t; break; }
              case 'DURATION': dur = duration(p.value); break;
              case 'RRULE': rrule = p.value; break;
              case 'RECURRENCE-ID': { const d = date(p.value, p.params, calTz); if (d) recId = d.t; break; }
              case 'EXDATE': for (const v of p.value.split(',')) { const d = date(v, p.params, calTz); if (d) ex.add(d.t); } break;
            }
          }
          if (e.start != null) {
            if (e.end == null) e.end = e.start + (dur || (e.allDay ? 864e5 : 36e5));
            e.end = Math.max(e.end, e.start);
            e.key = e.uid + '|' + e.start;
            if (recId != null) overrides.set(e.uid + '|' + recId, e);
            else if (rrule) events.push(...expand(e, rrule, ex, from, to));
            else events.push(e);
          }
        }
        cur = null; continue;
      }
      if (cur) { const p = prop(line); if (p) cur.push(p); }
    }
    const merged = events.map(e => overrides.get(e.key) || e);
    for (const [k, o] of overrides) if (!events.some(e => e.key === k)) merged.push(o);
    return merged.filter(e => !e.cancelled && e.end >= from && e.start <= to)
      .map(e => ({ key: e.key, title: e.title, loc: e.loc, desc: e.desc, start: e.start, end: e.end, allDay: e.allDay }))
      .sort((a, b) => a.start - b.start);
  }
  return { parse };
})();

/* Which subject a Compass class belongs to: longest matching name or alias wins. */
function subjectTerms(s) { return [s.name, ...String(s.aliases || '').split(',')].map(x => x.trim().toLowerCase()).filter(x => x.length > 1); }

/* ----- Compass class codes, e.g. 11VCEMM1B = Year 11, VCE, Maths Methods, class 1B ----- */
const CODE_NAMES = {
  'Maths Methods': 'MM MAM MME MMT METH METHODS MTM MAME MMS MAMET',
  'General Maths': 'GM GEN GMA MAG GENM GMT FM FUR FURTH MAF GENMATHS',
  'Specialist Maths': 'SM SPE SPM MAS SPEC SPECM SPEMATHS',
  'Foundation Maths': 'FDM FOM FMA FOUND',
  'Maths': 'MA MAT MATH MATHS',
  'English': 'EN ENG ENGL ENGLISH',
  'English Language': 'ENL EGL EL ELA ENGLANG',
  'Literature': 'LIT LT LITERATURE',
  'EAL': 'EAL ESL',
  'Business Management': 'BM BUS BUSM BMG BSM BUSMAN BMAN',
  'Accounting': 'AC ACC ACCT ACCOUNTING',
  'Economics': 'EC ECO ECON ECONOMICS',
  'Legal Studies': 'LS LST LEG LEGAL',
  'Biology': 'BI BIO BIOL BIOLOGY',
  'Chemistry': 'CH CHE CHEM CHEMISTRY',
  'Physics': 'PH PHY PHYS PHYSICS',
  'Psychology': 'PS PSY PSYC PSYCH PSYCHOLOGY',
  'Environmental Science': 'ES ENS ENV ENVSC',
  'History': 'HI HIS HIST HISTORY HRV HREV AH ANC',
  'Geography': 'GE GEO GEOG GEOGRAPHY',
  'Politics': 'POL GPO GLOBP AUSP',
  'Philosophy': 'PHI PHIL',
  'Sociology': 'SOC SOCIO',
  'Religion and Society': 'RS REL RELS RLS TEXTS',
  'Health and Human Development': 'HHD HH HEALTH',
  'Physical Education': 'PE PHE PED PHYSED',
  'Outdoor Education': 'OES OED OUTDOOR',
  'Food Studies': 'FS FOOD FST FDS',
  'Visual Communication Design': 'VCD VISCOM VCOM VC',
  'Art': 'ART ARC ARTM ARTCM ARTMAKING',
  'Studio Arts': 'STA STU STUDIO SA',
  'Media': 'MED MD MEDIA',
  'Music': 'MU MUS MUSIC MUP MUC',
  'Drama': 'DR DRA DRAMA TH THE THS THEATRE',
  'Dance': 'DAN DANCE',
  'Product Design': 'PDT PD PDTW PDTT PRD',
  'Systems Engineering': 'SYS SYE SE',
  'Computing': 'IT APC ALG DAT SD SDEV DATA ACOMP CS COMP DIGI DT',
  'French': 'FR FRE FREN FRENCH',
  'German': 'DE GER GERMAN',
  'Italian': 'ITA ITAL ITALIAN',
  'Japanese': 'JA JAP JPN JAPANESE',
  'Chinese': 'CN CHI CHN CHIN MAN CHINESE',
  'Indonesian': 'IN IND INDO INDONESIAN',
  'Spanish': 'SP SPA SPAN SPANISH',
  'Greek': 'GK GRE GREEK',
  'VCE VM Literacy': 'VML VMLIT LITY',
  'VCE VM Numeracy': 'VMN VMNUM NUM',
  'Personal Development': 'PDS PSD',
  'Work Related Skills': 'WRS',
};
const CODE_LOOKUP = (() => { const m = new Map(); for (const [name, codes] of Object.entries(CODE_NAMES)) for (const c of codes.split(' ')) if (!m.has(c)) m.set(c, name); return m; })();
const NOT_CLASSES = /^(HG|HR|HOM|HOME|HOMEGROUP|PC|PAS|PASTORAL|TUT|ASS|ASSEMBLY|STUDY|PST|PRIV|PS?STUDY|SPORT|SPT|CHAPEL|MENTOR|MEN|CON|LIB)$/;
// The class code in an event title, e.g. "11VCEMM1B" from "11VCEMM1B - Room 12". Empty if there isn't one.
function classCode(title) {
  const T = String(title || '').toUpperCase();
  const m = T.match(/\b(?:Y(?:R|EAR)?\s?)?(\d{1,2})\s?([A-Z][A-Z0-9]{1,14})\b/) || T.match(/\b([A-Z]{2,}\d[A-Z0-9]*)\b/);
  return m ? m[0].replace(/\s+/g, '') : '';
}
// Best guess at the subject a code stands for, e.g. "Maths Methods" for 11VCEMM1B. Empty if unsure.
function guessSubjectName(code) {
  let c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  c = c.replace(/^(Y|YR|YEAR)?\d{1,2}/, '').replace(/^(VCE|VCAL|VM|VET|IB|U[1-4]|UNIT[1-4])+/, '').replace(/^(VCE|U[1-4])/, '');
  const letters = (c.match(/^[A-Z]+/) || [''])[0];
  if (letters.length < 2) return '';
  for (let n = letters.length; n >= 2; n--) {
    const k = letters.slice(0, n);
    if (NOT_CLASSES.test(k)) return '';
    const hit = CODE_LOOKUP.get(k);
    // a short prefix like "MA" should only win if it's the whole code, so MAX doesn't become Maths
    if (hit && (n === letters.length || n >= 3 || letters.length <= 4)) return hit;
  }
  return '';
}
// Homegroup, assembly, study periods and the like: not a subject.
function isNotSubject(code) { const c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(Y|YR|YEAR)?\d{1,2}/, '').replace(/^(VCE|VM)/, ''); const l = (c.match(/^[A-Z]+/) || [''])[0]; return !!l && NOT_CLASSES.test(l); }
// The name used to group a class in Settings: its code, or its title if there's no code.
function classKey(ev) { return classCode(ev.title) || String(ev.title || 'Class').trim(); }
function subjectByName(name) {
  if (!name) return null;
  const g = name.toLowerCase();
  return S.subjects.find(s => s.name.toLowerCase() === g)
    || S.subjects.find(s => { const n = s.name.toLowerCase().replace(/&/g, 'and'); return n.length > 2 && (g.startsWith(n) || n.startsWith(g) || n === g.replace(/ and /g, ' & ')); })
    || null;
}
function matchSubject(ev) {
  if (ev.allDay) return '';
  const hay = (ev.title + ' ' + ev.desc).toLowerCase();
  let best = null;
  // a class code you linked by hand (an alias) beats a subject whose name just happens to appear
  for (const s of S.subjects) subjectTerms(s).forEach((t, i) => { const w = t.length + (i ? 0.5 : 0); if (hay.includes(t) && w > (best?.len || 0)) best = { id: s.id, len: w }; });
  if (best) return best.id;
  if ((S.settings.classNone || []).includes(classKey(ev))) return ''; // the student said this class has no subject
  return subjectByName(guessSubjectName(classCode(ev.title)))?.id || '';
}
