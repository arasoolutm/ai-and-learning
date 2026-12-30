import Anthropic from "@anthropic-ai/sdk";
import { cleanItem, FIELDS, sameLink } from "./issue.js";

const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-6";
const str = { type: "string" };
const schema = {
  type: "object", additionalProperties: false, required: ["title", "intro", "items"],
  properties: {
    title: str, intro: str,
    items: { type: "array", items: { type: "object", additionalProperties: false, required: FIELDS, properties: Object.fromEntries(FIELDS.map((k) => [k, str])) } },
  },
};

export const prompt = ({ days, topics, publishers, used, today }) => `Today is ${today}. You are the research editor of a digest on AI and learning for faculty and people who care about higher education. Search the web for white papers, reports, working papers and surveys published in the last ${days} days on these topics:
- ${topics.join("\n- ")}

Check these publishers first:
- ${publishers.join("\n- ")}

Run several searches. Choose the 10 most useful findings. Prefer the original study or report over news and blog posts about it, and link to its own page, not a home page or a list of articles. Include findings that disagree with each other when the evidence is mixed. Use only facts and numbers that appear in your search results. Never guess a number, a date or a link. If fewer than 10 real items were published in the window, include slightly older ones and give their true date.

These were covered in earlier issues. Skip them, and skip the same study when it appears under another link, title or publisher:
${used.join("\n") || "none"}

Write for busy readers: plain, direct and warm, with no jargon and no hype. Say "found" only for studies and "argues" for opinion. Do not turn a correlation into a cause.

What each field holds:
- title: a short headline for the issue
- intro: two sentences on the thread that connects these findings, without saying how many findings there are or pointing to one by its position
- figure: the key number, under 8 characters, or an empty string
- figureLabel: what the number measures, under 12 words
- headline: the finding, under 14 words
- finding: one or two sentences with who, how many and when, including when the data were collected if that was well before the report
- classroom: one sentence a professor could act on, using an everyday student example
- caveat: the main limit of the evidence
- source: publisher and title
- date: month and year
- url: the exact https link from the search results`;

const fail = (code) => Object.assign(new Error(code), { code });

export async function research(input, { signal, onSearch, client = new Anthropic() }) {
  const messages = [{ role: "user", content: prompt(input) }];
  const seen = new Set();
  let searches = 0, final;
  for (let turn = 0; turn < 5; turn++) {
    const stream = client.beta.messages.stream({
      model: MODEL, max_tokens: 32000,
      betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema } },
      tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 8, allowed_callers: ["direct"] }],
      messages,
    }, { signal });
    for await (const e of stream)
      if (e.type === "content_block_start" && e.content_block.type === "server_tool_use") onSearch?.(++searches);
    final = await stream.finalMessage();
    for (const b of final.content)
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) for (const r of b.content) seen.add(sameLink(r.url));
    if (final.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: final.content });
  }
  if (final.stop_reason === "refusal") throw fail("refusal");
  if (final.stop_reason !== "end_turn") throw fail("format");
  let out;
  try { out = JSON.parse(final.content.filter((b) => b.type === "text").at(-1).text); } catch { throw fail("format"); }
  const items = out.items.map(cleanItem).filter((i) => i.headline && i.url).slice(0, 10);
  if (!items.length) throw fail("empty");
  // A link the search never returned is held back until a person opens it.
  for (const i of items) if (!seen.has(sameLink(i.url))) i.check = true;
  return { title: out.title || "New findings on AI and learning", intro: out.intro, items };
}
