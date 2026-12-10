// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Declarative badges (RF-GAM-02, RF-GAM-03, ADR-0018) and area mastery (RF-GAM-04). The same
// functions run for guests and signed-in players: the content decides the rules, this evaluates.
import type { Badge, Scenario } from "@blueprint/scenario-schema";
import type { Level } from "./scoring.js";

/** What badges need to know about a scenario of the content. */
export type BadgeScenario = Pick<Scenario, "id" | "level" | "areas" | "status">;

/** What badges read of a best result (the BestResult of progress.ts has these fields). */
export interface BadgeResult {
  readonly level: Level;
  readonly areas: readonly string[];
  readonly hintsUsed: number;
  readonly perfect: boolean;
  readonly allOptimal: boolean;
}

/** A completion that may not be kept as the best result (e.g. a replay with less XP). */
export type LatestCompletion = Pick<BadgeResult, "level" | "hintsUsed" | "perfect">;

export interface BadgeInput {
  /** Best completed result by scenario id. */
  readonly best: Readonly<Record<string, BadgeResult>>;
  /** The completion just played, for the rules about a single game. */
  readonly latest?: LatestCompletion;
  /** The longest streak of days played (RF-GAM-05); none counts as 0. */
  readonly bestStreak?: number;
}

/**
 * Share of the playable scenarios (published or beta) of an area completed all green (RF-GAM-04):
 * the scenarios the player can see in the listing.
 */
export interface AreaMastery {
  readonly area: string;
  readonly mastered: number;
  readonly total: number;
  /** 0–100, rounded down; 0 when the area has no playable scenario. */
  readonly percent: number;
}

const published = (scenarios: readonly BadgeScenario[]) =>
  scenarios.filter((scenario) => scenario.status === "published");

const playable = (scenarios: readonly BadgeScenario[]) =>
  scenarios.filter((scenario) => scenario.status === "published" || scenario.status === "beta");

const masteryCounts = (
  best: BadgeInput["best"],
  scenarios: readonly BadgeScenario[],
  area: string,
) => {
  const pool = playable(scenarios).filter((scenario) => scenario.areas.includes(area));
  const mastered = pool.filter((scenario) => best[scenario.id]?.allOptimal === true).length;
  return { mastered, total: pool.length };
};

export const areaMastery = (
  best: BadgeInput["best"],
  scenarios: readonly BadgeScenario[],
  area: string,
): AreaMastery => {
  const { mastered, total } = masteryCounts(best, scenarios, area);
  return {
    area,
    mastered,
    total,
    percent: total === 0 ? 0 : Math.floor((mastered / total) * 100),
  };
};

const isEarned = (
  rule: Badge["rule"],
  input: BadgeInput,
  scenarios: readonly BadgeScenario[],
): boolean => {
  const completed = Object.values(input.best);
  const games: LatestCompletion[] =
    input.latest === undefined ? completed : [...completed, input.latest];
  switch (rule.type) {
    case "complete_count":
      return (
        completed.filter(
          (result) =>
            (rule.level === undefined || result.level === rule.level) &&
            (rule.area === undefined || result.areas.includes(rule.area)),
        ).length >= rule.count
      );
    case "perfect_scenario":
      return games.some((game) => game.perfect);
    case "no_hints":
      return games.some((game) => game.hintsUsed === 0 && game.level >= (rule.minLevel ?? 0));
    case "area_mastery": {
      const { mastered, total } = masteryCounts(input.best, scenarios, rule.area);
      return total > 0 && mastered * 100 >= rule.percent * total;
    }
    case "level_complete": {
      const pool = published(scenarios).filter((scenario) => scenario.level === rule.level);
      return pool.length > 0 && pool.every((scenario) => input.best[scenario.id] !== undefined);
    }
    case "streak":
      // The best streak: a broken streak does not take back what it reached.
      return (input.bestStreak ?? 0) >= rule.days;
  }
};

/** Ids of the badges whose rule the player meets, in the order of badges.yaml. */
export const earnedBadgeIds = (
  input: BadgeInput,
  badges: readonly Badge[],
  scenarios: readonly BadgeScenario[],
): string[] =>
  badges.filter((badge) => isEarned(badge.rule, input, scenarios)).map((badge) => badge.id);
