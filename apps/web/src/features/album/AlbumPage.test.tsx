// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// The service album (RF-GAM-06) through the real routes, against the real catalog.
import type { PlayerProgress } from "@blueprint/game-engine";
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

beforeEach(() => {
  useContentStore.setState(useContentStore.getInitialState(), true);
  useProgressStore.setState(useProgressStore.getInitialState(), true);
  localStorage.clear();
  vi.stubGlobal("fetch", fetchFrom(bundleFiles(["published", "published", "published"])));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderAlbum = async (progress: PlayerProgress | null) => {
  if (progress !== null) storeProgress(progress);
  render(
    <MemoryRouter initialEntries={["/album"]}>
      <AppRoutes />
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { level: 1 });
};

const withAlbum = (album: readonly string[]): PlayerProgress => ({
  ...newProgress("aws-user"),
  album,
});

describe("service album (RF-GAM-06)", () => {
  it("shows a card for each service placed green, in the order they were found", async () => {
    // "retired-service" is no longer in the catalog: it is left out, not shown broken.
    await renderAlbum(withAlbum(["s3", "lambda", "retired-service"]));
    expect(screen.getByRole("heading", { level: 1, name: "Álbum de servicios" })).toBeTruthy();
    expect(screen.getByText(/^2 de \d+ servicios del catálogo$/)).toBeTruthy();
    const cards = within(screen.getByRole("list", { name: "Tus fichas" })).getAllByRole("listitem");
    expect(cards.map((card) => within(card).getByRole("heading").textContent)).toEqual([
      "Amazon S3",
      "AWS Lambda",
    ]);
    const lambda = cards[1] as HTMLElement;
    expect(lambda.textContent).toContain("Código que corre cuando pasa algo");
    expect(lambda.textContent).toContain(
      "Ejecuta código en respuesta a eventos sin administrar servidores; cobra por uso.",
    );
    const docs = within(lambda).getByRole("link", { name: /Documentación de AWS Lambda/ });
    expect(docs.getAttribute("href")).toBe("https://docs.aws.amazon.com/lambda/");
  });

  it("an empty album says how to get the first card and links to the scenarios", async () => {
    await renderAlbum(withAlbum([]));
    expect(
      screen.getByText(
        "Todavía no tenés fichas. Cada servicio que colocás en verde en un escenario suma su ficha.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir a los escenarios" }).getAttribute("href")).toBe(
      "/escenarios",
    );
  });

  it("sends a player without progress to the onboarding", async () => {
    await renderAlbum(null);
    expect(screen.getByRole("radiogroup", { name: "¿Cuál es tu experiencia?" })).toBeTruthy();
  });

  it("has no axe violations", async () => {
    await renderAlbum(withAlbum(["s3", "lambda"]));
    const results = await axe.run(document.body, {
      resultTypes: ["violations"],
      rules: { "color-contrast": { enabled: false } },
    });
    expect(
      results.violations.filter((v) => v.impact === "critical" || v.impact === "serious"),
    ).toEqual([]);
  });
});
