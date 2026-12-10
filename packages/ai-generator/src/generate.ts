// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Generate → Validate → Repair → Layout (ADR-0013, ADR-0031). Critique is a separate call
// (critique.ts): the Studio decides when to run it.
import { hasErrors, type Issue } from "@blueprint/content-lint";
import type { Scenario } from "@blueprint/scenario-schema";
import { scenarioOutputSchema } from "./output-schema.js";
import {
  generatePrompt,
  generatorSystemPrompt,
  repairPrompt,
  type GenerateRequest,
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
  const schema = scenarioOutputSchema(serviceIds(content));

  let usage = emptyUsage();
  let calls = 0;
  let document: unknown = null;
  let validation: ReturnType<typeof validateDraft> = { scenario: null, issues: [] };

  const call = async (prompt: string) => {
    calls += 1;
    const response = await provider.complete({ system, prompt, schema });
    usage = addUsage(usage, response.usage);
    return response;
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
  const first = await call(generatePrompt(input));
  if (!first.ok) return failed(first.reason, first.detail, 0);
  document = applyDraftFields(first.json, input.author);
  validation = validateDraft(document, content);

  let repairs = 0;
  while (hasErrors(validation.issues) && repairs < maxRepair) {
    repairs += 1;
    const errors = validation.issues.filter((issue) => issue.severity === "error");
    onEvent?.({ step: "repair", attempt: repairs, errors: errors.length });
    const response = await call(repairPrompt(document, errors));
    if (!response.ok) return failed(response.reason, response.detail, repairs);
    document = applyDraftFields(response.json, input.author);
    validation = validateDraft(document, content);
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
