// Local preview: mimics the few Vercel rules this app uses. Run with: npm run dev
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { Readable } from "node:stream";

const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png" };
const rules = JSON.parse(await readFile("vercel.json", "utf8")).headers[0].headers;
const port = process.env.PORT || 3000;
createServer(async (req, res) => {
  for (const h of rules) res.setHeader(h.key, h.value);
  try {
    const url = new URL(req.url, `http://localhost:${port}`);
    const api = url.pathname === "/" || url.pathname.startsWith("/issue/") ? "page" : url.pathname.match(/^\/api\/(page|session|issues|build|cron)$/)?.[1];
    if (api) {
      const fn = (await import(`./api/${api}.js`))[req.method];
      if (!fn) return res.writeHead(405).end();
      const r = await fn(new Request(url, { method: req.method, headers: req.headers, ...(/GET|DELETE|HEAD/.test(req.method) ? {} : { body: Readable.toWeb(req), duplex: "half" }) }));
      res.writeHead(r.status, Object.fromEntries(r.headers));
      return r.body ? Readable.fromWeb(r.body).pipe(res) : res.end();
    }
    const path = normalize(url.pathname === "/editor" ? "/editor.html" : url.pathname);
    const file = await readFile(join("public", path));
    res.writeHead(200, { "content-type": types[extname(path)] || "application/octet-stream" }).end(file);
  } catch (e) { if (e.code !== "ENOENT") console.error(e); res.writeHead(404).end("Not found"); }
}).listen(port, () => console.log(`http://localhost:${port}`));
