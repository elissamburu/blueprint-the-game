// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Pieces shared by the routes pages (RF-NAV-07): the disclaimer and the links to the official
// exam guide. The guide and its PDF are AWS's: they are linked, never copied.
import type { Certification } from "@blueprint/scenario-schema";
import { ExternalLinkIcon, FileTextIcon, InfoIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

export function RoutesDisclaimer() {
  const { t } = useTranslation();
  return (
    <p className="flex items-start gap-2 rounded-lg border bg-muted p-4 text-sm leading-[1.55] text-muted-foreground">
      <InfoIcon aria-hidden className="mt-[0.15rem] size-4 shrink-0" />
      {t("routes.disclaimer")}
    </p>
  );
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 text-sm text-primary underline underline-offset-4"
    >
      {children}
      <ExternalLinkIcon aria-hidden className="size-3.5" />
      <span className="sr-only">{t("about.external")}</span>
    </a>
  );
}

/** The official guide page (optional) and its PDF. */
export function GuideLinks({
  certification,
  withPage = true,
}: {
  certification: Certification;
  withPage?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <span className="flex flex-wrap gap-x-5 gap-y-2">
      <ExternalLink href={certification.guidePdfUrl}>
        <FileTextIcon aria-hidden className="size-4" />
        {t("routes.guidePdf")}
      </ExternalLink>
      {withPage && (
        <ExternalLink href={certification.guideUrl}>{t("routes.guidePage")}</ExternalLink>
      )}
    </span>
  );
}

export const certificationTitle = (certification: Certification): string =>
  `${certification.exam} · ${certification.name}`;
