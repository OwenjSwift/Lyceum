'use strict';
/* Admin: the owner's dashboard. Accounts, devices, app activity, storage and a log of sign-ins and errors.
   Only admin accounts see it, and the server checks admin on every call. It shows counts, never anyone's notes or tasks. */

const ADM = { data: null, files: null, loading: false, err: '', open: null, metric: 'people', log: 'all', days: 30 };
const ADM_KIND = { subject: 'Subjects', task: 'Tasks', exam: 'Exams', page: 'Note pages', session: 'Study sessions', deck: 'Revision sets' };
const ADM_METRIC = { people: ['People', 'people active'], opens: ['App opens', 'app opens'], edits: ['Edits', 'edits saved'], claude: ['Claude', 'Claude requests'] };

async function admLoad(quiet) {
  if (ADM.loading) return; ADM.loading = true; ADM.err = '';
  try {
    ADM.data = await api('admin');
    api('admin/files').then(f => { ADM.files = f; if (UI.view === 'admin') render(); }).catch(() => {});
    api('admin/gdrive').then(g => { ADM.gd = g; if (UI.view === 'admin' && !isEditing()) render(); }).catch(() => {});
  } catch (e) { ADM.err = e.message || 'Couldn’t load the admin page.'; }
  ADM.loading = false;
  if (UI.view === 'admin') render();
  if (!quiet && !ADM.err) toast('Up to date');
}

const admDate = ms => { const d = new Date(ms); return `${d.getDate()} ${MONS[d.getMonth()]} ${d.getFullYear()}`; };
const admTime = ms => { const d = new Date(ms); return `${fmtShort(d)}, ${fmtT(hm(d))}`; };
const admAgo = ms => { if (!ms) return 'never'; const s = (Date.now() - ms) / 1000; return s < 900 ? 'active now' : s < 86400 ? ago(ms) : s < 2 * 86400 ? 'yesterday' : `${Math.floor(s / 86400)} days ago`; };
const admPlural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const admInitial = u => esc((u.name || u.username || '?').trim()[0].toUpperCase());
const admColour = id => Object.values(PASTELS)[(id - 1) % 12];

function admDays() {
  const d = ADM.data, out = [];
  for (let i = ADM.days - 1; i >= 0; i--) {
    const k = K(addD(P(d.today), -i)), rows = d.activity.filter(r => r.day === k);
    out.push({ k, people: rows.filter(r => r.opens || r.edits || r.claude).length, opens: rows.reduce((t, r) => t + r.opens, 0), edits: rows.reduce((t, r) => t + r.edits, 0), claude: rows.reduce((t, r) => t + (r.claude || 0), 0) });
  }
  return out;
}

function admChart() {
  const days = admDays(), m = ADM.metric, max = Math.max(1, ...days.map(x => x[m])), total = days.reduce((t, x) => t + x[m], 0);
  const lab = k => { const n = diffD(P(k), P(ADM.data.today)); return n === 0 ? 'Today' : n === -1 ? 'Yesterday' : fmtShort(P(k)); };
  const bars = days.map(x => `<span class="adm-bar${x[m] ? '' : ' zero'}" data-tip="${esc(lab(x.k))}: ${x[m]} ${ADM_METRIC[m][1]}"><i style="height:${x[m] ? Math.max(4, x[m] / max * 100) : 0}%"></i></span>`).join('');
  const seg = `<div class="seg adm-seg">${Object.entries(ADM_METRIC).map(([k, [l]]) => `<button class="${m === k ? 'on' : ''}" data-a="admMetric" data-v="${k}">${l}</button>`).join('')}</div>`;
  const note = m === 'people' ? `Busiest day: ${Math.max(...days.map(x => x.people))} ${Math.max(...days.map(x => x.people)) === 1 ? 'person' : 'people'}` : `${total} in ${ADM.days} days`;
  return `<section class="card adm-chart"><div class="card-h"><h2>Activity</h2>${seg}</div>
    <div class="adm-plot" role="img" aria-label="${esc(ADM_METRIC[m][0])} per day for the last ${ADM.days} days. ${esc(note)}."><span class="adm-max num">${max}</span><div class="adm-bars">${bars}</div></div>
    <div class="adm-x faint"><span>${fmtShort(P(days[0].k))}</span><span>${esc(note)}</span><span>Today</span></div></section>`;
}

function admUser(u) {
  const open = ADM.open === u.id, f = ADM.files?.per?.[u.id];
  const tags = [u.admin && 'Admin', u.links.compassSync && 'Compass sync', u.links.compassCal && 'Compass calendar', u.links.notion && 'Notion', u.links.drive === 'on' && 'Google Drive', u.links.drive === 'broken' && 'Drive needs reconnecting', !u.admin && ADM.gd?.set && !u.links.drive && 'No Google Drive', u.links.claude && 'Claude', u.links.push && 'Notifications', !u.onboarded && 'Not set up yet'].filter(Boolean);
  const head = `<button class="adm-uh" data-a="admOpen" data-id="${u.id}" aria-expanded="${open}">
    <span class="adm-av" style="--p:${admColour(u.id)}">${admInitial(u)}</span>
    <span class="adm-un"><b>${esc(u.name || u.username)}</b><small>@${esc(u.username)} · joined ${admDate(u.created)}</small></span>
    <span class="adm-tags">${tags.map(t => `<span class="chip">${t}</span>`).join('')}</span>
    <span class="adm-wk num"><b>${u.week.days}</b><small>days this week</small></span>
    <span class="adm-seen ${Date.now() - u.lastSeen < 15 * 60e3 ? 'live' : ''}">${admAgo(u.lastSeen)}</span>
    <span class="rs-chev">${ic('chevD', 'sm')}</span></button>`;
  if (!open) return `<div class="adm-u">${head}</div>`;
  const counts = Object.entries(ADM_KIND).map(([k, l]) => `<div class="adm-kv"><small>${l}</small><b class="num">${u.items[k] || 0}</b></div>`).join('');
  const devs = u.devices.length ? u.devices.map(d => `<div class="adm-dev"><span>${esc(d.device || 'Browser')}</span><span class="faint">${esc(d.client || 'Older version')}</span><span class="faint">signed in ${admDate(d.created)}</span><span>${admAgo(d.seen)}</span></div>`).join('') : `<p class="faint">Not signed in anywhere.</p>`;
  return `<div class="adm-u open">${head}<div class="adm-ub">
    <div class="adm-cols">
      <div><h4>This week</h4><div class="adm-kvs"><div class="adm-kv"><small>App opens</small><b class="num">${u.week.opens}</b></div><div class="adm-kv"><small>Edits</small><b class="num">${u.week.edits}</b></div><div class="adm-kv"><small>Claude</small><b class="num">${u.week.claude}</b></div></div>
        <h4>Last 30 days</h4><div class="adm-kvs"><div class="adm-kv"><small>Days active</small><b class="num">${u.month.days}</b></div><div class="adm-kv"><small>App opens</small><b class="num">${u.month.opens}</b></div><div class="adm-kv"><small>Edits</small><b class="num">${u.month.edits}</b></div></div></div>
      <div><h4>What’s in their account</h4><div class="adm-kvs">${counts}</div>
        <p class="faint adm-small">${fmtBytes(u.bytes)} of data${f ? `, ${admPlural(f.files, 'file')} (${fmtBytes(f.bytes)})` : ''}. Last change ${u.lastEdit ? admAgo(u.lastEdit).replace('active now', 'just now') : 'never'}. ${u.reminders ? admPlural(u.reminders, 'reminder') + ' waiting. ' : ''}Theme ${esc(u.theme)}, ${u.nav === 'top' ? 'top bar' : 'sidebar'}${u.tz ? `, ${esc(u.tz)}` : ''}.</p></div>
    </div>
    <h4>Devices <span class="faint">${u.deviceCount}</span></h4><div class="adm-devs">${devs}</div>
    <div class="adm-acts">${u.deviceCount ? `<button class="btn" data-a="admSignout" data-id="${u.id}">${u.id === ME.uid ? 'Sign out my other devices' : 'Sign out everywhere'}</button>` : ''}${u.id !== ME.uid ? `<button class="btn" data-a="admReset" data-id="${u.id}">Reset password</button>` : ''}${!u.admin ? `<button class="btn danger" data-a="admDelete" data-id="${u.id}">Delete account</button>` : ''}</div>
  </div></div>`;
}

const ADM_EV = {
  login: e => `Signed in${e.detail ? ' on ' + esc(e.detail) : ''}`, login_failed: e => e.detail ? 'Someone tried a username that doesn’t exist' : 'Wrong password', signup: () => 'Made an account', setup: () => 'Set up Lyceum',
  logout: () => 'Signed out', password: () => 'Changed their password', invite_new: () => 'Made a new invite code', claude_link: () => 'Made a Claude link', admin: e => esc(e.detail), gdrive: e => e.detail === 'connected' ? 'Connected Google Drive' : 'Disconnected Google Drive', error: e => `Server error: ${esc(e.detail)}`,
};
function admLog() {
  const f = ADM.log, list = ADM.data.events.filter(e => f === 'all' || (f === 'signin' ? /^(login|login_failed|signup|setup|logout|password)$/.test(e.kind) : f === 'errors' ? e.kind === 'error' : e.kind === 'admin')).slice(0, 80);
  const seg = `<div class="seg adm-seg">${[['all', 'All'], ['signin', 'Sign-ins'], ['admin', 'Admin'], ['errors', 'Errors']].map(([k, l]) => `<button class="${f === k ? 'on' : ''}" data-a="admLogF" data-v="${k}">${l}</button>`).join('')}</div>`;
  return `<section class="card adm-log"><div class="card-h"><h2>Log</h2>${seg}</div>${list.length ? `<div class="adm-evs">${list.map(e => `<div class="adm-ev ${e.kind === 'error' || e.kind === 'login_failed' ? 'bad' : ''}"><span class="faint adm-evt">${admTime(e.at)}</span><b>${esc(e.kind === 'error' ? 'Server' : !e.uid ? 'Unknown' : e.username.startsWith('#') ? 'Deleted account' : e.username)}</b><span>${(ADM_EV[e.kind] || (() => esc(e.kind)))(e)}</span></div>`).join('')}</div>` : `<p class="faint">Nothing here yet. New sign-ins, changes and errors show up as they happen.</p>`}</section>`;
}

function vAdmin() {
  if (!ME?.admin) return header('Admin') + `<div class="empty">${ic('info')}<b>Only the owner can see this</b></div>`;
  const head = header('Admin', 'Only you can see this', `<button class="btn" data-a="admRefresh">${ic('sync', 'sm')}Refresh</button>`);
  const d = ADM.data;
  if (!d) return head + (ADM.err ? `<div class="empty">${ic('info')}<b>${esc(ADM.err)}</b><div style="margin-top:12px"><button class="btn acc" data-a="admRefresh">Try again</button></div></div>` : `<div class="empty adm-wait">${ic('sync')}<b>Loading…</b></div>`);
  const U = d.users, now = Date.now(), act = (from) => new Set(d.activity.filter(r => r.day >= from && (r.opens || r.edits || r.claude)).map(r => r.uid)).size;
  const wk = K(addD(P(d.today), -6)), mo = K(addD(P(d.today), -29));
  const live = U.filter(u => now - u.lastSeen < 15 * 60e3).length, errs = d.events.filter(e => e.kind === 'error' && now - e.at < 7 * 864e5).length;
  const edits7 = d.activity.filter(r => r.day >= wk).reduce((t, r) => t + r.edits, 0);
  const stat = (label, val, note, cls = '') => `<div class="cstat ${cls}"><small>${label}</small><b class="num">${val}</b>${note ? `<span>${note}</span>` : ''}</div>`;
  const sorted = [...U].sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
  return head + `<div class="cstats">
     ${stat('Accounts', `${U.length}<small class="faint"> / ${d.max}</small>`, `${U.filter(u => now - u.created < 7 * 864e5).length} new this week`)}
     ${stat('Active today', act(d.today), live ? `${live} using it right now` : 'nobody right now')}
     ${stat('This week', act(wk), `${act(mo)} in the last 30 days`)}
     ${stat('Edits this week', edits7, `${d.totals.sessions} devices signed in`)}
   </div>
   ${admChart()}
   <section class="adm-accs"><div class="card-h adm-acch"><h2>Accounts</h2><button class="btn" data-a="inviteSheet">Invite</button></div><div class="adm-list">${sorted.map(admUser).join('')}</div></section>
   <div class="adm-two">
    ${admLog()}
    <section class="card adm-sys"><div class="card-h"><h2>System</h2></div><div class="adm-kvs col">
      <div class="adm-kv"><small>Notes and data</small><b class="num">${d.totals.dbBytes ? fmtBytes(d.totals.dbBytes) : '—'}</b><span class="faint">used of 5 GB</span></div>
      <div class="adm-kv"><small>Images and files</small><b class="num">${ADM.files ? fmtBytes(Object.values(ADM.files.per).reduce((t, x) => t + x.bytes, 0)) : '…'}</b><span class="faint">${ADM.files ? `used of 1 GB, ${admPlural(ADM.files.files, 'file')}${ADM.files.partial ? '+' : ''}` : ''}</span></div>
      <div class="adm-kv"><small>Synced items</small><b class="num">${d.totals.items}</b><span class="faint">all accounts</span></div>
      <div class="adm-kv"><small>Reminders</small><b class="num">${d.totals.reminders}</b><span class="faint">waiting, ${d.totals.sent} sent</span></div>
      <div class="adm-kv"><small>Notification devices</small><b class="num">${d.totals.push}</b></div>
      <div class="adm-kv ${errs ? 'bad' : ''}"><small>Server errors</small><b class="num">${errs}</b><span class="faint">last 7 days</span></div>
      <div class="adm-kv"><small>Invite code</small><b class="num">${esc(d.invite)}</b></div>
    </div><p class="faint adm-small">Days are counted in Melbourne time. Activity history started on 6 Dec 2026, so older days are empty.</p></section>
   </div>
   ${admDrive()}`;
}
/* Google Drive setup: friends' images, files and reports are saved in their own Drive. Swifty makes a free Google Cloud OAuth client once and pastes it here. */
function admDrive() {
  const g = ADM.gd; if (!g) return '';
  const n = ADM.data.users.filter(u => u.links.drive === 'on').length, friends = ADM.data.users.filter(u => !u.admin).length;
  const copy = (v, l) => `<div class="adm-gdrow"><small>${l}</small><code>${esc(v)}</code><button class="btn sm" data-a="admCopy" data-v="${esc(v)}">${ic('copy', 'sm')}Copy</button></div>`;
  return `<section class="card adm-gd" id="admGd"><div class="card-h"><h2>Google Drive for friends</h2>${g.set ? `<span class="chip">On · ${n} of ${friends} connected</span>` : `<span class="chip">Not set up</span>`}</div>
    <p class="muted adm-small" style="margin-top:0">${g.set ? 'Friends save their images, files and reports in their own Google Drive. Your account keeps using Lyceum’s storage.' : 'Until this is set up, friends’ files keep going to Lyceum’s storage. Once it is, they’re asked to connect Google Drive and their files go there.'}</p>
    ${copy(g.origin, 'Authorised JavaScript origin')}
    ${copy(g.redirect, 'Authorised redirect URI')}
    ${g.set ? `<div class="adm-gdrow"><small>Client ID</small><code>${esc(g.id)}</code><button class="btn sm danger" data-a="admGdClear">Remove</button></div>`
      : `<div class="adm-gdform"><input id="gdId" class="inp" autocomplete="off" placeholder="Client ID (….apps.googleusercontent.com)" aria-label="Client ID"><input id="gdSecret" class="inp" type="password" autocomplete="off" placeholder="Client secret (GOCSPX-…)" aria-label="Client secret"><button class="btn acc" data-a="admGdSave">Save</button></div>`}
  </section>`;
}
after.admin = () => { if (!ADM.data && !ADM.loading && !ADM.err) admLoad(true); };

Object.assign(A, {
  admCopy: el => { navigator.clipboard?.writeText(el.dataset.v).then(() => toast('Copied'), () => toast('Couldn’t copy')); },
  admGdSave: async () => {
    const id = $('#gdId')?.value.trim(), secret = $('#gdSecret')?.value.trim();
    if (!id || !secret) { toast('Paste both the Client ID and the secret'); return; }
    try { ADM.gd = { ...ADM.gd, ...(await api('admin/gdrive', { method: 'POST', body: { id, secret } })) }; render(); toast('Google Drive is on for friends'); } catch (e) { toast(e.message); }
  },
  admGdClear: () => openSheet(`<div class="sh-h"><h2>Turn off Google Drive?</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div><p class="muted">Friends’ new files go back to Lyceum’s storage, and images already in their Drive stop showing until you set it up again.</p><div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Keep</button><button class="btn danger" data-a="admGdClearGo">Turn off</button></div>`),
  admGdClearGo: async () => { closeSheet(); try { await api('admin/gdrive', { method: 'POST', body: { clear: true } }); ADM.gd = { ...ADM.gd, set: false, id: '' }; render(); } catch (e) { toast(e.message); } },
  admRefresh: () => { ADM.err = ''; admLoad(); },
  admMetric: el => { ADM.metric = el.dataset.v; render(); },
  admLogF: el => { ADM.log = el.dataset.v; render(); },
  admOpen: el => { const id = +el.dataset.id; ADM.open = ADM.open === id ? null : id; render(); },
  admSignout: async el => {
    const u = ADM.data.users.find(x => x.id === +el.dataset.id);
    try { const r = await api('admin/user', { method: 'POST', body: { id: u.id, action: 'signout' } }); toast(`Signed ${u.id === ME.uid ? 'out your other devices' : u.username + ' out'} (${admPlural(r.removed, 'device')})`); admLoad(true); } catch (e) { toast(e.message); }
  },
  admReset: el => {
    const u = ADM.data.users.find(x => x.id === +el.dataset.id);
    openSheet(`<div class="sh-h"><h2>Reset ${esc(u.username)}’s password?</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
     <p class="muted">Lyceum makes a new temporary password and signs ${esc(u.name || u.username)} out everywhere. Send it to them, then they can change it in Settings. Their things stay as they are.</p>
     <div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Cancel</button><button class="btn acc" data-a="admResetGo" data-id="${u.id}">Reset password</button></div>`);
  },
  admResetGo: async el => {
    const u = ADM.data.users.find(x => x.id === +el.dataset.id);
    try {
      const r = await api('admin/user', { method: 'POST', body: { id: u.id, action: 'reset' } });
      openSheet(`<div class="sh-h"><h2>New password for ${esc(u.username)}</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
       <p class="muted">This shows once. Copy it and send it to them.</p><div class="copyrow"><input class="inp num" id="admPw" value="${esc(r.password)}" readonly><button class="btn acc" data-a="admCopyPw">Copy</button></div>
       <div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Done</button></div>`);
      admLoad(true);
    } catch (e) { toast(e.message); }
  },
  admCopyPw: () => copyText($('#admPw').value, 'Password copied'),
  admDelete: el => {
    const u = ADM.data.users.find(x => x.id === +el.dataset.id);
    openSheet(`<div class="sh-h"><h2>Delete ${esc(u.username)}’s account?</h2><button class="iconbtn" data-a="closeSheet" aria-label="Close">${ic('x', 'sm')}</button></div>
     <p class="muted">This deletes their account and everything in it: notes, tasks, files and settings. It can’t be undone. Type <b>${esc(u.username)}</b> to confirm.</p>
     <div class="field"><input class="inp" id="admDel" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="${esc(u.username)}"></div>
     <div class="sh-foot"><span class="grow"></span><button class="btn" data-a="closeSheet">Cancel</button><button class="btn danger" data-a="admDeleteGo" data-id="${u.id}">Delete forever</button></div>`);
  },
  admDeleteGo: async el => {
    const u = ADM.data.users.find(x => x.id === +el.dataset.id), v = $('#admDel').value.trim().toLowerCase();
    if (v !== u.username) { toast('Type the username to confirm'); return; }
    try { await api('admin/user', { method: 'POST', body: { id: u.id, action: 'delete', confirm: v } }); closeSheet(); ADM.open = null; toast(`Deleted ${u.username}`); admLoad(true); } catch (e) { toast(e.message); }
  },
});
