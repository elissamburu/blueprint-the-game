// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// The certification routes (RF-NAV-07) through the real routes, against the real bundle and a
// progress made by game-engine.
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

const STATIC = "El sitio institucional de una ONG, seguro y rápido en todo el mundo";
const PDF = "Comprobantes en PDF para un estudio contable";
const VPC = "Una aplicación en subredes privadas que no puede salir a internet";
const SAA = "SAA-C03 · AWS Certified Solutions Architect - Associate";
const CLF = "CLF-C02 · AWS Certified Cloud Practitioner";
const SAA_PDF =
  "https://docs.aws.amazon.com/pdfs/aws-certification/latest/solutions-architect-associate-03/solutions-architect-associate-03.pdf";

beforeEach(() => {
  useContentStore.setState(useContentStore.getInitialState(), true);
  useProgressStore.setState(useProgressStore.getInitialState(), true);
  localStorage.clear();
  vi.stubGlobal("fetch", fetchFrom(bundleFiles(["published", "beta", "draft"])));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderAt = async (path: string, progress: PlayerProgress | null) => {
  if (progress !== null) storeProgress(progress);
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { level: 1 });
};

/** A player who completed the static website. */
const played = (): PlayerProgress => {
  const progress = newProgress("expert", ["networking"]);
  return {
    ...progress,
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
  };
};

const certificationCard = async (name: string) => screen.findByRole("article", { name });

describe("RoutesPage", () => {
  it("shows one card per certification with progress", async () => {
    await renderAt("/rutas", played());
    expect(
      await screen.findByRole("heading", { level: 1, name: "Rutas de certificación" }),
    ).toBeTruthy();
    const saa = await certificationCard(SAA);
    expect(within(saa).getByText("1 de 3 completados")).toBeTruthy();
    expect(
      within(saa)
        .getByRole("link", { name: `Ver la ruta ${SAA}` })
        .getAttribute("href"),
    ).toBe("/rutas/SAA-C03");
    expect(
      within(saa)
        .getByRole("link", { name: /Guía oficial del examen \(PDF\)/ })
        .getAttribute("href"),
    ).toBe(SAA_PDF);
    const clf = await certificationCard(CLF);
    expect(within(clf).getByText("1 de 1 completados")).toBeTruthy();
  });

  it("lists every exam of certifications.yaml; one without scenarios says it is pending", async () => {
    await renderAt("/rutas", played());
    await certificationCard(SAA);
    expect(screen.getAllByRole("article")).toHaveLength(13);
    const aib = await certificationCard("AIB-C01 · AWS Certified AI Business Strategist");
    expect(within(aib).getByText("Pendiente")).toBeTruthy();
    expect(within(aib).getByText("Todavía no hay escenarios en esta ruta.")).toBeTruthy();
    expect(within(aib).queryByText(/completados/)).toBeNull();
    // The guide is there even before the scenarios.
    expect(within(aib).getByRole("link", { name: /Guía oficial del examen \(PDF\)/ })).toBeTruthy();
  });

  it("shows the disclaimer", async () => {
    await renderAt("/rutas", played());
    expect(
      await screen.findByText(
        "Estas rutas son práctica de diseño relacionada con los dominios publicados de cada examen. No son una preparación oficial ni garantizan aprobarlo. Blueprint no está afiliado a AWS.",
      ),
    ).toBeTruthy();
  });

  it("sends a player without progress to the onboarding", async () => {
    await renderAt("/rutas", null);
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Entrená tu criterio para diseñar en la nube.",
      }),
    ).toBeTruthy();
  });
});

describe("RoutePage", () => {
  it("lists the route in order", async () => {
    await renderAt("/rutas/SAA-C03", played());
    expect(await screen.findByRole("heading", { level: 1, name: SAA })).toBeTruthy();
    const route = screen.getByRole("list", { name: "Ruta sugerida" });
    const titles = within(route)
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
    expect(titles).toEqual([STATIC, PDF, VPC]);
  });

  it("lists the official domains", async () => {
    await renderAt("/rutas/SAA-C03", played());
    const domains = await screen.findByRole("list", { name: "Dominios del examen" });
    expect(
      within(domains)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      "1 · Design Secure Architectures",
      "2 · Design Resilient Architectures",
      "3 · Design High-Performing Architectures",
      "4 · Design Cost-Optimized Architectures",
    ]);
  });

  it("links the official guide and its PDF", async () => {
    await renderAt("/rutas/SAA-C03", played());
    const pdf = await screen.findByRole("link", { name: /Guía oficial del examen \(PDF\)/ });
    expect(pdf.getAttribute("href")).toBe(SAA_PDF);
    expect(pdf.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("RoutePage shows a locked scenario as locked", async () => {
    await renderAt("/rutas/SAA-C03", newProgress("beginner", ["networking"]));
    const vpc = await screen.findByRole("article", { name: VPC });
    expect(within(vpc).getByText("Bloqueado")).toBeTruthy();
    expect(within(vpc).queryByRole("link")).toBeNull();
  });

  it("RoutePage sends a player without progress to the onboarding", async () => {
    await renderAt("/rutas/SAA-C03", null);
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Entrená tu criterio para diseñar en la nube.",
      }),
    ).toBeTruthy();
  });

  it("RoutePage of a pending route shows the domains and says the scenarios are coming", async () => {
    await renderAt("/rutas/AIB-C01", played());
    expect(await screen.findByRole("list", { name: "Dominios del examen" })).toBeTruthy();
    expect(
      screen.getByText(
        "Todavía no hay escenarios en esta ruta. Los estamos armando: mientras tanto podés repasar los dominios del examen y su guía oficial.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Ruta sugerida" })).toBeNull();
  });

  it("RoutePage renders not found for an unknown exam", async () => {
    await renderAt("/rutas/XYZ-C01", played());
    expect(
      await screen.findByRole("heading", { level: 1, name: "Página no encontrada" }),
    ).toBeTruthy();
  });

  it("has no axe violations", async () => {
    await renderAt("/rutas/SAA-C03", played());
    await screen.findByRole("list", { name: "Ruta sugerida" });
    const results = await axe.run(document.body, {
      resultTypes: ["violations"],
      // jsdom does not compute styles: contrast is checked on the tokens (docs/design).
      rules: { "color-contrast": { enabled: false } },
    });
    expect(
      results.violations.filter((v) => v.impact === "critical" || v.impact === "serious"),
    ).toEqual([]);
  });
});
