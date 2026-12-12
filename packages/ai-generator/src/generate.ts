// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Generate (text, then diagram) → Validate → Repair → Layout (ADR-0013, ADR-0031). Critique is a separate call
// (critique.ts): the Studio decides when to run it.
import { hasErrors, type Issue } from "@blueprint/content-lint";
import type { Scenario } from "@blueprint/scenario-schema";
import { diagramOutputSchema, mergeParts, textOutputSchema } from "./output-schema.js";
import {
  diagramPrompt,
  generatePrompt,
  generatorSystemPrompt,
  repairPrompt,
  type GenerateRequest,
  type ScenarioPart,
} from "./prompts.js";
import {
  addUsage,
  emptyUsage,
  type LlmFailureReason,
  type LlmProvider,
  type LlmUsage,
} from "./provider.js";
import { applyDraftFields, validateDraft, type ContentContext } from "./validate.js";

/** RF-STU-11: `AI_MAX_REPAIR`, 3 by default. */
export const DEFAULT_MAX_REPAIR = 3;

export interface GenerateInput extends GenerateRequest {
  /** GitHub user of the local git config: the only author of the draft (RF-STU-10). */
  author: string;
  /** A scenario of content/ shown to the model as a reference of format and tone. */
  example: Scenario;
}

export type GenerationEvent =
  { step: "generate" } | { step: "repair"; attempt: number; errors: number };

export interface GenerateOptions {
  provider: LlmProvider;
  content: ContentContext;
  maxRepair?: number;
  /** Auto-layout of the diagram (RF-STU-05), applied to a valid draft. */
  layout?: (scenario: Scenario) => Scenario;
  onEvent?: (event: GenerationEvent) => void;
}

export interface GenerationResult {
  /**
   * `valid`: no schema or lint errors (warnings allowed). `invalid`: errors left after the last
   * repair. `failed`: a call gave no usable JSON (`failure` says why).
   */
  status: "valid" | "invalid" | "failed";
  /** The last document the model returned, with the draft fields applied. */
  document: unknown;
  /** The parsed scenario, when `document` passes the schema. */
  scenario: Scenario | null;
  issues: Issue[];
  repairs: number;
  calls: number;
  usage: LlmUsage;
  failure?: { reason: LlmFailureReason; detail: string };
}

const serviceIds = (content: ContentContext): string[] =>
  content.catalog.filter((entry) => entry.status !== "deprecated").map((entry) => entry.id);

export const generateScenario = async (
  input: GenerateInput,
  options: GenerateOptions,
): Promise<GenerationResult> => {
  const { provider, content, onEvent } = options;
  const maxRepair = options.maxRepair ?? DEFAULT_MAX_REPAIR;
  const system = generatorSystemPrompt(content, input.example);
  const schemas: Record<ScenarioPart, Record<string, unknown>> = {
    text: textOutputSchema(),
    diagram: diagramOutputSchema(serviceIds(content)),
  };

  let usage = emptyUsage();
  let calls = 0;
  let document: unknown = null;
  let validation: ReturnType<typeof validateDraft> = { scenario: null, issues: [] };
  const parts: Record<ScenarioPart, unknown> = { text: null, diagram: null };

  const call = async (prompt: string, part: ScenarioPart) => {
    calls += 1;
    const response = await provider.complete({ system, prompt, schema: schemas[part] });
    usage = addUsage(usage, response.usage);
    if (response.ok) parts[part] = response.json;
    return response;
  };
  const assemble = () => {
    document = applyDraftFields(mergeParts(parts.text, parts.diagram), input.author);
    validation = validateDraft(document, content);
  };
  const failed = (reason: LlmFailureReason, detail: string, repairs: number): GenerationResult => ({
    status: "failed",
    document,
    scenario: validation.scenario,
    issues: validation.issues,
    repairs,
    calls,
    usage,
    failure: { reason, detail },
  });

  onEvent?.({ step: "generate" });
  const text = await call(generatePrompt(input), "text");
  if (!text.ok) return failed(text.reason, text.detail, 0);
  const diagram = await call(diagramPrompt(parts.text), "diagram");
  if (!diagram.ok) return failed(diagram.reason, diagram.detail, 0);
  assemble();

  let repairs = 0;
  while (hasErrors(validation.issues) && repairs < maxRepair) {
    repairs += 1;
    const errors = validation.issues.filter((issue) => issue.severity === "error");
    onEvent?.({ step: "repair", attempt: repairs, errors: errors.length });
    // Each error goes back to the call that wrote its part of the scenario.
    const byPart: Record<ScenarioPart, Issue[]> = {
      text: errors.filter((issue) => issue.path[0] !== "diagram"),
      diagram: errors.filter((issue) => issue.path[0] === "diagram"),
    };
    for (const part of ["text", "diagram"] as const) {
      if (byPart[part].length === 0) continue;
      const response = await call(repairPrompt(document, byPart[part], part), part);
      if (!response.ok) return failed(response.reason, response.detail, repairs);
    }
    assemble();
  }

  const valid = !hasErrors(validation.issues);
  const scenario =
    valid && validation.scenario !== null && options.layout !== undefined
      ? options.layout(validation.scenario)
      : validation.scenario;
  return {
    status: valid ? "valid" : "invalid",
    document,
    scenario,
    issues: validation.issues,
    repairs,
    calls,
    usage,
  };
};
