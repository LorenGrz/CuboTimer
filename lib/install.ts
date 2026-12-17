import { BASE } from "./base";

/** Chrome's install event; not in lib.dom yet. */
type InstallPrompt = Event & { prompt: () => Promise<void> };

let deferred: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

// Registered on import so an early event is not lost before the settings screen mounts.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    notify();
  });
}

export const subscribeInstall = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const canPrompt = () => deferred !== null;

export async function promptInstall(): Promise<void> {
  const e = deferred;
  deferred = null;
  notify();
  await e?.prompt();
}

/** iPhone and iPad (iPadOS reports itself as a Mac with touch). */
export const isIos = (ua: string, platform: string, touchPoints: number) =>
  /iPad|iPhone|iPod/.test(ua) || (platform === "MacIntel" && touchPoints > 1);

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Registers the offline worker and hands it every file this page already loaded, so the first visit is enough. */
export function registerServiceWorker(): void {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker
    .register(`${BASE}/sw.js`, { scope: `${BASE}/` })
    .then(() => navigator.serviceWorker.ready)
    .then((reg) => {
      const urls = performance
        .getEntriesByType("resource")
        .map((e) => e.name)
        .filter((u) => u.startsWith(location.origin + BASE));
      reg.active?.postMessage({ cache: [location.href, ...urls] });
    })
    .catch(() => {
      // offline support is a bonus: the game works without it
    });
}
