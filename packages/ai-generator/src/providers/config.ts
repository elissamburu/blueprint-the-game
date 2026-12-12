// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Provider from environment variables (RF-STU-16, ADR-0013, ADR-0031). Only the Studio server
// calls this; without credentials the Studio keeps working in manual mode.
import Anthropic from "@anthropic-ai/sdk";
import { AnthropicBedrockMantle } from "@anthropic-ai/bedrock-sdk";
import * as z from "zod";
import { DEFAULT_MAX_REPAIR } from "../generate.js";
import type { LlmProvider } from "../provider.js";
import { EFFORTS, createMessagesProvider, sendWith } from "./messages.js";

export const DEFAULT_MODEL = "claude-opus-5-5";
export const DEFAULT_EFFORT = "medium";

const EnvSchema = z.object({
  AI_PROVIDER: z.enum(["bedrock", "anthropic"]).default("bedrock"),
  AI_MODEL_ID: z.string().trim().min(1).default(DEFAULT_MODEL),
  AI_EFFORT: z.enum(EFFORTS).default(DEFAULT_EFFORT),
  AI_MAX_REPAIR: z.coerce.number().int().min(0).max(10).default(DEFAULT_MAX_REPAIR),
  AWS_PROFILE: z.string().trim().min(1).optional(),
  AWS_REGION: z.string().trim().min(1).optional(),
});

export interface AiConfig {
  provider: "bedrock" | "anthropic";
  model: string;
  effort: (typeof EFFORTS)[number];
  maxRepair: number;
  awsProfile?: string;
  awsRegion?: string;
}

/** Bedrock ids carry the `anthropic.` prefix; an id that already has a dot is left alone. */
export const bedrockModelId = (model: string): string =>
  model.includes(".") ? model : `anthropic.${model}`;

export const readAiConfig = (
  env: Record<string, string | undefined>,
): { ok: true; config: AiConfig } | { ok: false; message: string } => {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))];
    return { ok: false, message: `Configuración de IA inválida: ${fields.join(", ")}` };
  }
  const { AI_PROVIDER, AI_MODEL_ID, AI_EFFORT, AI_MAX_REPAIR, AWS_PROFILE, AWS_REGION } =
    parsed.data;
  return {
    ok: true,
    config: {
      provider: AI_PROVIDER,
      model: AI_PROVIDER === "bedrock" ? bedrockModelId(AI_MODEL_ID) : AI_MODEL_ID,
      effort: AI_EFFORT,
      maxRepair: AI_MAX_REPAIR,
      ...(AWS_PROFILE === undefined ? {} : { awsProfile: AWS_PROFILE }),
      ...(AWS_REGION === undefined ? {} : { awsRegion: AWS_REGION }),
    },
  };
};

/** Builds the real client. Credentials are resolved by the SDKs (AWS chain, ANTHROPIC_API_KEY…). */
export const createProvider = (config: AiConfig): LlmProvider => {
  const client =
    config.provider === "bedrock"
      ? new AnthropicBedrockMantle({
          ...(config.awsRegion === undefined ? {} : { awsRegion: config.awsRegion }),
          ...(config.awsProfile === undefined ? {} : { awsProfile: config.awsProfile }),
        })
      : new Anthropic();
  return createMessagesProvider({
    kind: config.provider,
    model: config.model,
    effort: config.effort,
    send: sendWith(client),
  });
};
