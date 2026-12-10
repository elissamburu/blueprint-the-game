// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// "Descargar mis datos" (RF-AUTH-07): a JSON file with the profile, the progress and the badges.
// The progress goes in its stored format (schemaVersion + progress), so the same schema that
// reads the browser's copy reads the exported one.
import type { PlayerProgress } from "@blueprint/game-engine";
import { PROGRESS_SCHEMA_VERSION } from "../../progress/progress-schema";

export interface DataExport {
  readonly format: "blueprint-the-game/data-export";
  readonly version: 1;
  /** ISO 8601, UTC. */
  readonly exportedAt: string;
  /** null for a guest: the progress lives only in this browser. */
  readonly account: { readonly email: string; readonly displayName: string | null } | null;
  /** Same shape as the stored progress (StoredProgressSchema reads it). */
  readonly progress: {
    readonly schemaVersion: typeof PROGRESS_SCHEMA_VERSION;
    readonly progress: PlayerProgress;
  };
  /** The earned badges, also inside the progress, repeated here to find them at a glance. */
  readonly badges: readonly string[];
}

export const buildDataExport = ({
  progress,
  account,
  exportedAt,
}: {
  progress: PlayerProgress;
  account: DataExport["account"];
  exportedAt: Date;
}): DataExport => ({
  format: "blueprint-the-game/data-export",
  version: 1,
  exportedAt: exportedAt.toISOString(),
  account: account === null ? null : { email: account.email, displayName: account.displayName },
  progress: { schemaVersion: PROGRESS_SCHEMA_VERSION, progress: structuredClone(progress) },
  badges: [...progress.badges],
});

const pad = (n: number) => String(n).padStart(2, "0");

/** The player's local date: it is the day they downloaded it. */
export const exportFileName = (at: Date) =>
  `blueprint-mis-datos-${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}.json`;

/** Saves the export through a temporary link: nothing leaves the browser. */
export const downloadDataExport = (data: DataExport, fileName: string) => {
  const url = URL.createObjectURL(
    new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};
