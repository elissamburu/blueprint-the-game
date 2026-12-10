// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Estimated cost of a call (RF-STU-17, ADR-0031 §6). Prices are kept by hand, with their date and
// source; a model without a price shows tokens only. Bedrock prices differ from the Anthropic API
// and have no entry yet.
import type { LlmUsage, ProviderKind } from "./provider.js";

interface Price {
  /** USD per million tokens. */
  input: number;
  output: number;
  cacheRead: number;
  /** Cache writes with the default 5-minute TTL: 1.25 × input. */
  cacheWrite: number;
  date: string;
  source: string;
}

const ANTHROPIC_PRICING = "https://platform.claude.com/docs/en/about-claude/pricing";

const PRICES: Readonly<Record<string, Price>> = {
  "anthropic:claude-opus-5-5": {
    input: 4,
    output: 20,
    cacheRead: 0.2,
    cacheWrite: 5,
    date: "2026-11-03",
    source: ANTHROPIC_PRICING,
  },
  "anthropic:claude-sonnet-5-5": {
    input: 2,
    output: 10,
    cacheRead: 0.1,
    cacheWrite: 2.5,
    date: "2026-11-03",
    source: ANTHROPIC_PRICING,
  },
};

export type CostEstimate =
  { known: true; usd: number; priceDate: string; source: string } | { known: false };

export const estimateCost = (
  kind: ProviderKind | "fake",
  model: string,
  usage: LlmUsage,
): CostEstimate => {
  const price = PRICES[`${kind}:${model}`];
  if (price === undefined) return { known: false };
  const usd =
    (usage.inputTokens * price.input +
      usage.outputTokens * price.output +
      usage.cacheReadInputTokens * price.cacheRead +
      usage.cacheCreationInputTokens * price.cacheWrite) /
    1_000_000;
  return { known: true, usd, priceDate: price.date, source: price.source };
};
