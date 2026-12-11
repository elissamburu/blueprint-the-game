// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// The AI of the Studio (ADR-0013, ADR-0031, RF-STU-16): the provider the environment configures,
// or the reason there is none. Without one the Studio keeps working in manual mode.
import { createProvider, readAiConfig, type LlmProvider } from "@blueprint/ai-generator";

export interface AiService {
  provider: LlmProvider | null;
  /** RF-STU-11: `AI_MAX_REPAIR`. */
  maxRepair: number;
  /** Why there is no provider, in Spanish. */
  problem: string | null;
}

export const NO_AI: AiService = {
  provider: null,
  maxRepair: 0,
  problem: "La IA no está configurada.",
};

/**
 * The AI from `AI_PROVIDER`, `AI_MODEL_ID`, `AI_EFFORT`, `AI_MAX_REPAIR`, `AWS_PROFILE` and
 * `AWS_REGION`. The credentials are resolved by the SDKs on the first call (the AWS chain,
 * `ANTHROPIC_API_KEY`…): a missing one shows up as an error of that call.
 */
export const aiFromEnv = (env: Record<string, string | undefined>): AiService => {
  const read = readAiConfig(env);
  if (!read.ok) return { ...NO_AI, problem: read.message };
  try {
    return {
      provider: createProvider(read.config),
      maxRepair: read.config.maxRepair,
      problem: null,
    };
  } catch (error) {
    return {
      ...NO_AI,
      problem: `No se pudo crear el cliente de IA: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};
