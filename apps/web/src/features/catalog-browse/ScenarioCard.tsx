// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Card of a scenario (RF-NAV-04; docs/design/pantallas/03): level, status, best result, areas,
// duration and the action or the lock reason. Used by the listing and by the certification
// routes. Status and lock come from game-engine.
// Lovable: .scenario-card (blueprint-app.tsx, styles.css).
import {
  lockReason,
  scenarioStatus,
  type BestResult,
  type PlayerProgress,
  type ScenarioStatus,
} from "@blueprint/game-engine";
import { StatusBadge } from "@blueprint/play";
import type { BundleIndexEntry } from "@blueprint/scenario-schema";
import { Badge } from "@blueprint/ui/components/badge";
import { Button } from "@blueprint/ui/components/button";
import { LevelBadge } from "@blueprint/ui/components/level-badge";
import { formatNumber } from "@blueprint/ui/lib/format";
import { cn } from "@blueprint/ui/lib/utils";
import { ArrowRightIcon, LockIcon, TrophyIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { AREA_ICONS } from "../../area-icons";
import { LockReasonText } from "./LockReasonText";

/**
 * The card spans six rows of the listing grid and shares them through subgrid (the li and the
 * article), so the title, summary, tags and footer of the cards in a row start at the same
 * height: top (badges and icon), title, summary, tags, duration and action. Each row is as tall
 * as the tallest card needs, which also makes the cards of a row equally tall.
 */
export const CARD_ROWS = "row-span-6 grid grid-rows-subgrid gap-y-0";

export function ScenarioCard({
  scenario,
  areaNames,
  progress,
  scenarios,
  lockAreaName,
  headingLevel = 2,
}: {
  scenario: BundleIndexEntry;
  areaNames: readonly string[];
  progress: PlayerProgress | null;
  scenarios: readonly BundleIndexEntry[];
  lockAreaName: (id: string) => string;
  /** Level of the title: 3 inside a page that already has section headings. */
  headingLevel?: 2 | 3;
}) {
  const { t } = useTranslation(["translation", "play"]);
  const titleId = `scenario-${scenario.id}`;
  // Without progress (incompatible) the game is played without saving: nothing is locked.
  const lock = progress === null ? null : lockReason(progress.unlocked, scenario, scenarios);
  const status = progress === null ? null : scenarioStatus(progress, scenario.id);
  const best = progress?.best[scenario.id];
  const mainArea = scenario.areas[0];
  const Icon = mainArea === undefined ? undefined : AREA_ICONS[mainArea];
  const completed = status === "completed-green" || status === "completed";
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <article
      aria-labelledby={titleId}
      className={cn(
        CARD_ROWS,
        "rounded-lg border p-[1.3rem]",
        lock === null
          ? "bg-card transition-[transform,box-shadow] duration-200 hover:-translate-y-[3px] hover:shadow-[0_15px_35px_color-mix(in_oklab,var(--foreground)_8%,transparent)]"
          : "bg-muted",
      )}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex flex-wrap items-center gap-2">
            <LevelBadge level={scenario.level} className="text-sm" />
            <StatusBadge status={scenario.status} className="text-sm" />
          </span>
          <span className="flex flex-wrap items-center gap-2">
            {best !== undefined && <BestScore best={best} />}
            {lock !== null ? (
              <span className="text-muted-foreground">
                <LockIcon aria-hidden className="size-[17px]" />
                <span className="sr-only">{t("scenarios.locked")}</span>
              </span>
            ) : (
              status !== null && <ProgressBadge status={status} />
            )}
          </span>
        </div>
        {Icon !== undefined && (
          <span
            aria-hidden="true"
            className={cn(
              "mt-[1.3rem] grid size-[42px] place-items-center rounded-[7px]",
              lock === null ? "bg-blueprint-soft text-primary" : "bg-card text-muted-foreground",
            )}
          >
            <Icon className="size-5" />
          </span>
        )}
      </div>
      <Heading id={titleId} className="mt-[0.8rem] text-[1.12rem] leading-[1.35]">
        {scenario.title}
      </Heading>
      <p className="mt-[0.55rem] leading-[1.55] text-muted-foreground">{scenario.summary}</p>
      <ul aria-label={t("play:areas")} className="mt-4 flex flex-wrap gap-[0.4rem] self-start">
        {areaNames.map((name) => (
          <li key={name}>
            <Badge variant="secondary" className="text-sm">
              {name}
            </Badge>
          </li>
        ))}
      </ul>
      {/* The duration and, below it, the action or the lock reason: two rows of the subgrid, so
          the separator and both lines line up across the cards of a row. */}
      <div className="row-span-2 mt-4 grid grid-rows-subgrid gap-y-3 border-t pt-4 text-sm text-muted-foreground">
        <span>{t("scenarios.minutes", { count: scenario.estimatedMinutes })}</span>
        {lock !== null ? (
          <p className="font-semibold text-foreground">
            <LockReasonText lock={lock} areaName={lockAreaName} />
          </p>
        ) : (
          <Button asChild variant="outline" className="justify-self-start">
            <Link
              to={`/escenarios/${scenario.id}`}
              aria-label={t(completed ? "scenarios.replayLabel" : "scenarios.playLabel", {
                title: scenario.title,
              })}
            >
              {t(completed ? "scenarios.replay" : "scenarios.play")} <ArrowRightIcon aria-hidden />
            </Link>
          </Button>
        )}
      </div>
    </article>
  );
}

function BestScore({ best }: { best: BestResult }) {
  const { t } = useTranslation();
  return (
    <span className="flex items-center gap-[0.3rem] text-sm font-extrabold text-warning">
      <TrophyIcon aria-hidden className="size-[17px]" />
      <span aria-hidden="true">{formatNumber(best.score)}</span>
      <span className="sr-only">
        {t("scenarios.best", {
          score: formatNumber(best.score),
          max: formatNumber(best.maxScore),
        })}
      </span>
    </span>
  );
}

const PROGRESS_BADGE: Record<ScenarioStatus, string> = {
  new: "border-transparent bg-secondary text-secondary-foreground",
  "in-progress": "border-primary bg-card text-primary",
  "completed-green": "border-transparent bg-success-soft text-success",
  // Neutral: warning means "aceptable" in the game, and a completion without every slot green
  // may have no orange at all (only viewed solutions, RF-PLAY-14).
  completed: "border-slot-border bg-muted text-foreground",
};

function ProgressBadge({ status }: { status: ScenarioStatus }) {
  const { t } = useTranslation();
  return (
    <Badge variant="outline" className={cn("text-sm uppercase", PROGRESS_BADGE[status])}>
      {t(`scenarios.status.${status}`)}
    </Badge>
  );
}
