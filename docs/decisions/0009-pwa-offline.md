# 0009. Installable and offline with a hand-written service worker

## Status

Accepted (worker copied from AnotadorTruco, cache `cubotimer-v1`)

## Date

2026-12-17

## Context

Loren asked for the timer to work straight from the link, install on the phone and work offline,
like the other apps. The site is a Next.js
static export on GitHub Pages under `/CuboTimer`, whose JS/CSS file names are hashed per build.

## Decision

- `public/manifest.webmanifest` (scope and start URL `/CuboTimer/`) and icons (SVG, PNG 192/512).
- `public/sw.js`, written by hand: pages network-first with a cached fallback, other same-scope files
  stale-while-revalidate (served from the cache, refreshed in the background). It precaches only the shell; after registering, `lib/install.ts` posts every file the
  page already loaded (`performance.getEntriesByType("resource")`) so the worker caches them.
- Install button: Chrome's `beforeinstallprompt` (captured on module import so it is not lost); iOS
  has no API, so it shows the Safari steps.

## Alternatives considered

- A PWA plugin (`next-pwa`, Serwist): build-time precache manifest, but a dependency and config for a
  worker of ~40 lines, and their Next 16 static-export support is uncertain.
- No offline: simpler, but the timer would fail without signal.

## Consequences

- A new deploy is picked up on the next online visit (pages are network-first); old files stay in the
  cache until the `CACHE` name in `sw.js` changes. Bump it if the cache ever needs a reset.
- The worker only runs in production builds; `pnpm dev` never registers it.
