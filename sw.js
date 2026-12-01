/* Dynolt Task Tracker service worker.
   Network first: when online the app always loads the latest files from the site, so the installed app
   updates itself whenever the site is updated. The cached copy is used only when there is no connection.
   Requests to other sites (Supabase data, sign-in) are never cached. */
const CACHE = "tt-shell-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: "no-store" });
      if (res && res.ok) { const c = await caches.open(CACHE); c.put(req, res.clone()); }
      return res;
    } catch (err) {
      const hit = await caches.match(req, { ignoreSearch: req.mode === "navigate" });
      if (hit) return hit;
      if (req.mode === "navigate") { const home = await caches.match("./"); if (home) return home; }
      throw err;
    }
  })());
});

/* Tapping a task alert focuses the open tracker and opens that task, or starts the tracker on it. */
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const d = e.notification.data || {};
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) { if ("focus" in w) { w.postMessage({ tt: "open", id: d.id }); return w.focus(); } }
    return self.clients.openWindow(d.url || "./");
  })());
});
