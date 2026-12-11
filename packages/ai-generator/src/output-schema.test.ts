// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { describe, expect, it } from "vitest";
import { scenarioOutputSchema, toStructuredOutputSchema } from "./output-schema.js";

type Json = Record<string, unknown>;

const walk = (
  value: unknown,
  visit: (node: Json, parentKey: string | undefined) => void,
  parentKey?: string,
): void => {
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit);
    return;
  }
  if (typeof value !== "object" || value === null) return;
  const node = value as Json;
  visit(node, parentKey);
  for (const [key, child] of Object.entries(node)) walk(child, visit, key);
};

describe("toStructuredOutputSchema", () => {
  it("drops unsupported keywords, turns oneOf into anyOf and closes every object", () => {
    const schema = toStructuredOutputSchema({
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "object",
      properties: {
        id: { type: "string", pattern: "^[a-z]+$", minLength: 3, maxLength: 64 },
        n: { type: "integer", exclusiveMinimum: 0, maximum: 9, default: 1 },
        url: { type: "string", format: "uri" },
        odd: { type: "string", format: "regex" },
        list: {
          type: "array",
          minItems: 1,
          items: { type: "object", properties: { a: { type: "string" } } },
        },
        either: { oneOf: [{ type: "string" }, { type: "number" }] },
      },
      required: ["id"],
      additionalProperties: {},
    });
    expect(schema).toEqual({
      type: "object",
      properties: {
        id: { type: "string" },
        n: { type: "integer" },
        url: { type: "string", format: "uri" },
        odd: { type: "string" },
        list: {
          type: "array",
          items: {
            type: "object",
            properties: { a: { type: "string" } },
            additionalProperties: false,
          },
        },
        either: { anyOf: [{ type: "string" }, { type: "number" }] },
      },
      required: ["id"],
      additionalProperties: false,
    });
  });

  it("keeps a property whose name is a dropped keyword", () => {
    const schema = toStructuredOutputSchema({
      type: "object",
      properties: { pattern: { type: "string" }, default: { type: "string" } },
    });
    expect(Object.keys(schema.properties as Json)).toEqual(["pattern", "default"]);
  });
});

describe("scenarioOutputSchema", () => {
  const ids = ["amazon-s3", "aws-lambda"];
  const schema = scenarioOutputSchema(ids);

  it("only uses keywords the API accepts", () => {
    const forbidden = [
      "oneOf",
      "pattern",
      "minLength",
      "maxLength",
      "minimum",
      "maximum",
      "exclusiveMinimum",
      "minItems",
      "maxItems",
      "default",
      "$schema",
    ];
    walk(schema, (node, parentKey) => {
      if (parentKey === "properties") return;
      for (const keyword of forbidden) expect(node).not.toHaveProperty(keyword);
      if (node.type === "object") expect(node.additionalProperties).toBe(false);
    });
  });

  it("limits every service field to the given catalog ids", () => {
    const services: Json[] = [];
    walk(schema, (node, parentKey) => {
      if (parentKey === "properties" && "service" in node) services.push(node.service as Json);
    });
    expect(services.length).toBeGreaterThanOrEqual(3);
    for (const service of services) expect(service.enum).toEqual(ids);
  });

  it("keeps the required top-level fields of a scenario", () => {
    expect(schema.required).toEqual(
      expect.arrayContaining(["id", "level", "objectives", "diagram"]),
    );
  });

  it("refuses an empty catalog", () => {
    expect(() => scenarioOutputSchema([])).toThrow(/catálogo/);
  });
});
