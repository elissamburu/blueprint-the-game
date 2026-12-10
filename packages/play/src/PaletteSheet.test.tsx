// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { buildPalette } from "@blueprint/game-engine";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PaletteSheet } from "./PaletteSheet";
import { bundle, pdfScenario, services } from "./testing/game-fixture";

afterEach(cleanup);

const palette = buildPalette(pdfScenario, {
  catalog: bundle.catalog.services,
  categories: bundle.catalog.categories,
  confusionGroups: bundle.catalog.confusionGroups,
  rules: bundle.rules,
});

const setup = (role: string | null = "Guarda los PDF.") => {
  const props = {
    onChoose: vi.fn(),
    onCancel: vi.fn(),
    returnFocus: vi.fn(),
  };
  const sheet = (shownRole: string | null) => (
    <PaletteSheet
      role={shownRole}
      slotNumber={3}
      serviceIds={palette.services}
      catalog={services}
      iconSrc={() => undefined}
      categories={bundle.catalog.categories}
      placed={new Set(["lambda"])}
      {...props}
    />
  );
  const { rerender } = render(sheet(role));
  /** Like GameScreen: the slot of the sheet changes from outside (a choice closes it). */
  const show = (shownRole: string | null) => rerender(sheet(shownRole));
  return { ...props, show, user: userEvent.setup() };
};

describe("PaletteSheet", () => {
  it("is closed without a slot", () => {
    setup(null);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is a dialog that says which slot it is for, with the focus on itself, not on the search", () => {
    setup();
    const dialog = screen.getByRole("dialog", { name: "Elegí un servicio" });
    expect(dialog.textContent).toContain("Para el casillero 3: Guarda los PDF");
    expect(document.activeElement).toBe(dialog);
    expect(within(dialog).getByRole("searchbox", { name: "Buscar servicio" })).toBeTruthy();
    // Not draggable: a tap chooses.
    const card = within(dialog).getByRole("button", { name: /^AWS Lambda/ });
    expect(card.textContent).toContain("En uso");
    expect(card.getAttribute("aria-roledescription")).toBeNull();
  });

  it("chooses a service without cancelling the slot", async () => {
    const { user, onChoose, onCancel } = setup();
    await user.click(screen.getByRole("button", { name: /^Amazon S3/ }));
    expect(onChoose).toHaveBeenCalledWith("s3");
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("closes with the X as a cancel", async () => {
    const { user, onCancel } = setup();
    await user.click(screen.getByRole("button", { name: "Cerrar sin colocar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("after a choice, the next opening closes with one press of the X", async () => {
    const { user, show, onCancel } = setup();
    await user.click(screen.getByRole("button", { name: /^Amazon S3/ }));
    // The screen closes the sheet after a choice, without going through onOpenChange.
    show(null);
    show("Guarda los PDF.");
    await user.click(screen.getByRole("button", { name: "Cerrar sin colocar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("opens every time with the whole palette, not the last search", async () => {
    const { user, show } = setup();
    await user.type(screen.getByRole("searchbox", { name: "Buscar servicio" }), "lam");
    await user.click(screen.getByRole("button", { name: "Cerrar sin colocar" }));
    show(null);
    show("Guarda los PDF.");
    expect(screen.getByRole<HTMLInputElement>("searchbox", { name: "Buscar servicio" }).value).toBe(
      "",
    );
  });

  it("closes with Esc as a cancel", async () => {
    const { user, onCancel } = setup();
    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
