// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Certification routes (RF-NAV-07): one card per exam with the player's progress along its route
// and the official guide. Progress comes from game-engine (routeProgress, scenarioStatus).
import { routeProgress, scenarioStatus, type PlayerProgress } from "@blueprint/game-engine";
import type { Certification } from "@blueprint/scenario-schema";
import { Button } from "@blueprint/ui/components/button";
import { ArrowRightIcon, RouteIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PageHeading, PageShell, usePageTitle } from "../../app/page";
import { RequireContent } from "../../content/RequireContent";
import { usePlayerProgress } from "../../progress/use-player-progress";
import type { ContentBundle } from "../../content/load-bundle";
import { certificationTitle, GuideLinks, RequireProgress, RoutesDisclaimer } from "./route-parts";

export default function RoutesPage() {
  const { t } = useTranslation();
  usePageTitle(t("routes.title"));
  return (
    <RequireProgress>
      <PageShell>
        <PageHeading
          kicker={t("routes.kicker")}
          title={t("routes.title")}
          description={t("routes.description")}
        />
        <RoutesDisclaimer />
        <RequireContent>{(bundle) => <RouteCards bundle={bundle} />}</RequireContent>
      </PageShell>
    </RequireProgress>
  );
}

function RouteCards({ bundle }: { bundle: ContentBundle }) {
  const progress = usePlayerProgress(bundle);
  return (
    <ul className="mt-8 grid gap-4 md:grid-cols-2">
      {bundle.index.certifications.map((certification) => (
        <li key={certification.exam} className="grid">
          <RouteCard certification={certification} progress={progress} />
        </li>
      ))}
    </ul>
  );
}

function RouteCard({
  certification,
  progress,
}: {
  certification: Certification;
  progress: PlayerProgress | null;
}) {
  const { t } = useTranslation();
  const title = certificationTitle(certification);
  const titleId = `route-${certification.exam}`;
  const { completed, total } = routeProgress(certification.route, (id) =>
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
        <RouteIcon className="size-5" />
      </span>
      <h2 id={titleId} className="text-[1.12rem] leading-[1.35]">
        {title}
      </h2>
      {total === 0 ? (
        <>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>{t("routes.domains", { count: certification.domains.length })}</span>
            <span aria-hidden="true">·</span>
            <span className="rounded-full border border-warning bg-warning-soft px-2 py-[0.1rem] text-xs font-bold text-foreground">
              {t("routes.pending")}
            </span>
          </p>
          <p className="text-sm text-muted-foreground">{t("routes.pendingCard")}</p>
        </>
      ) : (
        <>
          <p className="flex flex-wrap gap-x-2 text-sm text-muted-foreground">
            <span>{t("routes.domains", { count: certification.domains.length })}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-foreground">
              {t("routes.progress", { completed, total })}
            </span>
          </p>
          <progress
            aria-hidden="true"
            className="h-2 w-full accent-primary"
            max={total}
            value={completed}
          />
        </>
      )}
      <GuideLinks certification={certification} withPage={false} />
      <Button asChild variant="outline" className="mt-auto justify-self-start self-start">
        <Link to={`/rutas/${certification.exam}`} aria-label={t("routes.openLabel", { title })}>
          {t("routes.open")} <ArrowRightIcon aria-hidden />
        </Link>
      </Button>
    </article>
  );
}
