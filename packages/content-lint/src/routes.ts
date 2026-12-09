// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// C014: the route of each certification only lists scenarios that exist and are tagged with that
// exam (RF-NAV-07). Needs every scenario, so content:validate runs it once. Pure: no IO.
import type { Certification, Scenario } from "@blueprint/scenario-schema";
import type { Issue } from "./types.js";

export const lintCertificationRoutes = (
  certifications: readonly Certification[],
  scenarios: readonly Pick<Scenario, "id" | "certifications">[],
): Issue[] => {
  const byId = new Map(scenarios.map((scenario) => [scenario.id, scenario]));
  return certifications.flatMap((certification, c) =>
    certification.route.flatMap((id, k): Issue[] => {
      const scenario = byId.get(id);
      const problem =
        scenario === undefined
          ? "que no existe en content/scenarios"
          : (scenario.certifications ?? []).some((tag) => tag.exam === certification.exam)
            ? undefined
            : "que no está etiquetado con ese examen en su campo certifications";
      return problem === undefined
        ? []
        : [
            {
              code: "C014",
              severity: "error",
              message: `La ruta de ${certification.exam} incluye el escenario "${id}", ${problem}.`,
              path: ["certifications", c, "route", k],
            },
          ];
    }),
  );
};
