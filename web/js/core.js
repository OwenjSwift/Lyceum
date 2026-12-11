'use strict';
/* Lyceum core: helpers, dates, palette, icons, local storage, state shape. */
const APP_VERSION = '3.1.5';
const WN_VERSION = '3.1'; // the release the What's new sheet describes; it shows once per device for it
const VAPID_PUBLIC = 'BFkXYuqnG6JW36CfVzk6llRBccfdLngvPyj6GPFVIAu3TsMOyoW9zcp63lRRoGj4RpEMMR7Bs-rcvpQm7MSgXpA';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 14);
const clone = o => JSON.parse(JSON.stringify(o));
/* Stable JSON (sorted keys), so the same data always compares equal whatever order the server returns keys in. */
const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)) ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/* ---------- dates ---------- */
const sod = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const K = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const P = k => { const [y, m, dd] = k.split('-').map(Number); return new Date(y, m - 1, dd); };
const today = () => sod(new Date());
const diffD = (a, b) => Math.round((sod(a) - sod(b)) / 864e5);
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONS = MON.map(m => m.slice(0, 3));
const fmtLong = d => `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`;
const fmtShort = d => `${DOWS[d.getDay()]} ${d.getDate()} ${MONS[d.getMonth()]}`;
function rel(k) { const n = diffD(P(k), today()); if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow'; if (n === -1) return 'Yesterday'; if (n < 0) return `${-n} days ago`; if (n < 7) return DOW[P(k).getDay()]; return fmtShort(P(k)); }
const weekendOf = d => { const w = d.getDay(); return (w === 6 || w === 0) ? sod(d) : addD(sod(d), 6 - w); };
const nextMon = d => { const w = d.getDay(); return addD(sod(d), w === 0 ? 1 : 8 - w); };
const weekStart = d => addD(sod(d), -((d.getDay() + 6) % 7));
const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fmtT = t => { let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${String(m).padStart(2, '0')} ${ap}`; };
const hm = d => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
function ago(ts) { const s = (Date.now() - ts) / 1000; if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} h ago`; return `${Math.floor(s / 86400)} days ago`; }
const fmtBytes = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';

/* ---------- palette ---------- */
const PASTELS = { rose: '#F2A7BB', sky: '#9CC6F2', peach: '#F5BF96', mint: '#9AD9BC', lavender: '#B9AAF2', butter: '#EFD37E', sage: '#B5CC9C', aqua: '#8FD3DA', coral: '#F4A79A', lilac: '#D7A9E3', stone: '#C9C3BA', teal: '#88C9B8' };
const ACCENTS = [['Ocean', '#3d7bfd'], ['Indigo', '#5b5bd6'], ['Violet', '#8e5cf0'], ['Rose', '#e0577a'], ['Coral', '#ea6b3d'], ['Amber', '#d39400'], ['Mint', '#1f9e78'], ['Graphite', '#5d6470']];
const TEXTC = ['gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red'];

/* ---------- icons ---------- */
const I = {
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  more: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
  smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.2c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2"/><path d="M9.2 9.6h.01M14.8 9.6h.01" stroke-width="2.6"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  shrink: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  home: '<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9v11h13V9"/><path d="M10 20v-5.5h4V20"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  check: '<rect x="3.5" y="3.5" width="17" height="17" rx="5.5"/><path d="m8.5 12.2 2.5 2.5 4.8-5.2"/>',
  grip: '<circle cx="9" cy="6" r=".9"/><circle cx="15" cy="6" r=".9"/><circle cx="9" cy="12" r=".9"/><circle cx="15" cy="12" r=".9"/><circle cx="9" cy="18" r=".9"/><circle cx="15" cy="18" r=".9"/>',
  note: '<path d="M6.5 3.5h8L19 8v12.5H6.5z"/><path d="M14 3.5V8h5M9.5 12.5h6M9.5 16h4"/>',
  study: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.6 2M9.5 2.5h5M18.5 6l1.5-1.5"/>',
  prefs: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M15.5 15.5 20 20"/>',
  chevL: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>', chevR: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  chevU: '<path d="m5.5 14.5 6.5-6.5 6.5 6.5"/>', chevD: '<path d="m5.5 9.5 6.5 6.5 6.5-6.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  spark: '<path d="M11 3.5c.6 4.3 2.4 6.1 6.7 6.7-4.3.6-6.1 2.4-6.7 6.7-.6-4.3-2.4-6.1-6.7-6.7 4.3-.6 6.1-2.4 6.7-6.7z"/><path d="M18 14.5c.3 1.7.9 2.3 2.6 2.6-1.7.3-2.3.9-2.6 2.6-.3-1.7-.9-2.3-2.6-2.6 1.7-.3 2.3-.9 2.6-2.6z"/>',
  play: '<path d="M8.5 5.8v12.4a.8.8 0 0 0 1.2.7l9.6-6.2a.8.8 0 0 0 0-1.4L9.7 5.1a.8.8 0 0 0-1.2.7z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="7" y="5.5" width="3.2" height="13" rx="1" fill="currentColor" stroke="none"/><rect x="13.8" y="5.5" width="3.2" height="13" rx="1" fill="currentColor" stroke="none"/>',
  reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4.5 4v4h4"/>',
  skip: '<path d="M6 6.5v11l8-5.5zM17.5 6v12"/>',
  page: '<path d="M7 3.5h6.5l4 4v13H7z"/><path d="M13.5 3.5v4h4"/>',
  flag: '<path d="M5.5 21V4M5.5 4.5h11l-2.2 4 2.2 4h-11"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  coffee: '<path d="M4.5 9h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/><path d="M16.5 10.5h1.5a2.5 2.5 0 0 1 0 5h-1.5M8 3.5v2.5M12 3.5v2.5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  clip: '<path d="m19 11.5-7.3 7.3a4.5 4.5 0 0 1-6.4-6.4l7.6-7.6a3 3 0 0 1 4.3 4.3l-7.6 7.5a1.5 1.5 0 0 1-2.1-2.1l7-7"/>',
  file: '<path d="M7 3.5h6.5l4 4v13H7z"/><path d="M13.5 3.5v4h4M9.5 13h5M9.5 16.5h5"/>',
  paste: '<rect x="6" y="4.5" width="12" height="16" rx="2.5"/><path d="M9.5 4.5V3.5h5v1M9.5 10h5M9.5 13.5h5M9.5 17h3"/>',
  sync: '<path d="M19.5 12a7.5 7.5 0 0 1-13 5.1M4.5 12a7.5 7.5 0 0 1 13-5.1"/><path d="M17.5 3.5v3.4h-3.4M6.5 20.5v-3.4h3.4"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  edit: '<path d="M4.5 19.5h4l10-10a2.8 2.8 0 0 0-4-4l-10 10z"/><path d="m13 7 4 4"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  cards: '<rect x="3.5" y="6.5" width="13" height="13" rx="3"/><path d="M8 4h10a2.5 2.5 0 0 1 2.5 2.5V16"/>',
  quiz: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.6M12 16.8v.2"/>',
  out: '<path d="M14 4.5h4a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-4M10 16.5 14.5 12 10 7.5M14.5 12H4.5"/>',
};
const ic = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || ''}</svg>`;
// The Lyceum mark: three books on a shelf.
const LOGO = '<svg class="ic logo" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="6" width="4.4" height="14" rx="1.2" fill="currentColor"/><rect x="9.3" y="3.5" width="4.4" height="16.5" rx="1.2" fill="currentColor" opacity=".55"/><path d="M15.4 8.2l4.2-1.1 3.3 12.4-4.2 1.1z" fill="currentColor" opacity=".3"/><path d="M5.7 9v3M11.5 6.5v3" stroke="#000" stroke-opacity=".35" stroke-width="1.6" stroke-linecap="round"/><path d="M2.5 21h19" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>';
const CK = '<span class="ck"><svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="m6 12.5 4 4 8-9"/></svg></span>';

/* ---------- tiny IndexedDB key-value store ---------- */
const kv = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('schoolify', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('kv', mode); const st = t.objectStore('kv'); const out = fn(st); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }); };
  return {
    get: k => tx('readonly', st => st.get(k)).catch(() => undefined),
    set: (k, v) => tx('readwrite', st => st.put(v, k)).catch(() => {}),
    del: k => tx('readwrite', st => st.delete(k)).catch(() => {}),
  };
})();
const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

/* ---------- state ---------- */
const HOME_CARDS = { today: ['Calendar', 'cal'], next: ['Next class', 'clock'], tasks: ['Due soon', 'check'], results: ['Latest results', 'chart'], exams: ['Exams and SACs', 'flag'], notes: ['Recent notes', 'note'], study: ['Study this week', 'study'], timer: ['Quick timer', 'clock'] };
const DEF_SET = {
  id: 'settings', theme: 'system', accent: '#3d7bfd', name: '', startView: 'home', ical: '', chime: true, tz: '',
  home: [{ k: 'today', size: 'medium', on: true }, { k: 'next', size: 'small', on: true }, { k: 'exams', size: 'small', on: true }, { k: 'tasks', size: 'medium', on: true }, { k: 'results', size: 'medium', on: true }, { k: 'study', size: 'small', on: true }, { k: 'notes', size: 'small', on: true }, { k: 'timer', size: 'small', on: false }],
  reminders: { on: true, time: '16:00', dayBefore: true, onDay: false, planned: true, exams: true },
  onboarded: false,
  look: { nav: 'side', home: 'panel', cal: 'grid', font: 'grotesk', surface: 'panels', motion: 'full' },
};
const emptyState = () => ({ settings: clone(DEF_SET), subjects: [], tasks: [], exams: [], pages: [], sessions: [], decks: [], cardstate: { id: 'cardstate', map: {} } });
const COLL = { subject: 'subjects', task: 'tasks', exam: 'exams', page: 'pages', session: 'sessions', deck: 'decks' };
let S = emptyState();
function normaliseSettings(st) {
  const o = Object.assign(clone(DEF_SET), st || {});
  o.reminders = Object.assign({}, DEF_SET.reminders, (st && st.reminders) || {});
  o.look = Object.assign({}, DEF_SET.look, (st && st.look) || {});
  if (!Array.isArray(o.home)) o.home = clone(DEF_SET.home);
  for (const c of DEF_SET.home) if (!o.home.find(x => x.k === c.k)) o.home.push(clone(c));
  o.home = o.home.filter(x => HOME_CARDS[x.k]);
  o.id = 'settings';
  return o;
}
const hsh = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return 'c' + (h >>> 0).toString(36); };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const sub = id => S.subjects.find(s => s.id === id) || { id: '', name: 'General', color: 'stone' };
const pc = id => PASTELS[sub(id).color] || PASTELS.stone;
const pv = id => `--p:${pc(id)}`;
const sortedSubjects = () => S.subjects.slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
