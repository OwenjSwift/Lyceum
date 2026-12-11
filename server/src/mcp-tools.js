const uid = () => crypto.randomUUID().replace(/-/g, "").slice(0, 12);
const todayIn = (tz) => {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
  catch { return new Date().toISOString().slice(0, 10); }
};

function findSubject(subjects, q) {
  if (!q) return null;
  const s = String(q).trim().toLowerCase();
  return subjects.find((x) => x.id === q) ||
    subjects.find((x) => (x.name || "").toLowerCase() === s) ||
    subjects.find((x) => (x.name || "").toLowerCase().startsWith(s)) ||
    subjects.find((x) => (x.name || "").toLowerCase().includes(s) || s.includes((x.name || "").toLowerCase())) || null;
}
const subjectName = (subjects, id) => subjects.find((s) => s.id === id)?.name ?? "General";

// Very small HTML -> Markdown fallback, used when a page has no saved text version.
function htmlToText(html) {
  return String(html || "")
    .replace(/<h1[^>]*>/gi, "\n# ").replace(/<h2[^>]*>/gi, "\n## ").replace(/<h3[^>]*>/gi, "\n### ")
    .replace(/<li[^>]*>/gi, "\n- ").replace(/<(p|div|blockquote|pre|br)[^>]*>/gi, "\n")
    .replace(/<\/?(b|strong)>/gi, "**").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n").trim();
}
const pageText = (p) => (p.text && String(p.text).trim()) || htmlToText(p.html);
// Images attached to a page (figure.att.img with data-path), in page order, so read_note can show them to Claude.
function pageImages(p) {
  const out = [];
  for (const m of String(p.html || "").matchAll(/<figure\b[^>]*>/gi)) {
    const tag = m[0], cls = (tag.match(/class="([^"]*)"/i) || [])[1] || "";
    if (!/\batt\b/.test(cls) || !/\bimg\b/.test(cls)) continue;
    const path = (tag.match(/data-path="([^"]*)"/i) || [])[1];
    const name = (tag.match(/data-name="([^"]*)"/i) || [])[1] || "image";
    const un = (x) => x.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
    if (path) out.push({ path: un(path), name: un(name), page: p.title || "Untitled" });
  }
  return out;
}

// Markdown -> the HTML the Lyceum editor uses (headings, nested bullets, numbers, to-dos, quotes, code, bold/italic).
function mdToHtml(md) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = (s) => esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/__(.+?)__/g, "<b>$1</b>")
    .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, "$1<i>$2</i>").replace(/`([^`]+)`/g, "<code>$1</code>");
  const lines = String(md || "").replace(/\r/g, "").split("\n");
  let out = "", i = 0;
  const listRe = /^(\s*)([-*+]|\d+[.)])\s+(\[( |x|X)\]\s+)?(.*)$/;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (/^```/.test(line)) {
      const buf = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++; out += `<pre>${esc(buf.join("\n"))}</pre>`; continue;
    }
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) { out += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; i++; continue; }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) { out += "<hr>"; i++; continue; }
    if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ""));
      out += `<blockquote>${inline(buf.join(" "))}</blockquote>`; continue;
    }
    if (listRe.test(line)) {
      const items = [];
      while (i < lines.length && listRe.test(lines[i])) {
        const m = lines[i].match(listRe);
        items.push({ depth: Math.floor(m[1].replace(/\t/g, "  ").length / 2), ordered: /\d/.test(m[2]), todo: !!m[3], done: /x/i.test(m[4] || ""), text: m[5] });
        i++;
      }
      const build = (start, depth) => {
        const first = items[start];
        const tag = first.ordered ? "ol" : "ul";
        let html = `<${tag}${first.todo ? ' class="todo"' : ""}>`;
        let j = start;
        while (j < items.length && items[j].depth >= depth) {
          if (items[j].depth > depth) { const [sub, nj] = build(j, items[j].depth); html = html.replace(/<\/li>$/, sub + "</li>"); j = nj; continue; }
          html += `<li${items[j].done ? ' class="done"' : ""}>${inline(items[j].text)}</li>`; j++;
        }
        return [html + `</${tag}>`, j];
      };
      let j = 0;
      while (j < items.length) { const [h2, nj] = build(j, items[j].depth); out += h2; j = nj; }
      continue;
    }
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|```|>|(-{3,}|\*{3,})\s*$)/.test(lines[i]) && !listRe.test(lines[i])) buf.push(lines[i++]);
    out += `<p>${inline(buf.join(" "))}</p>`;
  }
  return out || "<p><br></p>";
}

const TOOLS = [
  { name: "list_subjects", description: "List the student's subjects, with how many note pages, open tasks and upcoming exams each has.", inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: true } },
  { name: "list_notes", description: "List note pages (id, title, subject, parent page). Pages nest like Notion, e.g. Business > AOS 1 > Stakeholders.", inputSchema: { type: "object", properties: { subject: { type: "string", description: "Subject name or id. Leave out for all subjects." } } }, annotations: { readOnlyHint: true } },
  { name: "read_note", description: "Read a note page as Markdown, with the images in it (photos, diagrams, screenshots; up to 8). Give page_id (from list_notes) or a title. Set include_subpages to also read the pages nested under it. Set include_images to false for text only.", inputSchema: { type: "object", properties: { page_id: { type: "string" }, title: { type: "string" }, include_subpages: { type: "boolean" }, include_images: { type: "boolean", description: "Default true." } } }, annotations: { readOnlyHint: true } },
  { name: "read_subject_notes", description: "Read every note page for one subject as Markdown, in tree order. Good for making a whole-subject quiz.", inputSchema: { type: "object", properties: { subject: { type: "string" } }, required: ["subject"] }, annotations: { readOnlyHint: true } },
  { name: "search_notes", description: "Search all notes for words or a phrase. Returns matching pages with a short snippet.", inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] }, annotations: { readOnlyHint: true } },
  { name: "list_tasks", description: "List homework and tasks with due dates. Today's date for the student is included.", inputSchema: { type: "object", properties: { include_done: { type: "boolean" } } }, annotations: { readOnlyHint: true } },
  { name: "list_exams", description: "List upcoming exams, SACs and tests with dates and days to go.", inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: true } },
  { name: "list_study_sets", description: "List flashcard sets and quizzes already in Lyceum, with how many cards are learnt or still being learnt. Set include_cards to see the cards the student is still learning.", inputSchema: { type: "object", properties: { subject: { type: "string" }, include_cards: { type: "boolean" } } }, annotations: { readOnlyHint: true } },
  { name: "create_flashcards", description: "Add a flashcard set to Lyceum. It appears under Revise for that subject. Keep fronts short (a term or question) and backs clear (one to three sentences).", inputSchema: { type: "object", properties: { subject: { type: "string", description: "Subject name or id" }, title: { type: "string" }, page_id: { type: "string", description: "Optional note page this set is about" }, cards: { type: "array", items: { type: "object", properties: { front: { type: "string" }, back: { type: "string" } }, required: ["front", "back"] } } }, required: ["subject", "title", "cards"] } },
  { name: "create_quiz", description: "Add a quiz to Lyceum. Mix multiple choice (4 choices, answer_index from 0) and written questions (give a model answer). It appears under Revise for that subject.", inputSchema: { type: "object", properties: { subject: { type: "string" }, title: { type: "string" }, page_id: { type: "string" }, questions: { type: "array", items: { type: "object", properties: { type: { type: "string", enum: ["multiple_choice", "written"] }, question: { type: "string" }, choices: { type: "array", items: { type: "string" } }, answer_index: { type: "integer" }, answer: { type: "string", description: "Model answer (written) or a short explanation of the right choice" }, explanation: { type: "string" } }, required: ["type", "question"] } } }, required: ["subject", "title", "questions"] } },
  { name: "add_task", description: "Add a homework or revision task. due is a date like 2026-12-03.", inputSchema: { type: "object", properties: { title: { type: "string" }, subject: { type: "string" }, due: { type: "string" }, type: { type: "string", enum: ["Homework", "Assignment", "Revision", "Other"] }, plan: { type: "string", enum: ["tonight", "tomorrow", "weekend", "nextweek"], description: "When the student plans to do it" }, notes: { type: "string" } }, required: ["title", "due"] } },
  { name: "add_exam", description: "Add an exam, SAC, test or oral with its date (YYYY-MM-DD) and optional start time (HH:MM).", inputSchema: { type: "object", properties: { title: { type: "string" }, subject: { type: "string" }, date: { type: "string" }, time: { type: "string" }, kind: { type: "string", enum: ["SAC", "Test", "Exam", "Oral"] } }, required: ["title", "date"] } },
  { name: "create_note", description: "Write a new note page in Markdown (headings, nested bullets with two-space indents, numbered lists, - [ ] to-dos, > quotes, **bold**). Optionally nest it under parent_id.", inputSchema: { type: "object", properties: { subject: { type: "string" }, title: { type: "string" }, markdown: { type: "string" }, parent_id: { type: "string" } }, required: ["subject", "title", "markdown"] } },
];

async function callTool(st, name, a) {
  const settings = await st.settings();
  const tz = settings.tz || "Australia/Melbourne";
  const today = todayIn(tz);
  const subjects = await st.all("subject");
  const needSubject = (q) => {
    const s = findSubject(subjects, q);
    if (!s) throw new Error(`No subject called "${q}". Subjects: ${subjects.map((x) => x.name).join(", ") || "none yet"}.`);
    return s;
  };
  switch (name) {
    case "list_subjects": {
      const [pages, tasks, exams] = await Promise.all([st.all("page"), st.all("task"), st.all("exam")]);
      return JSON.stringify({ today, subjects: subjects.map((s) => ({ id: s.id, name: s.name, pages: pages.filter((p) => p.sub === s.id).length, open_tasks: tasks.filter((t) => t.sub === s.id && !t.done).length, upcoming_exams: exams.filter((e) => e.sub === s.id && e.date >= today).length })) }, null, 1);
    }
    case "list_notes": {
      let pages = await st.all("page");
      if (a.subject) { const s = needSubject(a.subject); pages = pages.filter((p) => p.sub === s.id); }
      return JSON.stringify(pages.map((p) => ({ id: p.id, title: p.title || "Untitled", subject: subjectName(subjects, p.sub), parent_id: p.parent || null, updated: p.updated ? new Date(p.updated).toISOString() : null })), null, 1);
    }
    case "read_note": {
      const pages = await st.all("page");
      let p = a.page_id ? pages.find((x) => x.id === a.page_id) : null;
      if (!p && a.title) { const q = String(a.title).toLowerCase(); p = pages.find((x) => (x.title || "").toLowerCase() === q) || pages.find((x) => (x.title || "").toLowerCase().includes(q)); }
      if (!p) throw new Error("Couldn't find that page. Use list_notes to see page ids.");
      const parts = [`# ${p.title || "Untitled"}\n(Subject: ${subjectName(subjects, p.sub)}, page id ${p.id})\n\n${pageText(p)}`], read = [p];
      if (a.include_subpages) {
        const walk = (id, depth) => pages.filter((x) => x.parent === id).forEach((k) => { parts.push(`${"#".repeat(Math.min(depth + 1, 4))} ${k.title || "Untitled"}\n(page id ${k.id})\n\n${pageText(k)}`); read.push(k); walk(k.id, depth + 1); });
        walk(p.id, 1);
      }
      const text = parts.join("\n\n---\n\n").slice(0, 80000);
      const images = a.include_images === false ? [] : read.flatMap(pageImages);
      return images.length ? { text, images } : text;
    }
    case "read_subject_notes": {
      const s = needSubject(a.subject);
      const pages = (await st.all("page")).filter((p) => p.sub === s.id);
      const parts = [];
      const walk = (parent, depth) => pages.filter((x) => (x.parent || null) === parent).forEach((k) => { parts.push(`${"#".repeat(Math.min(depth, 4))} ${k.title || "Untitled"}\n(page id ${k.id})\n\n${pageText(k)}`); walk(k.id, depth + 1); });
      walk(null, 1);
      return parts.length ? `Notes for ${s.name}\n\n` + parts.join("\n\n---\n\n").slice(0, 120000) : `${s.name} has no notes yet.`;
    }
    case "search_notes": {
      const q = String(a.query || "").toLowerCase().trim();
      if (!q) throw new Error("Give some words to search for.");
      const pages = await st.all("page");
      const hits = pages.map((p) => { const t = pageText(p); const i = t.toLowerCase().indexOf(q); const inTitle = (p.title || "").toLowerCase().includes(q); return (i >= 0 || inTitle) ? { id: p.id, title: p.title || "Untitled", subject: subjectName(subjects, p.sub), snippet: i >= 0 ? t.slice(Math.max(0, i - 80), i + 160).replace(/\s+/g, " ") : t.slice(0, 160) } : null; }).filter(Boolean);
      return hits.length ? JSON.stringify(hits.slice(0, 30), null, 1) : "No matches.";
    }
    case "list_tasks": {
      let tasks = await st.all("task");
      if (!a.include_done) tasks = tasks.filter((t) => !t.done);
      tasks.sort((x, y) => String(x.due).localeCompare(String(y.due)));
      return JSON.stringify({ today, tasks: tasks.map((t) => ({ id: t.id, title: t.title, subject: subjectName(subjects, t.sub), type: t.type, due: t.due, plan: t.plan || null, done: !!t.done, notes: t.notes || undefined })) }, null, 1);
    }
    case "list_exams": {
      const exams = (await st.all("exam")).filter((e) => e.date >= today).sort((x, y) => x.date.localeCompare(y.date));
      const days = (d) => Math.round((Date.parse(d) - Date.parse(today)) / 864e5);
      return JSON.stringify({ today, exams: exams.map((e) => ({ id: e.id, title: e.title, kind: e.kind, subject: subjectName(subjects, e.sub), date: e.date, time: e.time, days_to_go: days(e.date) })) }, null, 1);
    }
    case "list_study_sets": {
      let decks = await st.all("deck");
      if (a.subject) { const s = needSubject(a.subject); decks = decks.filter((d) => d.sub === s.id); }
      const state = (await st.one("cardstate"))?.map ?? {};
      return JSON.stringify(decks.map((d) => {
        const cards = d.cards || [];
        const out = { id: d.id, title: d.title, type: d.type, subject: subjectName(subjects, d.sub), made_by: d.source || "student", created: d.created ? new Date(d.created).toISOString().slice(0, 10) : undefined };
        if (d.type === "flashcards") {
          out.cards = cards.length; out.learnt = cards.filter((c) => state[c.id] === "learnt").length; out.still_learning = cards.filter((c) => state[c.id] === "learning").length;
          if (a.include_cards) out.still_learning_cards = cards.filter((c) => state[c.id] !== "learnt").map((c) => ({ front: c.f, back: c.b, status: state[c.id] || "new" }));
        } else { out.questions = (d.questions || []).length; if (d.lastScore) out.last_score = d.lastScore; }
        return out;
      }), null, 1);
    }
    case "create_flashcards": {
      const s = needSubject(a.subject);
      const cards = (Array.isArray(a.cards) ? a.cards : []).filter((c) => c && c.front && c.back).slice(0, 200)
        .map((c) => ({ id: "k" + uid(), f: String(c.front).slice(0, 300), b: String(c.back).slice(0, 1200) }));
      if (!cards.length) throw new Error("Give at least one card with a front and a back.");
      const deck = { id: "d" + uid(), sub: s.id, page: a.page_id || null, title: String(a.title || `${s.name} flashcards`).slice(0, 120), type: "flashcards", source: "claude", created: Date.now(), updated: Date.now(), cards };
      await st.put("deck", deck);
      return `Added "${deck.title}" with ${cards.length} flashcards to ${s.name}. The student can open it from Revise in Lyceum.`;
    }
    case "create_quiz": {
      const s = needSubject(a.subject);
      const qs = (Array.isArray(a.questions) ? a.questions : []).filter((q) => q && q.question).slice(0, 100).map((q) => {
        const mc = q.type === "multiple_choice" && Array.isArray(q.choices) && q.choices.length >= 2;
        return mc
          ? { id: "q" + uid(), t: "mc", q: String(q.question), opts: q.choices.map((c) => String(c)).slice(0, 6), ans: Math.max(0, Math.min(Number(q.answer_index ?? 0), q.choices.length - 1)), a: String(q.answer || ""), why: String(q.explanation || "") }
          : { id: "q" + uid(), t: "written", q: String(q.question), a: String(q.answer || ""), why: String(q.explanation || "") };
      });
      if (!qs.length) throw new Error("Give at least one question.");
      const deck = { id: "d" + uid(), sub: s.id, page: a.page_id || null, title: String(a.title || `${s.name} quiz`).slice(0, 120), type: "quiz", source: "claude", created: Date.now(), updated: Date.now(), questions: qs };
      await st.put("deck", deck);
      return `Added the quiz "${deck.title}" with ${qs.length} questions to ${s.name}. It's under Revise in Lyceum.`;
    }
    case "add_task": {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(a.due || ""))) throw new Error("due must look like 2026-12-03.");
      const s = a.subject ? needSubject(a.subject) : subjects[0];
      const t = { id: "t" + uid(), title: String(a.title).slice(0, 200), sub: s?.id || "", type: a.type || "Homework", due: a.due, plan: a.plan || null, notes: a.notes || "", done: false, created: Date.now(), updated: Date.now(), source: "claude" };
      await st.put("task", t);
      return `Added "${t.title}" (${s?.name || "General"}), due ${t.due}.`;
    }
    case "add_exam": {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(a.date || ""))) throw new Error("date must look like 2026-12-03.");
      const s = a.subject ? needSubject(a.subject) : subjects[0];
      const time = /^\d{1,2}:\d{2}$/.test(String(a.time || "")) ? String(a.time).replace(/^0(\d)/, "$1") : "9:00";
      const e = { id: "e" + uid(), title: String(a.title).slice(0, 200), sub: s?.id || "", kind: a.kind || "Test", date: a.date, time, updated: Date.now() };
      await st.put("exam", e);
      return `Added ${e.kind} "${e.title}" on ${e.date} at ${e.time}.`;
    }
    case "create_note": {
      const s = needSubject(a.subject);
      const page = { id: "p" + uid(), sub: s.id, parent: a.parent_id || null, title: String(a.title).slice(0, 200), html: mdToHtml(a.markdown), text: String(a.markdown || ""), updated: Date.now(), source: "claude" };
      await st.put("page", page);
      return `Wrote the page "${page.title}" in ${s.name} (page id ${page.id}).`;
    }
  }
  throw new Error(`Unknown tool ${name}`);
}

