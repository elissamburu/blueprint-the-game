// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import type { Badge } from "@blueprint/scenario-schema";
import { describe, expect, it } from "vitest";
import { lintBadgeReach, type ReachScenario } from "./badge-reach.js";

const scenarios: ReachScenario[] = [
  { level: 100, areas: ["networking"], status: "published" },
  { level: 300, areas: ["serverless"], status: "published" },
  { level: 300, areas: ["serverless"], status: "beta" },
  { level: 400, areas: ["ml"], status: "draft" },
];

const badge = (id: string, rule: Badge["rule"]): Badge => ({
  id,
  name: id,
  description: id,
  secret: false,
  rule,
});

describe("C015 badges reachable with the published scenarios", () => {
  it("passes when every rule can be met", () => {
    const badges = [
      badge("dos", { type: "complete_count", count: 2 }),
      badge("serverless-300", { type: "complete_count", count: 1, level: 300, area: "serverless" }),
      badge("impecable", { type: "perfect_scenario" }),
      badge("sin-red", { type: "no_hints", minLevel: 300 }),
      badge("constancia", { type: "streak", days: 7 }),
      badge("redes", { type: "area_mastery", area: "networking", percent: 80 }),
      badge("nivel-100", { type: "level_complete", level: 100 }),
    ];
    expect(lintBadgeReach(badges, scenarios)).toEqual([]);
  });

  it("warns for each rule no player can meet today", () => {
    const badges = [
      badge("serverless-300", { type: "complete_count", count: 5, level: 300, area: "serverless" }),
      badge("sin-red", { type: "no_hints", minLevel: 400 }),
      badge("ml", { type: "area_mastery", area: "ml", percent: 50 }),
      badge("nivel-200", { type: "level_complete", level: 200 }),
    ];
    expect(lintBadgeReach(badges, scenarios)).toEqual([
      {
        code: "C015",
        severity: "warning",
        message:
          'La insignia "serverless-300" pide 5 escenarios completados (nivel 300, área serverless), pero hay 2 publicados o en beta: hoy nadie puede ganarla.',
        path: ["badges", 0, "rule"],
      },
      {
        code: "C015",
        severity: "warning",
        message:
          'La insignia "sin-red" pide un escenario de nivel 400 o más, pero no hay ninguno publicado ni en beta: hoy nadie puede ganarla.',
        path: ["badges", 1, "rule"],
      },
      {
        code: "C015",
        severity: "warning",
        message:
          'La insignia "ml" pide escenarios del área ml, pero no hay ninguno publicado ni en beta: hoy nadie puede ganarla.',
        path: ["badges", 2, "rule"],
      },
      {
        code: "C015",
        severity: "warning",
        message:
          'La insignia "nivel-200" pide escenarios de nivel 200, pero no hay ninguno publicado: hoy nadie puede ganarla.',
        path: ["badges", 3, "rule"],
      },
    ]);
  });

  it("counts betas for every rule except a whole level", () => {
    const betaOnly: ReachScenario[] = [{ level: 200, areas: ["data"], status: "beta" }];
    const badges = [
      badge("uno", { type: "complete_count", count: 1 }),
      badge("sin-pistas", { type: "no_hints", minLevel: 200 }),
      badge("datos", { type: "area_mastery", area: "data", percent: 50 }),
      badge("nivel-200", { type: "level_complete", level: 200 }),
    ];
    expect(lintBadgeReach(badges, betaOnly).map((issue) => issue.path)).toEqual([
      ["badges", 3, "rule"],
    ]);
  });

  it("warns for the rules about a single game when nothing is playable", () => {
    const badges = [
      badge("impecable", { type: "perfect_scenario" }),
      badge("sin-pistas", { type: "no_hints" }),
    ];
    expect(lintBadgeReach(badges, [{ level: 100, areas: ["data"], status: "draft" }])).toEqual([
      {
        code: "C015",
        severity: "warning",
        message:
          'La insignia "impecable" pide un escenario, pero no hay ninguno publicado ni en beta: hoy nadie puede ganarla.',
        path: ["badges", 0, "rule"],
      },
      {
        code: "C015",
        severity: "warning",
        message:
          'La insignia "sin-pistas" pide un escenario, pero no hay ninguno publicado ni en beta: hoy nadie puede ganarla.',
        path: ["badges", 1, "rule"],
      },
    ]);
  });
});
