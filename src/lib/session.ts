// The last session, kept in this browser: the key, the scales, the position,
// the progression, the groove and the tempo, so a reload picks up where you
// left off.

import { ALT_SHAPES, ChordKind } from "./harmony";
import { Bar } from "./progressions";
import { DrillSettings, METERS } from "./drills";
import { MAX_SPAN, MIN_SPAN } from "./lines";
import { CLICKS, ClickMode, PATTERNS } from "./groove";

export interface Session {
  key: string;
  /** The notes being played, semitones above the root. */
  shown: number[];
  /** The seven-note scale the chords are built from, root left out. */
  base: number[];
  kind: ChordKind;
  bars: Bar[];
  bpm: number;
  swing: boolean;
  click: ClickMode;
  pattern: string;
  chordsOn: boolean;
  /** Notes numbered from the chord playing, or always from the key. */
  count: "chord" | "key";
  /** Outline the next chord's notes on the neck. */
  showNext: boolean;
  /** Which shape each chord is played with, by chord name. */
  grips: Record<string, number>;
  /** The position's lowest fret, or null for the key's home position. */
  lo: number | null;
  /** How many frets the window was dragged to, or null for the position's own. */
  span: number | null;
  /** The practice panel's options. */
  sel: unknown;
  drill: DrillSettings;
}

const KEY = "muzaklrn.session.v1";

export const DEFAULT_DRILL: DrillSettings = {
  layout: 3, sequence: "straight", direction: "updown", picking: "alternate", meter: METERS[0], subs: 2,
};

const MAJOR = [2, 4, 5, 7, 9, 11];

/** C Ionian (C major), a four-bar strip, 90 bpm. */
export const DEFAULT_SESSION: Session = {
  key: "C",
  shown: MAJOR,
  base: MAJOR,
  kind: "triad",
  bars: [[], [], [], []],
  bpm: 90,
  swing: false,
  click: "all",
  pattern: "ring",
  chordsOn: true,
  count: "chord",
  showNext: false,
  grips: {},
  lo: null,
  span: null,
  sel: null,
  drill: DEFAULT_DRILL,
};

const isNums = (x: unknown): x is number[] => Array.isArray(x) && x.every((n) => Number.isInteger(n) && n > 0 && n < 12);
const isBars = (x: unknown): x is Bar[] =>
  Array.isArray(x) && x.length > 0 && x.length <= 16 && x.every((b) => Array.isArray(b) && b.length <= 2
    && b.every((r) => r && typeof r === "object" && Number.isInteger(r.degree) && r.degree >= 0 && r.degree < 7
      && typeof r.kind === "string" && (r.alt === undefined || r.alt in ALT_SHAPES)));

/**
 * The stored session, each field checked; anything missing or damaged falls
 * back to the default. `canBuild` says whether a scale can carry chords.
 */
export function loadSession(canBuild: (shown: number[]) => boolean): Session {
  let raw: Partial<Session> = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
  } catch {
    // Unreadable: start fresh.
  }
  const d = DEFAULT_SESSION;
  const shown = isNums(raw.shown) ? raw.shown : d.shown;
  const base = [raw.base, shown].find((x) => isNums(x) && canBuild(x)) ?? d.base;
  const drill = raw.drill && typeof raw.drill === "object" ? { ...DEFAULT_DRILL, ...raw.drill, meter: METERS[0] } : DEFAULT_DRILL;
  return {
    key: typeof raw.key === "string" ? raw.key : d.key,
    shown,
    base,
    kind: raw.kind === "seventh" || raw.kind === "sus2" || raw.kind === "sus4" || raw.kind === "triad" ? raw.kind : d.kind,
    bars: isBars(raw.bars) ? raw.bars : d.bars,
    bpm: typeof raw.bpm === "number" && raw.bpm >= 30 && raw.bpm <= 240 ? raw.bpm : d.bpm,
    swing: raw.swing === true,
    click: CLICKS.some((c) => c.value === raw.click) ? raw.click! : d.click,
    pattern: PATTERNS.some((p) => p.id === raw.pattern) ? raw.pattern! : d.pattern,
    chordsOn: raw.chordsOn !== false,
    count: raw.count === "key" ? "key" : d.count,
    showNext: raw.showNext === true,
    grips: raw.grips && typeof raw.grips === "object"
      ? Object.fromEntries(Object.entries(raw.grips).filter(([, v]) => Number.isInteger(v) && v >= 0)) : {},
    lo: typeof raw.lo === "number" && raw.lo >= 0 && raw.lo <= 15 ? raw.lo : null,
    span: Number.isInteger(raw.span) && raw.span! >= MIN_SPAN && raw.span! <= MAX_SPAN ? raw.span! : null,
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
