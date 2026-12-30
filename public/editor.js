const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const say = (t, bad) => { $("msg").textContent = t; $("msg").classList.toggle("bad", !!bad); };
const day = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
let issues = [], cur = null, dirty = false, building = false;

async function api(path, method = "GET", data) {
  let r;
  try { r = await fetch(path, { method, ...(data ? { headers: { "content-type": "application/json" }, body: JSON.stringify(data) } : {}) }); }
  catch { throw new Error("The connection dropped. Please try again."); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== "/api/session") show("login");
  if (!r.ok) throw new Error(j.error || "Something went wrong. Please try again.");
  return j;
}
function show(view) {
  for (const v of ["login", "home", "edit"]) $(v).hidden = v !== view;
  $("out").hidden = view === "login";
  $("top").textContent = view === "edit" ? "Edit issue" : "Editor's desk";
  if (view === "login") $("pw").focus();
}

function drawList() {
  $("list").replaceChildren(...issues.map((i) => {
    const open = el("button", { className: "btn ghost sm", type: "button", textContent: "Open" });
    open.setAttribute("aria-label", `Open ${i.title}`);
    open.onclick = () => openIssue(i);
    return el("li", {}, el("div", {}, el("b", { textContent: i.title }), el("span", { textContent: `${day(i.date)}, ${i.published ? "published" : "draft"}` })), open);
  }));
  if (!issues.length) $("list").append(el("li", { textContent: "No issues yet. Build the first one below." }));
}
async function load() {
  const d = await api("/api/issues");
  issues = d.issues;
  $("topics").value = d.settings.topics.join("\n");
  $("publishers").value = d.settings.publishers.join("\n");
  drawList();
}

const parts = [
  ["headline", "Headline", "w6"], ["figure", "Key number", "w2"], ["figureLabel", "What the number measures", "w4"],
  ["finding", "Finding", "w6", 3], ["classroom", "Try it in class", "w3", 3], ["caveat", "Keep in mind", "w3", 3],
  ["source", "Source", "w4"], ["date", "Source date", "w2"], ["url", "Link", "w6"],
];
function openIssue(i, note = "") {
  cur = structuredClone(i); dirty = false;
  $("title").value = cur.title; $("date").value = cur.date; $("intro").value = cur.intro;
  $("todo").replaceChildren();
  show("edit"); drawItems(); drawActions(); say(note); scrollTo(0, 0); $("top").focus();
}
const touch = () => { dirty = true; };
for (const k of ["title", "date", "intro"]) $(k).oninput = (e) => { cur[k] = e.target.value; touch(); };

function drawItems() {
  $("items").replaceChildren(...cur.items.map((x, n) => {
    const b = (label, name, fn, off) => { const t = el("button", { className: "btn ghost sm", type: "button", textContent: label, disabled: !!off, onclick: fn }); t.setAttribute("aria-label", `${name} finding ${n + 1}`); return t; };
    const move = (to) => () => { cur.items.splice(to, 0, cur.items.splice(n, 1)[0]); touch(); drawItems(); };
    const li = el("li", {}, el("h3", {}, `Finding ${n + 1}`, el("span", {},
      b("Up", "Move up", move(n - 1), n === 0), b("Down", "Move down", move(n + 1), n === cur.items.length - 1),
      b("Remove", "Remove", () => { cur.items.splice(n, 1); touch(); drawItems(); }))));
    if (x.check) {
      const box = el("input", { type: "checkbox", onchange: (e) => { x.check = !e.target.checked; touch(); } });
      li.append(el("div", { className: "checked" },
        el("p", { textContent: "This link did not appear in the search results. Open it and make sure it says what the finding says." }),
        el("label", {}, box, "I opened this link and it matches")));
    }
    for (const [k, label, w, rows] of parts) {
      const id = `f${n}-${k}`, f = el(rows ? "textarea" : "input", { id, value: x[k] || "", oninput: (e) => { x[k] = e.target.value; touch(); } });
      if (rows) f.rows = rows;
      const box = el("div", { className: w }, el("label", { htmlFor: id, textContent: label }), f);
      if (k === "url" && /^https:/.test(x.url)) box.append(el("a", { href: x.url, target: "_blank", rel: "noopener", textContent: "Open this link" }));
      li.append(box);
    }
    return li;
  }));
}
$("add").onclick = () => { cur.items.push({}); touch(); drawItems(); $(`f${cur.items.length - 1}-headline`).focus(); };

function drawActions() {
  const b = (t, fn, solid) => el("button", { className: "btn " + (solid ? "solid" : "ghost"), type: "button", textContent: t, onclick: fn });
  const a = [b("Back", back)];
  if (cur.published) a.push(b("Update live issue", () => save(true), 1), b("Take down", () => save(false)));
  else a.push(b("Publish", () => save(true), 1), b("Save draft", () => save(false)));
  a.push(b("Copy as newsletter", copy));
  if (cur.published) a.push(el("a", { className: "btn ghost", href: "/issue/" + cur.id, target: "_blank", rel: "noopener", textContent: "View" }));
  else a.push(b("Delete draft", remove));
  $("actions").replaceChildren(...a);
}
function back() {
  if (dirty && !confirm("Leave without saving your changes?")) return;
  dirty = false; show("home"); drawList(); say("");
}
async function save(publish) {
  const was = cur.published; $("todo").replaceChildren(); say("Saving…");
  try {
    const { issue } = await api("/api/issues", "PUT", { issue: cur, published: publish });
    const at = issues.findIndex((i) => i.id === issue.id);
    at < 0 ? issues.unshift(issue) : (issues[at] = issue);
    openIssue(issue, publish ? "Published. Readers will see it within about a minute." : was ? "Taken down. It is a draft again, and gone for readers within about a minute." : "Draft saved.");
  } catch (e) { say(e.message, 1); }
}
async function remove() {
  if (!confirm("Delete this draft for good?")) return;
  try { await api("/api/issues?id=" + encodeURIComponent(cur.id), "DELETE"); issues = issues.filter((i) => i.id !== cur.id); dirty = false; show("home"); drawList(); say("Draft deleted."); }
  catch (e) { say(e.message, 1); }
}
async function copy() {
  const box = el("div");
  box.append(el("h2", { textContent: cur.title }), el("p", { textContent: cur.intro }));
  const plain = [cur.title, cur.intro];
  cur.items.forEach((x, n) => {
    const src = [x.source, x.date].filter(Boolean).join(", ");
    const a = el("a", { textContent: src || "Source" }); if (/^https:/.test(x.url)) a.href = x.url;
    box.append(el("h3", { textContent: `${n + 1}. ${x.headline}` }), el("p", { textContent: x.finding }));
    if (x.classroom) box.append(el("p", {}, el("b", { textContent: "Try it in class: " }), x.classroom));
    if (x.caveat) box.append(el("p", {}, el("b", { textContent: "Keep in mind: " }), x.caveat));
    box.append(el("p", {}, a));
    plain.push([`${n + 1}. ${x.headline}`, x.finding, x.classroom && "Try it in class: " + x.classroom, x.caveat && "Keep in mind: " + x.caveat, `${src}: ${x.url}`].filter(Boolean).join("\n"));
  });
  const blob = (t, s) => new Blob([s], { type: t });
  try {
    await navigator.clipboard.write([new ClipboardItem({ "text/html": blob("text/html", box.innerHTML), "text/plain": blob("text/plain", plain.join("\n\n")) })]);
    say("Copied. Paste it into your email, and the links will come along.");
  } catch { say("Your browser blocked copying. Allow clipboard access for this page and try again.", 1); }
}

$("build").onsubmit = async (e) => {
  e.preventDefault();
  if (building) return;
  const lines = (id) => $(id).value.split("\n").map((s) => s.trim()).filter(Boolean);
  const t0 = Date.now(); let n = 0, done = null, bad = null;
  building = true; $("go").disabled = true;
  const tick = () => say(`Reading the web. ${n ? `${n} ${n === 1 ? "search" : "searches"} so far, ` : ""}${Math.round((Date.now() - t0) / 1000)} seconds.`);
  tick(); const timer = setInterval(tick, 1000);
  try {
    const r = await fetch("/api/build", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ days: Number(new FormData(e.target).get("days")), topics: lines("topics"), publishers: lines("publishers") }) });
    if (!r.ok) { if (r.status === 401) show("login"); throw new Error((await r.json().catch(() => ({}))).error || "The issue could not be built. Please try again."); }
    const read = r.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = "";
    for (;;) {
      const { value, done: end } = await read.read(); if (end) break;
      const rows = (rest + value).split("\n"); rest = rows.pop();
      for (const l of rows.filter(Boolean)) { const m = JSON.parse(l); if (m.searches) n = m.searches; if (m.issue) done = m.issue; if (m.error) bad = m.error; }
    }
    if (bad) throw new Error(bad);
    if (!done) throw new Error("The connection closed before the draft arrived. Reload in a minute, since it may still have been saved.");
    issues.unshift(done); clearInterval(timer);
    const k = done.items.filter((i) => i.check).length;
    const note = `Draft saved with ${done.items.length} findings.${k ? ` ${k} ${k === 1 ? "link needs" : "links need"} your eye before you publish.` : ""} Open each source before you publish.`;
    if ($("edit").hidden) openIssue(done, note); else { drawList(); say("Your new draft is ready. Go back to the desk to open it."); }
  } catch (x) { say(x instanceof TypeError ? "The connection dropped. Reload in a minute, since the draft may still have been saved." : x.message, 1); }
  finally { clearInterval(timer); building = false; $("go").disabled = false; }
};

$("login").onsubmit = async (e) => {
  e.preventDefault(); say("Signing in…");
  try { await api("/api/session", "POST", { password: $("pw").value }); $("pw").value = ""; say(""); await start(); }
  catch (x) { say(x.message, 1); }
};
$("out").onclick = async () => { if (dirty && !confirm("Sign out without saving your changes?")) return; try { await api("/api/session", "DELETE"); dirty = false; show("login"); say("Signed out."); } catch (x) { say(x.message, 1); } };
addEventListener("beforeunload", (e) => { if (dirty || building) e.preventDefault(); });

async function start() {
  try {
    const s = await api("/api/session");
    if (!s.password) return say("The desk is not set up yet. In Vercel, add EDITOR_PASSWORD with 12 characters or more, then redeploy.", 1);
    if (!s.signedIn) return show("login");
    await load(); show("home");
    if (!s.storage) say("Storage is not connected yet, so changes cannot be saved. Connect a private Blob store in Vercel, then redeploy.", 1);
    else if (!s.key) { say("You can edit and publish. To build new issues, add ANTHROPIC_API_KEY in Vercel, then redeploy."); $("go").disabled = true; }
  } catch (x) { say(x.message, 1); }
}
start();
