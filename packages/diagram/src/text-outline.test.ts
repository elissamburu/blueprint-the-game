// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import type { DiagramNode, Edge, Group } from "@blueprint/scenario-schema";
import { describe, expect, it } from "vitest";
import { fakeServices, realScenarios } from "./testing/fixtures";
import { textOutline } from "./text-outline";

const at = { x: 0, y: 0 };
const rect = { x: 0, y: 0, w: 10, h: 10 };

const groups: Group[] = [
  { id: "cloud", kind: "aws-cloud", label: "Nube", rect, parent: null },
  { id: "vpc", kind: "vpc", label: "VPC principal", rect, parent: "cloud" },
  { id: "private", kind: "subnet-private", label: "Subred privada", rect, parent: "vpc" },
];

const slot = (id: string, role: string, group?: string): DiagramNode => ({
  id,
  type: "slot",
  role,
  position: at,
  ...(group === undefined ? {} : { group }),
  answers: [
    {
      service: "hidden-service",
      grade: "optimal",
      objectives: ["o1"],
      rationale: "r",
      references: [],
    },
  ],
  incorrect: [],
  hints: [],
});

const nodes: DiagramNode[] = [
  { id: "user", type: "actor", label: "Visitantes", icon: "user", position: at },
  { id: "front", type: "fixed", service: "s3", position: at, group: "cloud" },
  slot("api", "Atiende las llamadas.", "vpc"),
  slot("db", "Guarda los pedidos", "private"),
  slot("audit", "Registra los cambios", "cloud"),
];

const edge = (id: string, from: string, to: string, step: number, label: string): Edge => ({
  id,
  from,
  to,
  step,
  label,
  style: "sync",
});

describe("textOutline", () => {
  const edges = [
    edge("e1", "user", "front", 1, "Abre la página"),
    edge("e2", "front", "api", 2, "Pide datos"),
    edge("e3", "api", "db", 3, "Lee"),
    edge("e4", "api", "db", 3, "Escribe"),
    edge("e5", "user", "api", 4, "Vuelve a llamar"),
  ];
  const outline = textOutline({ groups, nodes, edges }, fakeServices);

  it("lists the steps in order, with parallel edges in one step and distinct routes", () => {
    expect(outline.steps.map((s) => s.step)).toEqual([1, 2, 3, 4]);
    const third = outline.steps[2]!;
    expect(third.labels).toEqual(["Lee", "Escribe"]);
    expect(third.routes).toHaveLength(1);
    expect(third.routes[0]!.from.nodeId).toBe("api");
    expect(third.routes[0]!.to.nodeId).toBe("db");
  });

  it("names nodes like the board and locates them by their groups, outermost first", () => {
    const [route] = outline.steps[2]!.routes;
    expect(route!.from).toEqual({
      nodeId: "api",
      type: "slot",
      name: "Atiende las llamadas",
      location: ["Nube", "VPC principal"],
    });
    expect(route!.to.location).toEqual(["Nube", "VPC principal", "Subred privada"]);
    expect(outline.steps[0]!.routes[0]!.from).toMatchObject({ name: "Visitantes", location: [] });
    expect(outline.steps[0]!.routes[0]!.to.name).toBe(fakeServices("s3")?.name);
  });

  it("puts every slot in the first step where it takes part, and the rest in others", () => {
    expect(outline.steps.map((s) => s.slots)).toEqual([[], ["api"], ["db"], []]);
    expect(outline.others).toEqual(["audit"]);
  });

  it("never names a hidden service", () => {
    expect(JSON.stringify(outline)).not.toContain("hidden-service");
  });

  it("survives a group cycle and an edge to an unknown node", () => {
    const cyclic: Group[] = [
      { id: "a", kind: "vpc", label: "A", rect, parent: "b" },
      { id: "b", kind: "vpc", label: "B", rect, parent: "a" },
    ];
    const result = textOutline(
      {
        groups: cyclic,
        nodes: [slot("s", "Rol", "a")],
        edges: [edge("e", "s", "ghost", 1, "Va")],
      },
      fakeServices,
    );
    expect(result.steps[0]!.routes[0]!.from.location).toEqual(["B", "A"]);
    expect(result.steps[0]!.routes[0]!.to).toMatchObject({ nodeId: "ghost", name: "ghost" });
    expect(result.steps[0]!.slots).toEqual(["s"]);
  });

  it.each(realScenarios.map((s) => [s.id, s] as const))(
    "places every slot of %s exactly once",
    (_id, scenario) => {
      const result = textOutline(scenario.diagram, fakeServices);
      const listed = [...result.steps.flatMap((s) => s.slots), ...result.others];
      const slots = scenario.diagram.nodes.filter((n) => n.type === "slot").map((n) => n.id);
      expect([...listed].sort()).toEqual([...slots].sort());
      expect(new Set(listed).size).toBe(listed.length);
    },
  );
});
