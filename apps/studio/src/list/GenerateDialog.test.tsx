// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// "Generar con IA" (RF-STU-10, RF-STU-12, RF-STU-16, RF-STU-17): the status of the AI, the request
// the form sends, the result (saved, with errors, failed), the second opinion and the cost line.
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AiStatus, CritiqueResponse, GenerateResponse } from "../../shared/api";
import { shared } from "../testing/content-fixture";
import { GenerateDialog } from "./GenerateDialog";

const AVAILABLE: AiStatus = {
  available: true,
  provider: "anthropic",
  model: "claude-opus-5-5",
  problem: null,
};
const USAGE = {
  inputTokens: 12000,
  outputTokens: 3400,
  cacheReadInputTokens: 0,
  cacheCreationInputTokens: 0,
};
const KNOWN_COST = {
  known: true as const,
  usd: 0.116,
  priceDate: "2026-11-03",
  source: "https://platform.claude.com/docs/en/about-claude/pricing",
};

const generated = (changes: Partial<GenerateResponse> = {}): GenerateResponse => ({
  status: "valid",
  created: { id: "pdf-de-clientes", author: "octo-cat", generated: ["diagram.mmd", "README.md"] },
  issues: [],
  repairs: 0,
  failure: null,
  ai: { calls: 1, usage: USAGE, cost: KNOWN_COST },
  ...changes,
});

type Route = (init: RequestInit | undefined) => { status: number; body: unknown };

/** fetch answered by path; records the bodies it was sent. */
const serve = (routes: Record<string, Route>) => {
  const sent: Record<string, unknown[]> = {};
  vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const route = routes[url];
    if (route === undefined) return Promise.reject(new Error(`unexpected ${url}`));
    if (typeof init?.body === "string") (sent[url] ??= []).push(JSON.parse(init.body));
    const { status, body } = route(init);
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  });
  return sent;
};

const sharedRoute = () => ({ status: 200, body: shared });
/** The name of the serverless area in content/areas.yaml. */
const SERVERLESS = shared.areas.find((area) => area.id === "serverless")?.name ?? "";

function Opened() {
  const location = useLocation();
  return <p data-testid="opened">{`${location.pathname} ${JSON.stringify(location.state)}`}</p>;
}

const renderDialog = async () => {
  const router = createMemoryRouter(
    [
      { path: "/", element: <GenerateDialog /> },
      { path: "/escenarios/:id", element: <Opened /> },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Generar con IA" }));
  return user;
};

const USE_CASE = "Procesar PDFs subidos por clientes, con picos a fin de mes y un equipo chico.";

const fillAndGenerate = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(await screen.findByLabelText("Caso de uso"), USE_CASE);
  await user.click(screen.getByRole("checkbox", { name: SERVERLESS }));
  await user.click(screen.getByRole("button", { name: "Generar borrador" }));
};

// jsdom lacks what Radix measures and scrolls with.
class NoResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= NoResizeObserver;
const SELECT_STUBS = {
  hasPointerCapture: () => false,
  releasePointerCapture: () => undefined,
  scrollIntoView: () => undefined,
};
for (const [name, value] of Object.entries(SELECT_STUBS)) {
  if (!(name in Element.prototype)) {
    Object.defineProperty(Element.prototype, name, { value, configurable: true });
  }
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("GenerateDialog", () => {
  it("says why the AI is not available and offers no form", async () => {
    serve({
      "/api/ai": () => ({
        status: 200,
        body: {
          available: false,
          provider: null,
          model: null,
          problem: "Configuración de IA inválida: AI_EFFORT",
        },
      }),
      "/api/shared": sharedRoute,
    });
    await renderDialog();
    expect(await screen.findByText(/Configuración de IA inválida: AI_EFFORT/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Generar borrador" })).toBeNull();
  });

  it("names the provider and the model it uses", async () => {
    serve({ "/api/ai": () => ({ status: 200, body: AVAILABLE }), "/api/shared": sharedRoute });
    await renderDialog();
    expect(await screen.findByText(/Anthropic API · claude-opus-5-5/)).toBeTruthy();
  });

  it("asks for the use case and an area before sending anything", async () => {
    const sent = serve({
      "/api/ai": () => ({ status: 200, body: AVAILABLE }),
      "/api/shared": sharedRoute,
      "/api/ai/generate": () => ({ status: 200, body: generated() }),
    });
    const user = await renderDialog();
    await user.click(await screen.findByRole("button", { name: "Generar borrador" }));
    expect(screen.getByLabelText("Caso de uso").getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(screen.getByLabelText("Caso de uso"));
    expect(screen.getByText(/Elegí al menos un área/)).toBeTruthy();
    expect(sent["/api/ai/generate"]).toBeUndefined();
  });

  it("sends the use case, the level, the areas and the objectives, one per line", async () => {
    const sent = serve({
      "/api/ai": () => ({ status: 200, body: AVAILABLE }),
      "/api/shared": sharedRoute,
      "/api/ai/generate": () => ({ status: 200, body: generated() }),
    });
    const user = await renderDialog();
    await user.type(
      await screen.findByLabelText("Objetivos (opcional)"),
      "Costo bajo en meses tranquilos{enter}{enter}Sin servidores que administrar",
    );
    await fillAndGenerate(user);
    await screen.findByText(/Se guardó el borrador/);
    expect(sent["/api/ai/generate"]).toEqual([
      {
        useCase: USE_CASE,
        level: 200,
        areas: ["serverless"],
        objectives: ["Costo bajo en meses tranquilos", "Sin servidores que administrar"],
      },
    ]);
  });

  it("shows the saved draft with the tokens and the estimated cost, and opens it", async () => {
    serve({
      "/api/ai": () => ({ status: 200, body: AVAILABLE }),
      "/api/shared": sharedRoute,
      "/api/ai/generate": () => ({ status: 200, body: generated() }),
    });
    const user = await renderDialog();
    await fillAndGenerate(user);
    const result = await screen.findByRole("region", { name: "Resultado" });
    expect(within(result).getByText(/Se guardó el borrador pdf-de-clientes/)).toBeTruthy();
    expect(
      within(result).getByText(/1 llamada · 12\.000 tokens de entrada · 3\.400 de salida/),
    ).toBeTruthy();
    expect(within(result).getByText(/US\$ 0,12/)).toBeTruthy();
    await user.click(within(result).getByRole("button", { name: "Abrir en el editor" }));
    expect(screen.getByTestId("opened").textContent).toBe(
      `/escenarios/pdf-de-clientes ${JSON.stringify({ created: generated().created })}`,
    );
  });

  it("lists the errors left after the repairs of a draft with errors", async () => {
    serve({
      "/api/ai": () => ({ status: 200, body: AVAILABLE }),
      "/api/shared": sharedRoute,
      "/api/ai/generate": () => ({
        status: 200,
        body: generated({
          status: "invalid",
          repairs: 3,
          created: { id: "pdf-de-clientes", author: "octo-cat", generated: [] },
          issues: [
            {
              code: "L005",
              severity: "error",
              message: "Nombra un servicio oculto",
              path: "hints.0",
            },
            { code: "L010", severity: "warning", message: "Una advertencia", path: "" },
          ],
          ai: { calls: 4, usage: USAGE, cost: { known: false } },
        }),
      }),
    });
    const user = await renderDialog();
    await fillAndGenerate(user);
    const result = await screen.findByRole("region", { name: "Resultado" });
    expect(within(result).getByText(/quedó con 1 error después de 3 reparaciones/)).toBeTruthy();
    expect(within(result).getByText(/L005 · hints\.0: Nombra un servicio oculto/)).toBeTruthy();
    expect(within(result).queryByText(/Una advertencia/)).toBeNull();
    expect(within(result).getByText(/sin precio conocido para este modelo/)).toBeTruthy();
    // A second opinion needs a scenario that passes the schema.
    expect(within(result).queryByRole("button", { name: "Pedir segunda opinión" })).toBeNull();
  });

  it("says why nothing was saved when the model gave no scenario", async () => {
    serve({
      "/api/ai": () => ({ status: 200, body: AVAILABLE }),
      "/api/shared": sharedRoute,
      "/api/ai/generate": () => ({
        status: 200,
        body: generated({
          status: "failed",
          created: null,
          failure: { reason: "refusal", message: "El modelo rechazó el pedido" },
        }),
      }),
    });
    const user = await renderDialog();
    await fillAndGenerate(user);
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      expect.stringContaining("No se guardó nada: el modelo rechazó el pedido."),
    );
    expect(screen.queryByRole("button", { name: "Abrir en el editor" })).toBeNull();
  });

  it("shows the error of the server, and the form stays to retry", async () => {
    serve({
      "/api/ai": () => ({ status: 200, body: AVAILABLE }),
      "/api/shared": sharedRoute,
      "/api/ai/generate": () => ({
        status: 502,
        body: {
          error: { code: "ai-error", message: "No se pudo conectar con el proveedor de IA." },
        },
      }),
    });
    const user = await renderDialog();
    await fillAndGenerate(user);
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      expect.stringContaining("No se pudo conectar con el proveedor de IA."),
    );
    expect(screen.getByRole("button", { name: "Generar borrador" })).toHaveProperty(
      "disabled",
      false,
    );
  });

  it("asks for a second opinion on the saved draft and lists it by severity", async () => {
    const critique: CritiqueResponse = {
      observations: [
        { target: "general", kind: "clarity", severity: "low", text: "El contexto es largo." },
        {
          target: "storage",
          kind: "calibration",
          severity: "high",
          text: "El grado no sigue al objetivo.",
        },
      ],
      failure: null,
      ai: { calls: 1, usage: USAGE, cost: KNOWN_COST },
    };
    const sent = serve({
      "/api/ai": () => ({ status: 200, body: AVAILABLE }),
      "/api/shared": sharedRoute,
      "/api/ai/generate": () => ({ status: 200, body: generated() }),
      "/api/ai/critique": () => ({ status: 200, body: critique }),
    });
    const user = await renderDialog();
    await fillAndGenerate(user);
    await user.click(await screen.findByRole("button", { name: "Pedir segunda opinión" }));
    const list = await screen.findByRole("list", { name: "Segunda opinión" });
    const items = within(list)
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(items).toEqual([
      expect.stringContaining(
        "Alta · Calibración de grados · storage: El grado no sigue al objetivo.",
      ),
      expect.stringContaining("Baja · Claridad · general: El contexto es largo."),
    ]);
    expect(sent["/api/ai/critique"]).toEqual([{ id: "pdf-de-clientes" }]);
    await waitFor(() => {
      expect(screen.getAllByText(/US\$ 0,12/)).toHaveLength(2);
    });
  });
});
