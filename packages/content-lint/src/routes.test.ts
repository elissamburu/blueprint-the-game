// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { describe, expect, it } from "vitest";
import { lintCertificationRoutes } from "./routes.js";
import { certifications } from "./testing/fixtures.js";

const withRoute = (route: string[]) => [{ ...structuredClone(certifications[0]!), route }];

describe("C014 certification routes", () => {
  it("passes when every route scenario exists and is tagged", () => {
    const issues = lintCertificationRoutes(withRoute(["a"]), [
      { id: "a", certifications: [{ exam: "SAA-C03", domains: [1] }] },
    ]);
    expect(issues).toEqual([]);
  });

  it("flags a route id with no scenario", () => {
    expect(lintCertificationRoutes(withRoute(["missing"]), [])).toEqual([
      {
        code: "C014",
        severity: "error",
        message:
          'La ruta de SAA-C03 incluye el escenario "missing", que no existe en content/scenarios.',
        path: ["certifications", 0, "route", 0],
      },
    ]);
  });

  it("flags a route scenario not tagged with the exam", () => {
    const issues = lintCertificationRoutes(withRoute(["a", "b"]), [
      { id: "a", certifications: [{ exam: "SAA-C03", domains: [1] }] },
      { id: "b", certifications: [{ exam: "CLF-C02", domains: [1] }] },
    ]);
    expect(issues).toEqual([
      {
        code: "C014",
        severity: "error",
        message:
          'La ruta de SAA-C03 incluye el escenario "b", que no está etiquetado con ese examen en su campo certifications.',
        path: ["certifications", 0, "route", 1],
      },
    ]);
  });

  it("ignores a tagged scenario missing from the route", () => {
    const issues = lintCertificationRoutes(withRoute([]), [
      { id: "a", certifications: [{ exam: "SAA-C03", domains: [1] }] },
    ]);
    expect(issues).toEqual([]);
  });
});
