// The weekly issue. Vercel calls this on the schedule in vercel.json and
// proves itself with CRON_SECRET. Without that secret, nobody can start it.
import { createHash, timingSafeEqual } from "node:crypto";
import { json } from "../lib/auth.js";
import { cleanIssue, newId } from "../lib/issue.js";
import { research } from "../lib/research.js";
import { change, hasStorage, read } from "../lib/store.js";

const LIMIT = 285_000; // under maxDuration in vercel.json
const FEWEST = 5; // a thinner issue than this is not published
const GAP = 5 * 864e5; // a repeated call in the same week does nothing
const hash = (s) => createHash("sha256").update(s).digest();
const allowed = (request) => {
  const secret = process.env.CRON_SECRET || "";
  return secret.length >= 16 && timingSafeEqual(hash(request.headers.get("authorization") || ""), hash("Bearer " + secret));
};
const recent = (d) => d.issues.some((i) => i.auto && Date.now() - i.created < GAP);

export async function GET(request) {
  if (!allowed(request)) return json({ error: "Not allowed." }, 401);
  if (!process.env.ANTHROPIC_API_KEY || !hasStorage()) {
    console.error("weekly: ANTHROPIC_API_KEY or storage is missing");
    return json({ error: "ANTHROPIC_API_KEY or storage is missing." }, 503);
  }
  try {
    const store = await read();
    if (recent(store)) return json({ skipped: "This week's issue is already out." });
    const today = new Date().toISOString().slice(0, 10);
    const used = store.issues.flatMap((i) => i.items.map((x) => `${x.headline} (${x.source}) ${x.url}`)).slice(-80);
    const found = await research({ days: 14, ...store.settings, used, today }, { signal: AbortSignal.timeout(LIMIT) });
    // Nobody reviews this issue, so a finding with an unseen link is left out.
    const items = found.items.filter((i) => !i.check && i.finding);
    if (items.length < FEWEST) {
      console.error(`weekly: only ${items.length} findings had a confirmed link, nothing published`);
      return json({ error: "Too few findings with a confirmed link. Nothing was published." }, 502);
    }
    const issue = await change((d) => {
      if (recent(d)) return null;
      const n = { id: newId(found.title), created: Date.now(), ...cleanIssue({ ...found, items, date: today }), published: true, auto: true };
      d.issues.push(n);
      return n;
    });
    return json(issue ? { published: issue.id, findings: items.length } : { skipped: "This week's issue is already out." });
  } catch (e) {
    console.error("weekly", e?.code || e?.status || e?.name, e?.message);
    return json({ error: "The weekly issue could not be built. Nothing was published." }, 502);
  }
}
