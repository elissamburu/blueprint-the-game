// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Schema of content/editions.yaml (RF-NAV-09, ADR-0032, docs/03 §6): themed groups of scenarios.
// Scenarios carry no edition tag: which ones belong to an edition is only said here.
import * as z from "zod";
import { flagRepeated, httpsUrl, kebabId, MAX_LENGTH, text } from "./common.js";

export const EditionSourceSchema = z.strictObject({
  title: text(160),
  url: httpsUrl(),
});

export const EditionWatchItemSchema = z.strictObject({
  title: text(MAX_LENGTH.title),
  note: text(300),
  url: httpsUrl(),
});

export const EditionSchema = z
  .strictObject({
    id: kebabId(),
    title: text(MAX_LENGTH.title),
    summary: text(MAX_LENGTH.summary).describe("Texto de la tarjeta."),
    intro: text(1200).describe("Presentación en la página de la edición, sin formato."),
    updatedAt: z.iso
      .date({
        error: (iss) =>
          iss.input === undefined
            ? undefined
            : "Tiene que ser una fecha AAAA-MM-DD, entre comillas",
      })
      .describe("Última revisión del contenido de la edición."),
    sources: z
      .array(EditionSourceSchema)
      .min(1, { error: "La edición necesita al menos una fuente" }),
    watch: z
      .array(EditionWatchItemSchema)
      .min(1, { error: "Si no hay anuncios para seguir, sacá el campo" })
      .optional()
      .describe("Anuncios en preview para seguir de cerca; nunca son respuestas."),
    route: z
      .array(kebabId())
      .min(1, { error: "La edición necesita al menos un escenario" })
      .describe("Ids de escenarios, en el orden sugerido."),
  })
  .check((ctx) => {
    flagRepeated(
      ctx,
      ctx.value.route,
      (i) => ["route", i],
      (id) => `El escenario "${String(id)}" está repetido en la edición "${ctx.value.id}"`,
    );
  });

export const EditionsFileSchema = z.array(EditionSchema).check((ctx) => {
  flagRepeated(
    ctx,
    ctx.value.map((edition) => edition.id),
    (i) => [i, "id"],
    (id) => `La edición "${String(id)}" está repetida en editions.yaml`,
  );
});

export type Edition = z.infer<typeof EditionSchema>;
