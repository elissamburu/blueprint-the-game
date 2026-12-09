// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import type { Issue, Rule } from "../types.js";

export const l023: Rule = {
  code: "L023",
  description:
    "Cada examen y dominio de las etiquetas certifications existe en certifications.yaml.",
  check: ({ scenario, certifications }) => {
    const domainsByExam = new Map(
      certifications.map((c) => [c.exam, new Set(c.domains.map((d) => d.number))]),
    );
    return (scenario.certifications ?? []).flatMap((tag, i): Issue[] => {
      const domains = domainsByExam.get(tag.exam);
      if (domains === undefined) {
        return [
          {
            code: "L023",
            severity: "error",
            message: `El escenario está etiquetado con el examen "${tag.exam}", que no existe en certifications.yaml.`,
            path: ["certifications", i, "exam"],
          },
        ];
      }
      return tag.domains.flatMap((domain, j): Issue[] =>
        domains.has(domain)
          ? []
          : [
              {
                code: "L023",
                severity: "error",
                message: `El examen "${tag.exam}" no tiene un dominio ${domain} en certifications.yaml.`,
                path: ["certifications", i, "domains", j],
              },
            ],
      );
    });
  },
};
