// Offline support: pages are network-first, files stale-while-revalidate. The page sends the files it loaded (lib/install.ts).
const CACHE = "cubotimer-v1";

// The scrambler's files (public/cubing/files.json) are kept at install: its worker loads them
// itself, and the 4x4 solver only when a 4x4 is first chosen, maybe already offline.
const cubing = () =>
  fetch("./cubing/files.json")
    .then((res) => res.json())
    .then((files) => files.map((f) => `./cubing/${f}`));

self.addEventListener("install", (e) => {
  e.waitUntil(
    Promise.all([caches.open(CACHE), cubing()]).then(([c, files]) =>
      c.addAll(["./", "./manifest.webmanifest", "./icon.svg", ...files]),
    ),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (e) => {
  const urls = e.data && Array.isArray(e.data.cache) ? e.data.cache : [];
  const mine = urls.filter(
    (u) => typeof u === "string" && u.startsWith(self.registration.scope),
  );
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => Promise.all(mine.map((u) => c.add(u).catch(() => {})))),
  );
});

const keep = (req, res) => {
  if (res.ok) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
};

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || !req.url.startsWith(self.registration.scope))
    return;
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => keep(req, res))
        .catch(() =>
          caches
            .match(req, { ignoreSearch: true })
            .then((hit) => hit || caches.match("./")),
        ),
    );
    return;
  }
  // Stale-while-revalidate: answer from the cache, refresh it in the background.
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => keep(req, res));
      if (!hit) return net;
      e.waitUntil(net.catch(() => {}));
      return hit;
    }),
  );
});
