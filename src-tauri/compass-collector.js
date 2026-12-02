/* Runs inside Lyceum's Compass window only. It sends nothing to Compass until a real signed-in Compass page
   has loaded (it checks the page's own Compass.organisationUserId, a local variable, never a request), and it
   never polls, never fills in or submits the sign-in form, and never retries. When Lyceum has asked for a sync, it
   reads your timetable, learning tasks, results and class teachers with the same read-only calls the Compass
   website uses, then hands them to Lyceum. It never changes anything on Compass and never sees your password.
   A normal sync is about 8 to 12 requests, one after another. The first sync also reads each class teacher's
   name and photo once (Lyceum remembers them, so later syncs skip that). It stops at the first refusal. */
(function () {
  if (window.top !== window || !/\.compass\.education$/i.test(location.hostname)) return;
  var T = window.__TAURI_INTERNALS__; if (!T) return;
  var invoke = function (cmd, args) { return T.invoke(cmd, args || {}); };
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var ymd = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var strip = function (h) { var d = document.createElement('div'); d.innerHTML = String(h == null ? '' : h); d.querySelectorAll('strike,s,del,script,style').forEach(function (x) { x.remove(); }); return (d.textContent || '').replace(/\s+/g, ' ').trim(); };
  var keys = function (o) { return o && typeof o === 'object' ? Object.keys(o).slice(0, 80) : []; };
  var MAX_REQ = 40, sent = 0, serverErrs = 0;
  async function req(path, body) {
    if (++sent > MAX_REQ) { var x = new Error('request limit'); x.no = true; throw x; }
    var url = path + (path.indexOf('?') >= 0 ? '&' : '?') + (path.indexOf('sessionstate=') >= 0 ? '' : 'sessionstate=readonly');
    var r = await fetch(url, body === undefined ? { credentials: 'include', headers: { accept: 'application/json' } }
      : { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json; charset=utf-8', accept: 'application/json' }, body: JSON.stringify(body || {}) });
    if (!r.ok || /login/i.test(r.url)) {
      var er = new Error(path.split('/').slice(-1)[0].split('?')[0] + ' answered ' + (/login/i.test(r.url) ? 'with the sign-in page' : r.status)); er.status = r.status;
      // 401, 429 or being sent to sign-in: Compass wants us to stop. 403 on the main parts: stop too (it may be Compass's bot check).
      // A 500 is Compass's own error for a request it can't answer: skip that part, but stop after 3 of them.
      if (r.status >= 500 && ++serverErrs >= 3) er.stop = true;
      er.stop = er.stop || r.status === 401 || r.status === 429 || /login/i.test(r.url);
      throw er;
    }
    var j = await r.json(); return j && j.d !== undefined ? j.d : j;
  }
  var svc = function (s, body) { return req('/Services/' + s, body); };
  // For the extras (teacher names, grade labels): "you can't see this" or a Compass error just skips that part.
  var soft = function (e) { if (e.stop) throw e; };
  // For the main parts (timetable, tasks): a refusal (403) stops the whole sync; a Compass error skips that part.
  var hard = function (e) { if (e.stop || e.status === 403) { e.stop = true; throw e; } };
  var progress = function (step, state, n) { try { invoke('compass_progress', { step: step, state: state, n: n == null ? null : n }); } catch (e) {} };
  var badge;
  var say = function (t) {
    if (!document.body) return;
    if (!badge) { badge = document.createElement('div'); badge.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;padding:10px 14px;border-radius:10px;background:#15131f;color:#ece9f7;font:13px/1.4 -apple-system,"Segoe UI",system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.3)'; document.body.appendChild(badge); }
    badge.textContent = 'Lyceum · ' + t;
  };
  var isLogin = function () { return /login/i.test(location.pathname) || !!document.querySelector('input[type=password]'); };

  // A small JPEG of a teacher's photo, so Lyceum can show it without signing in to Compass.
  async function photo(path) {
    if (!path || /default|placeholder|nophoto|blank/i.test(path)) return null;
    if (++sent > MAX_REQ) return null;
    try {
      var r = await fetch(new URL(path, location.origin).href, { credentials: 'include' }); if (!r.ok) return null;
      var b = await r.blob(); if (!/^image\//.test(b.type) || b.size < 600) return null;
      var bmp = await createImageBitmap(b), s = Math.min(bmp.width, bmp.height); if (s < 8) return null;
      var c = document.createElement('canvas'); c.width = c.height = 112;
      c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 3, s, s, 0, 0, 112, 112);
      // Compass's "no photo" picture is a flat grey silhouette: skip it so Lyceum shows its own grey placeholder
      var px = c.getContext('2d').getImageData(0, 0, 112, 112).data, sat = 0;
      for (var i = 0; i < px.length; i += 64) sat += Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]);
      if (sat / (px.length / 64) < 6) return null;
      return c.toDataURL('image/jpeg', 0.78);
    } catch (e) { return null; }
  }

  async function collect(known) {
    var out = { v: 2, school: location.hostname.split('.')[0], at: Date.now(), errors: [], shape: {} };
    var C = window.Compass || {};
    var uid = C.organisationUserId || null;
    if (!uid) throw new Error('not signed in');
    out.name = C.organisationUserFirstAndLastname || '';
    progress('account', 'done');

    // 1. Timetable: 2 weeks back, 10 weeks ahead
    var now = new Date(), from = new Date(now.getTime() - 14 * 864e5), to = new Date(now.getTime() + 70 * 864e5);
    progress('timetable', 'run'); say('reading your timetable…');
    try {
      var ev = await svc('Calendar.svc/GetCalendarEventsByUser?sessionstate=readonly&ExcludeNonRelevantPd=true', { userId: uid, homePage: true, activityId: null, locationId: null, staffIds: null, startDate: ymd(from), endDate: ymd(to), page: 1, start: 0, limit: 1500 });
      ev = ev || [];
      var cls = ev.find(function (e) { return e.activityType === 1; }) || ev[0];
      out.shape.event = keys(cls); out.shape.manager = keys(cls && (cls.managers || [])[0]);
      out.events = ev.map(function (e) {
        var att = {}; Object.keys(e).forEach(function (k) { if (/attend|roll|absen|present|inClass|running/i.test(k) && (typeof e[k] !== 'object' || e[k] === null)) att[k] = e[k]; });
        return { t: strip(e.title), l: strip(e.longTitleWithoutTime || e.longTitle), s: e.start, f: e.finish, a: !!e.allDay, k: e.activityType, c: e.backgroundColor || '',
          id: e.instanceId || e.activityId || '', act: e.activityId || null, subj: strip(e.subjectLongName || ''), p: e.period || null,
          rooms: (e.locations || []).map(function (l) { return strip(l.locationName || l.locationLongName || ''); }).filter(Boolean),
          staff: (e.managers || []).map(function (m) { return { id: m.managerUserID || m.managerUserId || null, code: m.managerImportIdentifier || '', cov: m.coveringUserID || m.coveringUserId || null, covCode: m.coveringImportIdentifier || '' }; }),
          att: Object.keys(att).length ? att : undefined };
      });
      progress('timetable', 'done', out.events.length);
    } catch (e) { hard(e); out.errors.push('timetable (' + e.message + ')'); progress('timetable', 'fail'); }

    // 2. Learning tasks. Compass keeps them per academic year, so read each relevant year, page by page.
    progress('tasks', 'run'); say('reading your learning tasks…');
    try {
      var groups = [];
      try {
        var g = await svc('ReferenceDataCache.svc/GetAllAcademicGroups?sessionstate=readonly&page=1&start=0&limit=100');
        out.shape.group = keys((g || [])[0]);
        var y = now.getFullYear(), yrs = new RegExp('\\b(' + (y - 1) + '|' + y + '|' + (y + 1) + ')\\b');
        groups = (g || []).filter(function (x) { return x && (x.isRelevant || yrs.test(x.name || '')); })
          .sort(function (a, b) { return (b.isRelevant ? 1 : 0) - (a.isRelevant ? 1 : 0) || String(b.name).localeCompare(String(a.name)); }).slice(0, 4);
        out.groups = groups.map(function (x) { return { id: x.id, n: x.name, rel: !!x.isRelevant }; });
      } catch (e) { soft(e); }
      if (!groups.length) groups = [{ id: null }];
      var seen = {}, raw = [];
      for (var gi = 0; gi < groups.length; gi++) {
        for (var page = 1, start = 0; page <= 5; page++, start += 100) {
          var body = { userId: uid, forceTaskId: 0, showHiddenTasks: false, page: page, start: start, limit: 100, sort: '[{"property":"dueDateTimestamp","direction":"DESC"}]' };
          if (groups[gi].id != null) body.academicGroupId = groups[gi].id;
          var lt;
          try { lt = await svc('LearningTasks.svc/GetAllLearningTasksByUserId', body); }
          catch (e) { hard(e); out.errors.push('learning tasks for ' + (groups[gi].name || 'this year') + ' (' + e.message + ')'); break; }
          var data = (lt && lt.data) || [];
          data.forEach(function (t) { if (!seen[t.id]) { seen[t.id] = 1; t.__g = groups[gi].name || ''; raw.push(t); } });
          progress('tasks', 'run', raw.length);
          if (data.length < 100 || start + data.length >= +(lt && lt.total || 0)) break;
        }
      }
      out.shape.task = keys(raw[0]); out.shape.student = keys(((raw[0] || {}).students || [])[0]); out.shape.item = keys(((raw[0] || {}).gradingItems || [])[0]);
      var cats = []; try { cats = await svc('LearningTasks.svc/GetAllTaskCategories', { page: 1, start: 0, limit: 200 }); } catch (e) { soft(e); }
      out.cats = (cats || []).map(function (c) { return { id: c.categoryId, n: c.categoryName, c: c.categoryColour }; });
      progress('tasks', 'done', raw.length);

      // 3. Results: grades that use a grading scheme ("Above expected level") need the scheme's labels
      progress('results', 'run'); say('reading your results…');
      var opts = {};
      var needs = raw.some(function (t) { return (t.students || []).some(function (s) { return (s.results || []).some(function (r) { return r.reportGradingSchemeOptionId; }); }); });
      if (needs) try {
        var sch = await svc('ReferenceDataCache.svc/GetGradingSchemesForLearningTasks?sessionstate=readonly&page=1&start=0&limit=1000');
        (sch || []).forEach(function (s) { (s.options || []).forEach(function (o) { opts[o.id] = o.displayValue || o.name || ''; }); });
      } catch (e) { soft(e); }
      var marked = 0;
      out.tasks = raw.map(function (t) {
        var st = (t.students || []).find(function (s) { return s.userId === uid; }) || (t.students || [])[0] || {};
        var res = (st.results || []).map(function (r) { var v = r.reportGradingSchemeOptionId && opts[r.reportGradingSchemeOptionId] ? opts[r.reportGradingSchemeOptionId] : r.result; return { id: r.taskGradingItemId, v: strip(v).slice(0, 500) }; }).filter(function (r) { return r.v; });
        if (res.length) marked++;
        return { id: t.id, n: strip(t.name), cls: strip(t.subjectName || t.activityName || ''), clsName: strip(t.activityName || ''), act: t.activityId || null, subjId: t.subjectId || null, yr: t.__g,
          cat: t.categoryId, due: t.dueDateTimestamp || st.dueDateTimestamp || null, made: t.createdTimestamp || null,
          st: st.submissionStatus, sub: st.submittedTimestamp || null, desc: strip(t.description).slice(0, 300),
          items: (t.gradingItems || []).map(function (g) { return { id: g.id, n: strip(g.name), m: g.measureUniqueId || '', cm: g.commentType != null || /comment/i.test(g.name || ''), o: g.ordinal || 0, p: !!g.isPrimaryGrade, max: typeof g.max === 'number' ? g.max : null }; }),
          res: res };
      });
      progress('results', 'done', marked);
    } catch (e) { hard(e); out.errors.push('learning tasks (' + e.message + ')'); progress('tasks', 'fail'); progress('results', 'fail'); }

    // 4. Attendance for each subject this year (the same summary the Compass attendance page shows)
    progress('attendance', 'run'); say('reading your attendance…');
    try {
      var jan = new Date(now.getFullYear(), 0, 1);
      var at = await svc('Attendance.svc/GetAttendanceSummary', { startDate: jan.toISOString(), endDate: now.toISOString(), studentStatus: '2', inClass: ['0', '1'], okClass: ['0', '1'], vce: ['0', '1'], schl: ['0', '1'], perspective: '1', totalWholeDayLimit: '0', totalPartialDayLimit: '0', userId: String(uid) });
      out.shape.attendance = keys((at || [])[0]);
      out.attendance = (at || []).filter(function (a) { return !a.uid || a.uid === uid; }).slice(0, 40).map(function (a) {
        return { sn: strip(a.sn || a.an || ''), p: a.p, c: a.counted, pa: a.pa || '', ta: a.ta, npa: a.npa, npu: a.npu, la: a.la, l: a.l, nc: a.notcounted };
      });
      progress('attendance', 'done', out.attendance.length);
    } catch (e) { soft(e); out.errors.push('attendance (' + e.message + ')'); progress('attendance', 'fail'); }

    // 5. Your class teachers (not relief teachers), then each new one's name and photo, once
    progress('teachers', 'run'); say('reading your classes and teachers…');
    try {
      var ct = await svc('Communications.svc/GetClassTeacherDetailsByStudent', { userId: uid });
      out.shape.classTeacher = keys((ct || [])[0]);
      out.classes = (ct || []).map(function (c) { return { n: strip(c.subjectName || c.name || ''), ids: (c.ids || c.teacherIds || []).filter(function (x) { return typeof x === 'number'; }) }; }).filter(function (c) { return c.n; });
      var ids = []; out.classes.forEach(function (c) { c.ids.forEach(function (i) { if (ids.indexOf(i) < 0) ids.push(i); }); });
      var codes = {}; (out.events || []).forEach(function (e) { (e.staff || []).forEach(function (m) { if (m.id && m.code) codes[m.id] = m.code; }); });
      out.teachers = {};
      var todo = ids.filter(function (i) { return (known || []).indexOf(i) < 0; }).slice(0, 10);
      progress('teachers', 'done', ids.length);
      if (todo.length) {
        progress('photos', 'run', 0);
        for (var k = 0; k < todo.length; k++) {
          var u;
          try { u = await svc('User.svc/GetUserDetailsBlobByUserId', { targetUserId: todo[k] }); } catch (e) { soft(e); out.errors.push('teacher photos (' + e.message + ')'); break; } // not allowed for students at this school: stop asking
          if (k === 0) out.shape.user = keys(u);
          var full = strip((u && (u.userPreferredName ? u.userPreferredName + ' ' + (u.userPreferredLastName || u.userLastName || '') : u.userFullName)) || '');
          out.teachers[todo[k]] = { n: full, code: codes[todo[k]] || (u && u.userDisplayCode) || '', photo: await photo(u && u.userPhotoPath), at: Date.now() };
          progress('photos', 'run', k + 1);
        }
        progress('photos', 'done', Object.keys(out.teachers).length);
      } else progress('photos', 'done', 0);
    } catch (e) { soft(e); out.errors.push('teachers (' + e.message + ')'); progress('teachers', 'fail'); progress('photos', 'fail'); }
    return out;
  }

  var locked = function () { return /account is locked|too many (failed|attempts)/i.test(document.body ? document.body.innerText : ''); };
  async function start() {
    // Lyceum never fills in or submits the sign-in form. If Compass shows a lock, tell Lyceum to back off.
    if (locked()) { var l = await invoke('compass_should_sync'); if (l === true || (l && l.go)) invoke('compass_done', { payload: { locked: true, at: Date.now() } }); invoke('compass_login'); return; }
    if (isLogin()) { invoke('compass_login'); return; }
    // wait for Compass to finish loading who you are
    for (var i = 0; i < 40 && !(window.Compass && window.Compass.organisationUserId); i++) await new Promise(function (r) { setTimeout(r, 250); });
    if (!(window.Compass && window.Compass.organisationUserId)) { if (isLogin() || /^\/?$/.test(location.pathname)) invoke('compass_login'); return; }
    var go = await invoke('compass_should_sync');
    if (!(go === true || (go && go.go))) return;
    say('syncing…');
    try {
      var out = await collect((go && go.known) || []);
      say('done');
      await invoke('compass_done', { payload: out });
    } catch (e) {
      if (String(e && e.message) === 'not signed in') invoke('compass_login');
      else if (e && e.stop) { say('Compass said no (' + (e.message || '') + '), pausing for a day'); invoke('compass_done', { payload: { denied: true, at: Date.now(), why: String(e.message || '') } }); }
      else { say('couldn’t sync: ' + (e && e.message || e)); invoke('compass_done', { payload: { failed: true, at: Date.now(), why: String(e && e.message || e) } }); }
    }
    setTimeout(function () { if (badge) badge.remove(); badge = null; }, 2500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
