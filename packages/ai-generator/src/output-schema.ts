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

/** Schema of a whole scenario for Generate and Repair, with `service` limited to `serviceIds`. */
export const scenarioOutputSchema = (serviceIds: readonly string[]): Json => {
  if (serviceIds.length === 0) throw new Error("El catálogo no tiene servicios");
  return toStructuredOutputSchema(restrictServices(scenarioJsonSchema(), serviceIds) as Json);
};
