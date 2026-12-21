// Short phrases with bends, slides and vibrato, and gaps to breathe in. Each
// is written once, as frets from the root on the low E string in pentatonic
// box 1, so it moves to any key.

import { RiffNote, Tech } from "./riffs";
import { ScaleKind } from "./theory";

export interface Lick {
  id: string;
  name: string;
  kind: ScaleKind;
  /** What to work on in it. */
  tip: string;
  notes: RiffNote[];
}

/** [at, len, string, fret from the root, technique, fret it moves to] */
type Row = [number, number, number, number, Tech?, number?];
const lick = (id: string, name: string, kind: ScaleKind, tip: string, rows: Row[]): Lick => ({
  id, name, kind, tip,
  notes: rows.map(([at, len, string, fret, tech, to]) => ({
    at, len, string, fret, ...(tech ? { tech } : {}), ...(to !== undefined ? { to } : {}),
  })),
});

export const LICKS: Lick[] = [
  lick("bend", "The first bend", "minorPent",
    "Bend the 4 up a whole step until it matches the 5. Play the 5 on the next string first, so your ear knows where it's going.",
    [[0, 2, 3, 2, "bend", 4], [2, 1, 4, 0], [3, 2, 5, 0], [5, 1, 4, 0], [6, 1, 3, 2], [7, 1, 3, 0], [8, 4, 2, 2, "vibrato"]]),
  lick("pulls", "Pull-off run", "minorPent",
    "Pick once on each string and pull off to the lower note. Keep both notes the same length; the second one tends to rush.",
    [[0, 1, 5, 3], [1, 1, 5, 0, "pull"], [2, 1, 4, 3], [3, 1, 4, 0, "pull"], [4, 1, 3, 2], [5, 1, 3, 0, "pull"], [6, 5, 2, 2, "vibrato"]]),
  lick("space", "Three notes and a gap", "minorPent",
    "Only three pitches. Leave the second half of each bar empty and mean it: the gap is part of the phrase.",
    [[0, 1, 2, 0], [1, 2, 2, 2, "hammer"], [3, 1, 3, 0], [8, 1, 3, 0], [9, 4, 2, 2, "vibrato"]]),
  lick("release", "Bend and let it down", "minorPent",
    "Bend the ♭7 up to the root, then bring it down slowly and in time. The way down is harder than the way up.",
    [[0, 2, 4, 3, "bend", 5], [2, 2, 4, 3, "release", 5], [4, 1, 4, 0], [5, 1, 3, 2], [6, 1, 3, 0], [7, 5, 2, 2, "vibrato"]]),
  lick("sweet", "Sweet slide", "majorPent",
    "Slide from the 6 to the root and arrive exactly on the “and” of one. Let the 5 ring a little.",
    [[0, 2, 2, -1, "slide", 2], [2, 1, 3, -1], [3, 1, 3, 1], [4, 2, 4, 0], [6, 1, 3, 1], [7, 1, 3, -1], [8, 4, 2, 2, "vibrato"]]),
  lick("country", "Country bend", "majorPent",
    "Bend the 2 up to the 3 and hold it there. If it sounds sour you've stopped short.",
    [[0, 2, 3, -1, "bend", 1], [2, 1, 4, 0], [3, 2, 5, 0], [5, 1, 4, 2], [6, 1, 4, 0], [7, 1, 3, 1], [8, 4, 2, 2, "vibrato"]]),
  lick("grace", "♭3 into 3", "majorPent",
    "Hammer from the ♭3 to the 3: a note from outside the scale that sounds right because it moves straight on.",
    [[0, 1, 3, 0], [1, 1, 3, 1, "hammer"], [2, 2, 4, 0], [4, 1, 5, 0], [5, 1, 4, 2], [6, 1, 4, 0], [7, 1, 3, 1], [8, 4, 2, 2, "vibrato"]]),
];

export const licksFor = (kind: ScaleKind) => LICKS.filter((l) => l.kind === kind);

/** A lick placed in a key: box 1 at `root`, the root's fret on the low E, an octave up if it would run off the nut. */
export function placeLick(l: Lick, root: number): { notes: RiffNote[]; lo: number; span: number } {
  const at = root + Math.min(...l.notes.map((n) => n.fret)) < 0 ? root + 12 : root;
  const lo = l.kind === "majorPent" ? at - 1 : at;
  return {
    notes: l.notes.map((n) => ({ ...n, fret: n.fret + at, ...(n.to !== undefined ? { to: n.to + at } : {}) })),
    lo, span: 4,
  };
}

/** Limits to improvise inside: less to choose from, more to say. */
export const CHALLENGES = [
  "Use only three notes. Make them different with rhythm and volume.",
  "End every phrase on the 3rd of the chord that's playing.",
  "Play for one bar, then leave the next one empty.",
  "Stay on two neighbouring strings and move along the neck.",
  "Start every phrase on the “and” of 1, never on the 1.",
  "Play one phrase, then answer it with the same rhythm and different notes.",
  "Put a bend or a slide in every phrase.",
  "Play half as loud as you want to, then let one note out.",
  "Hold each chord's root until the next chord arrives, then move the shortest distance.",
];
