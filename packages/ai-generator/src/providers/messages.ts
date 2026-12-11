// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// The one LlmProvider implementation (ADR-0031 §3): the Anthropic API and Claude in Amazon
// Bedrock serve the same Messages API, so only the client and the model id change.
import Anthropic from "@anthropic-ai/sdk";
import type { LlmProvider, LlmRequest, LlmResponse, LlmUsage, ProviderKind } from "../provider.js";

export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];

/** One request, one final message: streaming is the caller's business (see `sendWith`). */
export type SendMessage = (
  params: Anthropic.MessageCreateParamsNonStreaming,
) => Promise<Anthropic.Message>;

/** Long answers (a whole scenario) are streamed to avoid HTTP timeouts; we only need the end. */
export const sendWith =
  (client: Pick<Anthropic, "messages">): SendMessage =>
  (params) =>
    client.messages.stream(params).finalMessage();

/** Enough room for a full scenario and adaptive thinking. Streaming makes it safe. */
export const DEFAULT_MAX_TOKENS = 64_000;

const usageOf = (message: Anthropic.Message): LlmUsage => ({
  inputTokens: message.usage.input_tokens,
  outputTokens: message.usage.output_tokens,
  cacheReadInputTokens: message.usage.cache_read_input_tokens ?? 0,
  cacheCreationInputTokens: message.usage.cache_creation_input_tokens ?? 0,
});

export const createMessagesProvider = (options: {
  kind: ProviderKind;
  model: string;
  effort: Effort;
  send: SendMessage;
}): LlmProvider => ({
  kind: options.kind,
  model: options.model,
  async complete(request: LlmRequest): Promise<LlmResponse> {
    const message = await options.send({
      model: options.model,
      max_tokens: request.maxTokens ?? DEFAULT_MAX_TOKENS,
      // The system prompt is the same for every call of a session: cache it.
      cache_control: { type: "ephemeral" },
      system: request.system,
      messages: [{ role: "user", content: request.prompt }],
      thinking: { type: "adaptive" },
      output_config: {
        effort: options.effort,
        format: { type: "json_schema", schema: request.schema },
      },
    });
    const usage = usageOf(message);
    if (message.stop_reason === "refusal") {
      return {
        ok: false,
        reason: "refusal",
        detail: message.stop_details?.explanation ?? "El modelo no quiso responder",
        usage,
      };
    }
    if (message.stop_reason === "max_tokens") {
      return { ok: false, reason: "max_tokens", detail: "La respuesta quedó cortada", usage };
    }
    const text = message.content
      .flatMap((block) => (block.type === "text" ? [block.text] : []))
      .join("");
    if (text.trim() === "") {
      return { ok: false, reason: "no_output", detail: "La respuesta vino vacía", usage };
    }
    try {
      return { ok: true, json: JSON.parse(text) as unknown, usage };
    } catch {
      return { ok: false, reason: "invalid_json", detail: "La respuesta no es JSON", usage };
    }
  },
});

/** A message for the author for an error thrown by the SDK (ADR-0031 §5). */
export const describeApiError = (error: unknown): string => {
  if (
    error instanceof Anthropic.AuthenticationError ||
    error instanceof Anthropic.PermissionDeniedError
  ) {
    return "Las credenciales de IA no son válidas o no tienen permiso para usar el modelo.";
  }
  if (error instanceof Anthropic.NotFoundError) {
    return "El modelo configurado en AI_MODEL_ID no existe o no está habilitado en tu cuenta.";
  }
  if (error instanceof Anthropic.RateLimitError) {
    return "Se alcanzó el límite de uso del proveedor de IA. Probá de nuevo en unos minutos.";
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return "No se pudo conectar con el proveedor de IA.";
  }
  if (error instanceof Anthropic.APIError) {
    return `El proveedor de IA devolvió un error (${String(error.status)}).`;
  }
  return "Falló la llamada al proveedor de IA.";
};
