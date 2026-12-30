// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import type { Edition } from "@blueprint/scenario-schema";
import { describe, expect, it } from "vitest";
import { lintEditions } from "./editions.js";
import { baseScenario, catalog } from "./testing/fixtures.js";

const services = new Map(catalog.map((entry) => [entry.id, entry]));
const scenario = baseScenario();

const edition = (overrides: Partial<Edition> = {}): Edition => ({
  id: "demo",
  title: "Edición de prueba",
  summary: "Un resumen.",
  intro: "Una presentación.",
  updatedAt: "2026-12-30",
  sources: [{ title: "Una fuente", url: "https://aws.amazon.com/" }],
  route: [scenario.id],
  ...overrides,
});

const lint = (overrides: Partial<Edition> = {}) =>
  lintEditions([edition(overrides)], [scenario], services);

describe("C016 edition routes", () => {
  it("passes when every scenario exists", () => {
    expect(lint()).toEqual([]);
  });

  it("flags a missing scenario", () => {
    expect(lint({ route: [scenario.id, "missing"] })).toEqual([
      {
        code: "C016",
        severity: "error",
        message:
          'La edición "demo" incluye el escenario "missing", que no existe en content/scenarios.',
        path: ["editions", 0, "route", 1],
      },
    ]);
  });
});

describe("C017 edition leaks", () => {
  it("flags an intro naming an optimal service", () => {
    expect(lint({ intro: "Todo con lambda." })).toEqual([
      {
        code: "C017",
        severity: "error",
        message: `El texto nombra "lambda", respuesta del escenario "${scenario.id}". Reformulalo sin nombrar el servicio.`,
        path: ["editions", 0, "intro"],
      },
    ]);
  });

  it("flags every other visible text", () => {
    const url = "https://aws.amazon.com/";
    const leaks = lint({
      title: "Lambda",
      summary: "Lambda",
      sources: [{ title: "Lambda", url }],
      watch: [{ title: "Lambda", note: "Lambda", url }],
    });
    expect(leaks.map((issue) => issue.path.slice(2).join("."))).toEqual([
      "title",
      "summary",
      "sources.0.title",
      "watch.0.title",
      "watch.0.note",
    ]);
  });

  it("ignores distractors and answers of scenarios outside the route", () => {
    expect(lint({ intro: "Con EC2 y DynamoDB." })).toEqual([]);
    const outside = lintEditions(
      [edition({ route: ["other"], intro: "Todo con lambda." })],
      [scenario, { ...baseScenario(), id: "other", diagram: { ...scenario.diagram, nodes: [] } }],
      services,
    );
    expect(outside).toEqual([]);
  });

  it("ignores an answer that the scenario also shows as a fixed node", () => {
    const shown = baseScenario();
    shown.diagram.nodes.push({
      id: "shown",
      type: "fixed",
      service: "lambda",
      position: { x: 0, y: 0 },
    });
    expect(lintEditions([edition({ intro: "Todo con lambda." })], [shown], services)).toEqual([]);
  });
});
