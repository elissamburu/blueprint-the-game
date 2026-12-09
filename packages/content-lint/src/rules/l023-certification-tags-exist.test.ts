// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { describe, expect, it } from "vitest";
import { runRule } from "../testing/fixtures.js";
import { l023 } from "./l023-certification-tags-exist.js";

describe("L023 certification tags exist", () => {
  it("passes without tags", () => {
    expect(runRule(l023)).toEqual([]);
  });

  it("passes with a known exam and domains", () => {
    const issues = runRule(l023, (scenario) => {
      scenario.certifications = [{ exam: "SAA-C03", domains: [1, 4] }];
    });
    expect(issues).toEqual([]);
  });

  it("flags an unknown exam", () => {
    const issues = runRule(l023, (scenario) => {
      scenario.certifications = [
        { exam: "SAA-C03", domains: [1] },
        { exam: "DVA-C02", domains: [1] },
      ];
    });
    expect(issues).toEqual([
      {
        code: "L023",
        severity: "error",
        message:
          'El escenario está etiquetado con el examen "DVA-C02", que no existe en certifications.yaml.',
        path: ["certifications", 1, "exam"],
      },
    ]);
  });

  it("flags an unknown domain", () => {
    const issues = runRule(l023, (scenario) => {
      scenario.certifications = [{ exam: "SAA-C03", domains: [2, 7] }];
    });
    expect(issues).toEqual([
      {
        code: "L023",
        severity: "error",
        message: 'El examen "SAA-C03" no tiene un dominio 7 en certifications.yaml.',
        path: ["certifications", 0, "domains", 1],
      },
    ]);
  });
});
