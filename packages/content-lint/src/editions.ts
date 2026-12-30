// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// C016 and C017 on content/editions.yaml (RF-NAV-09): the route of an edition only lists existing
// scenarios, and its copy, which the player reads before playing, names none of their answers.
// They need every scenario, so content:validate runs them once. Pure: no IO.
import type { Edition, Scenario, Service } from "@blueprint/scenario-schema";
import { answerLeaks } from "./rules/l005-leaks.js";
import type { Issue, IssuePath } from "./types.js";

const visibleTexts = (edition: Edition): { path: IssuePath; text: string }[] => [
  { path: ["title"], text: edition.title },
  { path: ["summary"], text: edition.summary },
  { path: ["intro"], text: edition.intro },
  ...edition.sources.map((source, i) => ({ path: ["sources", i, "title"], text: source.title })),
  ...(edition.watch ?? []).flatMap((item, i) => [
    { path: ["watch", i, "title"], text: item.title },
    { path: ["watch", i, "note"], text: item.note },
  ]),
];

export const lintEditions = (
  editions: readonly Edition[],
  scenarios: readonly Scenario[],
  servicesById: ReadonlyMap<string, Service>,
): Issue[] => {
  const byId = new Map(scenarios.map((scenario) => [scenario.id, scenario]));
  return editions.flatMap((edition, e) => {
    const missing = edition.route.flatMap((id, k): Issue[] =>
      byId.has(id)
        ? []
        : [
            {
              code: "C016",
              severity: "error",
              message: `La edición "${edition.id}" incluye el escenario "${id}", que no existe en content/scenarios.`,
              path: ["editions", e, "route", k],
            },
          ],
    );
    const listed = edition.route.flatMap((id) => byId.get(id) ?? []);
    const leaks = visibleTexts(edition).flatMap(({ path, text }) =>
      listed.flatMap((scenario) =>
        answerLeaks(scenario, servicesById, text).map((match): Issue => ({
          code: "C017",
          severity: "error",
          message: `El texto nombra "${match}", respuesta del escenario "${scenario.id}". Reformulalo sin nombrar el servicio.`,
          path: ["editions", e, ...path],
        })),
      ),
    );
    return [...missing, ...leaks];
  });
};
