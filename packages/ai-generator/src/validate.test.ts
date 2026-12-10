// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { hasErrors } from "@blueprint/content-lint";
import { describe, expect, it } from "vitest";
import { loadContent, exampleScenarioJson } from "./testing/content.js";
import { applyDraftFields, validateDraft } from "./validate.js";

const content = loadContent();

describe("validateDraft", () => {
  it("accepts a scenario of content/ without errors", () => {
    const result = validateDraft(exampleScenarioJson(), content);
    expect(result.scenario?.id).toBe("serverless-pdf-processing");
    expect(hasErrors(result.issues)).toBe(false);
  });

  it("turns schema errors into SCHEMA issues", () => {
    const { level: _level, ...withoutLevel } = exampleScenarioJson();
    const result = validateDraft(withoutLevel, content);
    expect(result.scenario).toBeNull();
    expect(result.issues[0]).toMatchObject({ code: "SCHEMA", severity: "error", path: ["level"] });
  });

  it("reports lint errors of a parsed scenario", () => {
    const document = exampleScenarioJson();
    document.title = "Procesar PDFs con AWS Lambda";
    const result = validateDraft(document, content);
    expect(result.issues.some((issue) => issue.code === "L005" && issue.severity === "error")).toBe(
      true,
    );
  });
});

describe("applyDraftFields", () => {
  it("makes the document a Spanish draft of version 1 by the local author", () => {
    const document = applyDraftFields(
      { ...exampleScenarioJson(), status: "published", version: 4, authors: [{ github: "otra" }] },
      "rodrigo",
    );
    expect(document).toMatchObject({
      schemaVersion: 1,
      version: 1,
      status: "draft",
      lang: "es",
      authors: [{ github: "rodrigo" }],
      contributors: [],
    });
  });

  it("leaves anything that is not an object for the schema to report", () => {
    expect(applyDraftFields("texto", "rodrigo")).toBe("texto");
    expect(applyDraftFields(null, "rodrigo")).toBeNull();
    expect(applyDraftFields([1], "rodrigo")).toEqual([1]);
  });
});
