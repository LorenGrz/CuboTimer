import type * as CubingScramble from "cubing/scramble";
import type * as CubingSearch from "cubing/search";
import { BASE } from "./base";
import type { Size } from "./storage";

/** The WCA event of each cube: random-state for 2x2 to 4x4, random-move for 5x5 to 7x7 (as TNoodle). */
export const EVENT: Record<Size, string> = {
  2: "222",
  3: "333",
  4: "444",
  5: "555",
  6: "666",
  7: "777",
};

/** What the app uses of cubing.js. */
export type Search = Pick<typeof CubingScramble, "randomScrambleForEvent"> &
  Pick<typeof CubingSearch, "setSearchDebug">;

let bundle: Promise<Search> | null = null;

/** cubing.js as scripts/bundle-cubing.mjs leaves it in public/cubing/, loaded once, out of the app's bundle. */
function cubing(): Promise<Search> {
  bundle ??= (
    import(
      /* turbopackIgnore: true */ /* webpackIgnore: true */ `${BASE}/cubing/cubing.js`
    ) as Promise<Search>
  ).then((search) => {
    // Quiet: cubing.js logs the time of every scramble to the console.
    search.setSearchDebug({ logPerf: false });
    return search;
  });
  // A failed load (offline before the files were kept) is tried again next time.
  bundle.catch(() => {
    bundle = null;
  });
  return bundle;
}

/** A WCA scramble for the cube, computed by cubing.js in a worker (the first one of a size is the slowest). */
export async function scramble(
  n: Size,
  search: Promise<Search> = cubing(),
): Promise<string> {
  return (await (await search).randomScrambleForEvent(EVENT[n])).toString();
}

export type Shown = { cube: Size; text: string };

/** A scramble being computed; `ready` is filled in when it arrives. */
type Pending = { cube: Size; ready: string | null; wait: Promise<string> };

/**
 * The scramble on screen (null while it is computed) and the one after it, computed in the background
 * as soon as one is shown, so after a solve the next is usually there at once. A store for
 * useSyncExternalStore: `next` moves on, `get` reads, `subscribe` hears every change. A scramble
 * that fails is asked for again every `retryMs` until one arrives; the timer waits meanwhile.
 */
export function scrambleQueue(
  first: Size,
  make: (n: Size) => Promise<string>,
  retryMs = 3000,
) {
  let shown: Shown | null = null;
  let ahead: Pending | null = null;
  // Only the latest call to next may show its scramble: a slow 4x4 must not land after a switch to 3x3.
  let ticket = 0;
  const listeners = new Set<() => void>();
  const set = (s: Shown | null) => {
    shown = s;
    listeners.forEach((l) => l());
  };

  const request = (cube: Size): Pending => {
    const p: Pending = { cube, ready: null, wait: make(cube) };
    p.wait.then(
      (text) => {
        p.ready = text;
      },
      () => {},
    );
    return p;
  };

  const next = (cube: Size) => {
    const id = ++ticket;
    const p = ahead?.cube === cube ? ahead : request(cube);
    ahead = null;
    const show = (text: string) => {
      if (id !== ticket) return;
      set({ cube, text });
      ahead = request(cube);
    };
    if (p.ready !== null) return show(p.ready);
    if (shown) set(null);
    const wait = (q: Pending): void => {
      q.wait.then(show, () => {
        // cubing.js did not load (offline before its files were kept): ask again in a while,
        // unless something newer was asked for meanwhile.
        setTimeout(() => {
          if (id === ticket) wait(request(cube));
        }, retryMs);
      });
    };
    wait(p);
  };

  next(first);
  return {
    next,
    get: () => shown,
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}
