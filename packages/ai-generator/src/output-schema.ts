// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// JSON Schema for structured outputs (ADR-0031 §1). The API accepts a subset of JSON Schema: no
// numeric or length constraints, no `pattern`, `additionalProperties: false` on every object,
// `anyOf` instead of `oneOf`. What the transformation drops, Zod and the lint still check after
// the call: this schema guarantees the shape, not the validity.
import { scenarioJsonSchema } from "@blueprint/scenario-schema";

type Json = Record<string, unknown>;

const DROPPED_KEYWORDS = new Set([
  "$schema",
  "title",
  "default",
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "minItems",
  "maxItems",
  "uniqueItems",
  "pattern",
]);

const SUPPORTED_FORMATS = new Set([
  "date-time",
  "time",
  "date",
  "duration",
  "email",
  "hostname",
  "uri",
  "ipv4",
  "ipv6",
  "uuid",
]);

const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const transform = (value: unknown, parentKey: string | undefined): unknown => {
  if (Array.isArray(value)) return value.map((item) => transform(item, undefined));
  if (!isObject(value)) return value;
  // Under `properties` the keys are field names, not keywords: keep them all.
  if (parentKey === "properties" || parentKey === "$defs") {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, transform(child, undefined)]),
    );
  }
  const result: Json = {};
  for (const [key, child] of Object.entries(value)) {
    if (DROPPED_KEYWORDS.has(key)) continue;
    if (key === "format" && !(typeof child === "string" && SUPPORTED_FORMATS.has(child))) continue;
    if (key === "additionalProperties") continue;
    result[key === "oneOf" ? "anyOf" : key] = transform(child, key);
  }
  if (result.type === "object" || "properties" in result) result.additionalProperties = false;
  return result;
};

/** Turns a JSON Schema (draft 2020-12, as Zod writes it) into the subset structured outputs accept. */
export const toStructuredOutputSchema = (schema: Json): Json =>
  transform(schema, undefined) as Json;

/** Sets `enum` on every string property named `service`: only catalog ids (ADR-0013 §1). */
const restrictServices = (value: unknown, serviceIds: readonly string[]): unknown => {
  if (Array.isArray(value)) return value.map((item) => restrictServices(item, serviceIds));
  if (!isObject(value)) return value;
  const result: Json = {};
  for (const [key, child] of Object.entries(value)) {
    if (key === "properties" && isObject(child)) {
      result[key] = Object.fromEntries(
        Object.entries(child).map(([name, property]) => [
          name,
          name === "service" && isObject(property) && property.type === "string"
            ? { ...property, enum: [...serviceIds] }
            : restrictServices(property, serviceIds),
        ]),
      );
    } else {
      result[key] = restrictServices(child, serviceIds);
    }
  }
  return result;
};

const isEmptiable = (property: Json): boolean =>
  property.type === "string" || property.type === "array";

/** `anyOf: [X, {type: "null"}]` → X: an optional text, not a union (unions are expensive). */
const withoutNull = (property: Json): Json => {
  const variants = property.anyOf;
  if (!Array.isArray(variants)) return property;
  const others = (variants as Json[]).filter((variant) => variant.type !== "null");
  if (others.length !== 1 || others.length === variants.length) return property;
  const { anyOf: _anyOf, ...rest } = property;
  return { ...rest, ...others[0] };
};

/**
 * The API compiles the schema into a grammar and refuses it when it is too large; each optional
 * property roughly doubles part of it. Optional texts and lists become required: the model
 * answers "" or [] for "not given", and `dropEmptyOptionals` takes them out before validating.
 */
const requireEmptiables = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(requireEmptiables);
  if (!isObject(value)) return value;
  const result: Json = {};
  for (const [key, child] of Object.entries(value)) {
    result[key] =
      key === "properties" && isObject(child)
        ? Object.fromEntries(
            Object.entries(child).map(([name, property]) => [
              name,
              requireEmptiables(isObject(property) ? withoutNull(property) : property),
            ]),
          )
        : requireEmptiables(child);
  }
  const properties = result.properties;
  if (isObject(properties)) {
    const required = new Set(Array.isArray(result.required) ? (result.required as string[]) : []);
    for (const [name, property] of Object.entries(properties)) {
      if (isObject(property) && isEmptiable(property)) required.add(name);
    }
    result.required = Object.keys(properties).filter((name) => required.has(name));
  }
  return result;
};

let scenarioShape: Json | undefined;

/** The scenario schema in the API subset, without the catalog enum: the reference for cleanup. */
const baseShape = (): Json => (scenarioShape ??= toStructuredOutputSchema(scenarioJsonSchema()));

const objectSchema = (properties: Json, required: string[]): Json => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});

/**
 * The whole scenario does not fit in one grammar ("The compiled grammar is too large"), so
 * Generate writes it in two calls (ADR-0031): first everything but the diagram…
 */
export const textOutputSchema = (): Json => {
  const shape = structuredClone(baseShape());
  const { diagram: _diagram, ...properties } = shape.properties as Json;
  const required = (shape.required as string[]).filter((name) => name !== "diagram");
  return requireEmptiables({ ...shape, properties, required }) as Json;
};

const nodeBranches = (diagram: Json): Json[] => {
  const nodes = (diagram.properties as Json).nodes as Json;
  return ((nodes.items as Json).anyOf as Json[] | undefined) ?? [nodes.items as Json];
};

const nodeType = (branch: Json): string =>
  ((branch.properties as Json).type as Json).const as string;

/**
 * …and then the diagram. A node is one object with the fields of every node type instead of a
 * union of types (unions are the most expensive part of a grammar): the model fills the fields
 * of its type and leaves the rest empty; `mergeParts` keeps only the fields of each type.
 */
export const diagramOutputSchema = (serviceIds: readonly string[]): Json => {
  if (serviceIds.length === 0) throw new Error("El catálogo no tiene servicios");
  const scenario = toStructuredOutputSchema(
    restrictServices(scenarioJsonSchema(), serviceIds) as Json,
  );
  const diagram = structuredClone((scenario.properties as Json).diagram as Json);
  const branches = nodeBranches(diagram);
  const fields: Json = {};
  for (const branch of branches) {
    for (const [name, property] of Object.entries(branch.properties as Json)) {
      if (name !== "type") fields[name] ??= property;
    }
  }
  const withEmpty = (property: unknown): Json => {
    const field = property as Json;
    return Array.isArray(field.enum)
      ? { ...field, enum: [...(field.enum as string[]), ""] }
      : field;
  };
  const properties: Json = { ...fields, type: { type: "string", enum: branches.map(nodeType) } };
  // Fields only some node types have: an empty value means "not this type".
  for (const name of ["icon", "service"]) {
    if (name in properties) properties[name] = withEmpty(properties[name]);
  }
  ((diagram.properties as Json).nodes as Json).items = objectSchema(
    properties,
    Object.keys(properties),
  );
  return requireEmptiables(objectSchema({ diagram }, ["diagram"])) as Json;
};

interface ObjectView {
  properties: Record<string, Json>;
  optional: Set<string>;
}

/** Properties of an object schema, or of every object branch of an `anyOf`. */
const objectView = (schema: Json): ObjectView | undefined => {
  const branches = Array.isArray(schema.anyOf) ? (schema.anyOf as Json[]) : [schema];
  const view: ObjectView = { properties: {}, optional: new Set() };
  for (const branch of branches) {
    if (!isObject(branch.properties)) continue;
    const required = new Set(Array.isArray(branch.required) ? (branch.required as string[]) : []);
    for (const [name, property] of Object.entries(branch.properties)) {
      if (!isObject(property)) continue;
      view.properties[name] ??= property;
      if (!required.has(name)) view.optional.add(name);
    }
  }
  return Object.keys(view.properties).length === 0 ? undefined : view;
};

const isEmpty = (value: unknown): boolean =>
  value === "" || (Array.isArray(value) && value.length === 0);

const dropEmpty = (value: unknown, schema: Json | undefined): unknown => {
  if (schema === undefined) return value;
  if (Array.isArray(value)) {
    const items = isObject(schema.items) ? schema.items : undefined;
    return value.map((item) => dropEmpty(item, items));
  }
  if (!isObject(value)) return value;
  const view = objectView(schema);
  if (view === undefined) return value;
  const result: Json = {};
  for (const [name, child] of Object.entries(value)) {
    if (view.optional.has(name) && isEmpty(child)) continue;
    result[name] = dropEmpty(child, view.properties[name]);
  }
  return result;
};

/**
 * Takes out the "" and [] the model gave for optional fields of a scenario (see
 * `requireEmptiables`). An empty required field stays, for the schema to report it.
 */
export const dropEmptyOptionals = (document: unknown): unknown => {
  return dropEmpty(document, baseShape());
};

/** Keeps only the fields of the node's own type (see `diagramOutputSchema`). */
const ownFields = (node: unknown, branches: Json[]): unknown => {
  if (!isObject(node)) return node;
  const branch = branches.find((candidate) => nodeType(candidate) === node.type);
  if (branch === undefined) return node;
  const names = new Set(Object.keys(branch.properties as Json));
  return Object.fromEntries(Object.entries(node).filter(([name]) => names.has(name)));
};

/**
 * Joins the answers of both calls into one scenario document, without the empty values the
 * schemas asked for. A part that is not an object is left for the schema to report.
 */
export const mergeParts = (text: unknown, diagramAnswer: unknown): unknown => {
  if (!isObject(text)) return text;
  const diagram = isObject(diagramAnswer) ? diagramAnswer.diagram : undefined;
  if (!isObject(diagram)) return dropEmptyOptionals(text);
  const branches = nodeBranches((baseShape().properties as Json).diagram as Json);
  const nodes = Array.isArray(diagram.nodes)
    ? diagram.nodes.map((node) => ownFields(node, branches))
    : diagram.nodes;
  return dropEmptyOptionals({ ...text, diagram: { ...diagram, nodes } });
};
