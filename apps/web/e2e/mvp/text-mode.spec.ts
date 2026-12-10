// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Text mode (RF-PLAY-19, ADR-0022): a scenario completed from start to end with the keyboard in
// the text mode, with an error, an orange kept and then retried, a hint and the result read where
// the focus lands. The mode is remembered, switching keeps the game, axe passes and, at 320 px
// (1280 px with a 400 % zoom), nothing scrolls sideways (1.4.10). Whether NVDA and Narrador read it
// well stays a manual check (docs/accesibilidad.md §7, tests 2 and 3).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { board, finish, onboard, scenarioCard, slot, slotName } from "../support/app";
import { expectNoBlockingViolations } from "../support/axe";
import { AREAS, CLUB_PHOTOS, EXPERIENCE } from "../support/fixture";

const { store, thumbnailer, index } = CLUB_PHOTOS.slots;

const textMode = (page: Page): Locator =>
  page.getByRole("region", { name: "El escenario en modo texto" });
const toggle = (page: Page): Locator => page.getByRole("button", { name: "Modo texto" });
const slotGroup = (page: Page, number: number, role: string): Locator =>
  textMode(page).getByRole("group", {
    name: `Casillero ${number}: ${role.replace(/\.$/, "")}`,
    exact: true,
  });
const result = (group: Locator): Locator => group.getByRole("heading", { level: 4 });

/** Opens the scenario from the listing and leaves the brief with the keyboard. */
const open = async (page: Page) => {
  await scenarioCard(page, CLUB_PHOTOS.title)
    .getByRole("link", { name: /^Jugar «/ })
    .click();
  const brief = page.getByRole("dialog", { name: CLUB_PHOTOS.title });
  await expect(brief.getByRole("button", { name: "Empezar a diseñar" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(brief).toBeHidden();
};

/** Chooses a service in the select of a slot and presses "Colocar", from the keyboard. */
const placeWithKeyboard = async (group: Locator, number: number, service: string) => {
  const select = group.getByLabel("Servicio", { exact: true });
  await select.focus();
  await select.selectOption({ label: service });
  await group.getByRole("button", { name: `Colocar, casillero ${number}` }).focus();
  await group.page().keyboard.press("Enter");
};

test("un escenario se completa en modo texto, con teclado, y el modo queda recordado", async ({
  page,
}) => {
  await onboard(page, { areas: [AREAS.serverless], experience: EXPERIENCE.beginner });
  await open(page);

  await test.step("pasar a modo texto: el caso, el flujo y cada casillero en su paso", async () => {
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
    await toggle(page).focus();
    await page.keyboard.press("Enter");
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
    await expect(board(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Reproducir flujo" })).toHaveCount(0);
    await expect(textMode(page).getByRole("heading", { name: "El caso" })).toBeVisible();
    await expect(textMode(page).getByRole("heading", { name: "Pasos del flujo" })).toBeVisible();
    for (const { number, role } of [store, thumbnailer, index]) {
      await expect(slotGroup(page, number, role)).toBeVisible();
    }
    await expectNoBlockingViolations(page, "modo texto, sin jugadas");
  });

  await test.step("un error, una pista y un naranja aceptado y vuelto a probar", async () => {
    const group = slotGroup(page, thumbnailer.number, thumbnailer.role);
    await placeWithKeyboard(group, thumbnailer.number, thumbnailer.incorrect);
    await expect(result(group)).toBeFocused();
    await expect(result(group)).toContainText("Incorrecto");
    await expect(result(group)).toContainText(thumbnailer.incorrect);

    await group.getByRole("button", { name: /^Ver pista .*, casillero 2$/ }).focus();
    await page.keyboard.press("Enter");
    await expect(group.getByRole("list", { name: "Pistas" })).toContainText(thumbnailer.hints[0]);

    await placeWithKeyboard(group, thumbnailer.number, thumbnailer.acceptable);
    await expect(result(group)).toBeFocused();
    await expect(result(group)).toContainText("Aceptable");
    await group.getByRole("button", { name: "Me quedo con esta" }).focus();
    await page.keyboard.press("Enter");
    await expect(result(group)).toBeFocused();
    await expect(result(group)).toContainText("Te quedaste con esta");
    await expect(group.getByLabel("Servicio", { exact: true })).toHaveCount(0);

    await group.getByRole("button", { name: "Probar otra" }).focus();
    await page.keyboard.press("Enter");
    await expect(group.getByLabel("Servicio", { exact: true })).toBeFocused();
    await expect(result(group)).toHaveCount(0);
    await expectNoBlockingViolations(page, "modo texto, con pistas y un casillero vacío");
  });

  await test.step("cambiar al diagrama no pierde nada, y volver tampoco", async () => {
    const group = slotGroup(page, store.number, store.role);
    await placeWithKeyboard(group, store.number, store.optimal);
    await expect(result(group)).toContainText("Óptimo");
    await toggle(page).click();
    await expect(slot(page, store.role)).toHaveAccessibleName(
      slotName(store.number, "Óptimo", store.optimal),
    );
    await toggle(page).click();
    await expect(result(slotGroup(page, store.number, store.role))).toContainText("Óptimo");
  });

  await test.step("el modo queda recordado al volver a abrir el escenario", async () => {
    await page.reload();
    const brief = page.getByRole("dialog", { name: CLUB_PHOTOS.title });
    await expect(brief.getByRole("button", { name: "Empezar a diseñar" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(brief).toBeHidden();
    // The brief gives the focus to where the content starts: the title of the text mode.
    await expect(textMode(page).getByRole("heading", { level: 2 }).first()).toBeFocused();
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
    await expect(result(slotGroup(page, store.number, store.role))).toContainText("Óptimo");
  });

  await test.step("completar y finalizar", async () => {
    for (const { number, role, optimal } of [thumbnailer, index]) {
      const group = slotGroup(page, number, role);
      await placeWithKeyboard(group, number, optimal);
      await expect(result(group)).toContainText("Óptimo");
    }
    await expectNoBlockingViolations(page, "modo texto, completo");
    await finish(page);
  });
});

test.describe("con zoom al 400 %", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("el modo texto no tiene scroll horizontal", async ({ page }) => {
    await onboard(page, { areas: [AREAS.serverless], experience: EXPERIENCE.beginner });
    await open(page);
    await toggle(page).click();
    const group = slotGroup(page, thumbnailer.number, thumbnailer.role);
    await placeWithKeyboard(group, thumbnailer.number, thumbnailer.acceptable);
    await expect(result(group)).toContainText("Aceptable");
    const overflow = await textMode(page).evaluate((root) => {
      const wider = [...root.querySelectorAll<HTMLElement>("*")].filter(
        (el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1,
      );
      return {
        scroll: root.scrollWidth - root.clientWidth,
        wider: wider.map((el) => `${el.tagName.toLowerCase()}: ${el.textContent?.slice(0, 40)}`),
      };
    });
    expect(overflow).toEqual({ scroll: 0, wider: [] });
  });
});
