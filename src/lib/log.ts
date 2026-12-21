// What you've practised, kept in this browser: the days you finished
// something, and the fastest tempo you called clean on each drill.

export interface PracticeLog {
  /** Days with practice on them, "2026-12-21", oldest first. */
  days: string[];
  /** Fastest clean tempo, by drill. */
  clean: Record<string, number>;
}

const KEY = "muzaklrn.log.v1";

export function loadLog(): PracticeLog {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
    return {
      days: Array.isArray(raw.days) ? raw.days.filter((d: unknown) => typeof d === "string") : [],
      clean: raw.clean && typeof raw.clean === "object"
        ? Object.fromEntries(Object.entries(raw.clean).filter(([, v]) => typeof v === "number")) as Record<string, number>
        : {},
    };
  } catch {
    return { days: [], clean: {} };
  }
}

function save(log: PracticeLog) {
  try {
    localStorage.setItem(KEY, JSON.stringify(log));
  } catch {
    // Private mode or full: it just won't be remembered.
  }
  return log;
}

/** A date as its own local day, not UTC's. */
export const dayOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const withToday = (days: string[]) => {
  const today = dayOf(new Date());
  return days.includes(today) ? days : [...days, today].slice(-400);
};

export function logDay(): PracticeLog {
  const log = loadLog();
  return save({ ...log, days: withToday(log.days) });
}

/** Record a tempo played cleanly; only the fastest is kept. */
export function logClean(drill: string, bpm: number): PracticeLog {
  const log = loadLog();
  return save({ days: withToday(log.days), clean: { ...log.clean, [drill]: Math.max(bpm, log.clean[drill] ?? 0) } });
}

/** How many of the last seven days, today included, had practice. */
export function lastWeek(log: PracticeLog): number {
  const now = new Date();
  return Array.from({ length: 7 }, (_, i) => dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)))
    .filter((d) => log.days.includes(d)).length;
}

export const nowMs = () => Date.now();
/** Counts up by one a day: picks each day's variation in the routine. */
export const dayNumber = () => Math.floor(Date.now() / 86400000);
