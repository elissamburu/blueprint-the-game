// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// C015 (docs/03 §3): a badge whose rule no player can meet with the published scenarios. It is a
// warning, not an error: content can define a badge before the scenarios that earn it exist.
import type { Badge, Scenario } from "@blueprint/scenario-schema";
import type { Issue } from "./types.js";

/** What C015 needs to know about each scenario of the content. */
export type ReachScenario = Pick<Scenario, "level" | "areas" | "status">;

const unreachable = (badge: Badge, i: number, need: string, found: string): Issue => ({
  code: "C015",
  severity: "warning",
  message: `La insignia "${badge.id}" pide ${need}, pero ${found}: hoy nadie puede ganarla.`,
  path: ["badges", i, "rule"],
});

const NONE_PUBLISHED = "no hay ninguno publicado";
const NONE_PLAYABLE = "no hay ninguno publicado ni en beta";

/**
 * Why the rule cannot be met: [what it asks for, what there is]; null when it can. As in
 * game-engine, any completed game counts (betas too), while mastery and a whole level look only
 * at the published scenarios.
 */
const shortfall = (
  rule: Badge["rule"],
  playable: readonly ReachScenario[],
  published: readonly ReachScenario[],
): readonly [string, string] | null => {
  switch (rule.type) {
    case "complete_count": {
      const matching = playable.filter(
        (s) =>
          (rule.level === undefined || s.level === rule.level) &&
          (rule.area === undefined || s.areas.includes(rule.area)),
      ).length;
      if (matching >= rule.count) return null;
      const filters = [
        ...(rule.level === undefined ? [] : [`nivel ${rule.level}`]),
        ...(rule.area === undefined ? [] : [`área ${rule.area}`]),
      ];
      const scope = filters.length === 0 ? "" : ` (${filters.join(", ")})`;
      const found =
        matching === 0
          ? NONE_PLAYABLE
          : `hay ${matching} ${matching === 1 ? "publicado" : "publicados"} o en beta`;
      return [`${rule.count} escenarios completados${scope}`, found];
    }
    case "no_hints":
      if (rule.minLevel !== undefined) {
        const min = rule.minLevel;
        return playable.some((s) => s.level >= min)
          ? null
          : [`un escenario de nivel ${min} o más`, NONE_PLAYABLE];
      }
      return playable.length > 0 ? null : ["un escenario", NONE_PLAYABLE];
    case "perfect_scenario":
    case "streak":
      return playable.length > 0 ? null : ["un escenario", NONE_PLAYABLE];
    case "area_mastery":
      return playable.some((s) => s.areas.includes(rule.area))
        ? null
        : [`escenarios del área ${rule.area}`, NONE_PLAYABLE];
    case "level_complete":
      return published.some((s) => s.level === rule.level)
        ? null
        : [`escenarios de nivel ${rule.level}`, NONE_PUBLISHED];
  }
};

/** C015 on content/badges/badges.yaml against every scenario of the content. */
export const lintBadgeReach = (
  badges: readonly Badge[],
  scenarios: readonly ReachScenario[],
): Issue[] => {
  const published = scenarios.filter((s) => s.status === "published");
  const playable = scenarios.filter((s) => s.status === "published" || s.status === "beta");
  return badges.flatMap((badge, i) => {
    const gap = shortfall(badge.rule, playable, published);
    return gap === null ? [] : [unreachable(badge, i, gap[0], gap[1])];
  });
};
