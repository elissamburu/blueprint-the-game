// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// The player's calendar date: a streak day (RF-GAM-05) is the day where the player is, so a game
// at 23:30 counts for that day even if it is already the next one in UTC.

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" of `at` in the browser's time zone. */
export const localDay = (at: Date): string =>
  `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
