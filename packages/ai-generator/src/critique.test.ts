// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { describe, expect, it } from "vitest";
import { critiqueScenario } from "./critique.js";
import { fakeProvider, ok, usage } from "./testing/fake-provider.js";
import { exampleScenario, loadContent } from "./testing/content.js";

const content = loadContent();
const scenario = exampleScenario();

describe("critiqueScenario", () => {
  it("returns the observations and sends the scenario as tagged data", async () => {
    const observation = { target: "compute", kind: "calibration", severity: "high", text: "…" };
    const provider = fakeProvider([ok({ observations: [observation] })]);
    const result = await critiqueScenario(scenario, { provider, content });
    expect(result).toEqual({ ok: true, observations: [observation], usage: usage() });
    expect(provider.requests[0]?.prompt.startsWith("<escenario>")).toBe(true);
    expect(provider.requests[0]?.system).toContain("No lo\nreescribís");
    expect(JSON.stringify(provider.requests[0]?.schema)).toContain('"calibration"');
  });

  it("rejects an answer with another shape", async () => {
    const provider = fakeProvider([ok({ observations: [{ target: "x", kind: "otra" }] })]);
    const result = await critiqueScenario(scenario, { provider, content });
    expect(result).toMatchObject({ ok: false, reason: "invalid_json" });
  });

  it("passes on a failed call", async () => {
    const provider = fakeProvider([{ ok: false, reason: "refusal", detail: "no", usage: usage() }]);
    expect(await critiqueScenario(scenario, { provider, content })).toMatchObject({
      ok: false,
      reason: "refusal",
    });
  });
});
