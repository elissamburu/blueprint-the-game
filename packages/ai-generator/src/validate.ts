// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Validate step (ADR-0013): the same schema and lint as `pnpm content:validate`. A schema error
// becomes an issue with code `SCHEMA`, so the repair prompt and the Studio see one list.
import { lintScenario, type Issue, type LintInput } from "@blueprint/content-lint";
import { parseScenario, type Scenario } from "@blueprint/scenario-schema";

/** The shared files of content/ that the lint reads, already parsed. */
export type ContentContext = Omit<LintInput, "scenario" | "folderName">;

export interface DraftValidation {
  /** `null` when the document does not pass the schema. */
  scenario: Scenario | null;
  issues: Issue[];
}

export const validateDraft = (document: unknown, content: ContentContext): DraftValidation => {
  const parsed = parseScenario(document);
  if (!parsed.success) {
    return {
      scenario: null,
      issues: parsed.issues.map((issue) => ({
        code: "SCHEMA",
        severity: "error",
        message: `${issue.where}: ${issue.message}`,
        path: issue.path,
      })),
    };
  }
  return {
    scenario: parsed.data,
    issues: lintScenario({ ...content, scenario: parsed.data, folderName: parsed.data.id }),
  };
};

/**
 * Fields the model does not decide (RF-STU-10): a generated scenario is always a draft of
 * version 1, in Spanish, by the local git user. Anything that is not an object is left as is, for
 * the schema to report.
 */
export const applyDraftFields = (document: unknown, author: string): unknown => {
  if (typeof document !== "object" || document === null || Array.isArray(document)) {
    return document;
  }
  return {
    ...document,
    schemaVersion: 1,
    version: 1,
    status: "draft",
    lang: "es",
    authors: [{ github: author }],
    contributors: [],
  };
};
