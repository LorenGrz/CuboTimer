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
  const { cube, known } = watcher.get();
  channel.postMessage({
    n,
    ms,
    data: img.data,
    found: seen.found && {
      cells: seen.found.cells,
      right: seen.found.right,
      down: seen.found.down,
      seen: seen.found.seen,
    },
    outline: seen.outline,
    events: seen.events.map((e) => e.type + ("move" in e ? ` ${e.move}` : "")),
    cube: cube?.join(),
    faces: known.faces,
    missing: known.missing,
    locked: watcher.tracker?.locked,
    pose: watcher.tracker?.pose,
    corner: watcher.tracker?.corner,
    refs: watcher.tracker?.table.refs,
  });
}
