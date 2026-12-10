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

const valid = () => exampleScenarioJson();
const leaking = () => ({ ...exampleScenarioJson(), title: "Procesar PDFs con AWS Lambda" });
const withoutLevel = () => {
  const { level: _level, ...rest } = exampleScenarioJson();
  return rest;
};

describe("generateScenario", () => {
  it("returns a valid draft by the local author when the first answer passes", async () => {
    const provider = fakeProvider([ok(valid())]);
    const result = await generateScenario(input, { provider, content });
    expect(result.status).toBe("valid");
    expect(result.repairs).toBe(0);
    expect(result.calls).toBe(1);
    expect(result.scenario?.status).toBe("draft");
    expect(result.scenario?.authors).toEqual([{ github: "rodrigo" }]);
  });

  it("sends the use case as tagged data, with the catalog in the system prompt and the service enum in the schema", async () => {
    const provider = fakeProvider([ok(valid())]);
    await generateScenario(input, { provider, content });
    const [request] = provider.requests;
    expect(request?.prompt).toContain(`<caso_de_uso>\n${input.useCase}\n</caso_de_uso>`);
    expect(request?.prompt).toContain("nivel 200");
    expect(request?.system).toContain("- lambda — ");
    expect(request?.system).toContain("L005");
    expect(JSON.stringify(request?.schema)).toContain('"enum":["');
  });

  it("repairs with the errors of the previous answer until it passes", async () => {
    const provider = fakeProvider([ok(withoutLevel()), ok(leaking()), ok(valid())]);
    const events: GenerationEvent[] = [];
    const result = await generateScenario(input, {
      provider,
      content,
      onEvent: (event) => events.push(event),
    });
    expect(result.status).toBe("valid");
    expect(result.repairs).toBe(2);
    expect(provider.requests[1]?.prompt).toContain("[SCHEMA] level");
    expect(provider.requests[2]?.prompt).toContain("[L005]");
    expect(events.map((event) => event.step)).toEqual(["generate", "repair", "repair"]);
    expect(result.usage).toEqual({ ...usage(300, 150) });
  });

  it("stops after maxRepair attempts and returns the remaining errors", async () => {
    const provider = fakeProvider([ok(leaking()), ok(leaking())]);
    const result = await generateScenario(input, { provider, content, maxRepair: 1 });
    expect(result.status).toBe("invalid");
    expect(result.repairs).toBe(1);
    expect(result.issues.some((issue) => issue.code === "L005")).toBe(true);
    expect(result.scenario?.title).toBe("Procesar PDFs con AWS Lambda");
  });

  it("does not repair a refusal of the first call", async () => {
    const provider = fakeProvider([{ ok: false, reason: "refusal", detail: "no", usage: usage() }]);
    const result = await generateScenario(input, { provider, content });
    expect(result).toMatchObject({ status: "failed", calls: 1, failure: { reason: "refusal" } });
  });

  it("keeps the last document when a repair call is cut off", async () => {
    const provider = fakeProvider([
      ok(leaking()),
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
      provider: fakeProvider([ok(valid())]),
      content,
      layout,
    });
    expect(done.scenario?.estimatedMinutes).toBe(99);
    const notDone = await generateScenario(input, {
      provider: fakeProvider([ok(leaking())]),
      content,
      layout,
      maxRepair: 0,
    });
    expect(notDone.scenario?.estimatedMinutes).not.toBe(99);
  });

  it("adds the author's objectives to the prompt", async () => {
    const provider = fakeProvider([ok(valid())]);
    await generateScenario(
      { ...input, objectives: ["Costo bajo en meses sin picos"] },
      { provider, content },
    );
    expect(provider.requests[0]?.prompt).toContain("- Costo bajo en meses sin picos");
  });
});
