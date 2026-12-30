import { body, denied, json, signedIn } from "../lib/auth.js";
import { cleanIssue, newId, problems } from "../lib/issue.js";
import { change, newestFirst, read } from "../lib/store.js";

const failed = (e) => {
  if (e?.code === "no_storage") return json({ error: "Storage is not connected yet, so nothing can be saved. See step 3 in the README." }, 503);
  console.error("store", e);
  return json({ error: "The change could not be saved. Your text is still on this page, so please try again." }, 502);
};
export async function GET(request) {
  if (!signedIn(request)) return denied();
  try { const d = await read(); d.issues.sort(newestFirst); return json(d); }
  catch (e) { console.error("store", e); return json({ error: "The issues could not be loaded. Please try again." }, 502); }
}
export async function PUT(request) {
  if (!signedIn(request)) return denied();
  const b = await body(request);
  if (!b?.issue) return json({ error: "Nothing to save." }, 400);
  const issue = cleanIssue(b.issue), publish = b.published === true;
  if (publish) { const p = problems(issue); if (p.length) return json({ error: p[0], problems: p }, 422); }
  try {
    const saved = await change((d) => {
      const at = d.issues.findIndex((i) => i.id === b.issue.id);
      const next = at < 0
        ? { id: newId(issue.title), created: Date.now(), ...issue, published: publish }
        : { ...d.issues[at], ...issue, published: publish };
      at < 0 ? d.issues.push(next) : (d.issues[at] = next);
      return next;
    });
    return json({ issue: saved });
  } catch (e) { return failed(e); }
}
export async function DELETE(request) {
  if (!signedIn(request)) return denied();
  const id = new URL(request.url).searchParams.get("id");
  try { await change((d) => { d.issues = d.issues.filter((i) => i.id !== id); }); return json({ ok: true }); }
  catch (e) { return failed(e); }
}
