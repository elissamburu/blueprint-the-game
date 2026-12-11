// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Critique (RF-STU-12): a second, independent call that returns observations for the author. It
// never changes the scenario.
import type { Scenario } from "@blueprint/scenario-schema";
import * as z from "zod";
import { toStructuredOutputSchema } from "./output-schema.js";
import { critiquePrompt, critiqueSystemPrompt } from "./prompts.js";
import type { LlmFailureReason, LlmProvider, LlmUsage } from "./provider.js";
import type { ContentContext } from "./validate.js";

export const OBSERVATION_KINDS = ["calibration", "leak", "distractor", "clarity", "other"] as const;
export const OBSERVATION_SEVERITIES = ["high", "medium", "low"] as const;

export const CritiqueSchema = z.object({
  observations: z.array(
    z.object({
      /** Id of a slot, or `general`. */
      target: z.string(),
      kind: z.enum(OBSERVATION_KINDS),
      severity: z.enum(OBSERVATION_SEVERITIES),
      text: z.string(),
    }),
  ),
});

export type Observation = z.infer<typeof CritiqueSchema>["observations"][number];

export type CritiqueResult =
  | { ok: true; observations: Observation[]; usage: LlmUsage }
  | { ok: false; reason: LlmFailureReason; detail: string; usage: LlmUsage };

const critiqueOutputSchema = (): Record<string, unknown> =>
  toStructuredOutputSchema(z.toJSONSchema(CritiqueSchema, { target: "draft-2020-12" }));

export const critiqueScenario = async (
  scenario: Scenario,
  options: { provider: LlmProvider; content: ContentContext },
): Promise<CritiqueResult> => {
  const response = await options.provider.complete({
    system: critiqueSystemPrompt(options.content),
    prompt: critiquePrompt(scenario),
    schema: critiqueOutputSchema(),
  });
  if (!response.ok) return response;
  const parsed = CritiqueSchema.safeParse(response.json);
  if (!parsed.success) {
    return {
      ok: false,
      reason: "invalid_json",
      detail: "La revisión no tiene el formato esperado",
      usage: response.usage,
    };
  }
  return { ok: true, observations: parsed.data.observations, usage: response.usage };
};
