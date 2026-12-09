// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Certification routes (RF-NAV-07): a guest opens «Rutas», enters SAA-C03 and sees the official
// guide, the domains and the route in order, with the unlock rules of the listing.
import { expect, test } from "@playwright/test";
import { onboard } from "../support/app";
import { expectNoBlockingViolations } from "../support/axe";
import { AREAS, CLUB_PHOTOS, EXPERIENCE, PHOTO_QUEUE } from "../support/fixture";

const SAA = "SAA-C03 · AWS Certified Solutions Architect - Associate";

test("a guest opens Rutas, enters SAA-C03 and sees the ordered route", async ({ page }) => {
  await onboard(page, { areas: [AREAS.serverless], experience: EXPERIENCE.beginner });
  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Rutas" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Rutas de certificación" }),
  ).toBeVisible();
  const card = page.getByRole("article", { name: SAA });
  await expect(card.getByText("0 de 2 completados")).toBeVisible();
  await expect(card.getByRole("link", { name: /Guía oficial del examen \(PDF\)/ })).toHaveAttribute(
    "href",
    /solutions-architect-associate-03\.pdf$/,
  );
  await expectNoBlockingViolations(page, "rutas");

  await card.getByRole("link", { name: `Ver la ruta ${SAA}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: SAA })).toBeVisible();
  const route = page.getByRole("list", { name: "Ruta sugerida" });
  await expect(route.getByRole("heading", { level: 3 })).toHaveText([
    CLUB_PHOTOS.title,
    PHOTO_QUEUE.title,
  ]);
  // Level 200 stays locked for a beginner: the route does not skip the unlock rules.
  const queue = route.getByRole("article", { name: PHOTO_QUEUE.title });
  await expect(queue.getByText("Bloqueado")).toBeAttached();
  await expect(queue.getByRole("link")).toHaveCount(0);
  await expectNoBlockingViolations(page, "ruta SAA-C03");
});
