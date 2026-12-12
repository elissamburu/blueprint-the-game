// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// /api/ai (RF-STU-10, RF-STU-11, RF-STU-12, RF-STU-16, RF-STU-17) over a temporary copy of
// content/, with a fake provider: no test calls a real AI API.
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { LlmProvider, LlmRequest, LlmResponse } from "@blueprint/ai-generator";
import { parseScenario } from "@blueprint/scenario-schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  AiStatusResponseSchema,
  CritiqueResponseSchema,
  ErrorResponseSchema,
  GenerateResponseSchema,
} from "../shared/api.js";
import { NO_AI, type AiService } from "./ai.js";
import { createApp } from "./app.js";
import {
  createWorkspace,
  PORT,
  REAL_CONTENT,
  silentLog,
  studioHeaders,
  TEST_CLIENT,
  TOKEN,
  writeHeaders,
  type Workspace,
} from "./testing/workspace.js";

const AUTHOR = "octo-cat";
const EXAMPLE = "serverless-pdf-processing";
const NEW_ID = "pdf-de-clientes-generado";

const usage = {
  inputTokens: 1000,
  outputTokens: 500,
  cacheReadInputTokens: 0,
  cacheCreationInputTokens: 0,
};

/** A provider that answers from a list, in order, and records what it was asked. */
const fakeProvider = (
  answers: (LlmResponse | Error)[],
): LlmProvider & { requests: LlmRequest[] } => {
  const requests: LlmRequest[] = [];
  return {
    kind: "fake",
    model: "fake-model",
    requests,
    complete: (request) => {
      requests.push(request);
      const answer = answers.shift();
      if (answer === undefined) throw new Error("the fake provider ran out of answers");
      return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
    },
  };
};

const ok = (json: unknown): LlmResponse => ({ ok: true, json, usage });

/** The two answers of a generation: the scenario without its diagram, then the diagram. */
const twoParts = (scenario: Record<string, unknown>): LlmResponse[] => {
  const { diagram, ...text } = scenario;
  return [ok(text), ok({ diagram })];
};

/** A real scenario of content/ as the model would return it, with a new id. */
const generated = async (
  changes: Record<string, unknown> = {},
): Promise<Record<string, unknown>> => {
  const text = await readFile(
    path.join(REAL_CONTENT, "scenarios", EXAMPLE, "scenario.yaml"),
    "utf8",
  );
  const document = parse(text) as Record<string, unknown>;
  return { ...document, id: NEW_ID, status: "beta", version: 7, authors: [], ...changes };
};

let workspace: Workspace;
let gitConfig: string;

beforeEach(async () => {
  workspace = await createWorkspace();
  gitConfig = path.join(workspace.root, ".gitconfig");
  await writeFile(gitConfig, `[user]\n\tname = ${AUTHOR}\n`, "utf8");
});
afterEach(async () => {
  await workspace.dispose();
});

const app = (ai: AiService = NO_AI) =>
  createApp({
    port: PORT,
    token: TOKEN,
    contentDir: workspace.contentDir,
    iconsDir: path.join(workspace.root, "icons"),
    gitConfigFiles: [gitConfig],
    log: silentLog(),
    client: TEST_CLIENT,
    ai,
  });

const withProvider = (provider: LlmProvider, maxRepair = 3): AiService => ({
  provider,
  maxRepair,
  problem: null,
});

const generate = (target: ReturnType<typeof app>, body: unknown) =>
  target.request("/api/ai/generate", {
    method: "POST",
    headers: writeHeaders(),
    body: JSON.stringify(body),
  });

const REQUEST = {
  useCase: "Procesar PDFs subidos por clientes, con picos a fin de mes y un equipo chico.",
  level: 200,
  areas: ["serverless"],
};

const scenarioIds = async () =>
  (await readdir(path.join(workspace.contentDir, "scenarios"))).sort();

describe("GET /api/ai", () => {
  it("says why the AI is not available", async () => {
    const response = await app({
      ...NO_AI,
      problem: "Configuración de IA inválida: AI_EFFORT",
    }).request("/api/ai", { headers: studioHeaders() });
    expect(response.status).toBe(200);
    expect(AiStatusResponseSchema.parse(await response.json())).toEqual({
      available: false,
      provider: null,
      model: null,
      problem: "Configuración de IA inválida: AI_EFFORT",
    });
  });

  it("names the provider and the model when it is configured", async () => {
    const response = await app(withProvider(fakeProvider([]))).request("/api/ai", {
      headers: studioHeaders(),
    });
    expect(AiStatusResponseSchema.parse(await response.json())).toEqual({
      available: true,
      provider: "fake",
      model: "fake-model",
      problem: null,
    });
  });

  it("asks for the session token like every /api route (S3)", async () => {
    const response = await app().request("/api/ai", { headers: { Host: `127.0.0.1:${PORT}` } });
    expect(response.status).toBe(403);
  });
});

describe("POST /api/ai/generate", () => {
  it("answers 503 without a provider, and writes nothing", async () => {
    const before = await scenarioIds();
    const response = await generate(app(), REQUEST);
    expect(response.status).toBe(503);
    expect(ErrorResponseSchema.parse(await response.json()).error.code).toBe("ai-unavailable");
    expect(await scenarioIds()).toEqual(before);
  });

  it("rejects a request that does not match the schema before calling the AI (S10)", async () => {
    const provider = fakeProvider([]);
    for (const body of [
      { ...REQUEST, useCase: "corto" },
      { ...REQUEST, level: 150 },
      { ...REQUEST, areas: [] },
      { ...REQUEST, extra: true },
    ]) {
      const response = await generate(app(withProvider(provider)), body);
      expect(response.status).toBe(400);
    }
    expect(provider.requests).toHaveLength(0);
  });

  it("rejects an area that content/areas.yaml does not have", async () => {
    const provider = fakeProvider([]);
    const response = await generate(app(withProvider(provider)), {
      ...REQUEST,
      areas: ["no-existe"],
    });
    expect(response.status).toBe(400);
    expect(provider.requests).toHaveLength(0);
  });

  it("saves a valid draft by the local git user, with its generated files (RF-STU-10)", async () => {
    const provider = fakeProvider(twoParts(await generated()));
    const response = await generate(app(withProvider(provider)), REQUEST);
    expect(response.status).toBe(200);
    const body = GenerateResponseSchema.parse(await response.json());
    expect(body.status).toBe("valid");
    expect(body.created).toEqual({
      id: NEW_ID,
      author: AUTHOR,
      generated: ["diagram.mmd", "README.md"],
    });
    expect(body.issues.filter((issue) => issue.severity === "error")).toEqual([]);
    expect(body.ai).toEqual({
      calls: 2,
      usage: { ...usage, inputTokens: 2 * usage.inputTokens, outputTokens: 2 * usage.outputTokens },
      cost: { known: false },
    });

    const saved = parseScenario(parse((await workspace.read(NEW_ID)).toString("utf8")));
    expect(saved.success).toBe(true);
    expect(saved.success ? saved.data : undefined).toMatchObject({
      id: NEW_ID,
      status: "draft",
      version: 1,
      authors: [{ github: AUTHOR }],
    });
    expect((await workspace.read(NEW_ID)).toString("utf8")).toMatch(
      /^# SPDX-License-Identifier: CC-BY-NC-SA-4\.0\n/,
    );
    // The request reaches the model: the use case, the level and the areas.
    expect(provider.requests[0]?.prompt).toContain(REQUEST.useCase);
    expect(provider.requests[0]?.prompt).toContain("nivel 200");
  });

  it("asks for a GitHub user in git before calling the AI", async () => {
    await writeFile(gitConfig, "[core]\n\tautocrlf = false\n", "utf8");
    const provider = fakeProvider([]);
    const before = await scenarioIds();
    const response = await generate(app(withProvider(provider)), REQUEST);
    expect(response.status).toBe(422);
    expect(ErrorResponseSchema.parse(await response.json()).error.code).toBe("no-author");
    expect(provider.requests).toHaveLength(0);
    expect(await scenarioIds()).toEqual(before);
  });

  it("never overwrites a scenario: an id that exists gets a suffix (S8)", async () => {
    const provider = fakeProvider(twoParts(await generated({ id: EXAMPLE })));
    const original = await workspace.read(EXAMPLE);
    const body = GenerateResponseSchema.parse(
      await (await generate(app(withProvider(provider)), REQUEST)).json(),
    );
    expect(body.created?.id).toBe(`${EXAMPLE}-2`);
    expect(await workspace.read(EXAMPLE)).toEqual(original);
  });

  it("repairs with the errors and saves what is left as a draft with errors (RF-STU-11)", async () => {
    const broken = await generated({ objectives: [] });
    const { diagram: _diagram, ...brokenText } = broken;
    const provider = fakeProvider([...twoParts(broken), ok(brokenText)]);
    const body = GenerateResponseSchema.parse(
      await (await generate(app(withProvider(provider, 1)), REQUEST)).json(),
    );
    expect(body.status).toBe("invalid");
    expect(body.repairs).toBe(1);
    expect(body.ai.calls).toBe(3);
    expect(body.issues.some((issue) => issue.severity === "error")).toBe(true);
    expect(body.created).toEqual({ id: NEW_ID, author: AUTHOR, generated: [] });
    expect((await workspace.read(NEW_ID)).toString("utf8")).toContain("status: draft");
    // The error is in the text, so only the text call repairs it.
    expect(provider.requests[2]?.prompt).toContain("objectives");
  });

  it("saves nothing when the model refuses, and says why", async () => {
    const before = await scenarioIds();
    const provider = fakeProvider([
      { ok: false, reason: "refusal", detail: "El modelo rechazó el pedido", usage },
    ]);
    const body = GenerateResponseSchema.parse(
      await (await generate(app(withProvider(provider)), REQUEST)).json(),
    );
    expect(body.status).toBe("failed");
    expect(body.created).toBeNull();
    expect(body.failure).toEqual({ reason: "refusal", message: "El modelo rechazó el pedido" });
    expect(await scenarioIds()).toEqual(before);
  });

  it("answers 502 with a message when the provider fails, and writes nothing", async () => {
    const before = await scenarioIds();
    const provider = fakeProvider([new Error("socket hang up")]);
    const response = await generate(app(withProvider(provider)), REQUEST);
    expect(response.status).toBe(502);
    const { error } = ErrorResponseSchema.parse(await response.json());
    expect(error.code).toBe("ai-error");
    expect(error.message).toBe("Falló la llamada al proveedor de IA.");
    expect(await scenarioIds()).toEqual(before);
  });
});

describe("POST /api/ai/critique", () => {
  const critique = (target: ReturnType<typeof app>, body: unknown) =>
    target.request("/api/ai/critique", {
      method: "POST",
      headers: writeHeaders(),
      body: JSON.stringify(body),
    });

  it("returns the observations on a saved scenario and changes nothing (RF-STU-12)", async () => {
    const observation = { target: "general", kind: "clarity", severity: "low", text: "Bien." };
    const provider = fakeProvider([ok({ observations: [observation] })]);
    const before = await workspace.read(EXAMPLE);
    const response = await critique(app(withProvider(provider)), { id: EXAMPLE });
    expect(response.status).toBe(200);
    expect(CritiqueResponseSchema.parse(await response.json())).toEqual({
      observations: [observation],
      failure: null,
      ai: { calls: 1, usage, cost: { known: false } },
    });
    expect(await workspace.read(EXAMPLE)).toEqual(before);
    expect(provider.requests[0]?.prompt).toContain(EXAMPLE);
  });

  it("answers 404 for a scenario that does not exist", async () => {
    const response = await critique(app(withProvider(fakeProvider([]))), { id: "no-existe" });
    expect(response.status).toBe(404);
  });

  it("answers 422 for a scenario that does not pass the schema yet", async () => {
    await writeFile(workspace.scenarioFile(EXAMPLE), "id: serverless-pdf-processing\n", "utf8");
    const provider = fakeProvider([]);
    const response = await critique(app(withProvider(provider)), { id: EXAMPLE });
    expect(response.status).toBe(422);
    expect(provider.requests).toHaveLength(0);
  });

  it("answers 503 without a provider", async () => {
    const response = await critique(app(), { id: EXAMPLE });
    expect(response.status).toBe(503);
  });
});
