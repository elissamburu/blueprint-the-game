// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import {
  createMessagesProvider,
  describeApiError,
  sendWith,
  type SendMessage,
} from "./messages.js";

const request = { system: "sistema", prompt: "pedido", schema: { type: "object" } };

/** Only the fields the provider reads; the rest of Anthropic.Message does not matter here. */
const message = (fields: {
  stop_reason: Anthropic.Message["stop_reason"];
  content?: { type: string; text?: string }[];
  stop_details?: { explanation: string | null } | null;
}): Anthropic.Message =>
  ({
    content: fields.content ?? [],
    stop_reason: fields.stop_reason,
    stop_details: fields.stop_details ?? null,
    usage: {
      input_tokens: 10,
      output_tokens: 5,
      cache_read_input_tokens: 3,
      cache_creation_input_tokens: null,
    },
  }) as unknown as Anthropic.Message;

const providerAnswering = (answer: Anthropic.Message) => {
  const sent: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const send: SendMessage = (params) => {
    sent.push(params);
    return Promise.resolve(answer);
  };
  return {
    sent,
    provider: createMessagesProvider({
      kind: "anthropic",
      model: "claude-opus-5-5",
      effort: "high",
      send,
    }),
  };
};

describe("createMessagesProvider", () => {
  it("asks for structured output with adaptive thinking, the effort and a cached system prompt", async () => {
    const { sent, provider } = providerAnswering(
      message({
        stop_reason: "end_turn",
        content: [{ type: "thinking" }, { type: "text", text: '{"a":1}' }],
      }),
    );
    const response = await provider.complete(request);
    expect(response).toEqual({
      ok: true,
      json: { a: 1 },
      usage: {
        inputTokens: 10,
        outputTokens: 5,
        cacheReadInputTokens: 3,
        cacheCreationInputTokens: 0,
      },
    });
    expect(sent[0]).toMatchObject({
      model: "claude-opus-5-5",
      max_tokens: 64_000,
      cache_control: { type: "ephemeral" },
      system: "sistema",
      messages: [{ role: "user", content: "pedido" }],
      thinking: { type: "adaptive" },
      output_config: {
        effort: "high",
        format: { type: "json_schema", schema: { type: "object" } },
      },
    });
  });

  it("reports a refusal with its explanation", async () => {
    const { provider } = providerAnswering(
      message({ stop_reason: "refusal", stop_details: { explanation: "motivo" } }),
    );
    expect(await provider.complete(request)).toMatchObject({
      ok: false,
      reason: "refusal",
      detail: "motivo",
    });
  });

  it("reports a refusal without explanation", async () => {
    const { provider } = providerAnswering(message({ stop_reason: "refusal" }));
    expect(await provider.complete(request)).toMatchObject({ ok: false, reason: "refusal" });
  });

  it("reports a cut-off, an empty and a non-JSON answer", async () => {
    expect(
      await providerAnswering(message({ stop_reason: "max_tokens" })).provider.complete(request),
    ).toMatchObject({
      reason: "max_tokens",
    });
    expect(
      await providerAnswering(message({ stop_reason: "end_turn" })).provider.complete(request),
    ).toMatchObject({
      reason: "no_output",
    });
    expect(
      await providerAnswering(
        message({ stop_reason: "end_turn", content: [{ type: "text", text: "hola" }] }),
      ).provider.complete(request),
    ).toMatchObject({ reason: "invalid_json" });
  });

  it("uses the given maxTokens", async () => {
    const { sent, provider } = providerAnswering(
      message({ stop_reason: "end_turn", content: [{ type: "text", text: "1" }] }),
    );
    await provider.complete({ ...request, maxTokens: 1000 });
    expect(sent[0]?.max_tokens).toBe(1000);
  });
});

describe("sendWith", () => {
  it("streams and returns the final message", async () => {
    const final = message({ stop_reason: "end_turn" });
    const client = {
      messages: { stream: () => ({ finalMessage: () => Promise.resolve(final) }) },
    } as unknown as Pick<Anthropic, "messages">;
    expect(
      await sendWith(client)(request as unknown as Anthropic.MessageCreateParamsNonStreaming),
    ).toBe(final);
  });
});

describe("describeApiError", () => {
  const headers = new Headers();
  it.each([
    [new Anthropic.AuthenticationError(401, undefined, "x", headers), /credenciales/],
    [new Anthropic.PermissionDeniedError(403, undefined, "x", headers), /credenciales/],
    [new Anthropic.NotFoundError(404, undefined, "x", headers), /AI_MODEL_ID/],
    [new Anthropic.RateLimitError(429, undefined, "x", headers), /límite/],
    [new Anthropic.APIConnectionError({ message: "x" }), /conectar/],
    [new Anthropic.InternalServerError(500, undefined, "x", headers), /\(500\)/],
    [new Error("x"), /Falló/],
  ])("explains %o", (error, expected) => {
    expect(describeApiError(error)).toMatch(expected);
  });
});
