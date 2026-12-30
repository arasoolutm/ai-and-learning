// All issues and settings live in one private JSON file in Vercel Blob.
// Without Blob (first deploy, or local use) readers still see the starter issue.
import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { readFile, writeFile } from "node:fs/promises";
import seed from "./seed.js";

const PATH = "ai-and-learning/store.json";
const local = () => process.env.LOCAL_STORE;
export const hasStorage = () => !!(local() || process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

export const defaults = {
  topics: [
    "AI in college teaching and learning outcomes",
    "Student AI skills and career readiness",
    "Entry-level jobs and AI",
    "AI policy and strategy at universities",
    "Workforce and economic reports on AI adoption",
    "AI in rural communities and small business",
  ],
  publishers: [
    "Apollo Daily Spark (Torsten Slok)",
    "Deloitte Insights",
    "NBER, IZA and EdWorkingPapers",
    "Stanford Digital Economy Lab",
    "EDUCAUSE and ACE",
    "NACE",
    "Digital Education Council and HEPI",
    "Gallup and Lumina Foundation",
    "OECD, UNESCO and European Commission",
    "arXiv",
  ],
};
const fresh = () => ({ issues: [structuredClone(seed)], settings: structuredClone(defaults) });

// Storage marks the tag of a compressed reply as weak (W/"..."), but a save
// accepts only the plain tag of the same version.
export const plainTag = (tag) => tag?.replace(/^W\//, "");

async function load() {
  if (!hasStorage()) return { data: fresh() };
  if (local()) {
    try { return { data: JSON.parse(await readFile(local(), "utf8")) }; }
    catch (e) { if (e.code === "ENOENT") return { data: fresh() }; throw e; }
  }
  const r = await get(PATH, { access: "private", useCache: false });
  if (!r) return { data: fresh() };
  return { data: await new Response(r.stream).json(), etag: plainTag(r.blob.etag) };
}

export const read = async () => (await load()).data;

// Re-reads right before writing, and refuses to overwrite a newer copy.
export async function change(fn) {
  if (!hasStorage()) throw Object.assign(new Error("no storage"), { code: "no_storage" });
  for (let tries = 0; ; tries++) {
    const { data, etag } = await load();
    const out = fn(data);
    const body = JSON.stringify(data);
    if (local()) { await writeFile(local(), body); return out; }
    try {
      await put(PATH, body, {
        access: "private", contentType: "application/json",
        ...(etag ? { ifMatch: etag, allowOverwrite: true } : {}),
      });
      return out;
    } catch (e) {
      if (!(e instanceof BlobPreconditionFailedError)) throw e;
      if (tries >= 2) throw e;
    }
  }
}

export const newestFirst = (a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0);
export const published = (data) => data.issues.filter((i) => i.published).sort(newestFirst);
