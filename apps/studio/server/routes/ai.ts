// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// /api/ai: the status of the AI (RF-STU-16), generating a draft (RF-STU-10, RF-STU-11) and a second
// opinion (RF-STU-12), with the tokens and the estimated cost of each request (RF-STU-17). The
// server writes its own text (S10): the request carries the use case, never YAML.
import {
  critiqueScenario,
  describeApiError,
  estimateCost,
  generateScenario,
  type ContentContext,
  type LlmProvider,
  type LlmUsage,
} from "@blueprint/ai-generator";
import { parseScenario } from "@blueprint/scenario-schema";
import { Hono, type Context } from "hono";
import { parse } from "yaml";
import type * as z from "zod";
import {
  AiStatusResponseSchema,
  CritiqueRequestSchema,
  CritiqueResponseSchema,
  GenerateRequestSchema,
  GenerateResponseSchema,
  type SharedContent,
} from "../../shared/api.js";
import type { AiService } from "../ai.js";
import type { ContentStore } from "../content-store.js";
import { StudioError } from "../errors.js";

const contentOf = ({ badges: _badges, ...shared }: SharedContent): ContentContext => shared;

const aiCalls = (provider: LlmProvider, calls: number, usage: LlmUsage) => ({
  calls,
  usage,
  cost: estimateCost(provider.kind, provider.model, usage),
});

const jsonBody = async <S extends z.ZodType>(c: Context, schema: S, shape: string) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new StudioError(400, "bad-request", "El cuerpo del pedido no es un JSON válido.");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new StudioError(400, "bad-request", `El cuerpo del pedido tiene que ser ${shape}.`);
  }
  return parsed.data;
};

/** Runs a call to the provider; an API error is a 502 with a message for the author. */
const calling = async <T>(run: () => Promise<T>): Promise<T> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof StudioError) throw error;
    throw new StudioError(502, "ai-error", describeApiError(error));
  }
};

export const aiRoutes = (store: ContentStore, ai: AiService): Hono => {
  const routes = new Hono();

  const provider = (): LlmProvider => {
    if (ai.provider === null) {
      throw new StudioError(
        503,
        "ai-unavailable",
        `${ai.problem ?? "La IA no está configurada."} Mirá apps/studio/README.md.`,
      );
    }
    return ai.provider;
  };

  routes.get("/", (c) =>
    c.json(
      AiStatusResponseSchema.parse({
        available: ai.provider !== null,
        provider: ai.provider?.kind ?? null,
        model: ai.provider?.model ?? null,
        problem: ai.provider === null ? ai.problem : null,
      }),
    ),
  );

  routes.post("/generate", async (c) => {
    const llm = provider();
    const request = await jsonBody(
      c,
      GenerateRequestSchema,
      "{ useCase, level, areas, objectives? }",
    );
    const shared = await store.readShared();
    const known = new Set(shared.areas.map((area) => area.id));
    const unknown = request.areas.filter((area) => !known.has(area));
    if (unknown.length > 0) {
      throw new StudioError(400, "bad-request", `Áreas que no existen: ${unknown.join(", ")}.`);
    }
    const author = await store.readAuthor();
    if (author === undefined) {
      throw new StudioError(
        422,
        "no-author",
        "No encontré tu usuario de GitHub en la configuración de git: configurá github.user (o user.name) para que figure como autor del borrador.",
      );
    }
    const example = await store.readExample(request.level);
    if (example === undefined) {
      throw new StudioError(
        422,
        "invalid-shared-content",
        "No hay ningún escenario sin errores en content/ para usar como ejemplo.",
      );
    }

    const content = contentOf(shared);
    const result = await calling(() =>
      generateScenario(
        {
          useCase: request.useCase,
          level: request.level,
          areas: request.areas,
          ...(request.objectives === undefined ? {} : { objectives: request.objectives }),
          author,
          example,
        },
        { provider: llm, content, maxRepair: ai.maxRepair },
      ),
    );

    const document =
      typeof result.document === "object" && result.document !== null
        ? (result.document as Record<string, unknown>)
        : null;
    // A document that is not an object has nothing to save: it is a failure too.
    const failed = result.status === "failed" || document === null;
    // The diagram keeps the positions the model chose: "Ordenar" in the editor lays it out
    // (the layout of packages/diagram runs in the browser).
    const created = failed
      ? null
      : await store.createDraft(document, typeof document.id === "string" ? document.id : "");

    return c.json(
      GenerateResponseSchema.parse({
        status: failed ? "failed" : result.status,
        created,
        issues: result.issues.map((issue) => ({
          code: issue.code,
          severity: issue.severity,
          message: issue.message,
          path: issue.path.join("."),
        })),
        repairs: result.repairs,
        failure:
          result.failure === undefined
            ? failed
              ? { reason: "invalid_json", message: "El modelo no devolvió un escenario." }
              : null
            : { reason: result.failure.reason, message: result.failure.detail },
        ai: aiCalls(llm, result.calls, result.usage),
      }),
    );
  });

  routes.post("/critique", async (c) => {
    const llm = provider();
    const { id } = await jsonBody(c, CritiqueRequestSchema, "{ id }");
    const file = await store.readScenario(id);
    const shared = await store.readShared();
    const parsed = parseScenario(parseYamlOrNull(file.yaml));
    if (!parsed.success) {
      throw new StudioError(
        422,
        "invalid-scenario",
        "La segunda opinión necesita un escenario que pase el schema: corregí los errores primero.",
      );
    }
    const result = await calling(() =>
      critiqueScenario(parsed.data, { provider: llm, content: contentOf(shared) }),
    );
    return c.json(
      CritiqueResponseSchema.parse({
        observations: result.ok ? result.observations : [],
        failure: result.ok ? null : { reason: result.reason, message: result.detail },
        ai: aiCalls(llm, 1, result.usage),
      }),
    );
  });

  return routes;
};

const parseYamlOrNull = (text: string): unknown => {
  try {
    return parse(text);
  } catch {
    return null;
  }
};
