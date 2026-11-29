// Wallet staff portal service worker: shows a notification when a (payload-less) push arrives.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let n = { title: "Wallet", body: "Your account was updated." };
    try {
      const r = await fetch("/api/me/latest", { credentials: "include", cache: "no-store" });
      if (r.ok) n = await r.json();
    } catch (_) {}
    await self.registration.showNotification(n.title, { body: n.body, icon: "/icon-192.png", badge: "/icon-192.png", tag: "wallet", renotify: true, data: { url: "/me" } });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) if (new URL(c.url).pathname.startsWith("/me")) { c.focus(); c.navigate("/me"); return; }
    await self.clients.openWindow("/me");
  })());
});
