import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

// Web Push with VAPID and an empty payload: the browser wakes the service worker,
// which fetches the newest notification text from /api/me/latest. No payload
// encryption needed, and nothing private travels through the push service.

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf instanceof Uint8Array ? buf : new Uint8Array(buf))))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

let keyCache: CryptoKey | null = null;
async function signingKey(jwkJson: string) {
  if (!keyCache) {
    const jwk = JSON.parse(jwkJson) as JsonWebKey;
    keyCache = await crypto.subtle.importKey("jwk", { ...jwk, key_ops: ["sign"] }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  }
  return keyCache;
}

async function vapidJwt(audience: string, subject: string, jwkJson: string) {
  const enc = new TextEncoder();
  const header = b64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64url(enc.encode(JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await signingKey(jwkJson), enc.encode(`${header}.${claims}`));
  return `${header}.${claims}.${b64url(sig)}`;
}

/** Returns "gone" when the subscription no longer exists (caller should forget it). */
export async function sendPush(endpoint: string): Promise<"ok" | "gone" | "error"> {
  const { env } = await getCloudflareContext({ async: true });
  const e = env as CloudflareEnv;
  if (!e.VAPID_PRIVATE_JWK || !e.VAPID_PUBLIC_KEY) return "error";
  try {
    const jwt = await vapidJwt(new URL(endpoint).origin, e.VAPID_SUBJECT, e.VAPID_PRIVATE_JWK);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: `vapid t=${jwt}, k=${e.VAPID_PUBLIC_KEY}`, TTL: "86400", Urgency: "high", "Content-Length": "0" },
    });
    if (res.status === 404 || res.status === 410) return "gone";
    return res.ok ? "ok" : "error";
  } catch {
    return "error";
  }
}
