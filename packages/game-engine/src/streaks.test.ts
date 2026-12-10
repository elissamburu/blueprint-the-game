// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { describe, expect, it } from "vitest";
import { EMPTY_STREAK, recordPlay, streakStatus, type Streak } from "./streaks.js";

const play = (...days: string[]): Streak => days.reduce(recordPlay, EMPTY_STREAK);

describe("recordPlay (RF-GAM-05)", () => {
  it("starts at 1 and grows one per consecutive day", () => {
    expect(play("2026-12-07")).toEqual({
      current: 1,
      best: 1,
      lastDay: "2026-12-07",
      wildcardWeek: null,
    });
    expect(play("2026-12-07", "2026-12-08", "2026-12-09").current).toBe(3);
  });

  it("counts a day once, and ignores a day before the last one (clock moved back)", () => {
    expect(play("2026-12-07", "2026-12-07", "2026-12-08").current).toBe(2);
    expect(play("2026-12-07", "2026-12-08", "2026-12-06")).toEqual(
      play("2026-12-07", "2026-12-08"),
    );
  });

  it("crosses months and years", () => {
    expect(play("2026-02-28", "2026-03-01").current).toBe(2);
    expect(play("2026-12-31", "2027-01-01").current).toBe(2);
  });

  it("the weekly wildcard covers one missed day, and stays used for that week", () => {
    // Monday, (Tuesday missed), Wednesday: the wildcard of the week of 2026-12-07 covers it.
    const covered = play("2026-12-07", "2026-12-09");
    expect(covered).toMatchObject({ current: 2, wildcardWeek: "2026-12-07" });
    // A second missed day in the same week breaks it.
    expect(play("2026-12-07", "2026-12-09", "2026-12-11").current).toBe(1);
    // The next week has a new wildcard (missed Tuesday 2026-12-15).
    expect(
      play(
        "2026-12-07",
        "2026-12-09",
        "2026-12-10",
        "2026-12-11",
        "2026-12-12",
        "2026-12-13",
        "2026-12-14",
        "2026-12-16",
      ).current,
    ).toBe(8);
  });

  it("two missed days break the streak, with no other loss; the best one stays", () => {
    const broken = play("2026-12-07", "2026-12-08", "2026-12-09", "2026-12-12");
    expect(broken).toMatchObject({ current: 1, best: 3, lastDay: "2026-12-12" });
  });
});

describe("streakStatus", () => {
  const streak = play("2026-12-07", "2026-12-08");

  it("is alive the same day and the next one", () => {
    expect(streakStatus(streak, "2026-12-08")).toEqual({
      current: 2,
      best: 2,
      playedToday: true,
      wildcardAvailable: true,
    });
    expect(streakStatus(streak, "2026-12-09")).toMatchObject({ current: 2, playedToday: false });
  });

  it("after one missed day it is alive only while the wildcard can cover it", () => {
    expect(streakStatus(streak, "2026-12-10").current).toBe(2);
    const usedWildcard = play("2026-12-07", "2026-12-09");
    expect(streakStatus(usedWildcard, "2026-12-11").current).toBe(0);
    expect(streakStatus(usedWildcard, "2026-12-10").wildcardAvailable).toBe(false);
  });

  it("is 0 after two missed days, and for a player who never played", () => {
    expect(streakStatus(streak, "2026-12-11")).toMatchObject({ current: 0, best: 2 });
    expect(streakStatus(EMPTY_STREAK, "2026-12-11")).toEqual({
      current: 0,
      best: 0,
      playedToday: false,
      wildcardAvailable: true,
    });
  });
});
