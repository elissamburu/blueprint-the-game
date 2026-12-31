// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { describe, expect, it } from "vitest";
import { parseEditions, type ParseResult } from "./index.js";

type Json = Record<string, unknown>;

const messages = <T>(result: ParseResult<T>): string[] =>
  result.success ? [] : result.issues.map((i) => `${i.where}: ${i.message}`);

const edition = (overrides: Json = {}): Json => ({
  id: "demo",
  title: "Edición de prueba",
  summary: "Un resumen.",
  intro: "Una presentación.",
  updatedAt: "2026-12-30",
  sources: [{ title: "Una fuente", url: "https://aws.amazon.com/blogs/aws/" }],
  route: ["a", "b"],
  ...overrides,
});

describe("parseEditions", () => {
  it("parses an edition, with and without a watch list", () => {
    const watch = [{ title: "Algo", note: "En preview.", url: "https://aws.amazon.com/new/" }];
    expect(messages(parseEditions([edition(), edition({ id: "other", watch })]))).toEqual([]);
  });

  it("accepts an empty file", () => {
    expect(parseEditions([])).toEqual({ success: true, data: [] });
  });

  it("rejects a repeated scenario in a route", () => {
    const found = messages(parseEditions([edition({ route: ["a", "b", "a"] })]));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/route\[2\]: El escenario "a" está repetido/);
  });

  it("rejects a repeated edition id", () => {
    const found = messages(parseEditions([edition(), edition()]));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/^\[1\].*id: La edición "demo" está repetida/);
  });

  it.each([
    ["an http source", { sources: [{ title: "x", url: "http://aws.amazon.com/" }] }, /url/],
    ["no sources", { sources: [] }, /sources/],
    ["an empty route", { route: [] }, /route/],
    ["a date that is not ISO", { updatedAt: "30/12/2026" }, /updatedAt/],
    ["a long title", { title: "x".repeat(81) }, /title/],
  ])("rejects %s", (_name, overrides, where) => {
    const found = messages(parseEditions([edition(overrides)]));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(where);
  });
});
