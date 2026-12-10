// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { describe, expect, it } from "vitest";
import { PROGRESS_SCHEMA_VERSION, StoredProgressSchema } from "../../progress/progress-schema";
import { newProgress } from "../../testing/progress-fixture";
import { buildDataExport, exportFileName } from "./export-data";

const AT = new Date("2026-12-10T15:04:05.000Z");

describe("buildDataExport (RF-AUTH-07)", () => {
  it("carries the profile, the progress in its stored format and the badges", () => {
    const progress = { ...newProgress("aws-user"), xp: 120, badges: ["first-green"] };
    const data = buildDataExport({
      progress,
      account: { email: "grace@example.com", displayName: "Grace" },
      exportedAt: AT,
    });
    expect(data).toEqual({
      format: "blueprint-the-game/data-export",
      version: 1,
      exportedAt: "2026-12-10T15:04:05.000Z",
      account: { email: "grace@example.com", displayName: "Grace" },
      progress: { schemaVersion: PROGRESS_SCHEMA_VERSION, progress },
      badges: ["first-green"],
    });
    // The progress can be read back with the same schema as the stored one.
    expect(StoredProgressSchema.parse(data.progress)).toEqual(data.progress);
  });

  it("a guest exports with no account", () => {
    const data = buildDataExport({
      progress: newProgress("aws-user"),
      account: null,
      exportedAt: AT,
    });
    expect(data.account).toBeNull();
  });
});

describe("exportFileName", () => {
  it("names the file with the local date", () => {
    expect(exportFileName(new Date(2026, 0, 5, 23, 59))).toBe(
      "blueprint-mis-datos-2026-01-05.json",
    );
  });
});
