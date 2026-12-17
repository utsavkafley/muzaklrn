// The last session, kept in this browser: the key, the mode, the position,
// the progression and the tempo, so a reload picks up where you left off.

import { ChordKind } from "./harmony";
import { Bar } from "./progressions";
import { DrillSettings, METERS } from "./drills";

export interface Session {
  key: string;
  shown: number[];
  kind: ChordKind;
  bars: Bar[];
  bpm: number;
  /** The position's lowest fret, or null for the key's home position. */
  lo: number | null;
  /** The practice panel's options. */
  sel: unknown;
  drill: DrillSettings;
}

const KEY = "muzaklrn.session.v1";

export const DEFAULT_DRILL: DrillSettings = {
  layout: 3, sequence: "straight", direction: "updown", picking: "alternate", meter: METERS[0], subs: 2,
};

/** C Ionian (C major), a four-bar strip, 90 bpm. */
export const DEFAULT_SESSION: Session = {
  key: "C",
  shown: [2, 4, 5, 7, 9, 11],
  kind: "triad",
  bars: [[], [], [], []],
  bpm: 90,
  lo: null,
  sel: null,
  drill: DEFAULT_DRILL,
};

const isNums = (x: unknown): x is number[] => Array.isArray(x) && x.every((n) => Number.isInteger(n) && n > 0 && n < 12);
const isBars = (x: unknown): x is Bar[] =>
  Array.isArray(x) && x.length > 0 && x.length <= 16 && x.every((b) => Array.isArray(b) && b.length <= 2
    && b.every((r) => r && typeof r === "object" && Number.isInteger(r.degree) && r.degree >= 0 && r.degree < 7 && typeof r.kind === "string"));

/** The stored session, each field checked; anything missing or damaged falls back to the default. */
export function loadSession(): Session {
  let raw: Partial<Session> = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
  } catch {
    // Unreadable: start fresh.
  }
  const d = DEFAULT_SESSION;
  const drill = raw.drill && typeof raw.drill === "object" ? { ...DEFAULT_DRILL, ...raw.drill, meter: METERS[0] } : DEFAULT_DRILL;
  return {
    key: typeof raw.key === "string" ? raw.key : d.key,
    shown: isNums(raw.shown) ? raw.shown : d.shown,
    kind: raw.kind === "seventh" || raw.kind === "sus2" || raw.kind === "sus4" || raw.kind === "triad" ? raw.kind : d.kind,
    bars: isBars(raw.bars) ? raw.bars : d.bars,
    bpm: typeof raw.bpm === "number" && raw.bpm >= 30 && raw.bpm <= 240 ? raw.bpm : d.bpm,
    lo: typeof raw.lo === "number" && raw.lo >= 0 && raw.lo <= 15 ? raw.lo : null,
    sel: raw.sel ?? null,
    drill,
  };
}

export function saveSession(s: Session) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Private mode or full: the session just won't outlive the tab.
  }
}
