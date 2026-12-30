import { body, checkPassword, clearCookie, cookie, json, passwordReady, signedIn } from "../lib/auth.js";
import { hasStorage } from "../lib/store.js";

export const GET = (request) => json({
  signedIn: signedIn(request), password: passwordReady(),
  ...(signedIn(request) ? { storage: hasStorage(), key: !!process.env.ANTHROPIC_API_KEY } : {}),
});
export async function POST(request) {
  const b = await body(request);
  if (checkPassword(b?.password)) return json({ signedIn: true }, 200, { "set-cookie": cookie() });
  await new Promise((r) => setTimeout(r, 1200)); // slows down guessing
  return json({ error: "That password did not match." }, 401);
}
export const DELETE = () => json({ signedIn: false }, 200, { "set-cookie": clearCookie() });
