// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Special editions (RF-NAV-09, ADR-0032): one card per edition with the player's progress along its
// route. The progress is computed by game-engine, like in the certification routes.
import { routeProgress, scenarioStatus, type PlayerProgress } from "@blueprint/game-engine";
import type { Edition } from "@blueprint/scenario-schema";
import { Button } from "@blueprint/ui/components/button";
import { ArrowRightIcon, SparklesIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PageHeading, PageShell, usePageTitle } from "../../app/page";
import type { ContentBundle } from "../../content/load-bundle";
import { RequireContent } from "../../content/RequireContent";
import { usePlayerProgress } from "../../progress/use-player-progress";
import { RequireProgress } from "../certifications/route-parts";

export default function EditionsPage() {
  const { t } = useTranslation();
  usePageTitle(t("editions.title"));
  return (
    <RequireProgress>
      <PageShell>
        <PageHeading
          kicker={t("editions.kicker")}
          title={t("editions.title")}
          description={t("editions.description")}
        />
        <RequireContent>{(bundle) => <EditionCards bundle={bundle} />}</RequireContent>
      </PageShell>
    </RequireProgress>
  );
}

function EditionCards({ bundle }: { bundle: ContentBundle }) {
  const { t } = useTranslation();
  const progress = usePlayerProgress(bundle);
  const { editions } = bundle.index;
  if (editions.length === 0) {
    return (
      <p className="mt-8 rounded-lg border border-dashed p-5 text-muted-foreground">
        {t("editions.empty")}
      </p>
    );
  }
  return (
    <ul className="mt-8 grid gap-4 md:grid-cols-2">
      {editions.map((edition) => (
        <li key={edition.id} className="grid">
          <EditionCard edition={edition} progress={progress} />
        </li>
      ))}
    </ul>
  );
}

function EditionCard({ edition, progress }: { edition: Edition; progress: PlayerProgress | null }) {
  const { t } = useTranslation();
  const titleId = `edition-${edition.id}`;
  const { completed, total } = routeProgress(edition.route, (id) =>
    progress === null ? "new" : scenarioStatus(progress, id),
  );
  return (
    <article
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-lg border bg-card p-[1.3rem]"
    >
      <span
        aria-hidden="true"
        className="grid size-[42px] place-items-center rounded-[7px] bg-blueprint-soft text-primary"
      >
        <SparklesIcon className="size-5" />
      </span>
      <h2 id={titleId} className="text-[1.12rem] leading-[1.35]">
        {edition.title}
      </h2>
      <p className="text-sm leading-[1.55] text-muted-foreground">{edition.summary}</p>
      <p className="text-sm font-semibold">{t("editions.progress", { completed, total })}</p>
      <progress
        aria-hidden="true"
        className="h-2 w-full accent-primary"
        max={total}
        value={completed}
      />
      <Button asChild variant="outline" className="mt-auto self-start">
        <Link
          to={`/ediciones/${edition.id}`}
          aria-label={t("editions.openLabel", { title: edition.title })}
        >
          {t("editions.open")} <ArrowRightIcon aria-hidden />
        </Link>
      </Button>
    </article>
  );
}
