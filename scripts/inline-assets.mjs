// Builds .open-next/inline-assets.js: every static asset embedded as base64.
// Used by worker-inline.js so the Worker can be deployed without the separate
// asset-upload API (which the cloud dev proxy breaks). Normal deploys don't need this.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = ".open-next/assets";
const types = { js: "application/javascript", css: "text/css", json: "application/json", ico: "image/x-icon", png: "image/png", svg: "image/svg+xml", woff2: "font/woff2", txt: "text/plain", html: "text/html", webmanifest: "application/manifest+json" };
const files = {};
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else {
      const path = "/" + relative(root, p).split("\\").join("/");
      files[path] = { type: types[p.split(".").pop()] ?? "application/octet-stream", b64: readFileSync(p).toString("base64") };
    }
  }
})(root);
writeFileSync(".open-next/inline-assets.js", `export default ${JSON.stringify(files)};\n`);
console.log(`inlined ${Object.keys(files).length} assets`);
