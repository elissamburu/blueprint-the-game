// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useMediaQuery } from "./use-media-query";

// jsdom may not have it: kept as it was, restored after every test.
const original: unknown = Reflect.get(window, "matchMedia");
afterEach(() => {
  Reflect.set(window, "matchMedia", original);
});

/** A matchMedia whose result can change, as a rotation or a resize does. */
const fakeMedia = (initial: boolean) => {
  let matches = initial;
  const listeners = new Set<() => void>();
  window.matchMedia = vi.fn((query: string) => ({
    get matches() {
      return matches;
    },
    media: query,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  })) as unknown as typeof window.matchMedia;
  return (next: boolean) => {
    matches = next;
    for (const listener of listeners) listener();
  };
};

describe("useMediaQuery", () => {
  it("follows the query while the page is open", () => {
    const change = fakeMedia(false);
    const { result } = renderHook(() => useMediaQuery("(max-width: 47.99rem)"));
    expect(result.current).toBe(false);
    act(() => change(true));
    expect(result.current).toBe(true);
  });

  it("does not match without matchMedia", () => {
    // @ts-expect-error: a browser without matchMedia, as jsdom without a polyfill.
    window.matchMedia = undefined;
    const { result } = renderHook(() => useMediaQuery("(max-width: 47.99rem)"));
    expect(result.current).toBe(false);
  });
});
