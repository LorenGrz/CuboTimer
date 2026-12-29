import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useSyncExternalStore,
} from "react";
import type { Guide, Live, Watcher } from "@/lib/learn/watcher";

const Context = createContext<Watcher | null>(null);
export const WatcherProvider = Context.Provider;

/** The eye of the app: one camera for every section. */
export function useWatcher(): Watcher {
  const w = useContext(Context);
  if (!w) throw new Error("No WatcherProvider");
  return w;
}

/** What is known of the cube right now; renders again when it changes. */
export function useLive(): Live {
  const w = useWatcher();
  return useSyncExternalStore(w.subscribe, w.get);
}

/** Asks the camera to follow some moves while this is on screen. */
export function useGuide(guide: Guide) {
  const watcher = useWatcher();
  const hear = useEffectEvent(guide.onEvents);
  const follow = useEffectEvent(() =>
    watcher.follow({ ...guide, onEvents: (events) => hear(events) }),
  );
  useEffect(() => follow(), [guide.id, guide.done, guide.next, guide.strict]);
  useEffect(() => () => watcher.release(), [watcher]);
}
