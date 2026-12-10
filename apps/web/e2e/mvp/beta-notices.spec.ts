// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Notice of the public beta: on every screen, and closed for good once closed.
import { expect, test, type Page } from "@playwright/test";
import { onboard, playFromListing } from "../support/app";
import { AREAS, CLUB_PHOTOS, EXPERIENCE } from "../support/fixture";

const betaNotice = (page: Page) => page.getByRole("region", { name: "Aviso de versión beta" });

const beginner = (page: Page) =>
  onboard(page, { areas: [AREAS.serverless], experience: EXPERIENCE.beginner });

test("el aviso de beta está en cada pantalla, con el enlace de feedback", async ({ page }) => {
  await page.goto("/");
  await expect(betaNotice(page)).toContainText(
    "Estás probando una versión beta. Tu progreso se guarda solo en este navegador.",
  );
  // Without VITE_FEEDBACK_URL in the build: the feedback issue form of the repository.
  await expect(
    betaNotice(page).getByRole("link", { name: /^Contanos qué te pareció/ }),
  ).toHaveAttribute("href", /\/issues\/new\?template=feedback-beta\.yml$/);
  // A static region: nothing is announced when the page loads.
  await expect(betaNotice(page).locator("[aria-live], [role=status], [role=alert]")).toHaveCount(0);
  await expect(betaNotice(page)).not.toHaveAttribute("aria-live");

  await beginner(page);
  await expect(betaNotice(page)).toBeVisible();
  // In the game too, once the brief (a modal dialog, which hides the rest) is closed.
  await playFromListing(page, CLUB_PHOTOS.title);
  await expect(betaNotice(page)).toBeVisible();
});

test("el aviso de beta se cierra y sigue cerrado al recargar", async ({ page }) => {
  await beginner(page);
  await betaNotice(page).getByRole("button", { name: "Cerrar el aviso de versión beta" }).click();
  await expect(betaNotice(page)).toHaveCount(0);
  // The focus is not lost: it goes to the content.
  await expect(page.getByRole("main")).toBeFocused();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Escenarios" })).toBeVisible();
  await expect(betaNotice(page)).toHaveCount(0);
});
