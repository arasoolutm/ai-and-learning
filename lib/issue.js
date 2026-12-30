export const FIELDS = ["figure", "figureLabel", "headline", "finding", "classroom", "caveat", "source", "date", "url"];
const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function safeUrl(v) {
  try { const u = new URL(v); return u.protocol === "https:" && !u.username ? u.href : ""; } catch { return ""; }
}
export function sameLink(v) {
  try { const u = new URL(v); return u.hostname.replace(/^www\./, "") + u.pathname.replace(/\/$/, "") + u.search; } catch { return ""; }
}
export function cleanItem(i = {}) {
  const o = Object.fromEntries(FIELDS.map((k) => [k, text(i[k], k === "figure" ? 24 : 1200)]));
  o.url = safeUrl(o.url);
  if (i.check === true) o.check = true;
  return o;
}
export function cleanIssue(i = {}) {
  return {
    title: text(i.title, 200), intro: text(i.intro, 1500),
    date: /^\d{4}-\d{2}-\d{2}$/.test(i.date) ? i.date : new Date().toISOString().slice(0, 10),
    items: (Array.isArray(i.items) ? i.items : []).slice(0, 20).map(cleanItem),
  };
}
// What still stands between a draft and readers.
export function problems(issue) {
  const out = [];
  if (!issue.title) out.push("Give the issue a title.");
  if (!issue.items.length) out.push("Add at least one finding.");
  issue.items.forEach((x, n) => {
    if (!x.headline || !x.finding) out.push(`Finding ${n + 1} needs a headline and a summary.`);
    if (!x.url) out.push(`Finding ${n + 1} needs a full https link.`);
    if (x.check) out.push(`Open the link in finding ${n + 1} and tick the box once you have checked it.`);
  });
  return out;
}
export const newId = (title) =>
  (title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48).replace(/^-+|-+$/g, "") || "issue") + "-" + Math.random().toString(36).slice(2, 6);
