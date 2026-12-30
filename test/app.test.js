// Runs the real handlers against a stand-in for the Claude API. No key, no cost.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const calls = []; let mode = "ok", api, cookie;
const finding = (n, url) => ({ figure: "1%", figureLabel: "of things", headline: `Finding ${n} <script>alert(1)</script>`, finding: "It was found.", classroom: "Try it.", caveat: "Small sample.", source: "A Journal", date: "May 2026", url });
let items;
const answer = { title: "Test issue", intro: "Two things.", items: [finding(1, "https://example.org/real"), finding(2, "https://example.org/made-up"), finding(3, "javascript:alert(1)")] };

before(async () => {
  process.env.EDITOR_PASSWORD = "a-long-test-password";
  process.env.ANTHROPIC_API_KEY = "test";
  process.env.LOCAL_STORE = join(await mkdtemp(join(tmpdir(), "ail-")), "s.json");
  api = createServer(async (req, res) => {
    let raw = ""; for await (const c of req) raw += c;
    const body = JSON.parse(raw); calls.push({ body, beta: req.headers["anthropic-beta"] });
    if (mode === "badkey") return res.writeHead(401, { "content-type": "application/json" }).end('{"type":"error","error":{"type":"authentication_error","message":"no"}}');
    const first = body.messages.length === 1;
    const stop = mode === "refusal" ? "refusal" : first ? "pause_turn" : "end_turn";
    const blocks = first
      ? [{ type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: {} }, { type: "web_search_tool_result", tool_use_id: "srvtoolu_1", content: [{ type: "web_search_result", url: "https://www.example.org/real/", title: "Real", encrypted_content: "x", page_age: null }] }]
      : [{ type: "text", text: "" }];
    res.writeHead(200, { "content-type": "text/event-stream" });
    const send = (o) => res.write(`event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`);
    send({ type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "m", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
    blocks.forEach((b, index) => {
      send({ type: "content_block_start", index, content_block: b });
      if (b.type === "text") send({ type: "content_block_delta", index, delta: { type: "text_delta", text: JSON.stringify(items ? { ...answer, title: "Weekly test", items } : answer) } });
      send({ type: "content_block_stop", index });
    });
    send({ type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 5 } });
    send({ type: "message_stop" }); res.end();
  });
  await new Promise((r) => api.listen(0, r));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${api.address().port}`;
});
after(() => api.close());

const req = (path, method = "GET", data, auth = true) => new Request("http://localhost" + path, { method, headers: { ...(data ? { "content-type": "application/json" } : {}), ...(auth && cookie ? { cookie } : {}) }, body: data && JSON.stringify(data) });
const mod = (n) => import(`../api/${n}.js`);
const page = async (path) => { const r = await (await mod("page")).GET(req(path, "GET", null, false)); return { status: r.status, html: await r.text() }; };
const build = async (data = { days: 14, topics: ["AI"], publishers: ["NBER"] }) => (await (await (await mod("build")).POST(req("/api/build", "POST", data))).text()).trim().split("\n").map(JSON.parse);
let draft;

test("readers see the starter issue without signing in", async () => {
  const { status, html } = await page("/");
  assert.equal(status, 200); assert.match(html, /Judgment is the skill/); assert.equal(html.match(/class="finding"/g).length, 10);
});
test("the desk is closed without the password", async () => {
  const s = await mod("session"), i = await mod("issues"), b = await mod("build");
  assert.equal((await s.POST(req("/api/session", "POST", { password: "wrong-password-x" }))).status, 401);
  for (const r of [await i.GET(req("/api/issues")), await i.PUT(req("/api/issues", "PUT", { issue: {} })), await i.DELETE(req("/api/issues?id=x", "DELETE")), await b.POST(req("/api/build", "POST", {}))]) assert.equal(r.status, 401);
  cookie = `desk=${Date.now() + 1e9}.${"a".repeat(64)}`; assert.equal((await i.GET(req("/api/issues"))).status, 401);
  assert.equal(calls.length, 0);
  const ok = await s.POST(req("/api/session", "POST", { password: "a-long-test-password" }));
  assert.match(ok.headers.get("set-cookie"), /HttpOnly.*SameSite=Strict/); cookie = ok.headers.get("set-cookie").split(";")[0];
  assert.equal((await i.GET(req("/api/issues"))).status, 200);
});
test("building resumes a paused search, flags unseen links and drops unsafe ones", async () => {
  const out = await build(); draft = out.at(-1).issue;
  assert.equal(calls.length, 2); assert.equal(calls[1].body.messages[1].role, "assistant");
  assert.equal(draft.published, false); assert.equal(draft.items.length, 2);
  assert.equal(draft.items[0].check, undefined); assert.equal(draft.items[1].check, true);
  assert.equal((await page("/issue/" + draft.id)).status, 404);
});
test("a flagged link blocks publishing until it is checked, then taking down works", async () => {
  const { PUT } = await mod("issues");
  assert.equal((await PUT(req("/api/issues", "PUT", { issue: draft, published: true }))).status, 422);
  draft.items[1].check = false;
  assert.equal((await PUT(req("/api/issues", "PUT", { issue: draft, published: true }))).status, 200);
  const live = await page("/issue/" + draft.id);
  assert.equal(live.status, 200); assert.ok(!live.html.includes("<script>alert")); assert.match(live.html, /Other issues/);
  await PUT(req("/api/issues", "PUT", { issue: draft, published: false }));
  assert.equal((await page("/issue/" + draft.id)).status, 404);
});
test("failures are explained and save nothing", async () => {
  const { GET } = await mod("issues"); const n = (await (await GET(req("/api/issues"))).json()).issues.length;
  mode = "refusal"; assert.match((await build()).at(-1).error, /declined/);
  mode = "badkey"; assert.match((await build()).at(-1).error, /API key was not accepted/);
  assert.equal((await (await GET(req("/api/issues"))).json()).issues.length, n);
});
test("link checkers can ask for headers alone", async () => {
  const r = await (await mod("page")).HEAD(req("/", "HEAD", null, false));
  assert.equal(r.status, 200); assert.equal(await r.text(), "");
});

const cron = async (auth) => { const r = await (await mod("cron")).GET(new Request("http://localhost/api/cron", { headers: auth ? { authorization: auth } : {} })); return { status: r.status, ...(await r.json()) }; };
test("the weekly issue needs the secret", async () => {
  mode = "ok"; const n = calls.length;
  assert.equal((await cron("Bearer undefined")).status, 401); assert.equal((await cron("Bearer ")).status, 401);
  process.env.CRON_SECRET = "a-secret-for-testing-only";
  assert.equal((await cron()).status, 401); assert.equal((await cron("Bearer wrong")).status, 401);
  assert.equal(calls.length, n);
});
test("the weekly issue holds back when too few links are confirmed", async () => {
  const before = (await page("/")).html;
  assert.equal((await cron("Bearer a-secret-for-testing-only")).status, 502);
  assert.equal((await page("/")).html, before);
});
test("the weekly issue publishes confirmed findings once and says it was automatic", async () => {
  items = [1, 2, 3, 4, 5].map((n) => finding(n, "https://example.org/real")).concat(finding(6, "https://example.org/made-up"));
  const out = await cron("Bearer a-secret-for-testing-only");
  assert.equal(out.findings, 5);
  const { html } = await page("/");
  assert.match(html, /Weekly test/); assert.match(html, /published automatically by AI/); assert.ok(!html.includes("made-up"));
  assert.match(calls.at(-1).body.messages[0].content, /14 days/);
  assert.match(calls.at(-1).body.messages[0].content, /A second study finds no AI jump in graduate unemployment \(NBER/);
  const n = calls.length; assert.ok((await cron("Bearer a-secret-for-testing-only")).skipped); assert.equal(calls.length, n);
});

test("a compressed read still gives a version tag that a save accepts", async () => {
  const { plainTag } = await import("../lib/store.js");
  assert.equal(plainTag('W/"abc"'), '"abc"'); assert.equal(plainTag('"abc"'), '"abc"'); assert.equal(plainTag(undefined), undefined);
});
