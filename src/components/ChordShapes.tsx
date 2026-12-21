"use client";

import { Tip } from "./ui";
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
  if (!chords.length) return <Tip>Put a chord in the progression to see how to hold it.</Tip>;
  return (
    <div className="space-y-2">
      <ul className="flex flex-wrap justify-center gap-2">
        {chords.map(({ chord, shapes, pick }) => (
          <li key={chord.name}>
            <button onClick={() => onPick(chord.name, (pick + 1) % Math.max(shapes.length, 1))}
              aria-label={`${chord.name}: ${shapes[pick]?.label ?? "no shape"}. Show another shape`}
              className={`flex w-36 flex-col items-center rounded-xl border px-1 pt-2 pb-1 ${
                current === chord.name ? "border-neutral-900" : "border-transparent hover:border-neutral-300"}`}>
              <span className="text-sm font-bold text-neutral-900">{chord.name}</span>
              {shapes[pick] && <GripDiagram grip={shapes[pick].grip} label={shapes[pick].label} fillFor={fillFor} />}
              {shapes.length > 1 && <span className="text-xs text-neutral-400 tabular-nums">{pick + 1} of {shapes.length}</span>}
            </button>
          </li>
        ))}
      </ul>
      <Tip>Tap one for another way to play it. The app strums the shape you see.</Tip>
    </div>
  );
}
