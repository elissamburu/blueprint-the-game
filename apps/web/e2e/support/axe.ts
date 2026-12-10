// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// axe on a real browser (docs/accesibilidad.md §7, "Automáticas"): computed styles, so contrast
// and "only color" rules run too, which the jsdom tests cannot check.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

const BLOCKING = new Set(["critical", "serious"]);

/**
 * The axe-core of the catalog, the one the jsdom tests run, instead of the copy bundled with
 * @axe-core/playwright: both checks apply the same rules whatever version that package brings.
 */
const AXE_SOURCE = readFileSync(
  createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
  "utf8",
);

/**
 * WCAG 2.5.3 (label in name) stays with the manual voice-control check (docs/accesibilidad.md §7).
 * axe 4.14 turns `label-content-name-mismatch` on, and it is stricter than the criterion: it glues
 * the text of sibling elements without spaces, counts visible text hidden from assistive
 * technology (the radio card's number) and drops parentheticals from the name, so the level 0
 * slot "nombre simple (nombre real)" (RF-PAL-06) always fails. The names start with the visible
 * label, which is what someone using voice control says.
 */
const RULES = { "label-content-name-mismatch": { enabled: false } };

/**
 * Entrance animations (dialogs, popovers, slots, the feedback card) fade the text in: axe waits
 * for them to end. One cancelled meanwhile (its element left, e.g. the card that sinks out)
 * rejects `finished` with an AbortError: it is gone, which is just as good.
 */
const settle = (page: Page) =>
  page.evaluate(async () => {
    await Promise.all(
      document.getAnimations().map((animation) => animation.finished.catch(() => undefined)),
    );
  });

/**
 * Fails with the critical and serious violations of the current screen. It is a soft assertion:
 * a journey through several states reports all of them, not only the first one.
 */
export const expectNoBlockingViolations = async (page: Page, screen: string) => {
  await settle(page);
  const { violations } = await new AxeBuilder({ page, axeSource: AXE_SOURCE })
    .options({ rules: RULES })
    .analyze();
  const blocking = violations
    .filter((violation) => BLOCKING.has(violation.impact ?? ""))
    .flatMap((violation) =>
      violation.nodes.map(
        (node) =>
          `${violation.id} (${violation.impact ?? "?"}) en ${node.target.join(" ")}: ${node.failureSummary ?? violation.help}`,
      ),
    );
  expect.soft(blocking, `axe en «${screen}»`).toEqual([]);
};
