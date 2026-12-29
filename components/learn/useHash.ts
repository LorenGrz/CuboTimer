import { useSyncExternalStore } from "react";

const subscribe = (f: () => void) => {
  window.addEventListener("hashchange", f);
  return () => window.removeEventListener("hashchange", f);
};

/** The section open, kept in the address (#guia/cruz): reloading or sharing it lands on the same place. */
export const useHash = (): string[] =>
  useSyncExternalStore(subscribe, () => window.location.hash)
    .slice(1)
    .split("/")
    .map(decodeURIComponent);

/** Goes to a section; the back button returns. */
export function goTo(...parts: string[]) {
  window.location.hash = parts.map(encodeURIComponent).join("/");
}
