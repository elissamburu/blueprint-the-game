// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// The profile through the real routes (RF-GAM-01, RF-ONB-03): rank and progress to the next one,
// completed scenarios, open levels, editing areas and experience, and resetting the progress.
import {
  applyScenarioResult,
  scenarioResult,
  slotNodes,
  applyCommand,
  commands,
  type PlayerProgress,
} from "@blueprint/game-engine";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe, { type RunOptions } from "axe-core";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../../app/App";
import { useAuthStore } from "../../auth/auth-store";
import { useContentStore } from "../../content/content-store";
import { bundleFiles, fetchFrom } from "../../content/testing/bundle-fixture";
import "../../i18n";
import { PROGRESS_STORAGE_KEY } from "../../progress/local-storage-progress-repository";
import { localDay } from "../../progress/local-day";
import { useProgressStore } from "../../progress/progress-store";
import { newProgress, storedProgress, storeProgress } from "../../testing/progress-fixture";
import { bundle, newSession, pdfScenario } from "../play/testing/game-fixture";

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

const renderProfile = async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={["/perfil"]}>
      <AppRoutes />
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { level: 1, name: "Tu perfil" });
  return user;
};

/** The PDF scenario completed green at the first attempt. */
const withPdfCompleted = (progress: PlayerProgress): PlayerProgress => {
  const session = slotNodes(pdfScenario).reduce((state, node) => {
    const optimal = node.answers.find((a) => a.grade === "optimal");
    if (optimal === undefined) throw new Error("slot without optimal");
    return applyCommand(state, commands.placeService(node.id, optimal.service)).state;
  }, newSession());
  return applyScenarioResult(
    progress,
    scenarioResult(session),
    bundle.rules,
    bundle.index.scenarios,
  ).progress;
};

const rankBand = () => screen.getByRole("region", { name: "Rango actual" });

describe("profile", () => {
  it("sends a player without progress to the onboarding", async () => {
    render(
      <MemoryRouter initialEntries={["/perfil"]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole("radiogroup", { name: "¿Cuál es tu experiencia?" }),
    ).toBeTruthy();
  });

  it("shows the rank and the progress to the next one, from game-rules.yaml", async () => {
    storeProgress({ ...newProgress("aws-user"), xp: 1840 });
    await renderProfile();
    expect(within(rankBand()).getByText("Constructor")).toBeTruthy();
    expect(within(rankBand()).getByText("1.840 de 5.000 XP para alcanzar Arquitecto")).toBeTruthy();
    const bar = within(rankBand()).getByRole("progressbar", { name: "Progreso hacia Arquitecto" });
    expect(bar.getAttribute("aria-valuemin")).toBe("1000");
    expect(bar.getAttribute("aria-valuemax")).toBe("5000");
    expect(bar.getAttribute("aria-valuenow")).toBe("1840");
    expect(bar.getAttribute("aria-valuetext")).toBe("1.840 de 5.000 XP");
    // The rank has no "Nv. N", and there is no daily goal.
    expect(screen.queryByText(/Nv\.|Nivel 7|Meta diaria/)).toBeNull();
  });

  it("has no progress bar at the highest rank", async () => {
    storeProgress({ ...newProgress("aws-user"), xp: 45_000 });
    await renderProfile();
    expect(within(rankBand()).getByText("Principal")).toBeTruthy();
    expect(within(rankBand()).getByText("45.000 XP. Llegaste al rango más alto.")).toBeTruthy();
    expect(within(rankBand()).queryByRole("progressbar")).toBeNull();
  });

  it("lists the completed scenarios with their best result and the open levels by area", async () => {
    storeProgress(withPdfCompleted(newProgress("aws-user")));
    await renderProfile();
    expect(screen.getByText("1 escenario completado")).toBeTruthy();
    const completed = screen.getByRole("region", { name: "Escenarios completados" });
    expect(within(completed).getByText(pdfScenario.title)).toBeTruthy();
    const max = slotNodes(pdfScenario).length * 100;
    expect(within(completed).getByText(new RegExp(`Mejor puntaje: ${max} de ${max}`))).toBeTruthy();

    const levels = screen.getByRole("region", { name: "Niveles desbloqueados" });
    const serverless = within(levels).getByText("Serverless").parentElement;
    if (serverless === null) throw new Error("no serverless row");
    // Completing the only serverless scenario of level 200 opened 300 (CA RF-NAV-03).
    expect(
      within(serverless)
        .getAllByText(/Nivel/)
        .map((b) => b.textContent),
    ).toEqual(["Nivel 0", "Nivel 100", "Nivel 200", "Nivel 300"]);
  });

  it("edits the areas and raises the experience, opening its levels (RF-ONB-03)", async () => {
    storeProgress(newProgress("aws-user", ["serverless"]));
    const user = await renderProfile();
    const save = screen.getByRole("button", { name: "Guardar cambios" });
    expect(save.getAttribute("aria-disabled")).toBe("true");
    expect(document.getElementById(save.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
      "No hay cambios para guardar.",
    );
    expect(screen.getByRole("button", { name: "Serverless" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.getByRole("radio", { name: "Uso AWS" }).getAttribute("aria-checked")).toBe(
      "true",
    );
    const group = screen.getByRole("radiogroup", { name: "¿Cuál es tu experiencia?" });
    expect(document.getElementById(group.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
      "Cambiar tu experiencia solo puede abrir niveles nuevos: los que ya desbloqueaste siguen abiertos.",
    );

    await user.click(screen.getByRole("button", { name: "Redes" }));
    await user.click(screen.getByRole("radio", { name: "Diseño arquitecturas" }));
    expect(save.getAttribute("aria-disabled")).toBe("false");
    await act(() => user.click(save));

    const stored = storedProgress();
    expect(stored?.interests).toEqual(["serverless", "networking"]);
    expect(stored?.experience).toBe("architect");
    expect(stored?.unlocked).toContainEqual({ area: "serverless", level: 300 });
    // The new levels, by area, inline next to the button: no toast.
    const areas = new Intl.ListFormat("es", { type: "conjunction" }).format(
      [...new Set(bundle.index.scenarios.flatMap((s) => s.areas))]
        .sort()
        .map((id) => bundle.index.areas.find((a) => a.id === id)?.name ?? id),
    );
    const status = screen.getByRole("status");
    await waitFor(() => expect(status.textContent).toBe(`Desbloqueaste el nivel 300 en ${areas}.`));
    expect(status.getAttribute("aria-live")).toBe("polite");
    expect(document.querySelector("[data-sonner-toast]")).toBeNull();
    expect(save.getAttribute("aria-disabled")).toBe("true");
    expect(save.getAttribute("aria-describedby")).toBe(status.id);

    // It does not go away by itself…
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(status.textContent).toBe(`Desbloqueaste el nivel 300 en ${areas}.`);
    // …only when the player edits again.
    await user.click(screen.getByRole("button", { name: "Datos y analítica" }));
    expect(status.textContent).toBe("");
  });

  it("never closes a level when the experience goes down", async () => {
    const before = newProgress("architect");
    storeProgress(before);
    const user = await renderProfile();
    await user.click(screen.getByRole("radio", { name: "Recién empiezo" }));
    await act(() => user.click(screen.getByRole("button", { name: "Guardar cambios" })));
    await waitFor(() => expect(storedProgress()?.experience).toBe("beginner"));
    expect(storedProgress()?.unlocked).toEqual(before.unlocked);
    // Nothing new opened: just "saved", with the same mechanism.
    expect(screen.getByRole("status").textContent).toBe("Cambios guardados");
    await user.click(screen.getByRole("radio", { name: "Experto" }));
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("does not save without an area", async () => {
    storeProgress(newProgress("aws-user", ["serverless"]));
    const user = await renderProfile();
    await user.click(screen.getByRole("button", { name: "Serverless" }));
    const save = screen.getByRole("button", { name: "Guardar cambios" });
    expect(save.getAttribute("aria-disabled")).toBe("true");
    expect(document.getElementById(save.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
      "Elegí al menos un área.",
    );
    await user.click(save);
    expect(storedProgress()?.interests).toEqual(["serverless"]);
  });

  it("resets the progress after confirming, and goes back to the onboarding", async () => {
    storeProgress(withPdfCompleted(newProgress("aws-user")));
    const user = await renderProfile();
    await user.click(screen.getByRole("button", { name: "Reiniciar progreso" }));
    const dialog = await screen.findByRole("alertdialog", { name: "¿Reiniciar tu progreso?" });
    // Cancelling keeps everything.
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(storedProgress()).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "Reiniciar progreso" }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Sí, reiniciar" }),
    );
    expect(
      await screen.findByRole("radiogroup", { name: "¿Cuál es tu experiencia?" }),
    ).toBeTruthy();
    expect(localStorage.getItem(PROGRESS_STORAGE_KEY)).toBeNull();
  });

  describe("badges and mastery (RF-GAM-02, RF-GAM-04, RF-GAM-07)", () => {
    const showcase = () => screen.getByRole("region", { name: "Insignias" });
    const badge = (name: string) =>
      within(showcase())
        .getAllByRole("listitem")
        .find((item) => item.textContent?.includes(name));

    it("lists every badge of badges.yaml, earned or pending, and hides the secret ones", async () => {
      storeProgress({ ...newProgress("aws-user"), badges: ["primer-verde"] });
      await renderProfile();
      expect(within(showcase()).getByText("1 de 8 ganadas")).toBeTruthy();
      expect(within(showcase()).getAllByRole("listitem")).toHaveLength(8);
      // The state is said in words, not only with color.
      expect(badge("Primer verde")?.textContent).toContain("Ganada");
      expect(badge("Diez diagramas")?.textContent).toContain("Pendiente");
      expect(badge("Diez diagramas")?.textContent).toContain("Completaste 10 escenarios.");
      expect(within(showcase()).queryByText("Maestro de redes")).toBeNull();
      expect(badge("Insignia secreta")?.textContent).toContain("Se revela cuando la ganes.");
    });

    it("reveals a secret badge once earned", async () => {
      storeProgress({ ...newProgress("aws-user"), badges: ["maestro-redes"] });
      await renderProfile();
      expect(badge("Maestro de redes")?.textContent).toContain("Ganada");
      expect(within(showcase()).queryByText("Insignia secreta")).toBeNull();
    });

    it("shows the mastery of each area of interest, all green over the playable scenarios", async () => {
      storeProgress(
        withPdfCompleted(newProgress("aws-user", ["serverless", "networking", "databases"])),
      );
      await renderProfile();
      const region = screen.getByRole("region", { name: "Maestría por área" });
      const serverless = within(region).getByRole("progressbar", {
        name: "Maestría en Serverless",
      });
      expect(serverless.getAttribute("aria-valuemin")).toBe("0");
      expect(serverless.getAttribute("aria-valuemax")).toBe("1");
      expect(serverless.getAttribute("aria-valuenow")).toBe("1");
      expect(serverless.getAttribute("aria-valuetext")).toBe("1 de 1 escenarios en verde");
      const networking = within(region).getByRole("progressbar", { name: "Maestría en Redes" });
      expect(networking.getAttribute("aria-valuetext")).toBe("0 de 2 escenarios en verde");
      // An area with nothing to play has no bar.
      expect(
        within(region).queryByRole("progressbar", { name: "Maestría en Bases de datos" }),
      ).toBeNull();
      expect(within(region).getByText("Todavía no hay escenarios de esta área.")).toBeTruthy();
    });
  });

  describe("streak (RF-GAM-05)", () => {
    const daysAgo = (n: number) => {
      const now = new Date();
      return localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
    };
    const streakRegion = () => screen.getByRole("region", { name: "Racha" });
    const withStreak = (streak: PlayerProgress["streak"]) =>
      storeProgress({ ...newProgress("aws-user"), streak });

    it("shows the days in a row, the best streak, today and the wildcard of the week", async () => {
      withStreak({ current: 3, best: 5, lastDay: daysAgo(0), wildcardWeek: null });
      await renderProfile();
      const region = streakRegion();
      expect(within(region).getByText("3 días seguidos")).toBeTruthy();
      expect(within(region).getByText("Mejor racha: 5 días")).toBeTruthy();
      expect(within(region).getByText("Hoy ya jugaste.")).toBeTruthy();
      expect(within(region).getByText("Comodín de esta semana: disponible")).toBeTruthy();
    });

    it("asks to play today to keep a streak from yesterday", async () => {
      withStreak({ current: 1, best: 1, lastDay: daysAgo(1), wildcardWeek: null });
      await renderProfile();
      expect(within(streakRegion()).getByText("1 día seguido")).toBeTruthy();
      expect(
        within(streakRegion()).getByText("Completá un escenario hoy para mantenerla."),
      ).toBeTruthy();
    });

    it("says the wildcard of this week was used", async () => {
      const now = new Date();
      const monday = localDay(
        new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)),
      );
      withStreak({ current: 2, best: 2, lastDay: daysAgo(0), wildcardWeek: monday });
      await renderProfile();
      expect(within(streakRegion()).getByText("Comodín de esta semana: usado")).toBeTruthy();
    });

    it("a broken streak shows none active, keeps the best one and takes nothing else", async () => {
      withStreak({ current: 4, best: 4, lastDay: daysAgo(10), wildcardWeek: null });
      await renderProfile();
      const region = streakRegion();
      expect(within(region).getByText("Sin racha activa")).toBeTruthy();
      expect(within(region).getByText("Mejor racha: 4 días")).toBeTruthy();
      expect(
        within(region).getByText("Completá un escenario hoy para empezar una nueva."),
      ).toBeTruthy();
    });
  });

  it("links to the service album with the number of cards (RF-GAM-06)", async () => {
    storeProgress({ ...newProgress("aws-user"), album: ["s3", "lambda"] });
    await renderProfile();
    const region = screen.getByRole("region", { name: "Álbum de servicios" });
    expect(
      within(region).getByText("Tenés 2 fichas: cada servicio que colocás en verde suma la suya."),
    ).toBeTruthy();
    expect(within(region).getByRole("link", { name: "Ver el álbum" }).getAttribute("href")).toBe(
      "/album",
    );
  });

  describe("«Descargar mis datos» (RF-AUTH-07)", () => {
    /** Captures the file the button saves instead of downloading it. */
    const captureDownload = () => {
      const files: Blob[] = [];
      const names: string[] = [];
      vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
        files.push(blob as Blob);
        return "blob:export";
      });
      vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
      vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        names.push(this.download);
      });
      return {
        names,
        json: async () => JSON.parse(await (files[0] as Blob).text()) as Record<string, unknown>,
      };
    };

    afterEach(() => {
      vi.restoreAllMocks();
      useAuthStore.setState(useAuthStore.getInitialState(), true);
    });

    it("a guest downloads the progress and the badges, with no account", async () => {
      const progress = withPdfCompleted(newProgress("aws-user"));
      storeProgress(progress);
      const download = captureDownload();
      const user = await renderProfile();
      await user.click(screen.getByRole("button", { name: "Descargar mis datos" }));
      expect(download.names).toEqual([
        expect.stringMatching(/^blueprint-mis-datos-\d{4}-\d{2}-\d{2}\.json$/),
      ]);
      expect(await download.json()).toMatchObject({
        format: "blueprint-the-game/data-export",
        account: null,
        progress: { progress: { xp: progress.xp, best: progress.best } },
        badges: progress.badges,
      });
    });

    it("a signed-in player also gets the email and the visible name", async () => {
      storeProgress(newProgress("aws-user"));
      useAuthStore.setState({
        status: "signed-in",
        account: { email: "grace@example.com", displayName: "Grace" },
      });
      const download = captureDownload();
      const user = await renderProfile();
      await user.click(screen.getByRole("button", { name: "Descargar mis datos" }));
      expect((await download.json()).account).toEqual({
        email: "grace@example.com",
        displayName: "Grace",
      });
    });
  });

  it("cannot save nor reset while the stored progress is incompatible", async () => {
    localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({ schemaVersion: 999, progress: {} }),
    );
    const user = await renderProfile();
    const notice =
      "Tu progreso fue guardado con una versión más nueva del juego. Recargá la página para verlo; mientras tanto no se puede editar ni reiniciar.";
    expect(screen.getByText(notice)).toBeTruthy();
    // Nothing valid to export until the page is reloaded.
    expect(screen.queryByRole("button", { name: "Descargar mis datos" })).toBeNull();
    for (const name of ["Guardar cambios", "Reiniciar progreso"]) {
      const button = screen.getByRole("button", { name });
      expect(button.getAttribute("aria-disabled")).toBe("true");
      expect(
        document.getElementById(button.getAttribute("aria-describedby") ?? "")?.textContent,
      ).toBe(notice);
    }
    await user.click(screen.getByRole("button", { name: "Reiniciar progreso" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(JSON.parse(localStorage.getItem(PROGRESS_STORAGE_KEY) ?? "{}")).toMatchObject({
      schemaVersion: 999,
    });
  });

  it("has no axe violations, with the reset dialog closed and open", async () => {
    storeProgress(withPdfCompleted({ ...newProgress("aws-user"), xp: 1840 }));
    const user = await renderProfile();
    const options: RunOptions = {
      resultTypes: ["violations"],
      // jsdom does not compute styles: contrast is checked on the tokens (docs/design).
      rules: { "color-contrast": { enabled: false } },
    };
    expect((await axe.run(document.body, options)).violations).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Reiniciar progreso" }));
    await screen.findByRole("alertdialog");
    expect((await axe.run(document.body, options)).violations).toEqual([]);
  });
});
