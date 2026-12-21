// What the practice panel and the page share: the phrase the panel puts on
// the neck, and what it can see of the page. The shared player sounds and
// animates the phrase, bar by bar, and trades bars with you.

import { Ghost, Reach } from "@/lib/compass";
import { ChordKind, ChordRef, DiatonicChord } from "@/lib/harmony";
import { Mode } from "@/lib/modes";
import { RiffNote } from "@/lib/riffs";
import { Position } from "@/lib/solo";
import { NoteName, ScaleKind } from "@/lib/theory";

/** Something to play on the neck. */
export interface Phrase {
  id: string;
  name: string;
  /** Ends on a landing note the neck should mark. */
  lands?: boolean;
  /** Dots are labelled by their job in the chord (R 3 5 7), not their scale degree. */
  roles?: boolean;
  /** Number the notes in playing order (a written phrase), or not (a line through chords). */
  numbered?: boolean;
  /**
   * The notes for progression bar `idx`, whose chord is `chord`; with no
   * progression, idx is 0 and chord the one in focus (or null).
   */
  notesFor: (chord: DiatonicChord | null, idx: number) => RiffNote[];
  /** Where the bar after `idx` begins: the landing to aim for. */
  targetAfter?: (idx: number) => RiffNote[];
  /** A written phrase, the same over every chord, rather than a line made from the progression. */
  fixed?: boolean;
  /** Where the hand goes, when that isn't the position picked: one box, or two to move between. */
  frames?: { lo: number; span: number }[];
  /** The triad compass for bar `idx`: triad notes the chord moved off, and the reaches from them. */
  compassFor?: (idx: number) => { ghosts: Ghost[]; reaches: Reach[] };
}

/** Notes picked out on the neck from the panel, and the triad note each was reached from. */
export interface Spotlight {
  at: { string: number; fret: number }[];
  from?: { string: number; fret: number };
}

export interface PracticeCtx {
  note: NoteName;
  name: string;
  keyPc: number;
  scale: number[];
  shown: number[];
  mode: Mode | null;
  kind: ChordKind;
  chordOf: (ref: ChordRef) => DiatonicChord;
  /** The chord in focus: playing, or last tapped. */
  focus: DiatonicChord | null;
  /** The progression's bars that hold chords, each as its one or two chords. */
  progression: DiatonicChord[][];
  /** Which of the progression's chord bars is on the neck (0 with none). */
  bar: number;
  /** The hand window: frets lo to lo + span - 1. */
  lo: number;
  span: number;
  /** Light up spots on the neck (a note named in the panel), or clear them. */
  spot: (s: Spotlight | null) => void;
  /** The neck note under the pointer, if any. */
  hovered: { string: number; fret: number } | null;
  fillFor: (string: number, fret: number) => string;
  preview: (p: Phrase | null) => void;
  /** The pentatonic boxes, when that's what is on the neck. */
  boxes: Position[] | null;
  /** The pentatonic that fits the home chord. */
  pent: ScaleKind;
  /** Put that pentatonic on the neck. */
  toPent: () => void;
}
