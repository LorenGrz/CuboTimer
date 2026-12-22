import { useState, useSyncExternalStore } from "react";
import { scramble, scrambleQueue } from "@/lib/scramble";
import type { Size } from "@/lib/storage";

/** The scramble to show for `cube` (null while it is computed) and `next` to move on to another. */
export function useScrambles(cube: Size): {
  scramble: string | null;
  next: (cube: Size) => void;
} {
  const [queue] = useState(() => scrambleQueue(cube, scramble));
  const shown = useSyncExternalStore(queue.subscribe, queue.get, queue.get);
  return {
    scramble: shown?.cube === cube ? shown.text : null,
    next: queue.next,
  };
}
