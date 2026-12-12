// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { describe, expect, it } from "vitest";
import {
  diagramOutputSchema,
  dropEmptyOptionals,
  mergeParts,
  textOutputSchema,
  toStructuredOutputSchema,
} from "./output-schema.js";
import { exampleScenarioJson } from "./testing/content.js";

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

describe("textOutputSchema and diagramOutputSchema", () => {
  const ids = ["amazon-s3", "aws-lambda"];
  const text = textOutputSchema();
  const diagram = diagramOutputSchema(ids);
  const nodes = (diagram as { properties: { diagram: Json } }).properties.diagram;
  const nodeItems = ((nodes.properties as Json).nodes as Json).items as Json;

  it("only use keywords the API accepts", () => {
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
    for (const schema of [text, diagram]) {
      walk(schema, (node, parentKey) => {
        if (parentKey === "properties") return;
        for (const keyword of forbidden) expect(node).not.toHaveProperty(keyword);
        if (node.type === "object") expect(node.additionalProperties).toBe(false);
      });
    }
  });

  it("split the scenario: the text without the diagram, the diagram alone", () => {
    expect(text.required).toEqual(expect.arrayContaining(["id", "level", "objectives", "title"]));
    expect(Object.keys(text.properties as Json)).not.toContain("diagram");
    expect(diagram.required).toEqual(["diagram"]);
    expect(Object.keys(diagram.properties as Json)).toEqual(["diagram"]);
  });

  // The API compiles each schema into a grammar and refuses one that is too large ("The compiled
  // grammar is too large"): the whole scenario in one schema does not fit, and unions and
  // optional properties are the most expensive parts.
  it("describe a node as one object with every field, not a union of node types", () => {
    expect(nodeItems.anyOf).toBeUndefined();
    expect(nodeItems.type).toBe("object");
    expect((nodeItems.properties as Json).type).toMatchObject({
      enum: ["actor", "external", "fixed", "slot"],
    });
    expect(nodeItems.required).toEqual(Object.keys(nodeItems.properties as Json));
  });

  it("limit every answer to the catalog ids, and a node's own service to those ids or none", () => {
    const services: Json[] = [];
    walk(nodeItems, (node, parentKey) => {
      if (parentKey === "properties" && "service" in node) services.push(node.service as Json);
    });
    expect(services.length).toBeGreaterThanOrEqual(3);
    const [own, ...answers] = services;
    expect(own?.enum).toEqual([...ids, ""]);
    for (const service of answers) expect(service.enum).toEqual(ids);
  });

  it("require every text and list property", () => {
    for (const schema of [text, diagram]) {
      walk(schema, (node, parentKey) => {
        if (parentKey === "properties" || node.properties === undefined) return;
        const required = new Set(node.required as string[]);
        for (const [name, property] of Object.entries(node.properties as Record<string, Json>)) {
          if (required.has(name)) continue;
          expect([name, property.type]).not.toEqual([name, "string"]);
          expect([name, property.type]).not.toEqual([name, "array"]);
        }
      });
    }
  });

  it("do not offer null as an alternative to a text", () => {
    for (const schema of [text, diagram]) {
      walk(schema, (node) => {
        const variants = node.anyOf as Json[] | undefined;
        if (variants === undefined) return;
        expect(variants.some((variant) => variant.type === "null")).toBe(false);
      });
    }
  });

  it("refuse an empty catalog", () => {
    expect(() => diagramOutputSchema([])).toThrow(/catálogo/);
  });
});

describe("mergeParts", () => {
  it("joins both answers into a scenario and keeps only the fields of each node type", () => {
    const scenario = exampleScenarioJson();
    const { diagram, ...textPart } = scenario;
    const flat = {
      ...(diagram as Json),
      nodes: (diagram as { nodes: Json[] }).nodes.map((node) => ({
        group: "",
        label: "",
        icon: "",
        service: "",
        role: "",
        answers: [],
        incorrect: [],
        hints: [],
        ...node,
      })),
    };
    const merged = mergeParts(textPart, { diagram: flat }) as Json;
    expect(merged).toEqual(dropEmptyOptionals(scenario));
  });

  it("leaves a part that is not an object for the schema to report", () => {
    expect(mergeParts("texto", { diagram: {} })).toEqual("texto");
    expect(mergeParts({ id: "x" }, "diagrama")).toEqual({ id: "x" });
  });
});

describe("dropEmptyOptionals", () => {
  it("removes empty texts and lists where the scenario lets them out", () => {
    const scenario = exampleScenarioJson();
    const diagram = scenario.diagram as { nodes: Json[]; edges: Json[]; groups?: Json[] };
    const document = {
      ...scenario,
      references: [],
      diagram: {
        ...diagram,
        groups: [],
        nodes: diagram.nodes.map((node) => ({ ...node, group: "" })),
        edges: diagram.edges.map((edge) => ({ ...edge, description: "" })),
      },
    };
    const cleaned = dropEmptyOptionals(document) as typeof document;
    expect(cleaned).not.toHaveProperty("references");
    expect(cleaned.diagram).not.toHaveProperty("groups");
    for (const node of cleaned.diagram.nodes) expect(node).not.toHaveProperty("group");
    for (const edge of cleaned.diagram.edges) expect(edge).not.toHaveProperty("description");
  });

  it("keeps an empty required field, for the schema to report it", () => {
    const cleaned = dropEmptyOptionals({ ...exampleScenarioJson(), objectives: [], title: "" });
    expect(cleaned).toMatchObject({ objectives: [], title: "" });
  });

  it("leaves anything that is not an object as is", () => {
    expect(dropEmptyOptionals("texto")).toBe("texto");
    expect(dropEmptyOptionals(null)).toBeNull();
  });
});
