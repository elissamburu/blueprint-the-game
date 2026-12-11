// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// The real shared files of content/, parsed, plus one real scenario: the pipeline is tested
// against the same catalog and rules the Studio uses. Test-only (reads files).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  parseAreas,
  parseCategories,
  parseCertifications,
  parseConfusionGroups,
  parseGameRules,
  parseScenario,
  parseServices,
  type ParseResult,
  type Scenario,
} from "@blueprint/scenario-schema";
import { parse } from "yaml";
import type { ContentContext } from "../validate.js";

const contentDir = new URL("../../../../content/", import.meta.url);
const read = (path: string): unknown =>
  parse(readFileSync(fileURLToPath(new URL(path, contentDir)), "utf8"));

const unwrap = <T>(result: ParseResult<T>, path: string): T => {
  if (!result.success) throw new Error(`${path} no pasa el schema`);
  return result.data;
};

export const loadContent = (): ContentContext => ({
  catalog: unwrap(parseServices(read("catalog/services.yaml")), "services.yaml"),
  categories: unwrap(parseCategories(read("catalog/categories.yaml")), "categories.yaml"),
  confusionGroups: unwrap(
    parseConfusionGroups(read("catalog/confusion-groups.yaml")),
    "confusion-groups.yaml",
  ),
  gameRules: unwrap(parseGameRules(read("game-rules.yaml")), "game-rules.yaml"),
  areas: unwrap(parseAreas(read("areas.yaml")), "areas.yaml"),
  certifications: unwrap(parseCertifications(read("certifications.yaml")), "certifications.yaml"),
});

/** A published-quality scenario of content/, as the model would return it (plain JSON). */
export const exampleScenarioJson = (id = "serverless-pdf-processing"): Record<string, unknown> =>
  JSON.parse(JSON.stringify(read(`scenarios/${id}/scenario.yaml`))) as Record<string, unknown>;

export const exampleScenario = (id?: string): Scenario =>
  unwrap(parseScenario(exampleScenarioJson(id)), "scenario.yaml");
