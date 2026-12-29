import type { Frame } from "@/lib/learn/vision/color";
import type { Seen } from "@/lib/learn/vision/eye";
import type { Watcher } from "@/lib/learn/watcher";

// TEMPORARY, development only: lets another tab of this browser look at what the camera reads, to tune it.
let channel: BroadcastChannel | null = null;
let until = 0;
let n = 0;

export function spy(img: Frame, seen: Seen, watcher: Watcher, ms: number) {
  if (process.env.NODE_ENV === "production") return;
  if (!channel) {
    channel = new BroadcastChannel("cubo-spy");
    channel.onmessage = (e: MessageEvent<unknown>) => {
      if (e.data === "ask") until = performance.now() + 20_000;
    };
  }
  n++;
  if (performance.now() > until) return;
  const { cube, phase, options, facing } = watcher.get();
  channel.postMessage({
    n,
    ms,
    data: img.data,
    outline: seen.outline,
    events: seen.events.map((e) => e.type + ("move" in e ? ` ${e.move}` : "")),
    cube: cube?.join(),
    phase,
    options: options.length,
    facing,
    fit: watcher.debug,
  });
}
