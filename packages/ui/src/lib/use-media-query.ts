// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// A CSS media query in JS, for the layouts that change behavior and not only styles: the game on a
// narrow screen opens the palette as a bottom sheet instead of a side panel (RF-PLAY-05, F6).
// Without matchMedia (tests, server) it does not match.
import { useCallback, useSyncExternalStore } from "react";

const media = (query: string): MediaQueryList | null =>
  typeof window === "undefined" || typeof window.matchMedia !== "function"
    ? null
    : window.matchMedia(query);

/** The query matches now. Follows changes (rotation, window resize, zoom) while the page is open. */
export const useMediaQuery = (query: string): boolean => {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = media(query);
      list?.addEventListener("change", onChange);
      return () => list?.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => media(query)?.matches ?? false,
    () => false,
  );
};
