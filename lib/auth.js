import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const DAYS = 14, NAME = "desk";
const pass = () => process.env.EDITOR_PASSWORD || "";
export const passwordReady = () => pass().length >= 12;
const hash = (s) => createHash("sha256").update(s).digest();
const sign = (exp) => createHmac("sha256", hash("desk-session:" + pass())).update(String(exp)).digest("hex");
const same = (a, b) => timingSafeEqual(hash(a), hash(b));

export const checkPassword = (p) => passwordReady() && typeof p === "string" && same(p, pass());
const secure = () => (process.env.VERCEL ? " Secure;" : "");
export function cookie() {
  const exp = Date.now() + DAYS * 864e5;
  return `${NAME}=${exp}.${sign(exp)}; Path=/; HttpOnly;${secure()} SameSite=Strict; Max-Age=${DAYS * 86400}`;
}
export const clearCookie = () => `${NAME}=; Path=/; HttpOnly;${secure()} SameSite=Strict; Max-Age=0`;
export function signedIn(request) {
  if (!passwordReady()) return false;
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)desk=(\d+)\.([a-f0-9]{64})/);
  return !!m && Number(m[1]) > Date.now() && same(m[2], sign(m[1]));
}
export const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
export const denied = () => json({ error: "Please sign in again." }, 401);
export async function body(request) {
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) return null;
  try { const b = await request.json(); return b && typeof b === "object" ? b : null; } catch { return null; }
}
