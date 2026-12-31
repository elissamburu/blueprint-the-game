// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// The special editions (RF-NAV-09) through the real routes, with an edition over the scenarios of
// the test bundle.
import type { PlayerProgress } from "@blueprint/game-engine";
import type { BundleIndex, Edition } from "@blueprint/scenario-schema";
import { cleanup, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../../app/App";
import { useContentStore } from "../../content/content-store";
import { bundleFiles, fetchFrom } from "../../content/testing/bundle-fixture";
import "../../i18n";
import { useProgressStore } from "../../progress/progress-store";
import { newProgress, storeProgress } from "../../testing/progress-fixture";

const STATIC = "El sitio institucional de una ONG, seguro y rápido en todo el mundo";
const PDF = "Comprobantes en PDF para un estudio contable";

const demo: Edition = {
  id: "demo",
  title: "Edición de prueba",
  summary: "Un resumen de prueba.",
  intro: "Primer párrafo.\n\nSegundo párrafo.",
  updatedAt: "2026-12-30",
  sources: [{ title: "Fuente de prueba", url: "https://aws.amazon.com/fuente/" }],
  watch: [{ title: "Anuncio", note: "Puede cambiar.", url: "https://aws.amazon.com/anuncio/" }],
  route: ["serverless-pdf-processing", "static-website-https"],
};

const serve = (editions: Edition[]) => {
  const files = bundleFiles(["published", "beta", "draft"]);
  const index = files["index.json"] as BundleIndex;
  vi.stubGlobal("fetch", fetchFrom({ ...files, "index.json": { ...index, editions } }));
};

beforeEach(() => {
  useContentStore.setState(useContentStore.getInitialState(), true);
  useProgressStore.setState(useProgressStore.getInitialState(), true);
  localStorage.clear();
  serve([demo]);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderAt = async (path: string, progress: PlayerProgress) => {
  storeProgress(progress);
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { level: 1 });
};

const played = (): PlayerProgress => ({
  ...newProgress("expert", ["networking"]),
  started: ["static-website-https"],
  best: {
    "static-website-https": {
      version: 1,
      level: 100,
      areas: ["networking", "storage"],
      score: 400,
      maxScore: 400,
      xp: 400,
      hintsUsed: 0,
      perfect: true,
      allOptimal: true,
    },
  },
});

const nav = () => within(screen.getByRole("navigation", { name: "Principal" }));

const noViolations = async () => {
  const { violations } = await axe.run(document.body, {
    rules: { "color-contrast": { enabled: false } },
  });
  expect(violations.map((v) => v.id)).toEqual([]);
};

describe("EditionsPage", () => {
  it("lists editions with progress", async () => {
    await renderAt("/ediciones", played());
    const card = await screen.findByRole("article", { name: demo.title });
    expect(within(card).getByText(demo.summary)).toBeTruthy();
    expect(within(card).getByText("1 de 2 completados")).toBeTruthy();
    expect(
      within(card)
        .getByRole("link", { name: `Ver ${demo.title}` })
        .getAttribute("href"),
    ).toBe("/ediciones/demo");
    await noViolations();
  });

  it("says so when there are no editions", async () => {
    serve([]);
    await renderAt("/ediciones", played());
    expect(await screen.findByText("Por ahora no hay ediciones especiales.")).toBeTruthy();
  });
});

describe("EditionPage", () => {
  it("shows scenarios in route order, the intro, the sources and the date", async () => {
    await renderAt("/ediciones/demo", played());
    expect(await screen.findByRole("heading", { level: 1, name: demo.title })).toBeTruthy();
    const route = screen.getByRole("list", { name: "Escenarios de la edición" });
    expect(
      within(route)
        .getAllByRole("heading", { level: 3 })
        .map((h) => h.textContent),
    ).toEqual([PDF, STATIC]);
    expect(screen.getByText("Primer párrafo.").tagName).toBe("P");
    expect(screen.getByText("Segundo párrafo.").tagName).toBe("P");
    expect(screen.getByRole("link", { name: /Fuente de prueba/ }).getAttribute("href")).toBe(
      "https://aws.amazon.com/fuente/",
    );
    expect(screen.getByText("Actualizada el 30 de diciembre de 2026.")).toBeTruthy();
    await noViolations();
  });

  it("shows the lock reason to a newcomer", async () => {
    await renderAt("/ediciones/demo", newProgress("newcomer", ["fundamentos"]));
    const route = await screen.findByRole("list", { name: "Escenarios de la edición" });
    const cards = within(route).getAllByRole("article");
    expect(cards).toHaveLength(2);
    for (const card of cards) {
      expect(within(card).getAllByText("Bloqueado").length).toBeGreaterThan(0);
      expect(within(card).queryByRole("link")).toBeNull();
    }
  });

  it("labels watch items as preview", async () => {
    await renderAt("/ediciones/demo", played());
    const watch = await screen.findByRole("list", { name: "Para seguir de cerca" });
    expect(within(watch).getByText("En preview")).toBeTruthy();
    expect(within(watch).getByText("Puede cambiar.")).toBeTruthy();
    expect(within(watch).getByRole("link", { name: /Anuncio/ })).toBeTruthy();
  });

  it("omits the watch section when absent", async () => {
    const { watch: _watch, ...plain } = demo;
    serve([plain]);
    await renderAt("/ediciones/demo", played());
    await screen.findByRole("list", { name: "Escenarios de la edición" });
    expect(screen.queryByText("Para seguir de cerca")).toBeNull();
  });

  it("shows Not found for an unknown edition", async () => {
    await renderAt("/ediciones/xyz", played());
    expect(await screen.findByRole("heading", { name: "Página no encontrada" })).toBeTruthy();
  });
});

describe("Editions in the menu", () => {
  it("shows the menu item with editions", async () => {
    await renderAt("/escenarios", played());
    expect(await nav().findByRole("link", { name: "Ediciones" })).toBeTruthy();
  });

  it("hides the menu item without editions", async () => {
    serve([]);
    await renderAt("/escenarios", played());
    await screen.findByText(STATIC);
    expect(nav().queryByRole("link", { name: "Ediciones" })).toBeNull();
    expect(nav().getAllByRole("link")).toHaveLength(3);
  });
});
