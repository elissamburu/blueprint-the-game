// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Daily streaks with a weekly wildcard (RF-GAM-05). A day is a calendar date "YYYY-MM-DD" that
// the caller chooses (the web uses the player's local date), so the engine stays pure.
// Playing = completing a scenario that day. One missed day is covered by the wildcard of the
// week (Monday to Sunday) the missed day falls in, once per week. Breaking the streak takes
// nothing else away (no punishment): it starts again at 1 and the best one stays.

export interface Streak {
  /** Consecutive days played up to `lastDay`. */
  readonly current: number;
  /** The longest streak ever. */
  readonly best: number;
  /** Last day a scenario was completed, or null if never. */
  readonly lastDay: string | null;
  /** Monday of the last week whose wildcard was used, or null. */
  readonly wildcardWeek: string | null;
}

export const EMPTY_STREAK: Streak = { current: 0, best: 0, lastDay: null, wildcardWeek: null };

const MS_PER_DAY = 86_400_000;

/** Days since 1970-01-01 of a "YYYY-MM-DD" date. */
const dayNumber = (day: string): number => {
  const [y, m, d] = day.split("-").map(Number);
  return Math.round(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1) / MS_PER_DAY);
};

const dayString = (n: number): string => new Date(n * MS_PER_DAY).toISOString().slice(0, 10);

/** Monday of the week of day number n (1970-01-01 was a Thursday). */
const mondayOf = (n: number): string => dayString(n - ((n + 3) % 7));

/** The streak after completing a scenario on `day`. */
export const recordPlay = (streak: Streak, day: string): Streak => {
  const today = dayNumber(day);
  if (streak.lastDay === null) {
    return { ...streak, current: 1, best: Math.max(streak.best, 1), lastDay: day };
  }
  const gap = today - dayNumber(streak.lastDay);
  if (gap <= 0) return streak;
  let current = 1;
  let wildcardWeek = streak.wildcardWeek;
  if (gap === 1) current = streak.current + 1;
  else if (gap === 2 && mondayOf(today - 1) !== streak.wildcardWeek) {
    current = streak.current + 1;
    wildcardWeek = mondayOf(today - 1);
  }
  return { current, best: Math.max(streak.best, current), lastDay: day, wildcardWeek };
};

export interface StreakStatus {
  /** The streak as of `today`: 0 when it can no longer continue. */
  readonly current: number;
  readonly best: number;
  readonly playedToday: boolean;
  /** The wildcard of this week is still unused. */
  readonly wildcardAvailable: boolean;
}

/** How the streak stands on `today`, before playing. */
export const streakStatus = (streak: Streak, today: string): StreakStatus => {
  const n = dayNumber(today);
  const gap = streak.lastDay === null ? Number.POSITIVE_INFINITY : n - dayNumber(streak.lastDay);
  const alive = gap <= 1 || (gap === 2 && mondayOf(n - 1) !== streak.wildcardWeek);
  return {
    current: alive ? streak.current : 0,
    best: streak.best,
    playedToday: gap === 0,
    wildcardAvailable: mondayOf(n) !== streak.wildcardWeek,
  };
};
