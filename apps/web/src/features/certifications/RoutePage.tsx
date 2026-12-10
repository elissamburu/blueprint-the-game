// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// One certification route (RF-NAV-07): the official domains, the guide and the route in order,
// with the same cards (status, lock) as the listing. The route never skips the unlock rules:
// locks come from game-engine (lockReason), like in the listing.
import { routeProgress, scenarioStatus } from "@blueprint/game-engine";
import type { BundleIndexEntry, Certification } from "@blueprint/scenario-schema";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import { PageHeading, PageShell, usePageTitle } from "../../app/page";
import NotFoundPage from "../../app/NotFoundPage";
import type { ContentBundle } from "../../content/load-bundle";
import { RequireContent } from "../../content/RequireContent";
import { usePlayerProgress } from "../../progress/use-player-progress";
import { CARD_ROWS, ScenarioCard } from "../catalog-browse/ScenarioCard";
import { certificationTitle, GuideLinks, RequireProgress, RoutesDisclaimer } from "./route-parts";

export default function RoutePage() {
  const { exam } = useParams();
  return (
    <RequireProgress>
      <RequireContent>
        {(bundle) => {
          const certification = bundle.index.certifications.find((c) => c.exam === exam);
          return certification === undefined ? (
            <NotFoundPage />
          ) : (
            <Route bundle={bundle} certification={certification} />
          );
        }}
      </RequireContent>
    </RequireProgress>
  );
}

function Route({ bundle, certification }: { bundle: ContentBundle; certification: Certification }) {
  const { t } = useTranslation();
  const title = certificationTitle(certification);
  usePageTitle(title);
  const progress = usePlayerProgress(bundle);
  const { scenarios, areas } = bundle.index;
  const byId = new Map(scenarios.map((scenario) => [scenario.id, scenario]));
  const route = certification.route.flatMap((id): BundleIndexEntry[] => {
    const scenario = byId.get(id);
    return scenario === undefined ? [] : [scenario];
  });
  const { completed, total } = routeProgress(certification.route, (id) =>
    progress === null ? "new" : scenarioStatus(progress, id),
  );
  const areaName = (id: string) => areas.find((area) => area.id === id)?.name ?? id;
  return (
    <PageShell>
      <PageHeading
        kicker={t("routes.kicker")}
        title={title}
        description={
          route.length === 0 ? t("routes.pending") : t("routes.progress", { completed, total })
        }
      />
      <RoutesDisclaimer />
      <section aria-labelledby="route-domains" className="mt-8">
        <h2 id="route-domains" className="text-[1.25rem]">
          {t("routes.domainsTitle")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("routes.guideVersion", { version: certification.guideVersion })}
        </p>
        <ol aria-labelledby="route-domains" className="mt-3 grid gap-1 text-sm">
          {certification.domains.map((domain) => (
            <li key={domain.number}>
              {domain.number} · {domain.name}
            </li>
          ))}
        </ol>
        <div className="mt-4">
          <GuideLinks certification={certification} />
        </div>
      </section>
      <section aria-labelledby="route-steps" className="mt-10">
        <h2 id="route-steps" className="mb-4 text-[1.25rem]">
          {t("routes.routeTitle")}
        </h2>
        {route.length === 0 ? (
          <p className="rounded-lg border border-dashed p-5 text-muted-foreground">
            {t("routes.pendingRoute")}
          </p>
        ) : (
          <ol aria-labelledby="route-steps" className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {route.map((scenario) => (
              <li key={scenario.id} className={CARD_ROWS}>
                <ScenarioCard
                  scenario={scenario}
                  areaNames={scenario.areas.map(areaName)}
                  progress={progress}
                  scenarios={scenarios}
                  lockAreaName={areaName}
                  headingLevel={3}
                />
              </li>
            ))}
          </ol>
        )}
      </section>
    </PageShell>
  );
}
