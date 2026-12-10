// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// The game on a phone (F6, RNF-01, RF-PLAY-05): at 390 px, with touch and without any drag, a
// scenario is completed by tapping a slot and then a service in the bottom sheet. The board takes
// the whole width (no side palette), the sheet is a modal dialog that gives the focus back to the
// slot, closing it without choosing releases the slot, and no page scrolls sideways.
import { expect, test, type Page } from "@playwright/test";
import {
  emptySlotName,
  feedback,
  finish,
  onboard,
  palette,
  scenarioCard,
  slot,
  slotName,
} from "../support/app";
import { expectNoBlockingViolations } from "../support/axe";
import { AREAS, CLUB_PHOTOS, EXPERIENCE } from "../support/fixture";

const { store, thumbnailer, index } = CLUB_PHOTOS.slots;

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const sheet = (page: Page) => page.getByRole("dialog", { name: "Elegí un servicio" });

/** Sideways scroll of the page (0 when it fits the screen). */
const horizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("un escenario se completa en un teléfono de 390 px tocando, sin arrastrar", async ({
  page,
}) => {
  await onboard(page, { areas: [AREAS.serverless], experience: EXPERIENCE.beginner });
  expect(await horizontalScroll(page), "listado").toBe(0);
  // The whole text, also on a phone: the accessible name starts with what is seen (WCAG 2.5.3).
  await expect(page.getByRole("button", { name: "Continuar con Google" })).toHaveText(
    "Continuar con Google",
  );
  await expect(page.getByRole("navigation", { name: "Principal" })).toBeInViewport();

  await scenarioCard(page, CLUB_PHOTOS.title)
    .getByRole("link", { name: /^Jugar «/ })
    .tap();
  await page.getByRole("button", { name: "Empezar a diseñar" }).tap();
  // No side palette: the board has the whole width; "Ajustar a la pantalla" shows every slot.
  await expect(palette(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Ajustar a la pantalla" }).tap();
  expect(await horizontalScroll(page), "juego").toBe(0);

  await test.step("tocar un casillero abre la paleta abajo; cerrarla lo libera", async () => {
    await slot(page, thumbnailer.role).tap();
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page)).toContainText(`Para el casillero ${thumbnailer.number}:`);
    await expectNoBlockingViolations(page, "bottom sheet de la paleta");
    await sheet(page).getByRole("button", { name: "Cerrar sin colocar" }).tap();
    await expect(sheet(page)).toBeHidden();
    await expect(slot(page, thumbnailer.role)).toBeFocused();
    await expect(slot(page, thumbnailer.role)).toHaveAccessibleName(
      emptySlotName(thumbnailer.number),
    );
  });

  await test.step("girar el teléfono con la paleta abierta no la vuelve a abrir sola", async () => {
    await slot(page, thumbnailer.role).tap();
    await expect(sheet(page)).toBeVisible();
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(sheet(page)).toBeHidden();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(sheet(page)).toBeHidden();
    await page.getByRole("button", { name: "Ajustar a la pantalla" }).tap();
  });

  await test.step("un error y después el óptimo, siempre tocando", async () => {
    await slot(page, thumbnailer.role).tap();
    await sheet(page).getByRole("button", { name: thumbnailer.incorrect, exact: true }).tap();
    await expect(sheet(page)).toBeHidden();
    await expect(feedback(page, "Incorrecto")).toBeVisible();
    await expect(slot(page, thumbnailer.role)).toBeFocused();
    // After a choice, the X closes the next sheet at the first press.
    await slot(page, thumbnailer.role).tap();
    await sheet(page).getByRole("button", { name: "Cerrar sin colocar" }).tap();
    await expect(sheet(page)).toBeHidden();
    // A red slot takes another service: the sheet opens again.
    await slot(page, thumbnailer.role).tap();
    await sheet(page).getByRole("button", { name: thumbnailer.optimal, exact: true }).tap();
    await expect(slot(page, thumbnailer.role)).toHaveAccessibleName(
      slotName(thumbnailer.number, "Óptimo", thumbnailer.optimal),
    );
    // A green slot only shows its feedback: no sheet.
    await slot(page, thumbnailer.role).tap();
    await expect(sheet(page)).toBeHidden();
  });

  await test.step("completar y finalizar", async () => {
    for (const { number, role, optimal } of [store, index]) {
      await slot(page, role).tap();
      await sheet(page).getByRole("button", { name: optimal, exact: true }).tap();
      await expect(slot(page, role)).toHaveAccessibleName(slotName(number, "Óptimo", optimal));
    }
    await expectNoBlockingViolations(page, "juego en un teléfono, completo");
    await finish(page);
    expect(await horizontalScroll(page), "resumen").toBe(0);
  });
});
