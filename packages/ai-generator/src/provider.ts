// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// The only thing the pipeline knows about a model (ADR-0013, ADR-0031): one request with a
// system prompt, a user prompt and the JSON Schema the answer has to follow, and one JSON answer
// back. Bedrock and the Anthropic API implement it in providers/; tests use a fake.

export type ProviderKind = "bedrock" | "anthropic";

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
}

export interface LlmRequest {
  system: string;
  prompt: string;
  /** JSON Schema of the answer, already in the subset the API accepts (output-schema.ts). */
  schema: Record<string, unknown>;
  maxTokens?: number;
}

/**
 * Why a call gave no usable JSON. `refusal` and `max_tokens` are not repaired (ADR-0031 §5): the
 * author sees the reason.
 */
export type LlmFailureReason = "refusal" | "max_tokens" | "no_output" | "invalid_json";

export type LlmResponse =
  | { ok: true; json: unknown; usage: LlmUsage }
  | { ok: false; reason: LlmFailureReason; detail: string; usage: LlmUsage };

export interface LlmProvider {
  readonly kind: ProviderKind | "fake";
  /** Model id as the provider receives it (with the `anthropic.` prefix on Bedrock). */
  readonly model: string;
  /** Throws on API errors (authentication, rate limit…): see `describeApiError`. */
  complete(request: LlmRequest): Promise<LlmResponse>;
}

export const emptyUsage = (): LlmUsage => ({
  inputTokens: 0,
  outputTokens: 0,
  cacheReadInputTokens: 0,
  cacheCreationInputTokens: 0,
});

export const addUsage = (a: LlmUsage, b: LlmUsage): LlmUsage => ({
  inputTokens: a.inputTokens + b.inputTokens,
  outputTokens: a.outputTokens + b.outputTokens,
  cacheReadInputTokens: a.cacheReadInputTokens + b.cacheReadInputTokens,
  cacheCreationInputTokens: a.cacheCreationInputTokens + b.cacheCreationInputTokens,
});
