/* Runs inside Lyceum's Compass window only. It sends nothing to Compass until a real signed-in Compass page
   has loaded (it checks the page's own Compass.organisationUserId, a local variable, never a request), and it
   never polls, never fills in or submits the sign-in form, and never retries. When Lyceum has asked for a sync, it reads your timetable
   and learning tasks with the same read-only calls the Compass website uses, then hands them to Lyceum.
   It never changes anything on Compass and never sees your password. About 4 requests per sync, and it stops at the first refusal. */
(function () {
  if (window.top !== window || !/\.compass\.education$/i.test(location.hostname)) return;
  var T = window.__TAURI_INTERNALS__; if (!T) return;
  var invoke = function (cmd, args) { return T.invoke(cmd, args || {}); };
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var ymd = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var strip = function (h) { var d = document.createElement('div'); d.innerHTML = String(h || ''); d.querySelectorAll('strike,s,del,script,style').forEach(function (x) { x.remove(); }); return (d.textContent || '').replace(/\s+/g, ' ').trim(); };
  var call = async function (svc, body) {
    var r = await fetch('/Services/' + svc + (svc.indexOf('?') >= 0 ? '&' : '?') + 'sessionstate=readonly', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json; charset=utf-8', accept: 'application/json' }, body: JSON.stringify(body || {}) });
    if (!r.ok) { var er = new Error(svc.split('/')[0] + ' answered ' + r.status); er.stop = r.status === 401 || r.status === 403 || r.status === 429 || r.status >= 500; throw er; }
    return (await r.json()).d;
  };
  var badge;
  var say = function (t) {
    if (!document.body) return;
    if (!badge) { badge = document.createElement('div'); badge.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;padding:10px 14px;border-radius:10px;background:#15131f;color:#ece9f7;font:13px/1.4 -apple-system,"Segoe UI",system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.3)'; document.body.appendChild(badge); }
    badge.textContent = 'Lyceum · ' + t;
  };
  var isLogin = function () { return /login/i.test(location.pathname) || !!document.querySelector('input[type=password]'); };

  async function collect() {
    var out = { v: 1, school: location.hostname.split('.')[0], at: Date.now(), errors: [] };
    var C = window.Compass || {};
    var uid = C.organisationUserId || null;
    if (!uid) throw new Error('not signed in');
    out.name = C.organisationUserFirstAndLastname || '';
    var now = new Date(), from = new Date(now.getTime() - 14 * 864e5), to = new Date(now.getTime() + 70 * 864e5);
    try {
      say('reading your timetable…');
      var ev = await call('Calendar.svc/GetCalendarEventsByUser', { userId: uid, homePage: true, activityId: null, locationId: null, staffIds: null, startDate: ymd(from), endDate: ymd(to), page: 1, start: 0, limit: 1500 });
      out.events = (ev || []).map(function (e) { return { t: strip(e.title), l: strip(e.longTitleWithoutTime || e.longTitle), s: e.start, f: e.finish, a: !!e.allDay, k: e.activityType, c: e.backgroundColor || '', id: e.instanceId || e.activityId || '' }; });
    } catch (e) { if (e.stop) throw e; out.errors.push('timetable'); }
    try {
      say('reading your learning tasks…');
      var lt = await call('LearningTasks.svc/GetAllLearningTasksByUserId', { userId: uid, forceTaskId: 0, page: 1, start: 0, limit: 300, sort: '[{"property":"dueDateTimestamp","direction":"DESC"}]' });
      var cats = []; try { cats = await call('LearningTasks.svc/GetAllTaskCategories', { page: 1, start: 0, limit: 200 }); } catch (e) { if (e.stop) throw e; }
      out.cats = (cats || []).map(function (c) { return { id: c.categoryId, n: c.categoryName, c: c.categoryColour }; });
      out.tasks = ((lt && lt.data) || []).map(function (t) {
        var st = (t.students || [])[0] || {};
        return { id: t.id, n: strip(t.name), cls: strip(t.activityName), act: t.activityId, cat: t.categoryId, due: st.dueDateTimestamp || t.dueDateTimestamp || null, made: t.createdTimestamp || null,
          st: st.submissionStatus, sub: st.submittedTimestamp || null, desc: strip(t.description).slice(0, 300),
          items: (t.gradingItems || []).map(function (g) { return { id: g.id, n: strip(g.name), m: g.measureUniqueId || '', cm: g.commentType != null, o: g.ordinal || 0 }; }),
          res: (st.results || []).filter(function (r) { return r.result != null && String(r.result).trim() !== ''; }).map(function (r) { return { id: r.taskGradingItemId, v: strip(r.result).slice(0, 600) }; }) };
      });
    } catch (e) { if (e.stop) throw e; out.errors.push('learning tasks'); }
    return out;
  }

  var locked = function () { return /account is locked|too many (failed|attempts)/i.test(document.body ? document.body.innerText : ''); };
  async function start() {
    // Lyceum never fills in or submits the sign-in form. If Compass shows a lock, tell Lyceum to back off.
    if (locked()) { if (await invoke('compass_should_sync')) invoke('compass_done', { payload: { locked: true, at: Date.now() } }); invoke('compass_login'); return; }
    if (isLogin()) { invoke('compass_login'); return; }
    // wait for Compass to finish loading who you are
    for (var i = 0; i < 40 && !(window.Compass && window.Compass.organisationUserId); i++) await new Promise(function (r) { setTimeout(r, 250); });
    if (!(window.Compass && window.Compass.organisationUserId)) { if (isLogin() || /^\/?$/.test(location.pathname)) invoke('compass_login'); return; }
    if (!(await invoke('compass_should_sync'))) return;
    say('syncing…');
    try {
      var out = await collect();
      say('done');
      await invoke('compass_done', { payload: out });
    } catch (e) {
      if (String(e && e.message) === 'not signed in') invoke('compass_login');
      else if (e && e.stop) { say('Compass said no, pausing for a day'); invoke('compass_done', { payload: { denied: true, at: Date.now() } }); }
      else say('couldn’t sync: ' + (e && e.message || e));
    }
    setTimeout(function () { if (badge) badge.remove(); badge = null; }, 2500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
