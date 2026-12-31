// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// content:build (RF-CNT-04, ADR-0006): the JSON bundle the game consumes, in dist/content/.
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  BUNDLE_SCHEMA_VERSION,
  listedStatuses,
  type BundleIndex,
  type BundleIndexEntry,
  type Scenario,
} from "@blueprint/scenario-schema";
import { countBySeverity } from "./findings.js";
import { inspectContent, type ScenarioReport, type ValidationReport } from "./validate.js";

export interface BuildOptions {
  contentDir: string;
  outDir: string;
  /**
   * Also bundle and list draft scenarios. Local development only: the deploy never uses it. A
   * draft that does not pass the schema is skipped (`skippedDrafts`) instead of failing.
   */
  includeDrafts?: boolean;
}

export interface BuildResult {
  ok: boolean;
  report: ValidationReport;
  outDir: string;
  /** Files written, relative to `outDir`, sorted. */
  files: string[];
  /** Scenarios listed in index.json (beta and published, plus drafts with `includeDrafts`). */
  listed: number;
  /** Draft scenarios left out of the bundle (0 with `includeDrafts`). */
  excludedDrafts: number;
  /**
   * With `includeDrafts`, drafts that do not pass the schema (ADR-0025, S10), left out of the
   * bundle and of `report` instead of failing the build. Their findings say why.
   */
  skippedDrafts: ScenarioReport[];
}

export { BUNDLE_SCHEMA_VERSION, type BundleIndex };

type Status = Scenario["status"];

/**
 * Statuses written to the bundle. Retired scenarios keep their JSON so players' history can
 * still open them; drafts only with `includeDrafts`.
 */
const bundledStatuses = (includeDrafts: boolean): ReadonlySet<Status> =>
  new Set<Status>(includeDrafts ? ["draft", "beta", "published", "retired"] : ["beta", "published", "retired"]);

export const scenarioBundleFile = (scenario: Pick<Scenario, "id" | "version">): string =>
  `${scenario.id}.v${scenario.version}.json`;

const indexEntry = (scenario: Scenario): BundleIndexEntry => ({
  id: scenario.id,
  version: scenario.version,
  status: scenario.status,
  level: scenario.level,
  areas: scenario.areas,
  ...(scenario.certifications === undefined ? {} : { certifications: scenario.certifications }),
  title: scenario.title,
  summary: scenario.summary,
  estimatedMinutes: scenario.estimatedMinutes,
  file: scenarioBundleFile(scenario),
});

/** The report without the given scenarios, with its counts and `ok` recomputed. */
const withoutScenarios = (
  report: ValidationReport,
  skipped: readonly ScenarioReport[],
): ValidationReport => {
  const scenarios = report.scenarios.filter((scenario) => !skipped.includes(scenario));
  const counts = countBySeverity([
    ...report.shared,
    ...(report.integrity ?? []),
    ...scenarios.flatMap((scenario) => scenario.findings),
  ]);
  return {
    ...report,
    ok: counts.errors === 0,
    summary: { scenarios: scenarios.length, ...counts },
    scenarios,
  };
};

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

/** Files this command owns in `outDir`; only these are removed before writing. */
const isBundleFile = (name: string): boolean =>
  ["index.json", "catalog.json", "badges.json", "game-rules.json"].includes(name) ||
  /\.v\d+\.json$/.test(name);

const removeStaleBundle = async (outDir: string): Promise<void> => {
  let names: string[];
  try {
    names = await readdir(outDir);
  } catch {
    return;
  }
  await Promise.all(
    names.filter(isBundleFile).map((name) => rm(path.join(outDir, name), { force: true })),
  );
};

export const build = async (options: BuildOptions): Promise<BuildResult> => {
  const outDir = path.resolve(options.outDir);
  const inspected = await inspectContent({ contentDir: options.contentDir });
  const { shared, scenarios } = inspected;
  const includeDrafts = options.includeDrafts === true;
  const skippedDrafts = includeDrafts
    ? inspected.report.scenarios.filter((scenario) => scenario.unparsableDraft === true)
    : [];
  const report = withoutScenarios(inspected.report, skippedDrafts);
  const result: BuildResult = {
    ok: false,
    report,
    outDir,
    files: [],
    listed: 0,
    excludedDrafts: 0,
    skippedDrafts,
  };
  const { services, categories, confusionGroups, areas, gameRules, badges, certifications, editions } =
    shared;
  if (
    !report.ok ||
    services === undefined ||
    categories === undefined ||
    confusionGroups === undefined ||
    areas === undefined ||
    gameRules === undefined ||
    badges === undefined ||
    certifications === undefined ||
    editions === undefined
  ) {
    return result;
  }
  const bundled = bundledStatuses(includeDrafts);
  const valid = scenarios.flatMap((loaded) =>
    loaded.scenario === undefined ? [] : [loaded.scenario],
  );
  const parsed = valid.filter((scenario) => bundled.has(scenario.status));
  const listing = listedStatuses(includeDrafts);
  const listed = parsed.filter((scenario) => listing.has(scenario.status));
  const listedIds = new Set(listed.map((scenario) => scenario.id));
  const index: BundleIndex = {
    schemaVersion: BUNDLE_SCHEMA_VERSION,
    areas,
    // A route only points at listed scenarios: drafts and retired ones are not in the listing.
    certifications: certifications.map((certification) => ({
      ...certification,
      route: certification.route.filter((id) => listedIds.has(id)),
    })),
    // Like routes, but an edition left without scenarios is dropped: there is nothing to show.
    editions: editions.flatMap((edition) => {
      const route = edition.route.filter((id) => listedIds.has(id));
      return route.length === 0 ? [] : [{ ...edition, route }];
    }),
    scenarios: listed.map(indexEntry),
  };

  const files = new Map<string, unknown>([
    ["index.json", index],
    ["catalog.json", { services, categories, confusionGroups }],
    ["badges.json", badges],
    ["game-rules.json", gameRules],
  ]);
  for (const scenario of parsed) files.set(scenarioBundleFile(scenario), scenario);

  await mkdir(outDir, { recursive: true });
  await removeStaleBundle(outDir);
  for (const [name, value] of files) await writeFile(path.join(outDir, name), json(value), "utf8");

  result.ok = true;
  result.files = [...files.keys()].sort();
  result.listed = listed.length;
  result.excludedDrafts = valid.length - parsed.length;
  return result;
};
