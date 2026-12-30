// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// End-to-end tests of the three commands against a temporary copy of fixtures/content.
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseBundleCatalog, parseBundleIndex } from "@blueprint/scenario-schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { BundleIndex } from "./build.js";
import { createWorkspace, type Workspace } from "./testing/fixture.js";
import type { ValidationReport } from "./validate.js";

const CLUB = ["scenarios", "club-photos", "scenario.yaml"];
const QUEUE = ["scenarios", "photo-queue", "scenario.yaml"];
const QUEUE_TITLE = 'title: "Pedidos de impresión de fotos"';
const DRAFT_NOTE = "Es un borrador (status: draft): no bloquea el juego hasta que se commitee";

let ws: Workspace;

beforeEach(async () => {
  ws = await createWorkspace();
});

afterEach(async () => {
  await ws.dispose();
});

const validateJson = async (...argv: string[]): Promise<ValidationReport> => {
  const { stdout } = await ws.cli("validate", "--format", "json", ...argv);
  return JSON.parse(stdout) as ValidationReport;
};

const codesOf = (report: ValidationReport, id: string): string[] =>
  report.scenarios.find((s) => s.id === id)?.findings.map((f) => f.code) ?? [];

const noStackTrace = (text: string): void => {
  expect(text).not.toMatch(/^\s+at /m);
};

describe("content validate", () => {
  it("passes on the fixtures and ignores folders starting with _", async () => {
    const { code, stdout, stderr } = await ws.cli("validate");
    expect(code).toBe(0);
    expect(stderr).toBe("");
    expect(stdout).toContain("✔ club-photos  (content/scenarios/club-photos/scenario.yaml)");
    expect(stdout).toContain("✔ photo-queue");
    expect(stdout).toContain("✔ regional-backup");
    expect(stdout).not.toContain("_templates");
    expect(stdout).toContain("OK: 0 errores, 0 warnings en 3 escenarios.");
    expect(stdout).toContain("✔ Integridad entre archivos compartidos");
    expect(stdout.indexOf("Integridad")).toBeLessThan(stdout.indexOf("club-photos"));
  });

  it("warns about a badge no player can earn with the scenarios of the content (C015)", async () => {
    await ws.edit(["badges", "badges.yaml"], "count: 1 }", "count: 4 }");
    const report = await validateJson();
    expect(report.ok).toBe(true);
    expect(report.integrity).toEqual([
      {
        code: "C015",
        severity: "warning",
        message:
          'La insignia "primer-verde" pide 4 escenarios completados, pero hay 2 publicados o en beta: hoy nadie puede ganarla.',
        file: "content/badges/badges.yaml",
        where: "[0] (primer-verde).rule",
      },
    ]);
    // It needs every scenario: validating only one skips it.
    expect((await validateJson("club-photos")).integrity).toEqual([]);
  });

  it("reports integrity errors between shared files in their own block", async () => {
    await ws.edit(["catalog", "categories.yaml"], "adjacent: [database]", "adjacent: [databases]");
    await ws.edit(
      ["catalog", "confusion-groups.yaml"],
      "services: [lambda, ec2, fargate]",
      "services: [lambda, ec2, ecs]",
    );
    const { code, stdout } = await ws.cli("validate");
    expect(code).toBe(1);
    expect(stdout).toContain("✖ Integridad entre archivos compartidos");
    expect(stdout).toContain(
      "error   C002   content/catalog/categories.yaml › [0] (storage).adjacent[0]: ",
    );
    expect(stdout).toContain("error   C003   content/catalog/confusion-groups.yaml › ");
    expect(stdout).toContain("✔ club-photos");
    expect(stdout).toContain("FALLÓ: 2 errores, 0 warnings en 3 escenarios.");

    const report = await validateJson();
    expect(report.integrity).toEqual([
      {
        code: "C002",
        severity: "error",
        message:
          'La categoría "storage" tiene como adyacente a "databases", que no existe en catalog/categories.yaml.',
        file: "content/catalog/categories.yaml",
        where: "[0] (storage).adjacent[0]",
      },
      {
        code: "C003",
        severity: "error",
        message:
          'El grupo de confusión "compute" incluye "ecs", que no existe en catalog/services.yaml.',
        file: "content/catalog/confusion-groups.yaml",
        where: "[0] (compute).services[2]",
      },
    ]);
  });

  it("reports scenario areas missing from areas.yaml as L019", async () => {
    await ws.edit(CLUB, "areas: [serverless, storage]", "areas: [serverless, networking]");
    const report = await validateJson();
    const l019 = report.scenarios[0]?.findings.find((f) => f.code === "L019");
    expect(l019).toMatchObject({ severity: "error", where: "areas[1]" });
  });

  it("reports a certification tag with an unknown domain as L023", async () => {
    await ws.edit(CLUB, "    domains: [2]", "    domains: [7]");
    const report = await validateJson();
    const l023 = report.scenarios[0]?.findings.find((f) => f.code === "L023");
    expect(l023).toMatchObject({ severity: "error", where: "certifications[0].domains[0]" });
  });

  it("validate reports C014 on certifications.yaml", async () => {
    await ws.edit(["certifications.yaml"], "route: [photo-queue, club-photos]", "route: [photo-queue, regional-backup]");
    const { code } = await ws.cli("validate");
    expect(code).toBe(1);
    const report = await validateJson();
    expect(report.integrity).toEqual([
      {
        code: "C014",
        severity: "error",
        message:
          'La ruta de SAA-C03 incluye el escenario "regional-backup", que no está etiquetado con ese examen en su campo certifications.',
        file: "content/certifications.yaml",
        where: "[0].route[1]",
      },
    ]);
  });

  it("validate reports a missing certifications.yaml as FILE", async () => {
    await ws.remove("certifications.yaml");
    const report = await validateJson();
    expect(report.shared).toContainEqual(
      expect.objectContaining({ code: "FILE", file: "content/certifications.yaml" }),
    );
  });

  it("validate reports C016 and C017 on editions.yaml", async () => {
    await ws.edit(["editions.yaml"], "route: [photo-queue, club-photos]", "route: [club-photos, nope]");
    await ws.edit(["editions.yaml"], "Primero un club", "Con AWS Lambda, primero un club");
    const report = await validateJson();
    expect(report.integrity).toEqual([
      expect.objectContaining({
        code: "C016",
        file: "content/editions.yaml",
        where: "[0] (fotos).route[1]",
      }),
      expect.objectContaining({
        code: "C017",
        severity: "error",
        file: "content/editions.yaml",
        where: "[0] (fotos).intro",
      }),
    ]);
    // They need every scenario: validating only one skips them.
    expect((await validateJson("club-photos")).integrity).toEqual([]);
  });

  it("does not report C016 for a scenario that exists but does not parse", async () => {
    await ws.edit(QUEUE, QUEUE_TITLE, 'title: ""');
    const report = await validateJson();
    expect(report.integrity?.filter((f) => f.code === "C016")).toEqual([]);
  });

  it("validate reports a missing editions.yaml as FILE", async () => {
    await ws.remove("editions.yaml");
    const report = await validateJson();
    expect(report.shared).toContainEqual(
      expect.objectContaining({ code: "FILE", file: "content/editions.yaml" }),
    );
  });

  it("reports L014 as skipped when --base is not given", async () => {
    const { stdout } = await ws.cli("validate");
    expect(stdout).toContain("Omitida L014: no se pasó --base <ref>");
    const report = await validateJson();
    expect(report.skipped.map((s) => s.code)).toEqual(["L014"]);
  });

  it("validates a single scenario and accepts the -- separator", async () => {
    const report = await validateJson("--", "photo-queue");
    expect(report.scenarios.map((s) => s.id)).toEqual(["photo-queue"]);
  });

  it("fails clearly when the requested scenario does not exist", async () => {
    const { code, stdout } = await ws.cli("validate", "nope");
    expect(code).toBe(1);
    expect(stdout).toContain('No existe el escenario "nope"');
  });

  it("explains a missing required file without a stack trace", async () => {
    await ws.remove("catalog", "services.yaml");
    const { code, stdout, stderr } = await ws.cli("validate");
    expect(code).toBe(1);
    expect(stdout).toContain("FILE");
    expect(stdout).toContain("Falta el archivo obligatorio content/catalog/services.yaml");
    expect(stdout).toContain("catálogo curado de servicios");
    expect(stdout).toContain("Omitida C001-C013");
    expect(stdout).toContain("Omitida L001-L023");
    expect(stdout).not.toContain("Integridad entre archivos compartidos");
    noStackTrace(stdout + stderr);
  });

  it.each([
    [["areas.yaml"], "áreas de interés"],
    [["game-rules.yaml"], "reglas de juego"],
    [["badges", "badges.yaml"], "insignias"],
    [["catalog", "categories.yaml"], "categorías"],
    [["catalog", "confusion-groups.yaml"], "grupos de servicios que suelen confundirse"],
  ])("explains what the missing %j contains", async (segments, contains) => {
    await ws.remove(...segments);
    const { code, stdout } = await ws.cli("validate");
    expect(code).toBe(1);
    expect(stdout).toContain(`content/${segments.join("/")}`);
    expect(stdout).toContain(contains);
  });

  it("reports a missing content dir without a stack trace", async () => {
    const { code, stdout, stderr } = await ws.cli("validate", "--content", "does-not-exist");
    expect(code).toBe(1);
    expect(stdout).toContain("No existe el directorio de contenido");
    noStackTrace(stdout + stderr);
  });

  it("groups lint errors by scenario with file, path and rule code", async () => {
    await ws.edit(CLUB, 'title: "Fotos de un club de barrio"', 'title: "Fotos en S3"');
    const { code, stdout } = await ws.cli("validate");
    expect(code).toBe(1);
    expect(stdout).toContain("✖ club-photos  (content/scenarios/club-photos/scenario.yaml)");
    expect(stdout).toMatch(/error\s+L005\s+title: /);
    expect(stdout).toContain("✔ photo-queue");
    expect(stdout).toMatch(/FALLÓ: \d+ errores?, 0 warnings en 3 escenarios\./);
  });

  it("reports schema errors with a readable path", async () => {
    await ws.edit(CLUB, "level: 100", "level: 150");
    const report = await validateJson();
    const finding = report.scenarios[0]?.findings[0];
    expect(finding).toMatchObject({ code: "SCHEMA", severity: "error", where: "level" });
    expect(report.ok).toBe(false);
  });

  it("annotates lint paths with node ids", async () => {
    await ws.edit(CLUB, "Pensá en objetos, no en archivos.", "Probá con S3.");
    const report = await validateJson();
    const leak = report.scenarios[0]?.findings.find((f) => f.code === "L005");
    expect(leak?.where).toBe("diagram.nodes[1] (store).hints[0]");
  });

  it("reports a draft that does not pass the schema as an error, noting it is a draft", async () => {
    await ws.edit(QUEUE, QUEUE_TITLE, 'title: ""');
    const { code, stdout } = await ws.cli("validate");
    expect(code).toBe(1);
    expect(stdout).toMatch(
      /✖ photo-queue .*\n\s+error\s+SCHEMA\s+title: .*\n\s+Es un borrador \(status: draft\)/,
    );
    expect(stdout).toContain(DRAFT_NOTE);
    expect((await validateJson()).scenarios.find((s) => s.id === "photo-queue")).toMatchObject({
      unparsableDraft: true,
    });
  });

  it("does not note a scenario that is not a draft as a draft", async () => {
    await ws.edit(CLUB, "level: 100", "level: 150");
    const { code, stdout } = await ws.cli("validate");
    expect(code).toBe(1);
    expect(stdout).not.toContain(DRAFT_NOTE);
    const report = await validateJson();
    expect(report.scenarios.find((s) => s.id === "club-photos")).not.toHaveProperty(
      "unparsableDraft",
    );
  });

  it("reports YAML syntax errors", async () => {
    await ws.write(CLUB, "id: [unclosed\n");
    const report = await validateJson();
    expect(codesOf(report, "club-photos")).toEqual(["YAML"]);
  });

  it("reports warnings without failing", async () => {
    await ws.edit(CLUB, "El uso es esporádico.", "El uso es esporádico, como con EC2.");
    await ws.cli("gen");
    const { code, stdout } = await ws.cli("validate");
    expect(code).toBe(0);
    expect(stdout).toMatch(/warning\s+L005/);
    expect(stdout).toContain("OK: 0 errores, 1 warning en 3 escenarios.");
  });

  it("reports out-of-date generated files as L012", async () => {
    await ws.edit(CLUB, "Hay que administrar instancias.", "Hay que parchear instancias.");
    const report = await validateJson();
    const l012 = report.scenarios[0]?.findings.filter((f) => f.code === "L012") ?? [];
    expect(l012.map((f) => f.file)).toEqual(["content/scenarios/club-photos/README.md"]);
  });

  it("prints JSON only on stdout", async () => {
    await ws.remove("game-rules.yaml");
    const { code, stdout } = await ws.cli("validate", "--format", "json");
    expect(code).toBe(1);
    const report = JSON.parse(stdout) as ValidationReport;
    expect(report.ok).toBe(false);
    expect(report.summary.errors).toBeGreaterThan(0);
    expect(report.shared[0]).toMatchObject({ code: "FILE", file: "content/game-rules.yaml" });
  });
});

describe("content validate --base (L014)", () => {
  /**
   * The runs that compare with the base read it with git and build its scenarios for real, on top
   * of the current ones: alone they take 4–5 s, and about 10 s when the whole suite runs in
   * parallel, past the 5 s default. Only they get more time; the global timeout stays as it is.
   */
  const readsBase = { timeout: 30_000 };

  beforeEach(() => {
    ws.git("init", "--quiet", "-b", "main");
    ws.git("add", "-A");
    ws.git("commit", "--quiet", "--no-verify", "-m", "base");
    ws.git("switch", "--quiet", "-c", "feature");
  });

  const promoteFargate = () =>
    ws.edit(
      CLUB,
      "        - service: fargate\n          grade: acceptable",
      "        - service: fargate\n          grade: optimal",
    );

  it("fails when a beta scenario changes grades without bumping version", readsBase, async () => {
    await promoteFargate();
    const report = await validateJson("--base", "main");
    expect(report.skipped).toEqual([]);
    expect(codesOf(report, "club-photos")).toContain("L014");
    const l014 = report.scenarios[0]?.findings.find((f) => f.code === "L014");
    expect(l014?.message).toContain('answers o grados de "thumbnailer"');
  });

  it("passes when version is bumped", readsBase, async () => {
    await promoteFargate();
    await ws.edit(CLUB, "version: 1", "version: 2");
    const report = await validateJson("--base", "main");
    expect(codesOf(report, "club-photos")).not.toContain("L014");
  });

  it(
    "ignores text-only changes and scenarios that are new or draft on the base",
    readsBase,
    async () => {
      await ws.edit(CLUB, "Hay que administrar instancias.", "Hay que parchear instancias.");
      await ws.edit(
        ["scenarios", "photo-queue", "scenario.yaml"],
        "        - service: dynamodb\n",
        "        - service: s3\n",
      );
      const report = await validateJson("--base", "main");
      expect(codesOf(report, "club-photos")).not.toContain("L014");
      expect(codesOf(report, "photo-queue")).not.toContain("L014");
    },
  );

  it("fails when the base ref does not exist", async () => {
    const { code, stdout } = await ws.cli("validate", "--base", "origin/nope");
    expect(code).toBe(1);
    expect(stdout).toMatch(/error\s+GIT\s+content: La ref base "origin\/nope" no existe/);
    expect(stdout).toContain("Omitida L014: no se pudo leer la ref base (ver el error GIT).");
  });

  it("never treats a ref as a git option", async () => {
    const { code, stdout } = await ws.cli("validate", "--base=--output=x");
    expect(code).toBe(1);
    expect(stdout).toContain('La ref base "--output=x" no existe');
  });
});

describe("content gen", () => {
  it("--check passes when generated files are up to date", async () => {
    const { code, stdout } = await ws.cli("gen", "--check");
    expect(code).toBe(0);
    expect(stdout).toContain("OK: 6 archivo/s generado/s al día.");
  });

  it("--check fails on outdated or missing files and does not write", async () => {
    await ws.edit(CLUB, "Hay que administrar instancias.", "Hay que parchear instancias.");
    await ws.remove("scenarios", "photo-queue", "diagram.mmd");
    const before = await ws.read("scenarios", "club-photos", "README.md");
    const { code, stdout } = await ws.cli("gen", "--check");
    expect(code).toBe(1);
    expect(stdout).toContain("content/scenarios/club-photos/README.md no coincide");
    expect(stdout).toContain("Falta el archivo generado content/scenarios/photo-queue/diagram.mmd");
    expect(await ws.read("scenarios", "club-photos", "README.md")).toBe(before);
    await expect(stat(ws.file("scenarios", "photo-queue", "diagram.mmd"))).rejects.toThrow();
  });

  it("writes only what changed, then --check passes", async () => {
    await ws.edit(CLUB, "Hay que administrar instancias.", "Hay que parchear instancias.");
    const { code, stdout } = await ws.cli("gen");
    expect(code).toBe(0);
    expect(stdout).toContain("escrito content/scenarios/club-photos/README.md");
    expect(stdout).toContain("OK: 1 archivo/s escrito/s, 5 sin cambios.");
    expect((await ws.cli("gen", "--check")).code).toBe(0);
  });

  it("accepts CRLF checkouts as up to date", async () => {
    const readme = await ws.read("scenarios", "club-photos", "README.md");
    await ws.write(["scenarios", "club-photos", "README.md"], readme.replace(/\n/g, "\r\n"));
    expect((await ws.cli("gen", "--check")).code).toBe(0);
  });

  it("fails without a valid catalog and explains why", async () => {
    await ws.remove("catalog", "services.yaml");
    const { code, stdout } = await ws.cli("gen");
    expect(code).toBe(1);
    expect(stdout).toContain("Falta el archivo obligatorio content/catalog/services.yaml");
  });

  it("skips invalid scenarios with an error", async () => {
    await ws.edit(CLUB, "level: 100", "level: 150");
    const { code, stdout } = await ws.cli("gen");
    expect(code).toBe(1);
    expect(stdout).toContain('No se generan los archivos de "club-photos"');
  });

  it("--check still fails on a draft that does not pass the schema", async () => {
    await ws.edit(QUEUE, QUEUE_TITLE, 'title: ""');
    const { code, stdout } = await ws.cli("gen", "--check");
    expect(code).toBe(1);
    expect(stdout).toContain('No se generan los archivos de "photo-queue"');
  });
});

describe("content build", () => {
  const readIndex = async (): Promise<BundleIndex> =>
    JSON.parse(await readFile(path.join(ws.outDir, "index.json"), "utf8")) as BundleIndex;

  it("leaves drafts out by default and lists only beta and published scenarios", async () => {
    const { code, stdout } = await ws.cli("build");
    expect(code).toBe(0);
    expect(stdout).toContain("6 archivos; 2 escenario/s en index.json");
    expect(stdout).toContain("1 draft/s excluido/s (usá --include-drafts en desarrollo local)");
    expect((await readdir(ws.outDir)).sort()).toEqual([
      "badges.json",
      "catalog.json",
      "club-photos.v1.json",
      "game-rules.json",
      "index.json",
      "regional-backup.v1.json",
    ]);
    const index = await readIndex();
    // The game validates index.json with this same schema when it loads the bundle.
    expect(parseBundleIndex(index).success).toBe(true);
    expect(index.scenarios.map((s) => [s.id, s.status, s.file])).toEqual([
      ["club-photos", "beta", "club-photos.v1.json"],
      ["regional-backup", "beta", "regional-backup.v1.json"],
    ]);
    const catalog = JSON.parse(await readFile(path.join(ws.outDir, "catalog.json"), "utf8")) as {
      services: unknown[];
    };
    expect(catalog.services).toHaveLength(10);
    expect(parseBundleCatalog(catalog).success).toBe(true);
  });

  it("build drops draft scenarios from a route", async () => {
    await ws.cli("build");
    const index = await readIndex();
    expect(index.certifications.map((c) => [c.exam, c.route])).toEqual([
      ["SAA-C03", ["club-photos"]],
    ]);
    expect(index.scenarios.find((s) => s.id === "club-photos")?.certifications).toEqual([
      { exam: "SAA-C03", domains: [2] },
    ]);
  });

  it("build keeps draft scenarios in a route with --include-drafts", async () => {
    await ws.cli("build", "--include-drafts");
    const index = await readIndex();
    expect(index.certifications[0]?.route).toEqual(["photo-queue", "club-photos"]);
  });

  it("build drops unlisted scenarios from an edition", async () => {
    await ws.cli("build");
    const index = await readIndex();
    expect(index.editions.map((e) => [e.id, e.route])).toEqual([["fotos", ["club-photos"]]]);
  });

  it("build drops an edition left without scenarios", async () => {
    await ws.edit(["editions.yaml"], "route: [photo-queue, club-photos]", "route: [photo-queue]");
    expect((await ws.cli("build")).code).toBe(0);
    const index = await readIndex();
    expect(index.editions).toEqual([]);
    expect(parseBundleIndex(index).success).toBe(true);
  });

  it("build accepts an empty editions file", async () => {
    await ws.remove("editions.yaml");
    await writeFile(path.join(ws.contentDir, "editions.yaml"), "[]\n", "utf8");
    expect((await ws.cli("build")).code).toBe(0);
    expect((await readIndex()).editions).toEqual([]);
  });

  it("bundles a level 100 scenario that uses a concept, with type, plainName, glyph and kind", async () => {
    expect((await ws.cli("build")).code).toBe(0);
    const catalog = JSON.parse(await readFile(path.join(ws.outDir, "catalog.json"), "utf8")) as {
      services: Record<string, unknown>[];
      categories: Record<string, unknown>[];
    };
    expect(catalog.services.find((s) => s["id"] === "s3")?.["type"]).toBe("service");
    expect(catalog.services.find((s) => s["id"] === "region")).toMatchObject({
      type: "concept",
      plainName: "Lugar del mundo",
      glyph: "region",
    });
    expect(catalog.categories.find((c) => c["id"] === "concept-global-infrastructure")).toEqual({
      id: "concept-global-infrastructure",
      name: "Infraestructura global",
      kind: "concept",
      adjacent: [],
    });
    const scenario = JSON.parse(
      await readFile(path.join(ws.outDir, "regional-backup.v1.json"), "utf8"),
    ) as { level: number; diagram: { nodes: { id: string; answers?: unknown[] }[] } };
    expect(scenario.level).toBe(100);
    const copySite = scenario.diagram.nodes.find((n) => n.id === "copy-site");
    expect(copySite?.answers?.[0]).toMatchObject({
      service: "region",
      analogyLimit: { references: [expect.stringMatching(/^https:\/\/docs\.aws\.amazon\.com\//)] },
    });
  });

  it("bundles and lists drafts with --include-drafts", async () => {
    const { code, stdout } = await ws.cli("build", "--include-drafts");
    expect(code).toBe(0);
    expect(stdout).toContain("7 archivos; 3 escenario/s en index.json).\n");
    expect(await readdir(ws.outDir)).toContain("photo-queue.v1.json");
    const index = await readIndex();
    expect(index.scenarios.map((s) => [s.id, s.status])).toEqual([
      ["club-photos", "beta"],
      ["photo-queue", "draft"],
      ["regional-backup", "beta"],
    ]);
  });

  it("with --include-drafts, skips a draft that does not pass the schema with a warning", async () => {
    await ws.edit(QUEUE, QUEUE_TITLE, 'title: ""');
    const { code, stdout, stderr } = await ws.cli("build", "--include-drafts");
    expect(code).toBe(0);
    expect(stderr).toContain(
      "warning: se salteó el borrador photo-queue (status: draft, content/scenarios/photo-queue/scenario.yaml) porque no pasa el schema:",
    );
    expect(stderr).toMatch(/error\s+SCHEMA\s+title: No puede estar vacío/);
    expect(stdout).toContain("6 archivos; 2 escenario/s en index.json).\n");
    expect(await readdir(ws.outDir)).not.toContain("photo-queue.v1.json");
    expect((await readIndex()).scenarios.map((s) => s.id)).toEqual([
      "club-photos",
      "regional-backup",
    ]);
  });

  it("with --include-drafts, still fails on other errors and does not skip broken betas", async () => {
    await ws.edit(QUEUE, QUEUE_TITLE, 'title: ""');
    await ws.edit(CLUB, "level: 100", "level: 150");
    const { code, stdout, stderr } = await ws.cli("build", "--include-drafts");
    expect(code).toBe(1);
    expect(stderr).toContain("se salteó el borrador photo-queue");
    expect(stdout).toContain("✖ club-photos");
    expect(stdout).not.toContain("photo-queue");
    expect(stdout).toContain("FALLÓ: 1 error, 0 warnings en 2 escenarios.");
  });

  it("without --include-drafts, a draft that does not pass the schema still fails the build", async () => {
    await ws.edit(QUEUE, QUEUE_TITLE, 'title: ""');
    const { code, stdout, stderr } = await ws.cli("build");
    expect(code).toBe(1);
    expect(stderr).toBe("");
    expect(stdout).toContain(DRAFT_NOTE);
    await expect(stat(ws.outDir)).rejects.toThrow();
  });

  it("keeps the JSON of retired scenarios but does not list them", async () => {
    await ws.edit(CLUB, "status: beta", "status: retired");
    await ws.cli("gen");
    const { code, stdout } = await ws.cli("build");
    expect(code).toBe(0);
    expect(stdout).toContain("6 archivos; 1 escenario/s en index.json");
    expect(await readdir(ws.outDir)).toContain("club-photos.v1.json");
    expect((await readIndex()).scenarios.map((s) => s.id)).toEqual(["regional-backup"]);
  });

  it("removes a draft written by a previous --include-drafts build", async () => {
    await ws.cli("build", "--include-drafts");
    await ws.cli("build");
    expect(await readdir(ws.outDir)).not.toContain("photo-queue.v1.json");
  });

  it("is deterministic and removes stale scenario files", async () => {
    await ws.cli("build");
    const first = await readFile(path.join(ws.outDir, "club-photos.v1.json"), "utf8");
    await ws.edit(CLUB, "version: 1", "version: 2");
    await ws.cli("gen");
    await ws.cli("build");
    const files = await readdir(ws.outDir);
    expect(files).toContain("club-photos.v2.json");
    expect(files).not.toContain("club-photos.v1.json");
    const second = await readFile(path.join(ws.outDir, "club-photos.v2.json"), "utf8");
    expect(second.replace('"version": 2', '"version": 1')).toBe(first);
  });

  it("fails and writes nothing when validation has errors", async () => {
    await ws.edit(CLUB, 'title: "Fotos de un club de barrio"', 'title: "Fotos en S3"');
    const { code, stdout } = await ws.cli("build");
    expect(code).toBe(1);
    expect(stdout).toContain("L005");
    expect(stdout).toContain(
      "FALLÓ: content:build necesita que content:validate pase sin errores.",
    );
    await expect(stat(ws.outDir)).rejects.toThrow();
  });
});

describe("usage", () => {
  it.each([
    [["frobnicate"], "Comando desconocido"],
    [["validate", "--nope"], "--nope"],
    [["validate", "--check"], "--check no aplica a validate"],
    [["gen", "--include-drafts"], "--include-drafts no aplica a gen"],
    [["validate", "--format", "xml"], '--format tiene que ser "text" o "json"'],
    [["gen", "extra"], "Argumentos de más"],
  ])("rejects %j with exit code 2", async (argv, message) => {
    const { code, stderr } = await ws.cli(...argv);
    expect(code).toBe(2);
    expect(stderr).toContain(message);
    expect(stderr).toContain("Uso:");
  });

  it("prints help", async () => {
    const { code, stdout } = await ws.cli("--help");
    expect(code).toBe(0);
    expect(stdout).toContain("pnpm content:validate");
  });
});
