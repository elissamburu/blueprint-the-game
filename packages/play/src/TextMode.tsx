// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Text mode (RF-PLAY-19, ADR-0022): the scenario as headings, lists and form controls instead of the
// board and the palette, for screen readers and for magnifiers or a large zoom. The case and its
// objectives, then the flow as an ordered list of steps (packages/diagram `textOutline`); every slot
// is a fieldset in the first step where it takes part, with a native select of the palette and
// "Colocar", its hints, "Ver solución" and its result. It is one more adapter (ADR-0008): every
// control dispatches the commands of game-engine through the controller, which decides nothing
// here either. After "Colocar", "Me quedo con esta" or "Probar otra" the focus goes to what changed
// (the result, or the select), so those are not announced again in the live region. Everything is
// in rem and wraps: no horizontal scroll at 320 px (1.4.10).
import type { OutlineNode, OutlineRoute, TextOutline } from "@blueprint/diagram";
import {
  canApply,
  commands,
  revealedHints,
  slotNodes,
  slotStatus,
  type Command,
  type CommandOutcome,
  type SessionState,
} from "@blueprint/game-engine";
import type { Category, Scenario, Service } from "@blueprint/scenario-schema";
import { Button } from "@blueprint/ui/components/button";
import { cn } from "@blueprint/ui/lib/utils";
import { CircleHelpIcon, EyeIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CaseContext, CaseObjectives } from "./CaseContent";
import { cardAccessibleName } from "./catalog-entry";
import { SlotFeedbackContent, statusStyle } from "./FeedbackCard";
import { groupPalette } from "./palette-groups";

/** Where the focus goes inside a slot of the text mode. */
export type TextFocusTarget = "result" | "select" | "hint" | "solution";

export interface TextFocusRequest {
  slotId: string;
  target: TextFocusTarget;
  /** Changes on every request, so the same target can be asked for twice. */
  key: number;
}

export interface TextModeProps {
  scenario: Scenario;
  session: SessionState;
  outline: TextOutline;
  /** Number of every slot (game-engine `slotNumbers`). */
  numbers: ReadonlyMap<string, number>;
  /** Services of the palette, in palette order (game-engine `buildPalette`). */
  paletteServices: readonly string[];
  catalog: ReadonlyMap<string, Service>;
  categories: readonly Pick<Category, "id" | "name">[];
  /** Level 0: options named «nombre simple (nombre real)» (RF-PAL-06). */
  plainNames: boolean;
  /** Points each hint costs (`scoring.hintCost`). */
  hintCost: number;
  /** Runs the commands of a control whose result takes the focus (see the controller). */
  run: (cmds: readonly Command[]) => CommandOutcome | null;
  revealHint: (slotId: string) => void;
  /** Opens the notice of "Ver solución" for a slot (RF-PLAY-14). */
  onSolution: (slotId: string) => void;
  focusRequest: TextFocusRequest | null;
  requestFocus: (slotId: string, target: TextFocusTarget) => void;
}

/** Id of the fieldset of a slot, the target of the links from later steps. */
const slotAnchor = (slotId: string) => `text-slot-${slotId}`;

const FOCUS_ORDER: Record<TextFocusTarget, readonly TextFocusTarget[]> = {
  result: ["result", "select"],
  select: ["select", "result"],
  hint: ["hint", "result", "select"],
  solution: ["solution", "result", "select"],
};

export function TextMode({
  scenario,
  session,
  outline,
  numbers,
  paletteServices,
  catalog,
  categories,
  plainNames,
  hintCost,
  run,
  revealHint,
  onSolution,
  focusRequest,
  requestFocus,
}: TextModeProps) {
  const { t } = useTranslation("play");
  const titleId = useId();
  const rootRef = useRef<HTMLElement>(null);
  const nodes = new Map(slotNodes(scenario).map((n) => [n.id, n]));

  // The focus lands after the render that shows what changed (the result appears or goes away).
  // The request outlives the text mode: one already there when it mounts (switched back on, or
  // after a restart) was handled before and is not replayed.
  const handledKey = useRef(focusRequest?.key);
  useEffect(() => {
    if (focusRequest === null || focusRequest.key === handledKey.current) return;
    handledKey.current = focusRequest.key;
    const slot = rootRef.current?.querySelector<HTMLElement>(
      `[data-text-slot="${focusRequest.slotId}"]`,
    );
    if (slot === null || slot === undefined) return;
    for (const target of FOCUS_ORDER[focusRequest.target]) {
      const element = slot.querySelector<HTMLElement>(`[data-text-focus="${target}"]`);
      if (element !== null) {
        element.focus();
        return;
      }
    }
    slot.focus();
  }, [focusRequest]);

  const slotName = (slotId: string) =>
    t("text.slot", {
      number: numbers.get(slotId) ?? 0,
      role: (nodes.get(slotId)?.role ?? slotId).trim().replace(/\.+$/, ""),
    });

  const renderSlot = (slotId: string) => (
    <TextSlot
      key={slotId}
      slotId={slotId}
      number={numbers.get(slotId) ?? 0}
      name={slotName(slotId)}
      location={locationOf(outline, slotId)}
      session={session}
      paletteServices={paletteServices}
      catalog={catalog}
      categories={categories}
      plainNames={plainNames}
      hintCost={hintCost}
      run={run}
      revealHint={revealHint}
      onSolution={onSolution}
      requestFocus={requestFocus}
    />
  );

  const nodeText = (node: OutlineNode, introduced: ReadonlySet<string>): ReactNode => {
    if (node.type !== "slot") return node.name;
    const name = slotName(node.nodeId);
    // A slot introduced in this very step has its controls right below; later, a link to them.
    return introduced.has(node.nodeId) ? (
      name
    ) : (
      <a
        href={`#${slotAnchor(node.nodeId)}`}
        className="font-semibold text-primary underline underline-offset-4"
        onClick={(event) => {
          event.preventDefault();
          requestFocus(node.nodeId, "result");
          document.getElementById(slotAnchor(node.nodeId))?.scrollIntoView({ block: "start" });
        }}
      >
        {name}
      </a>
    );
  };

  const routeText = (route: OutlineRoute, introduced: ReadonlySet<string>) => (
    <>
      {nodeText(route.from, introduced)}
      {route.from.location.length > 0 && (
        <span className="text-muted-foreground">
          {" "}
          {t("text.location", { location: route.from.location.join(" › ") })}
        </span>
      )}
      {" → "}
      {nodeText(route.to, introduced)}
      {route.to.location.length > 0 && (
        <span className="text-muted-foreground">
          {" "}
          {t("text.location", { location: route.to.location.join(" › ") })}
        </span>
      )}
    </>
  );

  return (
    <section
      ref={rootRef}
      aria-labelledby={titleId}
      data-slot="text-mode"
      className="min-h-0 flex-1 overflow-y-auto bg-background"
    >
      <div className="mx-auto flex max-w-[52rem] flex-col gap-8 px-4 py-6 break-words">
        <h2
          id={titleId}
          tabIndex={-1}
          data-text-title=""
          className="text-xl font-bold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {t("text.title")}
        </h2>
        <section aria-labelledby={`${titleId}-case`} className="flex flex-col gap-4">
          <h2 id={`${titleId}-case`} className="text-lg font-bold">
            {t("case.kicker")}
          </h2>
          <CaseContext scenario={scenario} />
          <CaseObjectives scenario={scenario} className="flex flex-col gap-4" />
        </section>
        <section aria-labelledby={`${titleId}-flow`} className="flex flex-col gap-4">
          <h2 id={`${titleId}-flow`} className="text-lg font-bold">
            {t("case.steps")}
          </h2>
          <ol className="flex flex-col gap-6">
            {outline.steps.map((step) => {
              const introduced = new Set(step.slots);
              return (
                <li key={step.step} className="flex flex-col gap-3">
                  <h3 className="text-base font-bold">
                    {t("text.step", { step: step.step, labels: step.labels.join(" / ") })}
                  </h3>
                  {step.descriptions.map((description) => (
                    <p key={description} className="text-base text-muted-foreground">
                      {description}
                    </p>
                  ))}
                  <ul aria-label={t("text.routes")} className="flex flex-col gap-1 text-base">
                    {step.routes.map((route) => (
                      <li key={`${route.from.nodeId}\u0000${route.to.nodeId}`}>
                        {routeText(route, introduced)}
                      </li>
                    ))}
                  </ul>
                  {step.slots.map(renderSlot)}
                </li>
              );
            })}
          </ol>
        </section>
        {outline.others.length > 0 && (
          <section aria-labelledby={`${titleId}-others`} className="flex flex-col gap-4">
            <h2 id={`${titleId}-others`} className="text-lg font-bold">
              {t("text.others")}
            </h2>
            {outline.others.map(renderSlot)}
          </section>
        )}
      </div>
    </section>
  );
}

/** Groups that contain a slot, from the first route where it appears. */
const locationOf = (outline: TextOutline, slotId: string): readonly string[] => {
  for (const step of outline.steps) {
    for (const route of step.routes) {
      if (route.from.nodeId === slotId) return route.from.location;
      if (route.to.nodeId === slotId) return route.to.location;
    }
  }
  return [];
};

interface TextSlotProps {
  slotId: string;
  number: number;
  name: string;
  location: readonly string[];
  session: SessionState;
  paletteServices: readonly string[];
  catalog: ReadonlyMap<string, Service>;
  categories: readonly Pick<Category, "id" | "name">[];
  plainNames: boolean;
  hintCost: number;
  run: TextModeProps["run"];
  revealHint: TextModeProps["revealHint"];
  onSolution: TextModeProps["onSolution"];
  requestFocus: TextModeProps["requestFocus"];
}

function TextSlot({
  slotId,
  number,
  name,
  location,
  session,
  paletteServices,
  catalog,
  categories,
  plainNames,
  hintCost,
  run,
  revealHint,
  onSolution,
  requestFocus,
}: TextSlotProps) {
  const { t } = useTranslation("play");
  const id = useId();
  const [choice, setChoice] = useState("");
  const [missing, setMissing] = useState(false);
  const slot = session.slots.find((s) => s.slotId === slotId);
  const node = slotNodes(session.scenario).find((n) => n.id === slotId);
  const status = slot === undefined ? null : slotStatus(slot);
  // A slot that goes back to empty ("Probar otra" or a restart) starts with an empty select: the
  // service picked before is not placed again by one press of "Colocar".
  const [previousStatus, setPreviousStatus] = useState(status);
  if (status !== previousStatus) {
    setPreviousStatus(status);
    if (status === "empty") {
      setChoice("");
      setMissing(false);
    }
  }
  if (slot === undefined || node === undefined || status === null) return null;

  // The select is offered while a placement would be accepted (empty, red or orange not kept).
  const open =
    !session.completed && (status === "empty" || status === "incorrect" || status === "acceptable");
  const placed = new Set(session.slots.flatMap((s) => (s.placed === null ? [] : [s.placed])));
  const groups = groupPalette(paletteServices, catalog, categories);
  const hints = revealedHints(session, slotId);
  const canHint = canApply(session, commands.useHint(slotId));
  const canReveal = canApply(session, commands.revealSolution(slotId));
  const style = status === "empty" ? null : statusStyle(status);
  const ResultIcon = style?.icon;

  const place = () => {
    if (choice === "") {
      setMissing(true);
      requestFocus(slotId, "select");
      return;
    }
    setMissing(false);
    const outcome = run([commands.placeService(slotId, choice)]);
    if (outcome?.type === "servicePlaced") requestFocus(slotId, "result");
  };

  const accept = () => {
    if (run([commands.acceptAcceptable(slotId)])?.type === "acceptableAccepted") {
      requestFocus(slotId, "result");
    }
  };

  const retry = () => {
    if (run([commands.clearSlot(slotId)])?.type === "slotCleared") {
      requestFocus(slotId, "select");
    }
  };

  // Visible text first (WCAG 2.5.3), then the slot, so every button of the page has its own name.
  const named = (label: string) => t("hints.buttonName", { label, number });
  const hintLabel =
    hints.length === 0
      ? t("hints.reveal", { cost: hintCost })
      : t("hints.another", { cost: hintCost });
  const selectId = `${id}-select`;
  const errorId = `${id}-error`;
  return (
    <fieldset
      id={slotAnchor(slotId)}
      data-text-slot={slotId}
      data-status={status}
      tabIndex={-1}
      className="flex min-w-0 flex-col gap-3 rounded-lg border-2 border-slot-border bg-card p-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <legend className="px-1 text-base font-bold">{name}</legend>
      {location.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {t("text.slotLocation", { location: location.join(" › ") })}
        </p>
      )}
      {open && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex min-w-0 flex-[1_1_16rem] flex-col gap-1">
            <label htmlFor={selectId} className="text-sm font-semibold">
              {t("text.service")}
            </label>
            <select
              id={selectId}
              data-text-focus="select"
              value={choice}
              aria-invalid={missing || undefined}
              aria-describedby={missing ? errorId : undefined}
              onChange={(event) => {
                setChoice(event.target.value);
                setMissing(false);
              }}
              className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-2 text-base"
            >
              <option value="">{t("text.choose")}</option>
              {groups.map((group) => (
                <optgroup key={group.category.id} label={group.category.name}>
                  {group.services.map((service) => {
                    const label = cardAccessibleName(service, plainNames);
                    return (
                      <option key={service.id} value={service.id}>
                        {placed.has(service.id)
                          ? t("palette.placedName", { service: label })
                          : label}
                      </option>
                    );
                  })}
                </optgroup>
              ))}
            </select>
          </div>
          <Button className="text-base" aria-label={named(t("text.place"))} onClick={place}>
            {t("text.place")}
          </Button>
          {missing && (
            <p id={errorId} className="basis-full text-sm font-semibold text-destructive">
              {t("text.missing")}
            </p>
          )}
        </div>
      )}
      {node.hints.length > 0 && (hints.length > 0 || canHint) && (
        <div className="flex flex-col gap-2">
          {hints.length > 0 && (
            <ol aria-label={t("text.hints")} className="flex flex-col gap-1 text-base">
              {hints.map((hint, index) => (
                <li key={index}>
                  <strong>{t("hints.number", { number: index + 1 })}</strong> {hint}
                </li>
              ))}
            </ol>
          )}
          {canHint ? (
            <Button
              variant="outline"
              className="self-start text-base"
              data-text-focus="hint"
              aria-label={named(hintLabel)}
              onClick={() => {
                revealHint(slotId);
                // With the last hint the button goes away: the focus stays in the slot.
                requestFocus(slotId, "hint");
              }}
            >
              <CircleHelpIcon aria-hidden />
              {hintLabel}
            </Button>
          ) : (
            hints.length === node.hints.length && (
              <p className="text-sm text-muted-foreground">{t("hints.none")}</p>
            )
          )}
        </div>
      )}
      {canReveal && (
        <Button
          variant="outline"
          className="self-start text-base"
          data-text-focus="solution"
          aria-label={named(t("text.solution"))}
          onClick={() => onSolution(slotId)}
        >
          <EyeIcon aria-hidden />
          {t("text.solution")}
        </Button>
      )}
      {style !== null && ResultIcon !== undefined && (
        <div
          role="group"
          aria-labelledby={`${id}-result`}
          data-text-result=""
          className={cn("rounded-md border border-t-[3px] p-3", style.panel)}
        >
          <SlotFeedbackContent
            session={session}
            slotId={slotId}
            services={catalog}
            titleId={`${id}-result`}
            heading="h4"
            focusableTitle
            icon={<ResultIcon aria-hidden className={cn("size-5 shrink-0", style.text)} />}
            actions={
              status === "acceptable" ? (
                <Button size="sm" className="text-sm" onClick={accept}>
                  {t("feedback.accept")}
                </Button>
              ) : status === "accepted" ? (
                <Button size="sm" variant="outline" className="text-sm" onClick={retry}>
                  {t("feedback.retry")}
                </Button>
              ) : undefined
            }
          />
        </div>
      )}
    </fieldset>
  );
}
