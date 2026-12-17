let lock: WakeLockSentinel | null = null;
let wanted = false;
// Bumped on every on/off change, so a request that resolves late can tell it is stale.
let generation = 0;

async function request(): Promise<void> {
  if (!wanted || lock || document.visibilityState !== "visible") return;
  const asked = generation;
  try {
    const l = await navigator.wakeLock.request("screen");
    // Switched off while the request was pending: let it go at once.
    if (asked !== generation) return void l.release();
    lock = l;
    l.addEventListener("release", () => (lock = null));
  } catch {
    // denied (battery saver, no user gesture yet): the screen just may dim
  }
}

function drop(): void {
  const l = lock;
  lock = null;
  void l?.release();
}

/** Keeps the screen on while `on`; the browser drops the lock when the tab hides, so it asks again on return. */
export function keepAwake(on: boolean): () => void {
  if (!("wakeLock" in navigator)) return () => {};
  generation++;
  wanted = on;
  if (on) void request();
  else drop();
  const again = () => void request();
  document.addEventListener("visibilitychange", again);
  return () => {
    document.removeEventListener("visibilitychange", again);
    generation++;
    wanted = false;
    drop();
  };
}
