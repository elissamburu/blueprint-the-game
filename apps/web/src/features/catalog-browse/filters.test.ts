// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import type { ScenarioStatus } from "@blueprint/game-engine";
import { describe, expect, it } from "vitest";
import { filterScenarios, NO_FILTERS, sortScenarios } from "./filters";

const scenarios: {
  id: string;
  level: 100 | 200;
  areas: string[];
  title: string;
  certifications?: { exam: string; domains: number[] }[];
}[] = [
  {
    id: "a",
    level: 100,
    areas: ["networking", "storage"],
    title: "B",
    certifications: [
      { exam: "CLF-C02", domains: [3] },
      { exam: "SAA-C03", domains: [3, 4] },
    ],
  },
  {
    id: "b",
    level: 200,
    areas: ["serverless"],
    title: "A",
    certifications: [{ exam: "SAA-C03", domains: [2] }],
  },
  { id: "c", level: 100, areas: ["serverless"], title: "A" },
];

const statuses: Record<string, ScenarioStatus> = {
  a: "completed-green",
  b: "in-progress",
  c: "completed",
};
const statusOf = (id: string) => statuses[id] ?? "new";
const ids = (list: readonly { id: string }[]) => list.map((s) => s.id);

describe("filterScenarios", () => {
  it("keeps everything without filters", () => {
    expect(ids(filterScenarios(scenarios, NO_FILTERS, statusOf))).toEqual(["a", "b", "c"]);
  });

  it("filters by level, area and status, combined", () => {
    expect(ids(filterScenarios(scenarios, { ...NO_FILTERS, level: 100 }, statusOf))).toEqual([
      "a",
      "c",
    ]);
    expect(
      ids(filterScenarios(scenarios, { ...NO_FILTERS, area: "serverless" }, statusOf)),
    ).toEqual(["b", "c"]);
    expect(
      ids(filterScenarios(scenarios, { ...NO_FILTERS, status: "completed" }, statusOf)),
    ).toEqual(["c"]);
    expect(
      ids(
        filterScenarios(
          scenarios,
          { ...NO_FILTERS, level: 100, area: "serverless", status: "completed-green" },
          statusOf,
        ),
      ),
    ).toEqual([]);
  });

  it("ignores the status filter without progress", () => {
    expect(ids(filterScenarios(scenarios, { ...NO_FILTERS, status: "new" }, null))).toEqual([
      "a",
      "b",
      "c",
    ]);
  });
});

describe("sortScenarios", () => {
  it("sorts by level and then by title", () => {
    expect(ids(sortScenarios(scenarios))).toEqual(["c", "a", "b"]);
  });
});

describe("filterScenarios by certification", () => {
  it("filterScenarios keeps scenarios tagged with the certification", () => {
    expect(
      ids(filterScenarios(scenarios, { ...NO_FILTERS, certification: "SAA-C03" }, statusOf)),
    ).toEqual(["a", "b"]);
    expect(
      ids(filterScenarios(scenarios, { ...NO_FILTERS, certification: "CLF-C02" }, statusOf)),
    ).toEqual(["a"]);
  });

  it("filterScenarios filters by domain within the certification", () => {
    expect(
      ids(
        filterScenarios(
          scenarios,
          { ...NO_FILTERS, certification: "SAA-C03", domain: 2 },
          statusOf,
        ),
      ),
    ).toEqual(["b"]);
  });

  it("filterScenarios ignores the domain when certification is all", () => {
    expect(ids(filterScenarios(scenarios, { ...NO_FILTERS, domain: 2 }, statusOf))).toEqual([
      "a",
      "b",
      "c",
    ]);
  });
});
