// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import type { Badge } from "@blueprint/scenario-schema";
import { describe, expect, it } from "vitest";
import { areaMastery, earnedBadgeIds, type BadgeScenario } from "./badges.js";
import type { BestResult } from "./progress.js";

const scenarios: BadgeScenario[] = [
  { id: "net-100", level: 100, areas: ["networking"], status: "published" },
  { id: "net-200", level: 200, areas: ["networking", "security"], status: "published" },
  { id: "net-300", level: 300, areas: ["networking"], status: "published" },
  { id: "net-beta", level: 200, areas: ["networking"], status: "beta" },
  { id: "srv-200", level: 200, areas: ["serverless"], status: "published" },
];

const best = (overrides: Partial<BestResult> = {}): BestResult => ({
  version: 1,
  level: 100,
  areas: ["networking"],
  score: 300,
  maxScore: 400,
  xp: 300,
  hintsUsed: 1,
  perfect: false,
  allOptimal: false,
  ...overrides,
});

const badge = (id: string, rule: Badge["rule"], secret = false): Badge => ({
  id,
  name: id,
  description: id,
  secret,
  rule,
});

describe("areaMastery", () => {
  it("counts the playable scenarios of the area completed all green", () => {
    const mastery = areaMastery(
      {
        "net-100": best({ allOptimal: true }),
        "net-200": best({ level: 200, allOptimal: false }),
        "net-beta": best({ level: 200, allOptimal: true }),
      },
      scenarios,
      "networking",
    );
    expect(mastery).toEqual({ area: "networking", mastered: 2, total: 4, percent: 50 });
  });

  it("is 0 % for an area without playable scenarios", () => {
    expect(areaMastery({}, scenarios, "data")).toEqual({
      area: "data",
      mastered: 0,
      total: 0,
      percent: 0,
    });
  });
});

describe("earnedBadgeIds", () => {
  it("complete_count counts completed scenarios, filtered by level and area", () => {
    const badges = [
      badge("uno", { type: "complete_count", count: 1 }),
      badge("tres", { type: "complete_count", count: 3 }),
      badge("dos-200-redes", { type: "complete_count", count: 2, level: 200, area: "networking" }),
      badge("uno-200-redes", { type: "complete_count", count: 1, level: 200, area: "networking" }),
    ];
    const completed = {
      "net-100": best(),
      "net-200": best({ level: 200, areas: ["networking", "security"] }),
    };
    expect(earnedBadgeIds({ best: completed }, badges, scenarios)).toEqual([
      "uno",
      "uno-200-redes",
    ]);
  });

  it("perfect_scenario and no_hints also look at the latest result, kept or not", () => {
    const badges = [
      badge("impecable", { type: "perfect_scenario" }),
      badge("sin-red", { type: "no_hints", minLevel: 300 }),
      badge("sin-pistas", { type: "no_hints" }),
    ];
    const completed = { "net-300": best({ level: 300, hintsUsed: 2 }) };
    expect(earnedBadgeIds({ best: completed }, badges, scenarios)).toEqual([]);
    expect(
      earnedBadgeIds(
        { best: completed, latest: { level: 300, hintsUsed: 0, perfect: true } },
        badges,
        scenarios,
      ),
    ).toEqual(["impecable", "sin-red", "sin-pistas"]);
    expect(
      earnedBadgeIds(
        { best: completed, latest: { level: 200, hintsUsed: 0, perfect: false } },
        badges,
        scenarios,
      ),
    ).toEqual(["sin-pistas"]);
  });

  it("area_mastery needs the share of playable scenarios of the area all green", () => {
    const badges = [badge("maestro", { type: "area_mastery", area: "networking", percent: 50 })];
    const one = { "net-100": best({ allOptimal: true }) };
    expect(earnedBadgeIds({ best: one }, badges, scenarios)).toEqual([]);
    const two = { ...one, "net-300": best({ level: 300, allOptimal: true }) };
    expect(earnedBadgeIds({ best: two }, badges, scenarios)).toEqual(["maestro"]);
  });

  it("area_mastery and level_complete are never earned without scenarios to count", () => {
    const badges = [
      badge("datos", { type: "area_mastery", area: "data", percent: 1 }),
      badge("nivel-400", { type: "level_complete", level: 400 }),
    ];
    expect(earnedBadgeIds({ best: {} }, badges, scenarios)).toEqual([]);
  });

  it("level_complete needs every published scenario of the level, betas aside", () => {
    const badges = [badge("nivel-200", { type: "level_complete", level: 200 })];
    const some = { "net-200": best({ level: 200 }) };
    expect(earnedBadgeIds({ best: some }, badges, scenarios)).toEqual([]);
    const all = { ...some, "srv-200": best({ level: 200, areas: ["serverless"] }) };
    expect(earnedBadgeIds({ best: all }, badges, scenarios)).toEqual(["nivel-200"]);
  });

  it("streak looks at the best streak, not the current one (RF-GAM-05)", () => {
    const badges = [badge("constancia", { type: "streak", days: 7 })];
    const played = { "net-100": best() };
    expect(earnedBadgeIds({ best: played }, badges, scenarios)).toEqual([]);
    expect(earnedBadgeIds({ best: played, bestStreak: 6 }, badges, scenarios)).toEqual([]);
    expect(earnedBadgeIds({ best: played, bestStreak: 7 }, badges, scenarios)).toEqual([
      "constancia",
    ]);
  });
});
