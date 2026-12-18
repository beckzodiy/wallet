// Worker entry that serves static assets from the script itself, then hands off to OpenNext.
import assets from "./.open-next/inline-assets.js";
import worker from "./.open-next/worker.js";
export * from "./.open-next/worker.js";

const cache = new Map();
function serve(pathname) {
  const a = assets[pathname];
  if (!a) return null;
  let body = cache.get(pathname);
  if (!body) {
    body = Uint8Array.from(atob(a.b64), (c) => c.charCodeAt(0));
    cache.set(pathname, body);
  }
  const immutable = pathname.startsWith("/_next/static/");
  return new Response(body, {
    headers: { "content-type": a.type, "cache-control": immutable ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate" },
  });
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (request.method === "GET" || request.method === "HEAD") {
      const hit = serve(pathname);
      if (hit) return hit;
    }
    const ASSETS = { fetch: async (r) => serve(new URL(typeof r === "string" ? r : r.url).pathname) ?? new Response("Not found", { status: 404 }) };
    return worker.fetch(request, { ...env, ASSETS }, ctx);
  },
};
