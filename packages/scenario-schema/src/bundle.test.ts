// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { describe, expect, it } from "vitest";
import { listedStatuses, parseBundleCatalog, parseBundleIndex, type ParseResult } from "./index.js";

const messages = <T>(result: ParseResult<T>): string[] =>
  result.success ? [] : result.issues.map((i) => `${i.where}: ${i.message}`);

const entry = {
  id: "static-website-https",
  version: 1,
  status: "beta",
  level: 100,
  areas: ["networking"],
  title: "Un sitio",
  summary: "Un resumen.",
  estimatedMinutes: 8,
  file: "static-website-https.v1.json",
};

const index = (overrides: Record<string, unknown> = {}) => ({
  schemaVersion: 3,
  areas: [{ id: "networking", name: "Redes" }],
  certifications: [],
  editions: [],
  scenarios: [entry],
  ...overrides,
});

describe("parseBundleIndex", () => {
  it("accepts the index written by content:build", () => {
    expect(parseBundleIndex(index()).success).toBe(true);
  });

  it("rejects another format version", () => {
    expect(messages(parseBundleIndex(index({ schemaVersion: 1 })))).toEqual([
      "schemaVersion: schemaVersion tiene que ser 3",
    ]);
  });

  it("keeps the certification tags of an entry", () => {
    const tagged = { ...entry, certifications: [{ exam: "SAA-C03", domains: [3] }] };
    const result = parseBundleIndex(index({ scenarios: [tagged] }));
    expect(result.success && result.data.scenarios[0]?.certifications).toEqual([
      { exam: "SAA-C03", domains: [3] },
    ]);
  });

  it("rejects an entry whose file is not <id>.v<version>.json", () => {
    const result = parseBundleIndex(index({ scenarios: [{ ...entry, file: "../x.json" }] }));
    expect(messages(result).join("\n")).toContain("file tiene que ser <id>.v<version>.json");
  });

  it("rejects unknown fields in an entry", () => {
    expect(parseBundleIndex(index({ scenarios: [{ ...entry, answers: [] }] })).success).toBe(false);
  });
});

describe("listedStatuses", () => {
  it("lists beta and published, never retired", () => {
    expect([...listedStatuses(false)].sort()).toEqual(["beta", "published"]);
  });

  it("adds drafts only when asked", () => {
    expect([...listedStatuses(true)].sort()).toEqual(["beta", "draft", "published"]);
  });
});

describe("parseBundleCatalog", () => {
  it("requires services, categories and confusion groups", () => {
    expect(parseBundleCatalog({ services: [], categories: [], confusionGroups: [] }).success).toBe(
      true,
    );
    expect(parseBundleCatalog({ services: [] }).success).toBe(false);
  });

  it("still parses a catalog.json written before concepts (no type, no kind)", () => {
    const result = parseBundleCatalog({
      services: [
        {
          id: "s3",
          name: "Amazon S3",
          category: "storage",
          aliases: [],
          leakPatterns: ["S3"],
          short: "Almacenamiento de objetos.",
          docs: "https://docs.aws.amazon.com/s3/",
          ssmNamespaces: ["s3"],
          icon: "Arch_Amazon-Simple-Storage-Service_48",
          status: "active",
        },
      ],
      categories: [{ id: "storage", name: "Almacenamiento", adjacent: [] }],
      confusionGroups: [],
    });
    if (!result.success) throw new Error(messages(result).join("\n"));
    expect(result.data.services[0]?.type).toBe("service");
    expect(result.data.categories[0]?.kind).toBe("service");
  });
});
