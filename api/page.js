import { issuePage, notePage } from "../lib/render.js";
import { published, read } from "../lib/store.js";

const html = (body, status, cache) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": cache } });

export async function GET(request) {
  const url = new URL(request.url);
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const origin = host ? `https://${host}` : url.origin;
  const m = url.pathname.match(/^\/issue\/([^/]+)/);
  const id = url.searchParams.get("id") || (m && decodeURIComponent(m[1]));
  let all;
  try { all = published(await read()); }
  catch (e) {
    console.error("page", e);
    return html(notePage("We will be right back", "The issues could not be loaded just now. Please try again in a minute.", origin), 503, "no-store");
  }
  const issue = id ? all.find((i) => i.id === id) : all[0];
  if (issue) return html(issuePage(issue, all, origin), 200, "public, max-age=0, s-maxage=60");
  if (id) return html(notePage("That issue is not here", "It may have been taken down, or the link may be missing a few characters.", origin, true), 404, "no-store");
  return html(notePage("The first issue is on its way", "Nothing has been published yet. Please check back soon.", origin), 200, "no-store");
}

// Link checkers and some preview tools ask for the headers alone.
export async function HEAD(request) {
  const r = await GET(request);
  return new Response(null, { status: r.status, headers: r.headers });
}
