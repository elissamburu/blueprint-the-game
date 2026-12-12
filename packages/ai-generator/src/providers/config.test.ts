// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { describe, expect, it } from "vitest";
import { bedrockModelId, createProvider, readAiConfig } from "./config.js";

describe("readAiConfig", () => {
  it("defaults to Bedrock with Claude Opus 5.5, medium effort and 3 repairs", () => {
    expect(readAiConfig({})).toEqual({
      ok: true,
      config: {
        provider: "bedrock",
        model: "anthropic.claude-opus-5-5",
        effort: "medium",
        maxRepair: 3,
      },
    });
  });

  it("reads the Anthropic API, the model, the effort, the repairs and the AWS profile", () => {
    expect(
      readAiConfig({
        AI_PROVIDER: "anthropic",
        AI_MODEL_ID: "claude-sonnet-5-5",
        AI_EFFORT: "medium",
        AI_MAX_REPAIR: "1",
        AWS_PROFILE: "perfil",
        AWS_REGION: "us-east-1",
      }),
    ).toEqual({
      ok: true,
      config: {
        provider: "anthropic",
        model: "claude-sonnet-5-5",
        effort: "medium",
        maxRepair: 1,
        awsProfile: "perfil",
        awsRegion: "us-east-1",
      },
    });
  });

  it("names the invalid variables", () => {
    expect(readAiConfig({ AI_PROVIDER: "openai", AI_EFFORT: "mucho" })).toEqual({
      ok: false,
      message: "Configuración de IA inválida: AI_PROVIDER, AI_EFFORT",
    });
  });
});

describe("bedrockModelId", () => {
  it("adds the anthropic. prefix only once", () => {
    expect(bedrockModelId("claude-opus-5-5")).toBe("anthropic.claude-opus-5-5");
    expect(bedrockModelId("anthropic.claude-opus-5-5")).toBe("anthropic.claude-opus-5-5");
  });
});

describe("createProvider", () => {
  it("builds a provider for each kind without calling the API", () => {
    const bedrock = createProvider({
      provider: "bedrock",
      model: "anthropic.claude-opus-5-5",
      effort: "high",
      maxRepair: 3,
      awsRegion: "us-east-1",
      awsProfile: "perfil",
    });
    expect(bedrock).toMatchObject({ kind: "bedrock", model: "anthropic.claude-opus-5-5" });
    const anthropic = createProvider({
      provider: "anthropic",
      model: "claude-opus-5-5",
      effort: "high",
      maxRepair: 3,
    });
    expect(anthropic).toMatchObject({ kind: "anthropic", model: "claude-opus-5-5" });
  });
});
