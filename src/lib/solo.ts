// What you play over the chords. The mode builds the chords; the notes under
// your fingers can be the whole mode, or a pentatonic or blues scale on the
// same root. The pentatonics come in five boxes, and joining those boxes up
// is how you get out of one place on the neck.

import { layoutNotes } from "./drills";
import { RiffNote } from "./riffs";
import { POSITION_SHAPE, SCALE_INTERVALS, ScaleKind, pitchAt } from "./theory";

export type SoloId = "mode" | "minorPent" | "majorPent" | "blues";

/** Scales to play, as semitones above the root (the root itself left out). `mode` is whatever builds the chords. */
export const SOLOS: { id: Exclude<SoloId, "mode">; label: string; notes: number[] }[] = [
  { id: "minorPent", label: "minor pentatonic", notes: SCALE_INTERVALS.minorPent.slice(1) },
  { id: "majorPent", label: "major pentatonic", notes: SCALE_INTERVALS.majorPent.slice(1) },
  { id: "blues", label: "blues", notes: [3, 5, 6, 7, 10] },
];

const same = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));
export const soloOf = (shown: number[]) => SOLOS.find((s) => same(s.notes, shown)) ?? null;

/** The pentatonic whose boxes these notes sit in; the blues scale is minor pentatonic plus one. */
export function boxKind(shown: number[]): ScaleKind | null {
  const s = soloOf(shown);
  return s ? (s.id === "majorPent" ? "majorPent" : "minorPent") : null;
}

/** Highest fret a position may reach. */
const TOP = 15;

/** A place to put the hand. */
export interface Position {
  lo: number;
  span: number;
  name: string;
  /** Pentatonic boxes only: 1 to 5, and the two frets on each string, low E first. */
  box?: number;
  pairs?: [number, number][];
}

/** The five pentatonic boxes up the neck, as frets: two notes on every string. */
export function boxesFor(keyPc: number, kind: ScaleKind): Position[] {
  const ivs = SCALE_INTERVALS[kind];
  const pcs = ivs.map((iv) => (keyPc + iv) % 12);
  const out: Position[] = [];
  for (let f = 0; f <= 11; f++) {
    const n = pcs.indexOf(pitchAt(0, f));
    if (n < 0) continue;
    const name = `box ${n + 1}`;
    const spots = layoutNotes(pcs, f, 5, 2, TOP);
    if (spots.length === 12) {
      const frets = spots.map((x) => x.fret);
      const lo = Math.min(...frets);
      out.push({
        lo, span: Math.max(...frets) - lo + 1, name, box: n + 1,
        pairs: Array.from({ length: 6 }, (_, s) => [spots[s * 2].fret, spots[s * 2 + 1].fret] as [number, number]),
      });
    } else if (f === 0) {
      // Down at the nut a box can run off the end of the neck: the open position stands in.
      out.push({ lo: 0, span: 5, name: `${name}, open`, box: n + 1 });
    }
  }
  return out;
}

/** The chord shape each box is built around: "Em shape". */
export const boxShape = (kind: ScaleKind, box: number) => POSITION_SHAPE[kind][box - 1];

/** The open-chord shape a five-fret position from `lo` sits around, by where the root falls in it. */
export function shapeAt(keyPc: number, lo: number, minor: boolean): string {
  const d = (((keyPc - 4 - lo) % 12) + 12) % 12;
  const letter = d <= 2 ? "E" : d <= 4 ? "G" : d <= 6 ? "A" : d <= 9 ? "C" : "D";
  return `${letter}${minor ? "m" : ""} shape`;
}

/** This box and the one beside it, lower first; null when there's no complete pair. */
export function neighbours(boxes: Position[], lo: number): [Position, Position] | null {
  const full = boxes.filter((b) => b.pairs);
  if (full.length < 2) return null;
  const at = full.reduce((bi, b, i) => (Math.abs(b.lo - lo) < Math.abs(full[bi].lo - lo) ? i : bi), 0);
  return at + 1 < full.length ? [full[at], full[at + 1]] : [full[at - 1], full[at]];
}

/** Strings a slide between boxes can sit on, with room for a run either side of it. */
export const SLIDE_STRINGS = [{ value: 2, label: "D string" }, { value: 3, label: "G string" }, { value: 4, label: "B string" }];

/**
 * Two bars that travel: up the lower box, a slide on string `s` into the
 * upper one, a turn there, and the same slide home to the nearest root.
 */
export function connectLine(a: Position, b: Position, s: number, keyPc: number): RiffNote[] {
  const A = a.pairs!, B = b.pairs!;
  const n = (at: number, string: number, fret: number, len = 1): RiffNote => ({ at, len, string, fret });
  const [low, shared] = A[s];
  const high = B[s][1];
  // Home: a root in the lower box, on this string or the two under it.
  const roots = [s, s - 1, s - 2].flatMap((st) => A[st].map((f) => ({ st, f }))).filter((x) => pitchAt(x.st, x.f) === keyPc);
  const end = roots[0] ?? { st: s - 1, f: A[s - 1][1] };
  return [
    n(0, s - 2, A[s - 2][0]), n(1, s - 2, A[s - 2][1]),
    n(2, s - 1, A[s - 1][0]), n(3, s - 1, A[s - 1][1]),
    n(4, s, low),
    { ...n(5, s, shared, 3), tech: "slide", to: high },
    n(8, s + 1, B[s + 1][0]), n(9, s + 1, B[s + 1][1]), n(10, s + 1, B[s + 1][0]),
    { ...n(11, s, high, 2), tech: "slide", to: shared },
    { ...n(13, end.st, end.f, 3), tech: "vibrato" },
  ];
}
