// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import type { Scenario } from "@blueprint/scenario-schema";
import { describe, expect, it } from "vitest";
import { generateScenario, type GenerationEvent } from "./generate.js";
import { fakeProvider, ok, usage } from "./testing/fake-provider.js";
import { exampleScenario, exampleScenarioJson, loadContent } from "./testing/content.js";

const content = loadContent();
const input = {
  useCase: "Procesar PDFs subidos por clientes, picos a fin de mes, equipo chico",
  level: 200,
  areas: ["serverless"],
  author: "rodrigo",
  example: exampleScenario("static-website-https"),
};

type Json = Record<string, unknown>;
const valid = () => exampleScenarioJson();
const leaking = () => ({ ...exampleScenarioJson(), title: "Procesar PDFs con AWS Lambda" });
const withoutLevel = () => {
  const { level: _level, ...rest } = exampleScenarioJson();
  return rest;
};

/** What each of the two calls returns for a whole scenario: the text, then the diagram. */
const textOf = (document: Json): Json => {
  const { diagram: _diagram, ...text } = document;
  return text;
};
const diagramOf = (document: Json): Json => ({ diagram: document.diagram });
const answers = (document: Json) => [ok(textOf(document)), ok(diagramOf(document))];

/** As the model writes it: every node with every field, empty when its type does not use it. */
const flatDiagram = (document: Json): Json => {
  const diagram = document.diagram as { nodes: Json[] };
  const empty = {
    group: "",
    label: "",
    icon: "",
    service: "",
    role: "",
    answers: [],
    incorrect: [],
    hints: [],
  };
  return { diagram: { ...diagram, nodes: diagram.nodes.map((node) => ({ ...empty, ...node })) } };
};

/** A diagram whose first slot has no answers: a schema error under `diagram`. */
const brokenDiagram = (): Json => {
  const document = valid();
  const diagram = document.diagram as { nodes: Json[] };
  const index = diagram.nodes.findIndex((node) => node.type === "slot");
  const nodes = diagram.nodes.map((node, i) => (i === index ? { ...node, answers: [] } : node));
  return { diagram: { ...diagram, nodes } };
};

const schemaKeys = (schema: unknown): string[] =>
  Object.keys((schema as { properties: Json }).properties);

describe("generateScenario", () => {
  it("writes the text first and then the diagram, and returns a valid draft by the local author", async () => {
    const provider = fakeProvider(answers(valid()));
    const result = await generateScenario(input, { provider, content });
    expect(result).toMatchObject({ status: "valid", repairs: 0, calls: 2 });
    expect(result.scenario?.status).toBe("draft");
    expect(result.scenario?.authors).toEqual([{ github: "rodrigo" }]);
    const [text, diagram] = provider.requests;
    expect(schemaKeys(text?.schema)).not.toContain("diagram");
    expect(schemaKeys(text?.schema)).toContain("objectives");
    expect(schemaKeys(diagram?.schema)).toEqual(["diagram"]);
  });

  it("shows the diagram call the text it has to draw", async () => {
    const provider = fakeProvider(answers(valid()));
    await generateScenario(input, { provider, content });
    const objectives = valid().objectives as { id: string }[];
    expect(provider.requests[1]?.prompt).toContain(objectives[0]?.id);
    expect(provider.requests[1]?.prompt).not.toContain("<caso_de_uso>");
  });

  it("sends the use case as tagged data, with the catalog in the system prompt and the service enum in the diagram schema", async () => {
    const provider = fakeProvider(answers(valid()));
    await generateScenario(input, { provider, content });
    const [text, diagram] = provider.requests;
    expect(text?.prompt).toContain(`<caso_de_uso>\n${input.useCase}\n</caso_de_uso>`);
    expect(text?.prompt).toContain("nivel 200");
    expect(text?.system).toContain("- lambda — ");
    expect(text?.system).toContain("L005");
    expect(diagram?.system).toBe(text?.system);
    expect(JSON.stringify(diagram?.schema)).toContain('"enum":["');
  });

  it("accepts nodes with every field, as the diagram schema asks, keeping only those of their type", async () => {
    const provider = fakeProvider([ok(textOf(valid())), ok(flatDiagram(valid()))]);
    const result = await generateScenario(input, { provider, content });
    expect(result.status).toBe("valid");
    expect(result.repairs).toBe(0);
  });

  it("accepts empty texts and lists for the optional fields, as the output schema asks", async () => {
    const provider = fakeProvider([
      ok({ ...textOf(valid()), references: [] }),
      ok(flatDiagram(valid())),
    ]);
    const result = await generateScenario(input, { provider, content });
    expect(result.status).toBe("valid");
  });

  it("repairs a text error with the text call only", async () => {
    const provider = fakeProvider([
      ok(textOf(withoutLevel())),
      ok(diagramOf(valid())),
      ok(textOf(valid())),
    ]);
    const events: GenerationEvent[] = [];
    const result = await generateScenario(input, {
      provider,
      content,
      onEvent: (event) => events.push(event),
    });
    expect(result).toMatchObject({ status: "valid", repairs: 1, calls: 3 });
    expect(schemaKeys(provider.requests[2]?.schema)).not.toContain("diagram");
    expect(provider.requests[2]?.prompt).toContain("[SCHEMA] level");
    expect(events.map((event) => event.step)).toEqual(["generate", "repair"]);
    expect(result.usage).toEqual(usage(300, 150));
  });

  it("repairs a diagram error with the diagram call only", async () => {
    const provider = fakeProvider([
      ok(textOf(valid())),
      ok(brokenDiagram()),
      ok(diagramOf(valid())),
    ]);
    const result = await generateScenario(input, { provider, content });
    expect(result).toMatchObject({ status: "valid", repairs: 1, calls: 3 });
    expect(schemaKeys(provider.requests[2]?.schema)).toEqual(["diagram"]);
    expect(provider.requests[2]?.prompt).toContain("diagram.nodes");
  });

  it("repairs both parts in the same round when both have errors", async () => {
    const provider = fakeProvider([
      ok(textOf(withoutLevel())),
      ok(brokenDiagram()),
      ok(textOf(valid())),
      ok(diagramOf(valid())),
    ]);
    const result = await generateScenario(input, { provider, content });
    expect(result).toMatchObject({ status: "valid", repairs: 1, calls: 4 });
  });

  it("stops after maxRepair rounds and returns the remaining errors", async () => {
    const provider = fakeProvider([
      ok(textOf(leaking())),
      ok(diagramOf(valid())),
      ok(textOf(leaking())),
    ]);
    const result = await generateScenario(input, { provider, content, maxRepair: 1 });
    expect(result.status).toBe("invalid");
    expect(result.repairs).toBe(1);
    expect(result.issues.some((issue) => issue.code === "L005")).toBe(true);
    expect(result.scenario?.title).toBe("Procesar PDFs con AWS Lambda");
  });

  it("does not go on after a refusal of the first call", async () => {
    const provider = fakeProvider([{ ok: false, reason: "refusal", detail: "no", usage: usage() }]);
    const result = await generateScenario(input, { provider, content });
    expect(result).toMatchObject({ status: "failed", calls: 1, failure: { reason: "refusal" } });
  });

  it("fails when the diagram call gives no JSON", async () => {
    const provider = fakeProvider([
      ok(textOf(valid())),
      { ok: false, reason: "max_tokens", detail: "cortada", usage: usage() },
    ]);
    const result = await generateScenario(input, { provider, content });
    expect(result).toMatchObject({ status: "failed", calls: 2, failure: { reason: "max_tokens" } });
  });

  it("keeps the last document when a repair call is cut off", async () => {
    const provider = fakeProvider([
      ok(textOf(leaking())),
      ok(diagramOf(valid())),
      { ok: false, reason: "max_tokens", detail: "cortada", usage: usage() },
    ]);
    const result = await generateScenario(input, { provider, content });
    expect(result).toMatchObject({
      status: "failed",
      repairs: 1,
      failure: { reason: "max_tokens" },
    });
    expect(result.scenario?.title).toBe("Procesar PDFs con AWS Lambda");
  });

  it("lays out only a valid draft", async () => {
    const layout = (scenario: Scenario): Scenario => ({ ...scenario, estimatedMinutes: 99 });
    const done = await generateScenario(input, {
      provider: fakeProvider(answers(valid())),
      content,
      layout,
    });
    expect(done.scenario?.estimatedMinutes).toBe(99);
    const notDone = await generateScenario(input, {
      provider: fakeProvider(answers(leaking())),
      content,
      layout,
      maxRepair: 0,
    });
    expect(notDone.scenario?.estimatedMinutes).not.toBe(99);
  });

  it("adds the author's objectives to the prompt", async () => {
    const provider = fakeProvider(answers(valid()));
    await generateScenario(
      { ...input, objectives: ["Costo bajo en meses sin picos"] },
      { provider, content },
    );
    expect(provider.requests[0]?.prompt).toContain("- Costo bajo en meses sin picos");
  });
});
