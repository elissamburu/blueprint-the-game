// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Schema of content/certifications.yaml and of the `certifications` tags of a scenario
// (RF-NAV-07, docs/03 §6). Exams and domains are copied from the official AWS exam guides.
import * as z from "zod";
import { httpsUrl, kebabId, positiveInt, text } from "./common.js";

/** Exam code as AWS publishes it, e.g. `SAA-C03`. */
export const examCode = () =>
  z
    .string()
    .regex(/^[A-Z]{3}-C\d{2}$/, {
      error: (iss) =>
        iss.input === undefined
          ? undefined
          : `${JSON.stringify(iss.input)} no es un código de examen válido (p. ej. "SAA-C03")`,
    })
    .describe("Código del examen tal como figura en su guía oficial.");

/** Pushes an issue for every value already seen earlier in `values`. */
const flagRepeated = (
  ctx: z.core.ParsePayload<unknown>,
  values: readonly unknown[],
  pathOf: (index: number) => PropertyKey[],
  message: (value: unknown) => string,
): void => {
  const seen = new Set<unknown>();
  values.forEach((value, index) => {
    if (seen.has(value)) {
      ctx.issues.push({
        code: "custom",
        input: value,
        path: pathOf(index),
        message: message(value),
      });
    }
    seen.add(value);
  });
};

export const CertificationDomainSchema = z.strictObject({
  number: positiveInt(),
  name: text().describe("Nombre del dominio tal como figura en la guía oficial (en inglés)."),
});

export const CertificationSchema = z
  .strictObject({
    exam: examCode(),
    name: text().describe("Nombre oficial del examen."),
    guideUrl: httpsUrl().describe("Página de la guía oficial del examen."),
    guidePdfUrl: httpsUrl()
      .refine((url) => (url.split(/[?#]/)[0] ?? "").endsWith(".pdf"), {
        error: "Tiene que ser el enlace al PDF de la guía oficial (termina en .pdf)",
      })
      .describe("PDF de la guía oficial del examen, publicado por AWS."),
    guideVersion: text().describe("Versión de la guía de la que salieron los dominios."),
    domains: z
      .array(CertificationDomainSchema)
      .min(1, { error: "El examen necesita al menos un dominio" }),
    route: z.array(kebabId()).describe("Ids de escenarios, en el orden de la ruta."),
  })
  .check((ctx) => {
    flagRepeated(
      ctx,
      ctx.value.domains.map((domain) => domain.number),
      (i) => ["domains", i, "number"],
      (n) => `El dominio ${String(n)} está repetido en ${ctx.value.exam}`,
    );
    flagRepeated(
      ctx,
      ctx.value.route,
      (i) => ["route", i],
      (id) => `El escenario "${String(id)}" está repetido en la ruta de ${ctx.value.exam}`,
    );
  });

export const CertificationsFileSchema = z.array(CertificationSchema).check((ctx) => {
  flagRepeated(
    ctx,
    ctx.value.map((certification) => certification.exam),
    (i) => [i, "exam"],
    (exam) => `El examen ${String(exam)} está repetido en certifications.yaml`,
  );
});

export const ScenarioCertificationTagSchema = z.strictObject({
  exam: examCode(),
  domains: z
    .array(positiveInt())
    .min(1, { error: "La etiqueta necesita al menos un dominio" })
    .describe("Números de dominio de content/certifications.yaml."),
});

export const ScenarioCertificationTagsSchema = z
  .array(ScenarioCertificationTagSchema)
  .check((ctx) => {
    flagRepeated(
      ctx,
      ctx.value.map((tag) => tag.exam),
      (i) => [i, "exam"],
      (exam) => `El examen ${String(exam)} está repetido en las etiquetas del escenario`,
    );
  })
  .describe("Dominios de exámenes de AWS relacionados con el escenario (RF-NAV-07).");

export type Certification = z.infer<typeof CertificationSchema>;
export type CertificationDomain = z.infer<typeof CertificationDomainSchema>;
export type ScenarioCertificationTag = z.infer<typeof ScenarioCertificationTagSchema>;
