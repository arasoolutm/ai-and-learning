import Anthropic from "@anthropic-ai/sdk";
import { body, denied, json, signedIn } from "../lib/auth.js";
import { cleanIssue, newId } from "../lib/issue.js";
import { research } from "../lib/research.js";
import { change, hasStorage, read } from "../lib/store.js";

// Must match maxDuration in vercel.json, less time to save.
const LIMIT = 285_000;
const list = (v) => (Array.isArray(v) ? v : []).filter((s) => typeof s === "string").map((s) => s.trim().slice(0, 200)).filter(Boolean).slice(0, 20);

function explain(e, timedOut) {
  if (timedOut) return "The search ran past five minutes and was stopped. Try fewer topics or a shorter window.";
  if (e?.code === "refusal") return "Claude declined this search. Try rewording the topics.";
  if (e?.code === "format" || e?.code === "empty" || e instanceof SyntaxError) return "The search finished but the answer could not be used. Please try again.";
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return "The Claude API key was not accepted. Check ANTHROPIC_API_KEY in Vercel.";
  if (e instanceof Anthropic.RateLimitError) return "The Claude account is at its limit right now. Please try again in a few minutes.";
  if (e instanceof Anthropic.BadRequestError) return "The Claude API did not accept the request. This can mean the account is out of credit or web search is switched off. The Vercel log has the details.";
  return "The issue could not be built. Please try again in a minute.";
}

export async function POST(request) {
  if (!signedIn(request)) return denied();
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: "Add ANTHROPIC_API_KEY in Vercel to build new issues." }, 503);
  if (!hasStorage()) return json({ error: "Connect storage in Vercel before building, so the draft has somewhere to go." }, 503);
  const b = await body(request);
  const days = [7, 14, 30].includes(b?.days) ? b.days : 14, topics = list(b?.topics), publishers = list(b?.publishers);
  if (!topics.length) return json({ error: "Add at least one topic first." }, 400);

  const enc = new TextEncoder(), ctl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, LIMIT);
  // One JSON object per line. The work goes on, and saves, even if the page is closed.
  const stream = new ReadableStream({
    async start(c) {
      const send = (o) => { try { c.enqueue(enc.encode(JSON.stringify(o) + "\n")); } catch {} };
      const beat = setInterval(() => send({ beat: 1 }), 10_000);
      send({ beat: 1 });
      try {
        const store = await read();
        const today = new Date().toISOString().slice(0, 10);
        const used = store.issues.flatMap((i) => i.items.map((x) => `${x.headline} (${x.source}) ${x.url}`)).slice(-80);
        const found = await research({ days, topics, publishers, used, today }, { signal: ctl.signal, onSearch: (n) => send({ searches: n }) });
        const issue = await change((d) => {
          const n = { id: newId(found.title), created: Date.now(), ...cleanIssue({ ...found, date: today }), published: false };
          d.settings = { topics, publishers };
          d.issues.push(n);
          return n;
        });
        send({ issue });
      } catch (e) {
        console.error("build", e?.code || e?.status || e?.name, e?.message);
        send({ error: explain(e, timedOut) });
      } finally {
        clearTimeout(timer); clearInterval(beat);
        try { c.close(); } catch {}
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
