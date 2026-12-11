// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { textOutline } from "@blueprint/diagram";
import {
  applyCommand,
  buildPalette,
  slotNumbers,
  type Command,
  type CommandOutcome,
  type SessionState,
} from "@blueprint/game-engine";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createServiceLookup } from "./board";
import { TextMode, type TextFocusRequest, type TextFocusTarget } from "./TextMode";
import { bundle, newSession, pdfScenario, services, slotOf } from "./testing/game-fixture";

afterEach(cleanup);

const scenario = pdfScenario;
const outline = textOutline(
  scenario.diagram,
  createServiceLookup(bundle.catalog.services, () => ""),
);
const palette = buildPalette(scenario, {
  catalog: bundle.catalog.services,
  categories: bundle.catalog.categories,
  confusionGroups: bundle.catalog.confusionGroups,
  rules: bundle.rules,
});

/** TextMode over a real session: every command goes through game-engine. */
function Harness({ onSolution }: { onSolution: (slotId: string) => void }) {
  const [session, setSession] = useState<SessionState>(() => newSession(scenario));
  const [focus, setFocus] = useState<TextFocusRequest | null>(null);
  // Like GameScreen: the focus request outlives the text mode, which unmounts when switched off.
  const [shown, setShown] = useState(true);
  const run = useCallback(
    (cmds: readonly Command[]): CommandOutcome | null => {
      let state = session;
      let last: CommandOutcome | null = null;
      for (const command of cmds) {
        const result = applyCommand(state, command);
        state = result.state;
        last = result.outcome;
      }
      setSession(state);
      return last;
    },
    [session],
  );
  return (
    <>
      <button type="button" onClick={() => setShown((value) => !value)}>
        Alternar modo texto
      </button>
      <button type="button" onClick={() => setSession(newSession(scenario))}>
        Reiniciar
      </button>
      {shown && (
        <TextMode
          scenario={scenario}
          session={session}
          outline={outline}
          numbers={slotNumbers(scenario)}
          paletteServices={palette.services}
          catalog={services}
          categories={bundle.catalog.categories}
          plainNames={false}
          hintCost={bundle.rules.scoring.hintCost}
          run={run}
          revealHint={(slotId) => run([{ type: "useHint", slotId }])}
          onSolution={onSolution}
          focusRequest={focus}
          requestFocus={(slotId: string, target: TextFocusTarget) =>
            setFocus((previous) => ({ slotId, target, key: (previous?.key ?? 0) + 1 }))
          }
        />
      )}
    </>
  );
}

const setup = () => {
  const onSolution = vi.fn();
  render(<Harness onSolution={onSolution} />);
  return { onSolution, user: userEvent.setup() };
};

const slotGroup = (number: number) =>
  screen.getByRole("group", { name: new RegExp(`^Casillero ${number}:`) });

describe("TextMode", () => {
  it("shows the case, the steps in order and every slot once, as a group with its role", () => {
    setup();
    expect(screen.getByRole("heading", { level: 2, name: "El caso" })).toBeTruthy();
    const steps = screen.getByRole("heading", { level: 2, name: "Pasos del flujo" });
    const list = steps.parentElement?.querySelector("ol");
    expect(list?.children).toHaveLength(outline.steps.length);
    const role = slotOf(scenario, "api-entry").role.replace(/\.$/, "");
    expect(screen.getByRole("group", { name: `Casillero 1: ${role}` })).toBe(slotGroup(1));
    expect(document.querySelectorAll("[data-text-slot]")).toHaveLength(
      scenario.diagram.nodes.filter((n) => n.type === "slot").length,
    );
  });

  it("never names a hidden service before it is placed", () => {
    setup();
    const root = document.querySelector("[data-slot=text-mode]")?.cloneNode(true);
    if (!(root instanceof HTMLElement)) throw new Error("no text mode");
    // The selects list the whole palette on purpose; everything else must not give answers away.
    for (const select of root.querySelectorAll("select")) select.remove();
    const visible = new Set(
      scenario.diagram.nodes.flatMap((n) => (n.type === "fixed" ? [n.service] : [])),
    );
    const hidden = scenario.diagram.nodes
      .flatMap((n) => (n.type === "slot" ? n.answers.map((a) => a.service) : []))
      .filter((id) => !visible.has(id));
    for (const id of hidden) {
      const name = services.get(id)?.name;
      if (name !== undefined) expect(root.textContent).not.toContain(name);
    }
  });

  it("links a slot from the later steps to its controls", () => {
    setup();
    const links = screen.getAllByRole("link", { name: /^Casillero \d+:/ });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      const target = document.querySelector(link.getAttribute("href") ?? "#none");
      expect(target?.tagName).toBe("FIELDSET");
    }
  });

  it("places with the select and Colocar, shows the result in the slot and focuses its title", async () => {
    const { user } = setup();
    const group = slotGroup(1);
    await user.selectOptions(within(group).getByLabelText("Servicio"), "alb");
    await user.click(within(group).getByRole("button", { name: "Colocar, casillero 1" }));
    const title = within(group).getByRole("heading", { level: 4 });
    expect(title.textContent).toMatch(/Aceptable/);
    expect(document.activeElement).toBe(title);
    expect(within(group).getByText(/cargo por hora/)).toBeTruthy();

    // Orange: keep it, and the select goes away until "Probar otra".
    await user.click(within(group).getByRole("button", { name: "Me quedo con esta" }));
    expect(within(group).queryByLabelText("Servicio")).toBeNull();
    expect(document.activeElement).toBe(within(group).getByRole("heading", { level: 4 }));
    await user.click(within(group).getByRole("button", { name: "Probar otra" }));
    expect(within(group).queryByRole("heading", { level: 4 })).toBeNull();
    expect(document.activeElement).toBe(within(group).getByLabelText("Servicio"));

    // Green: the slot is locked.
    await user.selectOptions(within(group).getByLabelText("Servicio"), "apigateway");
    await user.click(within(group).getByRole("button", { name: "Colocar, casillero 1" }));
    expect(within(group).getByRole("heading", { level: 4 }).textContent).toMatch(/Óptimo/);
    expect(within(group).queryByLabelText("Servicio")).toBeNull();
    expect(within(group).queryByRole("button", { name: /Ver solución/ })).toBeNull();
  });

  it("asks for a service before placing", async () => {
    const { user } = setup();
    const group = slotGroup(1);
    await user.click(within(group).getByRole("button", { name: "Colocar, casillero 1" }));
    const select = within(group).getByLabelText("Servicio");
    expect(document.activeElement).toBe(select);
    const error = document.getElementById(select.getAttribute("aria-describedby") ?? "");
    expect(error?.textContent).toBe("Elegí un servicio de la lista antes de colocarlo.");
    expect(select.getAttribute("aria-invalid")).toBe("true");
  });

  it("reveals the hints in a list inside the slot, then says there are no more", async () => {
    const { user } = setup();
    const group = slotGroup(1);
    const node = slotOf(scenario, "api-entry");
    await user.click(within(group).getByRole("button", { name: /^Ver pista .*, casillero 1$/ }));
    const hints = within(group).getByRole("list", { name: "Pistas" });
    expect(within(hints).getAllByRole("listitem")).toHaveLength(1);
    await user.click(
      within(group).getByRole("button", { name: /^Ver otra pista .*, casillero 1$/ }),
    );
    expect(within(hints).getAllByRole("listitem")).toHaveLength(node.hints.length);
    expect(within(group).getByText("Sin más pistas")).toBeTruthy();
    // The button went away with the last hint: the focus stays in the slot, not on the page.
    expect(document.activeElement).toBe(within(group).getByLabelText("Servicio"));
  });

  it("does not move the focus to an old request when the text mode comes back", async () => {
    const { user } = setup();
    const group = slotGroup(1);
    await user.selectOptions(within(group).getByLabelText("Servicio"), "alb");
    await user.click(within(group).getByRole("button", { name: "Colocar, casillero 1" }));
    const toggle = screen.getByRole("button", { name: "Alternar modo texto" });
    await user.click(toggle);
    await user.click(toggle);
    expect(document.activeElement).toBe(toggle);
  });

  it("empties the select of a slot after a restart", async () => {
    const { user } = setup();
    await user.selectOptions(within(slotGroup(1)).getByLabelText("Servicio"), "alb");
    await user.click(within(slotGroup(1)).getByRole("button", { name: "Colocar, casillero 1" }));
    await user.click(screen.getByRole("button", { name: "Reiniciar" }));
    const select = within(slotGroup(1)).getByLabelText<HTMLSelectElement>("Servicio");
    expect(select.value).toBe("");
  });

  it("offers Ver solución per slot through the notice of the screen", async () => {
    const { user, onSolution } = setup();
    await user.click(
      within(slotGroup(2)).getByRole("button", { name: "Ver solución, casillero 2" }),
    );
    expect(onSolution).toHaveBeenCalledWith("url-signer");
  });

  it("names every option like the palette and marks the services in use", async () => {
    const { user } = setup();
    await user.selectOptions(within(slotGroup(1)).getByLabelText("Servicio"), "alb");
    await act(async () => {
      await user.click(within(slotGroup(1)).getByRole("button", { name: "Colocar, casillero 1" }));
    });
    const select = within(slotGroup(2)).getByLabelText("Servicio");
    const options = within(select).getAllByRole("option");
    expect(options[0]?.textContent).toBe("Elegí un servicio");
    expect(options.map((o) => o.textContent)).toContain(
      `${services.get("alb")?.name ?? ""} (en uso)`,
    );
    expect(select.querySelectorAll("optgroup").length).toBeGreaterThan(0);
  });
});
