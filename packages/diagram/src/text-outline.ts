// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Outline of the text mode (ADR-0022, RF-PLAY-19): the diagram as an ordered list of steps. Each
// step lists its routes (origin → destination) with the location of every node (the groups that
// contain it, outermost first), and the slots that appear for the first time in it: the text mode
// puts the controls of a slot there and links to them from later steps. Slots without edges go to
// "Otros componentes". Pure: no React nor DOM. Nodes are named as in the steps of the board
// (`nodeName`): never by the hidden service of a slot (RF-PLAY-02).
import type { DiagramNode, Edge, Group } from "@blueprint/scenario-schema";
import { flowSteps, nodeName } from "./steps";
import type { ServiceLookup } from "./types";

export interface OutlineNode {
  nodeId: string;
  type: DiagramNode["type"];
  /** Actor or external label, fixed service, or slot role (see `nodeName`). */
  name: string;
  /** Labels of the groups that contain the node, outermost first. */
  location: readonly string[];
}

export interface OutlineRoute {
  from: OutlineNode;
  to: OutlineNode;
}

export interface OutlineStep {
  step: number;
  /** Distinct labels of the step, in diagram order. */
  labels: readonly string[];
  /** Distinct descriptions of the step, in diagram order. */
  descriptions: readonly string[];
  /** Distinct routes (by node), in diagram order. */
  routes: readonly OutlineRoute[];
  /** Slots whose first route is in this step, in route order (origin before destination). */
  slots: readonly string[];
}

export interface TextOutline {
  steps: readonly OutlineStep[];
  /** Slots that take part in no edge, in diagram order: "Otros componentes". */
  others: readonly string[];
}

/** Labels of the groups that contain a group, outermost first (cycles are cut). */
const groupPath = (groupId: string | undefined, groups: ReadonlyMap<string, Group>): string[] => {
  const path: string[] = [];
  const seen = new Set<string>();
  let current = groupId === undefined ? undefined : groups.get(groupId);
  while (current !== undefined && !seen.has(current.id)) {
    seen.add(current.id);
    path.unshift(current.label);
    current = current.parent == null ? undefined : groups.get(current.parent);
  }
  return path;
};

export const textOutline = (
  diagram: { groups?: readonly Group[]; nodes: readonly DiagramNode[]; edges: readonly Edge[] },
  services: ServiceLookup,
): TextOutline => {
  const groups = new Map((diagram.groups ?? []).map((g) => [g.id, g]));
  const nodes = new Map<string, OutlineNode>(
    diagram.nodes.map((node) => [
      node.id,
      {
        nodeId: node.id,
        type: node.type,
        name: nodeName(node, services),
        location: groupPath(node.group, groups),
      },
    ]),
  );
  const nodeOf = (id: string): OutlineNode =>
    nodes.get(id) ?? { nodeId: id, type: "external", name: id, location: [] };
  const edges = new Map(diagram.edges.map((e) => [e.id, e]));

  const placed = new Set<string>();
  const steps = flowSteps(diagram.edges).map((flow): OutlineStep => {
    const routes = new Map<string, OutlineRoute>();
    for (const id of flow.edgeIds) {
      const edge = edges.get(id);
      if (edge === undefined) continue;
      routes.set(`${edge.from}\u0000${edge.to}`, { from: nodeOf(edge.from), to: nodeOf(edge.to) });
    }
    const slots: string[] = [];
    for (const route of routes.values()) {
      for (const node of [route.from, route.to]) {
        if (node.type !== "slot" || placed.has(node.nodeId)) continue;
        placed.add(node.nodeId);
        slots.push(node.nodeId);
      }
    }
    return {
      step: flow.step,
      labels: flow.labels,
      descriptions: flow.descriptions,
      routes: [...routes.values()],
      slots,
    };
  });

  const others = diagram.nodes
    .filter((node) => node.type === "slot" && !placed.has(node.id))
    .map((node) => node.id);
  return { steps, others };
};
