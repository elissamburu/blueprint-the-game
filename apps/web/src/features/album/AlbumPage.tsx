// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// The service album (RF-GAM-06): a card for each catalog entry the player placed green
// themselves, in the order they found them. The engine decides what goes in (progress.album);
// the card shows what the catalog says: what it is and its official docs. "When to use" and
// "when not" appear for the entries whose catalog has them.
import type { Service } from "@blueprint/scenario-schema";
import { entryIcon } from "@blueprint/play";
import { Button } from "@blueprint/ui/components/button";
import { ServiceIcon } from "@blueprint/ui/components/service-icon";
import { formatNumber } from "@blueprint/ui/lib/format";
import { ArrowRightIcon, ExternalLinkIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PageHeading, PageShell, usePageTitle } from "../../app/page";
import type { ContentBundle } from "../../content/load-bundle";
import { RequireContent } from "../../content/RequireContent";
import { useProgressStore } from "../../progress/progress-store";
import { serviceIconSrc } from "../../service-icons";
import { RequireProgress } from "../certifications/route-parts";

export default function AlbumPage() {
  const { t } = useTranslation();
  usePageTitle(t("album.title"));
  return (
    <RequireProgress>
      <RequireContent>{(bundle) => <Album bundle={bundle} />}</RequireContent>
    </RequireProgress>
  );
}

function Album({ bundle }: { bundle: ContentBundle }) {
  const { t } = useTranslation();
  const album = useProgressStore((s) => s.progress?.album ?? []);
  const byId = new Map<string, Service>(bundle.catalog.services.map((s) => [s.id, s]));
  // An entry retired from the catalog stays in the progress but has no card to show.
  const cards = album.flatMap((id) => {
    const entry = byId.get(id);
    return entry === undefined ? [] : [entry];
  });
  const listId = "album-cards";
  return (
    <PageShell>
      <PageHeading
        kicker={t("album.kicker")}
        title={t("album.title")}
        description={t("album.count", {
          found: formatNumber(cards.length),
          total: formatNumber(bundle.catalog.services.length),
        })}
      />
      {cards.length === 0 ? (
        <div className="rounded-lg border bg-card p-5">
          <p>{t("album.empty")}</p>
          <Button asChild className="mt-4">
            <Link to="/escenarios">
              {t("album.toScenarios")}
              <ArrowRightIcon aria-hidden />
            </Link>
          </Button>
        </div>
      ) : (
        <>
          <h2 id={listId} className="sr-only">
            {t("album.cards")}
          </h2>
          <ul aria-labelledby={listId} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((entry) => (
              <AlbumCard key={entry.id} entry={entry} />
            ))}
          </ul>
        </>
      )}
    </PageShell>
  );
}

function AlbumCard({ entry }: { entry: Service }) {
  const { t } = useTranslation();
  return (
    <li className="flex flex-col rounded-lg border bg-card p-5">
      <div className="flex items-center gap-3">
        <ServiceIcon
          {...entryIcon(entry, serviceIconSrc)}
          name={entry.name}
          category={entry.category}
          decorative
          className="size-10 shrink-0"
        />
        <div className="min-w-0">
          <h3 className="text-lg font-semibold">{entry.name}</h3>
          {entry.plainName !== undefined && (
            <p className="text-sm text-muted-foreground">{entry.plainName}</p>
          )}
        </div>
      </div>
      <p className="mt-3">{entry.short}</p>
      {entry.whenToUse !== undefined && (
        <p className="mt-3 text-sm">
          <strong>{t("album.whenToUse")}</strong> {entry.whenToUse}
        </p>
      )}
      {entry.whenNotToUse !== undefined && (
        <p className="mt-2 text-sm">
          <strong>{t("album.whenNotToUse")}</strong> {entry.whenNotToUse}
        </p>
      )}
      <a
        href={entry.docs}
        target="_blank"
        rel="noreferrer"
        className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-primary underline underline-offset-2"
      >
        {t("album.docs", { name: entry.name })}
        <ExternalLinkIcon aria-hidden className="size-4" />
        <span className="sr-only">{t("album.newTab")}</span>
      </a>
    </li>
  );
}
