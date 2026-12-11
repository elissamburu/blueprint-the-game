// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import type { LlmProvider, LlmRequest, LlmResponse, LlmUsage } from "../provider.js";

export const usage = (inputTokens = 100, outputTokens = 50): LlmUsage => ({
  inputTokens,
  outputTokens,
  cacheReadInputTokens: 0,
  cacheCreationInputTokens: 0,
});

export const ok = (json: unknown): LlmResponse => ({ ok: true, json, usage: usage() });

/** Answers each call with the next queued response and records the requests. */
export const fakeProvider = (
  responses: LlmResponse[],
): LlmProvider & { requests: LlmRequest[] } => {
  const queue = [...responses];
  const requests: LlmRequest[] = [];
  return {
    kind: "fake",
    model: "fake-model",
    requests,
    complete(request) {
      requests.push(request);
      const next = queue.shift();
      if (next === undefined) throw new Error("fakeProvider: no quedan respuestas");
      return Promise.resolve(next);
    },
  };
};
