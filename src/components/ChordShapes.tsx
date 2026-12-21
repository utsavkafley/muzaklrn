"use client";

import GripDiagram from "./GripDiagram";
import { Fingering } from "@/lib/fingerings";
import { DiatonicChord } from "@/lib/harmony";

interface Props {
  /** Each different chord of the progression once, with its shapes and the one in use. */
  chords: { chord: DiatonicChord; shapes: Fingering[]; pick: number }[];
  /** The chord on the neck now. */
  current: string | null;
  fillFor: (string: number, fret: number) => string;
  onPick: (name: string, pick: number) => void;
}

/** How to hold each chord. The shape shown is the one the app strums. */
export default function ChordShapes({ chords, current, fillFor, onPick }: Props) {
  if (!chords.length) return null;
  return (
    <div className="space-y-2">
      <p className="text-center text-xs text-neutral-500">Tap a chord box for another way to play it. The app strums the shape you see.</p>
      <ul className="flex flex-wrap justify-center gap-2">
        {chords.map(({ chord, shapes, pick }) => (
          <li key={chord.name}>
            <button onClick={() => onPick(chord.name, (pick + 1) % Math.max(shapes.length, 1))}
              aria-label={`${chord.name}: ${shapes[pick]?.label ?? "no shape"}. Show another shape`}
              className={`flex w-36 flex-col items-center rounded-xl border px-1 pt-2 pb-1 ${
                current === chord.name ? "border-neutral-900 ring-2 ring-neutral-900" : "border-neutral-200 hover:border-neutral-400"}`}>
              <span className="text-sm font-bold text-neutral-900">{chord.name}</span>
              {shapes[pick] && <GripDiagram grip={shapes[pick].grip} label={shapes[pick].label} fillFor={fillFor} />}
              {shapes.length > 1 && <span className="text-xs text-neutral-400 tabular-nums">{pick + 1} of {shapes.length}</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
