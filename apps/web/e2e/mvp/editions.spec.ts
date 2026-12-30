// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Special editions (RF-NAV-09): a guest opens «Ediciones», enters one, sees its scenarios in order
// with the unlock rules of the listing, and starts a scenario from it.
import { expect, test } from "@playwright/test";
import { onboard } from "../support/app";
import { expectNoBlockingViolations } from "../support/axe";
import { AREAS, CLUB_PHOTOS, EXPERIENCE, PHOTO_QUEUE } from "../support/fixture";

const menu = "Principal";

test("a guest opens an edition and starts one of its scenarios", async ({ page }) => {
  await onboard(page, { areas: [AREAS.serverless], experience: EXPERIENCE.beginner });
  await page
    .getByRole("navigation", { name: menu })
    .getByRole("link", { name: "Ediciones" })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Ediciones especiales" })).toBeVisible();
  await expect(page.getByRole("article", { name: "Edición Fotos" })).toBeVisible();
  await expectNoBlockingViolations(page, "ediciones");

  await page.getByRole("link", { name: "Ver Edición Fotos" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Edición Fotos" })).toBeVisible();
  const route = page.getByRole("list", { name: "Escenarios de la edición" });
  await expect(route.getByRole("heading", { level: 3 })).toHaveText([
    PHOTO_QUEUE.title,
    CLUB_PHOTOS.title,
  ]);
  await expect(
    route.getByRole("article", { name: PHOTO_QUEUE.title }).getByText("Bloqueado"),
  ).toBeAttached();
  await expectNoBlockingViolations(page, "edición");

  await route.getByRole("article", { name: CLUB_PHOTOS.title }).getByRole("link").click();
  await expect(page).toHaveURL(/escenarios\/club-photos$/);
});

test.describe("at 320 px", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("the menu fits and the pages do not scroll sideways", async ({ page }) => {
    await onboard(page, { areas: [AREAS.serverless], experience: EXPERIENCE.beginner });
    const links = page.getByRole("navigation", { name: menu }).getByRole("link");
    await expect(links).toHaveCount(4);
    for (const link of await links.all()) {
      const box = await link.boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(320);
    }
    for (const path of ["ediciones", "ediciones/fotos"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, path).toBe(0);
    }
  });
});

test.describe("top bar with four sections and the sign-in buttons", () => {
  for (const width of [1440, 1280, 1024, 900, 768]) {
    test(`nothing overlaps at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await onboard(page, { areas: [AREAS.serverless], experience: EXPERIENCE.beginner });
      await expect(
        page.getByRole("navigation", { name: menu }).getByRole("link", { name: "Ediciones" }),
      ).toBeVisible();
      // Other systems have wider fonts than the one of this machine: leave them room.
      await page.addStyleTag({ content: "header { letter-spacing: 0.04em; }" });
      const overlaps = await page.getByRole("banner").evaluate((header) => {
        const items = [...header.querySelectorAll("a, button, p")].map((el) => ({
          text: (el.textContent ?? "").trim(),
          box: el.getBoundingClientRect(),
        }));
        return items.flatMap((a, i) =>
          items
            .slice(i + 1)
            .filter(
              (b) =>
                a.box.left < b.box.right &&
                b.box.left < a.box.right &&
                a.box.top < b.box.bottom &&
                b.box.top < a.box.bottom,
            )
            .map((b) => `${a.text} / ${b.text}`),
        );
      });
      expect(overlaps).toEqual([]);
    });
  }
});
