// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { describe, expect, it } from "vitest";
import { parseCertifications, ScenarioCertificationTagsSchema, type ParseResult } from "./index.js";

type Json = Record<string, unknown>;

const messages = <T>(result: ParseResult<T>): string[] =>
  result.success ? [] : result.issues.map((i) => `${i.where}: ${i.message}`);

const clf = (overrides: Json = {}): Json => ({
  exam: "CLF-C02",
  name: "AWS Certified Cloud Practitioner",
  guideUrl:
    "https://docs.aws.amazon.com/aws-certification/latest/cloud-practitioner-02/cloud-practitioner-02.html",
  guidePdfUrl:
    "https://docs.aws.amazon.com/pdfs/aws-certification/latest/cloud-practitioner-02/cloud-practitioner-02.pdf",
  guideVersion: "1.3 (2026-10-29)",
  domains: [
    { number: 1, name: "Cloud Concepts" },
    { number: 2, name: "Security and Compliance" },
    { number: 3, name: "Cloud Technology and Services" },
    { number: 4, name: "Billing, Pricing, and Support" },
  ],
  route: ["panaderia-online", "club-cuotas-online"],
  ...overrides,
});

describe("parseCertifications", () => {
  it("parses a valid file", () => {
    const result = parseCertifications([clf()]);
    expect(messages(result)).toEqual([]);
    expect(result.success && result.data[0]?.domains).toHaveLength(4);
  });

  it("rejects a lowercase exam code", () => {
    const [message] = messages(parseCertifications([clf({ exam: "saa-c03" })]));
    expect(message).toMatch(/^\[0\].*exam: /);
  });

  it("rejects a guide PDF that is not a PDF", () => {
    const [message] = messages(
      parseCertifications([clf({ guidePdfUrl: "https://docs.aws.amazon.com/guide.html" })]),
    );
    expect(message).toMatch(/guidePdfUrl: .*\.pdf/);
  });

  it("rejects duplicate exams", () => {
    const [message] = messages(parseCertifications([clf(), clf()]));
    expect(message).toMatch(/^\[1\].*exam: .*CLF-C02.*repetid/);
  });

  it("rejects duplicate domain numbers", () => {
    const [message] = messages(
      parseCertifications([
        clf({
          domains: [
            { number: 1, name: "Cloud Concepts" },
            { number: 1, name: "Security and Compliance" },
          ],
        }),
      ]),
    );
    expect(message).toMatch(/domains\[1\]\.number: .*repetid/);
  });

  it("rejects a duplicate id in a route", () => {
    const [message] = messages(
      parseCertifications([clf({ route: ["panaderia-online", "panaderia-online"] })]),
    );
    expect(message).toMatch(/route\[1\]: .*repetid/);
  });
});

describe("ScenarioCertificationTagsSchema", () => {
  it("accepts tags with domains", () => {
    expect(
      ScenarioCertificationTagsSchema.safeParse([{ exam: "SAA-C03", domains: [1, 3] }]).success,
    ).toBe(true);
  });

  it("rejects a tag with empty domains", () => {
    expect(
      ScenarioCertificationTagsSchema.safeParse([{ exam: "SAA-C03", domains: [] }]).success,
    ).toBe(false);
  });

  it("rejects the same exam twice", () => {
    expect(
      ScenarioCertificationTagsSchema.safeParse([
        { exam: "SAA-C03", domains: [1] },
        { exam: "SAA-C03", domains: [2] },
      ]).success,
    ).toBe(false);
  });
});
