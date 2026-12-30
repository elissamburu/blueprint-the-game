// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// One special edition (RF-NAV-09): its introduction, its scenarios in order with the cards and
// locks of the listing, the announcements still in preview and the sources.
import { routeProgress, scenarioStatus } from "@blueprint/game-engine";
import type { BundleIndexEntry, Edition } from "@blueprint/scenario-schema";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import NotFoundPage from "../../app/NotFoundPage";
import { PageHeading, PageShell, usePageTitle } from "../../app/page";
import type { ContentBundle } from "../../content/load-bundle";
import { RequireContent } from "../../content/RequireContent";
import { usePlayerProgress } from "../../progress/use-player-progress";
import { CARD_ROWS, ScenarioCard } from "../catalog-browse/ScenarioCard";
import { ExternalLink, RequireProgress } from "../certifications/route-parts";

export default function EditionPage() {
  const { id } = useParams();
  return (
    <RequireProgress>
      <RequireContent>
        {(bundle) => {
          const edition = bundle.index.editions.find((e) => e.id === id);
          return edition === undefined ? (
            <NotFoundPage />
          ) : (
            <EditionView bundle={bundle} edition={edition} />
          );
        }}
      </RequireContent>
    </RequireProgress>
  );
}

/** `updatedAt` is a calendar date: formatted in UTC so no time zone moves it to another day. */
const longDate = (isoDate: string, language: string): string =>
  new Intl.DateTimeFormat(language, { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(isoDate),
  );

function EditionView({ bundle, edition }: { bundle: ContentBundle; edition: Edition }) {
  const { t, i18n } = useTranslation();
  usePageTitle(edition.title);
  const progress = usePlayerProgress(bundle);
  const { scenarios, areas } = bundle.index;
  const byId = new Map(scenarios.map((scenario) => [scenario.id, scenario]));
  const route = edition.route.flatMap((id): BundleIndexEntry[] => {
    const scenario = byId.get(id);
    return scenario === undefined ? [] : [scenario];
  });
  const { completed, total } = routeProgress(edition.route, (id) =>
    progress === null ? "new" : scenarioStatus(progress, id),
  );
  const areaName = (id: string) => areas.find((area) => area.id === id)?.name ?? id;
  return (
    <PageShell>
      <PageHeading
        kicker={t("editions.kicker")}
        title={edition.title}
        description={t("editions.progress", { completed, total })}
      />
      <div className="grid max-w-[70ch] gap-3 leading-[1.65]">
        {edition.intro.split(/\n\s*\n/).map((paragraph, i) => (
          <p key={i}>{paragraph}</p>
        ))}
      </div>
      <section aria-labelledby="edition-scenarios" className="mt-10">
        <h2 id="edition-scenarios" className="mb-4 text-[1.25rem]">
          {t("editions.scenariosTitle")}
        </h2>
        <ol
          aria-labelledby="edition-scenarios"
          className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
        >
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
      </section>
      {edition.watch !== undefined && (
        <section aria-labelledby="edition-watch" className="mt-10">
          <h2 id="edition-watch" className="text-[1.25rem]">
            {t("editions.watchTitle")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("editions.watchDescription")}</p>
          <ul aria-labelledby="edition-watch" className="mt-4 grid gap-4 md:grid-cols-2">
            {edition.watch.map((item) => (
              <li key={item.url} className="grid content-start gap-2 rounded-lg border bg-card p-4">
                <span className="justify-self-start rounded-full border border-warning bg-warning-soft px-2 py-[0.1rem] text-xs font-bold text-foreground">
                  {t("editions.preview")}
                </span>
                <ExternalLink href={item.url}>{item.title}</ExternalLink>
                <p className="text-sm leading-[1.55] text-muted-foreground">{item.note}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="edition-sources" className="mt-10">
        <h2 id="edition-sources" className="text-[1.25rem]">
          {t("editions.sourcesTitle")}
        </h2>
        <ul aria-labelledby="edition-sources" className="mt-3 grid gap-2">
          {edition.sources.map((source) => (
            <li key={source.url}>
              <ExternalLink href={source.url}>{source.title}</ExternalLink>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted-foreground">
          {t("editions.updatedAt", { date: longDate(edition.updatedAt, i18n.language) })}
        </p>
      </section>
    </PageShell>
  );
}
