// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { describe, expect, it } from "vitest";
import { estimateCost } from "./cost.js";

describe("estimateCost", () => {
  it("prices every token kind of a known model", () => {
    const estimate = estimateCost("anthropic", "claude-opus-5-5", {
      inputTokens: 1_000_000,
      outputTokens: 100_000,
      cacheReadInputTokens: 1_000_000,
      cacheCreationInputTokens: 100_000,
    });
    expect(estimate).toMatchObject({ known: true, priceDate: "2026-11-03" });
    expect(estimate.known && estimate.usd).toBeCloseTo(4 + 2 + 0.2 + 0.5);
  });

  it("has no price for Bedrock or an unknown model", () => {
    const tokens = {
      inputTokens: 1,
      outputTokens: 1,
      cacheReadInputTokens: 0,
      cacheCreationInputTokens: 0,
    };
    expect(estimateCost("bedrock", "anthropic.claude-opus-5-5", tokens)).toEqual({ known: false });
    expect(estimateCost("anthropic", "otro", tokens)).toEqual({ known: false });
  });
});
